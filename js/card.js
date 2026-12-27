// 「キャラカードを画像で保存」：型を選べる。縦長の立ち絵ディスプレイは display.js、ここは画面（ダイアログ）と正方形の「契約書」。
// 契約書：立ち絵・PC名・種族・信条・能力値のレーダー・生命力と気力を、肖像画つきの古い契約書のような1枚にして PNG にする。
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

  // ---- カードの中身「肖像画の契約書」（色は明暗の表示に関係なく、象牙色の紙と墨・真鍮・臙脂で固定）
  // 構成：左上にアーチ窓（立ち絵。カード全体の約4分の1）、右に名前と能力値の形、下に台帳のような数の列・信条・堕落の印
  // PCの色は、窓のふち・PC番号の札・能力値の形に使う。立ち絵がないときは、窓に八芒星とPC番号を出す。
  const STAR = (cx, cy, r, cls) => { // 八芒星（アラビアの幾何学模様の基本の形）
    const pts = []; for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, rr = i % 2 ? r * 0.62 : r; pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`); }
    const st = cls === 'st2' ? 'fill="#8c6a2c"' : cls === 'pc' ? 'fill="var(--pc)"' : 'fill="#ece2cc" stroke="#8c6a2c" stroke-width="1.4"'; // 画像にするとき CSS の塗りが落ちることがあるので、属性で書く
    return `<polygon ${st} points="${pts.join(' ')}"/>`;
  };
  // 紙（#ece2cc）の上で4.5:1以上になる濃さのPCの色。番号なしは真鍮色
  const PC_INK = { 1: '#b3304b', 2: '#2c5fae', 3: '#1f7347', 4: '#984514', 5: '#6a48b5' };
  // 自分で選んだ色は、紙の上で4.5:1になるまで暗くして使う（色みは残す）
  const lum = hex => { const c = parseInt(hex.slice(1), 16); return [c >> 16, (c >> 8) & 255, c & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };
  const PAPER = lum('#ece2cc');
  function onPaper(hex) {
    let [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    for (let k = 0; k < 60; k++) {
      const h = '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
      if ((PAPER + 0.05) / (lum(h) + 0.05) >= 4.5) return h;
      r *= 0.94; g *= 0.94; b *= 0.94;
    }
    return '#3a2a1a';
  }
  const pcInk = s => (/^#[0-9a-f]{6}$/i.test(String(s.pcColor || '')) ? onPaper(s.pcColor) : PC_INK[s.pcNo] || '#7a5a20');
  // 立ち絵：data URL の画像だけを使う（外から読み込まない）。s.portrait か、立ち絵の一覧 s.portraits の選んでいるもの
  function portraitOf(s) {
    const list = Array.isArray(s.portraits) ? s.portraits : [];
    const q = list[s.portraitIndex | 0] || list[0];
    const p = q && typeof q === 'object' ? q : { src: q || s.portrait };
    return typeof p.src === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(p.src) ? p : null;
  }
  function cardHtml(s, r) {
    const short = n => String(n || '').split('/')[0].trim();
    const second = String(s.name || '').split('/').slice(1).join('/').trim();
    const name = short(s.name) || '名前なし';
    const creeds = (s.creeds || []).filter(c => c.n);
    const max = r.corruptionMax, nCorr = (s.corruption || []).slice(0, max).filter(Boolean).length;
    const pc = pcInk(s), por = portraitOf(s);
    const radar = root.DH_RADAR ? root.DH_RADAR.svg(root.DH_DATA.ABILITIES.map(a => ({ label: a, v: r.abilities[a].dice })),
      { id: 'card-radar', size: 440, pad: 92, labelSize: 19, labelWeight: 500, labelSpacing: '.12em', valueSize: 30, valueWeight: 600, valueFont: "'Shippori Mincho B1',serif",
        ink: '#3a2a1a', sub: '#8a7356', line: '#a08660', accent: pc, fill: pc + '24', rings: [1 / 3, 2 / 3, 1], ticks: false, title: name + 'の能力値' }) : '';
    // 名前：右の欄（幅410px）に1行で入る大きさ。入らなければ2行に折る
    const len = [...name].length, one = Math.floor(400 / (len * 1.08)), two = Math.floor(800 / (len * 1.08));
    const lines = one >= 46 ? 1 : two >= 40 ? 2 : 3;
    const nameSize = lines === 1 ? Math.min(96, one) : lines === 2 ? Math.min(70, two) : Math.max(28, Math.min(40, Math.floor(1180 / (len * 1.08))));
    const num = v => (v == null ? '—' : esc(v));
    const corr = Array.from({ length: max }, (_, i) => `<i class="${i < nCorr ? 'on' : ''}"></i>`).join('');
    // アーチ窓（上がとがった、オジー・アーチ）。幅380×高さ600
    const W = 380, H = 600, arch = `M14 ${H - 10} V200 C14 122 104 98 146 58 C166 38 180 26 ${W / 2} 12 C${W - 180} 26 ${W - 166} 38 ${W - 146} 58 C${W - 104} 98 ${W - 14} 122 ${W - 14} 200 V${H - 10} Z`;
    const win = por
      ? `<g clip-path="url(#dhb-clip)">${root.DH_PORTRAIT ? root.DH_PORTRAIT.svgImage(por, W, H) : `<image href="${esc(por.src)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMin slice"/>`}</g>`
      : `<path d="${arch}" fill="rgba(160,134,96,.10)"/><g transform="translate(${W / 2} ${H * 0.46})">${STAR(0, 0, 66, 'st')}${STAR(0, 0, 26, 'pc')}</g>`;
    const latin = second ? `<span class="dhb-latin">${esc([...second].length > 26 ? [...second].slice(0, 25).join('') + '…' : second)}</span>` : '';
    return `<div class="dhcard" style="--pc:${pc};--corr:${(nCorr / max).toFixed(3)}" role="img" aria-label="${esc(name)}のキャラカード">
      <svg class="dhc-tex" viewBox="0 0 ${SIZE} ${SIZE}" aria-hidden="true"><filter id="dhc-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .25  0 0 0 0 .14  0 0 0 .32 0"/></filter>
        <rect width="100%" height="100%" filter="url(#dhc-grain)"/></svg>
      <div class="dhc-frame dhb">
        <svg class="dhc-corners" viewBox="0 0 912 912" aria-hidden="true">${[[0, 0], [912, 0], [0, 912], [912, 912]].map(([x, y]) => `<g transform="translate(${x},${y})">${STAR(0, 0, 13, 'st')}${STAR(0, 0, 5, 'st2')}</g>`).join('')}</svg>
        <div class="dhb-top">
          <div class="dhb-win"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><clipPath id="dhb-clip"><path d="${arch}"/></clipPath></defs>${win}
            <path d="${arch}" fill="none" stroke="${pc}" stroke-width="4"/><path d="${arch}" fill="none" stroke="#8c6a2c" stroke-width="1.1" transform="translate(${W / 2} ${H}) scale(1.04 1.02) translate(${-W / 2} ${-H})"/></svg>
            ${s.pcNo ? `<div class="dhb-pcno">PC${esc(s.pcNo)}</div>` : ''}</div>
          <div class="dhb-side">
            <div class="dhb-head"><span>ゲヘナ～アナスタシス～</span><svg viewBox="0 0 40 40" aria-hidden="true">${STAR(20, 20, 15, 'st')}${STAR(20, 20, 6, 'st2')}</svg><span>享受者契約書</span></div>
            <div class="dhb-name${lines > 1 ? ' wrap' : ''}" style="--lines:${lines};font-size:${nameSize}px">${esc(name)}</div>
            <div class="dhb-meta">${latin}<span class="dhb-sub"><span class="race">${esc(s.race || '種族未選択')}</span>${s.pl ? `<i aria-hidden="true"></i><span>PL ${esc(s.pl)}</span>` : ''}</span></div>
            <div class="dhb-radar">${radar}</div>
          </div>
        </div>
        <div class="dhc-ledger">
          <div class="c hp"><span>生命力</span><b>${num(r.hp)}</b></div><div class="c mp"><span>気力</span><b>${num(r.mp)}</b></div>
          <div class="c"><span>イニシアチブ</span><b>${num(r.init)}</b></div><div class="c"><span>装甲値</span><b>${num(r.armor.total)}</b></div><div class="c"><span>総ランク</span><b>${num(r.rankTotal)}</b></div>
        </div>
        <div class="dhc-creeds${creeds.some(c => [...c.n].length > 8) ? ' long' : ''}"><em>信条</em>${creeds.length ? creeds.map(c => `<span><b>${esc(c.n)}</b><small>${esc(c.v)}</small></span>`).join('<i aria-hidden="true"></i>') : '<span class="none">まだ書かれていない</span>'}</div>
        <div class="dhc-foot"><div class="dhc-corr"><em>堕落</em>${corr}</div><div aria-hidden="true"></div><div class="dhc-sign">十文字版CS</div></div>
      </div></div>`;
  }

  // 名前が欄からはみ出すときは、収まるまで文字を小さくする（画面に置いてから測る）
  function fitName(card) {
    const n = card && card.querySelector('.dhb-name'); if (!n) return;
    let fs = parseFloat(n.style.fontSize) || 60;
    const wrap = n.classList.contains('wrap'); // 1行なら横、折るなら縦のはみ出しを見る（明朝の字面は行の高さより少し大きいので、縦は少し余裕をみる）
    const over = () => (wrap ? n.scrollHeight > n.clientHeight + fs * 0.3 : n.scrollWidth > n.clientWidth + 1);
    while (over() && fs > 24) { fs -= 2; n.style.fontSize = fs + 'px'; }
    // いちばん小さくしても入りきらないときは、入る所までにして「…」をつける
    if (over()) {
      const cs = [...n.textContent]; let lo = 0, hi = cs.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; n.textContent = cs.slice(0, m).join('') + '…'; if (over()) hi = m - 1; else lo = m; }
      n.textContent = cs.slice(0, lo).join('') + '…';
    }
  }

  // ---- ダイアログ：作る → 見せる → 保存・コピー
  // 型は、正方形の「契約書」（この下の cardHtml）と、縦長の立ち絵ディスプレイ3種（display.js・display-ui.js）。
  let dlg = null, lastUrl = '', lastBlob = null, lastName = '', ui = null, square = false, job = null, turn = 0;
  function ensureDialog() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog'); dlg.className = 'cardlg'; dlg.setAttribute('aria-labelledby', 'cardlg-h');
    dlg.innerHTML = `<div class="cardlg-in"><h3 id="cardlg-h">キャラカード</h3><p class="lead" data-card-lead></p><div class="cardlg-ui"></div>
      <div class="cardlg-view" aria-live="polite" hidden><p class="cardlg-wait">作っています…</p><img alt="" hidden></div>
      <div class="row"><button type="button" class="btn pri" data-card="save" disabled>画像を保存</button><button type="button" class="btn" data-card="copy" disabled>画像をコピー</button><button type="button" class="btn" data-card="close">閉じる</button></div>
      <p class="msg" data-card-msg role="status"></p></div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { turn++; if (ui) { ui.destroy(); ui = null; } });
    dlg.addEventListener('click', async e => {
      const b = e.target.closest('[data-card]'); if (e.target === dlg) { dlg.close(); return; } if (!b) return;
      const msg = dlg.querySelector('[data-card-msg]');
      if (b.dataset.card === 'close') dlg.close();
      if (b.dataset.card === 'save') {
        const my = turn, blob = await shot(msg); if (!blob || my !== turn) return;
        const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = `${square ? 'キャラカード' : '立ち絵ディスプレイ'}_${lastName}.png`.replace(/[\\/:*?"<>|\s]+/g, '_'); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); root.DH_TOAST?.('キャラカードの画像を保存しました');
      }
      if (b.dataset.card === 'copy') {
        // Safari は、押した直後に「あとで渡す画像」の形で頼まないとコピーできない
        try { const p = shot(msg).then(x => { if (!x) throw new Error('no image'); return x; }); await navigator.clipboard.write([new ClipboardItem({ 'image/png': p })]); root.DH_TOAST?.('キャラカードの画像をコピーしました'); msg.textContent = ''; }
        catch (err) { msg.textContent = 'このブラウザでは画像をコピーできません。「画像を保存」を使ってください'; msg.classList.add('bad'); }
      }
    });
    return dlg;
  }

  const ready = on => dlg.querySelectorAll('[data-card=save],[data-card=copy]').forEach(b => { b.disabled = !on; });
  // 今の型の画像。ディスプレイは、押したときに保存用の大きさで描き直す
  async function shot(msg) {
    msg.classList.remove('bad'); if (square) return lastBlob;
    msg.textContent = '保存用の大きさで描いています…'; ready(false);
    try { const b = await ui.blob(); msg.textContent = ''; return b; }
    catch (err) { msg.textContent = '画像を作れませんでした：' + (err && err.message || err); msg.classList.add('bad'); return null; }
    finally { ready(true); }
  }
  // ctx：{ key（書いたことを残す名前）, title（シナリオ名のはじめの値） }
  async function open(s, r, pcColor, ctx = {}) {
    const d = ensureDialog(); if (ui) ui.destroy(); turn++; job = [s, r];
    lastName = String(s.name || '名前なし').split('/')[0].trim() || '名前なし'; lastBlob = null;
    d.querySelector('[data-card-msg]').textContent = '';
    if (!d.open) d.showModal();
    ui = root.DH_DISPLAY_UI.mount(d.querySelector('.cardlg-ui'), { sheet: s, calc: r, key: ctx.key, title: ctx.title, extra: [{ id: 'square', name: '契約書', note: '正方形。能力値を大きく' }], onExtra: id => show(id === 'square') });
    show(false);
  }
  function show(sq) {
    square = sq; turn++; dlg.classList.toggle('sq', sq); dlg.querySelector('.cardlg-view').hidden = !sq; dlg.querySelector('[data-card-msg]').textContent = '';
    dlg.querySelector('[data-card-lead]').textContent = sq ? 'ココフォリアのコマの画像や、Discordでの自己紹介に使えます（1000×1000ピクセルのPNG）。' : '立ち絵を大きく見せる、縦長の1枚です（2000×3000ピクセルのPNG）。';
    if (sq) contract(...job); else ready(true);
  }
  async function contract(s, r) {
    const d = dlg, my = turn, img = d.querySelector('.cardlg-view img'), wait = d.querySelector('.cardlg-wait');
    ready(false); img.hidden = true; wait.hidden = false; wait.textContent = '作っています…'; lastBlob = null;
    const stage = document.createElement('div'); stage.className = 'dhc-stage'; stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = cardHtml(s, r); document.body.appendChild(stage);
    const card = stage.firstElementChild;
    try {
      await loadLib();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      fitName(card);
      const css = await fontCss(card.textContent + 'ゲヘナ～アナスタシス～享受者の契約書生命力気力イニシアチブ装甲値総ランク信条堕落十文字版CSPL0123456789', [
        { family: 'Shippori Mincho B1', weight: 600 }, { family: 'Zen Kaku Gothic New', weight: 400 }, { family: 'Zen Kaku Gothic New', weight: 700 }]);
      const opt = { width: SIZE, height: SIZE, pixelRatio: 1, cacheBust: false, fontEmbedCSS: css, backgroundColor: '#e8dcc2' };
      const blob = await root.htmlToImage.toBlob(card, opt); if (my !== turn) return; lastBlob = blob;
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(lastBlob);
      img.src = lastUrl; img.alt = `${lastName}のキャラカード（立ち絵・名前・種族・信条・能力値のレーダー・生命力と気力）`; img.hidden = false; wait.hidden = true;
      ready(true);
    } catch (err) {
      if (my === turn) wait.textContent = '画像を作れませんでした：' + (err && err.message || err);
    } finally { stage.remove(); }
  }

  const API = { open, cardHtml, fitName, onPaper };
  root.DH_CARD = API;
})(typeof window !== 'undefined' ? window : globalThis);
