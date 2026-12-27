// タイミングまとめの計算：闘技・魔術をタイミング別に分ける、動かす、並びを元に戻す（画面は js/app/timing-view.js）
// 動かした先は、闘技・魔術の行の tl に持つ：{ at：動かした先のタイミング, no：その中での順番 }。
// 前の版で書いたメモ（tl.memo）は、画面には出さないが消さずに残す。
// ルート表（ラウンドごとの行動の順番）は、キャラシの route に持つ。
// 使わなければ tl はつかない。「機会」（when）は書きかえない。キャラシコードには入れない（store.js の encode で外す）
(function (root) {
  const OTHER = 'その他';
  const own = x => String(x.when || '').trim() || OTHER;               // キャラシに書いてある機会
  const placed = x => (x.tl && x.tl.at) || own(x);                     // 表の中で置いてある所
  const put = (x, o) => { // 空の項目は残さない。全部空なら tl ごと外す
    const t = Object.assign({}, x.tl, o);
    Object.keys(t).forEach(k => { if (t[k] === '' || t[k] == null) delete t[k]; });
    if (Object.keys(t).length) x.tl = t; else delete x.tl;
  };
  // [{ at, L: [{ x, i }] }]。order の順に並べ、order にないタイミングは後ろへ。i は s.spells の中の番号
  function groups(spells, order) {
    const m = new Map(order.map(k => [k, []]));
    (spells || []).forEach((x, i) => { if (!String(x.n || '').trim()) return; const k = placed(x); if (!m.has(k)) m.set(k, []); m.get(k).push({ x, i }); });
    const no = e => (e.x.tl && Number.isFinite(e.x.tl.no) ? e.x.tl.no : Infinity);
    return [...m].map(([at, L]) => ({ at, L: L.sort((a, b) => (no(a) === no(b) ? a.i - b.i : no(a) - no(b))) }));
  }
  // i 番目の闘技・魔術を、タイミング at の pos 番目に置く（pos は、自分を抜いたあとの並びで数える。なければ最後）
  function move(spells, i, at, order, pos) {
    const x = spells[i]; if (!x) return;
    const g = groups(spells, order).find(v => v.at === at), L = (g ? g.L : []).map(e => e.x).filter(y => y !== x);
    L.splice(pos == null ? L.length : Math.max(0, Math.min(L.length, pos)), 0, x);
    put(x, { at: at === own(x) ? '' : at });
    L.forEach((y, k) => put(y, { no: k }));
  }
  const setMemo = (x, memo) => put(x, { memo });
  const moved = spells => (spells || []).some(x => x.tl && (x.tl.at || x.tl.no != null));
  const reset = spells => (spells || []).forEach(x => { if (x.tl) put(x, { at: '', no: null }); }); // メモは残す
  // 読み込んだデータの tl を、決まった形だけにする（外から来たファイルに、ちがう形が混ざっていてもよいように）
  function clean(t) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
    const o = {};
    if (typeof t.at === 'string' && t.at.trim()) o.at = t.at.trim().slice(0, 40);
    if (Number.isInteger(t.no) && t.no >= 0 && t.no < 10000) o.no = t.no;
    if (typeof t.memo === 'string' && t.memo) o.memo = t.memo.slice(0, 2000);
    return Object.keys(o).length ? o : null;
  }
  // ---- ルート表：ラウンドごとに、使う順の行動とメモを並べたもの。キャラシの route に持つ：[{ memo, steps: [{ at, n, s }] }]
  // 行動は名前で持つ（武器攻撃など、闘技・魔術でないものも入れられる）。まだ何も書いていなければ route はつかない
  const blankRound = () => ({ memo: '', steps: [] });
  const routeOf = s => (Array.isArray(s.route) && s.route.length ? s.route : [blankRound()]); // 見せる形（空でも1R目を出す）
  // route を書きかえる。中身のない1R目だけになったら、route ごと外す
  function editRoute(s, fn) {
    s.route = routeOf(s); fn(s.route);
    if (!s.route.length || (s.route.length === 1 && !s.route[0].steps.length && !s.route[0].memo)) delete s.route;
  }
  // 上下に重ねた行動は、2つ目からに s: 1 をつける（1つ上の行動と同じ列）。列のタイミングは、いちばん上の行動のもの
  const cols = steps => steps.reduce((L, st) => { if (st.s && L.length) L[L.length - 1].push(st); else L.push([st]); return L; }, []);
  const flat = L => L.filter(c => c.length).flatMap(c => { const at = c[0].at; return c.map((st, i) => { st.at = at; if (i) st.s = 1; else delete st.s; return st; }); });
  const colOf = (C, st) => C.findIndex(c => c.includes(st));
  // r ラウンドの k 番目の行動を、r2 ラウンドへ動かす。c は動かす前の列の番号で、row がなければ c 列の前に新しい列として（c がなければ最後）、
  // row があれば c 列の上から row 番目に重ねる（タイミングはその列に合わせる）。置いた所（番目）を返す
  function moveStep(L, r, k, r2, c, row) {
    const st = L[r].steps[k], A = cols(L[r].steps), B = r === r2 ? A : cols(L[r2].steps), to = c == null ? null : B[c], from = A[colOf(A, st)];
    if (row != null && to) {
      const at = to[0].at, next = to.slice(row).find(x => x !== st);
      from.splice(from.indexOf(st), 1); to.splice(next ? to.indexOf(next) : to.length, 0, st); st.at = at; to.forEach(x => { x.at = at; });
    } else {
      const i = to ? B.indexOf(to) : B.length; from.splice(from.indexOf(st), 1); B.splice(i, 0, [st]);
    }
    L[r].steps = flat(A); if (r !== r2) L[r2].steps = flat(B);
    return L[r2].steps.indexOf(st);
  }
  // 行動を足す：under（番目）があれば、その列のいちばん下に重ねる。なければ最後に
  function addStep(round, st, under) {
    const C = cols(round.steps), c = under == null ? null : C[colOf(C, round.steps[under])];
    if (c) c.push(st); else C.push([st]);
    round.steps = flat(C); return round.steps.indexOf(st);
  }
  function removeStep(round, k) { const st = round.steps[k], C = cols(round.steps), c = C[colOf(C, st)]; c.splice(c.indexOf(st), 1); round.steps = flat(C); }
  // 行動を選び直す：ひとりの列なら、タイミングも選んだものに変わる。重ねているときは、列のタイミングのまま
  function pickStep(round, k, st) { const x = round.steps[k], C = cols(round.steps), c = C[colOf(C, x)]; x.n = st.n; if (c.length === 1) x.at = st.at; }
  function setAt(round, k, at) { const C = cols(round.steps); C[colOf(C, round.steps[k])][0].at = at; round.steps = flat(C); }
  // 闘技・魔術の名前を変えたら、ルート表の同じ名前も付けかえる
  const renameStep = (s, from, to) => (s.route || []).forEach(r => r.steps.forEach(st => { if (st.n === from) st.n = to; }));
  function cleanRoute(v) {
    const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : ''), obj = x => x && typeof x === 'object' && !Array.isArray(x);
    const L = (Array.isArray(v) ? v : []).filter(obj).slice(0, 50).map(r => ({ memo: str(r.memo, 2000),
      steps: flat(cols((Array.isArray(r.steps) ? r.steps : []).filter(obj).slice(0, 50).map(st => Object.assign({ at: str(st.at, 40).trim() || OTHER, n: str(st.n, 100) }, st.s ? { s: 1 } : null)))) }));
    return L.some(r => r.memo || r.steps.length) || L.length > 1 ? L : null;
  }
  const api = { own, placed, groups, move, setMemo, moved, reset, clean, routeOf, editRoute, blankRound, cols, moveStep, addStep, removeStep, pickStep, setAt, renameStep, cleanRoute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DH_TIMING = api;
})(typeof window !== 'undefined' ? window : globalThis);
