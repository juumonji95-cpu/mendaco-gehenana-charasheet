// 判定ビルダー・ココフォリア出力のテスト。判定ツール現行版の関数をそのまま取り出して、同じ結果になるか比べる。
// 参考ファイル（reference/）は公開しないので、リポジトリには入っていない。ないときは、このファイルのテストを省略する
if (!require('fs').existsSync(require('path').join(__dirname, '..', 'reference', 'キャラシ_値.csv'))) {
  require('node:test')('参考ファイル（reference/）がないので省略（手元に置けば動きます）', { skip: true }, () => {});
  return;
}
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = require('../js/roll.js');
const { importSheets } = require('../js/sheet-import.js');

const ref = f => fs.readFileSync(path.join(__dirname, '..', 'reference', f), 'utf8');
const pcs = importSheets(ref('キャラシ_値.csv')).map(p => p.sheet);
const sample = JSON.parse(ref('PCデータ_見本.json'));

// 現行版の「判定の一覧」〜「コマ」の部分を取り出して動かす
const html = ref('判定ツール_現行版.html');
const src = html.slice(html.indexOf('// ---- 判定の一覧'), html.indexOf('// ---- 表示'));
const OLD = new Function(`
  const short=n=>String(n||'').split('/')[0].trim();
  const ni=v=>{ const n=parseInt(String(v??'').replace(/[^\\d-]/g,''),10); return isNaN(n)?null:n; };
  ${src}
  return {checks, command, varCommand, palette, koma};`)();

// 意図して変えたところ（GM確認済み）
// ・水泳は強靭力 ・術技の補正（アードゥの炎術+1）も反映する
// ・通常判定の目標値は4で固定（現行版は {目標} の変数） ・パレットの1行目の案内文と、最後の {目標} の行はなくした
// ・戦闘判定（GA）は ({判定数}+{増加})GA基準値 の形で、牽制・通常・渾身の行を出す
const known = (pc, line) => /\{水泳\}/.test(line) || (pc === 'アードゥ/Adox' && /《炎術》/.test(line)) || /GA/.test(line) || line.startsWith('◆') || line === '{目標}';
// 現行版の {隠密}G{目標}+{修正}+1 は、新しい形では {隠密}G4+1（増加・修正はツールの数をそのまま書く。0なら +0）
const oldToNew = line => line.replace(/G\{目標\}\+\{修正\}([+-]\d+)?/, (_, m) => 'G4' + (m || '+0')).replace(/G3\+\{修正\}([+-]\d+)?/, (_, m) => 'G3' + (m || '+0'));
// 術技（武器と結びついていなければ通常判定）と、新しく足した「闘技・魔術」の節は、現行版と比べずに下のテストで確かめる
const sectionOf = lines => { let h = ''; return lines.map(l => { if (l.startsWith('■')) h = l; return h; }); };
const skipNew = lines => { const sec = sectionOf(lines); return lines.filter((l, i) => !['■術技', '■闘技・魔術'].includes(sec[i])); };

test('parseMod：修正値の文字を数にする', () => {
  assert.equal(R.parseMod('+1'), 1);
  assert.equal(R.parseMod('+1+2'), 3);
  assert.equal(R.parseMod('-1'), -1);
  assert.equal(R.parseMod('−2'), -2);
  assert.equal(R.parseMod('＋１'), 1);
  assert.equal(R.parseMod(''), 0);
  assert.equal(R.parseMod(null), 0);
});

