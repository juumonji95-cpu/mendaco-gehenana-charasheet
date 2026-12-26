// キャラシコード・JSON・normalize のテスト
// 参考ファイル（reference/）は公開しないので、リポジトリには入っていない。ないときは、このファイルのテストを省略する
if (!require('fs').existsSync(require('path').join(__dirname, '..', 'reference', 'キャラシ_値.csv'))) {
  require('node:test')('参考ファイル（reference/）がないので省略（手元に置けば動きます）', { skip: true }, () => {});
  return;
}
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ST = require('../js/store.js');
const { calc, newSheet } = require('../js/calc.js');
const { importSheets } = require('../js/sheet-import.js');

const pcs = importSheets(fs.readFileSync(path.join(__dirname, '..', 'reference', 'キャラシ_値.csv'), 'utf8')).map(p => p.sheet);

test('キャラシコード：書き出して読み込むと同じキャラシに戻る（3人分）', async () => {
  for (const s of pcs) {
    const code = await ST.encode(s);
    // ふだんのコードは、辞書つきで圧縮して漢字に詰めた DH3（Discord の1通 2000文字に収まるように）
    assert.match(code, /^DH3:[01][\u4E00-\u8DFF]+$/);
    assert.ok(!code.includes('\n'), '1行');
    assert.ok(code.length < 2000, `Discord の1通に収まる（${code.length}字）`);
    const back = await ST.decode(code);
    assert.deepEqual(back, ST.normalize(s));
    assert.deepEqual(calc(back), calc(s));
    // URLに入れる形（DH1）と、前に配ったDH1のコードも、同じキャラシとして読める
    const url = await ST.encode(s, { url: true });
    assert.match(url, /^DH1:[A-Za-z0-9_-]+$/);
    assert.deepEqual(await ST.decode(url), back);
    // 前に配った DH2 のコードも、同じキャラシとして読める。DH3 のほうが短い
    const v2 = await ST.encode(s, { v2: true });
    assert.match(v2, /^DH2:/);
    assert.deepEqual(await ST.decode(v2), back);
    assert.ok(code.length < v2.length, `DH3 ${code.length}字 < DH2 ${v2.length}字`);
  }
});

test('キャラシコード（DH2）：改行やスペースが混じっても読め、文章の中から拾える', async () => {
  const code = await ST.encode(pcs[0]);
  const broken = code.slice(0, 30) + '\n ' + code.slice(30);
  assert.deepEqual(await ST.decode(broken), await ST.decode(code));
  const other = await ST.encode(pcs[1], { url: true });
  assert.deepEqual(ST.findCodes(`GMさんへ\n${code}\nよろしく！\n${other}`), [code, other]);
});

test('キャラシコード：前後の空白や改行があっても読める／違う文字はエラー', async () => {
  const code = await ST.encode(pcs[0]);
  const back = await ST.decode('  ' + code.slice(0, 20) + '\n' + code.slice(20) + ' ');
  assert.equal(back.name, pcs[0].name);
  await assert.rejects(ST.decode('こんにちは'), /キャラシコード/);
});

test('JSON：1人分・複数人分の両方を読み込める', () => {
  assert.equal(ST.fromJson(ST.toJson(pcs[1]))[0].name, pcs[1].name);
  assert.deepEqual(ST.fromJson(ST.toJson(pcs)).map(s => s.name), pcs.map(s => s.name));
  assert.throws(() => ST.fromJson('{"foo":1}'), /JSON/);
});

test('normalize：足りない項目は新規の形で埋める', () => {
  const s = ST.normalize({ name: 'テスト', race: '人間', abilities: { 筋力: { p: 3 } } });
  assert.equal(s.abilities['筋力'].p, 3);
  assert.equal(s.abilities['筋力'].grow, 0);
  assert.equal(s.abilities['知力'].p, 0);
  assert.equal(s.creeds.length, 2);
  assert.equal(s.corruption.length, 6);
  assert.deepEqual(Object.keys(s.skills), Object.keys(newSheet().skills));
  assert.equal(calc(s).abilities['筋力'].dice, 4);
});

test('PCの人数：1〜5に収まり、決まっていなければ4', () => {
  assert.equal(ST.clampSlots(0), 1);
  assert.equal(ST.clampSlots(9), 5);
  assert.equal(ST.clampSlots('3'), 3);
  assert.equal(ST.clampSlots('abc'), 4);
  assert.equal(ST.load().tables[0].slots, 4); // Node には localStorage がないので初期値
});

test('GM：まとめて貼った文章からキャラシコードを全部取り出せる', async () => {
  const codes = await Promise.all(pcs.map(s => ST.encode(s)));
  const pasted = `アティクです\n${codes[0]}\n\nアードゥ→ ${codes[1]}　${codes[2]}（アマル）`;
  const found = ST.findCodes(pasted);
  assert.equal(found.length, 3);
  const back = await Promise.all(found.map(c => ST.decode(c)));
  assert.deepEqual(back.map(s => s.name), pcs.map(s => s.name));
  assert.deepEqual(ST.findCodes('なにもない'), []);
});

