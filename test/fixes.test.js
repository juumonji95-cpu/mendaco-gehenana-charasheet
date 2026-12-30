// 細かい使いにくさの直し：能力値Pのマイナス、レーダーの数、ココフォリアの変数名のぶつかり、コマの形
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calc.js');
const R = require('../js/roll.js');
const RADAR = require('../js/radar.js');

test('能力値のPのマイナスは0として数える（未使用Pが増えない）', () => {
  const s = C.newSheet(); s.race = '人間'; s.abilities['感覚'].p = -2; s.abilities['筋力'].p = 3;
  const r = C.calc(s);
  assert.equal(r.pUsed, 3);
  assert.equal(r.pLeft, 14 - 3);
  assert.equal(r.abilities['感覚'].dice, 1);
});

test('レーダーは判定数がマイナスでも、その数を書く（形は中心で止める）', () => {
  const svg = RADAR.svg([{ label: '筋力', v: 3 }, { label: '感覚', v: -1 }, { label: '知力', v: 2 }], { id: 't' });
  assert.match(svg, />-1<\/tspan>/);
  assert.match(svg, /感覚-1/);
});

test('同じ名前で判定数がちがう武器・コネは、ココフォリアの変数名を分ける', () => {
  const s = C.newSheet(); s.race = '人間';
  s.weapons = [{ n: 'ナイフ', ab: '筋力', dice: 3, tg: [3, 4, 5], dm: [1, 2, 3] }, { n: 'ナイフ', ab: '筋力', dice: 5, tg: [3, 4, 5], dm: [1, 2, 3] }];
  s.connections[0] = { n: '筋力', ab: '知力', lv: 2, mod: '' };
  const k = R.koma(s), P = Object.fromEntries(k.data.params.map(x => [x.label, x.value]));
  assert.equal(P['ナイフ'], '3'); assert.equal(P['ナイフ2'], '5');
  assert.equal(P['筋力'], '1'); assert.equal(P['筋力2'], '3');
  assert.match(k.data.commands, /\(\{ナイフ2\}\+0\)GA3\+0 〈ナイフ〉/);
  // パレットの {変数} は、すべてステータスかパラメータにある
  const names = new Set([...k.data.status.map(x => x.label), ...k.data.params.map(x => x.label)]);
  [...k.data.commands.matchAll(/\{([^}]+)\}/g)].forEach(m => assert.ok(names.has(m[1]), m[1]));
});

test('コマはココフォリアの Clipboard API の形（kind:character、数と文字の型）', () => {
  const s = C.newSheet(); s.name = 'テスト'; s.race = '天使';
  const k = R.koma(s);
  assert.equal(k.kind, 'character');
  assert.equal(typeof k.data.name, 'string'); assert.equal(typeof k.data.memo, 'string'); assert.equal(typeof k.data.commands, 'string');
  assert.equal(typeof k.data.initiative, 'number');
  k.data.status.forEach(x => { assert.equal(typeof x.label, 'string'); assert.equal(typeof x.value, 'number'); assert.equal(typeof x.max, 'number'); });
  k.data.params.forEach(x => { assert.equal(typeof x.label, 'string'); assert.equal(typeof x.value, 'string'); });
});

test('コマのステータスに堕落Pが「今の数／上限」で入る（半妖霊は上限5）', () => {
  const corr = s => R.koma(s).data.status.find(x => x.label === '堕落P');
  const s = C.newSheet(); s.race = '人間';
  assert.deepEqual(corr(s), { label: '堕落P', value: 0, max: 6 });
  s.corruption = [true, true, false, false, false, false];
  assert.deepEqual(corr(s), { label: '堕落P', value: 2, max: 6 });
  s.race = '半妖霊'; s.corruption = [true, true, true, true, true, true];
  assert.deepEqual(corr(s), { label: '堕落P', value: 5, max: 5 });
  assert.deepEqual(corr(C.newSheet()), { label: '堕落P', value: 0, max: 6 }); // 種族を選ぶ前
});

test('能力値は基礎＋Pが5まで：Pの上限は5−基礎。超えたデータは書きかえず abOver で知らせる', () => {
  const D = require('../js/data.js');
  assert.equal(D.ABILITY_CAP, 5);
  const s = C.newSheet(); s.race = '獣人(有翼種)'; // 敏捷力の基礎は4
  let r = C.calc(s);
  assert.equal(r.abilities['敏捷力'].pMax, 1);
  assert.equal(r.abilities['筋力'].pMax, 3);
  assert.deepEqual(r.abOver, []);
  s.abilities['敏捷力'].p = 2; // 基礎4＋P2＝6
  r = C.calc(s);
  assert.deepEqual(r.abOver, ['敏捷力']);
  assert.equal(r.abilities['敏捷力'].over, 1);
  assert.equal(s.abilities['敏捷力'].p, 2); // 計算で勝手に書きかえない
  assert.equal(r.abilities['敏捷力'].dice, 6);
});

