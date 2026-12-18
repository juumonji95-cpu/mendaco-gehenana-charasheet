// まるごと控え（すべての卓・キャラシ・GM画面の並びを1つのJSONに）のテスト。参考ファイルがなくても動く
const test = require('node:test');
const assert = require('node:assert/strict');
const ST = require('../js/store.js');
const { newSheet } = require('../js/calc.js');

const sheet = (name, extra = {}) => Object.assign(newSheet(), { name }, extra);
function sampleDb() {
  const t1 = ST.newTable({ id: 't1', name: 'ドキサバ' }), t2 = ST.newTable({ id: 't2', name: 'ネイディア', slots: 3 });
  t1.gm.push({ id: 'g1', addedAt: 1, data: sheet('GMが見るPC') });
  return ST.shape({ tables: [t1, t2], table: 't2', current: 's2', backupAt: 5, backupSnooze: 6,
    sheets: [{ id: 's1', table: 't1', updatedAt: 10, data: sheet('アリ') }, { id: 's2', table: 't2', updatedAt: 20, data: sheet('ババ') }] });
}

test('まるごと控え：書き出して読み込むと、卓・キャラシ・GM画面の並びがそろって戻る', () => {
  const db = sampleDb();
  const b = ST.parseBackup(ST.toBackup(db, 123));
  assert.equal(b.savedAt, 123);
  assert.deepEqual(b.tables.map(t => t.name), ['ドキサバ', 'ネイディア']);
  assert.deepEqual(b.sheets.map(e => [e.id, e.table, e.data.name]), [['s1', 't1', 'アリ'], ['s2', 't2', 'ババ']]);
  assert.equal(b.tables[0].gm[0].data.name, 'GMが見るPC');
  assert.equal(b.table, 't2'); assert.equal(b.current, 's2');
});

test('まるごと控え：からっぽのブラウザに戻すと全部入り、開いていた卓とキャラシも戻る', () => {
  const empty = ST.shape({});
  const r = ST.mergeBackup(empty, ST.parseBackup(ST.toBackup(sampleDb())));
  assert.deepEqual(r, { tables: 2, sheets: 2, same: 0, gm: 0 });
  assert.equal(empty.tables.length, 3); // はじめからある「ドキサバ」（別のid）＋控えの2つ
  assert.equal(empty.sheets.length, 2);
  assert.equal(empty.table, 't2'); assert.equal(empty.current, 's2');
});

test('まるごと控え：今あるキャラシ（同じid）は上書きせず、ないものだけ足す', () => {
  const db = sampleDb();
  db.sheets[0].data.name = '書きかえたアリ';
  const b = ST.parseBackup(ST.toBackup(sampleDb()));
  b.sheets.push({ id: 's3', table: 'tX', updatedAt: 30, data: ST.normalize(sheet('カシム')) });
  const r = ST.mergeBackup(db, b);
  assert.deepEqual(r, { tables: 0, sheets: 1, same: 2, gm: 0 });
  assert.equal(db.sheets.find(e => e.id === 's1').data.name, '書きかえたアリ');
  assert.equal(db.sheets.find(e => e.id === 's3').table, db.table, '知らない卓のキャラシは今の卓へ');
  assert.equal(db.current, 's2', '開いているキャラシは変えない');
});

test('まるごと控え：ほかのJSONは控えとして扱わない／控えをキャラシのJSONとして読もうとしたら案内する', () => {
  assert.equal(ST.parseBackup(ST.toJson([sheet('アリ')])), null);
  assert.equal(ST.parseBackup('こわれた'), null);
  assert.throws(() => ST.fromJson(ST.toBackup(sampleDb())), /まるごと控え/);
});

test('保存：控えの時刻と「あとで」の期限も残る', () => {
  const store = {}; global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  try {
    const db = sampleDb(); db.backupAt = 111; db.backupSnooze = 222;
    assert.equal(ST.save(db), true);
    const back = ST.load();
    assert.equal(back.backupAt, 111); assert.equal(back.backupSnooze, 222);
  } finally { delete global.localStorage; }
});
