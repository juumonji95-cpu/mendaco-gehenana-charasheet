// 画面の切り替え：上のタブ、スクロール位置、ブラウザのタブの名前
function navRender() {
  const s = sh();
  // [画面, 短い名前, 広い画面だけで足す部分]
  const items = [['list', 'キャラシ', '卓と', true]];
  if (s) items.push(['edit', '編集', '：' + (short(s.name) || '名前なし')], ['roll', '判定', '・ココフォリア'], ['sum', 'まとめ', '']);
  items.push(['gm', 'GM', '画面']);
  const NAVICON = { list: 'users', edit: 'pencil', roll: 'dice-5', sum: 'id-card', gm: 'crown' };
  const miss = s ? missingOf(s) : [];
  const badge = v => (v === 'edit' && miss.length ? `<span class="nbadge" aria-hidden="true">${miss.length}</span><span class="sr">（まだ入っていない所 ${miss.length}つ）</span>` : '');
  const navHtml = items.map(([v, t, more, before]) => `<a href="#${v}"${S.view === v ? ' aria-current="page"' : ''}${v === 'edit' ? ` title="${esc(t + more + (miss.length ? `（まだ入っていない所：${miss.map(x => x[0]).join('・')}）` : ''))}"` : ''}>${I(NAVICON[v])}${v === 'edit' ? `<i class="pcdot" style="--pc:${pcc(s)}"></i>` : ''}<span>${before ? `<span class="lg">${esc(more)}</span>${esc(t)}` : `${esc(t)}<span class="lg">${esc(more)}</span>`}</span>${badge(v)}</a>`).join('');
  // 中身が前と同じなら、描き直さない（はみ出しを調べると画面全体の配置の計算が走り、入力のたびだと重いため）
  const nv = $('#nav'); if (nv._html === navHtml) { gmViewNav(); return; } nv.innerHTML = navHtml; nv._html = navHtml; gmViewNav();
  // はみ出したタブがあることを、右端をぼかして知らせる
  nv.classList.toggle('more', nv.scrollWidth > nv.clientWidth + 2);
  // スマホでタブがはみ出すとき、今いるタブが見えるところまで横に動かす
  if (nv.scrollWidth > nv.clientWidth + 2) { const a = nv.querySelector('[aria-current]'); if (a) nv.scrollLeft = Math.max(0, a.offsetLeft - (nv.clientWidth - a.offsetWidth) / 2); }
}
// 画面ごとのスクロール位置：タブを切り替えて戻ってきたら、前に見ていたところから
const scrollPos = {};
function route() {
  if (S.view) scrollPos[S.view] = scrollY;
  const h = location.hash.slice(1);
  let v = ['list', 'edit', 'roll', 'sum', 'gm'].includes(h) ? h : (entry() ? 'edit' : 'list');
  if ((v === 'edit' || v === 'roll' || v === 'sum') && !entry()) v = 'list';
  const changed = S.view !== v || !$('#v-' + v).innerHTML;
  if (S.view !== v) { clearToasts(); tmClose(); }
  S.view = v; requestAnimationFrame(measureSticky);
  ['list', 'edit', 'roll', 'sum', 'gm'].forEach(x => $('#v-' + x).classList.toggle('on', v === x));
  { const ht = $('#hdTbl'); if (ht) ht.hidden = v !== 'gm'; }
  requestAnimationFrame(() => sheetSize());
  if (v === 'list') { if (changed) S.step = null; renderList(); }
  if (v === 'edit' && changed) renderEdit();
  if (v === 'roll') {
    if (changed) S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '', ach: '' };
    // 編集画面の「この〇〇で判定」から来たときは、その判定を選んでおく
    if (S.pendingSel) { const L = R.checks(sh()), k = S.pendingSel, head = k.split(':').slice(0, 2).join(':');
      const c = L.find(x => x.k === k) || L.find(x => x.k.split(':').slice(0, 2).join(':') === head); S.pendingSel = null; if (c) selectCheck(c); }
    renderRoll();
    if (S.r.sel) setTimeout(() => { const el = $(`#rChecks [data-k="${CSS.escape(S.r.sel)}"]`); el?.scrollIntoView({ block: 'center' }); if (!NARROW()) el?.scrollIntoView({ block: 'start' }); $('#bName')?.focus({ preventScroll: true }); }, 0);
  }
  if (v === 'sum') renderSum();
  if (v === 'gm') { if (changed) S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '' }; renderGm(); }
  navRender();
  if (changed && !S.pendingSel) { const y = scrollPos[v] || 0; requestAnimationFrame(() => scrollTo(0, y)); }
  setTitle();
}
// ブラウザのタブの名前（PC名を変えたら、すぐに変わる）
function setTitle() {
  const v = S.view, s = sh();
  const t = (v === 'gm' ? 'GM画面｜' : v !== 'list' && s ? (short(s.name) || '名前なし') + '｜' : '') + 'ゲヘナ～アナスタシス～　十文字版CS';
  if (document.title !== t) document.title = t;
}
// fresh：別のキャラシを開いたときなど、前のスクロール位置を使わず上から
function go(view, fresh) {
  if (fresh) { scrollPos[view] = 0; }
  if (location.hash === '#' + view) route(); else location.hash = view;
  $('#main').focus({ preventScroll: true });
  if (fresh) scrollTo(0, 0);
}
