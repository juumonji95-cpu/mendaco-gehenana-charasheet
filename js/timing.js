// タイミングまとめの計算：闘技・魔術をタイミング別に分ける、動かす、並びを元に戻す（画面は js/app/timing-view.js）
// 動かした先とメモは、闘技・魔術の行の tl に持つ：{ at：動かした先のタイミング, no：その中での順番, memo }。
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
  const api = { own, placed, groups, move, setMemo, moved, reset, clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DH_TIMING = api;
})(typeof window !== 'undefined' ? window : globalThis);
