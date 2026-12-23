// 実行：node --test test/
// スプレッドシートの値（reference/キャラシ_値.csv）と見本（reference/PCデータ_見本.json）に、計算結果が一致するか確かめる。
// 参考ファイル（reference/）は公開しないので、リポジトリには入っていない。ないときは、このファイルのテストを省略する
if (!require('fs').existsSync(require('path').join(__dirname, '..', 'reference', 'キャラシ_値.csv'))) {
  require('node:test')('参考ファイル（reference/）がないので省略（手元に置けば動きます）', { skip: true }, () => {});
  return;
}
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const D = require('../js/data.js');
const { calc, newSheet, artLevel, comboRow } = require('../js/calc.js');
const { importSheets, parseGrid, blockReader } = require('../js/sheet-import.js');

const ref = f => fs.readFileSync(path.join(__dirname, '..', 'reference', f), 'utf8');
const csv = ref('キャラシ_値.csv');
const grid = parseGrid(csv);
const pcs = importSheets(csv);
const sample = JSON.parse(ref('PCデータ_見本.json'));

// 意図してスプレッドシートと変えたところ：水泳はシートの式だと敏捷力を見ていたが、正しくは強靭力（GM確認済み）
const INTENDED_DIFF = new Set(['水泳']);

test('3人分のPCを読み取れる', () => {
  assert.deepEqual(pcs.map(p => p.sheet.name), ['アティク/Atik', 'アードゥ/Adox', 'アマル/Amal']);
});

for (const { offset, sheet } of pcs) {
  const r = blockReader(grid, offset);
  const out = calc(sheet);
  const label = sheet.name;

  test(`${label}：戦闘能力値・総ランク・能力値Pがシートと一致`, () => {
    assert.equal(out.rankTotal, r.n('M3'), '総ランク');
    assert.equal(out.hp, r.n('T3'), '生命力');
    assert.equal(out.mp, r.n('X3'), '気力');
    assert.equal(out.init, r.n('T6'), 'イニシアチブ');
    assert.equal(out.armor.total, r.n('X6'), '装甲値');
    assert.equal(out.moveBattle, r.n('Z4'), '戦闘移動');
    assert.equal(out.moveFull, r.n('Z6'), '全力移動');
    assert.equal(out.pFree, r.n('D198'), 'フリーポイント');
    assert.equal(out.pUsed, r.n('D199'), '使用');
    assert.equal(out.pLeft, r.n('D200'), '残り');
    assert.equal(out.hpGrow, r.n('I194'), '生命力の成長');
    assert.equal(out.mpGrow, r.n('I195'), '気力の成長');
  });

  test(`${label}：能力値の判定数がシートと一致`, () => {
    D.ABILITIES.forEach((a, i) => assert.equal(out.abilities[a].dice, r.n('H' + (20 + i)), a));
  });

  test(`${label}：術技の合計ランク・レベル・判定数がシートと一致`, () => {
    out.arts.forEach((a, i) => {
      const row = 20 + i;
      assert.equal(a.n, r.s('K' + row));
      assert.equal(a.rank, r.n('Q' + row), a.n + ' 合計ランク');
      assert.equal(a.lv, r.n('S' + row), a.n + ' レベル');
      assert.equal(a.dice, r.n('X' + row), a.n + ' 判定数');
    });
  });

  test(`${label}：一般技能・コネ・戦闘技能の判定数がシートと一致`, () => {
    const sheetDice = {};
    for (let row = 29; row <= 57; row++) {
      [['F', 'K'], ['T', 'Y']].forEach(([cn, cd]) => {
        const nm = r.s(cn + row).replace(/[\u3000\s]+/g, ' ').trim();
        if (nm) sheetDice[nm] = r.s(cd + row) === '' || r.s(cd + row) === '-' ? null : r.n(cd + row);
      });
    }
    const all = [...out.skills, ...out.connections, ...out.combat];
    assert.equal(all.length, 29 + 3 + 5);
    for (const s of all) {
      assert.ok(s.n in sheetDice, s.n + ' がシートにない');
      if (INTENDED_DIFF.has(s.n)) continue;
      assert.equal(s.dice, sheetDice[s.n], s.n);
    }
  });

  test(`${label}：見本JSONの値とも一致`, () => {
    const p = sample.find(x => x.name === sheet.name);
    assert.ok(p);
    assert.equal(out.hp, p.hp); assert.equal(out.mp, p.mp); assert.equal(out.init, p.init);
    assert.equal(out.armor.total, p.armor); assert.equal(out.rankTotal, p.rank);
    p.abilities.forEach(a => assert.equal(out.abilities[a.n].dice, a.dice, a.n));
    p.arts.forEach(a => { const o = out.arts.find(x => x.n === a.n); assert.equal(o.rank, a.rank); assert.equal(o.lv, a.lv); assert.equal(o.dice, a.dice); });
    const all = [...out.skills, ...out.connections, ...out.combat];
    [...p.skills, ...p.combat].forEach(s => {
      if (INTENDED_DIFF.has(s.n)) return;
      const o = all.find(x => x.n === s.n); assert.ok(o, s.n);
      assert.equal(o.dice, s.dice, s.n);
      assert.equal(o.mod, s.mod, s.n + ' 補正');
    });
    assert.equal(sheet.spells.length, p.spells.length, '闘技/魔術の数');
    assert.equal(sheet.weapons.length, p.weapons.length, '武器の数');
  });

  test(`${label}：水泳は強靭力で計算する`, () => {
    const s = out.skills.find(x => x.n === '水泳');
    assert.equal(s.ab, '強靭力');
    assert.equal(s.dice, out.abilities['強靭力'].dice + sheet.skills['水泳'].lv);
  });
}

