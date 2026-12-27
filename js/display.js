// 立ち絵ディスプレイ：全身の立ち絵を主役にした、縦 2000×3000 ピクセル（2：3）の1枚を canvas に描く。
// 型は3つ：theater（劇場）・margin（余白）・shelf（差分棚）。画面には触らず、外へも何も送らない。
// 座標は 1000×1500 で考えて、描くときに2倍にする。立ち絵の絵そのものは変えない（拡大縮小・配置・影・顔のアップだけ）。
(function (root) {
  const W = 1000, H = 1500, FULL = 2;
  let SCALE = FULL; // 描く細かさ。保存は2倍、画面の下見は軽くするため小さめ
  const MIN = "'Shippori Mincho B1','Hiragino Mincho ProN','Yu Mincho',serif", GOT = "'Zen Kaku Gothic New','Hiragino Sans','Yu Gothic',sans-serif";
  const STYLES = [
    { id: 'theater', name: '劇場', note: '暗い舞台に、大きな円と影' },
    { id: 'margin', name: '余白', note: '白い紙に、顔のアップの帯' },
    { id: 'shelf', name: '差分棚', note: '色の壁に、表情の小窓' }];
  const PCHEX = { 1: '#ec6f80', 2: '#64a0f2', 3: '#4fb47e', 4: '#e8894a', 5: '#b39af0' };

  // ---- 色
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = h => rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // 地の色の上で4.5:1になるまで、白か黒へ寄せる
  function readable(c, bg, want = 4.5) { const to = lum(bg) > 0.18 ? '#0d0a0c' : '#ffffff'; for (let k = 0; k <= 20; k++) { const m = mix(c, to, k / 20); if (ratio(m, bg) >= want) return m; } return to; }
  const alpha = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
  const pcColor = s => (/^#[0-9a-f]{6}$/i.test(String(s.pcColor || '')) ? s.pcColor : PCHEX[s.pcNo] || '#c89640');

  // ---- 文字
  const G = t => (root.Intl && Intl.Segmenter ? [...new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(String(t))].map(x => x.segment) : [...String(t)]);
  const setFont = (c, o) => { c.font = `${o.w || 500} ${o.s}px ${o.f || GOT}`; };
  function widthOf(c, t, o) { setFont(c, o); const L = G(t), k = (o.k || 0) * o.s; return L.reduce((a, g) => a + c.measureText(g).width + k, 0) - (L.length ? k : 0); }
  const cut = (t, n) => { const L = G(t); return L.length > n ? L.slice(0, n - 1).join('') + '…' : L.join(''); };
  // 横書き。max を超えるときは、min までは小さくし、それでも入らなければ「…」にする。使った大きさを返す
  function text(c, t, x, y, o) {
    o = Object.assign({ s: 20, k: 0, a: 'l', color: '#000' }, o); t = String(t || ''); if (!t) return { s: o.s, w: 0 };
    if (o.max) { while (widthOf(c, t, o) > o.max && o.s > (o.min || 14)) o.s -= 1; while (widthOf(c, t, o) > o.max && G(t).length > 1) t = G(t).slice(0, -2).join('') + '…'; }
    setFont(c, o); const w = widthOf(c, t, o), k = o.k * o.s; let px = o.a === 'c' ? x - w / 2 : o.a === 'r' ? x - w : x;
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = c.strokeStyle = o.color; c.lineWidth = o.line || 1; c.lineJoin = 'round';
    for (const g of G(t)) { if (o.line) c.strokeText(g, px, y); else c.fillText(g, px, y); px += c.measureText(g).width + k; }
    return { s: o.s, w };
  }
  // 縦書き。長音や括弧、英数字は寝かせ、句読点と小さいかなは右上へ寄せる。x は列の真ん中、y は上端
  const TURN = /^[ー〜～―…‥「」『』（）()［］\[\]【】〈〉《》＝=\-–—:：;；→]$/, LATIN = /^[A-Za-z0-9.,'’"&/+ ]$/, SMALL = /^[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ]$/, KUTEN = /^[、。，．]$/;
  const VG = t => { const out = []; for (const g of G(t)) { const p = out[out.length - 1]; if (/^[!?！？]$/.test(g) && p && /^[!?！？]$/.test(p)) out[out.length - 1] = p + g; else out.push(g); } return out; };
  function advance(c, g, o) { setFont(c, o); return (LATIN.test(g) ? c.measureText(g).width + o.s * 0.04 : /^\s$/.test(g) ? o.s * 0.5 : o.s) + (o.k || 0) * o.s; }
  const vLen = (c, t, o) => VG(t).reduce((a, g) => a + advance(c, g, o), 0) - (t ? (o.k || 0) * o.s : 0);
  function vtext(c, t, x, y, o) {
    o = Object.assign({ s: 20, k: 0, color: '#000' }, o); t = String(t || ''); if (!t) return { s: o.s, h: 0 };
    if (o.max) { while (vLen(c, t, o) > o.max && o.s > (o.min || 14)) o.s -= 1; while (vLen(c, t, o) > o.max && G(t).length > 1) t = G(t).slice(0, -2).join('') + '…'; }
    setFont(c, o); const s = o.s; let py = y;
    c.fillStyle = c.strokeStyle = o.color; c.lineWidth = o.line || 1; c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const put = (g, a, b) => (o.line ? c.strokeText(g, a, b) : c.fillText(g, a, b));
    for (const g of VG(t)) {
      const ad = advance(c, g, o);
      if (LATIN.test(g) || TURN.test(g)) { c.save(); c.translate(x, py + (ad - (o.k || 0) * s) / 2); c.rotate(Math.PI / 2); put(g, 0, 0); c.restore(); }
      else if (/^[!?！？]{2}$/.test(g)) { const n = g.replace(/！/g, '!').replace(/？/g, '?'); put(n[0], x - s * 0.17, py + s * 0.5); put(n[1], x + s * 0.17, py + s * 0.5); }
      else if (KUTEN.test(g)) put(g, x + s * 0.6, py + s * 0.5 - s * 0.6);
      else if (SMALL.test(g)) put(g, x + s * 0.1, py + s * 0.5 - s * 0.1);
      else put(g, x, py + s * 0.5);
      py += ad;
    }
    return { s, h: py - y };
  }
  // 題を、意味の切れ目に近い所で2つに分ける（6文字以下はそのまま）
  function halves(t) {
    const L = G(t); if (L.length <= 6) return [t];
    // 切れ目の候補：空白と「・」、副題のはじまり（〜や括弧）の前。英単語の間の空白（DEAD HEAT など）は、英語だけの題のときだけ
    const la = g => /[A-Za-z0-9]/.test(g || ''), half = L.length / 2, near = a => a.sort((p, q) => Math.abs(p - half) - Math.abs(q - half))[0];
    const all = L.map((g, i) => i).filter(i => i > 1 && i < L.length - 2), gap = all.filter(i => /^[\s・　]$/.test(L[i])), inEn = i => la(L[i - 1]) && la(L[i + 1]);
    const sub = all.filter(i => /^[〜～「『（(【]$/.test(L[i]) && !/^[\s・　]$/.test(L[i - 1])), good = gap.filter(i => !inEn(i)).concat(sub), at = near(good.length ? good : /[ぁ-んァ-ヶ一-龠]/.test(t) ? [] : gap);
    if (at) return [L.slice(0, at).join(''), L.slice(sub.includes(at) ? at : at + 1).join('')];
    const mid = L.length / 2; let best = Math.ceil(mid), score = 99;
    for (let i = 2; i <= L.length - 2; i++) {
      if (/^[ーぁぃぅぇぉっゃゅょァィゥェォッャュョ、。」』）！？!?]$/.test(L[i]) || (/[A-Za-z0-9]/.test(L[i]) && /[A-Za-z0-9]/.test(L[i - 1]))) continue;
      if (inEn(i) || inEn(i - 1)) continue;
      const kata = g => /[ァ-ヶー]/.test(g), kan = g => /[一-龠々]/.test(g);
      const d = Math.abs(i - mid) + (/^[のとはをにへが]$/.test(L[i - 1]) ? -1 : 0) + (/[ぁ-ん]/.test(L[i - 1]) && !/[ぁ-ん]/.test(L[i]) ? -0.4 : 0) + ((kata(L[i]) && kata(L[i - 1])) || (kan(L[i]) && kan(L[i - 1])) ? 2 : 0);
      if (d <= score + 1e-9) { score = d; best = i; }
    }
    return [L.slice(0, best).join(''), L.slice(best).join('')];
  }
  // 決まった幅で折り返す（行の頭に来てはいけない字は前の行へ）
  function wrap(c, t, o, max, lines) {
    const out = ['']; for (const g of G(String(t || '').replace(/\s*\n\s*/g, '\n'))) { if (g === '\n') { out.push(''); continue; } const cur = out[out.length - 1]; if (cur && widthOf(c, cur + g, o) > max && !/^[、。」』）！？!?ー…]$/.test(g)) out.push(g); else out[out.length - 1] = cur + g; }
    if (out.length > lines) { const last = G(out[lines - 1]); out.length = lines; out[lines - 1] = last.slice(0, -1).join('') + '…'; }
    return out;
  }

  // ---- 図形
  function star(c, x, y, r, inner = 0.62) { c.beginPath(); for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, q = i % 2 ? r * inner : r; c[i ? 'lineTo' : 'moveTo'](x + q * Math.cos(a), y + q * Math.sin(a)); } c.closePath(); }
  // 八芒星を敷きつめた、アラビアの幾何学模様
  function lattice(c, x0, y0, x1, y1, step, color, lw) {
    c.save(); c.strokeStyle = color; c.lineWidth = lw;
    for (let y = y0, r = 0; y <= y1 + step; y += step, r++) for (let x = x0; x <= x1 + step; x += step) {
      star(c, x, y, step * 0.5, 0.765); c.stroke();
      c.beginPath(); c.moveTo(x + step * 0.5, y); c.lineTo(x + step * 0.5, y); c.stroke();
      const cx = x + step / 2, cy = y + step / 2, d = step * 0.21; c.beginPath(); c.moveTo(cx, cy - d); c.lineTo(cx + d, cy); c.lineTo(cx, cy + d); c.lineTo(cx - d, cy); c.closePath(); c.stroke();
    }
    c.restore();
  }
  const line = (c, x0, y0, x1, y1, color, lw = 1) => { c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  function corners(c, i, len, color) { c.strokeStyle = color; c.lineWidth = 1.5; for (const [x, y, a, b] of [[i, i, 1, 1], [W - i, i, -1, 1], [i, H - i, 1, -1], [W - i, H - i, -1, -1]]) { c.beginPath(); c.moveTo(x + a * len, y); c.lineTo(x, y); c.lineTo(x, y + b * len); c.stroke(); } }
  // 上がとがったアーチ（契約書のカードと同じ形）を、好きな大きさで
  function archPath(c, x, y, w, h) {
    const P = (a, b) => [x + a * w, y + Math.min(b * w, h)]; c.beginPath(); c.moveTo(x, y + h); c.lineTo(...P(0, 0.5));
    c.bezierCurveTo(...P(0, 0.29), ...P(0.25, 0.24), ...P(0.36, 0.13)); c.bezierCurveTo(...P(0.41, 0.08), ...P(0.45, 0.04), ...P(0.5, 0));
    c.bezierCurveTo(...P(0.55, 0.04), ...P(0.59, 0.08), ...P(0.64, 0.13)); c.bezierCurveTo(...P(0.75, 0.24), ...P(1, 0.29), ...P(1, 0.5)); c.lineTo(x + w, y + h); c.closePath();
  }

  // ---- 立ち絵を読む：絵のある範囲と、頭のだいたいの場所を調べる
  async function readArt(src) {
    let img;
    if (typeof src === 'string') { if (!/^(data:image\/|blob:)/.test(src)) return null; img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); if (!img) return null; }
    else img = src;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!iw || !ih) return null;
    const k = Math.min(1, 240 / Math.max(iw, ih)), w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h).data; let clear = 0, x0 = w, x1 = -1, y0 = h, y1 = -1; const row = new Array(h).fill(0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = d[(y * w + x) * 4 + 3]; if (a < 40) clear++; else { row[y]++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    const cut = clear > w * h * 0.04 && x1 >= 0;
    if (!cut) return { img, iw, ih, cut: false, box: { x: 0, y: 0, w: iw, h: ih }, head: { x: iw / 2, y: Math.min(ih * 0.2, iw * 0.34), r: Math.min(iw * 0.24, ih * 0.14) } };
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, tall = bh / bw, hh = tall > 1.7 ? bh * 0.15 : tall > 1.15 ? bh * 0.26 : bh * 0.42; // 頭の高さのめやす：全身・膝上・胸から上
    let sx = 0, n = 0; for (let y = Math.round(y0 + hh * 0.25); y < Math.min(h, y0 + hh); y++) for (let x = x0; x <= x1; x++) if (d[(y * w + x) * 4 + 3] >= 128) { sx += x; n++; }
    return { img, iw, ih, cut: true, box: { x: x0 / k, y: y0 / k, w: bw / k, h: bh / k }, head: { x: (n ? sx / n : (x0 + x1) / 2) / k, y: (y0 + hh * 0.58) / k, r: hh * 0.62 / k } };
  }
  // 顔のアップを、枠（x,y,w,h）いっぱいに描く。zoom は大きさ、adj は本人がずらした量
  function faceIn(c, art, x, y, w, h, zoom, adj) {
    const z = Math.min(w, h) / (art.head.r * 2) * zoom * adj.z, cx = x + w / 2 + adj.x * W, cy = y + h / 2 + adj.y * W;
    let ix = cx - art.head.x * z, iy = cy - art.head.y * z; const w1 = art.iw * z, h1 = art.ih * z;
    if (!art.cut) { if (w1 >= w) ix = Math.min(x, Math.max(x + w - w1, ix)); if (h1 >= h) iy = Math.min(y, Math.max(y + h - h1, iy)); }
    c.drawImage(art.img, ix, iy, w1, h1);
  }
  // 全身：頭の先から足までを、高さ h に合わせる。横に広がった絵は、幅の上限まで
  function bodyAt(art, cx, top, h, maxW, adj) {
    const b = art.box, z0 = Math.min(h / b.h, maxW / b.w), z = z0 * adj.z, bottom = top + h;
    // 足もとをそろえ、頭の中心と絵の中心の間を、枠の中心に合わせる
    const mid = b.x + b.w / 2 + (art.head.x - (b.x + b.w / 2)) * 0.35;
    return { x: cx - mid * z + adj.x * W, y: bottom - (b.y + b.h) * z + adj.y * W, w: art.iw * z, h: art.ih * z, bodyH: b.h * z };
  }
  // 絵の形を1色で塗りつぶした影
  function shade(art, color, w, h) { const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h)); const c = cv.getContext('2d'); c.drawImage(art.img, 0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, cv.width, cv.height); return cv; }
  // 主役の立ち絵。背景つきの絵は切り抜けないので、アーチの窓に入れて見せる
  function body(c, art, cx, top, h, maxW, adj, o = {}) {
    if (!art) return null;
    if (!art.cut) {
      const w = Math.min(o.panelW || maxW, h * 0.62), x = cx - w / 2, z = Math.max(w / art.iw, h / art.ih) * adj.z;
      c.save(); archPath(c, x, top, w, h); c.fillStyle = o.panel || '#222'; c.fill(); c.clip();
      c.drawImage(art.img, cx - art.iw * z / 2 + adj.x * W, top + adj.y * W, art.iw * z, art.ih * z); c.restore();
      archPath(c, x, top, w, h); c.strokeStyle = o.edge || '#fff'; c.lineWidth = 3; c.stroke(); return { bodyH: h };
    }
    const f = bodyAt(art, cx, top, h, maxW, adj);
    if (o.shadow) { const s = o.shadow, sh = shade(art, s.color, f.w * SCALE / 2, f.h * SCALE / 2); c.save(); c.globalAlpha = s.a ?? 1; c.drawImage(sh, f.x + s.x, f.y + s.y, f.w * (s.k || 1), f.h * (s.k || 1)); c.restore(); }
    c.save(); c.imageSmoothingQuality = 'high'; c.shadowColor = o.soft || 'rgba(0,0,0,.35)'; c.shadowBlur = 28 * SCALE; c.shadowOffsetY = 8 * SCALE; c.drawImage(art.img, f.x, f.y, f.w, f.h); c.restore();
    return f;
  }
  // 立ち絵がないとき：八芒星の印
  function emptyMark(c, cx, cy, r, color, label) { c.fillStyle = alpha(color, 0.16); star(c, cx, cy, r); c.fill(); c.strokeStyle = color; c.lineWidth = 3; star(c, cx, cy, r); c.stroke(); c.lineWidth = 1.5; star(c, cx, cy, r * 0.8); c.stroke(); text(c, label, cx, cy + 9, { s: 26, w: 500, color, a: 'c', k: 0.12 }); }
  function radar(c, cx, cy, R, vals, o) {
    const N = vals.length, nums = vals.map(v => (v.v == null || v.v === '' || !Number.isFinite(+v.v) ? null : Math.max(0, +v.v))), top = Math.max(6, ...nums.map(v => v || 0)), pt = (i, f) => { const a = -Math.PI / 2 + 2 * Math.PI * i / N; return [cx + f * R * Math.cos(a), cy + f * R * Math.sin(a)]; };
    const poly = f => { c.beginPath(); for (let i = 0; i < N; i++) c[i ? 'lineTo' : 'moveTo'](...pt(i, f(i))); c.closePath(); };
    for (const f of [1 / 3, 2 / 3, 1]) { poly(() => f); c.strokeStyle = alpha(o.line, f === 1 ? 0.9 : 0.4); c.lineWidth = 1; c.stroke(); }
    for (let i = 0; i < N; i++) line(c, cx, cy, ...pt(i, 1), alpha(o.line, 0.4));
    if (nums.some(v => v != null)) { poly(i => (nums[i] || 0) / top); c.fillStyle = alpha(o.accent, 0.42); c.fill(); c.strokeStyle = o.accent; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke(); }
    vals.forEach((v, i) => { const [x, y] = pt(i, 1 + 27 / R); const n = v.v == null || v.v === '' ? '—' : String(v.v); const w = widthOf(c, v.label, { s: 15, w: 500 }) + 7 + widthOf(c, n, { s: 21, w: 600, f: MIN }); const l = x - w / 2; text(c, v.label, l, y + 7, { s: 15, w: 500, color: o.sub }); text(c, n, l + w - widthOf(c, n, { s: 21, w: 600, f: MIN }), y + 8, { s: 21, w: 600, f: MIN, color: o.ink }); });
  }

  // ---- カードに載せる言葉。書かれていないものは、欄ごと出さない
  function facts(s, r, o) {
    const parts = String(s.name || '').split('/'), name = parts[0].trim() || '名前なし', latin = parts.slice(1).join('/').trim(), t = v => String(v ?? '').trim();
    const rows = [['種族', t(s.race)], ['性別', t(s.sex)], ['年齢', t(s.age)], ['所属', t(s.affiliation)], ['PL', t(s.pl)]].filter(x => x[1]);
    return { name, latin, rows, no: t(s.pcNo) ? t(s.pcNo).padStart(2, '0') : '', creeds: (s.creeds || []).filter(c => c && t(c.n)).map(c => ({ n: t(c.n), v: t(c.v) })), title: t(o.title), quote: t(o.quote),
      ab: root.DH_DATA && r && r.abilities ? root.DH_DATA.ABILITIES.map(a => ({ label: a, v: (r.abilities[a] || {}).dice })) : [], hp: r && r.hp, mp: r && r.mp };
  }
  const SYSTEM = 'ゲヘナ～アナスタシス～';

  // 名前：1行で小さくなりすぎるときは、切れ目で2行に折る。y は1行のときの文字の下端
  function nameLines(c, name, x, y, max, o, y1, y2) {
    if (widthOf(c, name, Object.assign({}, o, { s: 50 })) <= max) return text(c, name, x, y, Object.assign({ max, min: 40 }, o));
    const P = halves(name); let s = 42; while (s > 22 && P.some(p => widthOf(c, p, Object.assign({}, o, { s })) > max)) s--;
    P.forEach((p, i) => text(c, p, x, [y1, y2][i], Object.assign({}, o, { s, max, min: 22 })));
  }

  // ================= 劇場：暗い舞台、色の円、ずらした影、左右に割った大きな題
  function theater(c, f, art, pc, adj) {
    const bg = mix(pc, '#0c090d', 0.88), deep = mix(pc, '#060406', 0.94), disc = lum(pc) > 0.42 ? mix(pc, '#1a0f14', 0.3) : pc, ink = '#fbf6ee', sub = readable(mix(pc, '#ffffff', 0.55), bg);
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    lattice(c, 20, 20, W, H, 120, alpha(pc, 0.13), 1);
    c.fillStyle = disc; c.beginPath(); c.arc(500, 520, 372, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(500, 520, 372, 0, 7); c.clip(); lattice(c, 20, 40, W, 960, 120, alpha(deep, 0.3), 1.6); c.restore();
    c.strokeStyle = alpha(disc, 0.8); c.lineWidth = 1.5; c.beginPath(); c.arc(500, 520, 396, 0, 7); c.stroke();
    for (let i = 0; i < 48; i++) { const a = i * Math.PI / 24, r1 = i % 6 ? 412 : 430; line(c, 500 + 402 * Math.cos(a), 520 + 402 * Math.sin(a), 500 + r1 * Math.cos(a), 520 + r1 * Math.sin(a), alpha(disc, 0.8), 1.5); }
    // 題：縦書きを左右へ。右の上から読みはじめ、左の少し下へ続く
    if (f.title) {
      const P = halves(cut(f.title, 60)), o = { s: 158, w: 600, f: MIN, color: ink, k: 0.02, min: 26 };
      const s = Math.min(...P.map(p => { let z = 158; while (vLen(c, p, Object.assign({}, o, { s: z })) > 860 && z > 26) z -= 2; return z; })); o.s = s;
      vtext(c, P[0], W - 62 - s / 2, 96, Object.assign({ max: 860 }, o));
      if (P[1]) vtext(c, P[1], 62 + s / 2, Math.max(150, Math.min(300, 1130 - vLen(c, P[1], o))), Object.assign({ max: 860 }, o));
    }
    if (art) body(c, art, 500, 78, 1160, 860, adj.body, { shadow: art.cut ? { color: deep, a: 0.62, x: 46, y: 22 } : null, soft: 'rgba(0,0,0,.45)', edge: sub, panel: deep, panelW: 540 });
    else emptyMark(c, 500, 520, 190, ink, '立ち絵なし');
    // 足もとを舞台の闇へ沈めて、名前を置く
    const g = c.createLinearGradient(0, 1190, 0, 1290); g.addColorStop(0, alpha(deep, 0)); g.addColorStop(0.5, alpha(deep, 0.3)); g.addColorStop(1, deep); c.fillStyle = g; c.fillRect(0, 1190, W, 101); c.fillStyle = deep; c.fillRect(0, 1290, W, H - 1290);
    const left = 70, right = W - 70;
    text(c, SYSTEM, left, 62, { s: 19, w: 600, f: MIN, k: 0.16, color: sub });
    let nx = left; if (f.no) { const n = text(c, f.no, left - 4, 1378, { s: 136, w: 600, f: MIN, color: disc === pc ? readable(pc, deep, 3) : readable(disc, deep, 3) }); nx = left + n.w + 28; }
    nameLines(c, f.name, nx, f.latin ? 1346 : 1372, right - nx, { s: 92, w: 600, f: MIN, k: 0.05, color: ink }, 1314, 1358);
    if (f.latin) text(c, f.latin, nx + 3, 1384, { s: 23, w: 500, k: 0.14, color: sub, max: right - nx, min: 15 });
    line(c, left, 1406, right, 1406, alpha(sub, 0.55), 1.2);
    let x = left; for (const [k, v] of f.rows) { const o = { s: 21, w: 500, color: ink }, kw = widthOf(c, k, { s: 16, w: 500 }), vv = cut(v, 14), vw = widthOf(c, vv, o); if (x + kw + 8 + vw > right) break; text(c, k, x, 1440, { s: 16, w: 500, color: sub }); text(c, vv, x + kw + 8, 1441, o); x += kw + vw + 40; }
    if (f.quote) text(c, `「${f.quote.replace(/^「|」$/g, '').replace(/\n/g, ' ')}」`, left - 8, 1478, { s: 24, w: 600, f: MIN, color: ink, k: 0.04, max: right - left, min: 16 });
    else creedLine(c, f, left, 1477, right, ink, sub);
  }
  function creedLine(c, f, x, y, right, ink, sub) { if (!f.creeds.length) return; text(c, '信条', x, y - 1, { s: 16, w: 500, color: sub }); x += 48; for (const q of f.creeds.slice(0, 2)) { const n = cut(q.n, 14), w = widthOf(c, n, { s: 23, w: 600, f: MIN }) + 8 + widthOf(c, q.v, { s: 16, w: 500 }); if (x + w > right) break; const a = text(c, n, x, y, { s: 23, w: 600, f: MIN, color: ink }); text(c, q.v, x + a.w + 8, y - 1, { s: 16, w: 500, color: sub }); x += w + 34; } }

  // ================= 余白：白い紙、右に色の帯と顔のアップ、縦書きの名前
  function margin(c, f, art, pc, adj) {
    const paper = mix('#ffffff', pc, 0.035), band = mix('#ffffff', pc, lum(pc) > 0.35 ? 0.5 : 0.36), ink = mix('#17131a', pc, 0.08), sub = readable(mix(pc, '#4a4450', 0.55), paper), bx = 632;
    c.fillStyle = paper; c.fillRect(0, 0, W, H);
    c.fillStyle = band; c.fillRect(bx, 0, W - bx, H);
    c.save(); c.beginPath(); c.rect(bx, 0, W - bx, H); c.clip(); lattice(c, bx + 40, 30, W, H, 96, alpha('#ffffff', 0.34), 1.4);
    if (art) { // 顔のアップは色の帯に刷ったように、うすく
      const cv = document.createElement('canvas'); cv.width = (W - bx) * SCALE; cv.height = H * SCALE; const q = cv.getContext('2d'); q.scale(SCALE, SCALE); q.translate(-bx, 0); q.imageSmoothingQuality = 'high';
      faceIn(q, art, bx, art.cut ? 170 : 0, W - bx, art.cut ? 620 : 1180, 1.62, adj.face); q.globalCompositeOperation = 'source-atop'; q.fillStyle = alpha(mix(pc, '#ffffff', 0.35), 0.5); q.fillRect(bx, 0, W - bx, H);
      q.globalCompositeOperation = 'destination-in'; const g = q.createLinearGradient(0, 760, 0, 1180); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(bx, 0, W - bx, H);
      c.globalAlpha = 0.72; c.drawImage(cv, bx, 0, W - bx, H);
    }
    c.restore();
    line(c, bx, 0, bx, H, alpha(ink, 0.35), 1); line(c, 56, 1118, 300, 1118, alpha(ink, 0.35), 1);
    // 大きな番号
    if (f.no) { text(c, f.no, 44, 300, { s: 300, w: 600, f: MIN, color: mix('#ffffff', pc, 0.3) }); text(c, 'PC', 58, 62, { s: 26, w: 600, f: MIN, k: 0.1, color: ink }); }
    text(c, SYSTEM, f.no ? 112 : 58, 61, { s: 18, w: 600, f: MIN, k: 0.12, color: sub });
    if (art) body(c, art, art.cut ? 506 : 548, 92, art.cut ? 1330 : 1200, 760, adj.body, { panelW: 440, soft: alpha(mix(pc, '#000000', 0.55), 0.3), edge: ink, panel: band });
    else emptyMark(c, 480, 700, 190, sub, '立ち絵なし');
    // 名前：左に縦書き。長いときは2列に折る
    const top = 356, room = 730, L = G(f.name), one = Math.floor(room / (L.length * 1.06)), o = { w: 600, f: MIN, k: 0.06, color: ink };
    let nx = 108;
    if (one >= 50 || L.length < 8) nx = 58 + vtext(c, f.name, 58 + Math.min(98, one) / 2, top, Object.assign({ s: Math.min(98, one), max: room, min: 24 }, o)).s + 12;
    else { const P = halves(cut(f.name, 30)), s = Math.max(24, Math.min(58, ...P.map(p => Math.floor(room / (G(p).length * 1.06))))); P.forEach((p, i) => vtext(c, p, 58 + s / 2 + (P.length - 1 - i) * (s * 1.22), top, Object.assign({ s, max: room, min: 20 }, o))); nx = 58 + s * 2.3; }
    if (f.latin) { c.save(); c.translate(nx + 4, top + 4); c.rotate(Math.PI / 2); text(c, f.latin, 0, 0, { s: 21, w: 500, k: 0.14, color: sub, max: room - 10, min: 13 }); c.restore(); }
    // 左下：項目
    let y = 1152; for (const [k, v] of f.rows) { text(c, k, 58, y, { s: 16, w: 500, color: sub }); text(c, v, 112, y + 1, { s: 20, w: 500, color: ink, max: 190, min: 14 }); y += 32; }
    if (f.creeds.length) { y += 8; f.creeds.slice(0, 2).forEach((q, i) => { if (!i) text(c, '信条', 58, y, { s: 16, w: 500, color: sub }); const a = text(c, q.n, 112, y + 1, { s: 21, w: 600, f: MIN, color: ink, max: 150, min: 14 }); text(c, q.v, 112 + a.w + 8, y, { s: 15, w: 500, color: sub }); y += 32; }); }
    // 右：題とひとこと（縦書き）。帯の色の上なので、濃い墨
    const tb = readable(ink, band, 7);
    if (f.title) { const P = halves(cut(f.title, 60)), z = Math.min(70, ...P.map(p => Math.floor(620 / (G(p).length * 1.08)))), s = Math.max(20, z); P.forEach((p, i) => vtext(c, p, W - 58 - s / 2 - i * s * 1.25, 800 + i * s * 0.9, { s, w: 600, f: MIN, k: 0.06, color: tb, max: 640 - i * s * 0.9, min: 20 })); }
    if (f.quote) wrap(c, f.quote, { s: 22, w: 600, f: MIN }, 400, 3).forEach((l, i) => vtext(c, l, W - 72 - i * 40, 92, { s: 23, w: 600, f: MIN, k: 0.1, color: tb, max: 480, min: 16 }));
    corners(c, 28, 26, alpha(ink, 0.55));
  }

  // ================= 差分棚：色の壁、右に表情の小窓、下に名前とレーダー
  function shelf(c, f, art, pc, adj, arts) {
    const wall = lum(pc) > 0.5 ? mix(pc, '#3a1c28', 0.12) : pc, dark = mix(pc, '#140e14', 0.86), onWall = ratio('#ffffff', wall) >= 3 ? '#ffffff' : dark, onDark = '#fbf6ee', sub = readable(mix(pc, '#ffffff', 0.5), dark), base = 1196;
    c.fillStyle = wall; c.fillRect(0, 0, W, H); lattice(c, -30, 6, W, base, 150, alpha('#ffffff', 0.2), 1.8);
    c.fillStyle = dark; c.fillRect(0, base, W, H - base);
    // 題：左のはしに縦書きで1列
    if (f.title) { const o = { w: 600, f: MIN, color: onWall, k: 0.03 }; let s = 128; while (s > 26 && vLen(c, f.title, Object.assign({ s }, o)) > 1080) s -= 2; vtext(c, f.title, 48 + s / 2, 74, Object.assign({ s, max: 1090, min: 24 }, o)); }
    // 右の棚。差分が1枚なら大きな窓を1つ、2枚以上なら縦に並べる（多いときは2列）
    const L = (arts || []).filter(Boolean), sx = 700, sw = 252, sy = 74, sh = base - 60 - sy, gap = 16;
    if (L.length) {
      const cols = L.length > 4 ? 2 : 1, rowsN = Math.ceil(L.length / cols), bw = (sw - gap * (cols - 1)) / cols, bh = Math.min((sh - gap * (rowsN - 1)) / rowsN, L.length === 1 ? 640 : bw * (cols === 2 ? 2.4 : 1.3)), used = bh * rowsN + gap * (rowsN - 1), y0 = sy + (sh - used) * (L.length === 1 ? 0.15 : 0);
      L.forEach((a, i) => { const x = sx + (i % cols) * (bw + gap), y = y0 + Math.floor(i / cols) * (bh + gap);
        c.fillStyle = mix('#ffffff', pc, 0.16); c.fillRect(x, y, bw, bh); c.save(); c.beginPath(); c.rect(x, y, bw, bh); c.clip(); c.imageSmoothingQuality = 'high'; faceIn(c, a.art, x, y, bw, bh, L.length === 1 ? 1.5 : 1.12, adj.face); c.restore();
        c.strokeStyle = dark; c.lineWidth = 3; c.strokeRect(x, y, bw, bh);
        if (a.name && L.length > 1) { const n = cut(a.name, 10), w = widthOf(c, n, { s: 17, w: 500 }) + 18; c.fillStyle = dark; c.fillRect(x, y + bh - 30, w, 30); text(c, n, x + 9, y + bh - 9, { s: 17, w: 500, color: onDark }); } });
    }
    if (art) body(c, art, 426, 62, 1178, 500, adj.body, { soft: alpha(dark, 0.5), edge: onDark, panel: dark });
    else emptyMark(c, 426, 640, 190, onWall, '立ち絵なし');
    // 下の台に名前。足もとは台のふちに立つ
    const left = 60, right = 660; text(c, `${SYSTEM}${f.no ? '　PC ' + f.no : ''}`, left, 1300, { s: 19, w: 600, f: MIN, k: 0.1, color: sub });
    nameLines(c, f.name, left - 2, 1378, right - left, { s: 84, w: 600, f: MIN, k: 0.04, color: onDark }, 1342, 1384);
    if (f.latin) text(c, f.latin, left, 1410, { s: 21, w: 500, k: 0.12, color: sub, max: right - left, min: 14 });
    if (f.quote) text(c, `「${f.quote.replace(/^「|」$/g, '').replace(/\n/g, ' ')}」`, left - 7, 1446, { s: 22, w: 600, f: MIN, color: onDark, max: right - left, min: 15 }); else creedLine(c, f, left, 1446, right, onDark, sub);
    let x = left; for (const [k, v] of f.rows) { const vv = cut(v, 12), kw = widthOf(c, k, { s: 15, w: 500 }), vw = widthOf(c, vv, { s: 19, w: 500 }); if (x + kw + 6 + vw > right) break; text(c, k, x, 1477, { s: 15, w: 500, color: sub }); text(c, vv, x + kw + 6, 1478, { s: 19, w: 500, color: onDark }); x += kw + vw + 28; }
    if (f.ab.length) radar(c, 826, 1350, 92, f.ab, { line: sub, sub, ink: onDark, accent: readable(pc, dark, 3) });
  }

  // 使う文字の書体を先に読み込む（日本語の書体は、文字ごとに分かれているため）
  async function fonts(s, o, arts) {
    if (!document.fonts || !document.fonts.load) return;
    const t = [s.name, s.pl, s.race, s.sex, s.age, s.affiliation, o.title, o.quote, ...(s.creeds || []).flatMap(c => [c && c.n, c && c.v]), ...arts.map(a => a.name), SYSTEM, '種族性別年齢所属信条立ち絵なし名前PC「」…—0123456789', ...((root.DH_DATA || {}).ABILITIES || [])].join('');
    await Promise.all([['600', 'Shippori Mincho B1'], ['500', 'Zen Kaku Gothic New']].map(([w, f]) => document.fonts.load(`${w} 40px "${f}"`, t).catch(() => {})));
  }
  const ZERO = () => ({ body: { x: 0, y: 0, z: 1 }, face: { x: 0, y: 0, z: 1 } });
  // arts：[{ art, name }]、main：主役にする番号。o：{ style, title, quote, adj }
  async function draw(cv, s, r, arts, main, o) {
    await fonts(s, o, arts); // ここから先は止まらずに描く（SCALE がほかの描画と混ざらないように）
    SCALE = o.scale || FULL;
    const pw = Math.round(W * SCALE), ph = Math.round(H * SCALE); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const c = cv.getContext('2d'); c.setTransform(SCALE, 0, 0, SCALE, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.imageSmoothingQuality = 'high';
    const f = facts(s, r, o), pc = pcColor(s), ok = arts.filter(a => a.art), m = (arts[main] && arts[main].art) || (ok[0] && ok[0].art) || null, adj = o.adj || ZERO();
    ({ theater, margin, shelf }[o.style] || theater)(c, f, m, pc, adj, ok);
    return cv;
  }
  const API = { draw, readArt, bodyAt, halves, facts, ZERO, STYLES, W, H, FULL, pcColor, readable, ratio };
  root.DH_DISPLAY = API; if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
