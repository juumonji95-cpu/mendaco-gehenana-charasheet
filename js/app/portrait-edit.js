// 立ち絵：編集画面の欄と、位置と大きさを調整する小窓
// 立ち絵：選んでいる1枚をアーチ窓で見せる（押すと位置と大きさの調整）。差分が2枚以上なら、小さく並べて押すと切り替え
const PW = 380, PH = 600;
const porName = (q, i) => (q && q.name) || `${i + 1}枚目`;
const archSvg = (q, id, empty = '') => `<svg viewBox="0 0 ${PW} ${PH}" aria-hidden="true"><defs><clipPath id="${id}"><path d="${DH_PORTRAIT.arch(PW, PH)}"/></clipPath></defs><path class="porbg" d="${DH_PORTRAIT.arch(PW, PH)}"/>${q ? `<g clip-path="url(#${id})">${DH_PORTRAIT.svgImage(q, PW, PH)}</g>` : empty}<path class="poredge" d="${DH_PORTRAIT.arch(PW, PH)}"/></svg>`;
function portraitUi(s) {
  const L = s.portraits || [], cur = Math.min(s.portraitIndex | 0, Math.max(0, L.length - 1)), max = ST.PORTRAIT_MAX, q = L[cur];
  return `<button type="button" class="porbig" data-act="${q ? 'porEdit' : 'porAdd'}" style="--pc:${pcc(s)}" aria-label="${q ? `立ち絵（${esc(porName(q, cur))}）の位置と大きさを変える` : '立ち絵を足す'}">${archSvg(q, 'porclip-f')}${q ? '' : `<span>${I('image-plus')}立ち絵を<br>足す</span>`}</button>
      <div class="porside">
        <button type="button" class="btn" data-act="porAdd"${L.length >= max ? ' disabled' : ''}>${I('image-plus')}${L.length ? '差分を足す' : '立ち絵を足す'}</button>
        ${q ? `<button type="button" class="btn" data-act="porEdit">${I('move')}位置と大きさ</button>` : ''}
        ${L.length > 1 ? `<div class="porlist" role="radiogroup" aria-label="キャラカードに使う立ち絵">${L.map((x, i) => `<label class="porth" title="${esc(porName(x, i))}" style="--pc:${pcc(s)}"><input type="radio" name="porpick" value="${i}" data-por-pick${i === cur ? ' checked' : ''} aria-label="${esc(porName(x, i))}の立ち絵を使う">${archSvg(x, 'porclip-t' + i)}</label>`).join('')}</div>` : ''}
        ${L.some(x => !String(x.src).startsWith('data:')) ? `<p class="msg bad" role="status">${I('circle-x')}画像を読み出せない立ち絵があります。消して入れ直してください（書き出すファイルには入りません）</p>` : ''}
        <p class="hint">${q ? '立ち絵を押すと、位置と大きさを変えられます' : 'キャラカードの窓に入ります'}</p>
      </div>`;
}
const redrawPortraits = () => { const box = $('#porBox'), s = sh(); if (box && s) box.innerHTML = portraitUi(s); if (porDlg && porDlg.open) peRender(); };

