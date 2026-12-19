// PCの色を自分で選ぶ・立ち絵：保存の形と、キャラシコードに入らないこと
const test = require('node:test');
const assert = require('node:assert');
const ST = require('../js/store.js');
const C = require('../js/calc.js');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('PCの色：#rrggbb だけを残す（小文字にそろえる）', () => {
  assert.strictEqual(ST.normalize({ pcColor: '#AbCdEf' }).pcColor, '#abcdef');
  assert.strictEqual(ST.normalize({ pcColor: 'red' }).pcColor, '');
  assert.strictEqual(ST.normalize({ pcColor: 'url(x)' }).pcColor, '');
  assert.strictEqual(ST.normalize({}).pcColor, '');
  assert.strictEqual(C.newSheet().pcColor, '');
});

test('立ち絵：画像の data URL だけを、決まった枚数まで残す。選んでいる番号は範囲の中に', () => {
  const d = ST.normalize({ portraits: [{ id: 'a', src: PNG }, { src: 'https://example.com/x.png' }, { src: 'data:image/svg+xml;base64,PHN2Zz4=' }, null, { id: 'b', src: PNG }], portraitIndex: 9 });
  assert.deepStrictEqual(d.portraits.map(q => q.id), ['a', 'b']);
  assert.strictEqual(d.portraitIndex, 1);
  const many = ST.normalize({ portraits: Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i, src: PNG })) });
  assert.strictEqual(many.portraits.length, ST.PORTRAIT_MAX);
  assert.deepStrictEqual(ST.normalize({}).portraits, []);
  assert.strictEqual(ST.normalize({ portraitIndex: -3 }).portraitIndex, 0);
});

test('立ち絵はキャラシコードに入らず、JSONファイルとまるごと控えには入る', async () => {
  const s = C.newSheet(); s.name = 'ハル'; s.pcColor = '#123456'; s.portraits = [{ id: 'a', src: PNG }];
  const back = await ST.decode(await ST.encode(s));
  assert.strictEqual(back.name, 'ハル');
  assert.strictEqual(back.pcColor, '#123456');
  assert.deepStrictEqual(back.portraits, []);
  assert.strictEqual(ST.fromJson(ST.toJson(s))[0].portraits[0].src, PNG);
  const db = ST.shape({ sheets: [{ id: 's1', data: s }] });
  assert.strictEqual(ST.parseBackup(ST.toBackup(db)).sheets[0].data.portraits[0].src, PNG);
});
