// テキスト出力：Discordなどに貼れる、文字だけのキャラシ。並びは公式のキャラクターシート（TRPGオンラインセッションSNSのゲヘナ用）に合わせる：
// 基本情報 → 種族能力 → メモ → 基本能力値 → 戦闘能力値 → 術技ランク → 技能 → 戦闘技能 → 一般技能（追加） → 戦闘データ（武器） → 連撃表
// → 闘技・魔術 → 防具 → 獣甲・魔具 → その他アイテム類 → 成長履歴 → 総ランク成長。空の欄は出さない。
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.DH_DATA;
  const C = isNode ? require('./calc.js') : root.DH_CALC;
  const R = isNode ? require('./roll.js') : root.DH_ROLL;

  const one = v => String(v ?? '').replace(/\s*\n\s*/g, ' ').trim();
  const num = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
  const sg = v => (v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0');
  const yen = v => num(v).toLocaleString('ja-JP');
  const join = (L, sep = '・') => L.filter(x => x != null && String(x).trim() !== '').join(sep);

  function toText(sheet, r) {
    const s = sheet; r = r || C.calc(s);
    const out = [], sec = (title, lines) => { const L = lines.filter(x => x != null && x !== ''); if (L.length) out.push('', `■${title}`, ...L); };
    const name = one(s.name) || '名前なし';
    out.push(`【${name}】ゲヘナ～アナスタシス～ キャラクターシート`);

    // 基本情報
    const corr = (s.corruption || []).slice(0, r.corruptionMax).filter(Boolean).length;
    const creeds = (s.creeds || []).filter(c => one(c.n));
    sec('基本情報', [
      join([`PC名：${name}`, s.pl && `PL名：${one(s.pl)}`], '　'),
      join([`種族：${s.race || '未選択'}`, s.sex && `性別：${one(s.sex)}`, s.age && `年齢：${one(s.age)}`], '　'),
      s.affiliation ? `所属紫杯連：${one(s.affiliation)}` : '',
      join([`総ランク：${r.rankTotal}`, `所持金：${yen(r.money)}Di`, `堕落P：${corr}／${r.corruptionMax}`], '　'),
      creeds.length ? '信条：' + creeds.map(c => `${one(c.n)}（${c.v}）`).join('／') : '',
    ]);
    sec('種族能力', (s.raceAbilities || []).map(one).filter(Boolean).map(x => '・' + x));
    sec('メモ', String(s.memo || '').split('\n').map(x => x.trimEnd()).filter(x => x.trim()));

    // 基本能力値：判定数（基礎＋P＋成長＋その他）
    if (r.pFree != null) sec('基本能力値', D.ABILITIES.map(a => { const x = r.abilities[a];
      const parts = [`基礎${x.base}`, x.p ? `P${x.p}` : '', x.grow ? `成長${x.grow}` : '', x.other ? `その他${sg(x.other)}` : '', x.penalty ? `重装${sg(x.penalty)}` : ''].filter(Boolean);
      return `${a}：${x.dice}（${parts.join('＋')}）`; }));

    // 戦闘能力値
    if (r.hp != null) sec('戦闘能力値', [
      join([`生命力：${r.hp}`, `気力：${r.mp}`, `イニシアチブ：${r.init}`], '　'),
      join([`装甲値：${r.armor.total}`, `全力移動：${r.moveFull}m`, `戦闘移動：${r.moveBattle}m`], '　'),
    ]);

    // 術技ランク
    sec('術技ランク', r.arts.map(a => `${a.n}：ランク${a.rank}・Lv${a.lv}${a.ab && a.ab !== '-' ? '・' + a.ab : ''}${a.dice != null ? `・判定数${a.dice}` : ''}${R.parseMod(a.mod) ? `（補正${sg(R.parseMod(a.mod))}）` : ''}`));

    // 技能：レベル・補正があるものだけ（ほかは能力値と同じ判定数）
    const skLine = x => `${R.lab(x.n)}：判定数${x.dice}（${x.ab}${x.lv ? `・Lv${x.lv}` : ''}）${R.parseMod(x.mod) ? `・補正${sg(R.parseMod(x.mod))}` : ''}`;
    const varied = r.skills.filter(x => x.dice != null && (x.lv > 0 || R.parseMod(x.mod)));
    const rest = r.skills.filter(x => x.dice != null).length - varied.length;
    sec('技能', [...varied.map(skLine), r.pFree != null && rest ? `（ほかの${rest}個は、能力値と同じ判定数）` : '']);
    sec('戦闘技能', r.combat.filter(x => x.dice != null).map(skLine));
    sec('一般技能（追加）', r.connections.filter(x => one(x.n)).map(x => (x.dice != null ? skLine(x) : `${one(x.n)}：判定なし`)));

    // 戦闘データ（武器）
    sec('戦闘データ', (s.weapons || []).filter(w => one(w.n)).map(w => {
      const d = R.weaponDice(w, r).dice;
      const tg = R.STANCES.map((x, i) => ((w.tg || [])[i] != null && (w.tg || [])[i] !== '' ? `${x.name}${w.tg[i]}→${(w.dm || [])[i] ?? '-'}` : '')).filter(Boolean).join('・');
      return `〈${one(w.n)}〉${join([w.ab && w.ab !== '-' ? w.ab : '', w.art, d != null ? `判定数${d}` : '', R.parseMod(w.mod) ? `命中補正${sg(R.parseMod(w.mod))}` : '', tg && `基準値→ダメージ ${tg}`, w.type && `タイプ ${one(w.type)}`, w.note && one(w.note)])}`;
    }));
    sec('連撃表', (s.combos || []).filter(c => c.art).map(c => `${c.art}：${join([num(c.n) ? `連撃回数${num(c.n)}` : '', num(c.inc) ? `増加値補正${sg(num(c.inc))}` : '', num(c.chit) ? `チット補正${sg(num(c.chit))}` : '']) || '補正なし'}`));
    sec('闘技・魔術', (s.spells || []).filter(x => one(x.n)).map(x => `《${one(x.n)}》${join([x.art, `ランク${num(x.rank)}`, x.when && `機会 ${one(x.when)}`, x.cost && `消費 ${one(x.cost)}`, x.time && `時間 ${one(x.time)}`, x.range && `射程 ${one(x.range)}`, x.area && `範囲 ${one(x.area)}`])}${one(x.eff) ? '：' + one(x.eff) : ''}`));

    // 防具
    const a = s.armor || {};
    sec('防具', [`装甲値：${r.armor.total}（${join([a.name ? `${a.name}${r.armor.def}` : '防具なし', `強靭力の半分${r.armor.half}`, r.armor.other ? `その他${sg(r.armor.other)}` : ''], '＋')}）`,
      a.shield ? `盾：${a.shield}（避け+${r.shieldBonus}）` : '', r.armor.penalty ? '重装：敏捷力−2・戦闘移動−10' : '']);
    sec('獣甲・魔具', [...(s.items || []).filter(i => one(i.n)).map(i => `${one(i.n)}${i.at ? `（${one(i.at)}）` : ''}${i.on ? '' : '［外している］'}${one(i.eff) ? '：' + one(i.eff) : ''}`),
      ...(s.beasts || []).filter(i => one(i.n)).map(i => `${one(i.n)}${join([i.at && one(i.at), i.kind && one(i.kind)]) ? `（${join([i.at && one(i.at), i.kind && one(i.kind)])}）` : ''}${one(i.eff) ? '：' + one(i.eff) : ''}`)]);
    sec('その他アイテム類', (s.goods || []).filter(g => one(g.n)).map(g => `${one(g.n)}${g.q && String(g.q) !== '1' ? ` ×${one(g.q)}` : ''}${g.once ? '（使い捨て）' : ''}${one(g.eff) ? '：' + one(g.eff) : ''}`));

    // 成長履歴
    const G = s.growth || [];
    if (G.length) {
      const fp = r.growthUse.reduce((t, u) => t + u.fp, 0), rk = G.reduce((t, g) => t + num(g.rank), 0);
      sec('成長履歴', [...G.map((g, i) => { const u = r.growthUse[i];
        const head = join([`${i + 1}回目`, g.date && one(g.date), g.memo && one(g.memo)], '　');
        const got = join([`FP${u.used}/${u.fp}`, num(g.hp) ? `生命力+${num(g.hp) * D.GROWTH.perPoint}` : '', num(g.mp) ? `気力+${num(g.mp) * D.GROWTH.perPoint}` : '', g.skill && one(g.skill), g.combat && R.lab(g.combat), num(g.rank) ? `獲得ランク${num(g.rank)}` : '', g.reset ? '堕落リセット' : '']);
        return `${head}：${got}`; }), `合計：${G.length}回・入手FP${fp}${rk ? `・獲得ランク${rk}` : ''}`]);
    }
    sec('総ランク成長', (s.rankGrowth || []).map(x => `ランク${num(x.rank)}：${join([num(x.hp) ? `生命力+${num(x.hp)}` : '', num(x.mp) ? `気力+${num(x.mp)}` : '', num(x.init) ? `イニシアチブ+${num(x.init)}` : '', x.ab1, x.ab2, x.note && one(x.note)]) || 'なし'}`));
    return out.join('\n');
  }

  const API = { toText };
  if (isNode) module.exports = API;
  else root.DH_TEXT = API;
})(typeof window !== 'undefined' ? window : globalThis);
