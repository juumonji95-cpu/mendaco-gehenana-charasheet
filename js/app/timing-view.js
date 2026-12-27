// タイミングまとめの小窓：闘技・魔術をタイミング別に並べた表（つかんで動かす・↑↓・「移す」・メモ）と、ラウンドごとのルート表
const TM = window.DH_TIMING;
let tmDlg = null, tmBack = null, tmDrag = null, tmTab = 'list'; // tmBack：取り消すための控え { s, t：ボタンの文, fn }。tmTab：タイミング別（list）かルート表（route）
const tmBtn = () => `<button type="button" class="btn sm tmopen" data-act="tmOpen" aria-label="タイミングまとめを開く">${I('table')}<span>タイミングまとめ</span></button>`;
const spFacts = x => [['消費', x.cost], ['時間', x.time], ['射程', x.range], ['範囲', x.area]].filter(([, v]) => String(v ?? '').trim());
function tmOpen() {
  if (!sh()) return;
  if (!tmDlg) {
    tmDlg = document.createElement('dialog'); tmDlg.className = 'tmdlg'; tmDlg.setAttribute('aria-labelledby', 'tmdlg-h');
    document.body.appendChild(tmDlg); tmBind(tmDlg);
  }
  tmBack = null; tmRender(); if (!tmDlg.open) tmDlg.showModal(); tmDlg.scrollTop = 0; tmDlg.querySelector('[data-tm=close]').focus();
}
function tmClose() { if (tmDlg && tmDlg.open) tmDlg.close(); }
function tmRow(e, k, len, ats) {
  const { x, i } = e, n = esc(x.n), from = TM.own(x), at = TM.placed(x), facts = spFacts(x);
  return `<tr data-i="${i}"><td class="tmn"><div>${GRIP}<div><b>${n}</b><small>${esc([x.art, x.rank && 'ランク' + x.rank].filter(Boolean).join('・'))}</small>${at !== from ? `<small class="tmfrom">元の機会：${esc(from)}</small>` : ''}</div></div></td>
    <td class="tme">${facts.length ? `<p class="tmf">${facts.map(([l, v]) => `<span>${l} <b>${esc(v)}</b></span>`).join('')}</p>` : ''}${x.eff ? `<p>${esc(x.eff)}</p>` : facts.length ? '' : '<p class="empty">—</p>'}</td>
    <td class="tmm"><textarea rows="1" maxlength="2000" data-tm="memo" aria-label="${n}のメモ" placeholder="メモ">${esc((x.tl && x.tl.memo) || '')}</textarea></td>
    <td class="tmv"><div><button type="button" class="ib" data-tm="up" aria-label="「${n}」を上へ"${k === 0 ? ' disabled' : ''}>${ICON.up}</button><button type="button" class="ib" data-tm="down" aria-label="「${n}」を下へ"${k === len - 1 ? ' disabled' : ''}>${ICON.down}</button><select data-tm="to" aria-label="「${n}」を別のタイミングへ移す" title="別のタイミングへ移す">${ats.map(a => `<option value="${esc(a)}"${a === at ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div></td></tr>`;
}
function tmRender() {
  const s = sh(); if (!s || !tmDlg) return;
  const route = tmTab === 'route', G = TM.groups(s.spells, WHEN), ats = G.map(g => g.at), full = G.filter(g => g.L.length), none = G.filter(g => !g.L.length);
  tmDlg.innerHTML = `<div class="tmtop"><h3 id="tmdlg-h">タイミングまとめ<small>${esc(short(s.name) || '名前なし')}</small></h3>
      ${tmBack ? `<button type="button" class="btn sm" data-tm="undo">${I('undo-2')}${tmBack.t}</button>` : !route && TM.moved(s.spells) ? `<button type="button" class="btn sm" data-tm="reset">${I('rotate-ccw')}並びを元に戻す</button>` : ''}
      <button type="button" class="btn icon" data-tm="close" aria-label="閉じる">${I('x')}</button></div>
    <div class="tmtabs" role="group" aria-label="表の切り替え">${[['list', 'タイミング別'], ['route', 'ルート表']].map(([v, t]) => `<button type="button" class="btn sm" data-tm="tab" data-v="${v}" aria-pressed="${tmTab === v}">${t}</button>`).join('')}</div>
    ${route ? rtHtml(s, G, ats) : tmListHtml(G, ats, full, none)}`;
}
function tmListHtml(G, ats, full, none) {
  return `<p class="snote tmhint">左の「:::」をつかむか、右の↑↓と選ぶ欄で動かせます。動かしても、キャラシの「機会」は変わりません。</p>
    ${full.length ? `<table class="tmt"><thead><tr><th scope="col">闘技・魔術</th><th scope="col">効果</th><th scope="col">メモ</th><th scope="col">動かす</th></tr></thead>
      ${full.map(g => `<tbody data-at="${esc(g.at)}"><tr class="tmg"><th colspan="4" scope="rowgroup">${esc(g.at)}<small>${g.L.length}件</small></th></tr>${g.L.map((e, k) => tmRow(e, k, g.L.length, ats)).join('')}</tbody>`).join('')}</table>
      ${none.length ? `<div class="tmnone"><span>まだないタイミング</span>${none.map(g => `<span class="tmz" data-at="${esc(g.at)}">${esc(g.at)}</span>`).join('')}</div>` : ''}` : '<p class="empty">名前の入った闘技・魔術がありません</p>'}`;
}
// ---- ルート表：1段が1ラウンド。使う順に矢印でつなぎ、右にメモ、下の「＋」で次のラウンド
function rtHtml(s, G, ats) {
  const L = TM.routeOf(s), all = [...new Set([...ats, ...L.flatMap(r => r.steps.map(x => x.at))])];
  // 「行動を足す」の一覧：タイミングを選んで自由に書く・武器攻撃・闘技・魔術（タイミング別）
  const it = (at, n) => `<button type="button" data-tm="rtadd" data-at="${esc(at)}" data-n="${esc(n)}">${esc(n)}</button>`;
  const items = `<p class="hnote">タイミングを選んで、自由に書く</p><div class="rtats">${[...all, ''].map(a => `<button type="button" data-tm="rtadd" data-at="${esc(a)}" data-n="">${a ? esc(a) : `${I('pencil')}タイミングも書く`}</button>`).join('')}</div><p class="hnote">よく使う行動</p>${it('標準', '武器攻撃')}${G.filter(g => g.L.length).map(g => `<p class="hnote">${esc(g.at)}</p>${g.L.map(e => it(g.at, e.x.n)).join('')}`).join('')}`;
  return `<p class="snote tmhint">「行動を足す」で、使う順に並びます。「:::」をつかむと、別のラウンドへも動かせます（キーボードでは「:::」を選んで矢印キー）。</p>
    <ol class="rt">${L.map((r, i) => `<li class="rtr" data-r="${i}"><div class="rth"><b>${i + 1}R目</b>${L.length > 1 ? `<button type="button" class="ib del" data-tm="rtdel" aria-label="${i + 1}R目を消す">${ICON.del}</button>` : ''}</div>
      <ol class="rtf">${r.steps.map((x, k) => rtStep(s, x, k, all)).join('')}<li class="rta"><button type="button" class="btn sm" popovertarget="rtm-${i}">${ICON.plus}行動を足す</button><div class="menu" id="rtm-${i}" popover role="group" aria-label="${i + 1}R目に足す行動">${items}</div></li></ol>
      <label class="rtm"><span>メモ</span><textarea rows="2" maxlength="2000" data-tm="rtmemo" aria-label="${i + 1}R目のメモ">${esc(r.memo)}</textarea></label></li>`).join('')}</ol>
    <button type="button" class="btn rtplus" data-tm="rtnew">${ICON.plus}${L.length + 1}R目を足す</button>`;
}
function rtStep(s, x, k, all) {
  const n = x.n || `${k + 1}つ目の行動`, sp = s.spells.find(y => y.n && y.n === x.n), tip = sp ? [...spFacts(sp).map(f => f.join(' ')), sp.eff].filter(Boolean).join('\n') : '';
  return `<li class="rts" data-k="${k}"><div class="rtc"><div class="rtt"><button type="button" class="grip" draggable="true" data-tm="rtgrip" title="つかんで動かす" aria-label="「${esc(n)}」を動かす（矢印キーで、前後と上下のラウンドへ）">${I('grip-horizontal')}</button><select data-tm="rtat" aria-label="「${esc(n)}」のタイミング">${all.map(a => `<option value="${esc(a)}"${a === x.at ? ' selected' : ''}>${esc(a)}</option>`).join('')}<option value="">自分で書く</option></select><button type="button" class="ib del" data-tm="rtx" aria-label="「${esc(n)}」を消す">${I('x')}</button></div>
    <input type="text" data-tm="rtn" maxlength="100" value="${esc(x.n)}" placeholder="行動の名前" autocomplete="off" aria-label="${k + 1}つ目の行動の名前"${tip ? ` title="${esc(tip)}"` : ''}></div></li>`;
}
function rtBind(d) {
  let drag = null; // つかんでいる行動 [ラウンド, 番目]
  const at = el => { const r = el.closest('.rtr'), k = el.closest('.rts'); return [r ? +r.dataset.r : -1, k ? +k.dataset.k : -1]; };
  const paint = q => { const y = d.scrollTop; tmRender(); d.scrollTop = y; const el = q && d.querySelector(q); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); } };
  const edit = (fn, q) => { const s = sh(); if (!s) return; tmBack = null; TM.editRoute(s, fn); touch(); paint(typeof q === 'function' ? q() : q); };
  // タイミングを自分で書く：選ぶ欄を文字の欄に替え、欄から離れたら決める（空なら前のまま）
  const writeAt = (r, k) => { const sel = d.querySelector(stepQ(r, k, 'rtat')); if (!sel) return; const i = document.createElement('input'); i.type = 'text'; i.maxLength = 40; i.placeholder = 'タイミング'; i.autocomplete = 'off'; i.dataset.tm = 'rtat';
    i.setAttribute('aria-label', 'タイミングを自分で書く'); sel.replaceWith(i); i.focus();
    i.addEventListener('blur', () => { if (!i.value.trim() && i.isConnected) setTimeout(() => { if (i.isConnected) paint(); }, 0); }); };
  const stepQ = (r, k, a) => `.rtr[data-r="${r}"] .rts[data-k="${k}"] [data-tm=${a}]`;
  const shift = (r, k, r2, k2) => { let p = 0; edit(L => { p = TM.moveStep(L, r, k, r2, k2); }, () => stepQ(r2, p, 'rtgrip')); };
  // 消すときは、消す前のルート表を控えておき、上のボタンで元に戻せるようにする
  const kill = (t, fn, q) => { const s = sh(), was = JSON.stringify(s.route || null); edit(fn); tmBack = { s, t, fn: () => { const v = JSON.parse(was); if (v) s.route = v; else delete s.route; } }; paint(q || '[data-tm=undo]'); };
  d.addEventListener('click', e => {
    const b = e.target.closest('button[data-tm]'); if (!b) return; const [r, k] = at(b);
    switch (b.dataset.tm) {
      case 'rtadd': { const st = { at: b.dataset.at || 'その他', n: b.dataset.n }; let p = 0; edit(L => { p = L[r].steps.push(st) - 1; }, () => (st.n ? `.rtr[data-r="${r}"] .rta .btn` : stepQ(r, p, 'rtn'))); if (!b.dataset.at) writeAt(r, p); return; }
      case 'rtnew': { let p = 0; edit(L => { p = L.push(TM.blankRound()) - 1; }, () => `.rtr[data-r="${p}"] .rta .btn`); return; }
      case 'rtx': kill('消した行動を戻す', L => L[r].steps.splice(k, 1)); return;
      case 'rtdel': kill(`消した${r + 1}R目を戻す`, L => L.splice(r, 1)); return;
    }
  });
  // 文字を打っている間は描き直さない（打っている欄が消えないように）
  d.addEventListener('input', e => { const m = e.target.dataset.tm, s = sh(); if (!s || (m !== 'rtmemo' && m !== 'rtn')) return; const [r, k] = at(e.target), v = e.target.value;
    TM.editRoute(s, L => { if (m === 'rtmemo') L[r].memo = v; else L[r].steps[k].n = v; }); touch(); });
  d.addEventListener('change', e => { if (e.target.dataset.tm !== 'rtat') return; const [r, k] = at(e.target), v = e.target.value.trim(); if (!v) { if (e.target.matches('select')) writeAt(r, k); return; }
    const own = e.target.matches('input'); edit(L => { L[r].steps[k].at = v; }, stepQ(r, k, own ? 'rtn' : 'rtat')); });
  d.addEventListener('keydown', e => { if (!e.target.matches('.grip[data-tm]')) return; const [r, k] = at(e.target), L = TM.routeOf(sh());
    const to = { ArrowLeft: k > 0 && [r, k - 1], ArrowRight: k < L[r].steps.length - 1 && [r, k + 1], ArrowUp: r > 0 && [r - 1, k], ArrowDown: r < L.length - 1 && [r + 1, k] }[e.key];
    if (to === undefined) return; e.preventDefault(); if (to) shift(r, k, ...to); });
  // つかんで動かす：行動の左半分に重ねるとその前、右半分ならその後ろ。段の空いた所なら、その段の最後
  const mark = (el, c) => { d.querySelectorAll('.dropl,.dropr,.dropin').forEach(x => x.classList.remove('dropl', 'dropr', 'dropin')); if (el) el.classList.add(c); };
  const spot = e => { const R = e.target.closest && e.target.closest('.rtr'); if (!R) return null; const r = +R.dataset.r, x = e.target.closest('.rts');
    if (!x) return { r, k: null, el: R, c: 'dropin' };
    const b = x.querySelector('.rtc').getBoundingClientRect(), aft = e.clientX > b.left + b.width / 2; let k = +x.dataset.k + (aft ? 1 : 0); if (r === drag[0] && k > drag[1]) k--;
    return { r, k, el: x, c: aft ? 'dropr' : 'dropl' }; };
  d.addEventListener('dragstart', e => { const g = e.target.closest && e.target.closest('.grip[data-tm]'); if (!g) return; drag = at(g); const x = g.closest('.rts');
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(x.querySelector('.rtc'), 16, 16); x.classList.add('dragging'); });
  d.addEventListener('dragover', e => { if (!drag) return; const p = spot(e); mark(p && p.el, p && p.c); if (p) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
  d.addEventListener('drop', e => { if (!drag) return; e.preventDefault(); const p = spot(e), f = drag; drag = null; mark(); if (p) shift(...f, p.r, p.k); });
  d.addEventListener('dragend', () => { drag = null; mark(); d.querySelector('.dragging')?.classList.remove('dragging'); });
}
function tmBind(d) {
  rtBind(d);
  const spell = el => { const r = el.closest('tr[data-i]'); return r ? +r.dataset.i : -1; };
  // 動かしたあとも、同じ闘技・魔術の同じボタンを選んだままにする
  const act = (i, key, fn) => { const s = sh(); if (!s || !s.spells[i]) return; fn(s); tmBack = null; touch(); const y = d.scrollTop; tmRender(); d.scrollTop = y;
    const r = d.querySelector(`tr[data-i="${i}"]`); if (!r) return;
    const b = r.querySelector(`[data-tm="${key}"]`); (b && !b.disabled ? b : r.querySelector('[data-tm=to]')).focus({ preventScroll: true });
    r.scrollIntoView({ block: 'nearest' }); r.classList.add('tmhit'); };
  d.addEventListener('click', e => {
    if (e.target === d) { const b = d.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) d.close(); return; }
    const b = e.target.closest('button[data-tm]'), s = sh(); if (!b || !s) return; const k = b.dataset.tm;
    if (k.startsWith('rt')) return; // ルート表のボタンは rtBind で
    if (k === 'close') { d.close(); return; }
    if (k === 'tab') { tmTab = b.dataset.v; tmBack = null; tmRender(); d.scrollTop = 0; d.querySelector(`[data-tm=tab][data-v=${tmTab}]`).focus(); return; }
    if (k === 'reset') { const was = s.spells.map(x => [x, x.tl && { ...x.tl }]); TM.reset(s.spells); touch(); tmBack = { s, t: '動かした並びに戻す', fn: () => was.forEach(([x, t]) => { const memo = x.tl && x.tl.memo; if (t) x.tl = t; else delete x.tl; TM.setMemo(x, memo); }) }; tmRender(); d.querySelector('[data-tm=undo]').focus(); return; }
    if (k === 'undo') { // メモは、戻したあとに書いた分をそのまま残す
      if (tmBack && tmBack.s === s) tmBack.fn();
      tmBack = null; touch(); tmRender(); (d.querySelector('[data-tm=reset]') || d.querySelector('[data-tm=tab][aria-pressed=true]')).focus(); return; }
    const i = spell(b), at = TM.placed(s.spells[i]), pos = TM.groups(s.spells, WHEN).find(g => g.at === at).L.findIndex(v => v.i === i);
    act(i, k, () => TM.move(s.spells, i, at, WHEN, pos + (k === 'up' ? -1 : 1)));
  });
  d.addEventListener('change', e => { if (!e.target.matches('[data-tm=to]')) return; const i = spell(e.target), at = e.target.value; act(i, 'to', s => TM.move(s.spells, i, at, WHEN)); });
  d.addEventListener('input', e => { if (!e.target.matches('[data-tm=memo]')) return; const x = sh()?.spells[spell(e.target)]; if (x) { TM.setMemo(x, e.target.value); touch(); } });
  // 閉じたら、まとめに出しているメモを新しくし、開いたボタンへ戻る
  d.addEventListener('close', () => { tmDrag = null; if (S.view === 'sum') { renderSum(); $('#v-sum .tmopen')?.focus({ preventScroll: true }); } });
  // ---- つかんで動かす：行の上半分に重ねるとその前、下半分ならその後ろ。タイミングの見出しなら先頭、「まだないタイミング」ならそこへ
  const mark = (el, c) => { d.querySelectorAll('.dropa,.dropb,.dropin').forEach(x => x.classList.remove('dropa', 'dropb', 'dropin')); if (el) el.classList.add(c); };
  const spot = e => { const g = e.target.closest && e.target.closest('[data-at]'); if (!g) return null;
    const r = e.target.closest('tr[data-i]'); if (!r) return { at: g.dataset.at, pos: g.matches('tbody') ? 0 : null, el: g.querySelector('.tmg') || g, c: 'dropin' };
    const b = r.getBoundingClientRect(), after = e.clientY > b.top + b.height / 2, L = [...g.querySelectorAll('tr[data-i]')].filter(x => +x.dataset.i !== tmDrag);
    const k = L.indexOf(r); return k < 0 ? null : { at: g.dataset.at, pos: k + (after ? 1 : 0), el: r, c: after ? 'dropb' : 'dropa' }; };
  d.addEventListener('dragstart', e => { const h = e.target.closest && e.target.closest('.tmt .grip'); if (!h) return; const r = h.closest('tr'); tmDrag = +r.dataset.i;
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(r, 16, 16); r.classList.add('dragging'); });
  d.addEventListener('dragover', e => { if (tmDrag == null) return; const p = spot(e); mark(p && p.el, p && p.c); if (p) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
  d.addEventListener('drop', e => { if (tmDrag == null) return; e.preventDefault(); const p = spot(e), i = tmDrag; tmDrag = null; mark(); if (p) act(i, 'to', s => TM.move(s.spells, i, p.at, WHEN, p.pos)); });
  d.addEventListener('dragend', () => { tmDrag = null; mark(); });
}
