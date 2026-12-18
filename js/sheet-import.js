// スプレッドシート「キャラシ」（CSV/TSV）から、入力欄だけを読み取って newSheet() の形にする。
// 1行目＝シートの1行目、1列目＝A列。PCのブロックは「PC名」のセル（B列）から29列ごとに並ぶ。
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.DH_DATA;
  const C = isNode ? require('./calc.js') : root.DH_CALC;

  function parseGrid(text) {
    text = String(text || '').replace(/\r\n?/g, '\n');
    const first = text.split('\n', 1)[0];
    const d = (first.split('\t').length > first.split(',').length) ? '\t' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
      if (c === '"' && cell === '') { q = true; continue; }
      if (c === d) { row.push(cell); cell = ''; continue; }
      if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue; }
      cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const colIndex = s => { let x = 0; for (const ch of s) x = x * 26 + ch.charCodeAt(0) - 64; return x - 1; };
  const num = v => { const x = parseFloat(String(v).replace(/[^\d.\-]/g, '')); return Number.isFinite(x) ? x : 0; };
  const mod = v => String(v || '').trim().replace(/^['’‘]+/, '');
  const bool = v => String(v).trim().toUpperCase() === 'TRUE';

  // 1ブロック分のセルを、PC1ブロックと同じ番地（例 'E3'）で読む関数
  function blockReader(grid, offset) {
    const raw = addr => { const m = addr.match(/^([A-Z]+)(\d+)$/); return (grid[+m[2] - 1] || [])[colIndex(m[1]) + offset]; };
    const s = addr => String(raw(addr) == null ? '' : raw(addr)).trim();
    return { s, n: addr => num(s(addr)), b: addr => bool(s(addr)), raw };
  }
  // 見出し（例 '■武器'）の行番号をB列から探す
  const findRow = (r, label, from = 1, to = 400) => { for (let i = from; i <= to; i++) if (r.s('B' + i) === label) return i; return -1; };

  function readBlock(grid, offset) {
    const r = blockReader(grid, offset);
    const P = C.newSheet();
    P.name = r.s('E3'); P.pl = r.s('E4'); P.race = r.s('E5') === '-' ? '' : r.s('E5');
    P.raceAbilities = [r.s('E6'), r.s('E7')].filter(Boolean);
    P.sex = r.s('M5'); P.age = r.s('O5'); P.affiliation = r.s('M6'); P.ledger = C.startLedger(r.n('M7'));
    P.creeds = [{ n: r.s('M8'), v: r.s('O8') || '肯定' }, { n: r.s('M9'), v: r.s('O9') || '肯定' }];
    P.corruption = ['T8', 'U8', 'V8', 'W8', 'X8', 'Y8'].map(a => r.b(a));
    P.memo = String(r.raw('B12') || '');

    // 能力値の入力（188〜193行：G=P、I=成長、K=その他）
    D.ABILITIES.forEach((a, i) => { const row = 188 + i; P.abilities[a] = { p: r.n('G' + row), grow: r.n('I' + row), other: r.n('K' + row) }; });
    P.hp = { other: r.n('K194'), item: r.n('M194') };
    P.mp = { other: r.n('K195'), item: r.n('M195') };
    P.init = { grow: r.n('I196'), other: r.n('K196') };
    P.growth = [];
    for (let row = 188; row <= 200; row++) {
      const g = { hp: r.n('S' + row), mp: r.n('U' + row), skill: r.s('W' + row), combat: r.s('Y' + row) };
      if (g.hp || g.mp || g.skill || g.combat) P.growth.push(Object.assign({ reset: false, rank: 0, memo: '' }, g));
    }

    // 術技（20〜25行：K=名前、U=対応能力、Z=補正）
    P.arts = [];
    for (let row = 20; row <= 25; row++) { const a = r.s('K' + row); if (a && a !== '-') P.arts.push({ n: a, ab: r.s('U' + row) || '-', mod: mod(r.s('Z' + row)) }); }

    // 一般技能：名前で探してレベル（J/X列）と補正（M/AA列）を読む
    const name = v => v.replace(/[\u3000\s]+/g, ' ').trim();
    for (let row = 29; row <= 46; row++) {
      [['F', 'J', 'M'], ['T', 'X', 'AA']].forEach(([cn, cl, cm]) => {
        const nm = name(r.s(cn + row)); if (nm && P.skills[nm]) P.skills[nm] = { lv: r.n(cl + row), mod: mod(r.s(cm + row)) };
      });
    }
    // コネ（47〜49行：B=対応能力）
    P.connections = [47, 48, 49].map(row => ({ n: name(r.s('F' + row)), ab: r.s('B' + row) || '-', lv: r.n('J' + row), mod: mod(r.s('M' + row)) })).filter(c => c.n);
    // 戦闘技能（53〜57行）
    for (let row = 53; row <= 57; row++) { const nm = name(r.s('F' + row)); if (P.combat[nm]) P.combat[nm] = { lv: r.n('J' + row), mod: mod(r.s('M' + row)) }; }

    // 闘技/魔術
    const rSpell = findRow(r, '■闘技/魔術'), rWeapon = findRow(r, '■武器'), rCombo = findRow(r, '■連撃表');
    for (let row = rSpell + 2; row < rWeapon; row++) {
      const nm = r.s('B' + row); if (!nm || nm === '-') continue;
      P.spells.push({ n: nm, art: r.s('G' + row), when: r.s('I' + row), rank: r.n('K' + row), area: r.s('L' + row),
        range: r.s('N' + row), time: r.s('P' + row), cost: r.s('R' + row), eff: String(r.raw('U' + row) || '').trim() });
    }
    // 武器（判定数は手入力の値をそのまま）
    for (let row = rWeapon + 2; row < rCombo; row++) {
      const nm = r.s('B' + row); if (!nm) continue;
      P.weapons.push({ n: nm, ab: r.s('H' + row), dice: r.n('K' + row), tg: ['M', 'N', 'O'].map(c => r.n(c + row)),
        dm: ['P', 'Q', 'R'].map(c => r.n(c + row)), type: r.s('S' + row), note: r.s('U' + row) });
    }
    // 連撃表
    const rArmor = findRow(r, '■防具');
    for (let row = rCombo; row < rArmor; row++) {
      if (r.s('B' + row) !== '術技名' || !r.s('D' + row)) continue;
      P.combos.push({ art: r.s('D' + row), n: r.n('J' + row), inc: r.n('M' + row), chit: r.n('P' + row),
        eff: r.s('Q' + row) === '効果値' ? r.s('S' + row) : '' });
    }
    // 防具・盾
    const ar = rArmor + 2, sh = r.s('Q' + ar);
    P.armor = { name: r.s('B' + ar) === '-' ? '' : r.s('B' + ar), other: r.n('L' + ar), penalty: r.b('N' + ar), shield: sh === '-' ? '' : sh };
    // 魔具（左：B/D/G/H、右：P/R/U/V）
    const rItem = findRow(r, '■魔具'), rBeast = findRow(r, '■獣甲');
    for (let row = rItem + 2; row < rBeast; row++) {
      [['B', 'D', 'G', 'H'], ['P', 'R', 'U', 'V']].forEach(([ca, cn, co, ce]) => {
        const nm = r.s(cn + row); if (nm) P.items.push({ at: r.s(ca + row), n: nm, on: r.b(co + row), eff: r.s(ce + row) });
      });
    }
    // 獣甲（左：C/E/H/J、右：Q/S/V/X）
    const rGoods = findRow(r, '■術技関連アイテム');
    for (let row = rBeast + 2; row < rGoods; row++) {
      [['C', 'E', 'H', 'J'], ['Q', 'S', 'V', 'X']].forEach(([ca, cn, ck, ce]) => {
        const nm = r.s(cn + row); if (nm) P.beasts.push({ at: r.s(ca + row), n: nm, kind: r.s(ck + row), eff: r.s(ce + row) });
      });
    }
    // 所持品（術技関連：B/F/G/I/N、一般：P/T/U/AB）
    for (let row = rGoods + 2; row < rGoods + 18; row++) {
      if (r.s('B' + row) === '能力値P' || r.s('E' + row) === '基礎') break;
      const a = r.s('B' + row); if (a) P.goods.push({ n: a, kind: '術技', art: r.s('G' + row), eff: r.s('I' + row), q: r.s('N' + row), once: r.b('F' + row) });
      const b = r.s('P' + row); if (b) P.goods.push({ n: b, kind: '一般', art: '', eff: r.s('U' + row), q: r.s('AB' + row), once: r.b('T' + row) });
    }
    // シートの技能レベルは合計なので、成長の記録の分を引いて「作成時のレベル」にする
    return C.migrateLevels(P);
  }

  // シート全体 → 名前のあるPCのキャラシの配列（各要素に offset を付ける）
  function importSheets(text) {
    const grid = parseGrid(text);
    const r0 = grid.findIndex(row => row.includes('PC名'));
    if (r0 < 0) throw new Error('「PC名」の欄が見つかりません');
    const out = [];
    grid[r0].forEach((c, i) => {
      if (c !== 'PC名') return;
      const offset = i - 1; // PC名はB列
      const sheet = readBlock(grid, offset);
      if (sheet.name) out.push({ offset, sheet });
    });
    return out;
  }

  const API = { parseGrid, blockReader, importSheets, readBlock };
  if (isNode) module.exports = API;
  else root.DH_IMPORT = API;
})(typeof window !== 'undefined' ? window : globalThis);
