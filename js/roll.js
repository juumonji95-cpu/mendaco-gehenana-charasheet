// 判定ビルダーとココフォリア出力。判定ツール現行版の checks / command / varCommand / palette / koma を、このアプリのキャラシ用に移したもの。
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.DH_DATA;
  const C = isNode ? require('./calc.js') : root.DH_CALC;

  const short = n => String(n || '').split('/')[0].trim();
  // 修正値の文字（"+1"、"+1+2"、"-1"、"−1" など）→ 数
  function parseMod(v) {
    const m = String(v ?? '').replace(/[−ー－]/g, '-').replace(/＋/g, '+').replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0)).match(/[+-]?\s*\d+/g);
    return m ? m.reduce((t, x) => t + parseInt(x.replace(/\s/g, ''), 10), 0) : 0;
  }
  const num = v => { const x = parseInt(String(v ?? '').replace(/[^\d-]/g, ''), 10); return Number.isFinite(x) ? x : null; };
  const sgnStr = n => (n ? (n > 0 ? '+' : '-') + Math.abs(n) : '');
  // 変数名・表示名：空白と「基準③」を取る（現行版と同じ）
  const lab = n => String(n).replace(/[\s\u3000]+/g, '').replace(/基準[①-⑨\d]+$/, '');

  // 通常判定（G）の目標値は4で固定。防御・避けは3で固定。
  // 戦闘判定（GA）は「基準値」を使う：左から 牽制・通常・渾身（渾身ほど当たりにくい）。値は武器ごとにキャラシの武器欄で決める。
  const NORMAL_T = 4;
  const STANCES = [{ name: '牽制', t: 3 }, { name: '通常', t: 4 }, { name: '渾身', t: 5 }]; // 武器がないときの値
  const stancesOf = (tg, dm) => STANCES.map((x, i) => ({ t: tg && tg[i] != null ? tg[i] : null, name: x.name, dm: dm ? dm[i] : null })).filter(x => x.t != null);

  // 選べる目標値・基準値 [{t, name, dm}]
  function targetsFor(c, kind) {
    if (c.fixed) return [{ t: c.fixed, name: '' }];
    if (kind !== 'GA') return [{ t: NORMAL_T, name: '' }];
    const L = c.tg ? stancesOf(c.tg, c.dm) : [];
    return L.length ? L : STANCES.map(x => ({ t: x.t, name: x.name, dm: null }));
  }
  // 最初に選ばれている値：固定ならそれ、通常判定は4、戦闘判定は「牽制」
  function defaultTarget(c, kind) { return targetsFor(c, kind)[0].t; }

  const GRP = ['能力値', '一般技能', '戦闘技能', '術技', '闘技・魔術', '武器'];
  const GNOTE = { '能力値': '能力値だけで判定するとき', '一般技能': '目標値4', '戦闘技能': '防御・避けは3、ほかは4',
    '術技': '武器と結びついていれば戦闘判定（基準値）、なければ通常判定（目標値4）', '闘技・魔術': 'その術技の判定数で振ります', '武器': '牽制・通常・渾身で基準値とダメージが変わります' };

  // キャラシから判定の一覧を作る
  function checks(sheet, r) {
    r = r || C.calc(sheet);
    const L = [];
    const weapons = (sheet.weapons || []).filter(w => w && w.n);
    D.ABILITIES.forEach(a => { const x = r.abilities[a]; if (x.dice != null) L.push({ g: '能力値', k: 'a:' + a, n: a, v: lab(a), dice: x.dice, mod: 0, kind: 'G', br: ['【', '】'] }); });
    [...r.skills, ...r.connections].forEach(s => { if (s.dice != null) L.push({ g: '一般技能', k: 's:' + s.n, n: s.n, v: lab(s.n), ab: s.ab, dice: s.dice, mod: parseMod(s.mod), kind: 'G', br: ['《', '》'] }); });
    r.combat.forEach(s => { if (s.dice == null) return; const fixed = /基準③/.test(s.n) ? 3 : null;
      L.push({ g: '戦闘技能', k: 'c:' + s.n, n: lab(s.n), v: lab(s.n), ab: s.ab, dice: s.dice, mod: parseMod(s.mod), kind: 'G', fixed, br: ['《', '》'] }); });
    const comboOf = art => (sheet.combos || []).find(x => x && x.art && x.art === art) || null;
    const artChecks = {};
    r.arts.forEach(a => { if (a.dice == null) return;
      // 武器欄で「対応術技」にこの術技を選んだ武器（基準値つき）があれば戦闘判定で、その武器の基準値・ダメージを使う。なければ通常判定
      const w = weapons.find(x => x.art === a.n && (x.tg || []).some(t => num(t) != null));
      const c = { g: '術技', k: 'r:' + a.n, n: a.n, v: lab(a.n), art: a.n, ab: a.ab + '・Lv' + a.lv, lv: a.lv, dice: a.dice, mod: parseMod(a.mod), kind: w ? 'GA' : 'G', br: ['《', '》'],
        tg: w ? w.tg.map(num) : null, dm: w ? (w.dm || []).map(num) : null, via: w ? w.n : '', combo: comboOf(a.n) };
      artChecks[a.n] = c; L.push(c); });
    // 闘技・魔術：その術技の判定数・判定の種類で振る（術技の欄にない術技の闘技・魔術は出さない）
    (sheet.spells || []).forEach((sp, i) => { const a = artChecks[sp.art]; if (!sp.n || !a) return;
      L.push(Object.assign({}, a, { g: '闘技・魔術', k: 'm:' + i, n: sp.n, ab: `${sp.art}・ランク${sp.rank || 0}`, spell: sp })); });
    (sheet.weapons || []).forEach((w, i) => { const d = num(w.dice); if (!w.n || d == null) return;
      const a = w.art ? r.arts.find(x => x.n === w.art) : null;
      L.push({ g: '武器', k: 'w:' + i + ':' + w.n, n: w.n, v: lab(w.n), art: w.art || '', ab: (w.ab || '') + (w.type ? '・' + w.type : ''), lv: a ? a.lv : 0, dice: d, mod: 0, kind: 'GA',
        tg: (w.tg || []).map(num), dm: (w.dm || []).map(num), br: ['〈', '〉'], combo: w.art ? comboOf(w.art) : null }); });
    return L;
  }

  // 連撃表：達成数から、連撃表の補正（増加値補正・チット補正）込みの連撃増加値・闘技チット・ダメージ修正（術技Lv5以上）を出す
  function comboFor(c, achieved) {
    const combo = c.combo || {};
    const row = C.comboRow(achieved, combo, c.lv || 0);
    return Object.assign(row, { count: combo.n || '', eff: combo.eff || '', incMod: num(combo.inc) || 0, chitMod: num(combo.chit) || 0, art: combo.art || c.art || '' });
  }
  // 連撃表の早見（達成数の区切りごと）[{from, to, inc, chit, dmg}]
  function comboTable(c) {
    const out = [];
    for (let x = 0; x <= 25; x++) { const r = comboFor(c, x), last = out[out.length - 1];
      if (last && last.inc === r.inc && last.chit === r.chit && last.dmg === r.dmg) last.to = x; else out.push({ from: x, to: x, inc: r.inc, chit: r.chit, dmg: r.dmg }); }
    out[out.length - 1].to = null; // 最後の区切りは「以上」
    return out;
  }

  // コマンド：o = {kind:'G'|'GA', t:目標値・基準値, x:追加ダイス（戦闘判定では「増加」）, m:追加の修正値}
  // 戦闘判定は連撃などでダイスが増えるので「(判定数+増加)GA基準値」の形にする。BCDiceがカッコの中を先に計算する。
  function command(c, o) {
    const x = o.x || 0, m = c.mod + (o.m || 0), t = c.fixed || o.t;
    const tail = `${t}${sgnStr(m)} ${c.br[0]}${c.n}${c.br[1]}`;
    if (o.kind === 'GA') return `(${c.dice}${x < 0 ? '-' : '+'}${Math.abs(x)})GA${tail}`;
    return `${Math.max(1, c.dice + x)}G${tail}`;
  }
  // ココフォリアの変数を使う形：{隠密}G4+{修正}、戦闘判定は ({刀術}+{増加})GA3+{修正}
  function varCommand(c, o) {
    const t = c.fixed || (o.kind === 'GA' ? (o.t || defaultTarget(c, 'GA')) : NORMAL_T);
    const head = o.kind === 'GA' ? `({${c.v}}+{増加})` : `{${c.v}}`;
    return `${head}${o.kind}${t}+{修正}${sgnStr(c.mod)} ${c.br[0]}${c.n}${c.br[1]}`;
  }
  function palette(sheet, r) {
    const L = checks(sheet, r), out = [`◆${short(sheet.name)}（判定の前に、コマの「修正」と、戦闘なら「増加」を書きかえてね）`];
    GRP.forEach(g => {
      const G = L.filter(c => c.g === g); if (!G.length) return;
      out.push(`■${g}`);
      G.forEach(c => {
        if (c.kind === 'GA') targetsFor(c, 'GA').forEach(x => out.push(`${varCommand(c, { kind: 'GA', t: x.t })}${x.name}（基準値${x.t}）${x.dm != null ? '／ダメージ' + x.dm : ''}`));
        else out.push(varCommand(c, { kind: c.kind }));
      });
    });
    out.push('■その他', '1D6', '2D6');
    return out.join('\n');
  }
  function gearText(sheet, r) {
    const a = sheet.armor || {};
    const parts = [];
    if (a.name) parts.push(`${a.name}（装甲 ${r.armor.total}）`);
    if (a.shield) parts.push(a.shield);
    return parts.join('・');
  }
  function koma(sheet, r) {
    r = r || C.calc(sheet);
    const L = checks(sheet, r), seen = new Set();
    const params = [{ label: '修正', value: '0' }, { label: '増加', value: '0' }, { label: '装甲値', value: String(r.armor.total ?? '') }];
    L.forEach(c => { if (seen.has(c.v)) return; seen.add(c.v); params.push({ label: c.v, value: String(c.dice) }); });
    const creeds = (sheet.creeds || []).filter(c => c.n);
    const gear = gearText(sheet, r);
    const memo = [`PL：${sheet.pl || '-'}　種族：${sheet.race || '-'}　総ランク：${r.rankTotal ?? '-'}`,
      creeds.length ? '信条：' + creeds.map(c => `${c.n}（${c.v}）`).join('・') : '', gear ? '防具：' + gear : ''].filter(Boolean).join('\n');
    return { kind: 'character', data: { name: short(sheet.name), memo, initiative: +r.init || 0,
      status: [{ label: '生命力', value: +r.hp || 0, max: +r.hp || 0 }, { label: '気力', value: +r.mp || 0, max: +r.mp || 0 }],
      params, commands: palette(sheet, r) } };
  }

  const API = { comboFor, comboTable, NORMAL_T, STANCES, targetsFor, defaultTarget, GRP, GNOTE, parseMod, lab, checks, command, varCommand, palette, koma, short };
  if (isNode) module.exports = API;
  else root.DH_ROLL = API;
})(typeof window !== 'undefined' ? window : globalThis);