test('判定数がマイナスなら0個で振る：コマンドは 0G4、コマの変数は0、増加はマイナスに足してから', () => {
  const s = C.newSheet(); s.race = '人間'; s.armor.penalty = true; // 敏捷力 1−2＝−1
  s.skills['隠密'].lv = 0; s.skills['軽業'].lv = 0;
  s.connections.push({ n: '逃げ足', ab: '敏捷力', lv: 0, mod: '' });
  s.weapons = [{ n: '短剣', ab: '-', dice: -1, tg: [3, 4, 5], dm: [1, 2, 3] }];
  const r = C.calc(s);
  assert.equal(r.abilities['敏捷力'].dice, -1);
  const L = R.checks(s, r), agi = L.find(c => c.k === 'a:敏捷力');
  assert.equal(R.command(agi, { kind: 'G', t: 4 }), '0G4 【敏捷力】');
  assert.equal(R.command(agi, { kind: 'G', t: 4, x: 3 }), '2G4 【敏捷力】');
  const ga = Object.assign({}, agi, { kind: 'GA', br: ['〈', '〉'], n: 'テスト' });
  assert.equal(R.command(ga, { kind: 'GA', t: 3 }), '0GA3 〈テスト〉');
  assert.equal(R.command(ga, { kind: 'GA', t: 3, x: 2 }), '1GA3 〈テスト〉');
  assert.equal(R.varCommand(ga, { kind: 'GA', t: 3, x: 2 }), '({敏捷力}+1)GA3+0 〈テスト〉');
  const k = R.koma(s), P = Object.fromEntries(k.data.params.map(x => [x.label, x.value]));
  assert.equal(P['逃げ足'], '0');
  assert.doesNotMatch(k.data.commands, /-\d+G/);
  // ふつうの判定数は今までどおり
  const str = L.find(c => c.k === 'a:筋力');
  assert.equal(R.command(str, { kind: 'G', t: 4 }), '1G4 【筋力】');
  assert.equal(R.command(Object.assign({}, str, { kind: 'GA' }), { kind: 'GA', t: 3, x: 2 }), '(1+2)GA3 【筋力】');
});

test('イニシアチブの「魔具など」も合計に入る（古いデータは0として読む）', () => {
  const ST = require('../js/store.js');
  const s = C.newSheet(); s.race = '人間';
  const base = C.calc(s).init;
  s.init.item = 2; s.init.other = 1;
  assert.equal(C.calc(s).init, base + 3);
  const old = ST.normalize({ race: '人間', version: 2, init: { grow: 0, other: 0 } });
  assert.equal(old.init.item, 0);
  assert.equal(C.calc(old).init, base);
});

test('堕落Pは左から順にだけ埋まる', () => {
  const S = require('../js/store.js');
  const F = Array(6).fill(false);
  const t = n => F.map((_, k) => k < n);
  assert.deepEqual(C.corruptionAfterClick(F, 3, true, 6), t(4));     // 4つ目を押すと1〜4が埋まる
  assert.deepEqual(C.corruptionAfterClick(t(4), 3, false, 6), t(3)); // いちばん右を押すとその1つだけ外れる
  assert.deepEqual(C.corruptionAfterClick(t(4), 1, false, 6), t(2)); // 真ん中を押すとそこより右が外れる
  assert.deepEqual(C.corruptionAfterClick(t(2), 5, true, 5), t(5));  // 半妖霊（5つ）では6つ目まで埋めない
  const old = C.newSheet(); old.corruption = [false, true, false, true, false, false];
  assert.deepEqual(S.normalize(old).corruption, t(2));                 // 飛び飛びの古いデータは左に詰める
});

test('闘技・魔術は「チャットパレットに表示」を外すとパレットに出ない（前のデータは出る）', () => {
  const s = C.newSheet(); s.name = 'テスト'; s.race = '人間';
  s.arts = [{ n: '刀術', ab: '筋力', mod: '' }];
  s.spells = [{ n: '一閃', art: '刀術', when: '標準', rank: 1, cost: '気力2', eff: '' }, { n: '影縫い', art: '刀術', when: '標準', rank: 1, eff: '', pal: false }];
  const pal = R.palette(s);
  assert.ok(pal.includes('《一閃》'), 'pal がない前のデータは出す');
  assert.ok(!pal.includes('《影縫い》'), 'pal:false は出さない');
});