for (const s of pcs) {
  const old = sample.find(p => p.name === s.name);

  test(`${s.name}：チャットパレットが現行版と同じ（意図した違いを除く）`, () => {
    // 並び順だけは変えた（現行版はシートの左右の列を交互に読んだ順、新しい版は能力値ごと）。中身は同じか比べる
    // 一般技能は、割り振ったもの（レベル・補正・自分で足した技能）だけを出すので、現行版の一般技能の行の一部になる
    // 最後の「■その他（1D6・2D6）」はなくした
    const noOther = lines => { const sec = sectionOf(lines); return lines.filter((l, i) => sec[i] !== '■その他'); };
    const a = noOther(skipNew(R.palette(s).split('\n'))), b = noOther(skipNew(OLD.palette(old).split('\n').map(oldToNew)));
    const sa = a.filter(l => !known(s.name, l)), sb = b.filter(l => !known(s.name, l)), secB = sectionOf(b);
    sa.forEach(l => assert.ok(sb.includes(l), `現行版にない行：${l}`));
    sb.forEach(l => assert.ok(sa.includes(l) || secB[b.indexOf(l)] === '■一般技能', `一般技能以外の行が消えた：${l}`));
    // ふつうのままの一般技能はパレットに出さない。割り振ったものは出す
    const pal = R.palette(s);
    R.checks(s).filter(c => c.g === '一般技能').forEach(c => assert.equal(pal.includes(`《${c.n}》`), R.varied(c), c.n));
    assert.ok(!pal.includes('1D6') && !pal.includes('■その他'));
    // 見出し（■）の順番は同じ（闘技・魔術は術技の下に並べるので見出しはない。■その他はなくした）
    assert.deepEqual(pal.split('\n').filter(l => l.startsWith('■')), OLD.palette(old).split('\n').filter(l => l.startsWith('■') && l !== '■その他'));
  });

  test(`${s.name}：コマ（ステータス・変数・イニシアチブ・メモ）が現行版と同じ`, () => {
    const a = R.koma(s).data, b = OLD.koma(old).data;
    assert.equal(a.name, b.name);
    assert.equal(a.initiative, b.initiative);
    assert.deepEqual(a.status.filter(x => x.label !== '堕落P'), b.status); // 堕落Pは現行版のあとに足したもの
    const pa = Object.fromEntries(a.params.map(p => [p.label, p.value])), pb = Object.fromEntries(b.params.map(p => [p.label, p.value]));
    // 変数は判定数だけ（目標・修正・増加はコマンドに数で書くので、変数はいらない）
    // ふつうのままの一般技能は能力値の変数で振るので、変数を作らない
    const plain = new Set(R.checks(s).filter(c => !R.varied(c)).map(c => c.v));
    assert.deepEqual(Object.keys(pa).sort(), Object.keys(pb).filter(k => !['目標', '修正'].includes(k) && !plain.has(k)).sort(), '変数の名前');
    for (const k of Object.keys(pa)) if (k !== '水泳') assert.equal(pa[k], pb[k], k);
    // キャラクターメモは現行版から形を変えた（PR#29〜#39）：3行で、1行目 PC名・PL名、2行目 種族・性別・年齢・所属紫杯連、3行目 信条。
    // 総ランクと防具の行は入れない。信条の行は現行版と同じ
    const lines = a.memo.split('\n');
    assert.equal(lines.length, 3, 'メモは3行');
    assert.match(lines[0], /^PC名：.+　PL名：.+$/);
    assert.match(lines[1], /^種族：.+　性別：.+　年齢：.+　所属紫杯連：.+$/);
    assert.equal(lines[2], b.memo.split('\n').find(l => l.startsWith('信条：')), '信条の行');
    assert.doesNotMatch(a.memo, /総ランク|防具/);
    assert.ok(lines[0].includes(String(s.name).split('/')[0].trim()) && lines[0].includes(s.pl), 'PC名とPL名');
  });

  test(`${s.name}：判定コマンドが現行版と同じ`, () => {
    const na = R.checks(s), nb = OLD.checks(old);
    for (const c of nb) {
      if (c.n === '水泳' || (s.name === 'アードゥ/Adox' && c.n === '炎術')) continue;
      const n = na.find(x => x.g === c.g && x.n === c.n); assert.ok(n, c.n);
      // 通常判定のコマンドは現行版と同じ（目標値4のとき）。戦闘判定は形を変えたので下のテストで確かめる
      for (const o of [{ kind: 'G', t: 4, x: 0, m: 0 }, { kind: 'G', t: 4, x: 2, m: -1 }, { kind: 'G', t: 4, x: -20, m: 3 }])
        // 現行版はダイスを最低1個にしていたが、今は判定数がマイナスなら0個で振る（0G4）
        { const exp = OLD.command(c, o); assert.equal(R.command(n, o), n.dice + o.x <= 0 ? exp.replace(/^1G/, '0G') : exp, `${c.n} ${JSON.stringify(o)}`); }
      if (c.kind === 'G') assert.equal(R.varCommand(n, { kind: 'G' }), oldToNew(OLD.varCommand(c, { kind: 'G' })).replace(/^\{[^}]+\}/, `{${R.varOf(n)}}`));
    }
  });
}

