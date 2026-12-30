// 入力の部品：入力欄・選ぶ欄・数や日付の決まり、行の一覧（足す・消す・並べ替え）、行のひな形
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
// つかんで動かす印（:::）。キーボードでは、そばの↑↓を使う
const GRIP = `<span class="grip" draggable="true" title="つかんで動かす" aria-hidden="true">${I('grip-horizontal')}</span>`;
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
  weapons: () => ({ n: '', ab: '敏捷力', art: '', dice: 0, mod: '', tg: [3, 4, 5], dm: [0, 0, 0], type: '', note: '', price: 0 }),
  combos: () => ({ art: '', n: 0, inc: 0, chit: 0 }),
  items: () => ({ at: '', n: '', on: true, eff: '', price: 0 }),
  beasts: () => ({ at: '', n: '', kind: '', eff: '', price: 0 }),
  goods: () => ({ n: '', eff: '', q: '1', once: false, price: 0 }),
  ledger: () => ({ kind: 'in', amount: 0, note: '' }),
  growth: () => ({ fp: D.GROWTH.fp, hp: 0, mp: 0, skill: '', combat: '', reset: false, rank: 0, memo: '', date: '' }),
  rankGrowth: () => ({ rank: (sh().rankGrowth.length + 1) * D.RANK_GROWTH.every, hp: 0, mp: 0, init: 0, ab1: '', ab2: '', note: '' }),
};