// ---- 立ち絵の調整（ドラッグで位置・ホイールや指2本で大きさ・差分の名前・画像の変更）
// 位置と大きさは数（倍率とずらした量）だけを保存して、画像は切り抜かない
let porDlg = null, porMode = 'add', porFileEl = null;
const peCur = () => { const s = sh(); return s && s.portraits.length ? s.portraits[Math.min(s.portraitIndex | 0, s.portraits.length - 1)] : null; };
function porFile() {
  if (porFileEl) return porFileEl;
  porFileEl = document.createElement('input'); porFileEl.type = 'file'; porFileEl.accept = 'image/*'; porFileEl.hidden = true; porFileEl.id = 'porFile';
  document.body.appendChild(porFileEl);
  porFileEl.addEventListener('change', async () => {
    const t = porFileEl; if (!t.files || !t.files[0]) return;
    const file = t.files[0], mode = porMode; t.value = '';
    const s = sh(); if (!s) return;
    let src, a; try { src = await DH_PORTRAIT.shrink(file); a = await DH_PORTRAIT.aspect(src); } catch (err) { toast(err && err.message || '画像を読めませんでした', { kind: 'bad' }); return; }
    if (sh() !== s) return;
    // 先に IndexedDB へ置く（置けたら、ブラウザ保存には目印だけが入るので、容量がいっぱいになりにくい）
    try { await ST.putImage(src); } catch (err) { /* 置けない環境では、これまでどおりブラウザ保存に直接入れる */ }
    if (sh() !== s) return;
    const frameDef = a > 0 ? { a, x: 0, y: 0, z: 1 } : {};
    if (mode === 'replace' && s.portraits.length) {
      const at = Math.min(s.portraitIndex | 0, s.portraits.length - 1), before = s.portraits[at];
      s.portraits[at] = Object.assign({ id: before.id, src, name: before.name || '' }, frameDef); touch();
      if (!saveNow(true)) { s.portraits[at] = before; saveNow(); toast('ブラウザの保存の容量がいっぱいで、画像を変えられませんでした。ほかの立ち絵を消すか、別の画像にしてください', { kind: 'bad', ms: 10000 }); }
      else toast(`画像を変えました（約${DH_PORTRAIT.kb(src)}KB）`);
      redrawPortraits(); update(); return;
    }
    if (s.portraits.length >= ST.PORTRAIT_MAX) { toast(`立ち絵は${ST.PORTRAIT_MAX}枚までです`, { kind: 'bad' }); return; }
    s.portraits.push(Object.assign({ id: ST.newId(), src, name: s.portraits.length ? '' : '通常' }, frameDef)); s.portraitIndex = s.portraits.length - 1; touch();
    if (!saveNow(true)) {
      s.portraits.pop(); s.portraitIndex = Math.max(0, s.portraits.length - 1); saveNow();
      toast('ブラウザの保存の容量がいっぱいで、立ち絵を足せませんでした。ほかの立ち絵を消すか、別の画像にしてください', { kind: 'bad', ms: 10000 });
      redrawPortraits(); update(); return;
    }
    toast(`立ち絵を足しました（約${DH_PORTRAIT.kb(src)}KB）`);
    redrawPortraits(); update(); peOpen();
  });
  return porFileEl;
}
function pePick(mode) { porMode = mode; porFile().click(); }