test('コマンドの形：防御・避けは目標値3で固定、補正は修正値に足す、ダイスがマイナスなら0個', () => {
  const L = R.checks(pcs[0]);
  const def = L.find(c => c.n === '防御');
  assert.equal(R.command(def, { kind: 'G', t: 5, x: 0, m: 0 }), '2G3 《防御》');
  const mech = L.find(c => c.n === '機械工作');
  assert.equal(R.command(mech, { kind: 'G', t: 4, x: 0, m: 0 }), '5G4+1 《機械工作》');
  assert.equal(R.command(mech, { kind: 'G', t: 4, x: 0, m: -3 }), '5G4-2 《機械工作》');
  assert.equal(R.command(mech, { kind: 'G', t: 4, x: -99, m: -1 }), '0G4 《機械工作》');
  const wind = L.find(c => c.n === '風術');
  assert.equal(wind.kind, 'G', '武器と結びついていない術技は通常判定');
  assert.equal(R.command(wind, { kind: wind.kind, t: 4 }), '9G4 《風術》');
  assert.equal(R.command(wind, { kind: 'GA', t: 3 }), '(9+0)GA3 《風術》');
  assert.equal(R.command(wind, { kind: 'GA', t: 4, x: 2 }), '(9+2)GA4 《風術》');
  assert.equal(R.command(wind, { kind: 'GA', t: 5, x: -1, m: 1 }), '(9-1)GA5+1 《風術》');
  const adox = R.checks(pcs[1]).find(c => c.n === '炎術');
  assert.equal(R.command(adox, { kind: 'GA', t: 3 }), '(9+0)GA3+1 《炎術》');
});

test('武器：牽制・通常・渾身ごとにパレットの行ができる（基準値とダメージは武器欄から）', () => {
  const pal = R.palette(pcs[2]);
  assert.ok(pal.includes('({銘刀（2段階）}+0)GA3+0 〈銘刀（2段階）〉牽制（基準値3）／ダメージ9'));
  assert.ok(pal.includes('({銘刀（2段階）}+0)GA4+0 〈銘刀（2段階）〉通常（基準値4）／ダメージ11'));
  assert.ok(pal.includes('({銘刀（2段階）}+0)GA5+0 〈銘刀（2段階）〉渾身（基準値5）／ダメージ15'));
  assert.ok(pal.includes('{刀術}G4+0 《刀術》'), '武器と結びついていない術技は通常判定');
  assert.ok(!pal.includes('《隠密》'), '割り振っていない一般技能（アマルの隠密）はパレットに出さない');
  assert.ok(pal.includes('{剛力}G4+0 《剛力》'), 'レベルのある一般技能は出す');
  assert.ok(pal.includes('{避け}G3+0 《避け》'));
});

test('目標値と基準値：通常判定は4で固定、防御・避けは3、戦闘判定は牽制から', () => {
  const L = R.checks(pcs[2]);
  const hide = L.find(c => c.n === '隠密'), dodge = L.find(c => c.n === '避け'), art = L.find(c => c.n === '刀術'), wp = L.find(c => c.g === '武器');
  assert.deepEqual(R.targetsFor(hide, 'G').map(x => x.t), [4]);
  assert.equal(R.defaultTarget(hide, 'G'), 4);
  assert.equal(R.defaultTarget(dodge, 'G'), 3);
  assert.deepEqual(R.targetsFor(dodge, 'GA').map(x => x.t), [3]);
  assert.deepEqual(R.targetsFor(wp, 'GA').map(x => `${x.name}${x.t}:${x.dm}`), ['牽制3:9', '通常4:11', '渾身5:15']);
  assert.equal(R.defaultTarget(wp, 'GA'), 3, '初めは牽制');
  // 武器がない術技は 3/4/5
  assert.deepEqual(R.targetsFor(art, 'GA').map(x => x.name + x.t), ['牽制3', '通常4', '渾身5']);
  assert.equal(art.via, '');
});

test('武器ごとの基準値：武器欄の値がそのまま判定に出る／対応術技を選んだ武器の基準値を術技でも使う', () => {
  const s = JSON.parse(JSON.stringify(pcs[2]));
  s.weapons[0].tg = [2, 4, 6]; s.weapons[0].dm = [7, 12, 20]; s.weapons[0].art = '刀術';
  const L = R.checks(s);
  const wp = L.find(c => c.g === '武器' && c.n.startsWith('銘刀')), art = L.find(c => c.n === '刀術');
  assert.deepEqual(R.targetsFor(wp, 'GA').map(x => `${x.name}${x.t}:${x.dm}`), ['牽制2:7', '通常4:12', '渾身6:20']);
  assert.deepEqual(R.targetsFor(art, 'GA').map(x => `${x.name}${x.t}:${x.dm}`), ['牽制2:7', '通常4:12', '渾身6:20']);
  assert.equal(art.via, '銘刀（2段階）');
  assert.equal(R.defaultTarget(art, 'GA'), 2);
  assert.equal(R.command(wp, { kind: 'GA', t: 6, x: 3 }), '(8+3)GA6 〈銘刀（2段階）〉');
  assert.ok(R.palette(s).includes('{刀術}G4+0 《刀術》'), '術技は通常判定で振る（戦闘判定は武器の行で）');
  assert.ok(R.palette(s).includes('({銘刀（2段階）}+0)GA6+0 〈銘刀（2段階）〉渾身（基準値6）／ダメージ20'));
});