test('所持金：古い形（money だけ）のキャラシを読み込むと、収支の記録に変わる', () => {
  const s = ST.normalize({ name: '古い形', money: 800 });
  assert.deepEqual(s.ledger, [{ kind: 'in', amount: 1000, note: '初期' }, { kind: 'out', amount: 200, note: 'これまでの収支（移したときの差額）' }]);
  assert.equal(calc(s).money, 800);
  assert.ok(!('money' in s));
  assert.equal(calc(ST.normalize({ name: '新規' })).money, 1000);
});

test('成長：古い形（技能の lv が合計）を読み込むと「作成時」に直り、判定数は変わらない。新しい行の入手FPは3', () => {
  const old = { name: '古い', race: '人間', skills: { 隠密: { lv: 3, mod: '' } }, growth: [{ hp: 1, mp: 0, skill: '隠密', combat: '' }, { hp: 0, mp: 1, skill: '隠密', combat: '' }] };
  const s = ST.normalize(old);
  assert.equal(s.version, 2);
  assert.equal(s.skills['隠密'].lv, 1);
  assert.equal(calc(s).skills.find(x => x.n === '隠密').lv, 3);
  assert.deepEqual(s.growth.map(g => g.fp), [3, 3], '使った分が3以下ならルールの3');
  assert.deepEqual(ST.normalize(s), s, '2回読み込んでも変わらない');
  assert.equal(ST.normalize({ version: 2, growth: [{ hp: 1 }] }).growth[0].fp, 3);
});

test('卓：古い保存データ（卓なし）は、全部を「ドキサバ」の卓にまとめる。人数・GM画面・キャラシは残る', () => {
  const old = { sheets: [{ id: 'a', data: pcs[0] }, { id: 'b', data: pcs[1] }], current: 'b', slots: 3, gm: [{ id: 'g1', addedAt: 1, data: pcs[2] }] };
  const db = ST.shape(old);
  assert.equal(db.tables.length, 1);
  const t = db.tables[0];
  assert.equal(t.name, 'ドキサバ'); assert.equal(t.scenario, ST.DEFAULT_SCENARIO); assert.equal(t.slots, 3); assert.equal(t.startMoney, 1000);
  assert.deepEqual(t.gm.map(e => e.data.name), [pcs[2].name]);
  assert.ok(db.sheets.every(e => e.table === t.id));
  assert.equal(db.table, t.id); assert.equal(db.current, 'b');
  assert.deepEqual(ST.shape(JSON.parse(JSON.stringify(db))), db, '今の形はそのまま');
});

test('卓：知らない卓を指すキャラシは、最初の卓に入れる', () => {
  const db = ST.shape({ tables: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }], table: 't2', sheets: [{ id: 'x', table: 'nope', data: {} }] });
  assert.equal(db.sheets[0].table, 't1'); assert.equal(db.table, 't2');
});

test('PCの色：「なし」のキャラシには、卓の中で作った順に空いている色（PC1・PC2・PC3…）をつける', () => {
  const mk = (id, table, pcNo) => ({ id, table, data: Object.assign(JSON.parse(JSON.stringify(pcs[0])), { pcNo }) });
  const db = ST.shape({ tables: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }], table: 't1',
    sheets: [mk('a', 't1', ''), mk('b', 't1', '1'), mk('c', 't1', ''), mk('d', 't2', '')] });
  assert.deepEqual(db.sheets.map(e => e.data.pcNo), ['2', '1', '3', '1'], '使われている色は避け、卓ごとに数える');
});

test('読み込み：何も書いていない「足した一般技能」の行は捨て、書いてある行は残す', () => {
  const ST = require('../js/store.js');
  const o = ST.normalize({ connections: [{ n: '', ab: '-', lv: 0, mod: '' }, { n: 'ｺﾈ:部下', ab: '精神力', lv: 1, mod: '' }, { n: '', ab: '-', lv: 0, mod: '' }] });
  assert.deepEqual(o.connections.map(c => c.n), ['ｺﾈ:部下']);
});

test('保管庫：table が vault のキャラシは、卓へ移されずに保管庫に残る。控えを足しても同じ', () => {
  const ST = require('../js/store.js');
  const db = ST.shape({ tables: [{ id: 't1', name: '卓' }], table: 't1', sheets: [{ id: 's1', table: 'vault', data: { name: 'A' } }, { id: 's2', table: 'nai', data: { name: 'B' } }] });
  assert.deepEqual(db.sheets.map(e => e.table), ['vault', 't1']);
  assert.equal(db.sheets[0].data.pcNo, '', '保管庫のキャラシにはPCの色を自動でつけない');
  // 卓の id に vault は使わせない（保管庫と混ざらないように）
  assert.notEqual(ST.newTable({ id: 'vault' }).id, 'vault');
  const b = ST.parseBackup(ST.toBackup(db));
  const mine = ST.shape({}); const r = ST.mergeBackup(mine, b);
  assert.equal(r.sheets, 2); assert.equal(mine.sheets.find(e => e.data.name === 'A').table, 'vault');
});