function peEnsure() {
  if (porDlg) return porDlg;
  porDlg = document.createElement('dialog'); porDlg.className = 'pordlg'; porDlg.id = 'porDlg'; porDlg.setAttribute('aria-labelledby', 'pordlg-h');
  const A = DH_PORTRAIT.arch(PW, PH), g = [1, 2].map(k => `<line x1="${PW * k / 3}" y1="0" x2="${PW * k / 3}" y2="${PH}"/><line x1="0" y1="${PH * k / 3}" x2="${PW}" y2="${PH * k / 3}"/>`).join('');
  porDlg.innerHTML = `<div class="pordlg-in">
      <div class="pordlg-top"><h3 id="pordlg-h">立ち絵の位置と大きさ</h3><button type="button" class="btn icon" data-pe="close" aria-label="閉じる">${I('x')}</button></div>
      <div class="pe-stage" tabindex="0" role="group" aria-label="立ち絵の位置。矢印キーで動かす、＋と−で大きさ、0でリセット" aria-describedby="pe-how">
        <svg viewBox="-80 -36 ${PW + 160} ${PH + 72}"><defs><clipPath id="pe-clip"><path d="${A}"/></clipPath></defs>
          <path class="porbg" d="${A}"/><g class="pe-ghost"></g><g clip-path="url(#pe-clip)" class="pe-in"></g>
          <g class="pe-grid" clip-path="url(#pe-clip)" hidden>${g}<line class="mid" x1="${PW / 2}" y1="0" x2="${PW / 2}" y2="${PH}"/></g><path class="poredge" d="${A}"/></svg>
      </div>
      <p class="hint" id="pe-how">ドラッグで位置／ホイールや指2本で大きさ。窓の外のうすい所はキャラカードに出ません</p>
      <div class="pe-zoom"><button type="button" class="btn icon" data-pe="zout" aria-label="小さくする">${I('minus')}</button><input type="range" data-pe="range" min="${DH_PORTRAIT.Z_MIN}" max="${DH_PORTRAIT.Z_MAX}" step="0.01" aria-label="大きさ"><button type="button" class="btn icon" data-pe="zin" aria-label="大きくする">${I('plus')}</button><input ${COARSE ? 'type="number"' : 'type="text" autocomplete="off"'} data-pe="num" min="${DH_PORTRAIT.Z_MIN}" max="${DH_PORTRAIT.Z_MAX}" step="0.01"${NUM_KB ? ' inputmode="decimal"' : ''} aria-label="大きさの倍率"></div>
      <div class="row pe-tools"><label class="pe-ckl"><input type="checkbox" data-pe="grid">グリッド</label><button type="button" class="btn sm" data-pe="fit">全身を入れる</button><button type="button" class="btn sm" data-pe="reset">リセット</button></div>
      <div class="row pe-color"><span>イメージカラー</span><label class="sw swc on pe-sw"><input type="color" data-pe="color" aria-label="イメージカラー（PCの色）"><span class="swd" aria-hidden="true"></span></label><button type="button" class="btn sm" data-pe="colorReset">番号の色に戻す</button></div>
      <h4 class="pe-h">差分</h4>
      <div class="pe-vars"></div>
      <p class="hint pe-size"></p>
      <div class="row pe-end"><button type="button" class="btn pri" data-pe="close">できた</button></div>
    </div>`;
  document.body.appendChild(porDlg);
  porDlg.addEventListener('close', () => { redrawPortraits(); $('#porBox .porbig')?.focus(); });
  porDlg.addEventListener('click', e => {
    if (e.target === porDlg) { porDlg.close(); return; }
    const b = e.target.closest('[data-pe]'); if (!b || b.tagName === 'INPUT') return;
    const s = sh(), q = peCur(); const k = b.dataset.pe;
    if (k === 'close') { porDlg.close(); return; }
    if (k === 'add') { pePick('add'); return; }
    if (!s || !q) return;
    if (k === 'zin' || k === 'zout') peZoom((q.z || 1) * (k === 'zin' ? 1.1 : 1 / 1.1));
    else if (k === 'reset') { Object.assign(q, { x: 0, y: 0, z: 1 }); peCommit(); }
    else if (k === 'fit') { const z = DH_PORTRAIT.containZ(q.a, PW, PH); Object.assign(q, { z, x: 0, y: 0 }); const f = DH_PORTRAIT.frame(q, PW, PH); q.y = DH_PORTRAIT.r4((PH - f.h) / 2 / PH); peCommit(); }
    else if (k === 'colorReset') { s.pcColor = ''; touch(); update(); peRender(); }
    else if (k === 'replace') pePick('replace');
    else if (k === 'del') {
      const at = Math.min(s.portraitIndex | 0, s.portraits.length - 1), gone = s.portraits[at];
      s.portraits.splice(at, 1); s.portraitIndex = Math.max(0, Math.min(at, s.portraits.length - 1)); touch(); redrawPortraits(); update();
      toast(`立ち絵（${porName(gone, at)}）を消しました`, { undo: () => { if (sh() !== s) return; s.portraits.splice(at, 0, gone); s.portraitIndex = at; touch(); redrawPortraits(); update(); } });
      if (!s.portraits.length) porDlg.close(); else porDlg.querySelector('.pe-stage').focus();
    }
  });
  porDlg.addEventListener('input', e => {
    const t = e.target, s = sh(), q = peCur(); if (!s) return;
    if (t.dataset.pe === 'color') { if (/^#[0-9a-f]{6}$/i.test(t.value)) { s.pcColor = t.value.toLowerCase(); touch(); update(); peTint(); } return; }
    if (t.matches('[data-pe-name]')) { const L = s.portraits[+t.dataset.peName]; if (L) { L.name = t.value.replace(/[\r\n]+/g, ' ').slice(0, 20); touch(); } return; }
    if (!q) return;
    if (t.dataset.pe === 'range') peZoom(Number(t.value), true);
    if (t.dataset.pe === 'grid') porDlg.querySelector('.pe-grid').hidden = !t.checked;
  });
  porDlg.addEventListener('change', e => {
    const t = e.target, s = sh(); if (!s) return;
    if (t.dataset.pe === 'num') { const v = Number(numStr(t.value)); if (Number.isFinite(v) && v > 0) peZoom(v); else peSync(); }
    if (t.matches('[data-pe-pick]')) { s.portraitIndex = Number(t.value) || 0; touch(); peRender(); redrawPortraits(); update(); porDlg.querySelector(`[data-pe-pick][value="${s.portraitIndex}"]`)?.focus(); }
    if (t.matches('[data-pe-name]')) redrawPortraits();
  });
  // ドラッグ（指1本）で位置、指2本で大きさ
  const stage = porDlg.querySelector('.pe-stage'), svg = stage.querySelector('svg'), pts = new Map();
  let st = null;
  const unit = () => { const r = svg.getBoundingClientRect(); return (PW + 160) / r.width; }; // 画面の1ピクセル → 窓の座標
  const toWin = (cx, cy) => { const r = svg.getBoundingClientRect(), k = unit(); return [(cx - r.left) * k - 80, (cy - r.top) * k - 36]; };
  stage.addEventListener('pointerdown', e => {
    const q = peCur(); if (!q || !q.a) return;
    stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    const P = [...pts.values()];
    st = P.length === 1 ? { kind: 'move', x0: P[0][0], y0: P[0][1], qx: q.x || 0, qy: q.y || 0 }
      : { kind: 'pinch', d0: Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]) || 1, z0: q.z || 1, base: Object.assign({}, q) };
    stage.classList.add('drag');
  });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !st) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    const q = peCur(); if (!q) return; const P = [...pts.values()], k = unit();
    if (st.kind === 'move' && P.length === 1) { q.x = DH_PORTRAIT.r4(DH_PORTRAIT.clamp(st.qx + (P[0][0] - st.x0) * k / PW, -3, 3, 0)); q.y = DH_PORTRAIT.r4(DH_PORTRAIT.clamp(st.qy + (P[0][1] - st.y0) * k / PH, -3, 3, 0)); peDraw(); }
    if (st.kind === 'pinch' && P.length >= 2) { const d = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]); const [mx, my] = toWin((P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2); Object.assign(q, DH_PORTRAIT.zoomAt(st.base, PW, PH, st.z0 * d / st.d0, mx, my)); peDraw(); peSync(); }
  });
  const up = e => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (!pts.size) { st = null; stage.classList.remove('drag'); peCommit(); } else { const q = peCur(), P = [...pts.values()]; st = { kind: 'move', x0: P[0][0], y0: P[0][1], qx: q.x || 0, qy: q.y || 0 }; } };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { const q = peCur(); if (!q || !q.a) return; e.preventDefault(); const [mx, my] = toWin(e.clientX, e.clientY); peZoom((q.z || 1) * Math.exp(-e.deltaY * 0.0015), false, mx, my); }, { passive: false });
  stage.addEventListener('keydown', e => {
    const q = peCur(); if (!q || !q.a) return; const st2 = e.shiftKey ? 0.05 : 0.01;
    const mv = { ArrowLeft: [-st2, 0], ArrowRight: [st2, 0], ArrowUp: [0, -st2], ArrowDown: [0, st2] }[e.key];
    if (mv) { e.preventDefault(); q.x = DH_PORTRAIT.r4(DH_PORTRAIT.clamp((q.x || 0) + mv[0], -3, 3, 0)); q.y = DH_PORTRAIT.r4(DH_PORTRAIT.clamp((q.y || 0) + mv[1], -3, 3, 0)); peCommit(); return; }
    if (e.key === '+' || e.key === '=' || e.key === ';') { e.preventDefault(); peZoom((q.z || 1) * 1.1); }
    else if (e.key === '-') { e.preventDefault(); peZoom((q.z || 1) / 1.1); }
    else if (e.key === '0') { e.preventDefault(); Object.assign(q, { x: 0, y: 0, z: 1 }); peCommit(); }
  });
  return porDlg;
}
function peZoom(z, fromRange, px, py) { const q = peCur(); if (!q || !q.a) return; Object.assign(q, DH_PORTRAIT.zoomAt(q, PW, PH, z, px, py)); peDraw(); peSync(fromRange); clearTimeout(peZoom.t); peZoom.t = setTimeout(peCommit, 250); }
function peCommit() {
  peDraw(); peSync(); touch(); const box = $('#porBox'), s = sh(); if (box && s) box.innerHTML = portraitUi(s);
  // ダイアログの差分の一覧でも、選んでいる1枚の小さな絵を合わせる
  const q = peCur(), th = porDlg && porDlg.querySelector('.pe-var.on .porth svg');
  if (q && th) { const i = Math.min(s.portraitIndex | 0, s.portraits.length - 1); th.outerHTML = archSvg(q, 'pe-t' + i); }
}
function peSync(skipRange) { if (!porDlg) return; const q = peCur(), z = q && q.z || 1; const r = porDlg.querySelector('[data-pe="range"]'), n = porDlg.querySelector('[data-pe="num"]'); if (!skipRange) r.value = z; if (document.activeElement !== n) n.value = z.toFixed(2); }
function peTint() { const s = sh(); if (!porDlg || !s) return; porDlg.style.setProperty('--pc', pcc(s)); const c = porDlg.querySelector('[data-pe="color"]'); if (document.activeElement !== c) c.value = hexOk(s.pcColor) ? s.pcColor : PCHEX[s.pcNo] || '#c89640'; porDlg.querySelector('.pe-sw').style.setProperty('--pc', hexOk(s.pcColor) ? s.pcColor : pcc(s)); porDlg.querySelector('[data-pe="colorReset"]').hidden = !hexOk(s.pcColor); }
// 窓の中と外（うすく）に同じ画像を描く。動かしている間は、画像を作り直さずに位置だけ変える
function peDraw() {
  if (!porDlg) return; const q = peCur(); const ghost = porDlg.querySelector('.pe-ghost'), inn = porDlg.querySelector('.pe-in');
  if (!q) { ghost.innerHTML = inn.innerHTML = ''; return; }
  const f = DH_PORTRAIT.frame(q, PW, PH);
  if (ghost.dataset.src !== q.id + q.src.length || !ghost.firstElementChild) { ghost.innerHTML = inn.innerHTML = DH_PORTRAIT.svgImage(q, PW, PH); ghost.dataset.src = q.id + q.src.length; }
  if (f) [ghost.firstElementChild, inn.firstElementChild].forEach(im => { im.setAttribute('x', f.x.toFixed(2)); im.setAttribute('y', f.y.toFixed(2)); im.setAttribute('width', f.w.toFixed(2)); im.setAttribute('height', f.h.toFixed(2)); im.setAttribute('preserveAspectRatio', 'none'); });
}
function peRender() {
  const s = sh(); if (!porDlg || !s) return; const L = s.portraits, cur = Math.min(s.portraitIndex | 0, L.length - 1), max = ST.PORTRAIT_MAX;
  porDlg.querySelector('.pe-ghost').dataset.src = '';
  peDraw(); peSync(); peTint();
  const total = L.reduce((a, q) => a + DH_PORTRAIT.kb(q.src), 0);
  porDlg.querySelector('.pe-vars').innerHTML = `<div class="pe-list" role="radiogroup" aria-label="調整する立ち絵（キャラカードにもこれが入ります）">${L.map((q, i) => `<div class="pe-var${i === cur ? ' on' : ''}">
        <label class="porth" style="--pc:${pcc(s)}"><input type="radio" name="pepick" value="${i}" data-pe-pick${i === cur ? ' checked' : ''} aria-label="${esc(porName(q, i))}の立ち絵を選ぶ">${archSvg(q, 'pe-t' + i)}</label>
        <div class="pe-varb"><input type="text" data-pe-name="${i}" value="${esc(q.name || '')}" maxlength="20" placeholder="例：通常" aria-label="${i + 1}枚目の差分の名前">
          ${i === cur ? `<div class="row"><button type="button" class="btn sm" data-pe="reset">リセット</button><button type="button" class="btn sm" data-pe="replace">画像を変更</button><button type="button" class="btn sm danger" data-pe="del">削除</button></div>` : ''}</div></div>`).join('')}</div>
      ${L.length < max ? `<button type="button" class="pe-add" data-pe="add">${I('plus')}<span>差分を追加</span></button>` : ''}`;
  porDlg.querySelector('.pe-size').textContent = `${L.length}／${max}枚・約${total}KB。ブラウザに保存できるよう、小さく縮めて保存しています。キャラシコードとURLには入りません（JSONファイルとまるごと控えには入ります）。`;
}
async function peOpen() {
  const s = sh(); if (!s || !s.portraits.length) return; const d = peEnsure();
  // 前の版で足した立ち絵は、画像の比を調べてから位置と大きさを使えるようにする
  await Promise.all(s.portraits.filter(q => !(q.a > 0) && q.src.startsWith('data:')).map(async q => { const a = await DH_PORTRAIT.aspect(q.src); if (a > 0) Object.assign(q, { a, x: 0, y: 0, z: 1 }); }));
  peRender(); if (!d.open) d.showModal(); d.querySelector('.pe-stage').focus();
}
