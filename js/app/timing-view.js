// タイミングまとめの小窓：闘技・魔術をタイミング別に並べた表（つかんで動かす・↑↓・「移す」）と、ラウンドごとのルート表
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
    ${full.length ? `<table class="tmt"><thead><tr><th scope="col">闘技・魔術</th><th scope="col">効果</th><th scope="col">動かす</th></tr></thead>
      ${full.map(g => `<tbody data-at="${esc(g.at)}"><tr class="tmg"><th colspan="3" scope="rowgroup">${esc(g.at)}<small>${g.L.length}件</small></th></tr>${g.L.map((e, k) => tmRow(e, k, g.L.length, ats)).join('')}</tbody>`).join('')}</table>
      ${none.length ? `<div class="tmnone"><span>まだないタイミング</span>${none.map(g => `<span class="tmz" data-at="${esc(g.at)}">${esc(g.at)}</span>`).join('')}</div>` : ''}` : '<p class="empty">名前の入った闘技・魔術がありません</p>'}`;
}
// ---- ルート表：1段が1ラウンド。使う順に矢印でつなぎ、右にメモ、下の「＋」で次のラウンド。同じタイミングの行動は上下に重ねられる
const RT_INIT = 'イニシアチブ確認タイミング', rtAt = a => (a === RT_INIT ? 'イニシアチブ' : a); // 長いので、ルート表では短く出す（中身は同じ）
function rtHtml(s, G, ats) {
  const L = TM.routeOf(s), all = [...new Set([...ats, ...L.flatMap(r => r.steps.map(x => x.at))])];
  return `<p class="snote tmhint">「行動を足す」で、使う順に並びます。${I('list')}で選び直し、${I('plus')}で同じタイミングの行動を下に重ねます。「:::」をつかむと、前後・上下・別のラウンドへ動かせます。</p>
    <ol class="rt">${L.map((r, i) => { let k = 0; return `<li class="rtr" data-r="${i}"><div class="rth"><b>${i + 1}R目</b>${L.length > 1 ? `<button type="button" class="ib del" data-tm="rtdel" aria-label="${i + 1}R目を消す">${ICON.del}</button>` : ''}</div>
      <ol class="rtf">${TM.cols(r.steps).map((c, j) => { const k0 = k; k += c.length; return rtCol(s, c, j, k0, all); }).join('')}<li class="rta"><button type="button" class="btn sm" data-tm="rtnewstep" aria-haspopup="true">${ICON.plus}行動を足す</button></li></ol>
      <label class="rtm"><span>メモ</span><textarea rows="2" maxlength="2000" data-tm="rtmemo" aria-label="${i + 1}R目のメモ">${esc(r.memo)}</textarea></label></li>`; }).join('')}</ol>
    <button type="button" class="btn rtplus" data-tm="rtnew">${ICON.plus}${L.length + 1}R目を足す</button>
    <div class="menu rtmenu" id="rtMenu" popover role="group"></div><div class="tip-pop rttip" id="rtTip" popover="manual" role="tooltip"></div>`;
}
// 1列：上にタイミング、下に行動の箱（重ねたら2つ以上）。箱の大きさは、中身の長さで変わらない
function rtCol(s, c, j, k0, all) {
  return `<li class="rts" data-c="${j}" data-k="${k0}"><div class="rtg"><select data-tm="rtat" aria-label="${j + 1}列目のタイミング">${all.map(a => `<option value="${esc(a)}"${a === c[0].at ? ' selected' : ''}>${esc(rtAt(a))}</option>`).join('')}<option value="">自分で書く</option></select>${c.map((x, i) => rtStep(s, x, k0 + i, i)).join('')}</div></li>`;
}
function rtStep(s, x, k, row) {
  const n = esc(x.n || `${k + 1}つ目の行動`), sp = s.spells.find(y => y.n && y.n === x.n), f = sp ? [['消費', sp.cost], ['時間', sp.time]].filter(([, v]) => String(v ?? '').trim()) : [];
  return `<div class="rtc" data-k="${k}" data-row="${row}"><div class="rtt"><button type="button" class="grip" draggable="true" data-tm="rtgrip" title="つかんで動かす" aria-label="「${n}」を動かす（矢印キーで前後・上下へ。Shift＋左右で、となりの列に重ねる）">${I('grip-horizontal')}</button><button type="button" class="ib" data-tm="rtpick" aria-haspopup="true" title="行動を選び直す" aria-label="「${n}」を選び直す">${I('list')}</button><button type="button" class="ib" data-tm="rtunder" aria-haspopup="true" title="同じタイミングの行動を下に重ねる" aria-label="「${n}」の列の下に、行動を重ねる">${ICON.plus}</button><button type="button" class="ib del" data-tm="rtx" title="消す" aria-label="「${n}」を消す">${I('x')}</button></div>
    <input type="text" data-tm="rtn" maxlength="100" value="${esc(x.n)}" placeholder="行動の名前" autocomplete="off" aria-label="${k + 1}つ目の行動の名前">
    <p class="rtv">${f.map(([l, v]) => `<span><span class="sr">${l}</span>${esc(v)}</span>`).join('')}</p></div>`;
}
function rtBind(d) {
  let drag = null, pick = null; // drag：つかんでいる行動 [ラウンド, 番目]。pick：一覧で選んだものを入れる所 { r, k, mode }
  const at = el => { const r = el.closest('.rtr'), k = el.closest('.rtc') || el.closest('.rts'); return [r ? +r.dataset.r : -1, k ? +k.dataset.k : -1]; };
  const paint = q => { const y = d.scrollTop; tmRender(); d.scrollTop = y; const el = q && d.querySelector(q); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); } };
  const edit = (fn, q) => { const s = sh(); if (!s) return; tmBack = null; TM.editRoute(s, fn); touch(); paint(typeof q === 'function' ? q() : q); };
  const stepQ = (r, k, a) => `.rtr[data-r="${r}"] .rtc[data-k="${k}"] [data-tm=${a}]`;
  // 番目 k の行動が、何列目の上から何番目か
  const place = (r, k) => { const x = d.querySelector(`.rtr[data-r="${r}"] .rtc[data-k="${k}"]`), c = x.closest('.rts'); return { c: +c.dataset.c, row: +x.dataset.row, n: c.querySelectorAll('.rtc').length, cols: x.closest('.rtf').querySelectorAll('.rts').length }; };
  // タイミングを自分で書く：選ぶ欄を文字の欄に替え、欄から離れたら決める（空なら前のまま）
  const writeAt = (r, k) => { const c = d.querySelector(`.rtr[data-r="${r}"] .rtc[data-k="${k}"]`), sel = c && c.closest('.rts').querySelector('select'); if (!sel) return;
    const i = document.createElement('input'); i.type = 'text'; i.maxLength = 40; i.placeholder = 'タイミング'; i.autocomplete = 'off'; i.dataset.tm = 'rtat';
    i.setAttribute('aria-label', 'タイミングを自分で書く'); sel.replaceWith(i); i.focus();
    i.addEventListener('blur', () => { if (!i.value.trim() && i.isConnected) setTimeout(() => { if (i.isConnected) paint(); }, 0); }); };
  const shift = (r, k, r2, c, row) => { let p = 0; edit(L => { p = TM.moveStep(L, r, k, r2, c, row); }, () => stepQ(r2, p, 'rtgrip')); };
  // 消すときは、消す前のルート表を控えておき、上のボタンで元に戻せるようにする
  const kill = (t, fn) => { const s = sh(), was = JSON.stringify(s.route || null); edit(fn); tmBack = { s, t, fn: () => { const v = JSON.parse(was); if (v) s.route = v; else delete s.route; } }; paint('[data-tm=undo]'); };
  // 行動の一覧：自由に書く・武器攻撃・闘技・魔術（タイミング別）。mode は new（最後に足す）・under（下に重ねる）・pick（選び直す）
  const openMenu = (b, mode) => {
    const s = sh(), m = d.querySelector('#rtMenu'), F = window.FloatingUIDOM; if (!s || !m) return;
    const [r, k] = at(b), L = TM.routeOf(s), own = mode === 'new' ? '' : L[r].steps[k].at, fixed = mode === 'under' || (mode === 'pick' && place(r, k).n > 1); // fixed：列のタイミングのまま
    pick = { r, k, mode };
    const G = TM.groups(s.spells, WHEN).filter(g => g.L.length), ats = [...new Set([...WHEN, ...G.map(g => g.at), ...L.flatMap(x => x.steps.map(y => y.at))])];
    if (own) G.sort((x, y) => (y.at === own) - (x.at === own)); // 同じタイミングのものを先に
    const it = (a, n, t) => `<button type="button" data-tm="rtset" data-at="${esc(a)}" data-n="${esc(n)}">${t || esc(n)}</button>`;
    m.setAttribute('aria-label', mode === 'pick' ? '行動を選び直す' : mode === 'under' ? '下に重ねる行動' : `${r + 1}R目に足す行動`);
    m.innerHTML = `${fixed ? it(own, '', `${I('pencil')}自由に書く`) : `<p class="hnote">タイミングを選んで、自由に書く</p><div class="rtats">${ats.map(a => it(a, '', esc(rtAt(a)))).join('')}${it('', '', `${I('pencil')}タイミングも書く`)}</div>`}
      <p class="hnote">よく使う行動</p>${it('標準', '武器攻撃')}${G.map(g => `<p class="hnote">${esc(rtAt(g.at))}</p>${g.L.map(e => it(g.at, e.x.n)).join('')}`).join('')}`;
    tipHide(); m.showPopover(); m.scrollTop = 0;
    if (F) { const stop = F.autoUpdate(b, m, () => F.computePosition(b, m, { strategy: 'fixed', placement: 'bottom-start', middleware: [F.offset(6), F.flip(), F.shift({ padding: 8 })] }).then(({ x, y }) => { m.style.left = x + 'px'; m.style.top = y + 'px'; }));
      m.ontoggle = e => { if (e.newState === 'closed') stop(); }; }
  };
  // 箱にマウスを乗せる（キーボードでは箱のボタンを選ぶ）と、闘技・魔術の名前と効果が出る。ほかの行動は、名前が箱に入りきらないときだけ名前を出す。
  // ふだんのツールチップ（input.js）は小窓の後ろに隠れるので、小窓の中の popover で出す
  let tipBox = null, tipT = 0, tipStop = null;
  const tipHide = () => { clearTimeout(tipT); tipBox = null; if (tipStop) { tipStop(); tipStop = null; } const t = d.querySelector('#rtTip'); if (t && t.matches(':popover-open')) { t.classList.remove('on'); t.hidePopover(); } };
  const tipShow = box => {
    if (box === tipBox) return; tipHide(); tipBox = box;
    tipT = setTimeout(() => {
      const s = sh(), t = d.querySelector('#rtTip'), F = window.FloatingUIDOM, m = d.querySelector('#rtMenu'); if (!s || !t || !F || !box.isConnected || drag || (m && m.matches(':popover-open'))) return;
      const i = box.querySelector('[data-tm=rtn]'), n = i.value, sp = n && s.spells.find(y => y.n === n); if (!sp && i.scrollWidth <= i.clientWidth + 1) return;
      t.innerHTML = `<b>${esc(n)}</b>${sp ? `<p>${sp.eff ? esc(sp.eff) : '効果は、まだ書かれていません'}</p>` : ''}`; t.showPopover();
      tipStop = F.autoUpdate(box, t, () => F.computePosition(box, t, { strategy: 'fixed', placement: 'top', middleware: [F.offset(8), F.flip(), F.shift({ padding: 8 })] }).then(({ x, y }) => { t.style.left = x + 'px'; t.style.top = y + 'px'; t.classList.add('on'); }));
    }, 150);
  };
  d.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('.rtc'); if (b) tipShow(b); else tipHide(); });
  d.addEventListener('pointerleave', tipHide);
  d.addEventListener('focusin', e => { const b = e.target.closest('.rtc'); if (b && e.target.matches('button:focus-visible')) tipShow(b); });
  d.addEventListener('focusout', e => { if (e.target.closest('.rtc')) tipHide(); });
  ['pointerdown', 'input', 'dragstart', 'close'].forEach(v => d.addEventListener(v, tipHide));
  d.addEventListener('click', e => {
    const b = e.target.closest('button[data-tm]'); if (!b) return; const [r, k] = at(b);
    switch (b.dataset.tm) {
      case 'rtnewstep': openMenu(b, 'new'); return;
      case 'rtpick': openMenu(b, 'pick'); return;
      case 'rtunder': openMenu(b, 'under'); return;
      case 'rtset': { const o = pick; if (!o) return; pick = null; const st = { at: b.dataset.at || 'その他', n: b.dataset.n }; let p = o.k;
        edit(L => { if (o.mode === 'pick') TM.pickStep(L[o.r], o.k, st); else p = TM.addStep(L[o.r], st, o.mode === 'under' ? o.k : null); },
          () => (!st.n ? stepQ(o.r, p, 'rtn') : o.mode === 'new' ? `.rtr[data-r="${o.r}"] .rta .btn` : stepQ(o.r, p, 'rtpick')));
        if (!b.dataset.at) writeAt(o.r, p); return; }
      case 'rtnew': { let p = 0; edit(L => { p = L.push(TM.blankRound()) - 1; }, () => `.rtr[data-r="${p}"] .rta .btn`); return; }
      case 'rtx': kill('消した行動を戻す', L => TM.removeStep(L[r], k)); return;
      case 'rtdel': kill(`消した${r + 1}R目を戻す`, L => L.splice(r, 1)); return;
    }
  });
  // 文字を打っている間は描き直さない（打っている欄が消えないように）。名前は、欄から離れたら消費と時間を出し直す
  d.addEventListener('input', e => { const m = e.target.dataset.tm, s = sh(); if (!s || (m !== 'rtmemo' && m !== 'rtn')) return; const [r, k] = at(e.target), v = e.target.value;
    TM.editRoute(s, L => { if (m === 'rtmemo') L[r].memo = v; else L[r].steps[k].n = v; }); touch(); });
  d.addEventListener('change', e => { const m = e.target.dataset.tm; if (m !== 'rtat' && m !== 'rtn') return; const [r, k] = at(e.target), v = e.target.value.trim(), s = sh();
    if (m === 'rtn') { const box = e.target.closest('.rtc'), t = document.createElement('div'); t.innerHTML = rtStep(s, TM.routeOf(s)[r].steps[k], k, 0); box.querySelector('.rtv').replaceWith(t.querySelector('.rtv')); return; }
    if (!v) { if (e.target.matches('select')) writeAt(r, k); return; }
    const own = e.target.matches('input'); edit(L => TM.setAt(L[r], k, v === 'イニシアチブ' ? RT_INIT : v), own ? stepQ(r, k, 'rtn') : `.rtr[data-r="${r}"] .rts[data-k="${k}"] select`); });
  // 「:::」を選んで矢印キー：←→は前後の列へ（重ねた列からは外へ）、↑↓は重ねた中の上下か、上下のラウンドへ。Shift＋←→は、となりの列に重ねる
  d.addEventListener('keydown', e => { if (!e.target.matches('.grip[data-tm]') || !/^Arrow/.test(e.key)) return; e.preventDefault();
    const [r, k] = at(e.target), L = TM.routeOf(sh()), { c, row, n, cols } = place(r, k), end = R2 => (c < TM.cols(L[R2].steps).length ? c : null);
    const left = e.key === 'ArrowLeft', right = e.key === 'ArrowRight';
    if (e.shiftKey && (left || right)) { const t = c + (left ? -1 : 1); if (t >= 0 && t < cols) shift(r, k, r, t, Infinity); return; }
    if (left) { if (n > 1) shift(r, k, r, c); else if (c > 0) shift(r, k, r, c - 1); }
    else if (right) { const t = n > 1 ? c + 1 : c + 2; if (n > 1 || c < cols - 1) shift(r, k, r, t < cols ? t : null); }
    else if (e.key === 'ArrowUp') { if (row > 0) shift(r, k, r, c, row - 1); else if (r > 0) shift(r, k, r - 1, end(r - 1)); }
    else if (row < n - 1) shift(r, k, r, c, row + 2); else if (r < L.length - 1) shift(r, k, r + 1, end(r + 1)); });
  // つかんで動かす：箱の左右の端に重ねるとその前・後ろの列に、箱の上半分・下半分ならその上・下に重ねる。段の空いた所なら最後
  const mark = (el, c) => { d.querySelectorAll('.dropl,.dropr,.dropt,.dropd,.dropin').forEach(x => x.classList.remove('dropl', 'dropr', 'dropt', 'dropd', 'dropin')); if (el) el.classList.add(c); };
  const spot = e => { const R2 = e.target.closest && e.target.closest('.rtr'); if (!R2) return null; const r = +R2.dataset.r, col = e.target.closest('.rts');
    if (!col) return { r, el: R2, m: 'dropin' };
    const g = col.querySelector('.rtg').getBoundingClientRect(), fx = (e.clientX - g.left) / g.width, c = +col.dataset.c, x = e.target.closest('.rtc');
    if (!x || fx < .25 || fx > .75) { const aft = fx > .5, last = c + 1 >= col.parentElement.querySelectorAll('.rts').length; return { r, c: aft ? (last ? null : c + 1) : c, el: col, m: aft ? 'dropr' : 'dropl' }; }
    const b = x.getBoundingClientRect(), dn = e.clientY > b.top + b.height / 2; return { r, c, row: +x.dataset.row + (dn ? 1 : 0), el: x, m: dn ? 'dropd' : 'dropt' }; };
  d.addEventListener('dragstart', e => { const g = e.target.closest && e.target.closest('.grip[data-tm]'); if (!g) return; drag = at(g); const x = g.closest('.rtc');
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(x, 16, 16); x.classList.add('dragging'); });
  d.addEventListener('dragover', e => { if (!drag) return; const p = spot(e); mark(p && p.el, p && p.m); if (p) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
  d.addEventListener('drop', e => { if (!drag) return; e.preventDefault(); const p = spot(e), f = drag; drag = null; mark(); if (p) shift(...f, p.r, p.c, p.row); });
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
    if (k === 'reset') { const was = s.spells.map(x => [x, x.tl && { ...x.tl }]); TM.reset(s.spells); touch(); tmBack = { s, t: '動かした並びに戻す', fn: () => was.forEach(([x, t]) => { if (t) x.tl = t; else delete x.tl; }) }; tmRender(); d.querySelector('[data-tm=undo]').focus(); return; }
    if (k === 'undo') {
      if (tmBack && tmBack.s === s) tmBack.fn();
      tmBack = null; touch(); tmRender(); (d.querySelector('[data-tm=reset]') || d.querySelector('[data-tm=tab][aria-pressed=true]')).focus(); return; }
    const i = spell(b), at = TM.placed(s.spells[i]), pos = TM.groups(s.spells, WHEN).find(g => g.at === at).L.findIndex(v => v.i === i);
    act(i, k, () => TM.move(s.spells, i, at, WHEN, pos + (k === 'up' ? -1 : 1)));
  });
  d.addEventListener('change', e => { if (!e.target.matches('[data-tm=to]')) return; const i = spell(e.target), at = e.target.value; act(i, 'to', s => TM.move(s.spells, i, at, WHEN)); });
  d.addEventListener('close', () => { tmDrag = null; });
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
