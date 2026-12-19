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

  root.DH_PORTRAIT = { shrink, kb };
})(typeof window !== 'undefined' ? window : globalThis);
