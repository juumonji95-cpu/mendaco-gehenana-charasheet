// タイミングまとめ：闘技・魔術をタイミング別に並べた表の小窓。つかんで動かす・↑↓・「移す」・メモ
const TM = window.DH_TIMING;
let tmDlg = null, tmBack = null, tmDrag = null; // tmBack：「並びを元に戻す」を取り消すための控え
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
  return `<tr data-i="${i}"><td class="tmn"><div><span class="tmgrip" draggable="true" title="つかんで動かす" aria-hidden="true">${I('move')}</span><div><b>${n}</b><small>${esc([x.art, x.rank && 'ランク' + x.rank].filter(Boolean).join('・'))}</small>${at !== from ? `<small class="tmfrom">元の機会：${esc(from)}</small>` : ''}</div></div></td>
    <td class="tme">${facts.length ? `<p class="tmf">${facts.map(([l, v]) => `<span>${l} <b>${esc(v)}</b></span>`).join('')}</p>` : ''}${x.eff ? `<p>${esc(x.eff)}</p>` : facts.length ? '' : '<p class="empty">—</p>'}</td>
    <td class="tmm"><textarea rows="1" maxlength="2000" data-tm="memo" aria-label="${n}のメモ" placeholder="メモ">${esc((x.tl && x.tl.memo) || '')}</textarea></td>
    <td class="tmv"><div><button type="button" class="ib" data-tm="up" aria-label="「${n}」を上へ"${k === 0 ? ' disabled' : ''}>${ICON.up}</button><button type="button" class="ib" data-tm="down" aria-label="「${n}」を下へ"${k === len - 1 ? ' disabled' : ''}>${ICON.down}</button><select data-tm="to" aria-label="「${n}」を別のタイミングへ移す" title="別のタイミングへ移す">${ats.map(a => `<option value="${esc(a)}"${a === at ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div></td></tr>`;
}
function tmRender() {
  const s = sh(); if (!s || !tmDlg) return;
  const G = TM.groups(s.spells, WHEN), ats = G.map(g => g.at), full = G.filter(g => g.L.length), none = G.filter(g => !g.L.length);
  tmDlg.innerHTML = `<div class="tmtop"><h3 id="tmdlg-h">タイミングまとめ<small>${esc(short(s.name) || '名前なし')}</small></h3>
      ${tmBack ? `<button type="button" class="btn sm" data-tm="undo">${I('undo-2')}動かした並びに戻す</button>` : TM.moved(s.spells) ? `<button type="button" class="btn sm" data-tm="reset">${I('rotate-ccw')}並びを元に戻す</button>` : ''}
      <button type="button" class="btn icon" data-tm="close" aria-label="閉じる">${I('x')}</button></div>
    <p class="snote tmhint">左の印をつかむか、右の↑↓と選ぶ欄で動かせます。動かしても、キャラシの「機会」は変わりません。</p>
    ${full.length ? `<table class="tmt"><thead><tr><th scope="col">闘技・魔術</th><th scope="col">効果</th><th scope="col">メモ</th><th scope="col">動かす</th></tr></thead>
      ${full.map(g => `<tbody data-at="${esc(g.at)}"><tr class="tmg"><th colspan="4" scope="rowgroup">${esc(g.at)}<small>${g.L.length}件</small></th></tr>${g.L.map((e, k) => tmRow(e, k, g.L.length, ats)).join('')}</tbody>`).join('')}</table>
      ${none.length ? `<div class="tmnone"><span>まだないタイミング</span>${none.map(g => `<span class="tmz" data-at="${esc(g.at)}">${esc(g.at)}</span>`).join('')}</div>` : ''}` : '<p class="empty">名前の入った闘技・魔術がありません</p>'}`;
}
function tmBind(d) {
  const spell = el => { const r = el.closest('tr[data-i]'); return r ? +r.dataset.i : -1; };
  // 動かしたあとも、同じ闘技・魔術の同じボタンを選んだままにする
  const act = (i, key, fn) => { const s = sh(); if (!s || !s.spells[i]) return; fn(s); tmBack = null; touch(); const y = d.scrollTop; tmRender(); d.scrollTop = y;
    const r = d.querySelector(`tr[data-i="${i}"]`); if (!r) return;
    const b = r.querySelector(`[data-tm="${key}"]`); (b && !b.disabled ? b : r.querySelector('[data-tm=to]')).focus({ preventScroll: true });
    r.scrollIntoView({ block: 'nearest' }); r.classList.add('tmhit'); };
  d.addEventListener('click', e => {
    if (e.target === d) { const b = d.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) d.close(); return; }
    const b = e.target.closest('button[data-tm]'), s = sh(); if (!b || !s) return; const k = b.dataset.tm;
    if (k === 'close') { d.close(); return; }
    if (k === 'reset') { const was = s.spells.map(x => [x, x.tl && { ...x.tl }]); TM.reset(s.spells); touch(); tmBack = { s, was }; tmRender(); d.querySelector('[data-tm=undo]').focus(); return; }
    if (k === 'undo') { // メモは、戻したあとに書いた分をそのまま残す
      if (tmBack && tmBack.s === s) tmBack.was.forEach(([x, t]) => { const memo = x.tl && x.tl.memo; if (t) x.tl = t; else delete x.tl; TM.setMemo(x, memo); });
      tmBack = null; touch(); tmRender(); d.querySelector('[data-tm=reset]')?.focus(); return; }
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
  d.addEventListener('dragstart', e => { const h = e.target.closest && e.target.closest('.tmgrip'); if (!h) return; const r = h.closest('tr'); tmDrag = +r.dataset.i;
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(r, 16, 16); r.classList.add('tmdrag'); });
  d.addEventListener('dragover', e => { if (tmDrag == null) return; const p = spot(e); mark(p && p.el, p && p.c); if (p) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
  d.addEventListener('drop', e => { if (tmDrag == null) return; e.preventDefault(); const p = spot(e), i = tmDrag; tmDrag = null; mark(); if (p) act(i, 'to', s => TM.move(s.spells, i, p.at, WHEN, p.pos)); });
  d.addEventListener('dragend', () => { tmDrag = null; mark(); d.querySelector('.tmdrag')?.classList.remove('tmdrag'); });
}
