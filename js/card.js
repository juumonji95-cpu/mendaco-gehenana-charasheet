// 「キャラカードを画像で保存」：PC名・種族・信条・能力値のレーダー・生命力と気力を、古い契約書のような1枚にして PNG にする。
// 画像にするのは html-to-image 1.11.13（vendor/ に同梱、押したときだけ読み込む）。外部へは何も送らない。
// 文字は fonts/ の書体を、カードに出てくる文字の分だけ埋め込む（日本語の書体は大きいので、全部は入れない）。
(function (root) {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SIZE = 1000;

  function loadLib() {
    if (root.htmlToImage) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'vendor/html-to-image.min.js';
      s.onload = () => res(); s.onerror = () => rej(new Error('画像を作る部品を読み込めませんでした'));
      document.head.appendChild(s);
    });
  }

  // ---- 書体：カードの文字が入っている分（unicode-range）だけを data URL にして埋め込む
  let facesP = null;
  const parseRanges = t => String(t || 'U+0-10FFFF').split(',').map(x => x.trim().replace(/^U\+/i, '')).filter(Boolean).map(x => {
    if (x.includes('?')) return [parseInt(x.replace(/\?/g, '0'), 16), parseInt(x.replace(/\?/g, 'F'), 16)];
    const [a, b] = x.split('-'); return [parseInt(a, 16), parseInt(b || a, 16)];
  });
  function faces() {
    if (!facesP) facesP = fetch('fonts/fonts.css').then(r => r.text()).then(css => [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(m => {
      const b = m[1];
      return { family: (/font-family:\s*'([^']+)'/.exec(b) || [])[1], weight: +((/font-weight:\s*(\d+)/.exec(b) || [])[1] || 400),
        url: (/url\(([^)]+)\)/.exec(b) || [])[1], range: (/unicode-range:\s*([^;]+)/.exec(b) || [])[1] || 'U+0-10FFFF', ranges: parseRanges((/unicode-range:\s*([^;]+)/.exec(b) || [])[1]) };
    }));
    return facesP;
  }
  const toDataUrl = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
  async function fontCss(text, need) {
    const cps = [...new Set([...text].map(c => c.codePointAt(0)))];
    const L = (await faces()).filter(f => need.some(n => n.family === f.family && n.weight === f.weight) && f.ranges.some(([a, b]) => cps.some(c => c >= a && c <= b)));
    const parts = await Promise.all(L.map(async f => {
      try { const blob = await (await fetch('fonts/' + f.url)).blob(); const url = await toDataUrl(blob);
        return `@font-face{font-family:'${f.family}';font-style:normal;font-weight:${f.weight};src:url(${url}) format('woff2');unicode-range:${f.range};}`; }
      catch (e) { return ''; }
    }));
    return parts.join('\n');
  }

  // ---- カードの中身（色は明暗の表示に関係なく、羊皮紙の色で固定）
  function cardHtml(s, r, pcColor) {
    const short = n => String(n || '').split('/')[0].trim();
    const second = String(s.name || '').split('/').slice(1).join('/').trim();
    const name = short(s.name) || '名前なし';
    const creeds = (s.creeds || []).filter(c => c.n);
    const max = r.corruptionMax, nCorr = (s.corruption || []).slice(0, max).filter(Boolean).length;
    const radar = root.DH_RADAR ? root.DH_RADAR.svg(root.DH_DATA.ABILITIES.map(a => ({ label: a, v: r.abilities[a].dice })),
      { id: 'card-radar', size: 430, pad: 92, labelSize: 22, ink: '#2b1d10', sub: '#6b4a2a', line: '#8a6a44', accent: '#7a2e1c', fill: 'rgba(122,46,28,.18)', title: name + 'の能力値' }) : '';
    const stat = (l, v, big) => `<div class="dhc-st${big ? ' big' : ''}"><span>${esc(l)}</span><b>${v == null ? '—' : esc(v)}</b></div>`;
    const meta = [s.race || '種族未選択', '総ランク ' + (r.rankTotal ?? 0), s.pl ? 'PL ' + s.pl : ''].filter(Boolean).join('　・　');
    const corr = Array.from({ length: max }, (_, i) => `<i class="${i < nCorr ? 'on' : ''}"></i>`).join('');
    const nameLen = [...name].length;
    return `<div class="dhcard" style="--pc:${pcColor};--corr:${(nCorr / max).toFixed(3)}" role="img" aria-label="${esc(name)}のキャラカード">
      <svg class="dhc-tex" viewBox="0 0 ${SIZE} ${SIZE}" aria-hidden="true"><filter id="dhc-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="7" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .42  0 0 0 0 .29  0 0 0 0 .14  0 0 0 .55 0"/></filter>
        <filter id="dhc-blot" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="11"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .12  0 0 0 1.4 -.62"/></filter>
        <rect width="100%" height="100%" filter="url(#dhc-blot)" opacity=".32"/><rect width="100%" height="100%" filter="url(#dhc-grain)" opacity=".5"/></svg>
      <div class="dhc-frame">
        <div class="dhc-head"><span>ゲヘナ～アナスタシス～</span><svg class="dhc-orn" viewBox="0 0 40 16" aria-hidden="true"><path d="M2 8h12M26 8h12" stroke="currentColor" stroke-width="1.2"/><path d="M20 2l5 6-5 6-5-6z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="20" cy="8" r="1.6" fill="currentColor"/></svg><span>享受者の契約書</span></div>
        <div class="dhc-name${nameLen > 9 ? ' long' : ''}${nameLen > 14 ? ' xlong' : ''}">${esc(name)}</div>
        ${second ? `<div class="dhc-sub">${esc(second)}</div>` : ''}
        <div class="dhc-meta">${esc(meta)}</div>
        <div class="dhc-mid"><div class="dhc-radar">${radar}</div>
          <div class="dhc-stats">${stat('生命力', r.hp, true)}${stat('気力', r.mp, true)}<div class="dhc-row">${stat('イニシアチブ', r.init)}${stat('装甲値', r.armor.total)}</div></div></div>
        <div class="dhc-creeds">${creeds.length ? creeds.map(c => `<span><b>${esc(c.n)}</b>（${esc(c.v)}）</span>`).join('') : '<span>信条は、まだ書かれていない</span>'}<em>信条</em></div>
        <div class="dhc-foot"><div class="dhc-corr"><em>堕落</em>${corr}</div><div class="dhc-seal" aria-hidden="true">${esc([...name][0] || '印')}</div><div class="dhc-sign">十文字版CS</div></div>
      </div></div>`;
  }

  // ---- ダイアログ：作る → 見せる → 保存・コピー
  let dlg = null, lastUrl = '', lastBlob = null, lastName = '';
  function ensureDialog() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog'); dlg.className = 'cardlg'; dlg.setAttribute('aria-labelledby', 'cardlg-h');
    dlg.innerHTML = `<div class="cardlg-in"><h3 id="cardlg-h">キャラカード</h3><p class="lead">ココフォリアのコマの画像や、Discordでの自己紹介に使えます（1000×1000ピクセルのPNG）。</p>
      <div class="cardlg-view" aria-live="polite"><p class="cardlg-wait">作っています…</p><img alt="" hidden></div>
      <div class="row"><button type="button" class="btn pri" data-card="save" disabled>画像を保存</button><button type="button" class="btn" data-card="copy" disabled>画像をコピー</button><button type="button" class="btn" data-card="close">閉じる</button></div>
      <p class="msg" data-card-msg role="status"></p></div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', async e => {
      const b = e.target.closest('[data-card]'); if (e.target === dlg) { dlg.close(); return; } if (!b) return;
      const msg = dlg.querySelector('[data-card-msg]');
      if (b.dataset.card === 'close') dlg.close();
      if (b.dataset.card === 'save' && lastUrl) { const a = document.createElement('a'); a.href = lastUrl; a.download = `キャラカード_${lastName}.png`.replace(/[\\/:*?"<>|\s]+/g, '_'); document.body.appendChild(a); a.click(); a.remove(); root.DH_TOAST?.('キャラカードの画像を保存しました'); }
      if (b.dataset.card === 'copy' && lastBlob) {
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': lastBlob })]); root.DH_TOAST?.('キャラカードの画像をコピーしました'); msg.textContent = ''; }
        catch (err) { msg.textContent = 'このブラウザでは画像をコピーできません。「画像を保存」を使ってください'; msg.classList.add('bad'); }
      }
    });
    return dlg;
  }

  async function open(s, r, pcColor) {
    const d = ensureDialog(), img = d.querySelector('img'), wait = d.querySelector('.cardlg-wait'), msg = d.querySelector('[data-card-msg]');
    d.querySelectorAll('[data-card=save],[data-card=copy]').forEach(b => { b.disabled = true; });
    img.hidden = true; wait.hidden = false; wait.textContent = '作っています…'; msg.textContent = ''; msg.classList.remove('bad');
    if (!d.open) d.showModal();
    const stage = document.createElement('div'); stage.className = 'dhc-stage'; stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = cardHtml(s, r, pcColor); document.body.appendChild(stage);
    const card = stage.firstElementChild;
    try {
      await loadLib();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const css = await fontCss(card.textContent + 'ゲヘナ～アナスタシス～享受者の契約書生命力気力イニシアチブ装甲値信条堕落十文字版CS0123456789', [
        { family: 'Shippori Mincho B1', weight: 600 }, { family: 'Zen Kaku Gothic New', weight: 400 }, { family: 'Zen Kaku Gothic New', weight: 700 }]);
      const opt = { width: SIZE, height: SIZE, pixelRatio: 1, cacheBust: false, fontEmbedCSS: css, backgroundColor: '#e8dcc2' };
      lastBlob = await root.htmlToImage.toBlob(card, opt);
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(lastBlob); lastName = String(s.name || '名前なし').split('/')[0].trim() || '名前なし';
      img.src = lastUrl; img.alt = `${lastName}のキャラカード（名前・種族・信条・能力値のレーダー・生命力と気力）`; img.hidden = false; wait.hidden = true;
      d.querySelectorAll('[data-card=save],[data-card=copy]').forEach(b => { b.disabled = false; });
      d.querySelector('[data-card=save]').focus();
    } catch (err) {
      wait.textContent = '画像を作れませんでした：' + (err && err.message || err);
    } finally { stage.remove(); }
  }

  const API = { open, cardHtml };
  root.DH_CARD = API;
})(typeof window !== 'undefined' ? window : globalThis);
