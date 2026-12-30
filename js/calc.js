// キャラシの自動計算。スプレッドシート「キャラシ」の式と同じ結果を返す。
// 入力（sheet）は newSheet() の形。出力は calc(sheet) の形。
(function (root) {
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.DH_DATA;

  const n = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

  // 収支の記録のはじめ：初期の所持金。money（今の所持金）を渡すと、差額を「これまでの収支」として2行目に入れる
  function startLedger(money) {
    const L = [{ kind: 'in', amount: D.START_MONEY, note: '初期' }];
    const diff = money == null ? 0 : n(money) - D.START_MONEY;
    if (diff) L.push({ kind: diff > 0 ? 'in' : 'out', amount: Math.abs(diff), note: 'これまでの収支（移したときの差額）' });
    return L;
  }
  // 所持金＝収入の合計−支出の合計
  function moneyOf(sheet) {
    if (!Array.isArray(sheet.ledger)) return n(sheet.money); // 古い形（記録がない）
    return sheet.ledger.reduce((t, x) => t + (x.kind === 'out' ? -1 : 1) * Math.abs(n(x.amount)), 0);
  }

  // 新しいキャラシ（入力だけを持つ）
  function newSheet() {
    const ab = {}; D.ABILITIES.forEach(a => { ab[a] = { p: 0, grow: 0, other: 0 }; });
    const skills = {}; D.GENERAL_SKILLS.forEach(s => { skills[s.n] = { lv: 0, mod: '' }; });
    const combat = {}; D.COMBAT_SKILLS.forEach(s => { combat[s.n] = { lv: 0, mod: '' }; });
    return {
      version: 2,                        // 2：技能の lv は「作成時のレベル」（成長の記録の分は自動で足す）
      name: '', pl: '', pcNo: '', race: '', raceAbilities: [], sex: '', age: '', affiliation: '',
      pcColor: '',                       // 自分で選んだPCの色（#rrggbb）。空ならPC番号の色
      portraits: [], portraitIndex: 0,   // 立ち絵 [{id, src（縮めた画像の data URL）}] と、選んでいる1枚。キャラシコードには入れない
      ledger: startLedger(),             // 収支の記録 [{kind:'in'|'out', amount, note}]。所持金はこの合計
      creeds: [{ n: '', v: '肯定' }, { n: '', v: '肯定' }], corruption: [false, false, false, false, false, false],
      memo: '',
      abilities: ab,
      hp: { other: 0, item: 0 },        // 生命力の「その他」と「魔具などの補正」
      mp: { other: 0, item: 0 },        // 気力の「その他」と「魔具などの補正」
      init: { grow: 0, other: 0, item: 0 }, // grow は使わない（総ランク成長から自動）。item は「魔具などの補正」
      growth: [],                        // 成長の記録 [{fp, hp, mp, skill, combat, reset, rank, memo}]
      rankGrowth: [],                    // 総ランク成長 [{rank, hp, mp, init, ab1, ab2, note}]
      skills,                            // 一般技能 {名前: {lv（作成時）, mod}}
      connections: Array.from({ length: D.CONNECTION_ROWS }, () => ({ n: '', ab: '-', lv: 0, mod: '' })), // コネ（名前は自由に書く）
      combat,                            // 戦闘技能 {名前: {lv, mod}}
      arts: [],                          // 術技 [{n, ab, mod}]（ランクは闘技/魔術から集計）
      spells: [],                        // 闘技/魔術 [{n, art, when, rank, area, range, time, cost, eff}]
      weapons: [],                       // 武器 [{n, ab, dice, mod, tg:[3,4,5], dm:[..], type, note}]（判定数は手入力。mod は命中の補正 "+1" など。ない前のデータは補正なし）
      armor: { name: '', other: 0, penalty: false, shield: '' },
      items: [],                         // 魔具 [{at, n, on, eff}]
      beasts: [],                        // 獣甲 [{at, n, kind, eff}]
      goods: [],                         // 所持品 [{n, kind:'術技'|'一般', art, eff, q, once}]
      combos: [],                        // 連撃表 [{art, n, inc, chit, eff}]
    };
  }

  // 成長の記録・技能の名前をそろえる（空白と「基準③」を取る：「避け 基準③」と「避け」を同じに数える）
  const growthKey = name => String(name || '').replace(/[\s\u3000]+/g, '').replace(/基準[①-⑨\d]+$/, '');
  // 成長の記録に出てくる回数（堕落リセットの回も成長する）
  function growthCounts(sheet) {
    const c = {};
    (sheet.growth || []).forEach(g => { [g.skill, g.combat].forEach(x => { const k = growthKey(x); if (k) c[k] = (c[k] || 0) + 1; }); });
    return c;
  }
  // 成長1回分のFPの使い方と、ルールに合っているか
  function growthUse(g) {
    const fp = n(g.fp);
    const used = n(g.hp) + n(g.mp) + (g.skill ? 1 : 0) + (g.combat ? 1 : 0), errs = [];
    if (n(g.hp) > D.GROWTH.hpMax) errs.push(`生命力は${D.GROWTH.hpMax}まで`);
    if (n(g.mp) > D.GROWTH.mpMax) errs.push(`気力は${D.GROWTH.mpMax}まで`);
    if (n(g.hp) < 0 || n(g.mp) < 0) errs.push('マイナスは振れません');
    if (used > fp) errs.push(`FPが${used - fp}足りません`);
    return { reset: !!g.reset, fp, used, left: fp - used, errs };
  }
  // 古い形（version 1：技能の lv が合計）→ 今の形（lv は作成時のレベル）。判定数は変わらない
  function migrateLevels(sheet) {
    const c = growthCounts(sheet);
    const toBase = (name, v) => { if (v) v.lv = Math.max(0, n(v.lv) - (c[growthKey(name)] || 0)); };
    Object.entries(sheet.skills || {}).forEach(([k, v]) => toBase(k, v));
    Object.entries(sheet.combat || {}).forEach(([k, v]) => toBase(k, v));
    (sheet.connections || []).forEach(v => toBase(v.n, v));
    // 能力値・イニシアチブの「成長」は総ランク成長から出すので、手で入れていた分は「その他」へ移す
    D.ABILITIES.forEach(a => { const x = (sheet.abilities || {})[a]; if (x && n(x.grow)) { x.other = n(x.other) + n(x.grow); x.grow = 0; } });
    if (sheet.init && n(sheet.init.grow)) { sheet.init.other = n(sheet.init.other) + n(sheet.init.grow); sheet.init.grow = 0; }
    // 前のキャラシの成長の記録には入手FPがない。実際に使った分（ルールの3より多ければその数）を入手FPとして入れ、記録がルール違反にならないようにする
    (sheet.growth || []).forEach(g => { if (g.reset == null) g.reset = false; if (g.fp == null || g.fp === '') g.fp = Math.max(D.GROWTH.fp, growthUse(Object.assign({}, g, { fp: 0 })).used); });
    if (!Array.isArray(sheet.rankGrowth)) sheet.rankGrowth = [];
    sheet.version = 2;
    return sheet;
  }

  // 合計ランク → 術技レベル
  function artLevel(rank) {
    rank = n(rank);
    for (const row of D.ART_LEVELS) if (rank >= row.rank) return row.lv;
    return 0;
  }

  function calc(sheet) {
    const race = D.RACES[sheet.race] || null;
    const armorData = D.ARMORS[(sheet.armor || {}).name] || null;
    const penalty = !!(sheet.armor && sheet.armor.penalty);

    // 総ランク成長（手で入れた分）：生命力・気力・イニシアチブ、ランク40以上の回は能力値
    const rg = (sheet.rankGrowth || []).map((x, i) => ({ ...x, rank: n(x.rank) || (i + 1) * D.RANK_GROWTH.every }));
    const rankHp = rg.reduce((t, x) => t + n(x.hp), 0), rankMp = rg.reduce((t, x) => t + n(x.mp), 0), rankInit = rg.reduce((t, x) => t + n(x.init), 0);
    const rankAb = a => rg.filter(x => x.rank >= D.RANK_GROWTH.abilityFrom).reduce((t, x) => t + (x.ab1 === a ? 1 : 0) + (x.ab2 === a ? 1 : 0), 0);

    // 能力値
    const abilities = {}; let pUsed = 0;
    D.ABILITIES.forEach((a, i) => {
      const s = (sheet.abilities || {})[a] || {};
      const base = race ? race.base[i] : null;
      const pen = (penalty && a === D.ARMOR_PENALTY.ability) ? D.ARMOR_PENALTY.dice : 0;
      const grow = n(s.grow) + rankAb(a);
      const p = Math.max(0, n(s.p)); // Pはフリーポイントを振る数なので、マイナスは0として数える（マイナスで「未使用」が増えないように）
      pUsed += p;
      // Pの上限：基礎＋Pが ABILITY_CAP（5）まで。前に保存したデータで超えていても数は書きかえず、over で知らせる
      const pMax = race ? Math.max(0, D.ABILITY_CAP - base) : null;
      abilities[a] = { base, p, grow, other: n(s.other), penalty: pen, pMax, over: race ? Math.max(0, p - pMax) : 0,
        dice: race ? base + p + grow + n(s.other) + pen : null };
    });
    const A = a => (abilities[a] ? abilities[a].dice : null);
    const pFree = race ? race.free : null;
    const abOver = D.ABILITIES.filter(a => abilities[a].over > 0); // 基礎＋Pが上限を超えている能力値

    // 成長の記録（振ったポイント×3。堕落リセットの回も成長する）
    const growth = sheet.growth || [];
    const resets = growth.filter(g => g.reset).length; // 堕落リセット1回につき、総ランク成長が1回分減る
    const hpGrow = growth.reduce((t, g) => t + n(g.hp), 0) * D.GROWTH.perPoint;
    const mpGrow = growth.reduce((t, g) => t + n(g.mp), 0) * D.GROWTH.perPoint;
    const counts = growthCounts(sheet);

    const hp = race ? A('筋力') + A('強靭力') * 2 + 20 + hpGrow + rankHp + n(sheet.hp && sheet.hp.other) + n(sheet.hp && sheet.hp.item) : null;
    const mp = race ? A('感覚') + A('精神力') + A('知力') + 10 + mpGrow + rankMp + n(sheet.mp && sheet.mp.other) + n(sheet.mp && sheet.mp.item) : null;
    const init = race ? A('敏捷力') * 2 + A('感覚') + rankInit + n(sheet.init && sheet.init.grow) + n(sheet.init && sheet.init.other) + n(sheet.init && sheet.init.item) : null;
    const moveFull = race ? A('敏捷力') * 30 + 50 : null;
    const moveBattle = race ? A('敏捷力') * 5 + (penalty ? D.ARMOR_PENALTY.move : 0) : null;

    // 装甲値・盾
    const armorDef = armorData ? armorData.def : 0;
    const armorHalf = race ? Math.ceil(A('強靭力') / 2) : 0;
    const armorOther = n(sheet.armor && sheet.armor.other);
    const shieldBonus = D.SHIELDS[(sheet.armor || {}).shield] || 0;

    // 術技（合計ランク＝闘技/魔術のランクの合計）
    const arts = (sheet.arts || []).filter(a => a && a.n && a.n !== '-').map(a => {
      const rank = (sheet.spells || []).filter(s => s.art === a.n).reduce((t, s) => t + n(s.rank), 0);
      const lv = artLevel(rank);
      const ab = a.ab && a.ab !== '-' ? a.ab : null;
      return { n: a.n, ab: a.ab || '-', rank, lv, dice: ab && race ? A(ab) + lv : null, mod: a.mod || '' };
    });
    const rankTotal = arts.reduce((t, a) => t + a.rank, 0);

    // 技能（判定数＝対応能力の判定数＋レベル。レベル＝作成時＋成長の記録の回数）
    const skill = (name, ab, input, extra = 0) => {
      const lvBase = n(input && input.lv), lvGrow = counts[growthKey(name)] || 0, lv = lvBase + lvGrow;
      const ok = ab && ab !== '-' && race;
      const base = ok ? A(ab) + extra : null;
      return { n: name, ab: ab || '-', base, lvBase, lvGrow, lv, dice: ok ? base + lv : null, mod: (input && input.mod) || '' };
    };
    const skills = D.GENERAL_SKILLS.map(s => skill(s.n, s.ab, (sheet.skills || {})[s.n]));
    const connections = (sheet.connections || []).map(c => skill(c.n, c.ab, c));
    const combat = D.COMBAT_SKILLS.map(s => skill(s.n, s.ab, (sheet.combat || {})[s.n], s.shield ? shieldBonus : 0));

    const corruptionMax = race && race.corruption != null ? race.corruption : D.CORRUPTION_MAX;

    return {
      corruptionMax, money: moneyOf(sheet),
      abilities, abOver, pFree, pUsed, pLeft: race ? pFree - pUsed : null,
      hp, mp, init, moveFull, moveBattle, hpGrow, mpGrow, rankHp, rankMp, rankInit,
      hpGrowAll: hpGrow + rankHp, mpGrowAll: mpGrow + rankMp,
      growthUse: (sheet.growth || []).map(growthUse),
      rankGrowthDue: Math.max(0, Math.floor(arts.reduce((t, a) => t + a.rank, 0) / D.RANK_GROWTH.every) - resets), // 入れるべき総ランク成長の回数（堕落リセットの分を引く）
      rankGrowthCut: resets,
      armor: { def: armorDef, half: armorHalf, other: armorOther, total: armorDef + armorHalf + armorOther, penalty },
      shieldBonus, arts, rankTotal, skills, connections, combat,
    };
  }

  // 連撃表：達成数 → 連撃増加値・闘技チット・ダメージ修正（スプレッドシートの固定表）
  function comboRow(achieved, combo = {}, artLv = 0) {
    const x = Math.max(0, n(achieved));
    const inc = x >= 3 ? Math.min(7, Math.floor((x - 1) / 2)) + n(combo.inc) : null;
    const chit = (x >= 23 ? 5 : x >= 19 ? 4 : x >= 14 ? 3 : x >= 7 ? 2 : 1) + n(combo.chit);
    const dmg = artLv >= 5 ? (x >= 25 ? 15 : x >= 23 ? 10 : x >= 20 ? 5 : 0) : 0;
    return { inc, chit, dmg };
  }

  // 堕落P：左から順にだけ埋まる。i番目（0から）を押したら、そこまでを埋める。
  // いちばん右の埋まった箱をもう一度押したときだけ、その1つを外す。真ん中を押したら、そこより右を外す
  function corruptionAfterClick(list, i, checked, max) {
    const len = Math.max((list || []).length, 6), m = Math.min(max == null ? len : max, len);
    const prev = Math.min(m, (list || []).slice(0, m).filter(Boolean).length);
    const n = checked ? i + 1 : (i + 1 >= prev ? i : i + 1);
    return Array.from({ length: len }, (_, k) => k < Math.min(n, m));
  }
  // 古いデータで飛び飛びに埋まっていても、埋まった数だけ左から並べ直す
  function packCorruption(list) { const a = (list || []).map(Boolean); const n = a.filter(Boolean).length; return a.map((_, k) => k < n); }
  const API = { corruptionAfterClick, packCorruption, growthKey, growthCounts, growthUse, migrateLevels, startLedger, moneyOf, newSheet, calc, artLevel, comboRow };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DH_CALC = API;
})(typeof window !== 'undefined' ? window : globalThis);
