// 能力値のレーダーチャート（SVG）。diagram-design の type-radar の作法：
// 輪は5本（0.2〜1.0）、いちばん上から時計回り、目盛りの数は上の軸だけ、点は1つの系列だけ、影なし。
// 能力値は6種類（ルールの数）なので、軸は6本にしている。
(function (root) {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // values: [{label, v}] ／ o: {size, id, title, scaleMin, ink, sub, line, accent, fill, labelSize, showValues}
  function svg(values, o = {}) {
    const N = values.length, size = o.size || 240, pad = o.pad ?? 42, R = size / 2 - pad, cx = size / 2, cy = size / 2;
    // raw：数の表示に使う実際の数（マイナスもそのまま）。nums：形を描く数（マイナスは中心＝0で止める）
    const raw = values.map(x => (Number.isFinite(+x.v) && x.v !== null && x.v !== '' ? +x.v : null));
    const nums = raw.map(v => (v == null ? null : Math.max(0, v)));
    const have = nums.some(v => v != null);
    const top = Math.max(o.scaleMin || 6, ...nums.filter(v => v != null));
    const S = top <= 10 ? Math.ceil(top / 2) * 2 : Math.ceil(top / 5) * 5; // 目盛りの最大（偶数か5の倍数にそろえる）
    const pt = (i, f) => { const a = -Math.PI / 2 + 2 * Math.PI * i / N; return [cx + f * R * Math.cos(a), cy + f * R * Math.sin(a)]; };
    const P = arr => arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const ink = o.ink || 'var(--ink)', sub = o.sub || 'var(--sub)', line = o.line || 'var(--line2)', acc = o.accent || 'var(--brass)', fill = o.fill || 'color-mix(in srgb,var(--brass) 26%,transparent)';
    const id = o.id || 'radar';
    const RF = o.rings || [0.2, 0.4, 0.6, 0.8, 1];
    const rings = RF.map((f, k) => `<polygon points="${P(values.map((_, i) => pt(i, f)))}" fill="none" stroke="${line}" stroke-opacity="${k === RF.length - 1 ? 0.9 : 0.45}" stroke-width="1"/>`).join('');
    const spokes = values.map((_, i) => { const [x, y] = pt(i, 1); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${line}" stroke-opacity=".6" stroke-width="1"/>`; }).join('');
    const ls = o.labelSize || 12;
    const labels = values.map((x, i) => {
      const [lx, ly] = pt(i, 1 + 14 / R);
      const anchor = Math.abs(lx - cx) < 4 ? 'middle' : lx > cx ? 'start' : 'end';
      // 名前の下に数（上の軸は、名前の上に数がこないよう、2行とも上へ）
      const isTop = ly < cy - R * 0.6, isBottom = ly > cy + R * 0.6;
      const y1 = isTop ? ly - ls * 1.25 : isBottom ? ly + ls * 0.95 : ly - ls * 0.15;
      const vs = o.valueSize || ls, vf = o.valueFont ? ` font-family="${o.valueFont}"` : '';
      const val = o.showValues !== false && nums[i] != null ? `<tspan x="${lx.toFixed(1)}" dy="${(vs * 1.1).toFixed(1)}" fill="${acc}" font-weight="${o.valueWeight || 800}" font-size="${vs}"${vf}>${raw[i]}</tspan>` : '';
      return `<text x="${lx.toFixed(1)}" y="${y1.toFixed(1)}" text-anchor="${anchor}" font-size="${ls}" font-weight="${o.labelWeight || 700}" fill="${ink}"${o.labelSpacing ? ` letter-spacing="${o.labelSpacing}"` : ''}>${esc(x.label)}${val}</text>`;
    }).join('');
    const ticks = (o.ticks === false ? [] : [0.5, 1]).map(f => { const [, y] = pt(0, f); return `<text x="${cx - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="${o.tickSize || Math.max(9, ls - 3)}" fill="${sub}">${Math.round(S * f)}</text>`; }).join('');
    const shape = have ? `<polygon points="${P(nums.map((v, i) => pt(i, (v || 0) / S)))}" fill="${fill}" stroke="${acc}" stroke-width="2" stroke-linejoin="round"/>`
      + nums.map((v, i) => { const [x, y] = pt(i, (v || 0) / S); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${acc}"/>`; }).join('') : '';
    const desc = have ? values.map((x, i) => `${x.label}${raw[i] ?? '—'}`).join('、') : '種族を選ぶと、能力値の形が出ます';
    return `<svg class="radar-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-labelledby="${id}-title ${id}-desc"><title id="${id}-title">${esc(o.title || '能力値のかたち')}</title><desc id="${id}-desc">${esc(desc)}</desc>${rings}${spokes}${ticks}${shape}${labels}</svg>`;
  }
  const API = { svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DH_RADAR = API;
})(typeof window !== 'undefined' ? window : globalThis);
