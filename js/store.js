// 保存（localStorage）と、キャラシコード・JSONの書き出し／読み込み。
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const C = isNode ? require('./calc.js') : root.DH_CALC;
  const D = isNode ? require('./data.js') : root.DH_DATA;
  // キャラシコード（DH3）用：圧縮の辞書（codedict.js）と、辞書つきで圧縮できる pako（vendor に同梱、MIT/Zlib）
  const TM = isNode ? require('./timing.js') : root.DH_TIMING; // タイミングまとめの並びとメモ（spells の tl）
  const CD = isNode ? require('./codedict.js') : root.DH_CODEDICT;
  const PAKO = isNode ? require('../vendor/pako.min.js') : root.pako;
  const KEY = 'dh-charasheet-v1';
  const SLOTS_MIN = 1, SLOTS_MAX = 5, SLOTS_DEFAULT = 4;
  const clampSlots = v => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.min(SLOTS_MAX, Math.max(SLOTS_MIN, x)) : SLOTS_DEFAULT; };

  const PORTRAIT_MAX = 6, PORTRAIT_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  // 立ち絵の画像そのものは IndexedDB に置き、ブラウザ保存（localStorage）には「idb:キー」の目印だけを書く（容量のため）。
  // 目印を読んでよいのは、このブラウザの保存データを読むときだけ（外から来たJSONやコードの目印は捨てる）
  const REF = 'idb:', REF_RE = /^idb:p[0-9a-z]{6,40}$/;
  let allowRef = false;
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  // 行の一覧（術技・武器など）：オブジェクトの行だけを残す。
  // セキュリティの作法：受け取ったデータに null や数が混ざっていると、画面を作るところで止まり、保存されたまま開けなくなるため
  const rows = v => (Array.isArray(v) ? v : []).filter(isObj);
  const arr = (v, len, fill) => { const a = Array.isArray(v) ? v.slice() : []; if (len != null) { while (a.length < len) a.push(fill()); } return a; };

  // 古い形・足りない項目があっても、newSheet() の形にそろえる
  function normalize(x) {
    const b = C.newSheet();
    if (!isObj(x)) return b;
    const o = Object.assign({}, b, x);

    o.abilities = {}; Object.keys(b.abilities).forEach(k => { o.abilities[k] = Object.assign({}, b.abilities[k], isObj(x.abilities) && isObj(x.abilities[k]) ? x.abilities[k] : null); });
    o.skills = {}; Object.keys(b.skills).forEach(k => { o.skills[k] = Object.assign({}, b.skills[k], isObj(x.skills) && isObj(x.skills[k]) ? x.skills[k] : null); });
    o.combat = {}; Object.keys(b.combat).forEach(k => { o.combat[k] = Object.assign({}, b.combat[k], isObj(x.combat) && isObj(x.combat[k]) ? x.combat[k] : null); });
    ['hp', 'mp', 'init', 'armor'].forEach(k => { o[k] = Object.assign({}, b[k], isObj(x[k]) ? x[k] : null); });
    o.creeds = arr(x.creeds, 2, () => ({ n: '', v: '肯定' })).slice(0, 2).map(c => (isObj(c) ? c : { n: '', v: '肯定' }));
    o.corruption = C.packCorruption(arr(x.corruption, 6, () => false).slice(0, 6));
    o.raceAbilities = arr(x.raceAbilities, 2, () => '').map(v => (typeof v === 'string' ? v : ''));
    // 自分で足した一般技能（コネなど）：何も書いていない行は捨てる（前は空の3行から始めていたため）
    const blankCn = c => !c || (!String(c.n || '').trim() && (!c.ab || c.ab === '-') && !Number(c.lv) && !String(c.mod || '').trim());
    o.connections = (Array.isArray(x.connections) ? rows(x.connections) : b.connections).filter(c => !blankCn(c));
    ['arts', 'spells', 'weapons', 'items', 'beasts', 'goods', 'combos'].forEach(k => { o[k] = rows(x[k]); });
    // タイミングまとめの並びとメモ：決まった形だけを残す。使っていない行には何も足さない
    o.spells = o.spells.map(v => { if (!('tl' in v)) return v; const { tl, ...y } = v, t = TM.clean(tl); return t ? Object.assign(y, { tl: t }) : y; });
    // ルート表：書いてあるときだけ持つ
    { const rt = TM.cleanRoute(x.route); if (rt) o.route = rt; else delete o.route; }
    // 収支の記録：ない（古い形）なら、今の所持金から作る。所持金は記録の合計で決まるので、money は持たない
    o.ledger = Array.isArray(x.ledger) ? rows(x.ledger).map(e => Object.assign(e && e.id ? { id: String(e.id) } : {}, { kind: e && e.kind === 'out' ? 'out' : 'in', amount: Math.abs(Number(e && e.amount) || 0), note: String((e && e.note) || '') }))
      : C.startLedger(x.money != null ? x.money : undefined);
    delete o.money;
    const oldForm = (Number(x.version) || 1) < 2;
    // 入手FP：古い形なら migrateLevels が実際に使った分から入れる。今の形で欠けていればルールの値
    o.growth = rows(x.growth).map(g => Object.assign({ fp: oldForm ? null : D.GROWTH.fp, hp: 0, mp: 0, skill: '', combat: '', reset: false, rank: 0, memo: '', date: '' }, g));
    o.rankGrowth = rows(x.rankGrowth).map(g => Object.assign({ rank: 0, hp: 0, mp: 0, init: 0, ab1: '', ab2: '', note: '' }, g));
    // 古い形（version 1）は、技能のレベルを「作成時」に直す（判定数は変わらない）
    if (oldForm) C.migrateLevels(o);
    o.version = 2;
    // PCの色：自分で選んだ色（#rrggbb）だけを残す
    o.pcColor = /^#[0-9a-f]{6}$/i.test(String(x.pcColor || '')) ? String(x.pcColor).toLowerCase() : '';
    // 立ち絵：縮めた画像の data URL だけ（外の画像は読まない）。多くても PORTRAIT_MAX 枚
    o.portraits = (Array.isArray(x.portraits) ? x.portraits : []).filter(q => q && typeof q.src === 'string' && (PORTRAIT_RE.test(q.src) || (allowRef && REF_RE.test(q.src)))).slice(0, PORTRAIT_MAX)
      .map((q, i) => {
        // 差分の名前（「通常」など）と、窓に入れる位置・大きさ（数だけ。画像は切り抜かない）
        const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) * 10000) / 10000 : d; };
        const p = { id: String(q.id || 'p' + i), src: q.src, name: String(q.name || '').replace(/[\r\n]+/g, ' ').slice(0, 20) };
        const a = num(q.a, 0, 20, 0);
        if (a > 0.05) Object.assign(p, { a, x: num(q.x, -3, 3, 0), y: num(q.y, -3, 3, 0), z: num(q.z, 0.3, 5, 1) });
        return p;
      });
    o.portraitIndex = Math.min(Math.max(0, Math.floor(Number(x.portraitIndex) || 0)), Math.max(0, o.portraits.length - 1));
    o.weapons = o.weapons.map(w => { const v = Object.assign({ n: '', ab: '', art: '', dice: 0, tg: [3, 4, 5], dm: [0, 0, 0], type: '', note: '' }, w);
      // 基準値とダメージは3つの数の並び。形がちがえば決まった形に戻す
      if (!Array.isArray(v.tg) || v.tg.length !== 3) v.tg = [3, 4, 5];
      if (!Array.isArray(v.dm)) v.dm = [0, 0, 0];
      return v; });
    return o;
  }

  // ---- 卓：卓ごとに名前・シナリオ・PCの人数・初期所持金と、GM画面に並べたPCを持つ。キャラシはどれかの卓に入る
  const DEFAULT_SCENARIO = '新ドキドキサバイバル 海と欲望のDEAD HEAT！！〜All In on Baccarat〜';
  const newId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  // id は画面の部品（data-id など）に埋め込むので、このアプリが作る形（英数字と _ -、64文字まで）だけを通す。
  // セキュリティの作法：控えファイルなど外から来た id に記号が混ざっていると、HTMLとして解釈されてスクリプトが動きうる（XSS）ため、作り直す
  const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  const safeId = (v, prefix) => (typeof v === 'string' && ID_RE.test(v) ? v : prefix + newId().slice(1));
  // 保管庫：卓に入れていないキャラシの棚。キャラシの table が 'vault' のもの（人数の上限なし。卓としては数えない）
  const VAULT = 'vault';
  function newTable(o = {}) {
    const tid = safeId(o.id, 't');
    return { id: tid === VAULT ? 't' + newId().slice(1) : tid, name: String(o.name ?? 'ドキサバ'), scenario: String(o.scenario ?? DEFAULT_SCENARIO),
      slots: clampSlots(o.slots ?? SLOTS_DEFAULT), startMoney: Math.max(0, Number(o.startMoney ?? D.START_MONEY) || 0),
      gm: (Array.isArray(o.gm) ? o.gm : []).filter(e => e && e.id).map(e => ({ id: safeId(e.id, 'g'), addedAt: Math.max(0, Number(e.addedAt) || 0), data: normalize(e.data) })) };
  }
  // 読み込んだ保存データを、今の形（卓あり）にそろえる。卓がない古い形は、全部を「ドキサバ」の卓にまとめる
  function shape(db) {
    // id を作り直したときは、キャラシの「どの卓か」・開いている卓・開いているキャラシの参照も付け替える
    const tMap = new Map(), sMap = new Map();
    let tables = Array.isArray(db.tables) ? db.tables.filter(t => t && t.id).map(t => { const nt = newTable(t); if (!tMap.has(t.id)) tMap.set(t.id, nt.id); return nt; }) : [];
    if (!tables.length) tables = [newTable({ slots: db.slots, gm: db.gm })];
    const first = tables[0].id, ids = new Set(tables.map(t => t.id));
    const tRef = v => tMap.get(v) || v;
    const sheets = (Array.isArray(db.sheets) ? db.sheets : []).filter(e => e && e.id)
      .map(e => { const id = safeId(e.id, 's'); if (!sMap.has(e.id)) sMap.set(e.id, id); return { id, updatedAt: Math.max(0, Number(e.updatedAt) || 0), table: e.table === VAULT ? VAULT : ids.has(tRef(e.table)) ? tRef(e.table) : first, data: normalize(e.data) }; });
    // PCの色（PC番号）が「なし」のキャラシには、卓の中で作った順に、空いている番号（PC1ピンク・PC2青・PC3緑…）をつける
    tables.forEach(t => {
      const L = sheets.filter(e => e.table === t.id), used = new Set(L.map(e => String(e.data.pcNo || '')).filter(Boolean));
      L.forEach(e => { if (e.data.pcNo) return; for (let k = 1; k <= SLOTS_MAX; k++) if (!used.has(String(k))) { e.data.pcNo = String(k); used.add(String(k)); return; } });
    });
    const table = ids.has(tRef(db.table)) ? tRef(db.table) : first;
    // 控え（まるごとJSON）を最後に取った時刻と、「あとで」で知らせを休ませる期限
    const ms = v => Math.max(0, Number(v) || 0);
    const cur = sMap.get(db.current);
    return { tables, table, sheets, current: cur && sheets.some(e => e.id === cur) ? cur : null, backupAt: ms(db.backupAt), backupSnooze: ms(db.backupSnooze) };
  }

  // ---- ブラウザ保存（読み書きは必ず try/catch）
  function load() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(KEY);
      allowRef = true;
      return Object.assign(shape(raw ? JSON.parse(raw) || {} : {}), { ok: true });
    } catch (e) {
      return Object.assign(shape({}), { ok: false });
    } finally { allowRef = false; }
  }
  function save(db) {
    seenSrc = new Set();
    try { root.localStorage.setItem(KEY, JSON.stringify({ v: 2, tables: db.tables, table: db.table, sheets: db.sheets, current: db.current, backupAt: db.backupAt || 0, backupSnooze: db.backupSnooze || 0 }, refReplacer)); return true; }
    catch (e) { return false; }
    finally {
      // 画像のキーの覚え書きから、もう使っていない画像（消した・差し替えた立ち絵）を外す。大きな文字列をいつまでも抱えないように
      // （置いている途中の画像は残す。置き終わったときに目印へ置きかえるため）
      const pend = new Set(pending.keys());
      keyCache.forEach((k, src) => { if (!seenSrc.has(src) && !pend.has(k)) keyCache.delete(src); });
      seenSrc = null;
    }
  }

  // ---- 立ち絵の置き場（IndexedDB「dh-charasheet-img」）。画像の中身から作ったキーで1枚ずつ置く（同じ画像は1つにまとまる）
  const SWEEP_KEY = 'dh-img-sweep-at', IMG_DB = 'dh-charasheet-img', IMG_STORE = 'img', IMG_KEEP = 24 * 60 * 60 * 1000;
  const keyCache = new Map(), stored = new Set(), pending = new Map();
  let idbP = null, onStored = null;
  // 画像の文字列から、短いキー（p＋36進数）を作る。2つの32ビットのハッシュと長さで、別の画像と重ならないようにする
  function imgKey(src) {
    let k = keyCache.get(src); if (k) return k;
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < src.length; i++) { const c = src.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519) ^ (h2 >>> 13); }
    k = 'p' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + src.length.toString(36);
    keyCache.set(src, k); return k;
  }
  function idb() {
    if (!idbP) idbP = new Promise((res, rej) => {
      try { const r = root.indexedDB.open(IMG_DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(IMG_STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); }
      catch (e) { rej(e); }
    });
    return idbP;
  }
  // 1つの取引でまとめて読む・書く
  const imgTx = (mode, fn) => idb().then(d => new Promise((res, rej) => {
    const t = d.transaction(IMG_STORE, mode), out = fn(t.objectStore(IMG_STORE));
    t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error || new Error('abort'));
  }));
  // 画像を置く。置けたらキーを返す（置けない環境では失敗する。そのときは localStorage に直接入れたまま）
  function putImage(src) {
    const k = imgKey(src); if (stored.has(k)) return Promise.resolve(k);
    if (!pending.has(k)) pending.set(k, imgTx('readwrite', st => { st.put({ src, at: Date.now() }, k); })
      .then(() => { stored.add(k); pending.delete(k); if (onStored) onStored(k); return k; }, e => { pending.delete(k); throw e; }));
    return pending.get(k);
  }
  // 保存するとき：IndexedDB に置けた立ち絵は目印に置きかえる。まだのものは、そのまま入れておき、裏で置く（置けたら onStored で保存し直す）
  let seenSrc = null;
  function refReplacer(k, v) {
    if (k !== 'src' || typeof v !== 'string' || !v.startsWith('data:image/')) return v;
    const key = imgKey(v); if (seenSrc) seenSrc.add(v);
    if (stored.has(key)) return REF + key;
    putImage(v).catch(() => {});
    return v;
  }
  // 読み込んだあと：目印を IndexedDB の画像に戻す。見つからない目印は、そのまま残す（消さない）。戻せなかった数を返す
  async function hydrate(db) {
    const refs = [];
    const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (isObj(o)) Object.keys(o).forEach(k => { const v = o[k]; if (k === 'src' && typeof v === 'string' && REF_RE.test(v)) refs.push(o); else if (v && typeof v === 'object') walk(v); }); };
    walk(db.sheets); walk(db.tables);
    if (!refs.length) return 0;
    let got = new Map();
    try {
      const keys = [...new Set(refs.map(o => o.src.slice(REF.length)))];
      got = await imgTx('readonly', st => { const m = new Map(); keys.forEach(k => { const r = st.get(k); r.onsuccess = () => { if (r.result && typeof r.result.src === 'string') m.set(k, r.result.src); }; }); return m; });
    } catch (e) { return refs.length; }
    let miss = 0;
    refs.forEach(o => { const k = o.src.slice(REF.length), v = got.get(k); if (v && PORTRAIT_RE.test(v)) { o.src = v; keyCache.set(v, k); stored.add(k); } else miss++; });
    return miss;
  }
  // 読み出せていない目印の数（書き出す前の知らせ・編集画面の知らせ用）
  function countRefs(x) { let n = 0; const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (isObj(o)) Object.keys(o).forEach(k => { const v = o[k]; if (k === 'src' && typeof v === 'string' && v.startsWith(REF)) n++; else if (v && typeof v === 'object') walk(v); }); }; walk(x); return n; }
  // 使われなくなった画像を片づける（1日より前に置いたもので、どのキャラシにも使われていないもの）
  async function sweepImages(db) {
    try {
      const used = new Set(); const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (isObj(o)) Object.keys(o).forEach(k => { const v = o[k]; if (k === 'src' && typeof v === 'string') { if (v.startsWith(REF)) used.add(v.slice(REF.length)); else if (v.startsWith('data:image/')) used.add(imgKey(v)); } else if (v && typeof v === 'object') walk(v); }); };
      walk(db.sheets); walk(db.tables);
      // ほかのタブが保存した分も、使っているものに数える（手元のデータだけでは、ほかのタブの立ち絵が見えないため）
      try { const raw = root.localStorage.getItem(KEY); if (raw) { const j = JSON.parse(raw); walk(j.sheets); walk(j.tables); } } catch (e) { return 0; }
      // 片づけは1日に1回まで（複数のタブが同時に片づけないように）
      const now = Date.now();
      try { const last = Number(root.localStorage.getItem(SWEEP_KEY)) || 0; if (now - last < IMG_KEEP) return 0; root.localStorage.setItem(SWEEP_KEY, String(now)); } catch (e) { return 0; }
      return await imgTx('readwrite', st => { let n = 0; const c = st.openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return; if (!used.has(cur.key) && now - ((cur.value && cur.value.at) || 0) > IMG_KEEP) { cur.delete(); n++; stored.delete(cur.key); } cur.continue(); }; return { get n() { return n; } }; }).then(r => r.n);
    } catch (e) { return 0; }
  }
  const setOnStored = fn => { onStored = fn; };

  // ---- キャラシコード：JSON → deflate → 漢字に詰める（DH2:）。URLに入れるときは Base64URL（DH1:）。圧縮できない環境では DH0:。読むときは DH0・DH1・DH2 のどれも読める
  const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const fromB64 = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  async function pipe(bytes, Stream, fmt) {
    const res = new Response(new Blob([bytes]).stream().pipeThrough(new Stream(fmt)));
    return new Uint8Array(await res.arrayBuffer());
  }
  // ---- 「DH2:」：圧縮したバイト列を、漢字1文字に14ビットずつ詰める（U+4E00〜U+8DFF の16384字）。
  // Base64（英数字1文字に6ビット）より約2.3分の1の長さになり、Discord の1通（2000文字まで）に収まりやすい。
  // 頭の1文字（0か1）は、最後の文字の余りで1バイト多く読めてしまうとき「最後の1バイトを捨てる」印
  const K0 = 0x4E00, KBITS = 14;
  function toKanji(bytes) {
    let out = '', acc = 0, n = 0;
    for (const b of bytes) { acc = (acc << 8) | b; n += 8; while (n >= KBITS) { n -= KBITS; out += String.fromCharCode(K0 + ((acc >> n) & 0x3FFF)); } acc &= (1 << n) - 1; }
    if (n > 0) out += String.fromCharCode(K0 + ((acc << (KBITS - n)) & 0x3FFF));
    const extra = Math.floor(out.length * KBITS / 8) - bytes.length; // 0 か 1
    return String(extra) + out;
  }
  function fromKanji(str) {
    const extra = str[0] === '1' ? 1 : 0, body = str.slice(1), out = [];
    let acc = 0, n = 0;
    for (const ch of body) { acc = (acc << KBITS) | (ch.charCodeAt(0) - K0); n += KBITS; while (n >= 8) { n -= 8; out.push((acc >> n) & 0xFF); } acc &= (1 << n) - 1; }
    if (extra) out.pop();
    return new Uint8Array(out);
  }
  // ---- 「DH3:」：DH2 をさらに短くした形。①空のままの項目（DEF_V1 と同じ値）を省く ②収支の行のidを 1,2,3… に縮める
  // ③よく出る言葉の辞書（DICT_V1）をつけて圧縮する。読み込むときは DEF_V1 に重ねて元に戻す
  let dictBytes = null;
  const codeDict = () => dictBytes || (dictBytes = new TextEncoder().encode(CD.DICT_V1));
  const BAD_KEY = k => k === '__proto__' || k === 'constructor' || k === 'prototype';
  function slimDiff(v, def) { // def と同じ値の項目を省く（ふつうの入れ物だけ。表の行（配列）はそのまま）
    if (!isObj(v) || !isObj(def)) return v;
    const o = {};
    for (const k of Object.keys(v)) { if (BAD_KEY(k)) continue; const x = v[k], y = def[k];
      if (JSON.stringify(x) === JSON.stringify(y)) continue; o[k] = isObj(x) && isObj(y) ? slimDiff(x, y) : x; }
    return o;
  }
  function fatMerge(v, def) { // 省いた項目を def から戻す
    if (!isObj(def)) return v; if (!isObj(v)) return JSON.parse(JSON.stringify(def));
    const o = JSON.parse(JSON.stringify(def));
    for (const k of Object.keys(v)) { if (BAD_KEY(k)) continue; o[k] = isObj(v[k]) && isObj(def[k]) ? fatMerge(v[k], def[k]) : v[k]; }
    return o;
  }
  function slimForCode(d) {
    d = JSON.parse(JSON.stringify(d));
    const map = new Map(); let n = 0;
    (d.ledger || []).forEach(e => { if (isObj(e) && typeof e.id === 'string' && e.id) { if (!map.has(e.id)) map.set(e.id, (++n).toString(36)); e.id = map.get(e.id); } });
    ['weapons', 'items', 'beasts', 'goods'].forEach(k => (d[k] || []).forEach(x => { if (isObj(x) && map.has(x.paidId)) x.paidId = map.get(x.paidId); }));
    return slimDiff(d, CD.DEF_V1);
  }
  const canDH3 = () => !!(PAKO && PAKO.deflateRaw && CD && CD.DICT_V1);
  // 少しずつ展開して、合計が上限を超えたらそこでやめる（DH3 用。pako の Inflate を使う）
  function inflateDictLimited(bytes, max) {
    let n = 0; const chunks = [];
    const inf = new PAKO.Inflate({ raw: true, dictionary: codeDict(), chunkSize: 16384 });
    inf.onData = c => { n += c.length; if (n > max) throw new Error(TOO_BIG); chunks.push(c); };
    inf.push(bytes, true);
    if (inf.err) throw new Error('キャラシコードが壊れているようです（途中で切れていないか確かめてください）');
    const out = new Uint8Array(n); let o = 0; chunks.forEach(c => { out.set(c, o); o += c.length; });
    return out;
  }
  // url: true のときは英数字の形（DH1）にする。URLで渡すときも、ふだんは漢字の形（DH2）のまま貼る（DiscordなどではURLの漢字はそのまま表示され、短く済むため）
  async function encode(sheet, o = {}) {
    // 立ち絵は大きいので、キャラシコードには入れない（JSONファイルとまるごと控えには入る）
    const d = normalize(sheet); delete d.portraits; delete d.portraitIndex;
    // タイミングまとめの並びとメモ・ルート表も入れない（コードの形を変えず、自分用のメモを渡さないため。JSONとまるごと控えには入る）。元のキャラシの行は書きかえない
    d.spells = d.spells.map(({ tl, ...x }) => x); delete d.route;
    if (!o.url && !o.v2 && canDH3()) {
      try { return 'DH3:' + toKanji(PAKO.deflateRaw(new TextEncoder().encode(JSON.stringify(slimForCode(d))), { level: 9, dictionary: codeDict() })); } catch (e) { /* できなければ DH2 へ */ }
    }
    const bytes = new TextEncoder().encode(JSON.stringify(d));
    if (typeof CompressionStream !== 'undefined') {
      try { const z = await pipe(bytes, CompressionStream, 'deflate-raw'); return o.url ? 'DH1:' + toB64(z) : 'DH2:' + toKanji(z); } catch (e) { /* 圧縮できなければ下へ */ }
    }
    return 'DH0:' + toB64(bytes);
  }
  // セキュリティの作法：受け取ったコードの大きさに上限を設ける。小さなコードが展開すると何百MBにもなるもの（展開爆弾）で、
  // タブが固まったり落ちたりしないように。ふつうのキャラシは展開しても数十KB、コードは数万文字
  const CODE_MAX = 200000, JSON_MAX = 2 * 1024 * 1024;
  const TOO_BIG = 'キャラシコードが大きすぎます（このアプリで作ったコードではないかもしれません）';
  // 少しずつ展開して、合計が上限を超えたらそこでやめる
  async function inflateLimited(bytes, max) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks = []; let n = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      n += value.length;
      if (n > max) { try { await reader.cancel(); } catch (e) { /* 止められなくても捨てる */ } throw new Error(TOO_BIG); }
      chunks.push(value);
    }
    const out = new Uint8Array(n); let o = 0; chunks.forEach(c => { out.set(c, o); o += c.length; });
    return out;
  }
  async function decode(code) {
    const raw = String(code || '');
    if (raw.length > CODE_MAX * 2) throw new Error(TOO_BIG);
    const m = raw.replace(/\s+/g, '').match(/^DH(?:([01]):([A-Za-z0-9_-]+)|([23]):([01][\u4E00-\u8DFF]+))$/);
    if (!m) throw new Error('キャラシコードの形ではありません（「DH」で始まる1行の文字です）');
    const ver = m[1] || m[3], body = m[2] || m[4];
    if (body.length > CODE_MAX) throw new Error(TOO_BIG);
    let bytes = ver === '2' || ver === '3' ? fromKanji(body) : fromB64(body);
    if (ver === '3') {
      if (!canDH3()) throw new Error('このページではこの形のキャラシコードを読めません。ページを再読み込み（Ctrl+F5）してください');
      return normalize(fatMerge(JSON.parse(new TextDecoder().decode(inflateDictLimited(bytes, JSON_MAX))), CD.DEF_V1));
    }
    if (ver !== '0') {
      if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザではキャラシコードを読めません。JSONファイルで受け渡してください');
      bytes = await inflateLimited(bytes, JSON_MAX);
    } else if (bytes.length > JSON_MAX) throw new Error(TOO_BIG);
    return normalize(JSON.parse(new TextDecoder().decode(bytes)));
  }

  // 貼り付けた文章から、キャラシコードを全部取り出す（1行に1人、まとめて貼ってもよい）
  const findCodes = text => String(text || '').match(/DH[01]:[A-Za-z0-9_-]+|DH[23]:[01][\u4E00-\u8DFF]+/g) || [];

  // ---- JSONファイル：1人分 {app, version, sheet} または複数 {app, version, sheets:[...]}
  const APP = 'deadheat-charasheet';
  // 書き出すときは、読み出せなかった立ち絵の目印（idb:）を外す。目印はほかのブラウザでは意味がなく、読み込むときも捨てるため
  // （ファイルの中身を正直にする。何枚外したかは countRefs で数えて知らせる）
  const dropRefs = (k, v) => (k === 'portraits' && Array.isArray(v) ? v.filter(q => !(q && typeof q.src === 'string' && q.src.startsWith(REF))) : v);
  const toJson = sheets => JSON.stringify(Array.isArray(sheets)
    ? { app: APP, version: 1, sheets: sheets.map(normalize) }
    : { app: APP, version: 1, sheet: normalize(sheets) }, dropRefs, 2);
  function fromJson(text) {
    const j = JSON.parse(text);
    if (isBackupObj(j)) throw new Error('まるごと控えのファイルです。「JSONファイルを選ぶ」から読み込んでください');
    if (Array.isArray(j)) return j.map(normalize);
    if (isObj(j) && Array.isArray(j.sheets)) return j.sheets.map(normalize);
    if (isObj(j) && isObj(j.sheet)) return [normalize(j.sheet)];
    if (isObj(j) && 'abilities' in j && !Array.isArray(j.abilities)) return [normalize(j)];
    throw new Error('このキャラシのJSONファイルではないようです。このアプリの「JSONで保存」や「まるごと控え」で作ったファイルを選んでください');
  }

  // ---- まるごと控え：すべての卓・キャラシ・GM画面の並びを1つのJSONに。ブラウザのデータが消えたときに戻すためのもの
  const isBackupObj = j => isObj(j) && j.app === APP && j.kind === 'backup' && Array.isArray(j.sheets);
  const toBackup = (db, now = Date.now()) => JSON.stringify({ app: APP, kind: 'backup', version: 1, savedAt: now, tables: db.tables, table: db.table, sheets: db.sheets, current: db.current }, dropRefs, 2);
  // まるごと控えなら、今の形にそろえた中身を返す。ほかのJSONなら null
  function parseBackup(text) {
    let j; try { j = JSON.parse(text); } catch (e) { return null; }
    if (!isBackupObj(j)) return null;
    const b = shape(j);
    return { tables: b.tables, table: b.table, sheets: b.sheets, current: b.current, savedAt: Number(j.savedAt) || 0 };
  }
  // 控えを今のデータに足す。今あるもの（同じid）は上書きしない。足した数と、もうあったので残した数を返す
  function mergeBackup(db, b) {
    const r = { tables: 0, sheets: 0, same: 0, gm: 0 };
    const tIds = new Set(db.tables.map(t => t.id));
    b.tables.forEach(t => {
      if (!tIds.has(t.id)) { db.tables.push(t); tIds.add(t.id); r.tables++; return; }
      const mine = db.tables.find(x => x.id === t.id), have = new Set(mine.gm.map(e => e.id));
      t.gm.forEach(e => { if (!have.has(e.id)) { mine.gm.push(e); r.gm++; } });
    });
    const sIds = new Set(db.sheets.map(e => e.id)), wasEmpty = !db.sheets.length;
    b.sheets.forEach(e => {
      if (sIds.has(e.id)) { r.same++; return; }
      db.sheets.push(Object.assign({}, e, { table: e.table === VAULT || tIds.has(e.table) ? e.table : db.table })); sIds.add(e.id); r.sheets++;
    });
    // からっぽのブラウザに戻したときは、控えを取ったときに開いていた卓とキャラシを開く
    if (wasEmpty && r.sheets) { if (tIds.has(b.table)) db.table = b.table; db.current = sIds.has(b.current) ? b.current : null; }
    return r;
  }

  // ---- 版の履歴：キャラシごとに、編集する前の版を直近5つまで残す（ブラウザの中だけ。保存データとは別の場所）
  // 続けて編集している間（前の版を残してから10分以内）は、版を増やさない。打つたびに版が増えて、すぐ5つ埋まらないように
  const HKEY = 'dh-history-v1', HIST_MAX = 5, HIST_GAP = 10 * 60 * 1000;
  // hist：{ キャラシのid: [{ at：その版の最後の変更時刻, savedAt：版を残した時刻, data }] }（新しい順）
  function recordHistory(hist, id, prevData, prevAt, now = Date.now(), gap = HIST_GAP) {
    const L = hist[id] || (hist[id] = []);
    if (L.length && now - (L[0].savedAt || 0) < gap) return false;
    L.unshift({ at: prevAt || now, savedAt: now, data: prevData });
    if (L.length > HIST_MAX) L.length = HIST_MAX;
    return true;
  }
  // 戻すとき：今の版を（時間に関係なく）いちばん上に残してから、選んだ版の中身を返す
  function takeVersion(hist, id, idx, curData, curAt, now = Date.now()) {
    const L = hist[id] || [], v = L[idx]; if (!v) return null;
    L.unshift({ at: curAt || now, savedAt: now, data: curData });
    if (L.length > HIST_MAX + 1) L.length = HIST_MAX + 1; // 戻した直後は「元に戻す」のために1つ多く持つ（次に残すときに5つへ）
    return normalize(JSON.parse(JSON.stringify(v.data)));
  }
  function loadHistory(ids) {
    try {
      const raw = root.localStorage && root.localStorage.getItem(HKEY), h = raw ? JSON.parse(raw) : {};
      const out = {}; if (!isObj(h)) return out;
      // もうないキャラシの履歴は捨てる
      Object.keys(h).forEach(id => { if ((!ids || ids.has(id)) && Array.isArray(h[id])) out[id] = h[id].filter(v => v && isObj(v.data)).slice(0, HIST_MAX); });
      return out;
    } catch (e) { return {}; }
  }
  function saveHistory(hist) { try { root.localStorage.setItem(HKEY, JSON.stringify(hist)); return true; } catch (e) { return false; } }
  // 2つの版で、どの項目が違うか（編集画面の項目の名前で）
  const SECTION_OF = [[['name', 'pl', 'pcNo', 'race', 'raceAbilities', 'sex', 'age', 'affiliation', 'creeds', 'corruption', 'memo'], '基本情報'], [['abilities'], '能力値'], [['hp', 'mp', 'init'], '戦闘能力値'],
    [['arts'], '術技'], [['skills', 'connections'], '一般技能'], [['combat'], '戦闘技能'], [['spells', 'route'], '闘技・魔術'], [['weapons'], '武器'], [['combos'], '連撃表'], [['armor'], '防具・盾'],
    [['items', 'beasts'], '魔具・獣甲'], [['goods'], 'アイテム'], [['ledger'], '収支'], [['growth'], '成長の記録'], [['rankGrowth'], '総ランク成長']];
  function diffSections(a, b) {
    a = normalize(a); b = normalize(b);
    // 開け閉めの印など、中身でないものは比べない
    const j = v => JSON.stringify(v, (k, x) => (k === 'paidId' ? undefined : x));
    return SECTION_OF.filter(([keys]) => keys.some(k => j(a[k]) !== j(b[k]))).map(([, label]) => label);
  }

  // ---- URLで渡す：キャラシコードをURLの「#code=」のあとに入れる（「#」のあとはサーバーに送られない）
  const URL_KEY = 'code=';
  const codeUrl = (base, code) => String(base).replace(/#.*$/, '') + '#' + URL_KEY + code;
  const codeFromHash = hash => { const h = String(hash || '').replace(/^#/, ''); if (!h.startsWith(URL_KEY)) return null; let c = ''; try { c = decodeURIComponent(h.slice(URL_KEY.length)); } catch (e) { return ''; } return /^(DH[01]:[A-Za-z0-9_-]+|DH[23]:[01][\u4E00-\u8DFF]+)$/.test(c) ? c : ''; };

  const API = { VAULT, countRefs, putImage, hydrate, sweepImages, setOnStored, imgKey, PORTRAIT_MAX, recordHistory, takeVersion, loadHistory, saveHistory, diffSections, HIST_MAX, HIST_GAP, codeUrl, codeFromHash, KEY, findCodes, newTable, shape, DEFAULT_SCENARIO, SLOTS_MIN, SLOTS_MAX, SLOTS_DEFAULT, clampSlots, normalize, load, save, newId, encode, decode, toJson, fromJson, toBackup, parseBackup, mergeBackup };
  if (isNode) module.exports = API;
  else root.DH_STORE = API;
})(typeof window !== 'undefined' ? window : globalThis);
