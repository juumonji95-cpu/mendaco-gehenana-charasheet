// 画面：キャラシ一覧と、作成・編集
(function () {
  const D = window.DH_DATA, C = window.DH_CALC, ST = window.DH_STORE, IM = window.DH_IMPORT, R = window.DH_ROLL;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PCC = { '': 'var(--dim)', 1: 'var(--p0)', 2: 'var(--p1)', 3: 'var(--p2)', 4: 'var(--p3)', 5: 'var(--p4)' };
  const PCN = { 1: 'ピンク', 2: '青', 3: '緑', 4: 'オレンジ', 5: '紫' };
  // PCの色：自分で選んだ色があればそれ、なければPC番号の色
  const PCHEX = { 1: '#ec6f80', 2: '#64a0f2', 3: '#4fb47e', 4: '#e8894a', 5: '#b39af0' };
  const hexOk = v => /^#[0-9a-f]{6}$/i.test(String(v || ''));
  const pcc = s => (s && hexOk(s.pcColor) ? s.pcColor : PCC[s && s.pcNo] || PCC['']);
  // 立ち絵（選んでいる1枚）。版の履歴とくらべるときは、立ち絵を外す（大きいので）
  const face = s => (s && Array.isArray(s.portraits) && s.portraits.length ? (s.portraits[s.portraitIndex | 0] || s.portraits[0]).src : '').replace(/^(?!data:).*/s, '');
  const jj = d => JSON.stringify(d, (k, v) => (k === 'portraits' ? undefined : v));
  // 卓：今の卓と、その卓のキャラシ
  const tbl = () => S.db.tables.find(t => t.id === S.db.table) || S.db.tables[0];
  const tSheets = () => S.db.sheets.filter(e => e.table === tbl().id);
  const room = () => Math.max(0, tbl().slots - tSheets().length); // この卓に、あと何人作れるか
  // 今の卓で空いている、いちばん小さいPC番号（PC1ピンク・PC2青・PC3緑…）
  const nextPcNo = () => { const used = new Set(tSheets().map(e => String(e.data.pcNo || ''))); for (let k = 1; k <= 5; k++) if (!used.has(String(k))) return String(k); return ''; };
  const short = n => String(n || '').split('/')[0].trim();
  // 通知に出す名前：長すぎるときは途中で切る（スマホで通知が画面をふさがないように）
  const nm = n => { const t = short(n) || '名前なし'; return t.length > 16 ? t.slice(0, 15) + '…' : t; };
  const fmt = v => (v == null || v === '' ? '—' : String(v));
  const sgn = v => { const x = Number(v); return !Number.isFinite(x) || x === 0 ? '0' : x > 0 ? '+' + x : '−' + Math.abs(x); };

  const S = { open: new WeakSet(), howOpen: false, db: ST.load(), view: 'list', saveT: null, r: { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '' }, gmTab: null };
  const gmEntry = () => tbl().gm.find(e => e.id === S.gmTab) || null;
  // 判定ビルダーが見ているキャラシ：GM画面ならGMが選んだPC、それ以外は自分のキャラシ
  const rollSheet = () => (S.view === 'gm' ? (gmEntry() || {}).data : sh());
  // GM画面のPCの色：PC番号があればその色、なければ並び順
  const gmColor = (s, i) => (hexOk(s.pcColor) ? s.pcColor : s.pcNo ? PCC[s.pcNo] : PCC[(i % 5) + 1]);
  const entry = () => S.db.sheets.find(e => e.id === S.db.current) || null;
  // 保管庫：卓に入れていないキャラシの棚（人数の上限なし）
  const vSheets = () => S.db.sheets.filter(e => e.table === ST.VAULT);
  S.vq = ''; S.vr = ''; S.vs = 'upd';
  const sh = () => (entry() || {}).data;

  // ---- 保存
  // ヘッダーの保存の状態は短く（「✓ 保存済み 15:40」）。くわしい説明はお知らせで出す
  const status = (t, cls) => { $('#stT').textContent = t; $('#st').className = 'st ' + (cls || ''); const ic = $('#stI'); if (ic) ic.innerHTML = I(cls === 'bad' ? 'circle-x' : 'circle-check'); };
  const hhmm = d => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  let saveFailToasted = false;
  // 版の履歴：保存するときに、前に保存した中身とくらべて、変わったキャラシの「変わる前の版」を残す（10分以上あけた編集のときだけ）
  S.hist = ST.loadHistory(new Set(S.db.sheets.map(e => e.id)));
  const snapSaved = () => { S.savedJ = new Map(S.db.sheets.map(e => [e.id, { j: jj(e.data), at: e.updatedAt }])); };
  snapSaved();
  // 立ち絵：保存データには IndexedDB の目印だけが入っているので、画像を取り出して戻す。戻ったら、見えている画面を描き直す
  // 画像を IndexedDB に置けたら、目印に置きかえた形で保存し直す（容量を空けるため。少しまとめてから）
  let reSaveT = null;
  ST.setOnStored(() => { clearTimeout(reSaveT); reSaveT = setTimeout(() => { if (!S.saveT) ST.save(S.db); }, 300); });
  function hydrateDb(db) {
    return ST.hydrate(db).then(miss => { if (db !== S.db) return; if (miss) console.warn('立ち絵の一部を読み出せませんでした', miss); return miss; }, () => 0);
  }
  S.ready = hydrateDb(S.db).then(() => {
    if (S.view && $('#v-' + S.view)?.innerHTML) { $('#v-' + S.view).innerHTML = ''; route(); }
    ST.save(S.db); // 古い保存データ（立ち絵がそのまま入っている）を、目印の形へ移す
    setTimeout(() => ST.sweepImages(S.db), 5000);
  });
  function trackHistory() {
    const now = Date.now(); let changed = false;
    S.db.sheets.forEach(e => { const j = jj(e.data), prev = S.savedJ.get(e.id);
      if (prev && prev.j !== j && ST.recordHistory(S.hist, e.id, JSON.parse(prev.j), prev.at, now)) changed = true;
      S.savedJ.set(e.id, { j, at: e.updatedAt }); });
    if (changed) ST.saveHistory(S.hist);
  }
  function saveNow(quiet) {
    clearTimeout(S.saveT); S.saveT = null;
    try { trackHistory(); } catch (e) { /* 履歴が残せなくても、保存は続ける */ }
    const ok = ST.save(S.db);
    if (ok) { status(`保存済み ${hhmm(new Date())}`, 'ok'); saveFailToasted = false; if (!quiet) usageCheck(); }
    else { status('保存できません', 'bad'); if (!saveFailToasted && !quiet) { saveFailToasted = true; toast('ブラウザに保存できません。キャラシコードかJSONで書き出してください', { ms: 12000 }); } }
    return ok;
  }
  function touch() { const e = entry(); if (e) e.updatedAt = Date.now(); clearTimeout(S.saveT); S.saveT = setTimeout(saveNow, 400); }
  addEventListener('pagehide', () => { if (S.saveT) saveNow(); });

  // ---- 値の読み書き（"abilities.筋力.p" のような道すじ）
  const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setP = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };

  // ---- 入力部品
  const I = window.DH_ICON;
  const ICON = { up: I('chevron-up'), down: I('chevron-down'), del: I('trash-2'), copy: I('copy'), dl: I('download'), plus: I('plus') };
  // 項目ごとのアイコン（編集の見出し・目次、判定の一覧の見出しで同じものを使う）
  const SECICON = { 's-basic': 'id-card', 's-ab': 'activity', 's-bt': 'heart-pulse', 's-arts': 'sparkles', 's-sk': 'list-checks', 's-cb': 'swords',
    's-sp': 'wand-sparkles', 's-wp': 'sword', 's-combo': 'zap', 's-armor': 'shield', 's-items': 'gem', 's-goods': 'backpack', 's-money': 'wallet', 's-grow': 'trending-up', 's-rank': 'award' };
  const GRPICON = { '能力値': 'activity', '一般技能': 'list-checks', '戦闘技能': 'swords', '術技': 'sparkles', '闘技・魔術': 'wand-sparkles', '武器': 'sword' };
  const STATICON = { '生命力': 'heart', '気力': 'flame', 'イニシアチブ': 'timer', '装甲値': 'shield', '総ランク': 'award', '能力値P 残り': 'coins', '戦闘移動': 'footprints', '全力移動': 'wind', '所持金': 'wallet' };
  // 数の欄の範囲：打っている途中は欄を赤くするだけで、計算には範囲の中の数を使う。欄から離れたら範囲の中の数に直して、理由を知らせる
  const RANGES = [[/^abilities\.[^.]+\.p$/, 0, 20], [/^abilities\.[^.]+\.other$/, -20, 20], [/^(skills|combat)\.[^.]+\.lv$|^connections\.\d+\.lv$/, 0, 10],
    [/^spells\.\d+\.rank$/, 0, 99], [/^weapons\.\d+\.dice$/, 0, 30], [/^weapons\.\d+\.tg\.\d$/, 1, 6], [/^weapons\.\d+\.dm\.\d$/, 0, 999],
    [/^(hp|mp|init)\.(other|item)$|^armor\.other$/, -999, 999], [/\.price$|^ledger\.\d+\.amount$/, 0, 9999999]];
  // 能力値のPの上限は「基礎＋Pが5まで」になる数（5−基礎）。フリーポイントより多くはしない。種族を選ぶ前は20
  const P_RE = /^abilities\.[^.]+\.p$/;
  function boundsOf(p) {
    const r = RANGES.find(([re]) => re.test(p)); if (!r) return null;
    if (P_RE.test(p)) { const race = D.RACES[(sh() || {}).race], a = p.split('.')[1], i = D.ABILITIES.indexOf(a);
      if (race && i >= 0) { const base = race.base[i], max = Math.max(0, Math.min(race.free, D.ABILITY_CAP - base));
        return [0, max, `基礎${base}＋Pで${D.ABILITY_CAP}まで`]; } }
    return [r[1], r[2], ''];
  }
  const rangeOf = p => { const b = boundsOf(p); return b ? ` min="${b[0]}" max="${b[1]}" title="${b[0]}〜${b[1]}の数"` : ''; };
  function inp(p, label, o = {}) {
    let v = getP(sh(), p);
    // placeholder は空でも必ずつける（空の欄を CSS の :placeholder-shown で控えめに見せるため）
    if (o.num) { if (o.blank0 && Number(v) === 0) v = ''; return `<input ${NUM_T} step="1"${rangeOf(p)} data-p="${esc(p)}" data-num${o.blank0 ? ' data-blank0' : ''} value="${esc(v ?? '')}" aria-label="${esc(label)}" placeholder="${esc(o.ph || ' ')}">`; }
    return `<input type="text" data-p="${esc(p)}" value="${esc(v ?? '')}" aria-label="${esc(label)}" autocomplete="off"${o.list ? ` list="${o.list}"` : ''} placeholder="${esc(o.ph || ' ')}">`;
  }
  function sel(p, label, opts) {
    const v = getP(sh(), p) ?? '';
    return `<select data-p="${esc(p)}" aria-label="${esc(label)}">${opts.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
  }
  // 数字のキーボード（inputmode="numeric"）は、指で打つ端末だけにつける。
  // WindowsのPCでは、この指定で日本語入力（IME）が半角英数に切りかわり、そのあとの文字の欄でも英数のままになることがあるため
  const COARSE = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
  const NUM_KB = COARSE ? ' inputmode="numeric"' : '';
  // 数の欄の種類：PCでは type="number" も使わない（Windowsで、数の欄に入ったときにIMEが半角英数になり、
  // そのあと文字の欄（闘技・魔術の効果など）へ移っても英数のままになるため）。PCではふつうの文字の欄にして、
  // 全角の数字やマイナスは半角に直して読む（numStr）。↑↓キーで1ずつ増減できる。スマホ・タブレットは今までどおり
  const NUM_T = COARSE ? 'type="number"' : 'type="text" data-numtxt autocomplete="off" pattern="[\\-−ー－]?[0-9０-９]*"';
  // 日付の欄も、PCでは文字の欄にする（type="date" も、Windowsで日本語入力を英数に切りかえ、隣のメモへ移っても戻らないため）。
  // 「2026/12/24」「２０２６年１２月２４日」なども、欄から離れたときに 2026-12-24 の形にそろえる（dateStr）
  const DATE_T = COARSE ? 'type="date"' : 'type="text" data-datetxt autocomplete="off" placeholder="2026-12-24"';
  const dateStr = v => { const t = String(v ?? '').normalize('NFKC').trim(), m = t.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?$/);
    return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : t; };
  const numStr = v => String(v ?? '').normalize('NFKC').trim().replace(/^[−ー－‐]/, '-');
  // 補正：欄の前に「+」を出し、欄には数だけ書く（保存は "+1"・"-1" の形。判定では足し算・引き算として読む）
  const modInp = (p, label) => { const v = String(getP(sh(), p) ?? '').replace(/^\+/, '');
    return `<div class="modin"><span aria-hidden="true">+</span><input type="text"${NUM_KB} data-p="${esc(p)}" data-mod value="${esc(v)}" aria-label="${esc(label)}（+のあとの数。下げるときは -1）" autocomplete="off" placeholder="0"></div>`; };
  const chk = (p, label, text) => `<label class="ckl"><input type="checkbox" data-p="${esc(p)}"${getP(sh(), p) ? ' checked' : ''}${text ? '' : ` aria-label="${esc(label)}"`}>${text ? esc(text) : ''}</label>`;
  const txt = (p, label, ph) => `<textarea data-p="${esc(p)}" aria-label="${esc(label)}"${ph ? ` placeholder="${esc(ph)}"` : ''}>${esc(getP(sh(), p) ?? '')}</textarea>`;
  const fld = (label, html, cls = '') => `<div class="fld ${cls}"><span aria-hidden="true">${esc(label)}</span>${html}</div>`;
  const out = (k, cls = '') => `<output class="out ${cls}" data-o="${esc(k)}"></output>`;
  const cell = (label, html, cls = '') => `<div class="${cls}" data-l="${esc(label)}">${html}</div>`;
  const ABS = ['-', ...D.ABILITIES];
  const WHEN = ['標準', '準備', '攻撃対応', '防御対応', '与ダメ対応', '被ダメ対応', 'イニシアチブ確認タイミング', '常時', 'その他'];
  // 術技を選ぶ欄：このキャラシの「術技」の欄の名前から選ぶ（欄にない名前が入っていれば、それも残す）
  const artNames = () => [...new Set(sh().arts.map(a => a.n).filter(Boolean))];
  const artOpts = (v, none) => { const L = artNames(); if (v && !L.includes(v)) L.push(v); return [['', none], ...L.map(n => [n, n])]; };
  const artSel = (p, label, v, none) => `<select data-p="${esc(p)}" data-arts="${esc(none)}" aria-label="${esc(label)}">${artOpts(v, none).map(([val, t]) => `<option value="${esc(val)}"${val === (v || '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

  function ctl(list, i, len, name) {
    const nm = name ? `「${name}」` : `${i + 1}行目`;
    return `<div class="ctl full">`
      + `<button type="button" class="ib" data-act="up" data-list="${list}" data-i="${i}" aria-label="${esc(nm)}を上へ"${i === 0 ? ' disabled' : ''}>${ICON.up}</button>`
      + `<button type="button" class="ib" data-act="down" data-list="${list}" data-i="${i}" aria-label="${esc(nm)}を下へ"${i === len - 1 ? ' disabled' : ''}>${ICON.down}</button>`
      + `<button type="button" class="ib del" data-act="del" data-list="${list}" data-i="${i}" aria-label="${esc(nm)}を消す">${ICON.del}</button></div>`;
  }
  const EMPTY = '<p class="empty">まだありません</p>';
  // 表のような一覧（PCでは列、スマホでは折り返し）
  function rows(list, cols, heads, rowFn, addLabel, nameOf, cls = '') {
    const L = sh()[list] || [];
    const head = `<div class="lh ${cls}" style="--cols:${cols}" aria-hidden="true">${heads.map(h => `<div class="${h[1] || ''}">${esc(h[0])}</div>`).join('')}<div></div></div>`;
    const body = L.map((x, i) => `<div class="lr ${cls}" style="--cols:${cols}" data-row="${list}-${i}">${rowFn(x, i)}${ctl(list, i, L.length, nameOf ? nameOf(x) : '')}</div>`).join('');
    return L.length ? head + body + (addLabel == null ? '' : addBtn(list, addLabel)) : `<div class="erow">${EMPTY}${addLabel == null ? '' : addBtn(list, addLabel)}</div>`;
  }
  const togAll = list => (sh()[list].length > 1 ? `<button type="button" class="btn" data-act="togAll" data-list="${list}">${I('list')}${sh()[list].every(x => S.open.has(x)) ? '全部たたむ' : '全部ひらく'}</button>` : '');
  // 購入を記録したか：記録した収支の行がまだあれば「記録済み」（その行を消せば、また記録できる）
  const paidOf = (s, x) => !!(x && x.paidId && s.ledger.some(e => e.id === x.paidId));
  // アイテムの「数」：全角や「3本」のような書き方でも、はじめの数を個数として読む（なし・0は1個）
  const qtyOf = x => { const m = numStr(x && x.q).match(/\d+/); const n = m ? parseInt(m[0], 10) : 1; return n > 0 ? Math.min(n, 9999) : 1; };
  // 買うときの金額：アイテムは「値段×数」、ほかは値段そのまま
  const buyCost = (list, x) => { const p = Math.abs(Number(x && x.price) || 0), q = list === 'goods' ? qtyOf(x) : 1; return { p, q, total: p * q }; };
  const yen = n => n.toLocaleString('ja-JP');
  const buyLabel = (s, x, kind, list) => { const nm = x.n || kind; if (paidOf(s, x)) return `${nm}は購入を記録済み`;
    const c = buyCost(list, x); return c.q > 1 ? `${nm}を${c.q}個買って、所持金から引く（${yen(c.p)}Di×${c.q}＝${yen(c.total)}Di）` : `${nm}の購入を記録して、所持金から引く`; };
  const priceCell = (list, i, x, kind) => cell('値段', `<div class="pricec">${inp(`${list}.${i}.price`, `${x.n || kind}の値段（Di）`, { num: true, blank0: true, ph: 'Di' })}<button type="button" class="ib buy${paidOf(sh(), x) ? ' paid' : ''}" data-act="buy" data-list="${list}" data-i="${i}" data-paid="${paidOf(sh(), x)}" aria-label="${esc(buyLabel(sh(), x, kind, list))}" title="${esc(buyLabel(sh(), x, kind, list))}"${paidOf(sh(), x) || !(Number(x.price) > 0) ? ' disabled' : ''}>${I(paidOf(sh(), x) ? 'check' : 'shopping-cart')}</button></div>`);
  const addBtn = (list, label) => `<button type="button" class="btn add" data-act="add" data-list="${list}">${ICON.plus}${esc(label)}を足す</button>`;

  const BLANK = {
    arts: () => ({ n: '', ab: '-', mod: '' }),
    connections: () => ({ n: '', ab: '-', lv: 0, mod: '' }),
    spells: () => ({ n: '', art: (sh().arts[0] || {}).n || '', when: '標準', rank: 1, area: '', range: '', time: '', cost: '', eff: '', pal: true }),
    weapons: () => ({ n: '', ab: '敏捷力', art: '', dice: 0, tg: [3, 4, 5], dm: [0, 0, 0], type: '', note: '', price: 0 }),
    combos: () => ({ art: '', n: 0, inc: 0, chit: 0 }),
    items: () => ({ at: '', n: '', on: true, eff: '', price: 0 }),
    beasts: () => ({ at: '', n: '', kind: '', eff: '', price: 0 }),
    goods: () => ({ n: '', eff: '', q: '1', once: false, price: 0 }),
    ledger: () => ({ kind: 'in', amount: 0, note: '' }),
    growth: () => ({ fp: D.GROWTH.fp, hp: 0, mp: 0, skill: '', combat: '', reset: false, rank: 0, memo: '', date: '' }),
    rankGrowth: () => ({ rank: (sh().rankGrowth.length + 1) * D.RANK_GROWTH.every, hp: 0, mp: 0, init: 0, ab1: '', ab2: '', note: '' }),
  };

  // ---- 編集画面
  // 用語の短い説明（「？」に足す）
  const TERM = { dice: '判定数：判定で振るダイスの数', p: 'P：フリーポイントを、その能力値に振った数', std3: '基準③：出目が3以上のダイスを成功として数える',
    ach: '達成数：成功したダイスの数に、修正値を足したもの', mod: '補正：振ったあと、成功の数に足す数', inc: '連撃増加値：次の連撃で増えるダイスの数', chit: '闘技チット：達成数で決まるチットの数' };
  const terms = (...k) => k.map(x => TERM[x]).join('\n');
  const SECS = [['s-basic', '基本情報'], ['s-ab', '能力値'], ['s-bt', '戦闘能力値'], ['s-arts', '術技'], ['s-sk', '一般技能'], ['s-cb', '戦闘技能'],
    ['s-sp', '闘技・魔術'], ['s-wp', '武器'], ['s-combo', '連撃表'], ['s-armor', '防具・盾'], ['s-items', '魔具・獣甲'], ['s-goods', 'アイテム'], ['s-money', '所持金・収支'], ['s-grow', '成長の記録'], ['s-rank', '総ランク成長']];
  const SEC_CLOSED = ['s-money', 's-grow', 's-rank']; // 最初は閉じておく節
  const secOpenKey = 'dh-sec-open';
  const secState = (() => { try { return JSON.parse(localStorage.getItem(secOpenKey) || '{}') || {}; } catch (e) { return {}; } })();
  const isSecOpen = id => (id in secState ? !!secState[id] : !SEC_CLOSED.includes(id));
  function setSecOpen(id, open) { secState[id] = open; try { localStorage.setItem(secOpenKey, JSON.stringify(secState)); } catch (e) { /* 覚えられなくても動く */ } }
  // help：「？」に足す説明（用語の意味や、欄の使い方）。empty：中身がないときに見出しの行へ置く「足す」ボタン（節は1行の高さになる）
  const sec = (id, title, sub, inner, { help = '', empty = '' } = {}) => {
    // 見出しの補足説明は、いつも出しておかず「？」のツールチップに（必要なときだけ読む）。数の入った短い要約（〜件）だけは見出しに残す
    const short = sub && /^\d+件$/.test(sub);
    const head = `${I(SECICON[id], 'hic')}<span class="sect">${esc(title)}</span>${short && !empty ? `<small>${sub}</small>` : ''}`;
    const tipT = [short ? '' : sub, help].filter(Boolean).join('\n');
    const tip = tipT ? `<button type="button" class="tipb" data-tip="${esc(tipT)}" aria-label="「${esc(title)}」の説明">${I('circle-help')}</button>` : '';
    if (id === 's-basic') return `<section class="sec" id="${id}" aria-labelledby="${id}-h"><h3 id="${id}-h">${head}</h3>${tip}${inner}</section>`;
    if (empty) return `<section class="sec is0" id="${id}" aria-labelledby="${id}-h"><div class="shd0"><h3 id="${id}-h">${head}</h3>${EMPTY}${empty}</div>${tip}</section>`;
    return `<section class="sec" id="${id}" aria-labelledby="${id}-h">${tip}<details class="secd" data-sec="${id}"${isSecOpen(id) ? ' open' : ''}><summary><h3 id="${id}-h">${head}</h3>${I('chevron-down', 'chev')}</summary><div class="secb">${inner}</div></details></section>`;
  };
  document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('secd')) setSecOpen(d.dataset.sec, d.open); }, true);

  // 堕落P：種族ごとの数だけ並べ、いちばん右（最後の1つ）は色を変える
  // 立ち絵：選んでいる1枚をアーチ窓で見せる（押すと位置と大きさの調整）。差分が2枚以上なら、小さく並べて押すと切り替え
  const PW = 380, PH = 600;
  const porName = (q, i) => (q && q.name) || `${i + 1}枚目`;
  const archSvg = (q, id, empty = '') => `<svg viewBox="0 0 ${PW} ${PH}" aria-hidden="true"><defs><clipPath id="${id}"><path d="${DH_PORTRAIT.arch(PW, PH)}"/></clipPath></defs><path class="porbg" d="${DH_PORTRAIT.arch(PW, PH)}"/>${q ? `<g clip-path="url(#${id})">${DH_PORTRAIT.svgImage(q, PW, PH)}</g>` : empty}<path class="poredge" d="${DH_PORTRAIT.arch(PW, PH)}"/></svg>`;
  function portraitUi(s) {
    const L = s.portraits || [], cur = Math.min(s.portraitIndex | 0, Math.max(0, L.length - 1)), max = ST.PORTRAIT_MAX, q = L[cur];
    return `<button type="button" class="porbig" data-act="${q ? 'porEdit' : 'porAdd'}" style="--pc:${pcc(s)}" aria-label="${q ? `立ち絵（${esc(porName(q, cur))}）の位置と大きさを変える` : '立ち絵を足す'}">${archSvg(q, 'porclip-f')}${q ? '' : `<span>${I('image-plus')}立ち絵を<br>足す</span>`}</button>
      <div class="porside">
        <button type="button" class="btn" data-act="porAdd"${L.length >= max ? ' disabled' : ''}>${I('image-plus')}${L.length ? '差分を足す' : '立ち絵を足す'}</button>
        ${q ? `<button type="button" class="btn" data-act="porEdit">${I('move')}位置と大きさ</button>` : ''}
        ${L.length > 1 ? `<div class="porlist" role="radiogroup" aria-label="キャラカードに使う立ち絵">${L.map((x, i) => `<label class="porth" title="${esc(porName(x, i))}" style="--pc:${pcc(s)}"><input type="radio" name="porpick" value="${i}" data-por-pick${i === cur ? ' checked' : ''} aria-label="${esc(porName(x, i))}の立ち絵を使う">${archSvg(x, 'porclip-t' + i)}</label>`).join('')}</div>` : ''}
        ${L.some(x => !String(x.src).startsWith('data:')) ? `<p class="msg bad" role="status">${I('circle-x')}画像を読み出せない立ち絵があります。消して入れ直してください（書き出すファイルには入りません）</p>` : ''}
        <p class="hint">${q ? '立ち絵を押すと、位置と大きさを変えられます' : 'キャラカードの窓に入ります'}</p>
      </div>`;
  }
  const redrawPortraits = () => { const box = $('#porBox'), s = sh(); if (box && s) box.innerHTML = portraitUi(s); if (porDlg && porDlg.open) peRender(); };

  // ---- 立ち絵の調整（ドラッグで位置・ホイールや指2本で大きさ・差分の名前・画像の変更）
  // 位置と大きさは数（倍率とずらした量）だけを保存して、画像は切り抜かない
  let porDlg = null, porMode = 'add', porFileEl = null;
  const peCur = () => { const s = sh(); return s && s.portraits.length ? s.portraits[Math.min(s.portraitIndex | 0, s.portraits.length - 1)] : null; };
  function porFile() {
    if (porFileEl) return porFileEl;
    porFileEl = document.createElement('input'); porFileEl.type = 'file'; porFileEl.accept = 'image/*'; porFileEl.hidden = true; porFileEl.id = 'porFile';
    document.body.appendChild(porFileEl);
    porFileEl.addEventListener('change', async () => {
      const t = porFileEl; if (!t.files || !t.files[0]) return;
      const file = t.files[0], mode = porMode; t.value = '';
      const s = sh(); if (!s) return;
      let src, a; try { src = await DH_PORTRAIT.shrink(file); a = await DH_PORTRAIT.aspect(src); } catch (err) { toast(err && err.message || '画像を読めませんでした', { kind: 'bad' }); return; }
      if (sh() !== s) return;
      // 先に IndexedDB へ置く（置けたら、ブラウザ保存には目印だけが入るので、容量がいっぱいになりにくい）
      try { await ST.putImage(src); } catch (err) { /* 置けない環境では、これまでどおりブラウザ保存に直接入れる */ }
      if (sh() !== s) return;
      const frameDef = a > 0 ? { a, x: 0, y: 0, z: 1 } : {};
      if (mode === 'replace' && s.portraits.length) {
        const at = Math.min(s.portraitIndex | 0, s.portraits.length - 1), before = s.portraits[at];
        s.portraits[at] = Object.assign({ id: before.id, src, name: before.name || '' }, frameDef); touch();
        if (!saveNow(true)) { s.portraits[at] = before; saveNow(); toast('ブラウザの保存の容量がいっぱいで、画像を変えられませんでした。ほかの立ち絵を消すか、別の画像にしてください', { kind: 'bad', ms: 10000 }); }
        else toast(`画像を変えました（約${DH_PORTRAIT.kb(src)}KB）`);
        redrawPortraits(); update(); return;
      }
      if (s.portraits.length >= ST.PORTRAIT_MAX) { toast(`立ち絵は${ST.PORTRAIT_MAX}枚までです`, { kind: 'bad' }); return; }
      s.portraits.push(Object.assign({ id: ST.newId(), src, name: s.portraits.length ? '' : '通常' }, frameDef)); s.portraitIndex = s.portraits.length - 1; touch();
      if (!saveNow(true)) {
        s.portraits.pop(); s.portraitIndex = Math.max(0, s.portraits.length - 1); saveNow();
        toast('ブラウザの保存の容量がいっぱいで、立ち絵を足せませんでした。ほかの立ち絵を消すか、別の画像にしてください', { kind: 'bad', ms: 10000 });
        redrawPortraits(); update(); return;
      }
      toast(`立ち絵を足しました（約${DH_PORTRAIT.kb(src)}KB）`);
      redrawPortraits(); update(); peOpen();
    });
    return porFileEl;
  }
  function pePick(mode) { porMode = mode; porFile().click(); }

  function peEnsure() {
    if (porDlg) return porDlg;
    porDlg = document.createElement('dialog'); porDlg.className = 'pordlg'; porDlg.id = 'porDlg'; porDlg.setAttribute('aria-labelledby', 'pordlg-h');
    const A = DH_PORTRAIT.arch(PW, PH), g = [1, 2].map(k => `<line x1="${PW * k / 3}" y1="0" x2="${PW * k / 3}" y2="${PH}"/><line x1="0" y1="${PH * k / 3}" x2="${PW}" y2="${PH * k / 3}"/>`).join('');
    porDlg.innerHTML = `<div class="pordlg-in">
      <div class="pordlg-top"><h3 id="pordlg-h">立ち絵の位置と大きさ</h3><button type="button" class="btn icon" data-pe="close" aria-label="閉じる">${I('x')}</button></div>
      <div class="pe-stage" tabindex="0" role="group" aria-label="立ち絵の位置。矢印キーで動かす、＋と−で大きさ、0でリセット" aria-describedby="pe-how">
        <svg viewBox="-80 -36 ${PW + 160} ${PH + 72}"><defs><clipPath id="pe-clip"><path d="${A}"/></clipPath></defs>
          <path class="porbg" d="${A}"/><g class="pe-ghost"></g><g clip-path="url(#pe-clip)" class="pe-in"></g>
          <g class="pe-grid" clip-path="url(#pe-clip)" hidden>${g}<line class="mid" x1="${PW / 2}" y1="0" x2="${PW / 2}" y2="${PH}"/></g><path class="poredge" d="${A}"/></svg>
      </div>
      <p class="hint" id="pe-how">ドラッグで位置／ホイールや指2本で大きさ。窓の外のうすい所はキャラカードに出ません</p>
      <div class="pe-zoom"><button type="button" class="btn icon" data-pe="zout" aria-label="小さくする">${I('minus')}</button><input type="range" data-pe="range" min="${DH_PORTRAIT.Z_MIN}" max="${DH_PORTRAIT.Z_MAX}" step="0.01" aria-label="大きさ"><button type="button" class="btn icon" data-pe="zin" aria-label="大きくする">${I('plus')}</button><input ${COARSE ? 'type="number"' : 'type="text" autocomplete="off"'} data-pe="num" min="${DH_PORTRAIT.Z_MIN}" max="${DH_PORTRAIT.Z_MAX}" step="0.01"${NUM_KB ? ' inputmode="decimal"' : ''} aria-label="大きさの倍率"></div>
      <div class="row pe-tools"><label class="pe-ckl"><input type="checkbox" data-pe="grid">グリッド</label><button type="button" class="btn sm" data-pe="fit">全身を入れる</button><button type="button" class="btn sm" data-pe="reset">リセット</button></div>
      <div class="row pe-color"><span>イメージカラー</span><label class="sw swc on pe-sw"><input type="color" data-pe="color" aria-label="イメージカラー（PCの色）"><span class="swd" aria-hidden="true"></span></label><button type="button" class="btn sm" data-pe="colorReset">番号の色に戻す</button></div>
      <h4 class="pe-h">差分</h4>
      <div class="pe-vars"></div>
      <p class="hint pe-size"></p>
      <div class="row pe-end"><button type="button" class="btn pri" data-pe="close">できた</button></div>
    </div>`;
    document.body.appendChild(porDlg);
    porDlg.addEventListener('close', () => { redrawPortraits(); $('#porBox .porbig')?.focus(); });
    porDlg.addEventListener('click', e => {
      if (e.target === porDlg) { porDlg.close(); return; }
      const b = e.target.closest('[data-pe]'); if (!b || b.tagName === 'INPUT') return;
      const s = sh(), q = peCur(); const k = b.dataset.pe;
      if (k === 'close') { porDlg.close(); return; }
      if (k === 'add') { pePick('add'); return; }
      if (!s || !q) return;
      if (k === 'zin' || k === 'zout') peZoom((q.z || 1) * (k === 'zin' ? 1.1 : 1 / 1.1));
      else if (k === 'reset') { Object.assign(q, { x: 0, y: 0, z: 1 }); peCommit(); }
      else if (k === 'fit') { const z = DH_PORTRAIT.containZ(q.a, PW, PH); Object.assign(q, { z, x: 0, y: 0 }); const f = DH_PORTRAIT.frame(q, PW, PH); q.y = DH_PORTRAIT.r4((PH - f.h) / 2 / PH); peCommit(); }
      else if (k === 'colorReset') { s.pcColor = ''; touch(); update(); peRender(); }
      else if (k === 'replace') pePick('replace');
      else if (k === 'del') {
        const at = Math.min(s.portraitIndex | 0, s.portraits.length - 1), gone = s.portraits[at];
        s.portraits.splice(at, 1); s.portraitIndex = Math.max(0, Math.min(at, s.portraits.length - 1)); touch(); redrawPortraits(); update();
        toast(`立ち絵（${porName(gone, at)}）を消しました`, { undo: () => { if (sh() !== s) return; s.portraits.splice(at, 0, gone); s.portraitIndex = at; touch(); redrawPortraits(); update(); } });
        if (!s.portraits.length) porDlg.close(); else porDlg.querySelector('.pe-stage').focus();
      }
    });
    porDlg.addEventListener('input', e => {
      const t = e.target, s = sh(), q = peCur(); if (!s) return;
      if (t.dataset.pe === 'color') { if (/^#[0-9a-f]{6}$/i.test(t.value)) { s.pcColor = t.value.toLowerCase(); touch(); update(); peTint(); } return; }
      if (t.matches('[data-pe-name]')) { const L = s.portraits[+t.dataset.peName]; if (L) { L.name = t.value.replace(/[\r\n]+/g, ' ').slice(0, 20); touch(); } return; }
      if (!q) return;
      if (t.dataset.pe === 'range') peZoom(Number(t.value), true);
      if (t.dataset.pe === 'grid') porDlg.querySelector('.pe-grid').hidden = !t.checked;
    });
    porDlg.addEventListener('change', e => {
      const t = e.target, s = sh(); if (!s) return;
      if (t.dataset.pe === 'num') { const v = Number(numStr(t.value)); if (Number.isFinite(v) && v > 0) peZoom(v); else peSync(); }
      if (t.matches('[data-pe-pick]')) { s.portraitIndex = Number(t.value) || 0; touch(); peRender(); redrawPortraits(); update(); porDlg.querySelector(`[data-pe-pick][value="${s.portraitIndex}"]`)?.focus(); }
      if (t.matches('[data-pe-name]')) redrawPortraits();
    });
    // ドラッグ（指1本）で位置、指2本で大きさ
    const stage = porDlg.querySelector('.pe-stage'), svg = stage.querySelector('svg'), pts = new Map();
    let st = null;
    const unit = () => { const r = svg.getBoundingClientRect(); return (PW + 160) / r.width; }; // 画面の1ピクセル → 窓の座標
    const toWin = (cx, cy) => { const r = svg.getBoundingClientRect(), k = unit(); return [(cx - r.left) * k - 80, (cy - r.top) * k - 36]; };
    stage.addEventListener('pointerdown', e => {
      const q = peCur(); if (!q || !q.a) return;
      stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      const P = [...pts.values()];
      st = P.length === 1 ? { kind: 'move', x0: P[0][0], y0: P[0][1], qx: q.x || 0, qy: q.y || 0 }
        : { kind: 'pinch', d0: Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]) || 1, z0: q.z || 1, base: Object.assign({}, q) };
      stage.classList.add('drag');
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !st) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      const q = peCur(); if (!q) return; const P = [...pts.values()], k = unit();
      if (st.kind === 'move' && P.length === 1) { q.x = DH_PORTRAIT.r4(DH_PORTRAIT.clamp(st.qx + (P[0][0] - st.x0) * k / PW, -3, 3, 0)); q.y = DH_PORTRAIT.r4(DH_PORTRAIT.clamp(st.qy + (P[0][1] - st.y0) * k / PH, -3, 3, 0)); peDraw(); }
      if (st.kind === 'pinch' && P.length >= 2) { const d = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]); const [mx, my] = toWin((P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2); Object.assign(q, DH_PORTRAIT.zoomAt(st.base, PW, PH, st.z0 * d / st.d0, mx, my)); peDraw(); peSync(); }
    });
    const up = e => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (!pts.size) { st = null; stage.classList.remove('drag'); peCommit(); } else { const q = peCur(), P = [...pts.values()]; st = { kind: 'move', x0: P[0][0], y0: P[0][1], qx: q.x || 0, qy: q.y || 0 }; } };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', e => { const q = peCur(); if (!q || !q.a) return; e.preventDefault(); const [mx, my] = toWin(e.clientX, e.clientY); peZoom((q.z || 1) * Math.exp(-e.deltaY * 0.0015), false, mx, my); }, { passive: false });
    stage.addEventListener('keydown', e => {
      const q = peCur(); if (!q || !q.a) return; const st2 = e.shiftKey ? 0.05 : 0.01;
      const mv = { ArrowLeft: [-st2, 0], ArrowRight: [st2, 0], ArrowUp: [0, -st2], ArrowDown: [0, st2] }[e.key];
      if (mv) { e.preventDefault(); q.x = DH_PORTRAIT.r4(DH_PORTRAIT.clamp((q.x || 0) + mv[0], -3, 3, 0)); q.y = DH_PORTRAIT.r4(DH_PORTRAIT.clamp((q.y || 0) + mv[1], -3, 3, 0)); peCommit(); return; }
      if (e.key === '+' || e.key === '=' || e.key === ';') { e.preventDefault(); peZoom((q.z || 1) * 1.1); }
      else if (e.key === '-') { e.preventDefault(); peZoom((q.z || 1) / 1.1); }
      else if (e.key === '0') { e.preventDefault(); Object.assign(q, { x: 0, y: 0, z: 1 }); peCommit(); }
    });
    return porDlg;
  }
  function peZoom(z, fromRange, px, py) { const q = peCur(); if (!q || !q.a) return; Object.assign(q, DH_PORTRAIT.zoomAt(q, PW, PH, z, px, py)); peDraw(); peSync(fromRange); clearTimeout(peZoom.t); peZoom.t = setTimeout(peCommit, 250); }
  function peCommit() {
    peDraw(); peSync(); touch(); const box = $('#porBox'), s = sh(); if (box && s) box.innerHTML = portraitUi(s);
    // ダイアログの差分の一覧でも、選んでいる1枚の小さな絵を合わせる
    const q = peCur(), th = porDlg && porDlg.querySelector('.pe-var.on .porth svg');
    if (q && th) { const i = Math.min(s.portraitIndex | 0, s.portraits.length - 1); th.outerHTML = archSvg(q, 'pe-t' + i); }
  }
  function peSync(skipRange) { if (!porDlg) return; const q = peCur(), z = q && q.z || 1; const r = porDlg.querySelector('[data-pe="range"]'), n = porDlg.querySelector('[data-pe="num"]'); if (!skipRange) r.value = z; if (document.activeElement !== n) n.value = z.toFixed(2); }
  function peTint() { const s = sh(); if (!porDlg || !s) return; porDlg.style.setProperty('--pc', pcc(s)); const c = porDlg.querySelector('[data-pe="color"]'); if (document.activeElement !== c) c.value = hexOk(s.pcColor) ? s.pcColor : PCHEX[s.pcNo] || '#c89640'; porDlg.querySelector('.pe-sw').style.setProperty('--pc', hexOk(s.pcColor) ? s.pcColor : pcc(s)); porDlg.querySelector('[data-pe="colorReset"]').hidden = !hexOk(s.pcColor); }
  // 窓の中と外（うすく）に同じ画像を描く。動かしている間は、画像を作り直さずに位置だけ変える
  function peDraw() {
    if (!porDlg) return; const q = peCur(); const ghost = porDlg.querySelector('.pe-ghost'), inn = porDlg.querySelector('.pe-in');
    if (!q) { ghost.innerHTML = inn.innerHTML = ''; return; }
    const f = DH_PORTRAIT.frame(q, PW, PH);
    if (ghost.dataset.src !== q.id + q.src.length || !ghost.firstElementChild) { ghost.innerHTML = inn.innerHTML = DH_PORTRAIT.svgImage(q, PW, PH); ghost.dataset.src = q.id + q.src.length; }
    if (f) [ghost.firstElementChild, inn.firstElementChild].forEach(im => { im.setAttribute('x', f.x.toFixed(2)); im.setAttribute('y', f.y.toFixed(2)); im.setAttribute('width', f.w.toFixed(2)); im.setAttribute('height', f.h.toFixed(2)); im.setAttribute('preserveAspectRatio', 'none'); });
  }
  function peRender() {
    const s = sh(); if (!porDlg || !s) return; const L = s.portraits, cur = Math.min(s.portraitIndex | 0, L.length - 1), max = ST.PORTRAIT_MAX;
    porDlg.querySelector('.pe-ghost').dataset.src = '';
    peDraw(); peSync(); peTint();
    const total = L.reduce((a, q) => a + DH_PORTRAIT.kb(q.src), 0);
    porDlg.querySelector('.pe-vars').innerHTML = `<div class="pe-list" role="radiogroup" aria-label="調整する立ち絵（キャラカードにもこれが入ります）">${L.map((q, i) => `<div class="pe-var${i === cur ? ' on' : ''}">
        <label class="porth" style="--pc:${pcc(s)}"><input type="radio" name="pepick" value="${i}" data-pe-pick${i === cur ? ' checked' : ''} aria-label="${esc(porName(q, i))}の立ち絵を選ぶ">${archSvg(q, 'pe-t' + i)}</label>
        <div class="pe-varb"><input type="text" data-pe-name="${i}" value="${esc(q.name || '')}" maxlength="20" placeholder="例：通常" aria-label="${i + 1}枚目の差分の名前">
          ${i === cur ? `<div class="row"><button type="button" class="btn sm" data-pe="reset">リセット</button><button type="button" class="btn sm" data-pe="replace">画像を変更</button><button type="button" class="btn sm danger" data-pe="del">削除</button></div>` : ''}</div></div>`).join('')}</div>
      ${L.length < max ? `<button type="button" class="pe-add" data-pe="add">${I('plus')}<span>差分を追加</span></button>` : ''}`;
    porDlg.querySelector('.pe-size').textContent = `${L.length}／${max}枚・約${total}KB。ブラウザに保存できるよう、小さく縮めて保存しています。キャラシコードとURLには入りません（JSONファイルとまるごと控えには入ります）。`;
  }
  async function peOpen() {
    const s = sh(); if (!s || !s.portraits.length) return; const d = peEnsure();
    // 前の版で足した立ち絵は、画像の比を調べてから位置と大きさを使えるようにする
    await Promise.all(s.portraits.filter(q => !(q.a > 0) && q.src.startsWith('data:')).map(async q => { const a = await DH_PORTRAIT.aspect(q.src); if (a > 0) Object.assign(q, { a, x: 0, y: 0, z: 1 }); }));
    peRender(); if (!d.open) d.showModal(); d.querySelector('.pe-stage').focus();
  }

  function corruptionBoxes(s) {
    const max = C.calc(s).corruptionMax;
    return `<div class="row corr">${s.corruption.slice(0, max).map((_, i) => {
      const last = i === max - 1;
      return `<label class="ckl${last ? ' last' : ''}"><input type="checkbox" data-p="corruption.${i}"${s.corruption[i] ? ' checked' : ''} aria-label="堕落P ${i + 1}つ目${last ? '（最後の1つ）' : ''}"></label>`;
    }).join('')}</div>`;
  }

  function renderEdit() {
    const s = sh(); if (!s) return;
    let h = '';
    // 基本情報
    h += sec('s-basic', '基本情報', '', `<div class="g8 basic">`
      + fld('PC名', inp('name', 'PC名', { ph: '名前なし' }), 's3')
      + fld('PL名', inp('pl', 'PL名', { ph: '例：あなたの名前' }), 's3')
      + `<div class="fld s2 moneyf"><div class="flab"><span aria-hidden="true">所持金</span><a href="#s-money" data-jump class="hint" title="所持金は収支の記録から計算されます">収支の記録へ</a></div><div class="unit moneyv" role="group" aria-label="所持金"><output class="out big" data-o="v:money"></output><small>Di</small></div></div>`
      + fld('種族', sel('race', '種族', [['', '選んでください'], ...Object.keys(D.RACES)]), 's2 racef')
      + fld('性別', inp('sex', '性別', { ph: '例：不明' }), 's1')
      + fld('年齢', inp('age', '年齢', { ph: '例：27' }), 's2')
      + fld('所属紫杯連', inp('affiliation', '所属紫杯連', { ph: '例：砂塵の紫杯連' }), 's3')
      + fld('種族能力', `<textarea data-p="raceAbilities" data-lines aria-label="種族能力（1行に1つ）" rows="2" placeholder="1行に1つずつ書けます">${esc((s.raceAbilities || []).join('\n').replace(/\n+$/, ''))}</textarea>`, 's8')
      + s.creeds.map((c, i) => fld(`信条${i + 1}`, `<div class="creed">${inp(`creeds.${i}.n`, `信条${i + 1}`, { ph: i ? '例：弱い者を見捨てること' : '例：受けた恩は必ず返す' })}${sel(`creeds.${i}.v`, `信条${i + 1}の肯定・否定`, ['肯定', '否定'])}</div>`, 's4')).join('')
      + `<div class="fld s8 corrpc">${fld('堕落P', corruptionBoxes(s))}`
      + `<fieldset class="fld swatches${hexOk(s.pcColor) ? ' custom' : ''}"><legend>PCの色</legend><div class="row">${[1, 2, 3, 4, 5].filter(n => n <= tbl().slots || String(n) === String(s.pcNo)).map(n => `<label class="sw" style="--pc:${PCC[n]}"><input type="radio" name="pcno" value="${n}" data-p="pcNo"${String(s.pcNo) === String(n) ? ' checked' : ''}><span class="swd" aria-hidden="true"></span><span class="sr">PC${n}（${PCN[n]}）</span></label>`).join('')}<label class="sw swc${hexOk(s.pcColor) ? ' on' : ''}" data-o="pcswatch" style="--pc:${hexOk(s.pcColor) ? s.pcColor : 'transparent'}" title="色を自分で選ぶ"><input type="color" data-p="pcColor" value="${esc(hexOk(s.pcColor) ? s.pcColor : PCHEX[s.pcNo] || '#c89640')}" aria-label="PCの色を自分で選ぶ"><span class="swd" aria-hidden="true"></span></label><button type="button" class="btn sm" data-act="pcColorReset"${hexOk(s.pcColor) ? '' : ' hidden'}>番号の色に戻す</button><span class="hint" data-o="pcname"></span></div></fieldset></div>`
      + `<div class="fld s8 pormemo"><div class="porw" id="porBox" role="group" aria-label="立ち絵">${portraitUi(s)}</div>${fld('メモ', txt('memo', 'メモ', 'HO、口調、外見など'), 'memof')}</div>`
      + `</div>`, { help: 'はじめに種族を選ぶと、能力値の基礎値とフリーポイントが入ります。' });

    // 能力値
    const abCols = 'minmax(5em,1fr) 3em 3.6em 3em 3.6em 5em', abM = '4rem 2rem 2.8rem 2rem 2.8rem minmax(3rem,1fr)';
    h += sec('s-ab', '能力値', '判定数＝基礎＋P＋成長＋その他。成長は「総ランク成長」（ランク40以上）から自動で入ります',
      `<div class="abwrap"><div class="abtab"><div class="lh keep ab" style="--cols:${abCols};--mcols:${abM}" aria-hidden="true"><div>能力値</div><div class="num">基礎</div><div class="num">P</div><div class="num">成長</div><div class="num">その他</div><div class="num">判定数</div></div>`
      + D.ABILITIES.map(a => `<div class="lr keep ab" style="--cols:${abCols};--mcols:${abM}">${cell('', `<span class="nm">${a}</span>`, 'full')}${cell('基礎', out(`ab:${a}:base`))}${cell('P', inp(`abilities.${a}.p`, `${a}のP`, { num: true, blank0: true }))}${cell('成長', out(`ab:${a}:grow`))}${cell('その他', inp(`abilities.${a}.other`, `${a}のその他`, { num: true, blank0: true }))}${cell('判定数', out(`ab:${a}:dice`, 'big'))}</div>`).join('')
      + `<p class="formula" data-o="pinfo"></p><p class="manline" data-man="ab" hidden></p></div><figure class="radar" data-radar></figure></div>`, { help: terms('dice', 'p') });

    // 戦闘能力値
    const btCols = 'minmax(6.5em,1fr) 3.2em 3.6em 3.6em 4.4em;--mcols:minmax(5rem,1fr) 2.6rem 3rem 3rem 3.4rem';
    // 生命力・気力・イニシアチブを同じ列（成長・その他・魔具など・合計）で並べる。成長＝成長の記録＋総ランク成長
    const btRow = (nm, f, grow, other, item, total) => `<div class="lr keep bt" style="--cols:${btCols}">${cell('', `<span class="nm">${nm}</span><span class="formula inl" data-o="f:${f}"></span>`, 'full nmf')}${cell('成長', out(grow))}${cell('その他', other)}${cell('魔具など', item)}${cell('合計', out(total, 'big'))}</div>`;
    h += sec('s-bt', '戦闘能力値', '',
      `<div class="lh keep bt" style="--cols:${btCols}" aria-hidden="true"><div></div><div class="num">成長</div><div class="num">その他</div><div class="num">魔具など</div><div class="num">合計</div></div>`
      + btRow('生命力', 'hp', 'g:hpGrowAll', inp('hp.other', '生命力のその他', { num: true, blank0: true }), inp('hp.item', '生命力の魔具などの補正', { num: true, blank0: true }), 'v:hp')
      + btRow('気力', 'mp', 'g:mpGrowAll', inp('mp.other', '気力のその他', { num: true, blank0: true }), inp('mp.item', '気力の魔具などの補正', { num: true, blank0: true }), 'v:mp')
      + btRow('イニシアチブ', 'init', 'g:rankInit', inp('init.other', 'イニシアチブのその他', { num: true, blank0: true }), inp('init.item', 'イニシアチブの魔具などの補正', { num: true, blank0: true }), 'v:init')
      + `<p class="formula" data-o="f:move"></p><p class="manline" data-man="bt" hidden></p>`
      + `<p class="note mt6">合計＝能力値の部分＋成長＋その他＋魔具など。成長は、成長の記録（振ったポイント×3）と総ランク成長の分が自動で入ります。</p>`,
      { help: '成長と合計は自動で出ます。装備や特別な効果で増減する分だけ、「その他」「魔具など」に入れてください。' });

    // 術技
    h += sec('s-arts', '術技', '合計ランクは「闘技・魔術」のランクを足して自動で出ます',
      rows('arts', 'minmax(8em,1.4fr) minmax(7em,1fr) 4.5em 3em 5em auto',
        [['術技'], ['対応能力'], ['合計ランク', 'num'], ['Lv', 'num'], ['判定数', 'num']],
        (a, i) => cell('術技', sel(`arts.${i}.n`, `${i + 1}つ目の術技`, [['', '例：刀術'], ...D.ARTS, ...(a.n && !D.ARTS.includes(a.n) ? [a.n] : [])]), 'full')
          + cell('対応能力', sel(`arts.${i}.ab`, `${a.n || i + 1 + 'つ目の術技'}の対応能力`, ABS))
          + cell('合計ランク', out(`art:${i}:rank`)) + cell('Lv', out(`art:${i}:lv`)) + cell('判定数', out(`art:${i}:dice`, 'big')),
        '術技', a => a.n, 'ma'), { help: terms('dice'), empty: s.arts.length ? '' : addBtn('arts', '術技') });

    // 一般技能
    const skCols = 'minmax(6em,1fr) 3em 3.4em 3em 5em 5.5em;--mcols:minmax(4.2rem,1fr) 1.8rem 2.6rem 1.8rem 3rem 4rem';
    const skHead = `<div class="lh keep sk" style="--cols:${skCols}" aria-hidden="true"><div>技能</div><div class="num">基本</div><div class="num">作成時</div><div class="num">成長</div><div class="num">判定数</div><div class="num">補正</div></div>`;
    const skRow = (k, n, base, lvP, modP) => `<div class="lr keep sk"${k.startsWith('sk:') ? ` data-sk="${esc(n)}"` : ''} style="--cols:${skCols}">${cell('', `<span class="nm">${esc(n)}</span>`, 'full')}${cell('基本', out(`${k}:base`))}${cell('作成時', inp(lvP, `${n}の作成時のレベル`, { num: true, blank0: true }))}${cell('成長', out(`${k}:lvGrow`, 'grow'))}${cell('判定数', out(`${k}:dice`, 'big'))}${cell('補正', modInp(modP, `${n}の補正`))}</div>`;
    h += sec('s-sk', '一般技能', 'レベル＝作成時（術技で習得したものなど）＋成長（成長の記録から自動）。補正は判定のときの修正値になります',
      // 左の列＝筋力・敏捷力・精神力、右の列＝強靭力・感覚・知力。列ごとに上から詰めて、短いまとまりの下に隙間ができないようにする
      // （1列のときは order で元の順「筋力→強靭力→敏捷力…」に戻す）
      `<div class="row sktools">${skFewEBtn()}<span class="hint" data-skfewn></span></div>`
      + '<div class="sgrid">' + [0, 1].map(col => '<div class="scol">' + D.ABILITIES.map((a, k) => {
        if (k % 2 !== col) return '';
        const L = D.GENERAL_SKILLS.filter(x => x.ab === a);
        return `<div class="sgrp" style="order:${k}"><h4>${a}<small>判定数 <span data-o="ab:${a}:dice"></span></small></h4>${skHead}${L.map(x => skRow(`sk:${x.n}`, x.n, null, `skills.${x.n}.lv`, `skills.${x.n}.mod`)).join('')}</div>`;
      }).join('') + '</div>').join('') + '</div>'
      + `<div class="sgrp own"><h4>自分で足した一般技能<small>コネなど。名前は自由に書いて、対応能力を選ぶ（「-」なら判定なし）</small></h4>`
      + rows('connections', 'minmax(7em,1.2fr) minmax(5.5em,1fr) 3em 3.4em 3em 5em 5.5em auto',
        [['名前'], ['対応能力'], ['基本', 'num'], ['作成時', 'num'], ['成長', 'num'], ['判定数', 'num'], ['補正', 'num']],
        (c, i) => cell('名前', inp(`connections.${i}.n`, `${i + 1}つ目の足した一般技能の名前`, { ph: '例：所属紫杯連、部下' }), 'full') + cell('対応能力', sel(`connections.${i}.ab`, `${c.n || i + 1 + 'つ目の足した一般技能'}の対応能力`, ABS))
          + cell('基本', out(`cn:${i}:base`)) + cell('作成時', inp(`connections.${i}.lv`, `${c.n}の作成時のレベル`, { num: true, blank0: true })) + cell('成長', out(`cn:${i}:lvGrow`, 'grow'))
          + cell('判定数', out(`cn:${i}:dice`, 'big')) + cell('補正', modInp(`connections.${i}.mod`, `${c.n}の補正`)),
        '一般技能', c => c.n) + `</div>`, { help: terms('dice', 'ach', 'mod') });

    // 戦闘技能
    h += sec('s-cb', '戦闘技能', '作成時は、防御か避けに1レベル、精神抵抗に1レベル。防御・避けは基準値3で固定、避けには盾の修正が足されます',
      skHead + D.COMBAT_SKILLS.map(x => skRow(`cb:${x.n}`, x.n, null, `combat.${x.n}.lv`, `combat.${x.n}.mod`)).join(''), { help: terms('std3', 'dice', 'mod') });

    // 闘技・魔術
    h += sec('s-sp', '闘技・魔術', `${s.spells.length}件`, `<div class="items">${s.spells.map((x, i) => `<div class="item" data-row="spells-${i}">
      <div class="ihead"><button type="button" class="itog" data-act="tog" data-list="spells" data-i="${i}" aria-expanded="${S.open.has(x)}" aria-controls="ib-spells-${i}">${I('chevron-down', 'chev')}<b>${esc(x.n || (i + 1) + 'つ目')}</b><span class="isub">${esc(`${x.art || '術技なし'}・ランク${x.rank || 0}`)}</span></button><button type="button" class="ib goroll" data-act="goRoll" data-k="m:${i}" aria-label="${esc((x.n || (i + 1) + 'つ目') + 'で判定する')}" title="この闘技・魔術で判定">${I('dice-5')}</button>${ctl('spells', i, s.spells.length, x.n).replace('ctl full', 'ctl')}</div>
      <div class="g8 ibody" id="ib-spells-${i}"${S.open.has(x) ? '' : ' hidden'}>${fld('名称', inp(`spells.${i}.n`, '名称', { ph: '例：三日月斬り' }), 's3')}${fld('術技', artSel(`spells.${i}.art`, '術技', x.art, '選んでください') + `<span class="warn" data-o="sp:${i}"></span>`, 's2')}${fld('ランク', inp(`spells.${i}.rank`, 'ランク', { num: true }), 's1')}
      ${fld('機会', sel(`spells.${i}.when`, '機会', [...WHEN, ...(x.when && !WHEN.includes(x.when) ? [x.when] : [])]), 's2')}<div class="s8 sprow">${fld('範囲', inp(`spells.${i}.area`, '範囲', { ph: '例：単体' }))}${fld('射程', inp(`spells.${i}.range`, '射程', { ph: '例：20m' }))}${fld('時間', inp(`spells.${i}.time`, '時間', { ph: '例：1ラウンド' }))}${fld('消費', inp(`spells.${i}.cost`, '消費', { ph: '例：気力4' }))}<div class="fld palck"><label class="ckl"><input type="checkbox" data-p="spells.${i}.pal"${x.pal !== false ? ' checked' : ''}>チャットパレットに表示</label></div></div>
      ${fld('効果', txt(`spells.${i}.eff`, '効果', '例：達成数に+1'), 's8')}</div></div>`).join('')}</div><div class="row add">${addBtn('spells', '闘技・魔術')}${togAll('spells')}</div>`,
      { help: '名前を押すと、機会・射程・効果などの欄が開きます。ダイスの印を押すと、その闘技・魔術の判定に進みます。', empty: s.spells.length ? '' : addBtn('spells', '闘技・魔術') });

    // 武器
    h += sec('s-wp', '武器', '対応能力と対応術技を選ぶと、判定数は自動（対応能力の判定数＋術技のレベル）。基準値は左から牽制・通常・渾身', `<div class="items">${s.weapons.map((w, i) => `<div class="item" data-row="weapons-${i}">
      <div class="ihead"><button type="button" class="itog" data-act="tog" data-list="weapons" data-i="${i}" aria-expanded="${S.open.has(w)}" aria-controls="ib-weapons-${i}">${I('chevron-down', 'chev')}<b>${esc(w.n || (i + 1) + 'つ目')}</b><span class="isub">${esc(wpSub(w))}</span></button><button type="button" class="ib goroll" data-act="goRoll" data-k="w:${i}:${esc(w.n)}" aria-label="${esc((w.n || (i + 1) + 'つ目') + 'で判定する')}" title="この武器で判定">${I('dice-5')}</button>${ctl('weapons', i, s.weapons.length, w.n).replace('ctl full', 'ctl')}</div>
      <div class="g8 ibody" id="ib-weapons-${i}"${S.open.has(w) ? '' : ' hidden'}>${fld('名称', inp(`weapons.${i}.n`, '名称', { ph: '例：三日月刀' }), 's4')}${fld('対応能力', sel(`weapons.${i}.ab`, '対応能力', ABS), 's2')}${fld('対応術技', artSel(`weapons.${i}.art`, '対応術技', w.art, 'なし'), 's2')}
      ${fld('備考', inp(`weapons.${i}.note`, '備考', { ph: '例：代々伝わる刀' }), 's4')}${fld('タイプ', inp(`weapons.${i}.type`, 'タイプ', { ph: '刀、剣など' }), 's2')}${fld('値段', priceCell('weapons', i, w, '武器').replace(/^<div class="" data-l="値段">/, '<div>'), 's2')}
      <div class="s4"><div class="tgdm2" role="group" aria-label="基準値とダメージ"><span></span>${R.STANCES.map(x => `<span class="th">${esc(x.name)}</span>`).join('')}<span class="rh">基準値</span>${R.STANCES.map((x, k) => inp(`weapons.${i}.tg.${k}`, `${x.name}の基準値`, { num: true })).join('')}<span class="rh">ダメージ</span>${R.STANCES.map((x, k) => inp(`weapons.${i}.dm.${k}`, `${x.name}のときの基本ダメージ`, { num: true })).join('')}</div></div>${fld('判定数', `<div class="wdice"><output class="out big" data-o="wd:${i}"></output>${inp(`weapons.${i}.dice`, '判定数（手で入れる）', { num: true })}</div>`, 's2 wdf')}</div></div>`).join('')}</div><div class="row add">${addBtn('weapons', '武器')}${togAll('weapons')}</div>`,
      { help: terms('dice'), empty: s.weapons.length ? '' : addBtn('weapons', '武器') });

    // 連撃表
    h += sec('s-combo', '連撃表', '術技ごとの連撃回数と補正',
      rows('combos', 'minmax(7em,16em) 5em 5em 5em minmax(auto,1fr);--mcols:minmax(0,1fr) 3.4rem 3.4rem 3.8rem', [['術技'], ['連撃回数', 'num'], ['増加補正', 'num'], ['チット補正', 'num']],
        (c, i) => cell('術技', artSel(`combos.${i}.art`, `${i + 1}行目の術技`, c.art, '選んでください')) + cell('連撃回数', inp(`combos.${i}.n`, `${c.art || '連撃表'}の連撃回数`, { num: true, blank0: true }))
          + cell('増加値補正', inp(`combos.${i}.inc`, `${c.art || '連撃表'}の増加値補正`, { num: true, blank0: true })) + cell('チット補正', inp(`combos.${i}.chit`, `${c.art || '連撃表'}のチット補正`, { num: true, blank0: true })),
        '連撃表の行', c => c.art, 'keep cmb')
      + `<p class="note mt12">連撃増加値＝(達成数−1)÷2（上限7）＋増加値補正。闘技チットは達成数0〜6で1、7〜で2、14〜で3、19〜で4、23〜で5。</p>`,
      { help: terms('ach', 'inc', 'chit'), empty: s.combos.length ? '' : addBtn('combos', '連撃表の行') });

    // 防具・盾
    h += sec('s-armor', '防具・盾', '装甲値＝防具＋強靭力÷2（切り上げ）＋他補正', `<div class="g8">`
      + fld('防具', sel('armor.name', '防具', [['', 'なし'], ...Object.entries(D.ARMORS).map(([k, v]) => [k, `${k}（${v.def}${v.penalty ? '・重装' : ''}）`])]), 's2')
      + fld('他補正', inp('armor.other', '装甲値の他補正', { num: true, blank0: true }), 's1')
      + fld('盾', sel('armor.shield', '盾', [['', 'なし'], ...Object.entries(D.SHIELDS).map(([k, v]) => [k, `${k}（避け+${v}）`])]), 's2')
      + fld('重装ペナルティ', chk('armor.penalty', '', '敏捷力−2・戦闘移動−10'), 's3')
      + `</div><p class="formula mt10" data-o="f:armor"></p><p class="manline" data-man="armor" hidden></p>`);

    // 魔具・獣甲（2つの表の列は同じ幅。4列目は、魔具＝装備、獣甲＝種別）
    const ITEM_COLS = '4em minmax(6em,.8fr) minmax(8em,1.7fr) 4em 6.4em auto';
    h += sec('s-items', '魔具・獣甲', '',
      `<div class="sgrp"><h4>魔具</h4>` + rows('items', ITEM_COLS, [['装備箇所'], ['名称'], ['効果'], ['装備', 'num'], ['値段']],
        (x, i) => cell('装備箇所', inp(`items.${i}.at`, `${i + 1}つ目の魔具の装備箇所`, { ph: '指1' })) + cell('名称', inp(`items.${i}.n`, `${i + 1}つ目の魔具の名称`, { ph: '例：抗魔の指輪' }))
          + cell('効果', inp(`items.${i}.eff`, `${x.n || '魔具'}の効果`, { ph: '例：抵抗に+1' }), 'full')
          + cell('装備', chk(`items.${i}.on`, `${x.n || '魔具'}を装備している`)) + priceCell('items', i, x, '魔具'),
        '魔具', x => x.n, 'mi') + `</div>`
      + `<div class="sgrp"><h4>獣甲</h4>` + rows('beasts', ITEM_COLS, [['装備箇所'], ['名称'], ['効果'], ['種別'], ['値段']],
        (x, i) => cell('装備箇所', inp(`beasts.${i}.at`, `${i + 1}つ目の獣甲の装備箇所`, { ph: '額' })) + cell('名称', inp(`beasts.${i}.n`, `${i + 1}つ目の獣甲の名称`, { ph: '例：剛角' }))
          + cell('効果', inp(`beasts.${i}.eff`, `${x.n || '獣甲'}の効果`, { ph: '例：素手のダメージ+3' }), 'full') + cell('種別', inp(`beasts.${i}.kind`, `${x.n || '獣甲'}の種別`, { ph: '攻撃' }))
          + priceCell('beasts', i, x, '獣甲'),
        '獣甲', x => x.n) + `</div>`,
      { help: '「値段」を入れてカートの印を押すと、所持金から引かれます。', empty: s.items.length || s.beasts.length ? '' : addBtn('items', '魔具') + addBtn('beasts', '獣甲') });

    // 所持品
    h += sec('s-goods', 'アイテム', '',
      rows('goods', 'minmax(6em,.9fr) minmax(8em,1.6fr) 3em 2.6em 7em auto', [['名称'], ['効果'], ['数', 'num'], ['使捨', 'num'], ['値段']],
        (g, i) => cell('名称', inp(`goods.${i}.n`, `${i + 1}つ目のアイテムの名称`, { ph: '例：縄 10m' }), 'full')
          + cell('効果', inp(`goods.${i}.eff`, `${g.n || 'アイテム'}の効果`, { ph: '例：生命力を回復する' }), 'full')
          + cell('数', inp(`goods.${i}.q`, `${g.n || 'アイテム'}の数`)) + cell('使い捨て', chk(`goods.${i}.once`, `${g.n || 'アイテム'}は使い捨て`)) + priceCell('goods', i, g, 'アイテム'),
        'アイテム', g => g.n, 'mg'),
      { help: '「値段」を入れてカートの印を押すと、値段×数が所持金から引かれます。', empty: s.goods.length ? '' : addBtn('goods', 'アイテム') });

    // 所持金・収支の記録
    h += sec('s-money', '所持金・収支の記録', '所持金は、この記録の合計で決まります',
      rows('ledger', '6.5em 8em minmax(8em,1fr) 6.5em auto', [['収入・支出'], ['金額', 'num'], ['内容'], ['残り', 'num']],
        (e, i) => cell('収入・支出', sel(`ledger.${i}.kind`, `${i + 1}行目は収入か支出か`, [['in', '収入'], ['out', '支出']]))
          + cell('金額', inp(`ledger.${i}.amount`, `${i + 1}行目の金額（Di）`, { num: true, blank0: true, ph: 'Di' }))
          + cell('内容', inp(`ledger.${i}.note`, `${i + 1}行目の内容`, { ph: '例：セッション報酬、〈抗魔〉購入' }))
          + cell('残り', out(`lg:${i}`)),
        null, e => e.note)
      + `<div class="row add">${addBtn('ledger', '収入').replace('data-list="ledger"', 'data-list="ledger" data-kind="in"').replace(I('plus'), I('circle-plus'))}${addBtn('ledger', '支出').replace('data-list="ledger"', 'data-list="ledger" data-kind="out"').replace(I('plus'), I('circle-minus'))}<button type="button" class="btn" data-act="ledgerSum"${s.ledger.length < 2 ? ' disabled' : ''}>${I('archive')}これまでの記録を1行にまとめる</button></div>`
      + `<p class="moneysum">所持金 <output class="out" data-o="v:money"></output><small>Di</small><span class="warn" data-o="moneywarn"></span></p>
      <p class="note">魔具・獣甲・アイテム・武器の「値段」を入れて、カートのボタン（${I('shopping-cart')}購入を記録）を押すと、「〇〇購入」の支出がここに足されます。アイテムは「値段×数」を引きます。記録が長くなったら「これまでの記録を1行にまとめる」で、今の所持金を1行の繰越にできます（購入済みの印はそのまま）。</p>`);

    // 成長の記録（1回ごと）：入手FPを、生命力・気力（2まで）、一般技能・戦闘技能（1つずつ）に割り振る
    const gSkills = growthSkillOpts(s);
    const gCombat = [['', '（なし）'], ...D.COMBAT_SKILLS.map(x => [C.growthKey(x.n), C.growthKey(x.n)])];
    const withCur = (opts, v) => (v && !opts.some(o => o[0] === v) ? [...opts, [v, v]] : opts);
    h += sec('s-grow', '成長の記録', `1回ごとに入手FPを割り振ります（1ポイント1FP）。生命力・気力は${D.GROWTH.hpMax}まで（1ポイント＝+${D.GROWTH.perPoint}）、一般技能・戦闘技能は1つずつ+1レベル`,
      rows('growth', '3.2em 4.6em 4.6em 4.6em minmax(7em,1fr) minmax(6em,.9fr) auto', [['回'], ['入手FP'], ['生命力'], ['気力'], ['一般技能'], ['戦闘技能']],
        (g, i) => cell('', `<span class="nm">${i + 1}回目</span>`, 'full') + cell('入手FP', inp(`growth.${i}.fp`, `成長${i + 1}回目の入手FP`, { num: true }))
          + cell('生命力', inp(`growth.${i}.hp`, `成長${i + 1}回目の生命力`, { num: true, blank0: true }))
          + cell('気力', inp(`growth.${i}.mp`, `成長${i + 1}回目の気力`, { num: true, blank0: true }))
          + cell('一般技能', sel(`growth.${i}.skill`, `成長${i + 1}回目に上げた一般技能`, withCur(gSkills, g.skill)))
          + cell('戦闘技能', sel(`growth.${i}.combat`, `成長${i + 1}回目に上げた戦闘技能`, withCur(gCombat, C.growthKey(g.combat)).map(o => o)))
          + `<div class="full line gline">${chk(`growth.${i}.reset`, `成長${i + 1}回目は堕落リセット`, '堕落リセット（総ランク成長が1点減る）')}`
          + `<label class="gdate"><span>日付</span><input ${DATE_T} data-p="growth.${i}.date" value="${esc(g.date || '')}" aria-label="成長${i + 1}回目の日付"></label>`
          + `<label class="gsm"><span>獲得ランク</span>${inp(`growth.${i}.rank`, `成長${i + 1}回目の獲得ランク`, { num: true, blank0: true })}</label>`
          // FPの使い方は「メモ」の見出しの右に（メモ欄を戦闘技能の右端まで伸ばすため）
          + `<div class="gmemo"><div class="gmemoh"><label for="gm-${i}">メモ</label><output class="guse" data-o="gu:${i}"></output></div>${inp(`growth.${i}.memo`, `成長${i + 1}回目のメモ`, { ph: '例：第3話、〈抗魔〉入手' }).replace('<input ', `<input id="gm-${i}" `)}</div></div>`,
        '成長', g => '')
      + `<p class="formula mt10" data-o="f:grow"></p><p class="note">記録した技能は、技能の欄の「成長」に自動で足されます。</p>`);

    // 総ランク成長（10ランクごと、手で入れる。ランク40以上の回は能力値も）
    const abOpts = [['', '（なし）'], ...D.ABILITIES.map(a => [a, a])];
    h += sec('s-rank', '総ランク成長', `総ランク${D.RANK_GROWTH.every}ごとに1回。入れた分が生命力・気力・イニシアチブに足されます。ランク${D.RANK_GROWTH.abilityFrom}以上の回は能力値も成長します`,
      rows('rankGrowth', '4.6em 4em 4em 4.6em minmax(6em,1fr) minmax(6em,1fr) minmax(6em,1fr) auto', [['ランク'], ['生命力'], ['気力'], ['イニシアチブ'], ['能力値成長1'], ['能力値成長2'], ['メモ']],
        (x, i) => cell('ランク', inp(`rankGrowth.${i}.rank`, `${i + 1}行目のランク`, { num: true }))
          + cell('生命力', inp(`rankGrowth.${i}.hp`, `ランク成長${i + 1}行目の生命力`, { num: true, blank0: true }))
          + cell('気力', inp(`rankGrowth.${i}.mp`, `ランク成長${i + 1}行目の気力`, { num: true, blank0: true }))
          + cell('イニシアチブ', inp(`rankGrowth.${i}.init`, `ランク成長${i + 1}行目のイニシアチブ`, { num: true, blank0: true }))
          + cell('能力値成長1', sel(`rankGrowth.${i}.ab1`, `ランク成長${i + 1}行目の能力値成長1`, abOpts))
          + cell('能力値成長2', sel(`rankGrowth.${i}.ab2`, `ランク成長${i + 1}行目の能力値成長2`, abOpts))
          + cell('メモ', inp(`rankGrowth.${i}.note`, `ランク成長${i + 1}行目のメモ`, { ph: '例：第3話のあと' })),
        '総ランク成長', x => `ランク${x.rank}`)
      + `<p class="formula mt10" data-o="rgdue"></p>`);

    // 大：生命力・気力、中：イニシアチブ・装甲値、小：そのほか
    const stats = [['生命力', 'v:hp', '', 'l'], ['気力', 'v:mp', '', 'l'], ['イニシアチブ', 'v:init', '', 'm'], ['装甲値', 'v:armor.total', '', 'm'], ['総ランク', 'v:rankTotal', '', 's'], ['戦闘移動', 'v:moveBattle', 'm', 's'], ['全力移動', 'v:moveFull', 'm', 's'], ['所持金', 'v:money', 'Di', 's']];
    const statHtml = ([l, k, u, z]) => `<div class="stat ${z}" data-stat="${k}"><span>${I(STATICON[l])}${l}</span><b><span data-o="${k}"></span>${u ? `<small>${u}</small>` : ''}</b></div>`;
    const etbl = S.db.tables.find(t => t.id === (entry() || {}).table) || tbl();
    $('#v-edit').innerHTML = `<div class="ehead"><h2 id="h-edit"><i class="pcdot" data-o="dot"></i><span data-o="name"></span><small class="tag count" title="卓：${esc(etbl.name)}">${I('dice-5')}<span class="tx">卓：${esc(etbl.name)}</span></small></h2>
      <div class="row"><button type="button" class="btn pri" data-act="code">${ICON.copy}キャラシコードをコピー</button><button type="button" class="btn" data-act="card">${I('image-down')}キャラカードを画像で保存</button><button type="button" class="btn" popovertarget="exMenu">${I('ellipsis')}ほかの書き出し</button><button type="button" class="btn" popovertarget="histMenu">${I('history')}版の履歴</button><span class="msg" id="eMsg" role="status"></span></div>
      <div class="menu" id="exMenu" popover role="group" aria-label="ほかの書き出し"><button type="button" data-act="url">${I('link')}URLをコピー（開くと読み込める）</button><button type="button" data-act="text">${I('file-text')}テキストでコピー（Discordなどに貼る）</button><button type="button" data-act="json">${ICON.dl}JSONで保存</button></div>
      <div class="menu hist" id="histMenu" popover role="group" aria-label="版の履歴"></div>
      <p class="missing" data-miss hidden></p></div>
      <nav class="mtoc" aria-label="項目へ移動（スマホ）">${SECS.map(([id, t]) => `<a href="#${id}" data-jump>${t}</a>`).join('')}</nav>
      <div class="edit"><div class="form">${h}</div>
      <aside class="side" aria-label="自動計算の結果"><div class="stats">${stats.filter(x => x[3] !== 's').map(statHtml).join('')}</div><div class="stats sub">${stats.filter(x => x[3] === 's').map(statHtml).join('')}</div>
      <nav class="toc" aria-label="項目へ移動">${SECS.map(([id, t]) => `<a href="#${id}" data-jump>${I(SECICON[id])}${t}</a>`).join('')}</nav></aside></div>`;
    refreshLists();
    update();
    fewSkills();
    measureSticky();
    watchToc();
  }
  // 目次：今いる節（上端がヘッダーの下を通り過ぎた最後の節）のリンクに印（aria-current）
  // 自分でスクロールしたら（ホイール・指・キー）、目次で選んだ節の印を外して、見えている所に合わせる
  ['wheel', 'touchmove', 'keydown'].forEach(t => addEventListener(t, e => { if (S.tocPin && (t !== 'keydown' || /^(Arrow|Page|Home|End| )/.test(e.key))) S.tocPin = null; }, { passive: true }));
  function markToc() {
    if (S.view !== 'edit') return;
    const mt = $('#v-edit .mtoc'), mh = mt && mt.offsetParent ? mt.offsetHeight : 0;
    const line = (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 0) + mh + (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--strip')) || 0) + 40;
    const secs = $$('#v-edit .sec'); if (!secs.length) return;
    let id = secs[0].id;
    secs.forEach(el => { if (el.getBoundingClientRect().top <= line) id = el.id; });
    if (innerHeight + scrollY >= document.body.scrollHeight - 2) id = secs[secs.length - 1].id; // いちばん下まで来たら最後の節
    // 目次で選んだ節は、自分でスクロールするまで印をそのままにする（ページの下のほうの節は、上まで動かせず、別の節に印が移ってしまうため）
    if (S.tocPin) { const t = document.getElementById(S.tocPin), r = t && t.getBoundingClientRect(); if (r && r.bottom > line && r.top < innerHeight) id = S.tocPin; else S.tocPin = null; }
    $$('#v-edit .toc a, #v-edit .mtoc a').forEach(a => { if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    // スマホの目次：今いる節のチップが見えるところまで横に動かす
    const ma = mt && mt.querySelector('[aria-current]');
    if (ma && mt.scrollWidth > mt.clientWidth) { const l = ma.offsetLeft - (mt.clientWidth - ma.offsetWidth) / 2; if (Math.abs(mt.scrollLeft - l) > 4) mt.scrollLeft = Math.max(0, l); }
  }
  function watchToc() { markToc(); }
  let tocRaf = 0;
  addEventListener('scroll', () => { if (!tocRaf) tocRaf = requestAnimationFrame(() => { tocRaf = 0; markToc(); }); }, { passive: true });

  // ---- 自動計算の表示を更新（入力欄は作り直さないので、入力中のフォーカスが外れない）
  function update() {
    const s = sh(); if (!s) return;
    const r = C.calc(s);
    // 能力値のレーダー：キャラの個性（形）がひと目で分かる
    $$('#v-edit [data-radar]').forEach(f => { f.innerHTML = window.DH_RADAR ? DH_RADAR.svg(D.ABILITIES.map(a => ({ label: a, v: r.abilities[a].dice })), { id: 'radar-ab', size: 236, pad: 54, tickSize: 12 }) : ''; });
    // 堕落P：埋まった割合（0〜1）。キャラシの縁がじわりと暗くなる演出に使う
    { const max = r.corruptionMax, n = s.corruption.slice(0, max).filter(Boolean).length, v = $('#v-edit');
      if (v) { v.style.setProperty('--corr', (n / max).toFixed(3)); v.dataset.corr = n >= max ? 'full' : n ? 'some' : ''; } }
    const A = a => fmt(r.abilities[a].dice);
    const artOf = i => (s.arts[i] && s.arts[i].n) ? r.arts.find(a => a.n === s.arts[i].n) : null;
    const val = k => {
      const [t, a, b] = k.split(':');
      switch (t) {
        case 'name': return short(s.name) || '名前なし';
        case 'g': return a.split('.').reduce((x, y) => (x == null ? x : x[y]), r); // 成長の合計（+つきで出す）
        case 'v': return a.split('.').reduce((x, y) => (x == null ? x : x[y]), r);
        case 'ab': return r.abilities[a][b];
        case 'art': { const o = artOf(+a); return o ? o[b] : null; }
        case 'sk': { const o = r.skills.find(x => x.n === a); return o && o[b]; }
        case 'cn': { const o = r.connections[+a]; return o && o[b]; }
        case 'cb': { const o = r.combat.find(x => x.n === a); return o && o[b]; }
        case 'sp': { const n = (s.spells[+a] || {}).art; return n && !s.arts.some(x => x.n === n) ? '「術技」の欄にない術技です（ランクが合計されません）' : ''; }
        case 'wp': {
          const w = s.weapons[+a]; if (!w) return ''; const d = R.weaponDice(w, r);
          if (d.auto) return `自動：${w.ab}${d.abDice}＋${d.art.n}Lv${d.art.lv}`;
          return '対応能力と対応術技を選ぶと自動で入ります。今は手で入れた数';
        }
        case 'wd': { const w = s.weapons[+a]; return w ? R.weaponDice(w, r).dice : null; }
        case 'lg': { let t = 0; for (let k = 0; k <= +a; k++) { const e = s.ledger[k]; if (e) t += (e.kind === 'out' ? -1 : 1) * Math.abs(Number(e.amount) || 0); } return t.toLocaleString('ja-JP'); }
        case 'gu': { const u = r.growthUse[+a]; if (!u) return ''; 
          return (u.reset ? '堕落リセット（総ランク成長−1）　' : '') + `FP 使用 ${u.used}／${u.fp}` + (u.left > 0 ? `（${u.left}余り）` : '') + (u.errs.length ? '　' + u.errs.join('、') : ''); }
        case 'rgdue': { const due = r.rankGrowthDue, have = s.rankGrowth.length;
          return `総ランク${r.rankTotal}：ランク成長は${due}回分${r.rankGrowthCut ? `（堕落リセットで−${r.rankGrowthCut}）` : ''}（入力 ${have}回）` + (have < due ? `　あと${due - have}回分を入れてください` : '') + `。合計：生命力 +${r.rankHp}・気力 +${r.rankMp}・イニシアチブ +${r.rankInit}`; }
        case 'moneywarn': return r.money < 0 ? '　所持金がマイナスです' : '';
        case 'pinfo': return r.pFree == null ? '種族を選ぶと、基礎値とフリーポイントが入ります。' : `能力値P：使用 ${r.pUsed}／未使用 ${Math.max(0, r.pLeft)}（フリーポイント ${r.pFree}。基礎＋Pは${D.ABILITY_CAP}まで）` + (r.pLeft < 0 ? `　フリーポイントより${-r.pLeft}多く振っています` : '')
          + (r.abOver.length ? `　${r.abOver.map(x => `${x}（基礎＋P ${r.abilities[x].base + r.abilities[x].p}）`).join('・')}が${D.ABILITY_CAP}を超えています。Pを減らしてください` : '')
          + (r.abilities['敏捷力'].penalty ? '　※重装ペナルティで敏捷力−2' : '');
        case 'f': return formula(a, r, s, A);
        default: return '';
      }
    };
    $$('#v-edit [data-o]').forEach(el => {
      const k = el.dataset.o;
      if (k === 'pcswatch') { el.style.setProperty('--pc', hexOk(s.pcColor) ? s.pcColor : 'transparent'); el.classList.toggle('on', hexOk(s.pcColor)); el.closest('.swatches')?.classList.toggle('custom', hexOk(s.pcColor));
        const rb = $('#v-edit [data-act="pcColorReset"]'); if (rb) rb.hidden = !hexOk(s.pcColor);
        $$('#porBox .porbig,#porBox .porth').forEach(x => x.style.setProperty('--pc', pcc(s))); peTint(); return; }
      if (k === 'dot') { el.style.setProperty('--pc', pcc(s)); el.closest('h2')?.style.setProperty('--pc', pcc(s)); return; }
      if (k === 'pcname') { el.textContent = s.pcNo ? `PC${s.pcNo}（${hexOk(s.pcColor) ? '自分で選んだ色' : PCN[s.pcNo]}）` : hexOk(s.pcColor) ? '自分で選んだ色' : ''; return; }
      const v = val(k);
      if (k.startsWith('g:') || (!k.startsWith('f:') && /:(lvGrow|grow)$/.test(k))) { el.textContent = v ? sgn(v) : v == null ? fmt(v) : '0'; el.classList.toggle('zero', !v); return; }
      if (k.startsWith('gu:')) { el.classList.toggle('warn', /まで|足りません|マイナス/.test(v)); }
      if (k === 'rgdue') { el.classList.toggle('bad-t', /あと/.test(v)); }
      const txt = (k.startsWith('sp:') || k.startsWith('wp:') || k.startsWith('f:') || k.startsWith('gu:') || k === 'rgdue' || k === 'pinfo' || k === 'moneywarn') ? (v || '') : k === 'v:money' ? Number(v).toLocaleString('ja-JP') : fmt(v);
      if (/^v:(hp|mp|init|armor|money|rankTotal)/.test(k) || el.closest('.stat')) countTo(el, txt); else el.textContent = txt;
      if (k.startsWith('wp:')) el.className = 'hint';
      if (el.classList.contains('big')) el.dataset.len = Math.min(7, String(txt).length); // 桁が多いときは文字を小さく（数は省略しない）
    });
    const bad = (r.pLeft != null && r.pLeft < 0) || r.abOver.length > 0;
    $$('[data-o="pinfo"]').forEach(el => el.classList.toggle('bad-t', bad));
    // 武器・闘技のカード見出しと、術技名の候補
    $$('#v-edit .item').forEach(el => { const [l, i] = el.dataset.row.split('-'); const x = s[l][+i]; if (!x) return;
      el.querySelector('.itog b').textContent = x.n || (+i + 1) + 'つ目';
      const warn = l === 'spells' && x.art && !s.arts.some(a => a.n === x.art);
      el.querySelector('.isub').textContent = l === 'spells' ? `${x.art || '術技なし'}・ランク${x.rank || 0}${warn ? '（術技の欄にない）' : ''}` : wpSub(x, r);
      el.querySelector('.isub').classList.toggle('warn', !!warn); });
    s.weapons.forEach((w, i) => { const auto = R.weaponDice(w, r).auto; const o = $(`#v-edit [data-o="wd:${i}"]`), n = $(`#v-edit [data-p="weapons.${i}.dice"]`);
      if (o) o.hidden = !auto; if (n && document.activeElement !== n) n.hidden = auto; });
    // 堕落リセットの回も割り振れる（総ランク成長が1回分減るだけ）
    s.rankGrowth.forEach((x, i) => ['ab1', 'ab2'].forEach(f => { const el = $(`#v-edit [data-p="rankGrowth.${i}.${f}"]`); if (!el) return;
      const ok = Number(x.rank) >= D.RANK_GROWTH.abilityFrom; el.disabled = !ok; el.title = ok ? '' : `ランク${D.RANK_GROWTH.abilityFrom}以上の回だけ選べます`; }));
    $$('#v-edit .buy').forEach(bt => { const x = s[bt.dataset.list][+bt.dataset.i]; if (!x) return;
      const kind = { items: '魔具', beasts: '獣甲', goods: 'アイテム', weapons: '武器' }[bt.dataset.list], paid = paidOf(s, x), lbl = buyLabel(s, x, kind, bt.dataset.list);
      bt.disabled = paid || !(Number(x.price) > 0); bt.classList.toggle('paid', paid); bt.setAttribute('aria-label', lbl); bt.title = lbl;
      if (bt.dataset.paid !== String(paid)) { bt.dataset.paid = String(paid); bt.innerHTML = I(paid ? 'check' : 'shopping-cart'); } }); // 押した瞬間に中身を作り直すとクリックが消えるので、変わったときだけ
    $$('[data-stat="v:money"]').forEach(el => el.classList.toggle('bad', r.money < 0));
    markManual(s);
    markMissing(s);
    fewSkills(true);
    refreshLists();
    navRender();
    // 種族が変わったら、能力値のPの上限も変わる
    $$('#v-edit [data-p$=".p"][data-num]').forEach(el => { const b = boundsOf(el.dataset.p); if (b && el.getAttribute('max') !== String(b[1])) { el.setAttribute('max', b[1]); el.title = `${b[0]}〜${b[1]}の数`; } });
    // PCの数の欄（文字の欄）は、範囲の外を自分で調べて赤くする（type="number" の :invalid と同じ見た目）
    $$('#v-edit input[data-numtxt]').forEach(el => { const t = numStr(el.value), x = Number(t), lo = el.getAttribute('min'), hi = el.getAttribute('max');
      const bad = t !== '' && (!Number.isFinite(x) || (lo != null && lo !== '' && x < Number(lo)) || (hi != null && hi !== '' && x > Number(hi)));
      if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); });
    setTitle();
  }
  // ---- 手で足した数の目印：自動計算の値に「その他」を足していたら、合計に小さな印をつけ、「計算値に戻す」を出す
  const MAN = { ab: D.ABILITIES.map(a => [`abilities.${a}.other`, a, `ab:${a}:dice`]),
    bt: [['hp.other', '生命力', 'v:hp'], ['mp.other', '気力', 'v:mp'], ['init.other', 'イニシアチブ', 'v:init']],
    armor: [['armor.other', '装甲値', 'v:armor.total']] };
  const manOn = (s, grp) => MAN[grp].filter(([p]) => Number(getP(s, p)) || 0);
  function markManual(s) {
    Object.keys(MAN).forEach(grp => {
      MAN[grp].forEach(([p, l, o]) => { const v = Number(getP(s, p)) || 0, t = v ? `手で足した数（その他 ${sgn(v)}）が入っています` : '';
        $$(`#v-edit [data-o="${o}"]`).forEach(el => { el.classList.toggle('man', !!v); if (v) el.title = t; else el.removeAttribute('title'); });
        $$(`#v-edit [data-stat="${o}"]`).forEach(el => { el.classList.toggle('man', !!v); if (v) el.title = t; else el.removeAttribute('title'); }); });
      const L = manOn(s, grp), el = $(`#v-edit [data-man="${grp}"]`); if (!el) return;
      const html = L.length ? `${I('pencil')}<span>手で足した数：${L.map(([p, l]) => `${esc(l)} ${sgn(Number(getP(s, p)))}`).join('、')}<small>（合計の右上に印がつきます）</small></span><button type="button" class="btn sm" data-act="manReset" data-grp="${grp}">${I('rotate-ccw')}計算値に戻す</button>` : '';
      if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } el.hidden = !L.length;
    });
  }
  // ---- 未入力：PC名・PL名・種族・信条・振っていない能力値P。編集のタブに数を出し、見出しの下に一覧（押すとその欄へ）
  function missingOf(s) {
    const r = C.calc(s), L = [];
    if (!s.race) L.push(['種族', 'race', 's-basic']); // 種族を選ぶと計算が動き出すので、いちばん先に
    if (!String(s.name || '').trim()) L.push(['PC名', 'name', 's-basic']);
    if (!String(s.pl || '').trim()) L.push(['PL名', 'pl', 's-basic']);
    (s.creeds || []).forEach((c, i) => { if (!String(c.n || '').trim()) L.push([`信条${i + 1}`, `creeds.${i}.n`, 's-basic']); });
    if (r.pLeft > 0) L.push([`能力値P（あと${r.pLeft}）`, `abilities.${D.ABILITIES[0]}.p`, 's-ab']);
    return L;
  }
  function markMissing(s) {
    const el = $('#v-edit [data-miss]'); if (!el) return;
    const L = missingOf(s);
    const html = L.length ? `${I('circle-help')}<span>まだ入っていない所（${L.length}）：${L.map(([l, p, sid]) => `<a href="#${sid}" data-jump data-focus="${esc(p)}">${esc(l)}</a>`).join('、')}</span>` : '';
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } el.hidden = !L.length;
    // 種族がまだなら、種族の欄を「まずここから」と目立たせる。種族かPC名が空のあいだは、コードのコピーを控えめな色に
    $('#v-edit .racef')?.classList.toggle('first', !s.race);
    $('#v-edit .ehead [data-act="code"]')?.classList.toggle('pri', !!(s.race && String(s.name || '').trim()));
  }
  // ---- 一般技能：「レベル・補正のあるものだけ」（編集）。隠した行の入力欄は残っているので、保存する中身は変わらない
  // show：入力中に使う。新しくレベルがついた行を出すだけで、消した行はその場では隠さない（書いている欄が急に消えないように）
  function fewSkills(show) {
    const s = sh(), box = $('#v-edit .sgrid'); if (!s || !box) return;
    const r = C.calc(s); let n = 0;
    r.skills.forEach(x => { const row = box.querySelector(`[data-sk="${CSS.escape(x.n)}"]`); if (!row) return;
      const k = s.skills[x.n] || {}, on = !!(Number(k.lv) || x.lvGrow || String(k.mod ?? '').trim());
      if (!S.skFewE) row.hidden = false; else if (on) row.hidden = false; else if (!show) row.hidden = true;
      if (row.hidden) n++; });
    box.querySelectorAll('.sgrp').forEach(g => { g.hidden = ![...g.querySelectorAll('[data-sk]')].some(x => !x.hidden); });
    const all = n === r.skills.length, h = $('#v-edit [data-skfewn]');
    if (h) h.textContent = !S.skFewE ? '' : all ? 'レベル・補正のある一般技能は、まだありません' : n ? `ほか${n}個を隠しています` : '';
  }
  // ---- 版の履歴の小窓の中身（開くときに作る）
  const whenStr = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function histHtml() {
    const e = entry(); if (!e) return '';
    const L = (S.hist[e.id] || []).slice(0, ST.HIST_MAX);
    if (!L.length) return `<p class="hnote">まだ前の版はありません。編集すると、変える前の版がこのブラウザに残ります（10分以上あけて編集するたびに1つ、直近${ST.HIST_MAX}版まで）。</p>`;
    return `<p class="hnote">押すと、その版に戻します。今の版も履歴に残るので、すぐに戻し直せます。</p>` + L.map((v, i) => { const d = ST.diffSections(v.data, e.data);
      return `<button type="button" data-act="histTake" data-i="${i}">${I('history')}<span><span><b>${whenStr(v.at)}</b> の版</span><small>${d.length ? '今と違う所：' + esc(d.join('・')) : '今と同じ中身'}</small></span></button>`; }).join('');
  }
  document.addEventListener('beforetoggle', e => { if (e.target.id === 'histMenu' && e.newState === 'open') e.target.innerHTML = histHtml(); }, true);

  const wpSub = (w, r) => { const d = R.weaponDice(w, r || C.calc(sh())); return `${w.ab || '-'}${w.art ? '・' + w.art : ''}・判定数${d.dice ?? 0}${d.auto ? '' : '（手入力）'}`; };
  function formula(k, r, s, A) {
    if (r.hp == null) return k === 'grow' ? '' : '種族を選ぶと計算されます。';
    switch (k) {
      // 戦闘能力値：成長・その他・魔具などは右の列に出るので、ここは元になる能力値の部分だけ
      case 'hp': return `筋力${A('筋力')}＋強靭力${A('強靭力')}×2＋20`;
      case 'mp': return `感覚${A('感覚')}＋精神力${A('精神力')}＋知力${A('知力')}＋10`;
      case 'init': return `敏捷力${A('敏捷力')}×2＋感覚${A('感覚')}`;
      case 'move': return `全力移動 ${r.moveFull}m（敏捷力×30＋50）・戦闘移動 ${r.moveBattle}m（敏捷力×5${r.armor.penalty ? '−10' : ''}）`;
      case 'armor': return `装甲値 ${r.armor.total}　＝ 防具${r.armor.def} ＋ 強靭力の半分${r.armor.half} ＋ 他補正${r.armor.other}`
        + (r.shieldBonus ? `　／避け ${sgn(r.shieldBonus)}（盾）` : '') + (r.armor.penalty ? '　／重装：敏捷力−2・戦闘移動−10' : '');
      case 'grow': { const rs = s.growth.filter(g => g.reset).length, fp = r.growthUse.reduce((t, u) => t + u.fp, 0), used = r.growthUse.reduce((t, u) => t + u.used, 0), rk = s.growth.reduce((t, g) => t + (Number(g.rank) || 0), 0);
        return `成長 ${s.growth.length}回${rs ? `（うち堕落リセット ${rs}回）` : ''}：入手FP 合計${fp}（使用${used}）・獲得ランク 合計${rk}・生命力 ＋${r.hpGrow}・気力 ＋${r.mpGrow}`; }
    }
    return '';
  }
  // 成長の記録で選べる一般技能：決まった一般技能と、自分で足した一般技能（名前のあるもの）
  const growthSkillOpts = s => [['', '（なし）'], ...[...new Set([...D.GENERAL_SKILLS.map(x => x.n), ...(s ? s.connections.map(c => c.n).filter(Boolean) : [])])].map(n => [n, n])];
  function refreshLists() {
    const s = sh();
    // 成長の記録の「一般技能」：一般技能を足したり名前を変えたりしたら、その場で選択肢に入れる（欄は作り直さない）
    const o = s ? growthSkillOpts(s) : null;
    if (s) $$('#v-edit select[data-p^="growth."][data-p$=".skill"]').forEach(el => {
      // 選択肢の並びが前と同じなら何もしない（成長が多いと、欄ごとに作り直すだけで重くなるため。innerHTML を読んで比べるのも重い）
      const v = getP(s, el.dataset.p) || '', L = (v && !o.some(x => x[0] === v) ? [...o, [v, v]] : o), sig = L.map(x => x[0]).join('\n');
      if (el._sig === sig) { if (el.value !== v) el.value = v; return; }
      el.innerHTML = L.map(([val, t]) => `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(t)}</option>`).join(''); el._sig = sig;
    });
    const opts = L => L.map(n => `<option value="${esc(n)}">`).join('');
    $('#dl-arts').innerHTML = opts(D.ARTS);
    $('#dl-myarts').innerHTML = s ? opts([...new Set(s.arts.map(a => a.n).filter(Boolean))]) : '';
    $('#dl-skills').innerHTML = opts([...D.GENERAL_SKILLS.map(x => x.n), ...(s ? s.connections.map(c => c.n) : [])]);
    $('#dl-combat').innerHTML = opts(D.COMBAT_SKILLS.map(x => x.n.replace(/\s.*$/, '')));
    // 武器の「対応術技」：術技の名前が変わっても、選択肢をその場で合わせる（入力欄は作り直さない）
    if (s) $$('#v-edit select[data-arts]').forEach(el => {
      const v = getP(s, el.dataset.p) || '';
      const html = artOpts(v, el.dataset.arts).map(([val, t]) => `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
      if (el.innerHTML !== html) el.innerHTML = html;
    });
  }

  // ---- ① 卓のセクション（一覧とGM画面の上）：今の卓を選ぶ・新しい卓を立てる・設定を変える
  const money = v => Number(v || 0).toLocaleString('ja-JP') + 'Di';
  const slotsSeg = (act, cur, lbl) => `<div class="seg" role="group" aria-labelledby="${lbl}">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-act="${act}" data-n="${k}" aria-pressed="${k === cur}">${k}人</button>`).join('')}</div>`;
  // fold：GM画面では、卓の説明を折りたたむ（スマホで最初の1画面が卓の説明だけで埋まらないように）。見出しに卓の名前とシナリオだけ出す
  function tableBar(cls = 'card', fold = false) {
    const t = tbl(), n = S.db.sheets.filter(e => e.table === t.id).length, canDel = S.db.tables.length > 1 && !n && !t.gm.length;
    const head = `<div class="shead"><h3 id="tsec-h" tabindex="-1"><span class="stepno" aria-hidden="true">1</span>卓</h3><span class="msg">遊ぶ卓（セッション）を選ぶか、新しく立てます。キャラクターシートとGM画面は卓ごとに分かれます。</span></div>`;
    // 新しい卓を立てるフォーム
    if (S.nt) {
      const d = S.nt;
      return `<section class="${cls} tsec mb16" id="step-1" aria-labelledby="tsec-h">${head}
        <div class="ntform"><h4>${ICON.plus}新しい卓を立てる</h4>
        <div class="grid mt8">
          <label class="fld"><span>卓の名前（必須）</span><input type="text" id="ntName" data-nt="name" value="${esc(d.name)}" autocomplete="off" placeholder="例：新ドキサバ2陣" aria-describedby="ntMsg"></label>
          <label class="fld w2"><span>シナリオ</span><input type="text" data-nt="scenario" value="${esc(d.scenario)}" autocomplete="off" placeholder="シナリオ名"></label>
          <label class="fld"><span>初期所持金</span><div class="unit"><input ${NUM_T} step="1" min="0" data-nt="startMoney" value="${esc(d.startMoney)}"><small>Di</small></div></label>
        </div>
        <div class="row mt12"><span id="ntSlotsLb" class="strong">PCの人数</span>${slotsSeg('ntSlots', d.slots, 'ntSlotsLb')}<span class="msg">この卓で作れるキャラクターシートの数です（あとで変えられます）</span></div>
        <div class="row mt14"><button type="button" class="btn pri" data-act="tblCreate">${I('check')}この内容で卓を立てる</button><button type="button" class="btn" data-act="tblCancel">やめる</button><span class="msg bad" id="ntMsg" role="status"></span></div></div></section>`;
    }
    const body = `<div class="row tpick"><label class="strong" for="tblSel">今の卓</label><select id="tblSel">${S.db.tables.map(x => `<option value="${esc(x.id)}"${x.id === t.id ? ' selected' : ''}>${esc(x.name || '名前のない卓')}</option>`).join('')}</select>
        <button type="button" class="btn" data-act="tblEdit" aria-expanded="${!!S.tblEdit}" aria-controls="tblForm">${I('pencil')}卓の設定を変える</button>
        <button type="button" class="btn" data-act="tblNewOpen">${ICON.plus}新しい卓を立てる</button></div>
      <dl class="tinfo"><div><dt>シナリオ</dt><dd data-ti="scenario">${esc(t.scenario || '（未設定）')}</dd></div><div><dt>PCの人数</dt><dd>${t.slots}人<small>（あと${Math.max(0, t.slots - n)}人作れる）</small></dd></div><div><dt>初期所持金</dt><dd data-ti="startMoney">${money(t.startMoney)}</dd></div></dl>
      <div id="tblForm" class="tform"${S.tblEdit ? '' : ' hidden'}>
        <h4>${I('pencil')}「${esc(t.name)}」の設定</h4>
        <div class="grid mt8">
          <label class="fld"><span>卓の名前</span><input type="text" data-tf="name" value="${esc(t.name)}" autocomplete="off"></label>
          <label class="fld w2"><span>シナリオ</span><input type="text" data-tf="scenario" value="${esc(t.scenario)}" autocomplete="off" placeholder="シナリオ名"></label>
          <label class="fld"><span>初期所持金（新しく作るキャラクターシート）</span><div class="unit"><input ${NUM_T} step="1" min="0" data-tf="startMoney" value="${esc(t.startMoney)}"><small>Di</small></div></label>
        </div>
        <div class="row mt12"><span id="lbSlots" class="strong">PCの人数</span>${slotsSeg('slots', t.slots, 'lbSlots')}
          <span class="msg">この卓で作れるキャラクターシートの数と、PC番号（PC1〜PC${t.slots}）・GM画面に並べる数です。</span></div>
        <div class="row mt12"><button type="button" class="btn" data-act="tblEdit">${I('check')}閉じる</button><button type="button" class="btn danger sm" data-act="tblDel"${canDel ? '' : ' disabled aria-describedby="tblDelNote"'}>${ICON.del}この卓を消す</button>
          ${canDel ? '' : `<span class="msg" id="tblDelNote">${S.db.tables.length > 1 ? '卓を消すには、先にキャラクターシートを別の卓へ移すか削除して、GM画面も空にしてください' : '卓が1つだけのときは消せません'}</span>`}</div>
      </div>`;
    if (fold) {
      // はじめは、GM画面にだれも並んでいないときだけ開いておく。開け閉めは、ページを開いている間だけ覚えておく
      const open = S.tblEdit || (S.gmTblOpen ?? !t.gm.length);
      return `<details class="${cls} tsec tfold mb16" id="step-1"${open ? ' open' : ''}><summary><h3 id="tsec-h">${I('dice-5')}<span class="tft">卓：<span data-tname>${esc(t.name || '名前のない卓')}</span></span><small data-ti="scenario">${esc(t.scenario || '（シナリオ未設定）')}</small></h3>${I('chevron-down', 'chev')}</summary>
        <p class="msg mt0">遊ぶ卓（セッション）を選ぶか、新しく立てます。キャラクターシートとGM画面は卓ごとに分かれます。</p>${body}</details>`;
    }
    return `<section class="${cls} tsec mb16" id="step-1" aria-labelledby="tsec-h">${head}
      ${body}</section>`;
  }
  // 開け閉めは、押したときだけ覚える（描き直しで open つきの details を入れたときにも toggle が起きるため）
  document.addEventListener('click', e => { const sm = e.target.closest && e.target.closest('details.tfold>summary'); if (sm) S.gmTblOpen = !sm.parentElement.open; }, true);
  function switchTable(id) {
    if (!S.db.tables.some(t => t.id === id)) return;
    S.db.table = id; S.nt = null; const L = tSheets();
    if (!L.some(e => e.id === S.db.current)) { S.db.current = (L[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
    S.gmTab = null; S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '', ach: '' };
    saveNow(); rerenderTableViews(); navRender();
  }
  // 段階の強調だけを、作り直さずに切り替える（区画の中の入力やボタンの操作を邪魔しない）
  function markStep(n) {
    if (S.view !== 'list' || S.step === n) return;
    S.step = n;
    $$('#v-list .stepbtn').forEach(b => { if (+b.dataset.n === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $$('#v-list .stepsec').forEach(sec => sec.classList.toggle('is-cur', sec.id === 'step-' + n));
  }
  const stepOf = el => { const sec = el && el.closest && el.closest('#v-list .stepsec'); return sec ? +sec.id.slice(5) : 0; };
  document.addEventListener('pointerdown', e => { const n = stepOf(e.target); if (n) markStep(n); }, true);
  document.addEventListener('focusin', e => { const n = stepOf(e.target); if (n) markStep(n); });
  // ①②③の帯はスクロールしても残るので、その下に区画の見出しが来るよう、ヘッダーと帯の高さをCSSに渡す
  function measureSticky() {
    const h = $('header'), f = $('#v-list .flow');
    const hh = h && getComputedStyle(h).position === 'sticky' ? h.offsetHeight : 0;
    document.documentElement.style.setProperty('--hdr', hh + 'px');
    // 編集の、項目のチップの帯と、生命力などの帯（画面の上に残るものだけ）の高さ
    const mt = $('#v-edit .mtoc'), st = $('#v-edit .side>.stats');
    document.documentElement.style.setProperty('--mtoch', (mt && mt.offsetParent ? mt.offsetHeight : 0) + 'px');
    document.documentElement.style.setProperty('--strip', (st && st.offsetParent && getComputedStyle(st).position === 'sticky' ? st.offsetHeight : 0) + 'px');
    document.documentElement.style.setProperty('--flowh', (f && f.offsetParent ? f.offsetHeight : 0) + 'px');
  }
  addEventListener('resize', measureSticky);
  const rerenderTableViews = () => { if (S.view === 'gm') renderGm(); else renderList(); };
  document.addEventListener('change', e => {
    if (e.target.id === 'tblSel') { switchTable(e.target.value); $('#tblSel')?.focus(); return; }
    const mv = e.target.dataset && e.target.dataset.move;
    if (mv && e.target.value) {
      const en = S.db.sheets.find(x => x.id === mv), to = S.db.tables.find(t => t.id === e.target.value); if (!en || !to) return;
      if (S.db.sheets.filter(x => x.table === to.id).length >= to.slots) { toast(`「${to.name}」は人数いっぱいです（PC ${to.slots}人）。「卓の設定を変える」で人数を増やしてから移してください`); e.target.value = ''; return; }
      const from = en.table; en.table = to.id;
      if (S.db.current === en.id) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
      saveNow(); renderList(); navRender();
      toast(`「${nm(en.data.name)}」を「${to.name}」へ移しました`, { undo: () => { en.table = from; saveNow(); renderList(); navRender(); } });
    }
  });
  // 卓の設定の入力（名前・シナリオ・初期所持金）
  document.addEventListener('input', e => {
    const f = e.target.dataset && e.target.dataset.tf; if (!f) return;
    const t = tbl(); t[f] = f === 'startMoney' ? Math.max(0, Number(numStr(e.target.value)) || 0) : e.target.value;
    clearTimeout(S.saveT); S.saveT = setTimeout(saveNow, 400);
    const opt = $(`#tblSel option[value="${esc(t.id)}"]`); if (opt && f === 'name') opt.textContent = t.name || '名前のない卓';
    $$(`[data-ti="${f}"]`).forEach(dd => { dd.textContent = f === 'startMoney' ? money(t.startMoney) : (t[f] || '（未設定）'); });
    if (f === 'name') $$('[data-tname]').forEach(el => { el.textContent = t.name || '名前のない卓'; });
  });
  // 新しい卓のフォームの入力
  document.addEventListener('input', e => {
    const f = e.target.dataset && e.target.dataset.nt; if (!f || !S.nt) return;
    S.nt[f] = f === 'startMoney' ? Math.max(0, Number(numStr(e.target.value)) || 0) : e.target.value;
    if (f === 'name' && e.target.value.trim()) $('#ntMsg').textContent = '';
  });

  // ---- 一覧画面
  // ---- 控え（まるごとJSON）のおすすめ
  // 最後の控えのあとにキャラシが変わっていて、控えから3日以上たったら（一度も取っていなければすぐ）、一覧の上に小さな帯で知らせる。
  // 「あとで」を押したら3日は出さない。ブラウザによっては、しばらく開かないと保存データが消されることがあるため（Safari は7日）
  const DAY = 864e5, BACKUP_EVERY = 3 * DAY;
  const lastChange = () => Math.max(0, ...S.db.sheets.map(e => e.updatedAt || 0));
  const daysAgo = t => Math.floor((Date.now() - t) / DAY);
  function backupDue() {
    const now = Date.now(), b = S.db.backupAt || 0;
    return S.db.sheets.length > 0 && lastChange() > b && now - b >= BACKUP_EVERY && now >= (S.db.backupSnooze || 0);
  }
  function backupInfo() {
    const b = S.db.backupAt || 0;
    if (!b) return 'まだ、まるごと控えを取っていません。';
    const d = new Date(b), when = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    return `最後のまるごと控え：${when}` + (lastChange() > b ? '（そのあとに変更あり）' : '（そのあとの変更なし）') + (S.persisted ? '。このブラウザに、データを消さないよう頼んであります。' : '');
  }
  function backupBand() {
    if (!backupDue()) return '';
    const b = S.db.backupAt || 0, n = b ? daysAgo(b) : 0;
    return `<div class="bkband" role="region" aria-label="控えのおすすめ">${I('archive')}<p><b>${b ? `最後の控えから${n}日たちました` : 'まだ控えを取っていません'}</b><span>キャラシはこのブラウザの中にだけあります。消えても戻せるよう、全部の卓とキャラシを1つのファイルにしておきましょう。</span></p>
      <div class="row"><button type="button" class="btn pri bk" data-act="backup">${I('archive')}まるごと控えを保存</button><button type="button" class="btn" data-act="bkLater">あとで</button></div></div>`;
  }
  // URL（#code=…）で受け取ったキャラシ：勝手には足さず、一覧の上で「読み込む／GM画面に並べる／読み込まない」を選んでもらう（開き直すたびに増えないように）
  function urlBand() {
    const u = S.urlSheet; if (!u) return '';
    const who = [u.pl && 'PL ' + u.pl, u.race].filter(Boolean).join('・');
    return `<div class="bkband urlband" role="region" aria-label="URLから受け取ったキャラシ">${I('link')}<p><b>URLから「${esc(nm(u.name))}」のキャラシを受け取りました</b><span>${who ? esc(who) + '。' : ''}今の卓（${esc(tbl().name)}）に新しく足すか、GM画面に並べられます。今あるキャラシは上書きしません。${room() ? '' : `この卓は人数いっぱい（PC ${tbl().slots}人）なので、足すには「卓の設定を変える」で人数を増やしてください。`}</span></p>
      <div class="row"><button type="button" class="btn pri" data-act="urlAdd"${room() ? '' : ' disabled'}>${ICON.plus}今の卓に読み込む</button><button type="button" class="btn" data-act="urlGm">${I('crown')}GM画面に並べる</button><button type="button" class="btn" data-act="urlNo">読み込まない</button></div></div>`;
  }
  async function takeUrlCode() {
    const c = ST.codeFromHash(location.hash); if (c == null) return false;
    try { history.replaceState(null, '', location.pathname + location.search + '#list'); } catch (e) { location.hash = 'list'; }
    if (!c) { toast('URLのキャラシコードが読めませんでした（途中で切れているかもしれません）', { kind: 'bad', ms: 8000 }); return true; }
    try { S.urlSheet = await ST.decode(c); } catch (err) { toast('URLのキャラシが読めませんでした：' + codeErr(err).message, { kind: 'bad', ms: 8000 }); }
    return true;
  }
  // 「このサイトのデータを消さないで」とブラウザに頼む（ボタンを押したときだけ。断られても動きは同じ）
  async function askPersist() {
    try { if (navigator.storage && navigator.storage.persist) S.persisted = await navigator.storage.persist(); } catch (e) { /* 頼めなくても動く */ }
  }
  try { navigator.storage?.persisted?.().then(v => { S.persisted = !!v; }).catch(() => {}); } catch (e) { /* なくても動く */ }

  // ---- 保管庫の棚：名前・PL名で探す、種族でしぼる、並べかえる
  function vaultRows() {
    const q = S.vq.trim().toLowerCase(), all = vSheets();
    const L = all.filter(e => (!S.vr || (e.data.race || '') === S.vr) && (!q || [e.data.name, e.data.pl, e.data.memo].some(v => String(v || '').toLowerCase().includes(q))));
    const key = { upd: (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0), name: (a, b) => short(a.data.name).localeCompare(short(b.data.name), 'ja'), made: (a, b) => all.indexOf(a) - all.indexOf(b) }[S.vs] || (() => 0);
    L.sort(key);
    const full = room() === 0;
    $('#vaultN') && ($('#vaultN').textContent = L.length === all.length ? '' : `${all.length}人中 ${L.length}人を表示`);
    if (!L.length) return `<p class="msg">${all.length ? '条件に合うキャラクターシートがありません。' : ''}</p>`;
    return L.map(e => { const s = e.data, r = C.calc(s), id = esc(e.id);
      return `<li class="vrow" style="--pc:${pcc(s)}">${face(s) ? `<img class="csface" src="${esc(face(s))}" alt="">` : `<i class="pcdot" aria-hidden="true"></i>`}
        <div class="vtx"><b id="vn-${id}">${esc(short(s.name) || '名前なし')}</b><span class="meta">${[s.pl && 'PL ' + s.pl, s.race || '種族未選択', '総ランク ' + r.rankTotal].filter(Boolean).map(esc).join('・')}</span></div>
        <div class="row"><button type="button" class="btn" data-act="fromVault" data-id="${id}" aria-describedby="vn-${id}"${full ? ' aria-disabled="true" title="今の卓は人数いっぱいです"' : ''}>${I('arrow-up')}今の卓へ出す</button><button type="button" class="btn" data-act="open" data-id="${id}" aria-describedby="vn-${id}">${I('pencil')}開く</button><button type="button" class="btn more" popovertarget="vm-${id}" aria-label="${esc(short(s.name) || '名前なし')}のほかの操作">${I('ellipsis')}</button></div>
        <div class="menu" id="vm-${id}" popover role="group" aria-label="${esc(short(s.name) || '名前なし')}のほかの操作"><button type="button" data-act="code" data-id="${id}">${ICON.copy}キャラシコードをコピー</button><button type="button" data-act="json" data-id="${id}">${ICON.dl}JSONで保存</button><button type="button" class="danger" data-act="remove" data-id="${id}">${ICON.del}削除</button></div></li>`; }).join('');
  }
  function vaultSec() {
    const all = vSheets(), races = [...new Set(all.map(e => e.data.race || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ja'));
    if (S.vr && !races.includes(S.vr)) S.vr = '';
    return `<section class="ssec mb16" id="vault" aria-labelledby="vault-h"${S.nt ? ' hidden' : ''}>
      <div class="shead"><h3 id="vault-h" tabindex="-1">${I('archive')}<span>保管庫</span><small class="tag count">${all.length}人</small></h3></div>
      <p class="lead">卓に入れていないキャラクターシートの棚です。人数の上限はありません。卓のキャラシは、カードの「…」→「保管庫へしまう」で入れられます。</p>
      ${all.length ? `<div class="vtools row">
        <label class="fld vq"><span>名前・PL名で探す</span><input id="vq" type="search" value="${esc(S.vq)}" autocomplete="off"></label>
        ${races.length > 1 ? `<label class="fld"><span>種族</span><select id="vr"><option value="">すべて</option>${races.map(x => `<option${x === S.vr ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
        <label class="fld"><span>並び順</span><select id="vs">${[['upd', '更新が新しい順'], ['name', '名前順'], ['made', 'しまった順']].map(([v, t]) => `<option value="${v}"${v === S.vs ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <p class="msg" id="vaultN" role="status"></p></div>
      <ul class="vlist" id="vaultList">${vaultRows()}</ul>` : ''}
    </section>`;
  }
  const redrawVault = () => { const el = $('#vaultList'); if (el) el.innerHTML = vaultRows(); };
  document.addEventListener('input', e => { if (e.target.id === 'vq') { S.vq = e.target.value; redrawVault(); } });
  document.addEventListener('change', e => { if (e.target.id === 'vr') { S.vr = e.target.value; redrawVault(); } if (e.target.id === 'vs') { S.vs = e.target.value; redrawVault(); } });

  // ---- このブラウザに保存している量。ブラウザの保存（localStorage）は、おおよそ500万字が上限
  // （同じアドレス（github.io）のほかの自作ツールの分もふくめて数える）。立ち絵は別の倉庫（IndexedDB）なので数えない
  const LS_MAX = 5000000;
  function lsUsed() { let n = 0; try { const ls = localStorage; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); n += k.length + (ls.getItem(k) || '').length; } } catch (e) { return -1; } return n; }
  function usageHtml() {
    const n = lsUsed(); if (n < 0) return '';
    const pct = Math.min(100, Math.round(n / LS_MAX * 100)), warn = pct >= 80;
    return `<p class="usage${warn ? ' warn' : ''}">このブラウザに保存している量：上限のおよそ${pct < 1 ? '1%未満' : pct + '%'}<meter min="0" max="100" low="60" high="80" optimum="0" value="${pct}" aria-label="保存している量（上限に対する割合）"></meter>${warn ? '<br>もうすぐいっぱいです。まるごと控えを保存してから、使わないキャラシや版の履歴を消してください' : ''}</p>`;
  }
  let usageWarned = false;
  function usageCheck() { // 8割をこえたら、1回だけ知らせる
    if (usageWarned) return; const n = lsUsed(); if (n < 0 || n / LS_MAX < 0.8) return;
    usageWarned = true; toast('このブラウザの保存が、もうすぐいっぱいです（上限のおよそ8割）。まるごと控えを保存してから、使わないキャラシを消してください', { kind: 'bad', ms: 12000 });
  }

  function renderList() {
    requestAnimationFrame(measureSticky);
    $('#v-gm').innerHTML = ''; // 卓の帯は一覧とGM画面の両方にあるので、同じidが2つにならないよう片方は空にする
    const L = tSheets();
    const when = t => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const full = room() === 0;
    // 未入力が残っているキャラシがあるうちは、手順2（作る）を「今ここ」にする。全部うまったら手順3（GMに渡す）
    const missN = L.reduce((n, e) => n + missingOf(e.data).length, 0);
    const step = S.step || (S.nt ? 1 : !L.length || missN ? 2 : 3);
    const cur = n => (step === n ? ' is-cur' : '');
    const newBtn = (cls = 'pri') => `<button type="button" class="btn ${cls}" data-act="new"${full ? ' disabled aria-describedby="fullMsg"' : ''}>${ICON.plus}新規キャラクターシートを作る</button>`;
    $('#v-list').innerHTML = `<h2 id="h-list" class="sr">卓とキャラクターシート</h2>
      <ol class="flow" aria-label="使い方の流れ（押すとその区画へ移動）">${[['卓を決める', '卓', '選ぶ・立てる'], ['キャラクターシートを作る', 'キャラシ', '今の卓に作る'], ['GMに渡す', 'GMへ', 'キャラシコードを送る']].map(([a, sh2, b], i) => `<li><button type="button" class="stepbtn" data-act="goStep" data-n="${i + 1}"${step === i + 1 ? ' aria-current="step"' : ''}><span class="stepno" aria-hidden="true">${i + 1}</span><span><b><span class="lg">${a}</span><span class="smv" aria-hidden="true">${sh2}</span></b><small>${b}</small></span></button></li>`).join('')}</ol>
      ${urlBand()}
      ${backupBand()}
      ${tableBar('stepsec' + cur(1))}
      <section class="ssec stepsec${cur(2)} mb16" id="step-2" aria-labelledby="ssec-h"${S.nt ? ' hidden' : ''}>
        <div class="shead"><h3 id="ssec-h" tabindex="-1"><span class="stepno" aria-hidden="true">2</span><span>「<span data-tname>${esc(tbl().name || '名前のない卓')}</span>」のキャラクターシート</span><small class="tag count">${L.length}／${tbl().slots}人</small></h3>${L.length ? newBtn() : ''}</div>
        ${L.length > tbl().slots ? `<p class="msg bad">この卓のキャラクターシート（${L.length}人）が人数より多いです。消えはしませんが、新しくは作れません。</p>` : full ? `<p class="msg" id="fullMsg">この卓は人数いっぱいです。増やすときは「卓の設定を変える」でPCの人数を変えてください。</p>` : ''}
      ${L.length ? `<div class="cards">${L.map(e => { const s = e.data, r = C.calc(s); return `<article class="cs ${e.id === S.db.current ? 'cur' : ''}" style="--pc:${pcc(s)}" aria-labelledby="cs-${esc(e.id)}">        <h3 id="cs-${esc(e.id)}">${face(s) ? `<img class="csface" src="${esc(face(s))}" alt="">` : ''}<i class="pcdot" style="--pc:${pcc(s)}"></i>${esc(short(s.name) || '名前なし')}</h3>
        <div class="meta">${[s.pl && 'PL ' + s.pl, s.race || '種族未選択', '総ランク ' + r.rankTotal, e.updatedAt && '更新 ' + when(e.updatedAt)].filter(Boolean).map(esc).join('・')}</div>
        <div class="row"><button type="button" class="btn" data-act="open" data-id="${esc(e.id)}">${I('pencil')}編集する</button><button type="button" class="btn" data-act="openRoll" data-id="${esc(e.id)}">${I('dice-5')}判定</button><button type="button" class="btn more" popovertarget="mn-${esc(e.id)}" aria-label="ほかの操作：キャラシコード・URL・テキスト・JSON・複製・削除" title="キャラシコード・URL・テキスト・JSON・複製・削除">${I('ellipsis')}</button><span class="msg" role="status" data-msg="${esc(e.id)}"></span></div>
        <div class="menu" id="mn-${esc(e.id)}" popover role="group" aria-label="${esc(short(s.name) || '名前なし')}のほかの操作"><button type="button" data-act="code" data-id="${esc(e.id)}">${ICON.copy}キャラシコードをコピー</button><button type="button" data-act="url" data-id="${esc(e.id)}">${I('link')}URLをコピー</button><button type="button" data-act="text" data-id="${esc(e.id)}">${I('file-text')}テキストでコピー</button><button type="button" data-act="json" data-id="${esc(e.id)}">${ICON.dl}JSONで保存</button><button type="button" data-act="dup" data-id="${esc(e.id)}"${full ? ' disabled' : ''}>${I('user-plus')}複製</button><button type="button" data-act="toVault" data-id="${esc(e.id)}">${I('archive')}保管庫へしまう</button><button type="button" class="danger" data-act="remove" data-id="${esc(e.id)}">${ICON.del}削除</button></div>
        ${S.db.tables.length > 1 ? `<label class="fld mt6"><span>別の卓へ移す</span><select data-move="${esc(e.id)}"><option value="">移す先を選ぶ</option>${S.db.tables.filter(t => t.id !== tbl().id).map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>` : ''}</article>`; }).join('')}</div>`
        : `<div class="emptybox"><p class="big">${I('scroll-text')}この卓には、まだキャラクターシートがありません</p>
            <p class="msg">ここで新しく作るか、前に書き出したキャラシコード・JSONから読み込みます。${S.db.tables.length > 1 ? 'ほかの卓のキャラクターシートは、上の「今の卓」を切り替えると見られます。' : ''}</p>
            <div class="row mt12">${newBtn()}<button type="button" class="btn" data-act="jumpImport">${I('upload')}キャラシコード・JSONから読み込む</button></div></div>`}
      </section>
      ${vaultSec()}
      <section class="ssec stepsec${cur(3)} mb16" id="step-3" aria-labelledby="xsec-h"${S.nt ? ' hidden' : ''}>
        <div class="shead"><h3 id="xsec-h" tabindex="-1"><span class="stepno" aria-hidden="true">3</span>GMに渡す・控えを取る・読み込む</h3></div>
        <p class="lead">GMには、下のボタンでコピーしたキャラシコードを、Discordなどで送ってください。キャラクターシートはこのブラウザに自動で保存され、ほかの人には見えません。ブラウザのデータを消すと消えるので、ときどき下の「まるごと控えを保存」で控えを取っておいてください。</p>
        ${tSheets().length ? `<div class="row gmpass">${tSheets().map(e => `<button type="button" class="btn" data-act="code" data-id="${esc(e.id)}"><i class="pcdot" style="--pc:${pcc(e.data)}"></i>${ICON.copy}${esc(nm(e.data.name))}のキャラシコード</button>`).join('')}</div>` : ''}
      <div class="lgrid" id="s-import">
        <div class="card"><h3>${I('upload')}読み込む</h3>
          <p class="lead">読み込んだキャラクターシートは、今の卓（${esc(tbl().name)}）に新しく足されます（今あるものは上書きしません）。</p>
          <label class="fld"><span>キャラシコード（「DH」で始まる1行）</span><textarea id="inCode" class="code" rows="3" placeholder="DH3:…"></textarea></label>
          <div class="row mt8"><button type="button" class="btn" data-act="readCode">${I('clipboard-paste')}コードを読み込む</button></div>
          <div class="row mt14"><button type="button" class="btn" data-act="pickFile">${I('upload')}JSONファイルを選ぶ</button><input id="inFile" type="file" accept=".json,application/json" class="sr" tabindex="-1" aria-hidden="true"></div>
          <details class="mt10 imp"><summary>${I('chevron-right')}スプレッドシートから取り込む（今までのキャラシを移す）</summary>
            <p class="lead">Googleスプレッドシートの「キャラシ」タブで、左上のA1を選んでから全体を選択（Ctrl+A／⌘A）してコピーし、ここに貼り付けてください。名前のあるPCを全員取り込みます。</p>
            <label class="fld"><span>貼り付ける場所</span><textarea id="inSheet" rows="4" class="code"></textarea></label>
            <div class="row mt8"><button type="button" class="btn" data-act="readSheet">${I('table')}取り込む</button></div></details>
          <p class="msg mt10" id="inMsg" role="status"></p></div>
        <div class="card"><h3>${ICON.dl}控えを取る・まとめて書き出す</h3>
          <p class="lead">「まるごと控え」は、すべての卓・キャラシ・GM画面の並びを1つのJSONファイルにします。ブラウザのデータが消えたときは、「JSONファイルを選ぶ」でこのファイルを選ぶと戻せます（今あるものは上書きしません）。</p>
          <div class="row"><button type="button" class="btn pri bk" data-act="backup"${S.db.sheets.length ? '' : ' disabled'}>${I('archive')}まるごと控えを保存</button></div>
          <p class="msg mt6" id="bkInfo">${esc(backupInfo())}</p>${usageHtml()}
          <p class="lead mt10">今の卓（${esc(tbl().name)}）のキャラシだけを1つのJSONにするときは、こちら。別のPCに移すときや、GMにまとめて渡すときに。</p>
          <button type="button" class="btn" data-act="jsonAll"${L.length ? '' : ' disabled'}>${ICON.dl}今の卓の全員分をJSONで保存</button></div>
      </div></section>`;
    if (S.vq || S.vr) redrawVault(); // しぼりこみ中は、表示している人数も出す
  }

  // ---- 画面の切り替え
  function navRender() {
    const s = sh();
    // [画面, 短い名前, 広い画面だけで足す部分]
    const items = [['list', 'キャラシ', '卓と', true]];
    if (s) items.push(['edit', '編集', '：' + (short(s.name) || '名前なし')], ['roll', '判定', '・ココフォリア'], ['sum', 'まとめ', '']);
    items.push(['gm', 'GM', '画面']);
    const NAVICON = { list: 'users', edit: 'pencil', roll: 'dice-5', sum: 'id-card', gm: 'crown' };
    const miss = s ? missingOf(s) : [];
    const badge = v => (v === 'edit' && miss.length ? `<span class="nbadge" aria-hidden="true">${miss.length}</span><span class="sr">（まだ入っていない所 ${miss.length}つ）</span>` : '');
    const navHtml = items.map(([v, t, more, before]) => `<a href="#${v}"${S.view === v ? ' aria-current="page"' : ''}${v === 'edit' ? ` title="${esc(t + more + (miss.length ? `（まだ入っていない所：${miss.map(x => x[0]).join('・')}）` : ''))}"` : ''}>${I(NAVICON[v])}${v === 'edit' ? `<i class="pcdot" style="--pc:${pcc(s)}"></i>` : ''}<span>${before ? `<span class="lg">${esc(more)}</span>${esc(t)}` : `${esc(t)}<span class="lg">${esc(more)}</span>`}</span>${badge(v)}</a>`).join('');
    // 中身が前と同じなら、描き直さない（はみ出しを調べると画面全体の配置の計算が走り、入力のたびだと重いため）
    const nv = $('#nav'); if (nv._html === navHtml) { gmViewNav(); return; } nv.innerHTML = navHtml; nv._html = navHtml; gmViewNav();
    // はみ出したタブがあることを、右端をぼかして知らせる
    nv.classList.toggle('more', nv.scrollWidth > nv.clientWidth + 2);
    // スマホでタブがはみ出すとき、今いるタブが見えるところまで横に動かす
    if (nv.scrollWidth > nv.clientWidth + 2) { const a = nv.querySelector('[aria-current]'); if (a) nv.scrollLeft = Math.max(0, a.offsetLeft - (nv.clientWidth - a.offsetWidth) / 2); }
  }
  // 画面ごとのスクロール位置：タブを切り替えて戻ってきたら、前に見ていたところから
  const scrollPos = {};
  function route() {
    if (S.view) scrollPos[S.view] = scrollY;
    const h = location.hash.slice(1);
    let v = ['list', 'edit', 'roll', 'sum', 'gm'].includes(h) ? h : (entry() ? 'edit' : 'list');
    if ((v === 'edit' || v === 'roll' || v === 'sum') && !entry()) v = 'list';
    const changed = S.view !== v || !$('#v-' + v).innerHTML;
    if (S.view !== v) clearToasts();
    S.view = v; requestAnimationFrame(measureSticky);
    ['list', 'edit', 'roll', 'sum', 'gm'].forEach(x => $('#v-' + x).classList.toggle('on', v === x));
    { const ht = $('#hdTbl'); if (ht) ht.hidden = v !== 'gm'; }
    requestAnimationFrame(() => sheetSize());
    if (v === 'list') { if (changed) S.step = null; renderList(); }
    if (v === 'edit' && changed) renderEdit();
    if (v === 'roll') {
      if (changed) S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '', ach: '' };
      // 編集画面の「この〇〇で判定」から来たときは、その判定を選んでおく
      if (S.pendingSel) { const L = R.checks(sh()), k = S.pendingSel, head = k.split(':').slice(0, 2).join(':');
        const c = L.find(x => x.k === k) || L.find(x => x.k.split(':').slice(0, 2).join(':') === head); S.pendingSel = null; if (c) selectCheck(c); }
      renderRoll();
      if (S.r.sel) setTimeout(() => { const el = $(`#rChecks [data-k="${CSS.escape(S.r.sel)}"]`); el?.scrollIntoView({ block: 'center' }); if (!NARROW()) el?.scrollIntoView({ block: 'start' }); $('#bName')?.focus({ preventScroll: true }); }, 0);
    }
    if (v === 'sum') renderSum();
    if (v === 'gm') { if (changed) S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '' }; renderGm(); }
    navRender();
    if (changed && !S.pendingSel) { const y = scrollPos[v] || 0; requestAnimationFrame(() => scrollTo(0, y)); }
    setTitle();
  }
  // ブラウザのタブの名前（PC名を変えたら、すぐに変わる）
  function setTitle() {
    const v = S.view, s = sh();
    const t = (v === 'gm' ? 'GM画面｜' : v !== 'list' && s ? (short(s.name) || '名前なし') + '｜' : '') + 'ゲヘナ～アナスタシス～　十文字版CS';
    if (document.title !== t) document.title = t;
  }
  // fresh：別のキャラシを開いたときなど、前のスクロール位置を使わず上から
  function go(view, fresh) {
    if (fresh) { scrollPos[view] = 0; }
    if (location.hash === '#' + view) route(); else location.hash = view;
    $('#main').focus({ preventScroll: true });
    if (fresh) scrollTo(0, 0);
  }

  // ---- 入力
  function onEdit(e) {
    const el = e.target; if (!el.matches || !el.matches('#v-edit [data-p]')) return;
    const s = sh(); if (!s) return;
    const p = el.dataset.p;
    const cm = /^corruption\.(\d+)$/.exec(p);
    if (cm) { // 堕落Pは左から順にだけ埋まる（チェックの切りかえは change の1回だけで受ける）
      if (e.type !== 'change') return;
      s.corruption = C.corruptionAfterClick(s.corruption, Number(cm[1]), el.checked, C.calc(s).corruptionMax);
      $$('#v-edit [data-p^="corruption."]').forEach(b => { b.checked = !!s.corruption[Number(b.dataset.p.split('.')[1])]; });
      touch(); update(); return;
    }
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.hasAttribute('data-mod')) { const t = String(v).trim().replace(/^＋/, '+').replace(/^[−ー－]/, '-'); v = !t ? '' : /^[+-]/.test(t) ? t : '+' + t; }
    if (el.hasAttribute('data-lines')) v = String(v).split('\n');
    if (el.hasAttribute('data-datetxt') && e.type === 'change') { v = dateStr(v); if (el.value !== v) el.value = v; }
    if (el.hasAttribute('data-num')) { const t = numStr(v), x = Number(t); v = t === '' || !Number.isFinite(x) ? 0 : x;
      // PCの文字の欄で全角の数字などを入れたら、欄から離れたときに半角の数に直して見せる
      if (e.type === 'change' && el.hasAttribute('data-numtxt') && t !== '' && Number.isFinite(x) && el.value !== String(x)) el.value = String(x);
      // 範囲の外：計算には範囲の中の数を使う。欄から離れたとき（change）に欄も直して、理由を知らせる
      const b = boundsOf(p), c = b ? Math.min(b[1], Math.max(b[0], v)) : v;
      if (c !== v) {
        if (e.type === 'change') { el.value = c === 0 && el.hasAttribute('data-blank0') ? '' : String(c);
          const lb = el.getAttribute('aria-label') || 'この欄';
          toast(v < 0 && b[0] === 0 ? `${lb}にマイナスは入れられません。0にしました` : `${lb}は${b[0]}〜${b[1]}までです${b[2] ? `（${b[2]}）` : ''}。${c}にしました`, { kind: 'bad' }); }
        v = c;
      } }
    const renamed = /^connections\.\d+\.n$/.test(p) ? String(getP(s, p) || '') : null;
    setP(s, p, v);
    // 自分で足した一般技能の名前を変えたら、成長の記録でその技能を選んでいた回も新しい名前に付けかえる（伸ばした分が消えないように）
    if (renamed && String(v) && renamed !== String(v) && !D.GENERAL_SKILLS.some(x => x.n === renamed)
      && !s.connections.some(c => C.growthKey(c.n) === C.growthKey(renamed))) {
      s.growth.forEach(g => { if (C.growthKey(g.skill) === C.growthKey(renamed)) g.skill = String(v); });
    }
    if (p === 'pcNo') s.pcColor = ''; // 番号を選び直したら、その番号の色に
    if (p === 'armor.name') { // 防具を選んだら、重装ペナルティのチェックも合わせる
      const a = D.ARMORS[v]; s.armor.penalty = !!(a && a.penalty);
      const cb = $('#v-edit [data-p="armor.penalty"]'); if (cb) cb.checked = s.armor.penalty;
    }
    touch(); update();
    if (p === 'race') { // 種族で能力値Pの上限（5−基礎）が変わる。欄の数は書きかえず、超えていれば下の行で知らせる
      $$('#v-edit input[data-num]').forEach(x => { const b = P_RE.test(x.dataset.p) && boundsOf(x.dataset.p); if (!b) return;
        x.setAttribute('min', b[0]); x.setAttribute('max', b[1]); x.title = `${b[0]}〜${b[1]}の数`; });
    }
    if (p === 'race') { // 種族で堕落Pの数が変わる
      const box = $('#v-edit .corr'); if (box) box.outerHTML = corruptionBoxes(s);
    }
  }
  // 立ち絵：小さく並べた差分を押すと、キャラカードに使う1枚を切り替える
  document.addEventListener('change', e => {
    const t = e.target; if (!t || !t.closest || !t.closest('#porBox') || !t.matches('[data-por-pick]')) return;
    const s = sh(); if (!s) return;
    s.portraitIndex = Number(t.value) || 0; touch(); redrawPortraits(); update(); $(`#porBox [data-por-pick][value="${s.portraitIndex}"]`)?.focus();
  });
  document.addEventListener('input', onEdit);
  document.addEventListener('change', onEdit);
  // マイナスにならない数の欄（能力値のPなど）では、「-」をはじめから打てないようにする。「e」「+」も数の欄では使わないので止める
  document.addEventListener('keydown', e => {
    const el = e.target; if (!el.matches || !el.matches('#v-edit input[type=number][data-num]')) return;
    if (['e', 'E', '+'].includes(e.key) || (e.key === '-' && el.min !== '' && Number(el.min) >= 0)) e.preventDefault();
  });

  // 自動計算の数が変わったら、新しい数をすぐに出して、数字だけを一瞬光らせる（途中の数は見せない。読み間違いのもとになるため）。
  // 前は数を数え上げていたが、フレームの時刻が開始より前になると途中の数が −829090 のように暴れたので、数え上げはやめた
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countTo(el, txt) {
    const before = el.textContent;
    if (before === txt) return;
    el.textContent = txt;
    // 初めて描くとき（空・「—」）や、動きを減らす設定では光らせない
    if (!before || before === '—' || reduceMotion() || !el.isConnected) return;
    // 光らせ直しは、次のフレームでクラスをつけ直す（offsetWidth を読むと、そのたびに画面全体の配置を計算し直して重くなるため）
    el.classList.remove('bump'); cancelAnimationFrame(el._bumpF);
    el._bumpF = requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('bump')));
    clearTimeout(el._bumpT); el._bumpT = setTimeout(() => el.classList.remove('bump'), 700);
  }

  // ---- ツールチップ（Floating UI）：[data-tip] にマウスを乗せる・キーボードで選ぶ・タップすると説明が出る。Esc・外を押すと消える
  {
    const F = window.FloatingUIDOM;
    const tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.className = 'tip-pop'; tipEl.setAttribute('role', 'tooltip'); tipEl.hidden = true; document.body.appendChild(tipEl);
    let cur = null, stop = null, hideT = 0, pin = false; // pin：押して開いた説明は、もう一度押す・外を押す・Escまで出したままにする
    const place = () => { if (!cur || !F) return; F.computePosition(cur, tipEl, { placement: 'top', middleware: [F.offset(8), F.flip(), F.shift({ padding: 8 })] }).then(({ x, y, placement }) => { tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; tipEl.dataset.side = placement; }); };
    const show = el => { clearTimeout(hideT); if (cur === el) return; hide(true); cur = el; tipEl.textContent = el.dataset.tip; tipEl.hidden = false; el.setAttribute('aria-describedby', 'tip'); el.setAttribute('aria-expanded', 'true');
      if (F) stop = F.autoUpdate(el, tipEl, place); requestAnimationFrame(() => tipEl.classList.add('on')); };
    function hide(now) { if (!cur) return; const el = cur; cur = null; pin = false; el.removeAttribute('aria-describedby'); el.setAttribute('aria-expanded', 'false'); if (stop) { stop(); stop = null; } tipEl.classList.remove('on'); if (now) tipEl.hidden = true; else hideT = setTimeout(() => { if (!cur) tipEl.hidden = true; }, 120); }
    const tg = e => e.target.closest && e.target.closest('[data-tip]');
    document.addEventListener('pointerover', e => { const el = tg(e); if (el && e.pointerType === 'mouse') show(el); });
    document.addEventListener('pointerout', e => { const el = tg(e); if (el && el === cur && !pin && e.pointerType === 'mouse' && !el.contains(e.relatedTarget)) hide(); });
    document.addEventListener('focusin', e => { const el = tg(e); if (el) show(el); else hide(); });
    document.addEventListener('focusout', e => { if (tg(e) === cur) hide(); });
    document.addEventListener('click', e => { const el = tg(e); if (el) { e.preventDefault(); if (cur === el && pin) hide(); else { show(el); pin = true; } } else if (cur) hide(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { hide(); } });
    addEventListener('scroll', () => { if (cur && !cur.matches(':focus')) hide(); }, { passive: true });
  }

  // 欄に入りきらない文は、マウスを乗せると全文が出る（数の範囲を出している欄はそのまま）
  document.addEventListener('pointerover', e => { const el = e.target; if (!el.matches || !el.matches('#v-edit input[type="text"]:not([data-numtxt])')) return;
    if (el.scrollWidth > el.clientWidth + 1) el.title = el.value; else if (el.title) el.title = ''; });

  // ---- 一覧のカードの「…」の小窓（popover）：「…」の下に置き（スクロールしても付いていく）、開いたら1つ目の項目へ。項目を押したら閉じる
  {
    const stops = new Map();
    document.addEventListener('toggle', e => {
      const m = e.target; if (!m.matches || !m.matches('.menu[popover]')) return;
      if (e.newState !== 'open') { stops.get(m)?.(); stops.delete(m); return; }
      const btn = document.querySelector(`[popovertarget="${m.id}"]`), F = window.FloatingUIDOM;
      if (btn && F) { const place = () => F.computePosition(btn, m, { strategy: 'fixed', placement: 'bottom-end', middleware: [F.offset(6), F.flip(), F.shift({ padding: 8 })] }).then(({ x, y }) => { m.style.left = x + 'px'; m.style.top = y + 'px'; });
        stops.set(m, F.autoUpdate(btn, m, place)); }
      m.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
    }, true);
    document.addEventListener('click', e => { const it = e.target.closest && e.target.closest('.menu[popover] button'); if (it) { const m = it.closest('[popover]'); try { m.hidePopover(); } catch (_) {} } }, true);
  }

  window.DH_TOAST = (m, o) => toast(m, o);
  // お知らせ（トースト）：画面の下に出て数秒で消える。「元に戻す」をつけられる。マウスを乗せている間・フォーカス中は消えない。
  // kind：'ok'（できた）・'bad'（できなかった）・'info'（知らせ）でアイコンと色が変わる
  // ボタンをふさがないように：ふつうの知らせは4秒で消え、×以外の所は下のボタンへ押し通せる（「元に戻す」つきは8秒・押し通さない）。
  // 画面を切り替えたら消す。出ている間は、ページの下に知らせの高さぶんの余白をとって、いちばん下のボタンもスクロールで出せるようにする
  function toast(msg, { undo, keep = false, ms = undo ? 8000 : 4000, kind = 'ok' } = {}) {
    const list = $('#toasts'); if (!list) return;
    // 同じ知らせが続いたら、前のものを消して1つにまとめる
    // 「元に戻す」のない知らせは、新しいものに置き換える（重なって画面をふさがないように）
    [...list.children].forEach(x => { if (!x.dataset.undo || (!undo && x.dataset.msg === msg)) x.remove(); });
    // 出すのは2つまで。ただし「元に戻す」は、ふつうの知らせでは押し出さない。keep つき（キャラシの削除）は、時間がくるまで残す
    const olds = [...list.children].filter(x => !x.dataset.keep && !x.classList.contains('leaving'));
    if (undo && !keep) while (olds.length >= 2) olds.pop().remove();
    const li = document.createElement('li'); li.className = 'toast ' + kind + (undo ? ' has-undo' : ''); li.dataset.msg = msg; li.dataset.t = Date.now(); if (undo) li.dataset.undo = '1'; if (keep) li.dataset.keep = '1';
    li.innerHTML = `${I(kind === 'bad' ? 'circle-x' : kind === 'info' ? 'info' : 'circle-check')}<span></span>${undo ? `<button type="button" class="btn sm">${I('undo-2')}元に戻す</button>` : ''}<button type="button" class="ib" aria-label="お知らせを閉じる">${I('x')}</button>`;
    li.querySelector('span').textContent = msg;
    const close = () => { li.classList.add('leaving'); setTimeout(() => { li.remove(); toastRoom(); }, 200); };
    let t = setTimeout(close, ms); const hold = () => clearTimeout(t), resume = () => { clearTimeout(t); t = setTimeout(close, 2500); };
    li.addEventListener('mouseenter', hold); li.addEventListener('mouseleave', resume); li.addEventListener('focusin', hold); li.addEventListener('focusout', resume);
    const [ub, xb] = li.querySelectorAll('button'); if (undo) ub.addEventListener('click', () => { close(); undo(); }); (undo ? xb : ub).addEventListener('click', close);
    list.prepend(li); toastRoom();
  }
  // 知らせが出ている間の、ページ下の余白（--toast-h）
  function toastRoom() { const list = $('#toasts'); const h = list && list.children.length ? list.offsetHeight + 16 : 0; document.documentElement.style.setProperty('--toast-h', h + 'px'); }
  // 画面を切り替えたら、前の画面で出た知らせは消す（切り替えと同時に出したものと、できなかった知らせは残す）
  function clearToasts() { const list = $('#toasts'); if (!list) return; const now = Date.now();
    [...list.children].forEach(x => { if (!x.classList.contains('bad') && now - Number(x.dataset.t || 0) > 600) x.remove(); }); toastRoom(); }
  // 数値欄：マウスのホイールで値が変わらないように（フォーカス中にホイールを回したら、入力から外す）
  // PCの数の欄（文字の欄）でも、↑↓キーで1ずつ増減できるように（type="number" と同じ手ざわり。Shift＋↑↓で10ずつ）
  document.addEventListener('keydown', e => {
    const el = e.target; if (!(e.key === 'ArrowUp' || e.key === 'ArrowDown') || !el.matches || !el.matches('input[data-numtxt]') || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const cur = Number(numStr(el.value)) || 0, lo = el.getAttribute('min'), hi = el.getAttribute('max');
    let v = cur + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
    if (lo !== null && lo !== '' && v < Number(lo)) v = Number(lo); if (hi !== null && hi !== '' && v > Number(hi)) v = Number(hi);
    if (v === cur && el.value !== '') return;
    el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  document.addEventListener('wheel', e => { const el = e.target; if (el.matches && el.matches('input[type=number]') && document.activeElement === el) el.blur(); }, { passive: true });
  document.addEventListener('toggle', e => { if (e.target.id === 'howd') S.howOpen = e.target.open; }, true);

  async function copy(text, msgEl, ok) {
    let done = false;
    try { await navigator.clipboard.writeText(text); done = true; } catch (e) { /* 下の方法で */ }
    if (!done) { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { done = document.execCommand('copy'); } catch (e) { } t.remove(); }
    // できたらお知らせ（トースト）で。できなかったときは、押したボタンのそばにも理由を残す
    if (done) { toast(ok); if (msgEl) { msgEl.textContent = ''; msgEl.classList.remove('bad'); } }
    else { toast('コピーできませんでした', { kind: 'bad' }); if (msgEl) { msgEl.textContent = 'コピーできませんでした。ブラウザがクリップボードを許していないかもしれません'; msgEl.classList.add('bad'); } }
    return done;
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = String(name).replace(/[\\/:*?"<>|\s]+/g, '_') + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function addSheets(list, msg) {
    if (!list.length) return;
    const skipped = Math.max(0, list.length - room());
    if (skipped) {
      list = list.slice(0, room());
      if (!list.length) return fail(`PCの人数（${tbl().slots}人）がいっぱいです。人数を増やすか、いらないキャラシを削除してから読み込んでください`);
      msg = `${list.length}人分を読み込みました（人数の上限のため、残り${skipped}人は読み込んでいません）：${list.map(s => nm(s.name)).join('、')}`;
    }
    list.forEach(s => { const d = ST.normalize(s); if (!d.pcNo || tSheets().some(e => e.data.pcNo === d.pcNo)) d.pcNo = nextPcNo(); S.db.sheets.push({ id: ST.newId(), updatedAt: Date.now(), table: tbl().id, data: d }); });
    S.db.current = S.db.sheets[S.db.sheets.length - list.length].id;
    saveNow(); renderList(); navRender();
    const m = $('#inMsg'); if (m) { m.textContent = ''; m.classList.remove('bad'); }
    toast(msg);
  }
  // 書き出したファイルに入れられなかった立ち絵があれば知らせる（読み出せなかった画像は、書き出すときに外している）
  const refWarn = x => { const n = ST.countRefs(x); if (n) toast(`立ち絵${n}枚は、このブラウザから画像を読み出せなかったので、ファイルに入っていません。編集画面の立ち絵の欄を見てください`, { kind: 'bad', ms: 12000 }); };
  // 読み込めなかった理由を、どうすればよいかまで言う（JSONの書き方の誤りは、そのままだと英語の説明になるため）
  const failMsg = err => { const m = err && err.message || String(err || '');
    if (err instanceof SyntaxError) return 'JSONとして読めません。ファイルが途中で切れているか、別の形のファイルです。このアプリで保存したJSONを選んでください';
    return m; };
  // キャラシコードを読めなかった理由。途中で切れたコードは、展開や解読の途中で英語の誤りになるので、コードの話として言い直す
  const codeErr = err => (/[ぁ-ん]/.test(err && err.message || '') && !(err instanceof SyntaxError) ? err
    : new Error('キャラシコードが途中で切れているか、壊れています。「DH」から最後の文字まで、もう一度コピーして貼ってください'));
  const fail = (err, el) => { el = el || $('#inMsg'); const why = failMsg(err); toast(`読み込めませんでした：${why}`, { kind: 'bad', ms: 10000 }); if (el) { el.textContent = '読み込めませんでした：' + why; el.classList.add('bad'); } };

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) {
      const j = e.target.closest('a[data-jump]'); if (j) { e.preventDefault(); const t = document.getElementById(j.getAttribute('href').slice(1)); const dd = t.querySelector('details.secd'); if (dd && !dd.open) dd.open = true; if (t.classList.contains('sec')) S.tocPin = t.id; t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); (j.dataset.focus ? t.querySelector(`[data-p="${CSS.escape(j.dataset.focus)}"]`) : null || t.querySelector('input,select,textarea') || t.querySelector('.btn.add'))?.focus({ preventScroll: true }); }
      return;
    }
    const act = b.dataset.act, list = b.dataset.list, i = +b.dataset.i;
    const byId = id => S.db.sheets.find(x => x.id === id);
    const target = b.dataset.id ? byId(b.dataset.id) : entry();
    const msgEl = b.dataset.id ? $(`[data-msg="${b.dataset.id}"]`) : $('#eMsg');
    switch (act) {
      case 'pcColorReset': { const s = sh(); if (!s) return; s.pcColor = ''; touch(); update(); $('#v-edit input[name="pcno"]:checked')?.focus(); return; }
      case 'porAdd': { pePick('add'); return; }
      case 'porEdit': { peOpen(); return; }
      case 'add': {
        const s = sh(); const nx = BLANK[list](); if (b.dataset.kind) nx.kind = b.dataset.kind; s[list].push(nx); S.open.add(nx); touch(); { const sc = b.closest('.sec.is0'); if (sc) setSecOpen(sc.id, true); } renderEdit();
        const rowsEl = $$(`#v-edit [data-row^="${list}-"]`); const last = rowsEl[rowsEl.length - 1];
        const f = last && last.querySelector('input:not([type=checkbox]),select,textarea'); if (f) { f.focus(); }
        return;
      }
      case 'del': case 'up': case 'down': {
        const s = sh(), L = s[list];
        if (act === 'del') {
          const x = L[i], lbl = x && (x.n || x.art || (list === 'ledger' && x.note)), name = lbl ? `「${lbl}」` : `${i + 1}行目`;
          // 収支の行を消すと、その行を指していた「購入済み」の印も外れる（カートがまた押せるようになる）ので、知らせる
          const unpaid = list === 'ledger' && x && x.id ? ['weapons', 'items', 'beasts', 'goods'].reduce((t, k) => t + (s[k] || []).filter(y => y && y.paidId === x.id).length, 0) : 0;
          L.splice(i, 1); touch(); renderEdit();
          toast(`${name}を消しました${unpaid ? `。この行で記録した${unpaid}つの「購入済み」の印も外れました（カートがまた押せます）` : ''}`, { undo: () => { if (sh() !== s) return; L.splice(Math.min(i, L.length), 0, x); S.open.add(x); touch(); renderEdit(); const f = $$(`#v-edit [data-row^="${list}-"]`)[i]; f?.querySelector('input,select,textarea,button')?.focus(); } });
          const rowsEl = $$(`#v-edit [data-row^="${list}-"]`); const next = rowsEl[Math.min(i, rowsEl.length - 1)];
          (next ? next.querySelector('[data-act="del"]') : $(`#v-edit [data-act="add"][data-list="${list}"]`))?.focus();
        } else {
          const j = act === 'up' ? i - 1 : i + 1; if (j < 0 || j >= L.length) return;
          [L[i], L[j]] = [L[j], L[i]]; touch(); renderEdit();
          const nb = $(`#v-edit [data-act="${act}"][data-list="${list}"][data-i="${j}"]`);
          (nb && !nb.disabled ? nb : $(`#v-edit [data-act="del"][data-list="${list}"][data-i="${j}"]`))?.focus();
        }
        return;
      }
      case 'ledgerSum': {
        // これまでの収支を「繰越」の1行にまとめる。所持金は変わらない。購入済みの印は、まとめた行を指すように付け替える
        const s = sh(), old = s.ledger; if (!old || old.length < 2) return;
        const total = old.reduce((t, e) => t + (e.kind === 'out' ? -1 : 1) * Math.abs(Number(e.amount) || 0), 0);
        const d = new Date(), e = { id: ST.newId(), kind: total < 0 ? 'out' : 'in', amount: Math.abs(total), note: `${d.getMonth() + 1}/${d.getDate()}までの繰越（${old.length}件をまとめました）` };
        const ids = new Set(old.map(x => x.id).filter(Boolean)), moved = [];
        ['weapons', 'items', 'beasts', 'goods'].forEach(k => (s[k] || []).forEach(x => { if (x && x.paidId && ids.has(x.paidId)) { moved.push([x, x.paidId]); x.paidId = e.id; } }));
        s.ledger = [e]; touch(); renderEdit(); $('#v-edit [data-act="ledgerSum"]')?.closest('.sec')?.querySelector('[data-p="ledger.0.note"]')?.focus();
        toast(`収支の記録${old.length}件を、繰越の1行にまとめました（所持金 ${yen(total)}Di はそのまま）`, { undo: () => { if (sh() !== s || s.ledger.length !== 1 || s.ledger[0] !== e) return; s.ledger = old; moved.forEach(([x, id]) => { x.paidId = id; }); touch(); renderEdit(); } });
        return;
      }
      case 'buy': {
        const s = sh(), x = s[list][i]; if (!x || paidOf(s, x)) return; const c = buyCost(list, x), price = c.total; if (!price) return;
        // 収支の金額の上限（9,999,999Di）をこえる買い物は記録しない（数の打ちまちがいのことが多いため）
        if (price > 9999999) { toast(`${x.n || 'アイテム'}の金額が ${yen(price)}Di になり、記録できる上限（9,999,999Di）をこえます。値段と数を見直してください`, { kind: 'bad' }); return; }
        const kind = { items: '魔具', beasts: '獣甲', goods: 'アイテム', weapons: '武器' }[list];
        const e = { id: ST.newId(), kind: 'out', amount: price, note: `${x.n || kind}${c.q > 1 ? '×' + c.q : ''}購入` }; s.ledger.push(e); x.paidId = e.id; touch(); renderEdit();
        $(`#v-edit [data-p="${list}.${i}.price"]`)?.focus();
        toast(`${x.n || kind}${c.q > 1 ? `を${c.q}個` : 'の'}購入を記録しました（−${c.q > 1 ? `${yen(c.p)}Di×${c.q}＝` : ''}${yen(price)}Di）`, { undo: () => { if (sh() !== s) return; s.ledger = s.ledger.filter(y => y !== e); x.paidId = ''; touch(); renderEdit(); } });
        return;
      }
      case 'tog': {
        const x = sh()[list][i]; if (!x) return; const open = !S.open.has(x); if (open) S.open.add(x); else S.open.delete(x);
        b.setAttribute('aria-expanded', String(open)); document.getElementById(b.getAttribute('aria-controls')).hidden = !open; return;
      }
      case 'togAll': {
        const L = sh()[list], open = !L.every(x => S.open.has(x)); L.forEach(x => (open ? S.open.add(x) : S.open.delete(x)));
        renderEdit(); $(`#v-edit [data-act="togAll"][data-list="${list}"]`)?.focus(); return;
      }
      case 'slots': {
        tbl().slots = ST.clampSlots(b.dataset.n); saveNow(); rerenderTableViews();
        $(`[data-act="slots"][data-n="${tbl().slots}"]`)?.focus(); return;
      }
      case 'tblEdit': S.tblEdit = !S.tblEdit; rerenderTableViews(); (S.tblEdit ? $('[data-tf="name"]') : $('.tpick [data-act="tblEdit"]'))?.focus(); return;
      case 'tblNewOpen': S.step = 1; S.nt = { name: '', scenario: tbl().scenario, slots: tbl().slots, startMoney: tbl().startMoney }; S.tblEdit = false; rerenderTableViews(); $('#ntName')?.focus(); return;
      case 'tblCancel': S.nt = null; S.step = null; rerenderTableViews(); $('[data-act="tblNewOpen"]')?.focus(); return;
      case 'ntSlots': S.nt.slots = ST.clampSlots(b.dataset.n); $$('[data-act="ntSlots"]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); return;
      case 'tblCreate': {
        const d = S.nt; if (!d) return;
        if (!String(d.name).trim()) { $('#ntMsg').textContent = '卓の名前を入れてください'; $('#ntName').focus(); return; }
        const t = ST.newTable({ name: d.name.trim(), scenario: d.scenario.trim(), slots: d.slots, startMoney: d.startMoney }); S.db.tables.push(t);
        S.nt = null; S.step = 2; switchTable(t.id);
        toast(`卓「${t.name}」を立てました。次は「新規キャラクターシートを作る」です`);
        ($('#v-list [data-act="new"]') || $('#tblSel'))?.focus(); return;
      }
      case 'goStep': {
        const n = +b.dataset.n; if (S.nt && n !== 1) { S.nt = null; } S.step = n; renderList();
        const sec = $('#step-' + n); if (!sec) return;
        const fits = sec.offsetHeight < innerHeight * 0.75;
        sec.scrollIntoView({ block: fits ? 'center' : 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        sec.querySelector('h3')?.focus({ preventScroll: true }); return;
      }
      case 'jumpImport': { const el = $('#s-import'); el?.scrollIntoView({ block: 'start' }); $('#inCode')?.focus({ preventScroll: true }); return; }
      case 'tblDel': {
        const t = tbl(); if (S.db.tables.length < 2 || S.db.sheets.some(x => x.table === t.id) || t.gm.length) return;
        const at = S.db.tables.indexOf(t);
        S.db.tables = S.db.tables.filter(x => x !== t); S.tblEdit = false; switchTable(S.db.tables[0].id);
        toast(`卓「${t.name}」を消しました`, { ms: 10000, undo: () => { if (S.db.tables.includes(t)) return; S.db.tables.splice(Math.min(at, S.db.tables.length), 0, t); switchTable(t.id); } }); return;
      }
      case 'new': {
        if (!room()) return;
        const ns = C.newSheet(); ns.ledger[0].amount = tbl().startMoney; ns.pcNo = nextPcNo(); // 卓の初期所持金、空いているPCの色
        const e2 = { id: ST.newId(), updatedAt: Date.now(), table: tbl().id, data: ns };
        S.db.sheets.push(e2); S.db.current = e2.id; saveNow(); go('edit', true); return;
      }
      case 'open': S.db.current = b.dataset.id; saveNow(); $('#v-edit').innerHTML = ''; go('edit', true); return;
      case 'openRoll': S.db.current = b.dataset.id; saveNow(); $('#v-edit').innerHTML = ''; go('roll', true); return;
      // ---- 判定ビルダー
      case 'ck': {
        const c = curChecks().find(x => x.k === b.dataset.k); if (!c) return;
        selectCheck(c);
        const inList = !!b.closest('#rChecks');
        renderBuilder();
        if (!inList) { $('#bName')?.focus(); return; }
        return; // 細い幅でもページは動かさない（コマンドは画面の下の帯に出る）
      }
      case 'rNotes': { S.rNotes = !S.rNotes; b.setAttribute('aria-pressed', S.rNotes); $('#rChecks')?.classList.toggle('notes', S.rNotes); return; }
      case 'sumPick': {
        const gm = !!b.closest('#v-gm'), s = gm ? gmEntry()?.data : sh(); if (!s) return;
        const c = R.checks(s).find(x => x.k === b.dataset.k), box = b.closest('.sumv')?.querySelector('.sdet'); if (!c || !box) return;
        b.closest('.sumv').querySelectorAll('.schip').forEach(x => x.setAttribute('aria-pressed', x === b));
        const sgnS = v => v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
        const lines = R.targetsFor(c, c.kind).map(t => ({ t, cmd: R.command(c, { kind: c.kind, t: t.t, x: 0, m: 0 }), v: R.varCommand(c, { kind: c.kind, t: t.t, x: 0, m: 0 }) }));
        box.innerHTML = `<div class="sdh"><b>${esc(c.n)}</b><span>${esc([c.g, c.ab].filter(Boolean).join('・'))}・判定数 ${c.dice}${c.mod ? '・補正 ' + sgnS(c.mod) : ''}・${c.kind === 'GA' ? '戦闘判定' : '通常判定'}</span></div>
          ${lines.map(({ t, cmd, v }, i) => `<div class="sdl"><code>${esc(cmd)}</code><span class="snote">${t.name ? `${esc(t.name)}・基準値${t.t}${t.dm != null && t.dm !== '' ? `・ダメージ${esc(t.dm)}` : ''}` : `目標値${t.t}`}</span><span class="sdb"><button type="button" class="btn sm" data-act="sumCopy" data-c="${esc(cmd)}">${ICON.copy}コピー</button><button type="button" class="btn sm" data-act="sumCopy" data-c="${esc(v)}" title="チャットパレット用（判定数を変数にした形）">変数の形</button></span></div>`).join('')}
          <div class="row"><button type="button" class="btn sm" data-act="${gm ? 'gmSel' : 'goRoll'}" data-k="${esc(c.k)}">${I('dice-5')}判定画面へ（追加ダイス・修正）</button><span class="msg" role="status"></span></div>`;
        return;
      }
      case 'sumCopy': return copy(b.dataset.c, b.closest('.sdet').querySelector('.msg'), 'コピーしました。ココフォリアのチャットに貼ってね');
      case 'gmView': { S.gmView = b.dataset.v; renderGm(); $$(`[data-act="gmView"][data-v="${S.gmView}"]`).find(x => x.offsetParent)?.focus({ preventScroll: true }); return; }
      case 'gmNotes': { S.gmNotes = !S.gmNotes; b.setAttribute('aria-pressed', S.gmNotes); const t = $('#gmLead'); if (t) t.hidden = !S.gmNotes; return; }
      case 'sheetTog': { S.sheetOpen = !S.sheetOpen; b.setAttribute('aria-expanded', S.sheetOpen); $('#bld')?.classList.toggle('open', S.sheetOpen); sheetSize(); return; }
      case 'sheetClose': { const k = S.r.sel; S.r.sel = null; S.sheetOpen = false; renderBuilder(); $$('#rChecks .ck[aria-pressed="true"]').forEach(x => x.setAttribute('aria-pressed', 'false')); if (k) $(`#rChecks [data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); return; }
      case 'addInc': { const c = curChecks().find(x => x.k === S.r.sel); const inc = c && R.comboFor(c, S.r.ach).inc; if (!inc) return;
        S.r.x = Math.min(30, S.r.x + inc); renderBuilder(); toast(`次の連撃の増加に+${inc}しました（増加 ${S.r.x}）`); return; }
      case 'goRoll': S.pendingSel = b.dataset.k; go('roll', true); return;
      case 'skFewE': {
        S.skFewE = !S.skFewE; try { localStorage.setItem('dh-sk-few-edit', S.skFewE ? '1' : '0'); } catch (err) { /* 覚えられなくても動く */ }
        b.outerHTML = skFewEBtn(); fewSkills(); $('#v-edit [data-act="skFewE"]')?.focus(); return;
      }
      case 'skFew': {
        S.skFew = !S.skFew; try { localStorage.setItem('dh-sk-few', S.skFew ? '1' : '0'); } catch (err) { /* 覚えられなくても動く */ }
        if (S.view === 'gm') renderGm(); else { $$('.skfew').forEach(x => { x.outerHTML = skFewBtn(); }); renderChecks(); }
        $('.skfew')?.focus(); return;
      }
      case 'gmSel': { const c = R.checks(gmEntry().data).find(x => x.k === b.dataset.k); if (!c) return; S.gmView = 'full'; selectCheck(c); renderGm(); if (!NARROW()) $('#bld')?.scrollIntoView({ block: 'start' }); $('#bName')?.focus({ preventScroll: true }); return; }
      case 'kind': { S.r.kind = b.dataset.kind; const c = curChecks().find(x => x.k === S.r.sel); if (c) S.r.t = R.defaultTarget(c, S.r.kind); } renderBuilder(); $(`#bld [data-kind="${S.r.kind}"]`)?.focus(); return;
      case 't': S.r.t = +b.dataset.t; renderBuilder(); $(`#tSeg [data-t="${S.r.t}"]`)?.focus(); return;
      case 'step': {
        const c = curChecks().find(x => x.k === S.r.sel); if (!c) return; const d = +b.dataset.d;
        if (b.dataset.step === 'a') { S.r.ach = Math.max(0, Math.min(99, (S.r.ach === '' || S.r.ach == null ? 0 : +S.r.ach) + d)); renderBuilder(); return; }
        if (b.dataset.step === 'x') S.r.x = Math.max(Math.min(0, -c.dice), Math.min(30, S.r.x + d)); else S.r.m = Math.max(-20, Math.min(20, S.r.m + d));
        renderBuilder(); return;
      }
      case 'reset': S.r.m = 0; renderBuilder(); return;      // 修正値だけ0に
      case 'resetX': S.r.x = 0; renderBuilder(); return;     // 増加だけ0に
      case 'backList': { const c = $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`) || $('#rq'); c.scrollIntoView({ block: 'center' }); c.focus({ preventScroll: true }); return; }
      case 'cpCmd': return copy($('#cmd').textContent, $('#cpMsg'), 'コピーしました。ココフォリアのチャットに貼って送信してね');
      case 'cpVar': { const c = curChecks().find(x => x.k === S.r.sel); if (c) copy(R.varCommand(c, { kind: S.r.kind, t: S.r.t, x: S.r.x, m: S.r.m }), $('#cpMsg'), '変数の形でコピーしました。チャットパレットに貼ってね'); return; }
      case 'cpKoma': return copy(JSON.stringify(R.koma(rollSheet())), $('#kMsg'), 'コマをコピーしました。ココフォリアの盤面で貼り付けてね');
      case 'cardRoll': { const rs = rollSheet(); if (rs) DH_CARD.open(rs, C.calc(rs), pcc(rs)); return; }
      case 'cpPal': return copy(R.palette(rollSheet()), $('#kMsg'), 'チャットパレットをコピーしました');
      // ---- GM画面
      case 'gmRead': {
        const codes = ST.findCodes($('#gmCode').value);
        if (!codes.length) return gmMsg('キャラシコード（「DH」で始まる文字）が見つかりません', true);
        const list = [], bad = [];
        for (const c of codes) { try { list.push(await ST.decode(c)); } catch (err) { bad.push(c.slice(0, 12) + '…'); } }
        gmAdd(list, bad.length ? `（読めなかったコード：${bad.length}件）` : '', true); if (list.length) $('#gmCode').value = ''; return;
      }
      case 'gmPick': $('#gmFile')?.click(); return;
      case 'gmJump': {
        const id = b.dataset.g; if (id === 'gmg-6' && !S.gmSpOpen) { S.gmSpOpen = true; const t = $('#gmSp'); if (t) t.hidden = false; $('#v-gm [data-act="gmSp"]')?.setAttribute('aria-expanded', 'true'); }
        const row = document.getElementById(id); if (!row) return;
        row.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        (row.querySelector('button') || row.querySelector('th'))?.focus({ preventScroll: true }); return;
      }
      case 'gmLocal': gmAdd(tSheets().map(e => JSON.parse(JSON.stringify(e.data))), ''); return;
      case 'gmSp': { S.gmSpOpen = !S.gmSpOpen; b.setAttribute('aria-expanded', S.gmSpOpen); const t = $('#gmSp'); if (t) t.hidden = !S.gmSpOpen; return; }
      case 'gmTab': S.gmTab = b.dataset.id; S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '' }; renderGm(); $(`#v-gm [data-act="gmTab"][data-id="${S.gmTab}"]`)?.focus(); return;
      case 'gmGo': {
        S.gmTab = b.dataset.id; const c = R.checks(gmEntry().data).find(x => x.k === b.dataset.k);
        S.r = { sel: c ? c.k : null, kind: c ? c.kind : 'G', t: c ? R.defaultTarget(c, c.kind) : 4, x: 0, m: 0, q: '' };
        renderGm(); showSel(); return;
      }
      case 'gmRemove': {
        // タブの×からは、そのPCを。PCの画面の下のボタンからは、今見ているPCを外す
        const e = b.dataset.id ? tbl().gm.find(x => x.id === b.dataset.id) : gmEntry(); if (!e) return; const at = tbl().gm.indexOf(e), wasCur = S.gmTab === e.id;
        tbl().gm = tbl().gm.filter(x => x !== e); if (wasCur) S.gmTab = (tbl().gm[0] || {}).id || 'table'; if (!tbl().gm.length) S.gmTab = null; saveNow(); renderGm();
        const nx = tbl().gm[Math.min(at, tbl().gm.length - 1)]; (nx ? $(`#v-gm .gtab[data-id="${CSS.escape(nx.id)}"]`) : $('#gmCode'))?.focus();
        toast(`「${nm(e.data.name)}」をGM画面から外しました`, { undo: () => { if (tbl().gm.length >= tbl().slots) return; tbl().gm.splice(at, 0, e); if (wasCur) S.gmTab = e.id; saveNow(); if (S.view === 'gm') renderGm(); } });
        return;
      }
      case 'gmClear': { const t = tbl(), was = t.gm, tab = S.gmTab; t.gm = []; S.gmTab = null; saveNow(); renderGm();
        toast('GM画面のPCを全員外しました（PLのキャラシそのものは消えていません）', { ms: 10000, undo: () => { if (t.gm.length) return; t.gm = was; S.gmTab = tab; saveNow(); renderGm(); } }); return; }
      case 'toVault': {
        if (!target || target.table === ST.VAULT) return;
        const from = target.table, wasCur = S.db.current === target.id; target.table = ST.VAULT;
        if (wasCur) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
        saveNow(); renderList(); navRender(); $('#vault h3')?.focus({ preventScroll: true });
        toast(`「${nm(target.data.name)}」を保管庫へしまいました`, { undo: () => { if (target.table !== ST.VAULT) return; target.table = from; if (wasCur) S.db.current = target.id; saveNow(); renderList(); navRender(); } });
        return;
      }
      case 'fromVault': {
        if (!target || target.table !== ST.VAULT) return;
        if (!room()) { toast(`「${tbl().name}」は人数いっぱいです（PC ${tbl().slots}人）。「卓の設定を変える」で人数を増やすか、ほかのキャラシを保管庫へしまってから出してください`); return; }
        const oldNo = target.data.pcNo, used = new Set(tSheets().map(e => String(e.data.pcNo || '')));
        if (!oldNo || used.has(String(oldNo))) target.data.pcNo = nextPcNo(); // PCの色が重なるときは、空いている色に
        target.table = tbl().id; target.updatedAt = Date.now();
        saveNow(); renderList(); navRender(); $(`#v-list [data-act="open"][data-id="${CSS.escape(target.id)}"]`)?.focus();
        toast(`「${nm(target.data.name)}」を「${tbl().name}」へ出しました`, { undo: () => { if (target.table === ST.VAULT) return; target.table = ST.VAULT; target.data.pcNo = oldNo; if (S.db.current === target.id) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; } saveNow(); renderList(); navRender(); } });
        return;
      }
      case 'dup': {
        if (!room()) return;
        const copyData = ST.normalize(JSON.parse(JSON.stringify(target.data))); copyData.name = (copyData.name || '名前なし') + '（コピー）'; copyData.pcNo = nextPcNo();
        S.db.sheets.splice(S.db.sheets.indexOf(target) + 1, 0, { id: ST.newId(), updatedAt: Date.now(), table: target.table, data: copyData }); saveNow(); renderList(); return;
      }
      case 'remove': {
        // 確認のダイアログは出さず、すぐ消して「元に戻す」を出す（ほかの「消す」と同じ作法）
        // 並びの控え。続けて消したときは、最初に消す前の並びを使い続ける（どの順に「元に戻す」を押しても、元の並びになるように）
        const now = S.db.sheets, kept = (S.delOrder || []).filter(x => now.includes(x));
        const order = S.delOrder = kept.length === now.length && kept.every((x, k) => x === now[k]) ? S.delOrder : now.slice();
        const at = order.indexOf(target), wasCur = S.db.current === target.id;
        S.db.sheets = S.db.sheets.filter(x => x !== target);
        if (wasCur) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
        saveNow(); renderList(); navRender(); $('#v-list [data-act="new"]')?.focus();
        toast(`「${nm(target.data.name)}」を削除しました${(tbl().gm || []).some(g => short(g.data.name) && short(g.data.name) === short(target.data.name)) ? '（GM画面の分は残ります）' : ''}`, { ms: 10000, keep: true, undo: () => {
          if (S.db.sheets.includes(target)) return;
          // 消す前に後ろにいた人の前（いなければ、前にいた人の後ろ）へ入れる
          const L = S.db.sheets, nx = order.slice(at + 1).find(x => L.includes(x)), pv = order.slice(0, at).reverse().find(x => L.includes(x));
          L.splice(nx ? L.indexOf(nx) : pv ? L.indexOf(pv) + 1 : L.length, 0, target); if (wasCur) { S.db.current = target.id; $('#v-edit').innerHTML = ''; }
          saveNow(); renderList(); navRender(); toast(`「${nm(target.data.name)}」を元に戻しました`);
        } });
        return;
      }
      case 'code': {
        if (!target) return;
        try { const code = await ST.encode(target.data); await copy(code, msgEl, 'キャラシコードをコピーしました。DiscordなどでGMに送ってね'); }
        catch (err) { toast('書き出せませんでした', { kind: 'bad' }); if (msgEl) { msgEl.textContent = '書き出せませんでした'; msgEl.classList.add('bad'); } }
        return;
      }
      case 'url': {
        if (!target) return;
        try { const u = ST.codeUrl(location.href, await ST.encode(target.data)); // 漢字の形（DH2）でURLを作る：英数字の形（DH1）より約2.3分の1の長さ
          await copy(u, msgEl, u.length > 2000 ? `URLをコピーしました。${u.length}文字あるので、Discordでは長すぎて送れないかもしれません。そのときはキャラシコードで送ってね` : 'URLをコピーしました。開くと、このキャラシを読み込めます'); }
        catch (err) { toast('書き出せませんでした', { kind: 'bad' }); }
        return;
      }
      case 'text': {
        if (!target) return; const t = DH_TEXT.toText(target.data);
        await copy(t, msgEl, t.length > 2000 ? `テキストでコピーしました（${t.length}字）。Discordの1回分（2000字）を超えるので、分けて貼ってね` : 'テキストでコピーしました。Discordなどに貼れます');
        return;
      }
      case 'histTake': {
        const e = entry(); if (!e) return; const before = e.data, v = (S.hist[e.id] || [])[i]; if (!v) return;
        const d = ST.takeVersion(S.hist, e.id, i, JSON.parse(jj(before)), e.updatedAt); if (!d) return;
        d.portraits = before.portraits; d.portraitIndex = before.portraitIndex; // 立ち絵は版の履歴に入れていないので、今のものを残す
        e.data = d; e.updatedAt = Date.now(); S.savedJ.set(e.id, { j: jj(d), at: e.updatedAt }); ST.saveHistory(S.hist); saveNow(); renderEdit();
        toast(`${whenStr(v.at)} の版に戻しました`, { undo: () => { if (entry() !== e) return; e.data = before; (S.hist[e.id] || []).shift(); e.updatedAt = Date.now();
          S.savedJ.set(e.id, { j: jj(before), at: e.updatedAt }); ST.saveHistory(S.hist); saveNow(); renderEdit(); } });
        return;
      }
      case 'manReset': {
        const s = sh(), L = manOn(s, b.dataset.grp); if (!L.length) return; const was = L.map(([p]) => [p, getP(s, p)]);
        L.forEach(([p]) => setP(s, p, 0)); touch(); renderEdit();
        $(`#v-edit [data-p="${CSS.escape(L[0][0])}"]`)?.focus();
        toast(`手で足した数を消して、計算値に戻しました（${L.map(x => x[1]).join('・')}）`, { undo: () => { if (sh() !== s) return; was.forEach(([p, v]) => setP(s, p, v)); touch(); renderEdit(); } });
        return;
      }
      case 'urlAdd': { const u = S.urlSheet; if (!u) return; S.urlSheet = null; if (!room()) { S.urlSheet = u; return; } addSheets([u], `URLから「${nm(u.name)}」を読み込みました`); return; }
      case 'urlGm': { const u = S.urlSheet; if (!u) return; S.urlSheet = null; gmAdd([u], '', true); go('gm'); return; }
      case 'urlNo': S.urlSheet = null; renderList(); $('#step-2 h3')?.focus({ preventScroll: true }); return;
      case 'card': if (target) DH_CARD.open(target.data, C.calc(target.data), pcc(target.data)); return;
      case 'json': await S.ready; if (target) { download(short(target.data.name) || 'キャラシ', ST.toJson(target.data)); toast('JSONファイルを保存しました'); refWarn(target.data); } return;
      case 'jsonAll': { await S.ready; const d = new Date(); download(`キャラシ_${tbl().name}_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`, ST.toJson(tSheets().map(x => x.data))); toast(`${tSheets().length}人分をJSONファイルに保存しました`); refWarn(tSheets().map(x => x.data)); return; }
      case 'backup': {
        if (!S.db.sheets.length) return;
        await S.ready;
        const d = new Date(), ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        try { download(`十文字版CS_まるごと控え_${ymd}`, ST.toBackup(S.db)); }
        catch (err) { toast('控えを保存できませんでした', { kind: 'bad' }); return; }
        S.db.backupAt = Date.now(); S.db.backupSnooze = 0; await askPersist(); saveNow(); renderList();
        toast(`まるごと控えを保存しました（卓${S.db.tables.length}つ・キャラシ${S.db.sheets.length}人分）`); refWarn(S.db.sheets.map(x => x.data)); return;
      }
      case 'bkLater': S.db.backupSnooze = Date.now() + BACKUP_EVERY; saveNow(); renderList(); $('#step-2 h3')?.focus({ preventScroll: true }); return;
      case 'pickFile': $('#inFile').click(); return;
      case 'readCode': {
        const v = $('#inCode').value.trim(); if (!v) return fail('キャラシコードを貼り付けてください');
        // Discord のメッセージごと貼られても読めるように、文の中からコードを拾う
        // まずそのまま読む（コードの途中に改行が入っていても読める）。だめなら、文の中から1つだけのコードを拾って読む
        try { let s; try { s = await ST.decode(v); } catch (e) { const found = ST.findCodes(v); if (found.length !== 1) throw e; s = await ST.decode(found[0]); }
          addSheets([s], `「${nm(s.name)}」を読み込みました`); }
        catch (err) { fail(codeErr(err)); }
        return;
      }
      case 'readSheet': {
        const v = $('#inSheet').value; if (!v.trim()) return fail('スプレッドシートの中身を貼り付けてください');
        try { const r = IM.importSheets(v).map(x => x.sheet); if (!r.length) throw new Error('名前のあるPCが見つかりません');
          addSheets(r, `${r.length}人分を取り込みました：${r.map(s => short(s.name)).join('、')}`); }
        catch (err) { fail(err); }
        return;
      }
    }
  });
  document.addEventListener('change', async e => {
    if (e.target.id !== 'inFile') return;
    const f = e.target.files && e.target.files[0]; if (!f) return;
    // セキュリティの作法：読むファイルの大きさに上限を設ける（とても大きなファイルで、タブが固まらないように）。
    // 立ち絵の入ったまるごと控えでも数MBなので、50MBあれば足りる
    if (f.size > 50 * 1024 * 1024) { e.target.value = ''; return fail(new Error('ファイルが大きすぎます（50MBまで）。このアプリで保存したJSONファイルを選んでください')); }
    try {
      const text = await f.text();
      if (!text.trim()) throw new Error('ファイルが空です。保存のときに中身が入らなかったようです。もう一度書き出したファイルを選んでください');
      const b = ST.parseBackup(text);
      if (b) { // まるごと控え：今あるものは残して、ないものだけ戻す
        const r = ST.mergeBackup(S.db, b);
        saveNow(); renderList(); navRender();
        const m = $('#inMsg'); if (m) { m.textContent = ''; m.classList.remove('bad'); }
        const got = [r.tables && `卓${r.tables}つ`, r.sheets && `キャラシ${r.sheets}人分`, r.gm && `GM画面のPC${r.gm}人分`].filter(Boolean).join('・');
        toast(got ? `まるごと控えから${got}を戻しました${r.same ? `（もうある${r.same}人分はそのまま）` : ''}` : 'まるごと控えの中身は、もう全部このブラウザにあります', { kind: got ? 'ok' : 'info', ms: 8000 });
      } else { const r = ST.fromJson(text); addSheets(r, `${r.length}人分を読み込みました：${r.map(s => nm(s.name)).join('、')}`); }
    }
    catch (err) { fail(err); }
    e.target.value = '';
  });
  addEventListener('hashchange', () => { if (ST.codeFromHash(location.hash) != null) takeUrlCode().then(route); else route(); });
  // コードが貼られたら「コードを読み込む」を主ボタンに
  document.addEventListener('input', e => { if (e.target.id === 'inCode') $('[data-act="readCode"]')?.classList.toggle('pri', !!e.target.value.trim()); });

  // ---- 判定・ココフォリア画面
  // 判定の一覧の群と、ココフォリアの欄は、たためる。たたんだかどうかはブラウザに覚えておく
  const rollOpenKey = 'dh-roll-open';
  const rollState = (() => { try { return JSON.parse(localStorage.getItem(rollOpenKey) || '{}') || {}; } catch (e) { return {}; } })();
  const isRollOpen = id => (id in rollState ? !!rollState[id] : true);
  document.addEventListener('toggle', e => { const d = e.target; if (!d.dataset || !d.dataset.rsec) return; if ((d.dataset.rsec.startsWith('g:') && S.r.q.trim())) return;
    rollState[d.dataset.rsec] = d.open; try { localStorage.setItem(rollOpenKey, JSON.stringify(rollState)); } catch (err) { /* 覚えられなくても動く */ } }, true);
  const curChecks = () => R.checks(rollSheet());
  // 一般技能の絞り込み：レベル・補正のあるもの（と自分で足した技能）だけ並べる。判定画面・GM画面で共通、ブラウザに覚えておく
  S.skFewE = (() => { try { return localStorage.getItem('dh-sk-few-edit') === '1'; } catch (e) { return false; } })();
  S.skFew = (() => { try { return localStorage.getItem('dh-sk-few') === '1'; } catch (e) { return false; } })();
  // 編集タブの「一般技能」のしぼり込みは、判定・GM画面とは別に覚える（はじめは全部出す）
  const skFewEBtn = () => `<button type="button" class="btn sm" data-act="skFewE" aria-pressed="${!!S.skFewE}">${I(S.skFewE ? 'check' : 'list-checks')}レベル・補正のあるものだけ</button>`;
  const skFewBtn = () => `<button type="button" class="btn sm skfew" data-act="skFew" aria-pressed="${S.skFew}">${I(S.skFew ? 'check' : 'list-checks')}一般技能はレベル・補正のあるものだけ</button>`;
  function selectCheck(c) {
    Object.assign(S.r, { sel: c.k, kind: c.kind, x: 0, m: 0, t: R.defaultTarget(c, c.kind), ach: '' });
    $$('#rChecks .ck').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === c.k)));
  }
  // 細い幅（判定の一覧とコマンドが1列に並ぶ幅）
  const NARROW = () => matchMedia('(max-width:900px)').matches;
  // 下にくっついたコマンドの帯の高さだけ、ページの下をあける（一覧の最後が帯に隠れないように）。お知らせも帯の上に出す
  let sheetRO = null, sheetEl = null;
  function sheetSize() {
    // 帯の高さが中身で変わったときも測り直す
    { const b = $('#bld'); if (b && b !== sheetEl && 'ResizeObserver' in window) { sheetRO = sheetRO || new ResizeObserver(() => sheetSize()); if (sheetEl) sheetRO.unobserve(sheetEl); sheetRO.observe(b); sheetEl = b; } }
    const bl = $('#bld'), on = !!(bl && bl.classList.contains('on') && NARROW() && bl.getClientRects().length > 0);
    document.documentElement.style.setProperty('--sheetH', on ? Math.ceil(bl.getBoundingClientRect().height) + 'px' : '0px');
  }
  addEventListener('resize', () => sheetSize());
  // 選んだ判定を見せる：広い幅は右のコマンドへ、細い幅は一覧の中の、選んだボタンへ
  function showSel() {
    if (NARROW()) { const el = $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }); }
    else { $('#bld')?.scrollIntoView({ block: 'start' }); $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`)?.focus({ preventScroll: true }); }
  }
  // Esc で下の帯を閉じる（細い幅）
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && NARROW() && $('#bld.on') && e.target.closest && e.target.closest('#bld')) { e.preventDefault(); $('#bld [data-act="sheetClose"]')?.click(); } });
  function renderRoll(target = '#v-roll', color) {
    const s = rollSheet(); if (!s) return;
    // 同じidの部品が2か所にできないよう、もう片方は空にする
    if (target === '#v-roll') { const g = $('#gmBody'); if (g) g.innerHTML = ''; } else $('#v-roll').innerHTML = '';
    const r = C.calc(s);
    // 判定タブでは数値の帯と信条を出さない（GM画面では、まとめと同じ見出しを出す）
    const gm = target !== '#v-roll';
    // 編集タブに「まだ入っていない所」の行があるときは、判定タブも同じだけあけて、中身の始まる高さをそろえる
    const miss = !gm && missingOf(s).length ? ' hasmiss' : '';
    $(target).innerHTML = `${gm ? sumHead(s, color, true, r) : `<div class="pchead nostats${miss}">
        <h2 id="h-roll">${face(s) ? `<img class="rollface" src="${esc(face(s))}" alt="" style="--pc:${color || pcc(s)}">` : ''}<i class="pcdot" style="--pc:${color || pcc(s)}"></i>${esc(short(s.name) || '名前なし')}</h2>
        <div class="row pcmeta"><a class="btn sm" href="#edit">${I('pencil')}このキャラシを編集</a><span class="who">${esc([s.pl && 'PL ' + s.pl, s.race, '総ランク ' + r.rankTotal].filter(Boolean).join('・'))}</span></div>
      </div>`}
      <div class="play">
        <div>
          <div class="findrow"><div class="find">${I('search', 'fic')}<label class="sr" for="rq">技能・武器をさがす</label><input id="rq" type="search" placeholder="技能・武器をさがす（例：隠密、銘刀）" autocomplete="off" value="${esc(S.r.q)}"></div>
          ${skFewBtn()}<button type="button" class="btn sm qbtn" data-act="rNotes" aria-pressed="${!!S.rNotes}" aria-controls="rChecks" title="判定の種類ごとの説明を出す">${I('circle-help')}<span class="sr">判定の種類ごとの説明を出す</span></button></div>
          <div id="rChecks"${S.rNotes ? ' class="notes"' : ''}></div>
        </div>
        <aside class="rside" aria-label="判定コマンドとココフォリア">
          <div class="card bld" id="bld">
            <h3><span id="bName">判定を選んでね</span><small id="bInfo"></small><span class="sheetctl"><button type="button" class="btn sm" data-act="sheetTog" aria-expanded="${!!S.sheetOpen}" aria-controls="bBody">${I('chevron-up', 'tog')}<span>くわしく</span></button><button type="button" class="btn sm" data-act="sheetClose" title="閉じる">${I('x')}<span class="sr">判定コマンドを閉じる</span></button></span></h3>
            <p class="lead m0" id="bHint"><span class="wide">左</span><span class="narrow">上</span>の一覧から技能や武器を押すと、ここに判定コマンドができます。</p>
            <div id="bBody" hidden>
              <div class="brow"><span class="lb" id="lbKind">判定の種類</span><div class="seg" role="group" aria-labelledby="lbKind"><button type="button" data-act="kind" data-kind="G" aria-pressed="true">通常判定</button><button type="button" data-act="kind" data-kind="GA" aria-pressed="false">戦闘判定</button></div></div>
              <div class="brow"><span class="lb" id="lbT">目標値</span><div class="seg" role="group" aria-labelledby="lbT" id="tSeg"></div></div>
              <div class="brow"><span class="lb" id="lbX">追加ダイス</span><div class="step" role="group" aria-labelledby="lbX"><button type="button" data-act="step" data-step="x" data-d="-1" aria-label="1つ減らす">−</button><input id="xIn" class="stepin" ${NUM_T} step="1"${NUM_KB} aria-labelledby="lbX"><button type="button" data-act="step" data-step="x" data-d="1" aria-label="1つ増やす">＋</button></div><button class="btn sm" type="button" data-act="resetX" aria-label="増加を0に戻す">${I('rotate-ccw')}元に戻す</button><span class="msg" id="xTot" aria-live="polite"></span></div>
              <div class="brow"><span class="lb" id="lbM">修正値</span><div class="step" role="group" aria-labelledby="lbM"><button type="button" data-act="step" data-step="m" data-d="-1" aria-label="修正値を1下げる">−</button><output id="mOut" aria-live="polite"></output><button type="button" data-act="step" data-step="m" data-d="1" aria-label="修正値を1上げる">＋</button></div><button class="btn sm" type="button" data-act="reset" aria-label="修正値を0に戻す">${I('rotate-ccw')}元に戻す</button></div>
              <div id="dmg"></div>
              <div id="spellInfo"></div>
              <div class="cmd"><code id="cmd"></code><div class="sub" id="cmdSub"></div><span class="var" id="cmdVar"></span></div>
              <div class="brow"><button class="btn pri" type="button" data-act="cpCmd">${ICON.copy}コマンドをコピー</button><button class="btn sm" type="button" data-act="cpVar">${ICON.copy}変数の形でコピー</button></div>
              <p class="msg" id="cpMsg" role="status"></p>
              <div id="comboBox" class="combo" hidden>
                <div class="brow"><label class="lb" for="achIn" id="lbA">達成数</label><div class="step" role="group" aria-labelledby="lbA"><button type="button" data-act="step" data-step="a" data-d="-1" aria-label="達成数を1減らす">−</button><input id="achIn" class="stepin" ${NUM_T} min="0" step="1"${NUM_KB} placeholder="結果"><button type="button" data-act="step" data-step="a" data-d="1" aria-label="達成数を1増やす">＋</button></div><span class="btn sm ghost-sp" aria-hidden="true">${I('rotate-ccw')}元に戻す</span><span class="msg">ダイスボットの「成功」＋修正の数</span></div>
                <dl class="cres" aria-live="polite"><div><dt>連撃増加値</dt><dd id="cbInc">—</dd></div><div><dt>闘技チット</dt><dd id="cbChit">—</dd></div><div><dt>ダメージ修正</dt><dd id="cbDmg">—</dd></div><div><dt>連撃回数</dt><dd id="cbN">—</dd></div></dl>
                <p class="msg" id="cbNote"></p>
                <div class="brow"><button type="button" class="btn sm" data-act="addInc" id="cbAdd" disabled>${I('plus')}次の連撃の増加に足す</button></div>
                <details><summary>${I('zap')}連撃表を見る</summary><div class="scroll"><table class="t ctab" id="cbTable"></table></div></details>
              </div>
              <button type="button" class="btn sm back" data-act="backList">${I('arrow-up')}判定の一覧に戻る</button>
              <details class="howd" id="howd"${S.howOpen ? ' open' : ''}><summary>${I('book-open')}判定のしくみ</summary><ul class="how" id="how"></ul></details>
            </div>
          </div>
          <details class="card ccf" id="ccf" data-rsec="ccf"${isRollOpen('ccf') ? ' open' : ''}>
            <summary><h3>${I('copy')}ココフォリアに持っていく</h3>${I('chevron-down', 'chev')}</summary>
            <p class="lead mt0">コマには生命力・気力と、技能ごとの判定数が変数で入り、チャットパレットもついてきます。一般技能は、レベルや補正があるもの・自分で足したものだけを並べます。</p>
            <div class="brow mt0"><button class="btn pri" type="button" data-act="cpKoma">${ICON.copy}コマをコピー</button><button class="btn sm" type="button" data-act="cpPal">${I('scroll-text')}チャットパレットだけコピー</button><button class="btn sm" type="button" data-act="cardRoll">${I('image-down')}キャラカードを画像で保存</button></div>
            <p class="msg" id="kMsg" role="status"></p>
            <ol class="how"><li>「コマをコピー」を押す</li><li>ココフォリアの部屋で、盤面をクリックしてから貼り付け（Ctrl+V／⌘V）</li><li>チャットパレットの行を選び、修正や（戦闘で連撃などがあれば）増加の「+0」を書きかえて振る。牽制・通常・渾身は行ごとに分かれています</li></ol>
            <details><summary>チャットパレットの中身を見る</summary><pre id="palPre" class="pal" tabindex="0" aria-label="チャットパレットの中身"></pre></details>
          </details>
        </aside>
      </div>`;
    $('#palPre').textContent = R.palette(s, r);
    renderChecks(); renderBuilder();
  }
  function renderChecks() {
    const L = curChecks(), q = S.r.q.trim();
    const sgnS = v => v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
    const btn = c => `<button type="button" class="ck ${c.dice > 0 ? '' : 'zero'}" data-act="ck" data-k="${esc(c.k)}" aria-pressed="${S.r.sel === c.k}"><span class="n">${esc(c.n)}</span><span class="a">${esc(c.ab || '')}</span><span class="d">${c.dice}${c.mod ? `<small>${sgnS(c.mod)}</small>` : ''}</span></button>`;
    // 能力値・戦闘技能は3列（3・3）。一般技能は能力値ごとにまとめて、能力値が変わるところで改行する
    const body = (g, G) => {
      if (g === '一般技能') {
        const sub = [...D.ABILITIES.map(a => [a, G.filter(c => !c.extra && c.ab === a)]), ['自分で足した技能', G.filter(c => c.extra || !D.ABILITIES.includes(c.ab))]];
        return sub.filter(([, X]) => X.length).map(([a, X]) => `<div class="cksub"><h4>${esc(a)}</h4><div class="cks">${X.map(btn).join('')}</div></div>`).join('');
      }
      return `<div class="cks${g === '能力値' || g === '戦闘技能' ? ' c3' : ''}">${G.map(btn).join('')}</div>`;
    };
    $('#rChecks').innerHTML = !L.length ? '<p class="empty">種族を選ぶと、判定の一覧が出ます。「編集」で種族と能力値を入れてください。</p>'
      : ['武器', '術技', '戦闘技能', '能力値', '一般技能'].map(g => { // 戦闘でよく振る武器・術技を上に。闘技・魔術は一覧に出さない（術技で振る）
        // 絞り込み中でも、さがしているときは見つかったものを全部出す
        const few = S.skFew && !q && g === '一般技能';
        const all = L.filter(c => c.g === g && (!q || c.n.includes(q) || (c.ab || '').includes(q))), G = few ? all.filter(R.varied) : all;
        const hid = all.length - G.length, hidNote = hid ? `<p class="note skhid">ほかの一般技能${hid}個は、レベルも補正もなく、能力値と同じ判定数です（上のボタンで全部出せます）</p>` : '';
        if (!G.length) return few && hid ? `<details class="grp" data-rsec="g:${g}" open><summary><h3>${I(GRPICON[g])}${g}<span class="cnt">0</span></h3>${I('chevron-down', 'chev')}</summary>${hidNote}</details>` : '';
        // 探しているときは、たたんだ群もひらいて見せる
        return `<details class="grp" data-rsec="g:${g}"${q || isRollOpen('g:' + g) ? ' open' : ''}><summary><h3>${I(GRPICON[g])}${g}<span class="cnt">${G.length}</span>${R.GNOTE[g] ? `<small class="gnote">${R.GNOTE[g]}</small>` : ''}</h3>${I('chevron-down', 'chev')}</summary>` + body(g, G) + hidNote + '</details>';
      }).join('') || '<p class="empty">見つかりませんでした</p>';
  }
  function renderBuilder() {
    const c = curChecks().find(x => x.k === S.r.sel), o = S.r;
    const sgnS = v => v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
    $('#bBody').hidden = !c; $('#bHint').hidden = !!c;
    // 細い幅では、判定を選ぶとコマンドが画面の下にくっついて出る（一覧の場所はそのまま）
    const bl = $('#bld'); if (bl) { bl.classList.toggle('on', !!c); bl.classList.toggle('open', !!S.sheetOpen); } sheetSize();
    // 押したボタンが下の帯に隠れたときだけ、隠れた分だけ少し動かす
    if (c && NARROW() && bl && bl.classList.contains('on')) { const el = $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`), top = bl.getBoundingClientRect().top; if (el) { const b = el.getBoundingClientRect().bottom; if (b > top - 8 && b < innerHeight + 4) scrollBy({ top: b - top + 12 }); } }
    if (!c) { $('#bName').textContent = '判定を選んでね'; $('#bInfo').textContent = ''; return; }
    $('#bName').textContent = c.br[0] + c.n + c.br[1];
    $('#bName').tabIndex = -1;
    $('#bInfo').textContent = `${c.g}${c.ab ? '・' + c.ab : ''}　判定数 ${c.dice}${c.mod ? '・補正 ' + sgnS(c.mod) : ''}`;
    $$('#bld [data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === o.kind)));
    const T = R.targetsFor(c, o.kind), stance = o.kind === 'GA' && !c.fixed;
    if (!T.some(x => x.t === o.t)) o.t = R.defaultTarget(c, o.kind);
    const cur = T.find(x => x.t === o.t) || {};
    $('#tSeg').innerHTML = stance
      ? T.map(x => `<button type="button" data-act="t" data-t="${x.t}" aria-pressed="${x.t === o.t}"><span class="sn">${x.name}</span>${x.t}<span class="sr">（基準値）</span></button>`).join('')
      : `<span class="fixedv">${c.fixed || o.t}</span><span class="msg padx">${c.fixed ? '防御・避けは3で固定' : '通常判定は4で固定'}</span>`;
    $('#tSeg').classList.toggle('seg', stance); $('#tSeg').classList.toggle('stance', stance);
    $('#lbT').textContent = stance ? '基準値' : '目標値';
    const total = R.diceOf(c, o.x); // 0以下は0個で振る
    $('#lbX').textContent = o.kind === 'GA' ? '増加' : '追加ダイス';
    const xi = $('#xIn'); if (document.activeElement !== xi) xi.value = String(o.x);
    $('#xTot').textContent = o.kind === 'GA' ? `連撃などで増えたダイス。合計 ${total}個（判定数${c.dice}${o.x ? sgnS(o.x) : ''}）` : `合計 ${total}個${c.dice + o.x < 0 ? `（判定数${c.dice + o.x}なので0個で振ります。達成数は修正値だけ）` : ''}`;
    $('#mOut').textContent = sgnS(c.mod + o.m);
    $('#dmg').innerHTML = stance && T.some(x => x.dm != null) ? `<div class="dmg" aria-label="基準値ごとの基本ダメージ">${T.map(x => `<span class="${x.t === o.t ? 'on' : ''}">${x.name}：ダメージ ${x.dm ?? '-'}</span>`).join('')}</div>` : '';
    $('#cmd').textContent = R.command(c, o);
    $('#cmdSub').textContent = `ダイス${total}個・${stance ? `基準値${o.t}（${cur.name || '-'}）` : `目標値${c.fixed || o.t}`}・修正${sgnS(c.mod + o.m)}・${o.kind === 'GA' ? '戦闘判定' : '通常判定'}`;
    // 変数の形は、ココフォリアのチャットパレットに置いて使う形。修正が0でも「+0」を書いておき、振る前にそこを書きかえられるようにしている
    $('#cmdVar').innerHTML = `変数の形：${esc(R.varCommand(c, { kind: o.kind, t: o.t, x: o.x, m: o.m }))}<small>（チャットパレット用。修正が0でも「+0」を書いておくので、振る前にそこを書きかえられます）</small>`;
    $('#spellInfo').innerHTML = ''; // 闘技・魔術の一覧は出さない（術技で振る）
    // 連撃表：戦闘判定のときだけ
    const cb = $('#comboBox'); cb.hidden = o.kind !== 'GA';
    if (o.kind === 'GA') {
      const ai = $('#achIn'); if (document.activeElement !== ai) ai.value = o.ach ?? '';
      const has = o.ach !== '' && o.ach != null, r2 = R.comboFor(c, has ? o.ach : 0);
      $('#cbInc').textContent = has ? (r2.inc == null ? 'なし' : '+' + r2.inc) : '—';
      $('#cbChit').textContent = has ? String(r2.chit) : '—';
      $('#cbDmg').textContent = has && c.lv >= 5 ? (r2.dmg ? '+' + r2.dmg : 'なし') : '—';
      $('#cbN').textContent = r2.count ? `${r2.count}回` : '—';
      $('#cbNote').textContent = c.combo ? `連撃表（${r2.art}）の補正込み${r2.incMod ? `：増加値補正${r2.incMod > 0 ? '+' : ''}${r2.incMod}` : ''}${r2.chitMod ? `、チット補正${r2.chitMod > 0 ? '+' : ''}${r2.chitMod}` : ''}。ダイスボットの表示は補正なしの値です`
        : (c.art ? `連撃表に「${c.art}」の行がないので、補正なしの値です` : '術技と結びついていないので、補正なしの値です');
      if (c.lv < 5) $('#cbNote').textContent += '。ダメージ修正は術技Lv5から';
      $('#cbAdd').disabled = !(has && r2.inc);
      $('#cbTable').innerHTML = `<thead><tr><th scope="col">達成数</th><th scope="col" class="num">連撃増加値</th><th scope="col" class="num">闘技チット</th>${c.lv >= 5 ? '<th scope="col" class="num">ダメージ修正</th>' : ''}</tr></thead><tbody>`
        + R.comboTable(c).map(x => `<tr${has && +o.ach >= x.from && (x.to == null || +o.ach <= x.to) ? ' class="on"' : ''}><td>${x.to == null ? `${x.from}〜` : x.from === x.to ? x.from : `${x.from}〜${x.to}`}</td><td class="num">${x.inc == null ? '—' : '+' + x.inc}</td><td class="num">${x.chit}</td>${c.lv >= 5 ? `<td class="num">${x.dmg ? '+' + x.dmg : '—'}</td>` : ''}</tr>`).join('') + '</tbody>';
    }
    $('#how').innerHTML = [`出目が${c.fixed || o.t}以上のダイス1個で1成功。成功の数に修正値を足したものが達成数。`, '2個以上振って、全部のダイスが同じ目で、すべて成功していたら、成功の数が2倍（幸運の助け）。修正値はそのあとに足します。',
      o.kind === 'GA' ? '戦闘判定は基準値で振ります。基準値は武器ごとに違い、牽制・通常・渾身の順に当たりにくくなります。連撃の増加値と闘技チットも結果に表示されます。' : '通常判定の目標値は4で固定です。攻撃や術技は「戦闘判定」にすると基準値で振れます。',
      o.kind === 'GA' ? '連撃などでダイスが増えたら「増加」に入れてください。コマンドは (判定数+増加)GA基準値 の形で、ココフォリアのダイスボットがカッコの中を先に計算します。' : '',
      stance && c.g === '術技' ? (c.via ? `基準値とダメージは武器〈${c.via}〉のものを使っています。` : '基準値は武器ごとに違います。武器欄の「対応術技」でこの術技を選ぶと、その武器の基準値を使います（今は牽制3・通常4・渾身5）。') : '',
      stance && c.g !== '術技' && c.g !== '武器' ? '武器を使わない判定なので、基準値は牽制3・通常4・渾身5にしています。' : ''].filter(Boolean).map(t => `<li>${t}</li>`).join('');
  }
  document.addEventListener('input', e => {
    if (e.target.id === 'rq') { S.r.q = e.target.value; renderChecks(); }
    if (e.target.id === 'achIn') { const v = numStr(e.target.value); S.r.ach = v === '' ? '' : Math.max(0, parseInt(v, 10) || 0); renderBuilder(); }
    if (e.target.id === 'xIn') { // 増加・追加ダイスを直接入力
      const c = curChecks().find(x => x.k === S.r.sel); if (!c) return;
      const v = parseInt(numStr(e.target.value), 10); S.r.x = Number.isFinite(v) ? Math.max(Math.min(0, -c.dice), Math.min(30, v)) : 0; renderBuilder();
    }
  });

  // ---- GM画面
  function gmMsg(t, bad) { const m = $('#gmMsg'); if (bad) { if (m) { m.textContent = t; m.classList.add('bad'); } } else { if (m) { m.textContent = ''; m.classList.remove('bad'); } if (t) toast(t); } }
  // 受け取ったキャラシを並べる。同じPC名がいれば最新に差しかえ、人数の上限を超える分は足さない
  // GM画面にJSONファイルを読み込む（PLが「JSONで保存」したもの。何人分でも、何ファイルでも）
  async function gmFiles(files) {
    const list = [], bad = [];
    for (const f of [...(files || [])]) {
      try {
        if (f.size > 50 * 1024 * 1024) throw new Error('大きすぎます（50MBまで）');
        const text = await f.text(); if (!text.trim()) throw new Error('空のファイルです');
        if (ST.parseBackup(text)) throw new Error('まるごと控えのファイルです。PLに「JSONで保存」したファイルをもらってください');
        list.push(...ST.fromJson(text));
      } catch (err) { bad.push(`${f.name}：${failMsg(err)}`); }
    }
    if (!list.length) return gmMsg(bad.length ? `読み込めませんでした。${bad.join('／')}` : 'JSONファイルが選ばれていません', true);
    gmAdd(list, bad.length ? `（読めなかったファイル：${bad.join('／')}）` : '');
  }
  document.addEventListener('change', e => { if (e.target.id === 'gmFile') { const t = e.target; gmFiles(t.files).finally(() => { t.value = ''; }); } });
  // ファイルを「キャラシコードを貼る」の欄へドラッグしても読み込める
  document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('#v-gm .gmadd'); if (!z || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); z.classList.add('drop'); });
  document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('#v-gm .gmadd'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('drop'); });
  document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('#v-gm .gmadd'); if (!z || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); z.classList.remove('drop'); gmFiles(e.dataTransfer.files); });
  // キャラシコードとURLには立ち絵が入らない。GM画面のPCに立ち絵がないときは、このブラウザにある同じ名前のキャラシ（この卓が先）の立ち絵を見せる
  function ownFace(s) {
    const n = short(s.name); if (!n) return '';
    const L = S.db.sheets.filter(e => short(e.data.name) === n && face(e.data));
    const e = L.find(x => x.table === tbl().id) || L[0]; return e ? face(e.data) : '';
  }
  // noFace：キャラシコードかURLから来たもの（立ち絵が入っていないので、差しかえるときは前の立ち絵を残す）
  function gmAdd(list, extra, noFace) {
    let add = 0, upd = 0, skip = 0; let last = null;
    list.forEach(d => {
      const name = short(d.name);
      const old = name ? tbl().gm.find(e => short(e.data.name) === name) : null;
      if (old) { const was = old.data; old.data = ST.normalize(d); if (noFace && !old.data.portraits.length && was.portraits && was.portraits.length) { old.data.portraits = was.portraits; old.data.portraitIndex = was.portraitIndex; } old.addedAt = Date.now(); upd++; last = old.id; }
      else if (tbl().gm.length < tbl().slots) { const e = { id: ST.newId(), addedAt: Date.now(), data: ST.normalize(d) }; tbl().gm.push(e); add++; last = e.id; }
      else skip++;
    });
    if (last) S.gmTab = last;
    saveNow(); renderGm();
    gmMsg([add && `${add}人を並べました`, upd && `${upd}人を最新のキャラシに差しかえました`, skip && `PCの人数（${tbl().slots}人）を超える${skip}人は並べていません`].filter(Boolean).join('。') + (extra || '') || '並べるキャラシがありませんでした', !!skip && !add && !upd);
  }
  // GM画面のPCの並び替え（タブの順＝早見表の列の順）。並びは卓の gm 配列の順番そのもの
  function gmMove(from, to) {
    const L = tbl().gm; if (from === to || from < 0 || to < 0 || from >= L.length || to >= L.length) return;
    const before = L.slice(), [e] = L.splice(from, 1); L.splice(to, 0, e); saveNow(); renderGm();
    $(`#v-gm .gtab[data-id="${CSS.escape(e.id)}"]`)?.focus();
    toast(`「${nm(e.data.name)}」を${to + 1}番目にしました`, { undo: () => { tbl().gm = before; saveNow(); if (S.view === 'gm') renderGm(); } });
  }
  let gmDrag = -1;
  document.addEventListener('dragstart', e => { const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); if (!t) return; gmDrag = +t.dataset.gi; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.textContent.trim()); t.classList.add('dragging'); });
  document.addEventListener('dragend', () => { gmDrag = -1; $$('#v-gm .gtab.dragging,#v-gm .gtab.dropto').forEach(x => x.classList.remove('dragging', 'dropto')); });
  document.addEventListener('dragover', e => { if (gmDrag < 0) return; const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); $$('#v-gm .gtab.dropto').forEach(x => x !== t && x.classList.remove('dropto')); if (!t) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (+t.dataset.gi !== gmDrag) t.classList.add('dropto'); });
  document.addEventListener('drop', e => { if (gmDrag < 0) return; const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); if (!t) return; e.preventDefault(); const f = gmDrag; gmDrag = -1; gmMove(f, +t.dataset.gi); });
  document.addEventListener('keydown', e => { if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return; const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); if (!t) return; e.preventDefault(); const i = +t.dataset.gi; gmMove(i, i + (e.key === 'ArrowLeft' ? -1 : 1)); });
  function renderGm() {
    $('#v-list').innerHTML = '';
    const L = tbl().gm;
    if (S.gmTab !== 'table' && !gmEntry()) S.gmTab = L.length ? L[0].id : null;
    gmViewNav();
    const tabs = L.map((e, i) => `<span class="gtw"><button type="button" class="gtab" data-act="gmTab" data-id="${esc(e.id)}" data-gi="${i}" aria-pressed="${S.gmTab === e.id}"${L.length > 1 ? ` draggable="true" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight" title="ドラッグか Alt＋←→ で並べ替え（早見表の列も同じ順になります）"` : ''}><i class="pcdot" style="--pc:${gmColor(e.data, i)}"></i><span class="tx" title="${esc(short(e.data.name) || '名前なし')}">${esc(short(e.data.name) || '名前なし')}</span></button><button type="button" class="gx" data-act="gmRemove" data-id="${esc(e.id)}" title="GM画面から外す" aria-label="${esc(nm(e.data.name))}をGM画面から外す">${I('x')}</button></span>`).join('')
      + (L.length ? `<button type="button" class="gtab" data-act="gmTab" data-id="table" aria-pressed="${S.gmTab === 'table'}">${I('table')}早見表</button>` : '');
    // 卓の名前と人数は、上の見出しの帯（保存の表示の左）に。卓の切り替えと「貼る・読み込む」は、PCが並んでいれば一番下へ
    const ht = $('#hdTbl'); if (ht) ht.innerHTML = `<span class="tag count" title="${esc(tbl().name)}">${I('dice-5')}<span class="tx">${esc(tbl().name)}</span></span><span class="tag count">${L.length}／${tbl().slots}人</span>`;
    const add = `${tableBar('card', true)}
      <details class="card gmadd"${L.length ? '' : ' open'}><summary><h3>${I('clipboard-paste')}キャラシコードを貼る・JSONを読み込む</h3></summary>
        <p class="lead">PLから受け取ったキャラシコード（URLのままでも）を貼って「並べる」。JSONファイルなら「JSONファイルを選ぶ」か、ここへドラッグ。何人分でも、ほかの文章ごとまとめて貼ってOKです。同じPC名をもう一度貼ると、最新のキャラシに差しかわります。並べられるのは、この卓の「PCの人数」（卓の設定、今は${tbl().slots}人）まで。卓を切り替えると、別の卓の全員が並びます。</p>
        <label class="fld"><span>キャラシコード</span><textarea id="gmCode" class="code" rows="4" placeholder="DH3:…&#10;DH3:…"></textarea></label>
        <div class="row mt8"><button type="button" class="btn pri" data-act="gmRead">${I('clipboard-paste')}並べる</button><button type="button" class="btn" data-act="gmPick">${I('upload')}JSONファイルを選ぶ</button><input id="gmFile" type="file" accept=".json,application/json" multiple class="sr" tabindex="-1" aria-hidden="true"><button type="button" class="btn" data-act="gmLocal"${tSheets().length ? '' : ' disabled'}>${I('users')}この卓の自分のキャラシを並べる</button>${L.length ? `<button type="button" class="btn danger" data-act="gmClear">${I('x')}全員外す</button>` : ''}</div>
        <p class="msg mt8 mb0" id="gmMsg" role="status"></p></details>`;
    $('#v-gm').innerHTML = `<h2 id="h-gm" class="sr">GM画面（${esc(tbl().name)}・${L.length}／${tbl().slots}人）</h2>` + (L.length ? `<div class="gtabs" role="group" aria-label="見るPC">${tabs}</div><div id="gmBody"></div><div class="gmfoot">${add}</div>` : `${add}<p class="empty">まだだれも並んでいません。上にキャラシコードを貼ってください。</p>`);
    if (!L.length) return;
    if (S.gmTab === 'table') { $('#v-roll').innerHTML = ''; renderGmTable(); return; }
    const i = L.indexOf(gmEntry());
    if (S.gmView !== 'full') { $('#v-roll').innerHTML = ''; $('#gmBody').innerHTML = gmViewBtns('in') + sumHtml(gmEntry().data, gmColor(gmEntry().data, i), true); fitSum(); return; }
    renderRoll('#gmBody', gmColor(gmEntry().data, i));
    $('#gmBody').insertAdjacentHTML('afterbegin', gmViewBtns('in'));
    $('#gmBody').insertAdjacentHTML('beforeend', `<h3 class="gsub">キャラシ<small>読むだけ。直すときはPLに頼んで、新しいコードをもらってください</small></h3><div class="sheet">${sheetView(gmEntry().data)}</div>
      <div class="row mt16"><button type="button" class="btn danger" data-act="gmRemove">${I('x')}このPCをGM画面から外す</button><span class="msg">受け取った日時：${esc(new Date(gmEntry().addedAt).toLocaleString('ja-JP'))}</span></div>`);
  }
  // ---- まとめ：1人分を、スクロールしなくても1画面で見られるように（見るだけ。PLの「まとめ」タブとGM画面で同じものを使う）
  // 「まとめ／判定・くわしく」の切り替え。広い画面では上のタブの「GM画面」の隣（nv）、せまい画面では中身のいちばん上（in）に出す（CSSで片方だけ見せる）
  function gmViewNav() {
    const nv = $('#nav'); if (!nv) return;
    const old = nv.querySelector('.gview'), on = S.view === 'gm'; nv.classList.toggle('ongm', on);
    const html = on && S.gmTab !== 'table' && tbl().gm.length ? gmViewBtns('nv') : '';
    if (old) old.outerHTML = html; else if (html) nv.insertAdjacentHTML('beforeend', html);
  }
  const gmViewBtns = where => `<div class="gview ${where}" role="group" aria-label="GM画面の表示のしかた"><button type="button" class="btn sm" data-act="gmView" data-v="sum" aria-pressed="${S.gmView !== 'full'}">${I('id-card')}まとめ</button><button type="button" class="btn sm" data-act="gmView" data-v="full" aria-pressed="${S.gmView === 'full'}">${I('dice-5')}判定・くわしく</button></div>`;
  function renderSum() {
    const s = sh(); if (!s) return;
    $('#v-sum').innerHTML = sumHtml(s, pcc(s), false); fitSum();
  }
  // 立ち絵・名前・生命力などの帯。「まとめ」と、GM画面の「判定・くわしく」で同じものを使う（切り替えても位置が動かないように）
  function sumHead(s, color, gm, r) {
    const num = v => (v == null || v === '' ? '—' : Number.isFinite(+v) ? Number(v).toLocaleString('ja-JP') : esc(v));
    const creeds = s.creeds.filter(c => c.n);
    const pic = face(s) || (gm ? ownFace(s) : ''), corr = s.corruption.slice(0, r.corruptionMax).filter(Boolean).length;
    const st = [['生命力', r.hp, 'heart-pulse', '', 'l'], ['気力', r.mp, 'flame', '', 'l'], ['イニシアチブ', r.init, 'timer'], ['装甲値', r.armor.total, 'shield'], ['戦闘移動', r.moveBattle, 'footprints'], ['所持金', r.money, 'coins', 'Di']];
    return `<div class="sm-head" style="--pc:${color}">${pic ? `<img class="sface" src="${esc(pic)}" alt="">` : `<div class="sface none" aria-hidden="true">${esc((short(s.name) || '？').slice(0, 1))}</div>`}
        <div class="sname"><h2${gm ? '' : ' id="h-sum"'}><i class="pcdot"></i>${esc(short(s.name) || '名前なし')}</h2>
          <p class="who">${esc([s.pl && 'PL ' + s.pl, s.race, '総ランク ' + r.rankTotal, s.affiliation && '紫杯連 ' + s.affiliation, `堕落P ${corr}／${r.corruptionMax}`].filter(Boolean).join('・'))}</p>
          ${creeds.length ? `<p class="creeds">${creeds.map(c => `<span class="tag">信条 <b>${esc(c.n)}</b>（${esc(c.v || "肯定")}）</span>`).join('')}</p>` : ''}</div>
        <dl class="sst">${st.map(([l, v, ic, u, z]) => `<div${z ? ` class="${z}"` : ''}><dt>${I(ic)}${l}</dt><dd>${num(v)}${u ? `<small>${u}</small>` : ''}</dd></div>`).join('')}</dl></div>`;
  }
  function sumHtml(s, color, gm) {
    const r = C.calc(s), L = R.checks(s), sgnS = v => v > 0 ? '+' + v : '−' + Math.abs(v);
    // チップを押すと：PLは判定タブ、GMは「判定・くわしく」で、その判定のコマンドを出す
    const chip = c => `<button type="button" class="schip${c.dice > 0 ? '' : ' zero'}" data-act="sumPick" data-k="${esc(c.k)}" aria-pressed="false" aria-controls="sdet-${gm ? 'g' : 'p'}"><span class="n">${esc(c.n)}</span><b>${c.dice}${c.mod ? `<small>${sgnS(c.mod)}</small>` : ''}</b></button>`;
    const grp = (t, X, note) => X.length ? `<div class="sg"><h4>${t}</h4><div class="chips">${X.map(chip).join('')}</div>${note || ''}</div>` : '';
    const gen = L.filter(c => c.g === '一般技能'), genV = gen.filter(R.varied);
    const radar = window.DH_RADAR ? DH_RADAR.svg(D.ABILITIES.map(a => ({ label: a, v: r.abilities[a].dice })), { id: gm ? 'radar-gs' : 'radar-ps', size: 210, pad: 44, tickSize: 11 }) : '';
    const weapons = s.weapons.filter(w => w.n).map(w => { const d = R.weaponDice(w, r).dice;
      return `<li><span class="wn">${esc(w.n)}</span><b class="wd">${d}</b><span class="wx">${R.STANCES.map((x, i) => (w.tg || [])[i] != null && (w.tg || [])[i] !== '' ? `${x.name}${w.tg[i]}→${(w.dm || [])[i] ?? ''}` : '').filter(Boolean).join('　')}</span></li>`; }).join('');
    const spells = s.spells.filter(x => x.n).map(x => `<li><span class="wn">${esc(x.n)}</span><span class="wx">${esc([x.art, x.rank && 'ランク' + x.rank, x.when].filter(Boolean).join('・'))}</span></li>`).join('');
    const list = (t, html, empty, cls) => `<div class="sl${cls ? ' ' + cls : ''}"><h4>${t}</h4>${html ? `<ul>${html}</ul>` : `<p class="empty">${empty}</p>`}</div>`;
    return `<div class="sumv" style="--pc:${color}">
      ${sumHead(s, color, gm, r)}
      <div class="sm-grid">
        <section class="sm-p" tabindex="0" aria-label="判定"><h3>判定</h3><div class="sdet" id="sdet-${gm ? 'g' : 'p'}" aria-live="polite"><p class="snote">チップを押すと、ここにその判定のコマンドが出ます</p></div>${grp('戦闘技能', L.filter(c => c.g === '戦闘技能'))}${grp('武器', L.filter(c => c.g === '武器'))}${grp('術技', L.filter(c => c.g === '術技'))}
          ${grp('一般技能', genV, gen.length > genV.length ? `<p class="snote">ほかの${gen.length - genV.length}個は、能力値と同じ判定数</p>` : '')}</section>
        <section class="sm-p" tabindex="0" aria-label="能力値と武器"><h3>能力値</h3><div class="sab"><div class="sradar" aria-hidden="true">${radar}</div><div class="chips">${L.filter(c => c.g === '能力値').map(chip).join('')}</div></div>
          ${list('武器', weapons, '武器なし', 'swp')}</section>
        <section class="sm-p" tabindex="0" aria-label="闘技・魔術とメモ"><h3>闘技・魔術</h3>${spells ? `<div class="sl"><ul>${spells}</ul></div>` : '<p class="empty">なし</p>'}
          ${s.memo ? `<div class="sl"><h4>メモ</h4><p class="smemo">${esc(s.memo)}</p></div>` : ''}</section>
      </div></div>`;
  }
  // 広い画面（1181px〜）では、まとめが画面の下で切れないよう、3つの枠の高さを画面に合わせる（はみ出した分は枠の中でスクロール）。
  // それより狭いとき（ココフォリアの横に並べる幅）は、枠の中を隠さず、ページごと下へのばす
  function fitSum() {
    requestAnimationFrame(() => $$('.view.on .sm-grid').forEach(g => {
      if (innerWidth <= 1180) { g.style.height = ''; return; }
      const ref = g.closest('#gmBody') || g.closest('.sumv'), top = g.getBoundingClientRect().top - ref.getBoundingClientRect().top;
      const hd = $('header'), hdr = hd && getComputedStyle(hd).position === 'sticky' ? hd.offsetHeight : 0;
      const own = g.closest('#v-sum') ? g.getBoundingClientRect().top + scrollY : hdr + 8 + top; // GM画面は、このPCのところまで送ったときに1画面
      g.style.height = Math.max(360, innerHeight - own - 16) + 'px';
      // まとめタブ：ページの下の余白の分もふくめて、ページ全体が画面に収まるように詰める
      if (g.closest('#v-sum')) { const over = document.documentElement.scrollHeight - innerHeight; if (over > 0) g.style.height = Math.max(360, parseFloat(g.style.height) - over) + 'px'; }
    }));
  }
  addEventListener('resize', () => fitSum());
  // 一番上へ・一番下へ（どの画面でも。ページが長いときだけ出す）
  {
    const T = $('#jTop'), B = $('#jBot');
    if (T && B) {
      T.innerHTML = I('chevron-up'); B.innerHTML = I('chevron-down');
      const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
      T.addEventListener('click', () => { scrollTo({ top: 0, behavior: smooth() }); $('#main')?.focus({ preventScroll: true }); });
      B.addEventListener('click', () => scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth() }));
      let raf = 0;
      const upd = () => { raf = 0; const max = document.documentElement.scrollHeight - innerHeight; T.hidden = !(max > 200 && scrollY > 160); B.hidden = !(max > 200 && scrollY < max - 160); };
      const q = () => { if (!raf) raf = requestAnimationFrame(upd); };
      addEventListener('scroll', q, { passive: true }); addEventListener('resize', q); addEventListener('hashchange', () => setTimeout(q, 300));
      new ResizeObserver(q).observe(document.body); q();
    }
  }
  // 判定数の早見表
  function renderGmTable() {
    const L = tbl().gm, all = L.map(e => R.checks(e.data)), rows = [], groups = ['戦闘能力値']; let hidG = 0;
    const gid = g => 'gmg-' + ['戦闘能力値', '戦闘技能', '武器', '術技', '能力値', '一般技能', '闘技・魔術'].indexOf(g);
    const sgnS = v => v > 0 ? '+' + v : '−' + Math.abs(v);
    // GMがセッション中に見る順に。闘技・魔術は数が多いので、最初は閉じておく（押すと開く）
    ['戦闘技能', '武器', '術技', '能力値', '一般技能', '闘技・魔術'].forEach(g => {
      const names = []; all.forEach(C2 => C2.filter(c => c.g === g).forEach(c => { if (!names.includes(c.n)) names.push(c.n); }));
      if (!names.length) return;
      groups.push(g);
      if (g === '闘技・魔術') rows.push(`<tr class="g" id="${gid(g)}"><th colspan="${L.length + 1}" scope="colgroup"><button type="button" class="gtog" data-act="gmSp" aria-expanded="${!!S.gmSpOpen}" aria-controls="gmSp">${I('chevron-right')}${g}<small>${names.length}件</small></button></th></tr></tbody><tbody id="gmSp"${S.gmSpOpen ? '' : ' hidden'}>`);
      else rows.push(`<tr class="g" id="${gid(g)}"><th colspan="${L.length + 1}" scope="colgroup" tabindex="-1"><span class="gl">${I(GRPICON[g])}${g}</span></th></tr>`);
      names.forEach(n => {
        const vals = all.map(C2 => C2.find(c => c.g === g && c.n === n));
        // 絞り込み中：一般技能は、だれかがレベル・補正を持っている行だけ
        if (g === '一般技能' && S.skFew && !vals.some(c => c && R.varied(c))) { hidG++; return; }
        const star = ['戦闘技能', '武器', '術技'].includes(g); // ★は戦闘で使うものだけ（ほかは数字だけで見る）
        const tot = vals.map(c => c ? c.dice * 10 + c.mod : -1e9), mx = Math.max(...tot), many = tot.filter(v => v === mx).length, have = vals.filter(Boolean).length;
        rows.push(`<tr><th scope="row">${esc(n)}</th>` + vals.map((c, i) => !c ? '<td class="num dim">—</td>'
          : `<td class="num ${star && tot[i] === mx && many === 1 && have > 1 ? 'best' : ''}"><button type="button" class="tn" data-act="gmGo" data-id="${L[i].id}" data-k="${esc(c.k)}">${c.dice}${c.mod ? `<small>${sgnS(c.mod)}</small>` : ''}<span class="sr">：${esc(short(L[i].data.name))}の${esc(n)}</span></button></td>`).join('') + '</tr>');
      });
    });
    const st = (l, f) => `<tr><th scope="row">${l}</th>${L.map(e => { const r = C.calc(e.data); return `<td class="num">${esc(fmt(f(r, e.data)))}</td>`; }).join('')}</tr>`;
    if (hidG) rows.push(`<tr class="hidrow"><td colspan="${L.length + 1}">ほかの一般技能${hidG}個は、全員レベルも補正もなく、能力値と同じ判定数です</td></tr>`);
    // 表の上の「とび先」：見たい種類の行へすぐ行けるように
    const jump = groups.map(g => `<button type="button" class="btn sm gjump" data-act="gmJump" data-g="${gid(g)}">${g}</button>`).join('');
    $('#gmBody').innerHTML = `<div class="gmtools">${skFewBtn()}<button type="button" class="btn sm qbtn" data-act="gmNotes" aria-pressed="${!!S.gmNotes}" aria-controls="gmLead" title="早見表の見方を出す">${I('circle-help')}<span class="sr">早見表の見方を出す</span></button><nav class="gjumps" aria-label="早見表の中を移動">${jump}</nav></div>
      <p class="lead" id="gmLead"${S.gmNotes ? '' : ' hidden'}>全員の判定数（＋キャラシの補正）を並べています。列の順は、上のPCのタブをドラッグ（または Alt＋←→）すると入れ替わります。★は、戦闘技能・武器・術技で、そのPCだけが一番多いもの（同点のときは付けません）。数字を押すと、そのPCの判定コマンドが開きます。</p>
      <div class="card"><div class="scroll" tabindex="0" role="region" aria-label="早見表（横にスクロールできます）"><table class="t cmp" style="${L.map((e, i) => `--c${i + 2}:${gmColor(e.data, i)}`).join(';')}">
      <colgroup><col class="lab">${L.map(() => '<col class="pcc">').join('')}</colgroup>
      <thead><tr><th scope="col">判定</th>${L.map((e, i) => `<th class="num pch" scope="col" style="--pc:${gmColor(e.data, i)}"><i class="pcdot"></i> <span class="tx" title="${esc(short(e.data.name) || '名前なし')}">${esc(short(e.data.name) || '名前なし')}</span></th>`).join('')}</tr></thead>
      <tbody><tr class="g" id="${gid('戦闘能力値')}"><th colspan="${L.length + 1}" scope="colgroup" tabindex="-1"><span class="gl">${I('heart-pulse')}戦闘能力値</span></th></tr>${st('生命力', r => r.hp)}${st('気力', r => r.mp)}${st('イニシアチブ', r => r.init)}${st('装甲値', r => r.armor.total)}${st('戦闘移動', r => r.moveBattle)}${st('総ランク', r => r.rankTotal)}${st('所持金', r => r.money.toLocaleString('ja-JP'))}${rows.join('')}</tbody></table></div></div>`;
  }
  // キャラシを読むだけの表示（判定ツール現行版の renderSheet を移したもの）
  function sheetView(s) {
    const r = C.calc(s);
    const sec = (t, inner, wide, sub) => `<div class="card ${wide ? 'wide' : ''}"><h3>${t}${sub ? `<small>${sub}</small>` : ''}</h3>${inner}</div>`;
    const tbl = (head, rows) => `<div class="scroll"><table class="t stack"><thead><tr>${head.map(h => `<th class="${h[1] || ''}">${h[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    const td = (v, cls, l) => `<td class="${cls || ''}" data-l="${esc(l || '')}">${v == null || v === '' ? '' : esc(v)}</td>`;
    let h = '';
    h += sec('能力値', tbl([['能力値'], ['基礎', 'num'], ['P', 'num'], ['成長', 'num'], ['その他', 'num'], ['判定数', 'num']], D.ABILITIES.map(a => { const x = r.abilities[a]; return `<tr>${td(a, 'big', '能力値')}${td(x.base, 'num', '基礎')}${td(x.p || '', 'num', 'P')}${td(x.grow || '', 'num', '成長')}${td((x.other || 0) + (x.penalty || 0) || '', 'num', 'その他')}${td(x.dice, 'num big', '判定数')}</tr>`; })),
      false, r.pLeft != null ? `能力値P 残り ${r.pLeft}` : '');
    h += sec('術技', r.arts.length ? tbl([['術技'], ['合計ランク', 'num'], ['レベル', 'num'], ['対応能力'], ['判定数', 'num']], r.arts.map(a => `<tr>${td(a.n, 'big', '術技')}${td(a.rank, 'num', '合計ランク')}${td(a.lv, 'num', 'レベル')}${td(a.ab, '', '対応能力')}${td(a.dice, 'num big', '判定数')}</tr>`)) : '<p class="empty">なし</p>');
    const sk = L => tbl([['技能'], ['能力値'], ['レベル', 'num'], ['判定数', 'num'], ['補正', 'num']], L.filter(x => x.dice != null).map(x => `<tr>${td(x.n, '', '技能')}${td(x.ab, '', '能力値')}${td(x.lv || '', 'num', 'レベル')}${td(x.dice, 'num big', '判定数')}${td(x.mod, 'num', '補正')}</tr>`));
    { const L = [...r.skills.map(x => [x, false]), ...r.connections.map(x => [x, true])].filter(([x]) => x.dice != null);
      const few = S.skFew ? L.filter(([x, extra]) => extra || x.lv > 0 || R.parseMod(x.mod) !== 0) : L;
      h += sec('一般技能', few.length ? sk(few.map(([x]) => x)) : '<p class="empty">レベル・補正のある一般技能はありません</p>', false, S.skFew && few.length < L.length ? `レベル・補正のあるものだけ（ほか${L.length - few.length}個は能力値と同じ）` : ''); }
    h += sec('戦闘技能', sk(r.combat));
    if (s.weapons.length) h += sec('武器', tbl([['武器'], ['対応能力'], ['判定数', 'num'], ['牽制・通常・渾身（基準値→ダメージ）'], ['タイプ'], ['備考']], s.weapons.map(w => `<tr>${td(w.n, 'big', '武器')}${td(w.ab, '', '対応能力')}${td(R.weaponDice(w, r).dice, 'num big', '判定数')}${td(R.STANCES.map((x, i) => (w.tg || [])[i] != null ? `${x.name}${w.tg[i]}→${(w.dm || [])[i] ?? '-'}` : '').filter(Boolean).join('　'), '', '基準値→ダメージ')}${td(w.type, '', 'タイプ')}${td(w.note, '', '備考')}</tr>`)), true);
    if (s.combos.length) h += sec('連撃表', tbl([['術技'], ['連撃回数', 'num'], ['増加値補正', 'num'], ['チット補正', 'num']], s.combos.map(c => `<tr>${td(c.art, 'big', '術技')}${td(c.n || '', 'num', '連撃回数')}${td(c.inc || '', 'num', '増加値補正')}${td(c.chit || '', 'num', 'チット補正')}</tr>`)));
    if (s.spells.length) h += sec('闘技・魔術', `<div class="spells">${s.spells.map((x, i) => `<div class="sp"><h4>${esc(x.n)}<small>${esc(x.art)}・ランク${esc(x.rank)}</small></h4>${s.arts.some(a => a.n === x.art) ? `<button type="button" class="btn sm gosp" data-act="gmSel" data-k="m:${i}">${I('dice-5')}この闘技で判定</button>` : ''}<div class="m">${[x.when && '機会 ' + x.when, x.area && '範囲 ' + x.area, x.range && '射程 ' + x.range, x.time && '時間 ' + x.time, x.cost && '消費 ' + x.cost].filter(Boolean).map(esc).join('・')}</div><p>${esc(x.eff)}</p></div>`).join('')}</div>`, true, `${s.spells.length}件`);
    const a = s.armor;
    const eq = [`<p class="mb10 m0t">${a.name ? `<span class="tag">防具</span> ${esc(a.name)}` : '防具なし'}　装甲値 <b>${r.armor.total}</b>${a.shield ? `　<span class="tag">盾</span> ${esc(a.shield)}（避け+${r.shieldBonus}）` : ''}${r.armor.penalty ? '　<span class="warn">重装：敏捷力−2・戦闘移動−10</span>' : ''}</p>`,
      s.items.length ? tbl([['魔具'], ['場所'], ['装備'], ['効果']], s.items.map(i => `<tr>${td(i.n, 'big', '魔具')}${td(i.at, '', '場所')}${td(i.on ? '装備' : '', '', '装備')}${td(i.eff, '', '効果')}</tr>`)) : '',
      s.beasts.length ? tbl([['獣甲'], ['場所'], ['種別'], ['効果']], s.beasts.map(i => `<tr>${td(i.n, 'big', '獣甲')}${td(i.at, '', '場所')}${td(i.kind, '', '種別')}${td(i.eff, '', '効果')}</tr>`)) : ''].join('');
    h += sec('防具・魔具', eq);
    if (s.goods.length) h += sec('アイテム', tbl([['名前'], ['効果'], ['数', 'num']], s.goods.map(g => `<tr>${td(g.n + (g.once ? '（使い捨て）' : ''), 'big', '名前')}${td(g.eff, '', '効果')}${td(g.q, 'num', '数')}</tr>`)));
    if (s.ledger.length) { let t = 0; h += sec('収支の記録', tbl([['内容'], ['収入', 'num'], ['支出', 'num'], ['残り', 'num']], s.ledger.map(e => { const a = Math.abs(Number(e.amount) || 0); t += e.kind === 'out' ? -a : a;
      return `<tr>${td(e.note, '', '内容')}${td(e.kind === 'out' ? '' : a.toLocaleString('ja-JP'), 'num', '収入')}${td(e.kind === 'out' ? a.toLocaleString('ja-JP') : '', 'num', '支出')}${td(t.toLocaleString('ja-JP'), 'num big', '残り')}</tr>`; })), false, `所持金 ${r.money.toLocaleString('ja-JP')}Di`); }
    const corr = s.corruption.slice(0, r.corruptionMax).filter(Boolean).length;
    h += sec('基本情報', `<p class="memo">${esc([s.sex && '性別 ' + s.sex, s.age && '年齢 ' + s.age, s.affiliation && '所属紫杯連 ' + s.affiliation, '所持金 ' + Number(r.money).toLocaleString('ja-JP') + 'Di', `堕落P ${corr}／${r.corruptionMax}`, s.raceAbilities.filter(x => String(x).trim()).length ? '種族能力 ' + s.raceAbilities.filter(x => String(x).trim()).join('・') : ''].filter(Boolean).join('　'))}</p>${s.memo ? `<div class="memo mt10">${esc(s.memo)}</div>` : ''}`, true);
    if (s.growth.length) h += sec('成長の記録', tbl([['回'], ['FP', 'num'], ['生命力', 'num'], ['気力', 'num'], ['一般技能'], ['戦闘技能'], ['メモ']], s.growth.map((g, i) => { const u = r.growthUse[i];
      return `<tr>${td(i + 1 + '回目' + (g.date ? ' ' + g.date : ''), '', '回')}${td(`${u.used}/${u.fp}`, 'num', 'FP')}${td(g.hp || '', 'num', '生命力')}${td(g.mp || '', 'num', '気力')}${td(g.skill, '', '一般技能')}${td(g.combat, '', '戦闘技能')}${td([g.reset ? '堕落リセット（総ランク成長−1）' : '', g.rank ? `ランク+${g.rank}` : '', g.memo].filter(Boolean).join('　'), '', 'メモ')}</tr>`; })), true, `生命力 +${r.hpGrow}・気力 +${r.mpGrow}`);
    if (s.rankGrowth.length) h += sec('総ランク成長', tbl([['ランク', 'num'], ['生命力', 'num'], ['気力', 'num'], ['ｲﾆｼｱﾁﾌﾞ', 'num'], ['能力値'], ['メモ']], s.rankGrowth.map(x => `<tr>${td(x.rank, 'num', 'ランク')}${td(x.hp || '', 'num', '生命力')}${td(x.mp || '', 'num', '気力')}${td(x.init || '', 'num', 'イニシアチブ')}${td([x.ab1, x.ab2].filter(Boolean).join('・'), '', '能力値')}${td(x.note, '', 'メモ')}</tr>`)), true, `総ランク${r.rankTotal}：${r.rankGrowthDue}回分`);
    return h;
  }

  // ---- 明るさ
  { const old = $('#mode svg'); if (old) old.outerHTML = I('sun-moon'); }
  {
    const MODES = ['auto', 'light', 'dark'], LBL = { auto: '自動', light: 'ライト', dark: 'ダーク' }, cur = () => document.documentElement.dataset.mode || 'auto';
    const paint = () => { const m = cur(); $('#modeT').textContent = LBL[m]; $('#mode').setAttribute('aria-label', '表示の明るさ：' + LBL[m] + '（押すと切り替え）'); };
    $('#mode').addEventListener('click', () => {
      const m = MODES[(MODES.indexOf(cur()) + 1) % 3];
      if (m === 'auto') delete document.documentElement.dataset.mode; else document.documentElement.dataset.mode = m;
      try { if (m === 'auto') localStorage.removeItem('dh-mode'); else localStorage.setItem('dh-mode', m); } catch (err) { }
      paint();
    });
    paint();
  }

  // ---- ほかのタブで保存されたら読み直す（同じブラウザでタブを2つ開いても、片方の変更で上書きしない）
  addEventListener('storage', e => {
    if (e.key !== ST.KEY || e.newValue == null) return;
    clearTimeout(S.saveT); S.saveT = null;
    const cur = S.db.current, table = S.db.table;
    S.db = ST.load(); S.hist = ST.loadHistory(new Set(S.db.sheets.map(x => x.id))); snapSaved();
    const db = S.db; S.ready = hydrateDb(db).then(() => { if (db === S.db) { ['list', 'edit', 'roll', 'sum', 'gm'].forEach(v => { $('#v-' + v).innerHTML = ''; }); route(); } });
    if (S.db.sheets.some(x => x.id === cur)) S.db.current = cur;
    if (S.db.tables.some(x => x.id === table)) S.db.table = table;
    ['list', 'edit', 'roll', 'sum', 'gm'].forEach(v => { if (v !== S.view) $('#v-' + v).innerHTML = ''; });
    $('#v-' + S.view).innerHTML = ''; route();
    toast('別のタブでの変更を読み込みました', { kind: 'info' });
  });

  addEventListener('resize', () => { const nv = $('#nav'); if (nv) nv.classList.toggle('more', nv.scrollWidth > nv.clientWidth + 2); }, { passive: true });

  // ---- はじまり
  // 開いていたキャラシが今の卓にないときは、今の卓の最初のキャラシにする
  if (entry() && entry().table !== tbl().id) S.db.current = (tSheets()[0] || {}).id || null;
  if (S.db.ok) {
    status('保存済み', 'ok');
    // はじめて開いたときだけ、保存のしくみを1回お知らせする
    let seen = true; try { seen = !!localStorage.getItem('dh-intro-seen'); localStorage.setItem('dh-intro-seen', '1'); } catch (e) { /* 覚えられなくても動く */ }
    if (!seen) setTimeout(() => toast('キャラシはこのブラウザに自動で保存されます（ほかの人には見えません）', { ms: 8000 }), 400);
  } else { status('保存できません', 'bad'); setTimeout(() => toast('このブラウザでは保存できない設定です。キャラシコードかJSONで書き出すのを忘れずに', { ms: 12000 }), 400); }
  if (ST.codeFromHash(location.hash) != null) takeUrlCode().then(route); else route();
})();