test('術技レベル：合計ランクの区切り', () => {
  const cases = [[0, 0], [1, 1], [5, 1], [6, 2], [8, 2], [9, 3], [15, 3], [23, 3], [24, 4], [34, 4], [35, 5], [49, 5], [50, 6], [69, 6], [70, 7], [89, 7], [90, 8], [150, 8]];
  cases.forEach(([rank, lv]) => assert.equal(artLevel(rank), lv, `ランク${rank}`));
});

test('重い鎧：敏捷力−2がイニシアチブ・移動・技能まで反映され、戦闘移動は−10', () => {
  const s = newSheet();
  s.race = '人間';
  s.abilities['敏捷力'].p = 4; // 敏捷 5
  s.skills['隠密'].lv = 1;
  s.armor = { name: '鎖帷子', other: 0, penalty: true, shield: '' };
  const o = calc(s);
  assert.equal(o.abilities['敏捷力'].dice, 3);
  assert.equal(o.init, 3 * 2 + 1);
  assert.equal(o.moveFull, 3 * 30 + 50);
  assert.equal(o.moveBattle, 3 * 5 - 10);
  assert.equal(o.skills.find(x => x.n === '隠密').dice, 4);
  assert.equal(o.armor.total, 5 + 1);
  s.armor.penalty = false;
  assert.equal(calc(s).abilities['敏捷力'].dice, 5);
});

test('盾：避けの基本に修正が足される', () => {
  const s = newSheet(); s.race = '人間'; s.armor.shield = '大型盾';
  const o = calc(s);
  assert.equal(o.combat.find(x => x.n === '避け 基準③').dice, 1 + 2);
  assert.equal(o.combat.find(x => x.n === '防御 基準③').dice, 1);
});

test('種族が未選択なら計算値は空（シートの「-」）', () => {
  const o = calc(newSheet());
  assert.equal(o.hp, null); assert.equal(o.mp, null); assert.equal(o.pLeft, null);
  assert.equal(o.skills[0].dice, null);
});

test('気力の「魔具などの補正」（アティクの〈錬身〉×6＝12）', () => {
  const atik = pcs[0].sheet;
  assert.equal(atik.mp.item, 12);
});

test('連撃表：達成数ごとの増加値・チット・ダメージ修正', () => {
  assert.deepEqual(comboRow(2), { inc: null, chit: 1, dmg: 0 });
  assert.deepEqual(comboRow(3), { inc: 1, chit: 1, dmg: 0 });
  assert.deepEqual(comboRow(7), { inc: 3, chit: 2, dmg: 0 });
  assert.deepEqual(comboRow(17), { inc: 7, chit: 3, dmg: 0 });
  assert.deepEqual(comboRow(25), { inc: 7, chit: 5, dmg: 0 });
  assert.deepEqual(comboRow(25, {}, 5), { inc: 7, chit: 5, dmg: 15 });
  assert.deepEqual(comboRow(20, {}, 5).dmg, 5);
  assert.deepEqual(comboRow(17, { inc: 1 }).inc, 8); // アードゥ：増加値補正+1で上限8
});

test('所持金：収支の記録の合計。新しいキャラシは初期1000Di', () => {
  const s = newSheet();
  assert.deepEqual(s.ledger, [{ kind: 'in', amount: 1000, note: '初期' }]);
  assert.equal(calc(s).money, 1000);
  s.ledger.push({ kind: 'out', amount: 300, note: '〈抗魔〉購入' }, { kind: 'in', amount: 5000, note: 'セッション報酬' });
  assert.equal(calc(s).money, 5700);
});

test('所持金：スプレッドシートから移したPCは、初期1000＋差額で今の所持金と同じになる', () => {
  const expect = { 'アティク/Atik': 2500, 'アードゥ/Adox': 40700, 'アマル/Amal': 5400 };
  for (const { sheet } of pcs) {
    assert.equal(sheet.ledger[0].amount, 1000);
    assert.equal(sheet.ledger[0].note, '初期');
    assert.equal(calc(sheet).money, expect[sheet.name], sheet.name);
  }
});