test('術技：いつも通常判定で始まる。武器欄で結びついた武器（基準値つき）があれば、戦闘判定に切りかえたときにその基準値を使う', () => {
  const s = JSON.parse(JSON.stringify(pcs[2]));
  assert.equal(R.checks(s).find(c => c.n === '刀術').kind, 'G');
  s.weapons[0].art = '刀術';
  const c = R.checks(s).find(x => x.n === '刀術');
  assert.equal(c.kind, 'G'); assert.equal(c.via, '銘刀（2段階）');
  s.weapons[0].tg = [null, null, null];
  assert.equal(R.checks(s).find(x => x.n === '刀術').kind, 'G', '基準値が空なら通常判定');
});

test('闘技・魔術：書いたものが判定の一覧に並び、その術技の判定数と判定の種類で振る', () => {
  const L = R.checks(pcs[0]);
  const sp = L.filter(c => c.g === '闘技・魔術');
  assert.equal(sp.length, pcs[0].spells.length);
  const thunder = sp.find(c => c.n === '雷をもたらす風');
  assert.equal(thunder.dice, 9); assert.equal(thunder.kind, 'G'); assert.equal(thunder.art, '風術');
  assert.equal(thunder.spell.cost, '気力：5/9/14/20');
  assert.equal(R.command(thunder, { kind: 'G', t: 4 }), '9G4 《雷をもたらす風》');
  assert.ok(R.palette(pcs[0]).includes('{風術}G4+0 《風術》\n《助け手を貸す風》／標準／気力：5/8/11/14／[碧1]ﾗﾝｸ*2個のダイスを10m内に貸す（一度に2個まで）'), '闘技・魔術は術技の下に、名称・機会・消費・効果だけ');
  // 術技の欄にない術技の闘技・魔術は出さない
  const s = JSON.parse(JSON.stringify(pcs[0])); s.spells[0].art = 'ない術技';
  assert.equal(R.checks(s).filter(c => c.g === '闘技・魔術').length, pcs[0].spells.length - 1);
});

test('連撃表：達成数から、連撃表の補正込みの増加値・チット・ダメージ修正を出す', () => {
  const adox = R.checks(pcs[1]).find(c => c.n === '炎術');
  assert.deepEqual(R.comboFor(adox, 17), { inc: 8, chit: 3, dmg: 0, count: 3, incMod: 1, chitMod: 0, art: '炎術' });
  assert.equal(R.comboFor(adox, 2).inc, null, '達成数2以下は増加なし');
  const amal = R.checks(pcs[2]).find(c => c.n === '魂装術');
  assert.equal(R.comboFor(amal, 7).chit, 3, 'チット補正+1');
  const lv5 = Object.assign({}, adox, { lv: 5 });
  assert.equal(R.comboFor(lv5, 23).dmg, 10);
  const t = R.comboTable(adox);
  assert.deepEqual(t[0], { from: 0, to: 2, inc: null, chit: 1, dmg: 0 });
  assert.equal(t[t.length - 1].to, null);
});

test('変数の形：判定数は変数、増加と修正はツールで決めた数をそのまま書く', () => {
  const L = R.checks(pcs[2]);
  const wp = L.find(c => c.g === '武器'), hide = L.find(c => c.n === '隠密');
  assert.equal(R.varCommand(wp, { kind: 'GA', t: 4, x: 2, m: -1 }), '({銘刀（2段階）}+2)GA4-1 〈銘刀（2段階）〉');
  assert.equal(R.varCommand(wp, { kind: 'GA', t: 3 }), '({銘刀（2段階）}+0)GA3+0 〈銘刀（2段階）〉');
  assert.equal(R.varCommand(hide, { kind: 'G', m: 1 }), '{敏捷力}G4+1 《隠密》', 'ふつうのままの一般技能は能力値の変数');
  const mech = R.checks(pcs[0]).find(c => c.n === '機械工作');
  assert.equal(R.varCommand(mech, { kind: 'G' }), '{機械工作}G4+1 《機械工作》', 'キャラシの補正+1も数で入る');
});

test('武器の判定数：対応能力と対応術技を選ぶと自動（対応能力の判定数＋術技のレベル）', () => {
  const s = JSON.parse(JSON.stringify(pcs[2]));
  const r = require('../js/calc.js').calc(s);
  assert.deepEqual(R.weaponDice(s.weapons[0], r).auto, false, '対応術技がなければ手入力の数');
  s.weapons[0].art = '刀術'; s.weapons[0].dice = 99;
  const w = R.weaponDice(s.weapons[0], require('../js/calc.js').calc(s));
  assert.equal(w.auto, true); assert.equal(w.dice, 5 + 3);
  assert.equal(R.checks(s).find(c => c.g === '武器' && c.n.startsWith('銘刀')).dice, 8);
});
