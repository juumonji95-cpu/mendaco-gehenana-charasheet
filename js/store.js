// 保存（localStorage）と、キャラシコード・JSONの書き出し／読み込み。
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const C = isNode ? require('./calc.js') : root.DH_CALC;
  const D = isNode ? require('./data.js') : root.DH_DATA;
  const KEY = 'dh-charasheet-v1';
  const SLOTS_MIN = 1, SLOTS_MAX = 5, SLOTS_DEFAULT = 4;
  const clampSlots = v => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.min(SLOTS_MAX, Math.max(SLOTS_MIN, x)) : SLOTS_DEFAULT; };

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const arr = (v, len, fill) => { const a = Array.isArray(v) ? v.slice() : []; if (len != null) { while (a.length < len) a.push(fill()); } return a; };

  // 古い形・足りない項目があっても、newSheet() の形にそろえる
  function normalize(x) {
    const b = C.newSheet();
    if (!isObj(x)) return b;
    const o = Object.assign({}, b, x);

    o.abilities = {}; Object.keys(b.abilities).forEach(k => { o.abilities[k] = Object.assign({}, b.abilities[k], isObj(x.abilities) ? x.abilities[k] : null); });
    o.skills = {}; Object.keys(b.skills).forEach(k => { o.skills[k] = Object.assign({}, b.skills[k], isObj(x.skills) ? x.skills[k] : null); });
    o.combat = {}; Object.keys(b.combat).forEach(k => { o.combat[k] = Object.assign({}, b.combat[k], isObj(x.combat) ? x.combat[k] : null); });
    ['hp', 'mp', 'init', 'armor'].forEach(k => { o[k] = Object.assign({}, b[k], isObj(x[k]) ? x[k] : null); });
    o.creeds = arr(x.creeds, 2, () => ({ n: '', v: '肯定' })).slice(0, 2);
    o.corruption = arr(x.corruption, 6, () => false).slice(0, 6).map(Boolean);
    o.raceAbilities = arr(x.raceAbilities, 2, () => '');
    // 自分で足した一般技能（コネなど）：何も書いていない行は捨てる（前は空の3行から始めていたため）
    const blankCn = c => !c || (!String(c.n || '').trim() && (!c.ab || c.ab === '-') && !Number(c.lv) && !String(c.mod || '').trim());
    o.connections = (Array.isArray(x.connections) ? x.connections : b.connections).filter(c => !blankCn(c));
    ['arts', 'spells', 'weapons', 'items', 'beasts', 'goods', 'combos'].forEach(k => { o[k] = arr(x[k]); });
    // 収支の記録：ない（古い形）なら、今の所持金から作る。所持金は記録の合計で決まるので、money は持たない
    o.ledger = Array.isArray(x.ledger) ? x.ledger.map(e => Object.assign(e && e.id ? { id: String(e.id) } : {}, { kind: e && e.kind === 'out' ? 'out' : 'in', amount: Math.abs(Number(e && e.amount) || 0), note: String((e && e.note) || '') }))
      : C.startLedger(x.money != null ? x.money : undefined);
    delete o.money;
    const oldForm = (Number(x.version) || 1) < 2;
    // 入手FP：古い形なら migrateLevels が実際に使った分から入れる。今の形で欠けていればルールの値
    o.growth = arr(x.growth).map(g => Object.assign({ fp: oldForm ? null : D.GROWTH.fp, hp: 0, mp: 0, skill: '', combat: '', reset: false, rank: 0, memo: '' }, g));
    o.rankGrowth = arr(x.rankGrowth).map(g => Object.assign({ rank: 0, hp: 0, mp: 0, init: 0, ab1: '', ab2: '', note: '' }, g));
    // 古い形（version 1）は、技能のレベルを「作成時」に直す（判定数は変わらない）
    if (oldForm) C.migrateLevels(o);
    o.version = 2;
    o.weapons = o.weapons.map(w => Object.assign({ n: '', ab: '', art: '', dice: 0, tg: [3, 4, 5], dm: [0, 0, 0], type: '', note: '' }, w));
    return o;
  }

  // ---- 卓：卓ごとに名前・シナリオ・PCの人数・初期所持金と、GM画面に並べたPCを持つ。キャラシはどれかの卓に入る
  const DEFAULT_SCENARIO = '新ドキドキサバイバル 海と欲望のDEAD HEAT！！〜All In on Baccarat〜';
  const newId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function newTable(o = {}) {
    return { id: o.id || 't' + newId().slice(1), name: String(o.name ?? 'ドキサバ'), scenario: String(o.scenario ?? DEFAULT_SCENARIO),
      slots: clampSlots(o.slots ?? SLOTS_DEFAULT), startMoney: Math.max(0, Number(o.startMoney ?? D.START_MONEY) || 0),
      gm: (Array.isArray(o.gm) ? o.gm : []).filter(e => e && e.id).map(e => ({ id: e.id, addedAt: e.addedAt || 0, data: normalize(e.data) })) };
  }
  // 読み込んだ保存データを、今の形（卓あり）にそろえる。卓がない古い形は、全部を「ドキサバ」の卓にまとめる
  function shape(db) {
    let tables = Array.isArray(db.tables) ? db.tables.filter(t => t && t.id).map(newTable) : [];
    if (!tables.length) tables = [newTable({ slots: db.slots, gm: db.gm })];
    const first = tables[0].id, ids = new Set(tables.map(t => t.id));
    const sheets = (Array.isArray(db.sheets) ? db.sheets : []).filter(e => e && e.id)
      .map(e => ({ id: e.id, updatedAt: e.updatedAt || 0, table: ids.has(e.table) ? e.table : first, data: normalize(e.data) }));
    // PCの色（PC番号）が「なし」のキャラシには、卓の中で作った順に、空いている番号（PC1ピンク・PC2青・PC3緑…）をつける
    tables.forEach(t => {
      const L = sheets.filter(e => e.table === t.id), used = new Set(L.map(e => String(e.data.pcNo || '')).filter(Boolean));
      L.forEach(e => { if (e.data.pcNo) return; for (let k = 1; k <= SLOTS_MAX; k++) if (!used.has(String(k))) { e.data.pcNo = String(k); used.add(String(k)); return; } });
    });
    const table = ids.has(db.table) ? db.table : first;
    // 控え（まるごとJSON）を最後に取った時刻と、「あとで」で知らせを休ませる期限
    const ms = v => Math.max(0, Number(v) || 0);
    return { tables, table, sheets, current: db.current || null, backupAt: ms(db.backupAt), backupSnooze: ms(db.backupSnooze) };
  }

  // ---- ブラウザ保存（読み書きは必ず try/catch）
  function load() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(KEY);
      return Object.assign(shape(raw ? JSON.parse(raw) || {} : {}), { ok: true });
    } catch (e) {
      return Object.assign(shape({}), { ok: false });
    }
  }
  function save(db) {
    try { root.localStorage.setItem(KEY, JSON.stringify({ v: 2, tables: db.tables, table: db.table, sheets: db.sheets, current: db.current, backupAt: db.backupAt || 0, backupSnooze: db.backupSnooze || 0 })); return true; }
    catch (e) { return false; }
  }

  // ---- キャラシコード：JSON → deflate → Base64URL。頭に「DH1:」（圧縮できない環境では DH0:）
  const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const fromB64 = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  async function pipe(bytes, Stream, fmt) {
    const res = new Response(new Blob([bytes]).stream().pipeThrough(new Stream(fmt)));
    return new Uint8Array(await res.arrayBuffer());
  }
  async function encode(sheet) {
    const bytes = new TextEncoder().encode(JSON.stringify(normalize(sheet)));
    if (typeof CompressionStream !== 'undefined') {
      try { return 'DH1:' + toB64(await pipe(bytes, CompressionStream, 'deflate-raw')); } catch (e) { /* 圧縮できなければ下へ */ }
    }
    return 'DH0:' + toB64(bytes);
  }
  async function decode(code) {
    const m = String(code || '').replace(/\s+/g, '').match(/^DH([01]):([A-Za-z0-9_-]+)$/);
    if (!m) throw new Error('キャラシコードの形ではありません（「DH1:」で始まる1行の文字です）');
    let bytes = fromB64(m[2]);
    if (m[1] === '1') {
      if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザではキャラシコードを読めません。JSONファイルで受け渡してください');
      bytes = await pipe(bytes, DecompressionStream, 'deflate-raw');
    }
    return normalize(JSON.parse(new TextDecoder().decode(bytes)));
  }

  // 貼り付けた文章から、キャラシコードを全部取り出す（1行に1人、まとめて貼ってもよい）
  const findCodes = text => String(text || '').match(/DH[01]:[A-Za-z0-9_-]+/g) || [];

  // ---- JSONファイル：1人分 {app, version, sheet} または複数 {app, version, sheets:[...]}
  const APP = 'deadheat-charasheet';
  const toJson = sheets => JSON.stringify(Array.isArray(sheets)
    ? { app: APP, version: 1, sheets: sheets.map(normalize) }
    : { app: APP, version: 1, sheet: normalize(sheets) }, null, 2);
  function fromJson(text) {
    const j = JSON.parse(text);
    if (isBackupObj(j)) throw new Error('まるごと控えのファイルです。「JSONファイルを選ぶ」から読み込んでください');
    if (Array.isArray(j)) return j.map(normalize);
    if (isObj(j) && Array.isArray(j.sheets)) return j.sheets.map(normalize);
    if (isObj(j) && isObj(j.sheet)) return [normalize(j.sheet)];
    if (isObj(j) && 'abilities' in j && !Array.isArray(j.abilities)) return [normalize(j)];
    throw new Error('このアプリのJSONファイルではないようです');
  }

  // ---- まるごと控え：すべての卓・キャラシ・GM画面の並びを1つのJSONに。ブラウザのデータが消えたときに戻すためのもの
  const isBackupObj = j => isObj(j) && j.app === APP && j.kind === 'backup' && Array.isArray(j.sheets);
  const toBackup = (db, now = Date.now()) => JSON.stringify({ app: APP, kind: 'backup', version: 1, savedAt: now, tables: db.tables, table: db.table, sheets: db.sheets, current: db.current }, null, 2);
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
      db.sheets.push(Object.assign({}, e, { table: tIds.has(e.table) ? e.table : db.table })); sIds.add(e.id); r.sheets++;
    });
    // からっぽのブラウザに戻したときは、控えを取ったときに開いていた卓とキャラシを開く
    if (wasEmpty && r.sheets) { if (tIds.has(b.table)) db.table = b.table; db.current = sIds.has(b.current) ? b.current : null; }
    return r;
  }

  const API = { KEY, findCodes, newTable, shape, DEFAULT_SCENARIO, SLOTS_MIN, SLOTS_MAX, SLOTS_DEFAULT, clampSlots, normalize, load, save, newId, encode, decode, toJson, fromJson, toBackup, parseBackup, mergeBackup };
  if (isNode) module.exports = API;
  else root.DH_STORE = API;
})(typeof window !== 'undefined' ? window : globalThis);