// ---- 成長
const C2 = require('../js/calc.js');

test('成長：今いる3人は、技能のレベルが「作成時＋成長の記録の回数」に分かれ、判定数は変わらない', () => {
  const atik = pcs[0].sheet, r = calc(atik);
  const sk = n => [...r.skills, ...r.combat].find(x => x.n === n);
  assert.deepEqual([sk('賭博').lvBase, sk('賭博').lvGrow, sk('賭博').lv], [1, 3, 4]);
  assert.deepEqual([sk('自我').lvBase, sk('自我').lvGrow], [0, 2]);
  assert.deepEqual([sk('精神抵抗').lvBase, sk('精神抵抗').lvGrow, sk('精神抵抗').lv], [1, 3, 4]); // 作成時に精神抵抗+1
  assert.deepEqual([sk('避け 基準③').lvBase, sk('避け 基準③').lvGrow], [1, 3]);               // 作成時に防御か避け+1
  assert.equal(atik.version, 2);
});

test('成長：移したキャラシの成長の記録は、使った分（5）が入手FPになり、ルール違反にならない', () => {
  for (const { sheet } of pcs) {
    calc(sheet).growthUse.forEach((u, i) => { assert.equal(u.fp, 5, `${sheet.name} ${i + 1}回目`); assert.deepEqual(u.errs, []); assert.equal(u.left, 0); });
  }
});

test('成長：記録に技能を書くとレベルが上がり、堕落リセットの回も成長して、総ランク成長が1回分減る', () => {
  const s = newSheet(); s.race = '人間'; s.skills['隠密'].lv = 1;
  s.growth.push({ fp: 3, hp: 1, mp: 0, skill: '隠密', combat: '避け', reset: false });
  s.arts = [{ n: '風術', ab: '敏捷力' }]; s.spells = [{ n: 'a', art: '風術', rank: 25 }];
  let r = calc(s);
  assert.equal(r.skills.find(x => x.n === '隠密').lv, 2);
  assert.equal(r.combat.find(x => x.n === '避け 基準③').lv, 1);
  assert.equal(r.hpGrow, 3);
  assert.equal(r.rankGrowthDue, 2);
  assert.deepEqual(r.growthUse[0], { reset: false, fp: 3, used: 3, left: 0, errs: [] });
  s.growth[0].reset = true; r = calc(s);
  assert.equal(r.skills.find(x => x.n === '隠密').lv, 2);
  assert.equal(r.hpGrow, 3);
  assert.equal(r.growthUse[0].reset, true);
  assert.equal(r.rankGrowthDue, 1);
  assert.equal(r.rankGrowthCut, 1);
});

test('成長：上限を超えた割り振りを知らせる（生命力・気力は2まで、FPが足りない）', () => {
  assert.deepEqual(C2.growthUse({ fp: 3, hp: 3, mp: 0, skill: '', combat: '' }).errs, ['生命力は2まで']);
  assert.deepEqual(C2.growthUse({ fp: 3, hp: 2, mp: 2, skill: '剛力', combat: '' }).errs, ['FPが2足りません']);
  assert.deepEqual(C2.growthUse({ fp: 5, hp: 2, mp: 1, skill: '剛力', combat: '先制' }).errs, []);
});

test('総ランク成長：生命力・気力・イニシアチブが足され、能力値はランク40以上の回だけ', () => {
  const s = newSheet(); s.race = '人間';
  const before = calc(s);
  s.rankGrowth.push({ rank: 10, hp: 5, mp: 3, init: 1, ab1: '筋力', ab2: '', note: '' }, { rank: 30, hp: 0, mp: 0, init: 0, ab1: '筋力', ab2: '', note: '' }, { rank: 40, hp: 0, mp: 0, init: 0, ab1: '敏捷力', ab2: '敏捷力', note: '' });
  const r = calc(s);
  assert.equal(r.hp - before.hp, 5);
  assert.equal(r.mp - before.mp, 3);
  assert.equal(r.abilities['筋力'].dice, before.abilities['筋力'].dice, 'ランク10・30の能力値成長は入らない（40から）');
  assert.equal(r.abilities['敏捷力'].dice, before.abilities['敏捷力'].dice + 2);
  assert.equal(r.init - before.init, 1 + 4, 'イニシアチブ＋1、敏捷力+2で×2');
});

test('自分で足す一般技能（コネなど）・所属：新しいキャラシは0行から（「一般技能を足す」で増やす）', () => {
  const s = newSheet();
  assert.deepEqual(s.connections, []);
  assert.equal(s.affiliation, '');
  s.race = '人間'; s.connections.push({ n: 'ｺﾈ:月夜の館', ab: '精神力', lv: 2, mod: '' });
  assert.equal(calc(s).connections[0].dice, 1 + 2);
});