test('武器は「チャットパレットに表示」を外すとパレットに出ない（前のデータは出る。判定とコマの変数には残る）', async () => {
  const ST = require('../js/store.js');
  const s = C.newSheet(); s.name = 'テスト'; s.race = '人間';
  const w = (n, dice, o) => Object.assign({ n, ab: '', art: '', dice, tg: [3, 4, 5], dm: [1, 2, 3], type: '', note: '' }, o);
  s.weapons = [w('三日月刀', 5), w('短剣', 4, { pal: false })];
  const pal = R.palette(s);
  assert.equal(pal.split('\n').filter(l => l.includes('〈三日月刀〉')).length, 3, 'pal がない前のデータは出す');
  assert.ok(!pal.includes('短剣'), 'pal:false は出さない');
  assert.ok(R.checks(s).some(c => c.n === '短剣'), '判定ビルダーには残る');
  const koma = R.koma(s).data;
  assert.ok(koma.params.some(p => p.label === '短剣'), 'コマの変数には残る');
  assert.equal(koma.commands, pal);
  s.weapons[0].pal = false;
  assert.ok(!R.palette(s).includes('■武器'), '全部外したら見出しも出さない');
  const back = await ST.decode(await ST.encode(s));
  assert.deepEqual(back.weapons.map(x => x.pal), [false, false], 'キャラシコードで渡しても残る');
});

test('武器の命中補正は、その武器のチャットパレットの修正に入る（前のデータは +0 のまま。コードで渡しても残る）', async () => {
  const ST = require('../js/store.js');
  const s = C.newSheet(); s.name = 'テスト'; s.race = '人間';
  const w = (n, o) => Object.assign({ n, ab: '', art: '', dice: 5, tg: [3, 4, 5], dm: [1, 2, 3], type: '', note: '' }, o);
  s.weapons = [w('三日月刀', { mod: '+1' }), w('短剣', { mod: '-2' }), w('槍')];
  const lines = n => R.palette(s).split('\n').filter(l => l.includes(`〈${n}〉`)).map(l => l.split(' ')[0]);
  assert.deepEqual(lines('三日月刀'), ['({三日月刀}+0)GA3+1', '({三日月刀}+0)GA4+1', '({三日月刀}+0)GA5+1']);
  assert.deepEqual(lines('短剣'), ['({短剣}+0)GA3-2', '({短剣}+0)GA4-2', '({短剣}+0)GA5-2']);
  assert.deepEqual(lines('槍'), ['({槍}+0)GA3+0', '({槍}+0)GA4+0', '({槍}+0)GA5+0'], 'mod がない前のデータは今までどおり');
  const koma = R.koma(s).data;
  assert.equal(koma.commands, R.palette(s), 'コマにも同じパレットが入る');
  assert.equal(koma.params.find(p => p.label === '三日月刀').value, '5', '判定数には足さない');
  const back = await ST.decode(await ST.encode(s));
  assert.deepEqual(back.weapons.map(x => x.mod), ['+1', '-2', undefined], 'キャラシコードで渡しても残る');
  assert.equal(R.palette(back), R.palette(s));
});

test('コマのキャラクターメモにPC名・PL名・種族・性別・年齢・所属紫杯連・信条が入る', () => {
  const s = C.newSheet(); Object.assign(s, { name: 'ルゥ', pl: 'めんだこ', race: '人間', sex: '女', age: '20', affiliation: '白杯連' });
  s.creeds = [{ n: '仲間', v: '肯定' }, { n: '', v: '肯定' }];
  const m = R.koma(s).data.memo;
  ['PC名：ルゥ', 'PL名：めんだこ', '種族：人間', '性別：女', '年齢：20', '所属紫杯連：白杯連', '信条：仲間（肯定）'].forEach(t => assert.ok(m.includes(t), t));
  const e = R.koma(C.newSheet()).data.memo;
  assert.ok(e.includes('性別：-') && e.includes('信条：-'), '空の欄は「-」');
  const lines = m.split('\n');
  assert.equal(lines[0], 'PC名：ルゥ　PL名：めんだこ');
  assert.equal(lines[1], '種族：人間　性別：女　年齢：20　所属紫杯連：白杯連');
  assert.equal(lines[2], '信条：仲間（肯定）');
  assert.ok(!m.includes('総ランク'), '総ランクは入れない');
  s.armor = Object.assign(s.armor || {}, { name: '革鎧' });
  const g = R.koma(s).data.memo;
  assert.equal(g.split('\n').length, 3, 'メモは3行だけ');
  assert.ok(!g.includes('防具'), '防具の行は入れない');
});
