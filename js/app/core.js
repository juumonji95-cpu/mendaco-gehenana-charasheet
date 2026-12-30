// 画面の土台：どの画面からも使う小さな道具、今の状態（S）、卓とキャラシの取り出し、保存と版の履歴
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
// 画像を IndexedDB に置けたら、目印に置きかえた形で保存し直す（容量を空けるため。少しまとめてから）
let reSaveT = null;
ST.setOnStored(() => { clearTimeout(reSaveT); reSaveT = setTimeout(() => { if (!S.saveT) ST.save(S.db); }, 300); });
function hydrateDb(db) {
  return ST.hydrate(db).then(miss => { if (db !== S.db) return; if (miss) console.warn('立ち絵の一部を読み出せませんでした', miss); return miss; }, () => 0);
}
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
// 連撃表の中身（達成数ごとの増加値・チット・ダメージ修正）。判定とまとめで同じものを使う。ach を渡すと、その達成数の行に色をつける
const comboTableHtml = (c, ach = null) => `<thead><tr><th scope="col">達成数</th><th scope="col" class="num">連撃<wbr>増加値</th><th scope="col" class="num">闘技<wbr>チット</th>${c.lv >= 5 ? '<th scope="col" class="num">ダメージ<wbr>修正</th>' : ''}</tr></thead><tbody>`
  + R.comboTable(c).map(x => `<tr${ach != null && ach >= x.from && (x.to == null || ach <= x.to) ? ' class="on"' : ''}><td>${x.to == null ? `${x.from}〜` : x.from === x.to ? x.from : `${x.from}〜${x.to}`}</td><td class="num">${x.inc == null ? '—' : '+' + x.inc}</td><td class="num">${x.chit}</td>${c.lv >= 5 ? `<td class="num">${x.dmg ? '+' + x.dmg : '—'}</td>` : ''}</tr>`).join('') + '</tbody>';
