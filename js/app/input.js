// 入力の受け取り：打った値をキャラシに入れて計算し直す、ツールチップ、「…」の小窓、お知らせ、数の欄の↑↓キー
function onEdit(e) {
  const el = e.target; if (!el.matches || !el.matches('#v-edit [data-p]')) return;
  const s = sh(); if (!s) return;
  const p = el.dataset.p;
  const cm = /^corruption\.(\d+)$/.exec(p);
  if (cm) { // 堕落Pは左から順にだけ埋まる（チェックの切りかえは change の1回だけで受ける）
    if (e.type !== 'change') return;
    s.corruption = C.corruptionAfterClick(s.corruption, Number(cm[1]), el.checked, C.calc(s).corruptionMax);
    $$('#v-edit [data-p^="corruption."]').forEach(b => { b.checked = !!s.corruption[Number(b.dataset.p.split('.')[1])]; });
    touch(); update(); return;
  }
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.hasAttribute('data-mod')) { const t = String(v).trim().replace(/^＋/, '+').replace(/^[−ー－]/, '-'); v = !t ? '' : /^[+-]/.test(t) ? t : '+' + t; }
  if (el.hasAttribute('data-lines')) v = String(v).split('\n');
  if (el.hasAttribute('data-datetxt') && e.type === 'change') { v = dateStr(v); if (el.value !== v) el.value = v; }
  if (el.hasAttribute('data-num')) { const t = numStr(v), x = Number(t); v = t === '' || !Number.isFinite(x) ? 0 : x;
    // PCの文字の欄で全角の数字などを入れたら、欄から離れたときに半角の数に直して見せる
    if (e.type === 'change' && el.hasAttribute('data-numtxt') && t !== '' && Number.isFinite(x) && el.value !== String(x)) el.value = String(x);
    // 範囲の外：計算には範囲の中の数を使う。欄から離れたとき（change）に欄も直して、理由を知らせる
    const b = boundsOf(p), c = b ? Math.min(b[1], Math.max(b[0], v)) : v;
    if (c !== v) {
      if (e.type === 'change') { el.value = c === 0 && el.hasAttribute('data-blank0') ? '' : String(c);
        const lb = el.getAttribute('aria-label') || 'この欄';
        toast(v < 0 && b[0] === 0 ? `${lb}にマイナスは入れられません。0にしました` : `${lb}は${b[0]}〜${b[1]}までです${b[2] ? `（${b[2]}）` : ''}。${c}にしました`, { kind: 'bad' }); }
      v = c;
    } }
  const renamed = /^connections\.\d+\.n$/.test(p) ? String(getP(s, p) || '') : null;
  setP(s, p, v);
  // 自分で足した一般技能の名前を変えたら、成長の記録でその技能を選んでいた回も新しい名前に付けかえる（伸ばした分が消えないように）
  if (renamed && String(v) && renamed !== String(v) && !D.GENERAL_SKILLS.some(x => x.n === renamed)
    && !s.connections.some(c => C.growthKey(c.n) === C.growthKey(renamed))) {
    s.growth.forEach(g => { if (C.growthKey(g.skill) === C.growthKey(renamed)) g.skill = String(v); });
  }
  if (p === 'pcNo') s.pcColor = ''; // 番号を選び直したら、その番号の色に
  if (p === 'armor.name') { // 防具を選んだら、重装ペナルティのチェックも合わせる
    const a = D.ARMORS[v]; s.armor.penalty = !!(a && a.penalty);
    const cb = $('#v-edit [data-p="armor.penalty"]'); if (cb) cb.checked = s.armor.penalty;
  }
  touch(); update();
  if (p === 'race') { // 種族で能力値Pの上限（5−基礎）が変わる。欄の数は書きかえず、超えていれば下の行で知らせる
    $$('#v-edit input[data-num]').forEach(x => { const b = P_RE.test(x.dataset.p) && boundsOf(x.dataset.p); if (!b) return;
      x.setAttribute('min', b[0]); x.setAttribute('max', b[1]); x.title = `${b[0]}〜${b[1]}の数`; });
  }
  if (p === 'race') { // 種族で堕落Pの数が変わる
    const box = $('#v-edit .corr'); if (box) box.outerHTML = corruptionBoxes(s);
  }
}
// 立ち絵：小さく並べた差分を押すと、キャラカードに使う1枚を切り替える
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.closest || !t.closest('#porBox') || !t.matches('[data-por-pick]')) return;
  const s = sh(); if (!s) return;
  s.portraitIndex = Number(t.value) || 0; touch(); redrawPortraits(); update(); $(`#porBox [data-por-pick][value="${s.portraitIndex}"]`)?.focus();
});
// 編集の闘技・魔術：「:::」の印をつかんで並べ替える（行の上半分に重ねるとその前、下半分ならその後ろ）
{
  let from = null;
  const rowAt = e => (e.target.closest ? e.target.closest('#v-edit [data-row^="spells-"]') : null), idx = r => +r.dataset.row.split('-')[1];
  const after = (e, r) => { const b = r.getBoundingClientRect(); return e.clientY > b.top + b.height / 2; };
  const clear = () => $$('#v-edit .dropa,#v-edit .dropb').forEach(x => x.classList.remove('dropa', 'dropb'));
  document.addEventListener('dragstart', e => { const g = e.target.closest && e.target.closest('#v-edit .grip'); if (!g) return; const r = rowAt(e); from = idx(r);
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(r.querySelector('.ihead'), 16, 16); r.classList.add('dragging'); });
  document.addEventListener('dragover', e => { if (from == null) return; clear(); const r = rowAt(e); if (!r) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; r.classList.add(after(e, r) ? 'dropb' : 'dropa'); });
  document.addEventListener('drop', e => { if (from == null) return; e.preventDefault(); const r = rowAt(e), i = from; from = null; clear(); const s = sh(); if (!r || !s || !s.spells[i]) return;
    let j = idx(r) + (after(e, r) ? 1 : 0); if (j > i) j--; if (j === i) return;
    const [x] = s.spells.splice(i, 1); s.spells.splice(j, 0, x); touch(); renderEdit(); $(`#v-edit [data-row="spells-${j}"] .itog`)?.focus({ preventScroll: true }); });
  document.addEventListener('dragend', () => { from = null; clear(); $$('#v-edit .dragging').forEach(x => x.classList.remove('dragging')); });
}
// 闘技・魔術の名前を変えたら（欄から離れたときに）、ルート表の同じ名前も付けかえる。同じ名前がほかにも残っているときは、そのまま
{
  let was = null; const nameOf = e => (e.target.matches && e.target.matches('#v-edit [data-p^="spells."][data-p$=".n"]') ? e.target : null);
  document.addEventListener('focusin', e => { const el = nameOf(e); if (el) was = el.value; });
  document.addEventListener('change', e => { const el = nameOf(e), s = sh(), to = el && el.value; if (!el || !s || !was || !to || was === to) return;
    if (!s.spells.some(x => x.n === was)) { TM.renameStep(s, was, to); touch(); } was = to; });
}
document.addEventListener('input', onEdit);
document.addEventListener('change', onEdit);
// マイナスにならない数の欄（能力値のPなど）では、「-」をはじめから打てないようにする。「e」「+」も数の欄では使わないので止める
document.addEventListener('keydown', e => {
  const el = e.target; if (!el.matches || !el.matches('#v-edit input[type=number][data-num]')) return;
  if (['e', 'E', '+'].includes(e.key) || (e.key === '-' && el.min !== '' && Number(el.min) >= 0)) e.preventDefault();
});

