// まとめ（見るだけの画面。GM画面でも使う）と、一番上へ・一番下へのボタン
S.sumOpen = new WeakSet(); // まとめで詳細を開いている闘技・魔術
function renderSum() {
  const s = sh(); if (!s) return;
  $('#v-sum').innerHTML = sumHtml(s, pcc(s), false); fitSum();
}
// 立ち絵・名前・生命力などの帯。「まとめ」と、GM画面の「判定・くわしく」で同じものを使う（切り替えても位置が動かないように）
function sumHead(s, color, gm, r) {
  const num = v => (v == null || v === '' ? '—' : Number.isFinite(+v) ? Number(v).toLocaleString('ja-JP') : esc(v));
  const creeds = s.creeds.filter(c => c.n);
  const pic = face(s) || (gm ? ownFace(s) : ''), corr = s.corruption.slice(0, r.corruptionMax).filter(Boolean).length;
  const st = [['生命力', r.hp, 'heart-pulse', '', 'l'], ['気力', r.mp, 'flame', '', 'l'], ['イニシアチブ', r.init, 'timer'], ['装甲値', r.armor.total, 'shield'], ['戦闘移動', r.moveBattle, 'footprints'], ['所持金', r.money, 'coins', 'Di']];
  return `<div class="sm-head" style="--pc:${color}">${pic ? `<img class="sface" src="${esc(pic)}" alt="">` : `<div class="sface none" aria-hidden="true">${esc((short(s.name) || '？').slice(0, 1))}</div>`}
        <div class="sname"><h2${gm ? '' : ' id="h-sum"'}><i class="pcdot"></i>${esc(short(s.name) || '名前なし')}</h2>
          <p class="who">${esc([s.pl && 'PL ' + s.pl, s.race, '総ランク ' + r.rankTotal, s.affiliation && '紫杯連 ' + s.affiliation, `堕落P ${corr}／${r.corruptionMax}`].filter(Boolean).join('・'))}</p>
          ${creeds.length ? `<p class="creeds">${creeds.map(c => `<span class="tag">信条 <b>${esc(c.n)}</b>（${esc(c.v || "肯定")}）</span>`).join('')}</p>` : ''}</div>
        <dl class="sst">${st.map(([l, v, ic, u, z]) => `<div${z ? ` class="${z}"` : ''}><dt>${I(ic)}${l}</dt><dd>${num(v)}${u ? `<small>${u}</small>` : ''}</dd></div>`).join('')}</dl></div>`;
}
function sumHtml(s, color, gm) {
  const r = C.calc(s), L = R.checks(s), sgnS = v => v > 0 ? '+' + v : '−' + Math.abs(v);
  // チップを押すと：PLは判定タブ、GMは「判定・くわしく」で、その判定のコマンドを出す
  const chip = c => `<button type="button" class="schip${c.dice > 0 ? '' : ' zero'}" data-act="sumPick" data-k="${esc(c.k)}" aria-pressed="false" aria-controls="sdet-${gm ? 'g' : 'p'}"><span class="n">${esc(c.n)}</span><b>${c.dice}${c.mod ? `<small>${sgnS(c.mod)}</small>` : ''}</b></button>`;
  const grp = (t, X, note) => X.length ? `<div class="sg"><h4>${t}</h4><div class="chips">${X.map(chip).join('')}</div>${note || ''}</div>` : '';
  const gen = L.filter(c => c.g === '一般技能'), genV = gen.filter(R.varied);
  const radar = window.DH_RADAR ? DH_RADAR.svg(D.ABILITIES.map(a => ({ label: a, v: r.abilities[a].dice })), { id: gm ? 'radar-gs' : 'radar-ps', size: 210, pad: 44, tickSize: 11 }) : '';
  const weapons = s.weapons.filter(w => w.n).map(w => { const d = R.weaponDice(w, r).dice, m = R.parseMod(w.mod);
    return `<li><span class="wn">${esc(w.n)}</span><b class="wd">${d}${m ? `<small>${sgnS(m)}</small>` : ''}</b><span class="wx">${R.STANCES.map((x, i) => (w.tg || [])[i] != null && (w.tg || [])[i] !== '' ? `${x.name}${w.tg[i]}→${(w.dm || [])[i] ?? ''}` : '').filter(Boolean).join('　')}</span></li>`; }).join('');
  // 闘技・魔術：名前の行を押すと、下に消費・時間・射程・範囲・効果が出る
  const spells = s.spells.map((x, i) => { if (!x.n) return ''; const id = `spd-${gm ? 'g' : 'p'}-${i}`, open = S.sumOpen.has(x), facts = spFacts(x);
    return `<li><button type="button" class="sptog" data-act="spTog" data-i="${i}" aria-expanded="${open}" aria-controls="${id}"><span><span class="wn">${esc(x.n)}</span><span class="wx">${esc([x.art, x.rank && 'ランク' + x.rank, x.when].filter(Boolean).join('・'))}</span></span>${I('chevron-down', 'chev')}</button>
      <div class="spdet" id="${id}"${open ? '' : ' hidden'}>${facts.length ? `<p class="tmf">${facts.map(([l, v]) => `<span>${l} <b>${esc(v)}</b></span>`).join('')}</p>` : ''}${x.eff ? `<p>${esc(x.eff)}</p>` : facts.length ? '' : '<p>効果などは、まだ書かれていません</p>'}</div></li>`; }).join('');
  // 連撃表：編集で書いた行（術技を選んだもの）と、行はないが武器で使っている術技。押すと、達成数ごとの表（補正込み）が下に出る
  const comboRows = s.combos.map((c, i) => ({ k: 'combos.' + i, o: c, art: c.art, combo: c })).filter(x => x.art);
  s.arts.forEach((x, i) => { if (x.n && !comboRows.some(y => y.art === x.n) && s.weapons.some(w => w.n && w.art === x.n)) comboRows.push({ k: 'arts.' + i, o: x, art: x.n, combo: null }); });
  const combos = comboRows.map(x => { const id = `cmd-${gm ? 'g' : 'p'}-${x.k.replace('.', '-')}`, open = S.sumOpen.has(x.o), c = { art: x.art, lv: r.arts.find(a => a.n === x.art)?.lv || 0, combo: x.combo }, m = R.comboFor(c, 0);
    const sub = [Number(m.count) ? `連撃回数${Number(m.count)}` : '', m.incMod ? `増加補正${sgnS(m.incMod)}` : '', m.chitMod ? `チット補正${sgnS(m.chitMod)}` : ''].filter(Boolean).join('・') || '補正なし';
    return `<li><button type="button" class="sptog" data-act="cmTog" data-k="${x.k}" aria-expanded="${open}" aria-controls="${id}"><span><span class="wn">${esc(x.art)}</span><span class="wx">${sub}</span></span>${I('chevron-down', 'chev')}</button>
      <div class="spdet" id="${id}"${open ? '' : ' hidden'}><table class="t ctab">${comboTableHtml(c)}</table></div></li>`; }).join('');
  const list = (t, html, empty, cls) => `<div class="sl${cls ? ' ' + cls : ''}"><h4>${t}</h4>${html ? `<ul>${html}</ul>` : `<p class="empty">${empty}</p>`}</div>`;
  return `<div class="sumv" style="--pc:${color}">
      ${sumHead(s, color, gm, r)}
      <div class="sm-grid">
        <section class="sm-p" tabindex="0" aria-label="判定"><h3>判定</h3><div class="sdet" id="sdet-${gm ? 'g' : 'p'}" aria-live="polite"><p class="snote">チップを押すと、ここにその判定のコマンドが出ます</p></div>${grp('戦闘技能', L.filter(c => c.g === '戦闘技能'))}${grp('武器', L.filter(c => c.g === '武器'))}${grp('術技', L.filter(c => c.g === '術技'))}
          ${grp('一般技能', genV, gen.length > genV.length ? `<p class="snote">ほかの${gen.length - genV.length}個は、能力値と同じ判定数</p>` : '')}</section>
        <section class="sm-p" tabindex="0" aria-label="能力値・武器・連撃表"><h3>能力値</h3><div class="sab"><div class="sradar" aria-hidden="true">${radar}</div><div class="chips">${L.filter(c => c.g === '能力値').map(chip).join('')}</div></div>
          ${list('武器', weapons, '武器なし', 'swp')}
          ${combos ? list('連撃表', combos, '', 'ssp') : ''}</section>
        <section class="sm-p" tabindex="0" aria-label="闘技・魔術とメモ"><div class="smh"><h3>闘技・魔術</h3>${spells && !gm ? tmBtn() : ''}</div>${spells ? `<div class="sl ssp"><ul>${spells}</ul></div>` : '<p class="empty">なし</p>'}
          ${s.memo ? `<div class="sl"><h4>メモ</h4><p class="smemo">${esc(s.memo)}</p></div>` : ''}</section>
      </div></div>`;
}
// 広い画面（1181px〜）では、まとめが画面の下で切れないよう、3つの枠の高さを画面に合わせる（はみ出した分は枠の中でスクロール）。
// それより狭いとき（ココフォリアの横に並べる幅）は、枠の中を隠さず、ページごと下へのばす
function fitSum() {
  requestAnimationFrame(() => $$('.view.on .sm-grid').forEach(g => {
    if (innerWidth <= 1180) { g.style.height = ''; return; }
    const ref = g.closest('#gmBody') || g.closest('.sumv'), top = g.getBoundingClientRect().top - ref.getBoundingClientRect().top;
    const hd = $('header'), hdr = hd && getComputedStyle(hd).position === 'sticky' ? hd.offsetHeight : 0;
    const own = g.closest('#v-sum') ? g.getBoundingClientRect().top + scrollY : hdr + 8 + top; // GM画面は、このPCのところまで送ったときに1画面
    g.style.height = Math.max(360, innerHeight - own - 16) + 'px';
    // まとめタブ：ページの下の余白の分もふくめて、ページ全体が画面に収まるように詰める
    if (g.closest('#v-sum')) { const over = document.documentElement.scrollHeight - innerHeight; if (over > 0) g.style.height = Math.max(360, parseFloat(g.style.height) - over) + 'px'; }
  }));
}
addEventListener('resize', () => fitSum());
// 一番上へ・一番下へ（どの画面でも。ページが長いときだけ出す）
{
  const T = $('#jTop'), B = $('#jBot');
  if (T && B) {
    T.innerHTML = I('chevron-up'); B.innerHTML = I('chevron-down');
    const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
    T.addEventListener('click', () => { scrollTo({ top: 0, behavior: smooth() }); $('#main')?.focus({ preventScroll: true }); });
    B.addEventListener('click', () => scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth() }));
    let raf = 0;
    const upd = () => { raf = 0; const max = document.documentElement.scrollHeight - innerHeight; T.hidden = !(max > 200 && scrollY > 160); B.hidden = !(max > 200 && scrollY < max - 160); };
    const q = () => { if (!raf) raf = requestAnimationFrame(upd); };
    addEventListener('scroll', q, { passive: true }); addEventListener('resize', q); addEventListener('hashchange', () => setTimeout(q, 300));
    new ResizeObserver(q).observe(document.body); q();
  }
}
