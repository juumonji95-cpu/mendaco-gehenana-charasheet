// タイミングまとめ（分ける・動かす・メモ）と、保存・キャラシコードでの扱いのテスト
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/timing.js');
const ST = require('../js/store.js');
const C = require('../js/calc.js');

const ORDER = ['標準', '準備', '常時', 'その他'];
const mk = () => [{ n: 'A', when: '標準' }, { n: 'B', when: '標準' }, { n: 'C', when: '準備' }, { n: 'D', when: '攻撃' }, { n: '', when: '標準' }, { n: 'E', when: '' }];
const view = L => Object.fromEntries(T.groups(L, ORDER).filter(g => g.L.length).map(g => [g.at, g.L.map(e => e.x.n).join('')]));

test('タイミング別に分ける：知らない機会は後ろ、空の機会はその他、名前のない行は出さない', () => {
  assert.deepEqual(view(mk()), { 標準: 'AB', 準備: 'C', その他: 'E', 攻撃: 'D' });
});
test('動かす：同じタイミングの中でも、別のタイミングへも。機会は変わらない', () => {
  const L = mk();
  T.move(L, 1, '標準', ORDER, 0); assert.equal(view(L).標準, 'BA');
  T.move(L, 0, '準備', ORDER, 0); assert.deepEqual([view(L).標準, view(L).準備], ['B', 'AC']);
  assert.equal(L[0].when, '標準');
  T.move(L, 0, '標準', ORDER); assert.equal(view(L).標準, 'BA'); assert.equal('at' in L[0].tl, false);
});
test('並びを元に戻してもメモは残り、メモもなければ tl は消える', () => {
  const L = mk(); T.setMemo(L[0], '初手で'); T.move(L, 0, '常時', ORDER);
  assert.equal(T.moved(L), true); T.reset(L);
  assert.deepEqual(L[0].tl, { memo: '初手で' }); T.setMemo(L[0], '');
  assert.deepEqual(L, mk());
});
test('保存とJSONには残り、キャラシコードには入らない（コードは使う前と1文字も変わらない）', async () => {
  const s = Object.assign(C.newSheet(), { name: 'テスト', spells: [{ n: 'A', art: '刀術', when: '標準', rank: 1 }] });
  const before = await ST.encode(s), url = await ST.encode(s, { url: true });
  T.setMemo(s.spells[0], 'ないしょ'); T.move(s.spells, 0, '準備', ORDER);
  const tl = { memo: 'ないしょ', at: '準備', no: 0 };
  assert.equal(await ST.encode(s), before); assert.equal(await ST.encode(s, { url: true }), url);
  assert.deepEqual(s.spells[0].tl, tl); // 書き出しても、手元のメモは消えない
  assert.deepEqual(ST.fromJson(ST.toJson(s))[0].spells[0].tl, tl);
});
test('おかしな形の tl は捨てる', () => {
  const s = ST.normalize({ spells: [{ n: 'A', tl: 'x' }, { n: 'B', tl: { at: 3, no: -1, memo: {}, z: 1 } }, { n: 'C', tl: { at: '準備', z: 1 } }] });
  assert.deepEqual(s.spells, [{ n: 'A' }, { n: 'B' }, { n: 'C', tl: { at: '準備' } }]);
});
test('ルート表：足す・動かす・名前の付けかえ。空なら route は残らない', () => {
  const s = {};
  T.editRoute(s, L => { L[0].steps.push({ at: '準備', n: '奏' }, { at: '標準', n: '武器攻撃' }); L.push(T.blankRound()); });
  assert.equal(T.moveStep(s.route, 0, 0, 1), 0);
  assert.deepEqual(s.route.map(r => r.steps.map(x => x.n)), [['武器攻撃'], ['奏']]);
  T.renameStep(s, '奏', '奏で'); assert.equal(s.route[1].steps[0].n, '奏で');
  T.editRoute(s, L => { L.pop(); L[0].steps = []; }); assert.equal('route' in s, false);
});
test('ルート表：保存とJSONには残り、コードには入らない。おかしな形は捨てる', async () => {
  const s = Object.assign(C.newSheet(), { name: 'テスト' }), before = await ST.encode(s);
  s.route = [{ memo: 'm', steps: [{ at: '準備', n: 'A' }] }];
  assert.equal(await ST.encode(s), before); assert.equal(s.route.length, 1);
  assert.deepEqual(ST.fromJson(ST.toJson(s))[0].route, s.route);
  assert.deepEqual(ST.diffSections(s, C.newSheet()).includes('闘技・魔術'), true);
  assert.equal('route' in ST.normalize({ route: 'x' }), false);
  assert.deepEqual(ST.normalize({ route: [null, { memo: 3, steps: [1, { at: 5, n: {} }] }] }).route, [{ memo: '', steps: [{ at: 'その他', n: '' }] }]);
});
