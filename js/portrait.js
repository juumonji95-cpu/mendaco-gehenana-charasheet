// 立ち絵：選んだ画像を、ブラウザに保存できる大きさまで縮める（外へは何も送らない）。
// ブラウザの保存の場所は全部で5MBほどなので、1枚あたり、だいたい150KB以下を目安にする。
// 透明な背景の立ち絵は、透明のまま（WebP、だめならPNG）。それでも大きいときは、紙の色を敷いてJPEGにする。
(function (root) {
  const MAX_W = 480, MAX_H = 900, MAX_FILE = 25 * 1024 * 1024, GOAL = 200 * 1024;

  function loadImage(file) {
    if (root.createImageBitmap) return root.createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => viaImg(file));
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('この画像は読めませんでした（PNG・JPEG・WebPなどにしてください）')); };
      img.src = url;
    });
  }
  const hasAlpha = (ctx, w, h) => {
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) return true;
    return false;
  };

  async function shrink(file) {
    if (!file || !/^image\//.test(file.type || '')) throw new Error('画像のファイルを選んでください');
    if (file.size > MAX_FILE) throw new Error('画像が大きすぎます（25MBまで）');
    const img = await loadImage(file);
    const w0 = img.width, h0 = img.height; if (!w0 || !h0) throw new Error('この画像は読めませんでした');
    const k = Math.min(1, MAX_W / w0, MAX_H / h0), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, w, h);
    if (img.close) img.close();
    const alpha = hasAlpha(ctx, w, h);
    const size = u => Math.round(u.length * 0.75);
    if (alpha) {
      for (const q of [0.86, 0.75, 0.62]) { const u = cv.toDataURL('image/webp', q); if (u.startsWith('data:image/webp') && size(u) <= GOAL) return u; }
      const png = cv.toDataURL('image/png'); if (size(png) <= GOAL) return png;
    } else {
      for (const q of [0.86, 0.75]) { const u = cv.toDataURL('image/webp', q); if (u.startsWith('data:image/webp') && size(u) <= GOAL) return u; }
    }
    // 透明をあきらめて、カードの紙の色を敷いた JPEG に
    const cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h;
    const c2 = cv2.getContext('2d'); c2.fillStyle = '#e8dcc2'; c2.fillRect(0, 0, w, h); c2.drawImage(cv, 0, 0);
    for (const q of [0.85, 0.72, 0.6]) { const u = cv2.toDataURL('image/jpeg', q); if (size(u) <= GOAL) return u; }
    return cv2.toDataURL('image/jpeg', 0.5);
  }
  const kb = src => Math.round(String(src || '').length * 0.75 / 1024);

  // 画像の縦横の比（横÷縦）。位置と大きさを決めるのに使う
  function aspect(src) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => res(img.naturalWidth && img.naturalHeight ? Math.round(img.naturalWidth / img.naturalHeight * 10000) / 10000 : 0);
      img.onerror = () => res(0);
      img.src = src;
    });
  }

  // 位置と大きさ：窓（幅W×高さH）に、画像をすき間なく敷いた大きさを1倍とする。
  // z＝大きさの倍率、x・y＝ずらした量（窓の幅・高さに対する割合）。上を基準に、左右は真ん中にそろえる。
  // 画像の比（a）がわからないときは null（そのときは、窓いっぱいに上そろえで敷く＝1倍・ずらしなしと同じ）
  const Z_MIN = 0.3, Z_MAX = 5, XY_MAX = 3;
  const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const r4 = v => Math.round(v * 10000) / 10000;
  function frame(p, W, H) {
    const a = p && Number(p.a);
    if (!(a > 0)) return null;
    const z = clamp(p.z, Z_MIN, Z_MAX, 1), w0 = Math.max(W, H * a), w = w0 * z, h = w / a;
    return { x: (W - w) / 2 + clamp(p.x, -XY_MAX, XY_MAX, 0) * W, y: clamp(p.y, -XY_MAX, XY_MAX, 0) * H, w, h };
  }
  // 窓の中の点（px, py）を動かさずに、倍率を z1 に変える
  function zoomAt(p, W, H, z1, px = W / 2, py = H / 2) {
    const f = frame(p, W, H); z1 = r4(clamp(z1, Z_MIN, Z_MAX, 1));
    if (!f) return { z: z1, x: 0, y: 0 };
    const u = (px - f.x) / f.w, v = (py - f.y) / f.h;
    const f1 = frame(Object.assign({}, p, { z: z1, x: 0, y: 0 }), W, H);
    const x1 = px - u * f1.w, y1 = py - v * f1.h;
    return { z: z1, x: r4(clamp((x1 - f1.x) / W, -XY_MAX, XY_MAX, 0)), y: r4(clamp(y1 / H, -XY_MAX, XY_MAX, 0)) };
  }
  // 画像の全体が窓に入る倍率
  const containZ = (a, W, H) => (a > 0 ? r4(clamp(Math.min(W, H * a) / Math.max(W, H * a), Z_MIN, Z_MAX, 1)) : 1);
  // SVG の <image>：位置と大きさを決めてあればそのとおり、なければ窓いっぱいに上そろえ
  function svgImage(p, W, H, extra = '') {
    const src = p && (p.src || p); if (typeof src !== 'string' || !src.startsWith('data:image/')) return ''; // 読み出し前の目印（idb:）などは描かない
    const e = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const f = frame(p, W, H);
    return f
      ? `<image href="${e(src)}" x="${f.x.toFixed(2)}" y="${f.y.toFixed(2)}" width="${f.w.toFixed(2)}" height="${f.h.toFixed(2)}" preserveAspectRatio="none"${extra}/>`
      : `<image href="${e(src)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMin slice"${extra}/>`;
  }

  // キャラカードと同じ、上がとがったアーチ窓（オジー・アーチ）の形
  const arch = (W = 380, H = 600) => `M14 ${H - 10} V200 C14 122 104 98 146 58 C166 38 180 26 ${W / 2} 12 C${W - 180} 26 ${W - 166} 38 ${W - 146} 58 C${W - 104} 98 ${W - 14} 122 ${W - 14} 200 V${H - 10} Z`;

  root.DH_PORTRAIT = { arch, shrink, kb, aspect, frame, zoomAt, containZ, svgImage, Z_MIN, Z_MAX, XY_MAX, clamp, r4 };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DH_PORTRAIT;
})(typeof window !== 'undefined' ? window : globalThis);
