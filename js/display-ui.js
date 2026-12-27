// 立ち絵ディスプレイの画面：型を選ぶ・題とひとことを書く・立ち絵と顔のアップを動かす・画像にする。
// 書いたことはブラウザの「dh-display」にだけ残す（キャラシのデータ、キャラシコード、JSON の形は変えない）。
(function (root) {
  const KEY = 'dh-display', MAX_FILE = 40 * 1024 * 1024;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const clampN = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const cleanAdj = a => { const one = q => ({ x: clampN(q && q.x, -1, 1, 0), y: clampN(q && q.y, -1.5, 1.5, 0), z: clampN(q && q.z, 0.4, 3, 1) }); return { body: one(a && a.body), face: one(a && a.face) }; };

  // host の中に組み立てる。x：{ sheet, calc, key, title, extra（ほかの型のボタン）, onExtra }
  function mount(host, x) {
    const D = root.DH_DISPLAY, s = x.sheet, all = load(), sv = (x.key && all[x.key]) || {}, seg = x.extra || [];
    const st = { style: D.STYLES.some(q => q.id === sv.style) ? sv.style : 'theater', title: typeof sv.title === 'string' ? sv.title : x.title || '', quote: typeof sv.quote === 'string' ? sv.quote : x.quote || '', adj: {}, arts: [], main: 0, own: false, target: '' };
    D.STYLES.forEach(q => { st.adj[q.id] = cleanAdj(sv.adj && sv.adj[q.id]); });
    let dead = false, raf = 0, busy = false, again = false, saveT = 0;
    host.innerHTML = `<div class="dsp">
      <fieldset class="dsp-seg"><legend>デザイン</legend>${D.STYLES.concat(seg).map(q => `<label><input type="radio" name="dsp-style" value="${esc(q.id)}"${q.id === st.style ? ' checked' : ''}><span><b>${esc(q.name)}</b><small>${esc(q.note)}</small></span></label>`).join('')}</fieldset>
      <div class="dsp-main"><div class="dsp-view"><canvas width="900" height="1350" role="img" aria-label="立ち絵ディスプレイの下見" tabindex="-1"></canvas></div>
        <div class="dsp-side">
          <label class="fld"><span>シナリオ名</span><input type="text" id="dsp-title" maxlength="60" autocomplete="off" placeholder="空なら載せません"></label>
          <label class="fld"><span>ひとこと・台詞</span><input type="text" id="dsp-quote" maxlength="60" autocomplete="off" placeholder="空なら信条を載せます"></label>
          <div class="dsp-art"><button type="button" class="btn" data-d="pick">${esc(x.pick || "元の絵を使う")}</button><input type="file" id="dsp-file" accept="image/*" multiple hidden><p class="hint" data-d="art" role="status"></p></div>
          <fieldset class="dsp-move"><legend>位置と大きさ</legend><div class="dsp-tg">${[['', '動かさない'], ['body', '全身'], ['face', '顔のアップ']].map(([v, n]) => `<label><input type="radio" name="dsp-tg" value="${v}"${v ? '' : ' checked'}><span>${n}</span></label>`).join('')}</div>
            <div class="dsp-z" hidden><input type="range" id="dsp-zoom" min="0.4" max="3" step="0.01" value="1" aria-label="大きさ"><button type="button" class="btn sm" data-d="reset">戻す</button></div><p class="hint" data-d="how"></p></fieldset>
        </div></div></div>`;
    const $ = q => host.querySelector(q), cv = $('canvas'), zoom = $('#dsp-zoom'), file = $('#dsp-file'), artMsg = $('[data-d=art]'), how = $('[data-d=how]');
    $('#dsp-title').value = st.title; $('#dsp-quote').value = st.quote;
    const opts = scale => ({ style: st.style, title: st.title, quote: st.quote, adj: st.adj[st.style], scale });
    // 下見は、続けて動かしても1枚ずつ順に描く
    async function paint() { if (busy) { again = true; return; } busy = true; try { do { again = false; await D.draw(cv, s, x.calc, st.arts, st.main, opts(0.9)); } while (again && !dead); } catch (e) { artMsg.textContent = '下見を描けませんでした：' + (e && e.message || e); } finally { busy = false; } }
    const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
    const keep = () => { if (!x.key) return; clearTimeout(saveT); saveT = setTimeout(flush, 300); };
    function flush() { clearTimeout(saveT); saveT = 0; if (!x.key) return; const a = load(); a[x.key] = { style: st.style, title: st.title, quote: st.quote, adj: st.adj }; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) { /* 残せなくても、画像は作れる */ } }
    const cur = () => st.adj[st.style][st.target];
    function sync() {
      const on = !!st.target; $('.dsp-z').hidden = !on; cv.classList.toggle('grab', on); cv.tabIndex = on ? 0 : -1; if (on) zoom.value = cur().z;
      const noFace = st.target === 'face' && st.style === 'theater';
      how.textContent = !on ? '' : noFace ? '「劇場」には顔のアップがありません。ほかの型で使えます' : 'ドラッグか矢印キーで動かします';
    }
    function describe() {
      const m = st.arts[st.main] && st.arts[st.main].art;
      if (!st.arts.length) artMsg.textContent = '立ち絵がまだありません。絵を選ぶと入ります（保存も送信もしません）';
      else if (!m) artMsg.textContent = '立ち絵を読めませんでした。「元の絵を使う」から選んでください';
      else if (!m.cut) artMsg.textContent = '背景のある絵なので、窓に入れて見せています。背景が透明なPNGだと、枠なしで立ちます';
      else if (!st.own && m.box.h < 1500) artMsg.textContent = 'キャラシの立ち絵は小さく縮めて保存しているので、少しぼやけます。元の絵を選ぶとくっきりします（差分もまとめて選べます。保存も送信もしません）';
      else artMsg.textContent = st.own ? `選んだ絵 ${st.arts.length}枚を使っています（この画面を閉じるまで）` : '';
    }
    async function setArts(list, own) {
      const got = await Promise.all(list.map(async q => ({ art: await D.readArt(q.src).catch(() => null), name: q.name || '' }))); if (dead) return false;
      if (own && !got.some(g => g.art)) { artMsg.textContent = 'この画像は読めませんでした（PNG・JPEG・WebPにしてください）'; return false; }
      st.arts = own ? got.filter(g => g.art) : got; st.own = own; describe(); redraw(); return true;
    }
    const sheetArts = () => (Array.isArray(s.portraits) && s.portraits.length ? s.portraits : s.portrait ? [{ src: s.portrait }] : []).filter(q => q && typeof q.src === 'string').map(q => ({ src: q.src, name: q.name }));
    const main0 = Math.max(0, Math.min((s.portraitIndex | 0), sheetArts().length - 1)); st.main = main0;
    host.firstElementChild.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'dsp-style') { if (seg.some(q => q.id === t.value)) { x.onExtra && x.onExtra(t.value); return; } st.style = t.value; x.onExtra && x.onExtra(''); sync(); keep(); redraw(); }
      if (t.name === 'dsp-tg') { st.target = t.value; sync(); }
      if (t === file) {
        const L = [...file.files].filter(f => /^image\//.test(f.type)); file.value = ''; if (!L.length) return;
        if (L.some(f => f.size > MAX_FILE)) { artMsg.textContent = '画像が大きすぎます（1枚40MBまで）'; return; }
        const names = sheetArts().map(q => q.name), urls = L.slice(0, 6).map(f => URL.createObjectURL(f));
        const before = st.main; st.main = 0; setArts(urls.map((u, i) => ({ src: u, name: names[i] || L[i].name.replace(/\.[^.]+$/, '') })), true).then(ok => { if (!ok) st.main = before; urls.forEach(u => URL.revokeObjectURL(u)); });
      }
    });
    host.firstElementChild.addEventListener('input', e => {
      if (e.target.id === 'dsp-title') st.title = e.target.value; else if (e.target.id === 'dsp-quote') st.quote = e.target.value;
      else if (e.target === zoom && st.target) cur().z = clampN(zoom.value, 0.4, 3, 1); else return; keep(); redraw();
    });
    host.firstElementChild.addEventListener('click', e => { const b = e.target.closest('button[data-d]'); if (!b) return; if (b.dataset.d === 'pick') file.click(); if (b.dataset.d === 'reset' && st.target) { Object.assign(cur(), { x: 0, y: 0, z: 1 }); sync(); keep(); redraw(); } });
    let drag = null;
    const move = (dx, dy) => { const q = cur(); q.x = clampN(q.x + dx, -1, 1, 0); q.y = clampN(q.y + dy, -1.5, 1.5, 0); };
    cv.addEventListener('pointerdown', e => { if (!st.target) return; cv.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (!drag || !st.target) return; const w = cv.getBoundingClientRect().width; move((e.clientX - drag[0]) / w, (e.clientY - drag[1]) / w); drag = [e.clientX, e.clientY]; redraw(); });
    const up = () => { if (drag) { drag = null; keep(); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('keydown', e => { const k = e.shiftKey ? 0.05 : 0.01, m = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key]; if (!m || !st.target) return; e.preventDefault(); move(...m); keep(); redraw(); });
    sync(); describe(); redraw(); const ready = setArts(sheetArts(), false);
    return {
      ready, state: st, refresh: redraw,
      async blob() { await ready; const big = document.createElement('canvas'); await D.draw(big, s, x.calc, st.arts, st.main, opts(D.FULL)); const b = await new Promise(r => big.toBlob(r, 'image/png')); big.width = big.height = 1; if (!b) throw new Error('画像にできませんでした'); return b; },
      destroy() { if (saveT) flush(); dead = true; cancelAnimationFrame(raf); host.innerHTML = ''; }
    };
  }
  root.DH_DISPLAY_UI = { mount };
})(window);
