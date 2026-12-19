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

test('立ち絵の差分：名前と、位置・大きさの数を残す（古いデータは数なしのまま読める）', () => {
  const d = ST.normalize({ portraits: [
    { id: 'a', src: PNG, name: '通常\n笑顔', a: 0.5, x: 0.12345678, y: -9, z: 99 },
    { id: 'b', src: PNG }, // 前の版で保存した立ち絵
    { id: 'c', src: PNG, name: 'あ'.repeat(40), a: 'x', x: 1, z: 2 },
  ] });
  assert.deepStrictEqual(d.portraits[0], { id: 'a', src: PNG, name: '通常 笑顔', a: 0.5, x: 0.1235, y: -3, z: 5 });
  assert.deepStrictEqual(d.portraits[1], { id: 'b', src: PNG, name: '' });
  assert.strictEqual(d.portraits[2].name.length, 20);
  assert.strictEqual('z' in d.portraits[2], false); // 画像の比がわからないときは、位置と大きさを使わない
});

test('立ち絵の位置と大きさ：1倍・ずらしなしは窓いっぱいに上そろえ。倍率を変えても窓の真ん中は動かない', () => {
  const P = require('../js/portrait.js') || globalThis.DH_PORTRAIT;
  const W = 380, H = 600;
  assert.strictEqual(P.frame({ src: PNG }, W, H), null);
  // 横長の画像（2:1）：高さに合わせて敷く → 幅1200、左右は真ん中
  assert.deepStrictEqual(P.frame({ a: 2, z: 1, x: 0, y: 0 }, W, H), { x: -410, y: 0, w: 1200, h: 600 });
  // 縦長の画像（1:3）：幅に合わせて敷く → 高さ1140、上そろえ
  const f = P.frame({ a: 1 / 3, z: 1, x: 0, y: 0 }, W, H);
  assert.strictEqual(f.x, 0); assert.strictEqual(f.y, 0); assert.ok(Math.abs(f.h - 1140) < 1e-6);
  // 真ん中を基準に2倍：窓の真ん中にあった画像の点が、2倍のあとも真ん中にある
  const p = { a: 0.5, z: 1, x: 0, y: 0 }, f0 = P.frame(p, W, H);
  const u = (W / 2 - f0.x) / f0.w, v = (H / 2 - f0.y) / f0.h;
  const p2 = Object.assign({}, p, P.zoomAt(p, W, H, 2)), f2 = P.frame(p2, W, H);
  assert.ok(Math.abs(f2.x + u * f2.w - W / 2) < 0.5 && Math.abs(f2.y + v * f2.h - H / 2) < 0.5);
  // 全体が入る倍率：縦長1:3なら、高さ600に収まる大きさ
  const fc = P.frame({ a: 1 / 3, z: P.containZ(1 / 3, W, H), x: 0, y: 0 }, W, H);
  assert.ok(fc.h <= H + 0.5 && fc.w <= W + 0.5);
});
