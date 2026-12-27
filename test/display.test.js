// 立ち絵ディスプレイ：載せる言葉と、題の分け方
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/display.js');

test('題は、意味の切れ目に近い所で2つに分かれる', () => {
  assert.deepEqual(D.halves('砂の都'), ['砂の都']);
  assert.deepEqual(D.halves('アフィユムの揺籃'), ['アフィユムの', '揺籃']);
  assert.deepEqual(D.halves('海と欲望のDEAD HEAT!! ～灼熱の三日間～'), ['海と欲望のDEAD HEAT!!', '～灼熱の三日間～']);
  assert.deepEqual(D.halves('新ドキドキサバイバル 海と欲望のDEAD HEAT！！〜All In on Baccarat〜'), ['新ドキドキサバイバル 海と欲望のDEAD HEAT！！', '〜All In on Baccarat〜']);
  assert.deepEqual(D.halves('海と欲望のDEAD HEAT!!'), ['海と欲望の', 'DEAD HEAT!!']);
  assert.deepEqual(D.halves('THE LONG NIGHT'), ['THE LONG', 'NIGHT']);
});

test('書かれていない項目は載せない。堕落とメモは、どこにも出さない', () => {
  const f = D.facts({ name: 'ア/A', race: '', sex: '男', pcNo: '1', corruption: [1, 1], memo: 'ひみつ', creeds: [{ n: '' }, { n: '自由', v: '肯定' }] }, {}, { title: ' ', quote: '' });
  assert.deepEqual(f.rows, [['性別', '男']]);
  assert.deepEqual(f.creeds, [{ n: '自由', v: '肯定' }]);
  assert.equal(f.no, '01'); assert.equal(f.title, '');
  assert.ok(!JSON.stringify(f).includes('ひみつ')); assert.ok(!('corruption' in f));
});

test('文字の色は、どんなPCの色の上でも4.5:1以上になる', () => {
  for (const c of ['#ec6f80', '#64a0f2', '#4fb47e', '#e8894a', '#b39af0', '#f5e050', '#101018', '#808080']) assert.ok(D.ratio(D.readable('#777777', c), c) >= 4.5, c);
});