// 自動計算の数が変わったら、新しい数をすぐに出して、数字だけを一瞬光らせる（途中の数は見せない。読み間違いのもとになるため）。
// 前は数を数え上げていたが、フレームの時刻が開始より前になると途中の数が −829090 のように暴れたので、数え上げはやめた
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function countTo(el, txt) {
  const before = el.textContent;
  if (before === txt) return;
  el.textContent = txt;
  // 初めて描くとき（空・「—」）や、動きを減らす設定では光らせない
  if (!before || before === '—' || reduceMotion() || !el.isConnected) return;
  // 光らせ直しは、次のフレームでクラスをつけ直す（offsetWidth を読むと、そのたびに画面全体の配置を計算し直して重くなるため）
  el.classList.remove('bump'); cancelAnimationFrame(el._bumpF);
  el._bumpF = requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('bump')));
  clearTimeout(el._bumpT); el._bumpT = setTimeout(() => el.classList.remove('bump'), 700);
}

// ---- ツールチップ（Floating UI）：[data-tip] にマウスを乗せる・キーボードで選ぶ・タップすると説明が出る。Esc・外を押すと消える
{
  const F = window.FloatingUIDOM;
  const tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.className = 'tip-pop'; tipEl.setAttribute('role', 'tooltip'); tipEl.hidden = true; document.body.appendChild(tipEl);
  let cur = null, stop = null, hideT = 0, pin = false; // pin：押して開いた説明は、もう一度押す・外を押す・Escまで出したままにする
  const place = () => { if (!cur || !F) return; F.computePosition(cur, tipEl, { placement: 'top', middleware: [F.offset(8), F.flip(), F.shift({ padding: 8 })] }).then(({ x, y, placement }) => { tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; tipEl.dataset.side = placement; }); };
  const show = el => { clearTimeout(hideT); if (cur === el) return; hide(true); cur = el; tipEl.textContent = el.dataset.tip; tipEl.hidden = false; el.setAttribute('aria-describedby', 'tip'); el.setAttribute('aria-expanded', 'true');
    if (F) stop = F.autoUpdate(el, tipEl, place); requestAnimationFrame(() => tipEl.classList.add('on')); };
  function hide(now) { if (!cur) return; const el = cur; cur = null; pin = false; el.removeAttribute('aria-describedby'); el.setAttribute('aria-expanded', 'false'); if (stop) { stop(); stop = null; } tipEl.classList.remove('on'); if (now) tipEl.hidden = true; else hideT = setTimeout(() => { if (!cur) tipEl.hidden = true; }, 120); }
  const tg = e => e.target.closest && e.target.closest('[data-tip]');
  document.addEventListener('pointerover', e => { const el = tg(e); if (el && e.pointerType === 'mouse') show(el); });
  document.addEventListener('pointerout', e => { const el = tg(e); if (el && el === cur && !pin && e.pointerType === 'mouse' && !el.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', e => { const el = tg(e); if (el) show(el); else hide(); });
  document.addEventListener('focusout', e => { if (tg(e) === cur) hide(); });
  document.addEventListener('click', e => { const el = tg(e); if (el) { e.preventDefault(); if (cur === el && pin) hide(); else { show(el); pin = true; } } else if (cur) hide(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { hide(); } });
  addEventListener('scroll', () => { if (cur && !cur.matches(':focus')) hide(); }, { passive: true });
}

// 欄に入りきらない文は、マウスを乗せると全文が出る（数の範囲を出している欄はそのまま）
document.addEventListener('pointerover', e => { const el = e.target; if (!el.matches || !el.matches('#v-edit input[type="text"]:not([data-numtxt])')) return;
  if (el.scrollWidth > el.clientWidth + 1) el.title = el.value; else if (el.title) el.title = ''; });

// ---- 一覧のカードの「…」の小窓（popover）：「…」の下に置き（スクロールしても付いていく）、開いたら1つ目の項目へ。項目を押したら閉じる
{
  const stops = new Map();
  document.addEventListener('toggle', e => {
    const m = e.target; if (!m.matches || !m.matches('.menu[popover]')) return;
    if (e.newState !== 'open') { stops.get(m)?.(); stops.delete(m); return; }
    const btn = document.querySelector(`[popovertarget="${m.id}"]`), F = window.FloatingUIDOM;
    if (btn && F) { const place = () => F.computePosition(btn, m, { strategy: 'fixed', placement: 'bottom-end', middleware: [F.offset(6), F.flip(), F.shift({ padding: 8 })] }).then(({ x, y }) => { m.style.left = x + 'px'; m.style.top = y + 'px'; });
      stops.set(m, F.autoUpdate(btn, m, place)); }
    m.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
  }, true);
  document.addEventListener('click', e => { const it = e.target.closest && e.target.closest('.menu[popover] button'); if (it) { const m = it.closest('[popover]'); try { m.hidePopover(); } catch (_) {} } }, true);
}

window.DH_TOAST = (m, o) => toast(m, o);
// お知らせ（トースト）：画面の下に出て数秒で消える。「元に戻す」をつけられる。マウスを乗せている間・フォーカス中は消えない。
// kind：'ok'（できた）・'bad'（できなかった）・'info'（知らせ）でアイコンと色が変わる
// ボタンをふさがないように：ふつうの知らせは4秒で消え、×以外の所は下のボタンへ押し通せる（「元に戻す」つきは8秒・押し通さない）。
// 画面を切り替えたら消す。出ている間は、ページの下に知らせの高さぶんの余白をとって、いちばん下のボタンもスクロールで出せるようにする
function toast(msg, { undo, keep = false, ms = undo ? 8000 : 4000, kind = 'ok' } = {}) {
  const list = $('#toasts'); if (!list) return;
  // 同じ知らせが続いたら、前のものを消して1つにまとめる
  // 「元に戻す」のない知らせは、新しいものに置き換える（重なって画面をふさがないように）
  [...list.children].forEach(x => { if (!x.dataset.undo || (!undo && x.dataset.msg === msg)) x.remove(); });
  // 出すのは2つまで。ただし「元に戻す」は、ふつうの知らせでは押し出さない。keep つき（キャラシの削除）は、時間がくるまで残す
  const olds = [...list.children].filter(x => !x.dataset.keep && !x.classList.contains('leaving'));
  if (undo && !keep) while (olds.length >= 2) olds.pop().remove();
  const li = document.createElement('li'); li.className = 'toast ' + kind + (undo ? ' has-undo' : ''); li.dataset.msg = msg; li.dataset.t = Date.now(); if (undo) li.dataset.undo = '1'; if (keep) li.dataset.keep = '1';
  li.innerHTML = `${I(kind === 'bad' ? 'circle-x' : kind === 'info' ? 'info' : 'circle-check')}<span></span>${undo ? `<button type="button" class="btn sm">${I('undo-2')}元に戻す</button>` : ''}<button type="button" class="ib" aria-label="お知らせを閉じる">${I('x')}</button>`;
  li.querySelector('span').textContent = msg;
  const close = () => { li.classList.add('leaving'); setTimeout(() => { li.remove(); toastRoom(); }, 200); };
  let t = setTimeout(close, ms); const hold = () => clearTimeout(t), resume = () => { clearTimeout(t); t = setTimeout(close, 2500); };
  li.addEventListener('mouseenter', hold); li.addEventListener('mouseleave', resume); li.addEventListener('focusin', hold); li.addEventListener('focusout', resume);
  const [ub, xb] = li.querySelectorAll('button'); if (undo) ub.addEventListener('click', () => { close(); undo(); }); (undo ? xb : ub).addEventListener('click', close);
  list.prepend(li); toastRoom();
}
// 知らせが出ている間の、ページ下の余白（--toast-h）
function toastRoom() { const list = $('#toasts'); const h = list && list.children.length ? list.offsetHeight + 16 : 0; document.documentElement.style.setProperty('--toast-h', h + 'px'); }
// 画面を切り替えたら、前の画面で出た知らせは消す（切り替えと同時に出したものと、できなかった知らせは残す）
function clearToasts() { const list = $('#toasts'); if (!list) return; const now = Date.now();
  [...list.children].forEach(x => { if (!x.classList.contains('bad') && now - Number(x.dataset.t || 0) > 600) x.remove(); }); toastRoom(); }
// 数値欄：マウスのホイールで値が変わらないように（フォーカス中にホイールを回したら、入力から外す）
// PCの数の欄（文字の欄）でも、↑↓キーで1ずつ増減できるように（type="number" と同じ手ざわり。Shift＋↑↓で10ずつ）
document.addEventListener('keydown', e => {
  const el = e.target; if (!(e.key === 'ArrowUp' || e.key === 'ArrowDown') || !el.matches || !el.matches('input[data-numtxt]') || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const cur = Number(numStr(el.value)) || 0, lo = el.getAttribute('min'), hi = el.getAttribute('max');
  let v = cur + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
  if (lo !== null && lo !== '' && v < Number(lo)) v = Number(lo); if (hi !== null && hi !== '' && v > Number(hi)) v = Number(hi);
  if (v === cur && el.value !== '') return;
  el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
});
document.addEventListener('wheel', e => { const el = e.target; if (el.matches && el.matches('input[type=number]') && document.activeElement === el) el.blur(); }, { passive: true });
document.addEventListener('toggle', e => { if (e.target.id === 'howd') S.howOpen = e.target.open; }, true);