test('立ち絵の目印（idb:）：外から来たJSON・コード・控えでは捨て、このブラウザの保存データを読むときだけ残す', () => {
  const ST = require('../js/store.js');
  const ref = { id: 'p', src: 'idb:pabcdef123', name: '' };
  assert.equal(ST.normalize({ portraits: [ref] }).portraits.length, 0);
  assert.equal(ST.parseBackup(JSON.stringify({ app: 'deadheat-charasheet', kind: 'backup', sheets: [{ id: 's1', data: { portraits: [ref] } }] })).sheets[0].data.portraits.length, 0);
  const mem = {}; global.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
  try {
    mem['dh-charasheet-v1'] = JSON.stringify({ v: 2, tables: [{ id: 't1' }], table: 't1', sheets: [{ id: 's1', table: 't1', data: { portraits: [ref] } }] });
    const db = ST.load();
    assert.equal(db.sheets[0].data.portraits[0].src, 'idb:pabcdef123', '自分の保存データの目印は残す（あとで IndexedDB から戻す）');
    assert.equal(ST.normalize({ portraits: [ref] }).portraits.length, 0, '読み終えたら、また捨てる');
  } finally { delete global.localStorage; }
});

test('書き出し：読み出せなかった立ち絵の目印は、JSON・まるごと控えに入れない（画像そのものは入れる）', () => {
  const ST = require('../js/store.js');
  const img = 'data:image/png;base64,iVBORw0KGgo=';
  const s = ST.normalize({ name: 'A', portraits: [{ id: 'a', src: img, name: '' }] });
  s.portraits.push({ id: 'b', src: 'idb:pmissing0001', name: '' }); // 読み出せなかったもの（保存データからだけ来る）
  assert.equal(ST.countRefs(s), 1);
  for (const t of [ST.toJson(s), ST.toJson([s]), ST.toBackup({ tables: [], table: '', sheets: [{ id: 's1', table: 't', data: s }], current: null })]) {
    assert.ok(!t.includes('idb:'), '目印は入らない'); assert.ok(t.includes(img), '画像は入る');
  }
});

test('キャラシコード（DH3）：収支のidは短くなるが、購入済みの印のつながりは保つ。中身はそのまま', async () => {
  const s = ST.normalize(pcs[0]);
  s.ledger = [{ id: 'smy0cam32jsk8i', kind: 'in', amount: 1000, note: '初期' }, { id: 'smy0d47wavkad8', kind: 'out', amount: 300, note: '剣購入' }];
  s.weapons = [Object.assign({}, s.weapons[0] || {}, { n: '剣', price: 300, paidId: 'smy0d47wavkad8' })];
  s.goods = [{ n: '聖水', eff: '', q: '3', once: true, price: 0, paidId: 'nai' }];
  Object.assign(s, ST.normalize(s));
  const back = await ST.decode(await ST.encode(s));
  assert.deepEqual(back.ledger.map(e => [e.kind, e.amount, e.note]), s.ledger.map(e => [e.kind, e.amount, e.note]));
  assert.equal(back.weapons[0].paidId, back.ledger[1].id, '購入の行と収支の行がつながったまま');
  assert.equal(back.goods[0].paidId, 'nai', 'つながる先のない印はそのまま');
  const strip = x => JSON.parse(JSON.stringify(x, (k, v) => (k === 'id' || k === 'paidId' ? undefined : v)));
  assert.deepEqual(strip(back), strip(s));
  assert.deepEqual(calc(back), calc(s));
});

test('キャラシコード（DH3）：壊れたコード・__proto__ 入り・展開すると大きすぎるコードは安全に断る', async () => {
  const pako = require('../vendor/pako.min.js'), CD = require('../js/codedict.js');
  const enc = obj => { const z = pako.deflateRaw(new TextEncoder().encode(typeof obj === 'string' ? obj : JSON.stringify(obj)), { level: 9, dictionary: new TextEncoder().encode(CD.DICT_V1) });
    // toKanji と同じ詰め方（store.js の中のもの）を、ここでも使う
    let out = '', acc = 0, n = 0; for (const b of z) { acc = (acc << 8) | b; n += 8; while (n >= 14) { n -= 14; out += String.fromCharCode(0x4E00 + ((acc >> n) & 0x3FFF)); } acc &= (1 << n) - 1; }
    if (n > 0) out += String.fromCharCode(0x4E00 + ((acc << (14 - n)) & 0x3FFF));
    return 'DH3:' + (Math.floor(out.length * 14 / 8) - z.length) + out; };
  const polluted = await ST.decode(enc('{"name":"x","__proto__":{"polluted":1},"abilities":{"__proto__":{"p":9}}}'));
  assert.equal(polluted.name, 'x'); assert.equal({}.polluted, undefined); assert.equal(Object.getPrototypeOf(polluted), Object.prototype);
  await assert.rejects(ST.decode(enc('{"name":"' + 'あ'.repeat(800000) + '"}')), /大きすぎ/);
  await assert.rejects(ST.decode('DH3:0' + '一'.repeat(40)));
});
