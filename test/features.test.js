// 版の履歴・URLで渡す・テキスト出力のテスト。参考ファイルがなくても動く
const test = require('node:test');
const assert = require('node:assert/strict');
const ST = require('../js/store.js');
const C = require('../js/calc.js');
const T = require('../js/text.js');

const sheet = (name, extra = {}) => Object.assign(C.newSheet(), { name }, extra);

test('版の履歴：10分以内の続けての編集では増えず、10分あけると増え、5つまで', () => {
  const h = {}, MIN = 60 * 1000;
  assert.equal(ST.recordHistory(h, 's1', sheet('A'), 100, 1000), true);
  assert.equal(ST.recordHistory(h, 's1', sheet('B'), 200, 1000 + 5 * MIN), false); // 続けての編集
  assert.equal(h.s1.length, 1);
  for (let k = 1; k <= 6; k++) ST.recordHistory(h, 's1', sheet('V' + k), k, 1000 + k * 11 * MIN);
  assert.equal(h.s1.length, ST.HIST_MAX);
  assert.equal(h.s1[0].data.name, 'V6'); // 新しい順
});

test('版の履歴：戻すと今の版がいちばん上に残り、選んだ版の中身が返る', () => {
  const h = {};
  ST.recordHistory(h, 's1', sheet('むかし'), 50, 1000);
  const got = ST.takeVersion(h, 's1', 0, sheet('いま'), 90, 2000);
  assert.equal(got.name, 'むかし');
  assert.equal(h.s1[0].data.name, 'いま');
  assert.equal(h.s1[1].data.name, 'むかし');
  assert.equal(ST.takeVersion(h, 's1', 9, sheet('x'), 1, 1), null);
});

test('版の履歴：どの項目が違うかを、編集画面の項目名で返す', () => {
  const a = sheet('A'), b = sheet('A');
  b.abilities['筋力'].p = 3; b.weapons.push({ n: '銘刀' }); b.creeds[0].n = '仲間';
  assert.deepEqual(ST.diffSections(a, b), ['基本情報', '能力値', '武器']);
  assert.deepEqual(ST.diffSections(a, sheet('A')), []);
});

test('URLで渡す：キャラシコードを #code= に入れ、取り出せる。形がちがえば空', async () => {
  // URLには英数字の形（DH1）を入れる（漢字のDH2はURLでは長くなるため、アプリも url: true で作る）
  const code = await ST.encode(sheet('ハル'), { url: true });
  assert.match(code, /^DH1:/);
  const u = ST.codeUrl('https://example.org/cs/#edit', code);
  assert.equal(u, 'https://example.org/cs/#code=' + code);
  assert.equal(ST.codeFromHash(new URL(u).hash), code);
  assert.equal((await ST.decode(ST.codeFromHash('#code=' + code))).name, 'ハル');
  assert.equal(ST.codeFromHash('#edit'), null);
  assert.equal(ST.codeFromHash('#code=こわれた'), '');
  assert.deepEqual(ST.findCodes('見てね ' + u), [code]); // GM画面にURLのまま貼っても読める
  // 漢字の形（DH3・前のDH2）も、URLの #code= から読める（アプリの「URLで共有」は短い漢字の形で作る）
  const kanji = await ST.encode(sheet('ハル'));
  assert.match(kanji, /^DH3:/);
  assert.equal(ST.codeFromHash('#code=' + encodeURIComponent(kanji)), kanji);
  assert.equal((await ST.decode(ST.codeFromHash('#code=' + kanji))).name, 'ハル');
  const old = await ST.encode(sheet('ハル'), { v2: true });
  assert.equal(ST.codeFromHash('#code=' + old), old);
});

test('成長の記録の日付：古い保存データにはなくても、空で入る', () => {
  const s = ST.normalize({ growth: [{ fp: 3, hp: 1 }] });
  assert.equal(s.growth[0].date, '');
});

test('テキスト出力：公式シートと同じ並びで、空の欄は出さない', () => {
  const s = sheet('ハル', { pl: 'めんだこ', race: '人間' });
  s.abilities['敏捷力'].p = 5; s.skills['隠密'].lv = 2; s.skills['隠密'].mod = '+1';
  s.arts = [{ n: '刀術', ab: '敏捷力', mod: '' }]; s.spells = [{ n: '燕返し', art: '刀術', rank: 3, when: '攻撃', eff: '一行目\n二行目' }];
  s.weapons = [{ n: '銘刀', ab: '敏捷力', art: '刀術', dice: 0, tg: [3, 4, 5], dm: [10, 15, 20] }];
  s.growth = [{ fp: 3, hp: 1, mp: 0, skill: '隠密', combat: '', reset: false, rank: 3, memo: '第1話', date: '2026-12-19' }];
  const t = T.toText(s);
  const order = ['■基本情報', '■基本能力値', '■戦闘能力値', '■術技ランク', '■技能', '■戦闘技能', '■戦闘データ', '■闘技・魔術', '■防具', '■成長履歴'];
  const at = order.map(h => t.indexOf(h));
  assert.ok(at.every(x => x >= 0), at.join(','));
  assert.deepEqual([...at].sort((x, y) => x - y), at);
  assert.ok(!t.includes('■連撃表') && !t.includes('■その他アイテム類') && !t.includes('■メモ'));
  assert.match(t, /敏捷力：6（基礎1＋P5）/);
  assert.match(t, /隠密：判定数9（敏捷力・Lv3）・補正\+1/); // 作成時2＋成長1
  assert.match(t, /〈銘刀〉敏捷力・刀術・判定数7・基準値→ダメージ 牽制3→10・通常4→15・渾身5→20/);
  assert.match(t, /《燕返し》.*：一行目 二行目/);
  assert.match(t, /1回目　2026-12-19　第1話：FP2\/3・生命力\+3・隠密・獲得ランク3/);
});
