// GM画面：コードやファイルの読み込み、PCのタブ、早見表、1人分のくわしい表示
function gmMsg(t, bad) { const m = $('#gmMsg'); if (bad) { if (m) { m.textContent = t; m.classList.add('bad'); } } else { if (m) { m.textContent = ''; m.classList.remove('bad'); } if (t) toast(t); } }
// 受け取ったキャラシを並べる。同じPC名がいれば最新に差しかえ、人数の上限を超える分は足さない
// GM画面にJSONファイルを読み込む（PLが「JSONで保存」したもの。何人分でも、何ファイルでも）
async function gmFiles(files) {
  const list = [], bad = [];
  for (const f of [...(files || [])]) {
    try {
      if (f.size > 50 * 1024 * 1024) throw new Error('大きすぎます（50MBまで）');
      const text = await f.text(); if (!text.trim()) throw new Error('空のファイルです');
      if (ST.parseBackup(text)) throw new Error('まるごと控えのファイルです。PLに「JSONで保存」したファイルをもらってください');
      list.push(...ST.fromJson(text));
    } catch (err) { bad.push(`${f.name}：${failMsg(err)}`); }
  }
  if (!list.length) return gmMsg(bad.length ? `読み込めませんでした。${bad.join('／')}` : 'JSONファイルが選ばれていません', true);
  gmAdd(list, bad.length ? `（読めなかったファイル：${bad.join('／')}）` : '');
}
document.addEventListener('change', e => { if (e.target.id === 'gmFile') { const t = e.target; gmFiles(t.files).finally(() => { t.value = ''; }); } });
// ファイルを「キャラシコードを貼る」の欄へドラッグしても読み込める
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('#v-gm .gmadd'); if (!z || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); z.classList.add('drop'); });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('#v-gm .gmadd'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('drop'); });
document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('#v-gm .gmadd'); if (!z || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); z.classList.remove('drop'); gmFiles(e.dataTransfer.files); });
// キャラシコードとURLには立ち絵が入らない。GM画面のPCに立ち絵がないときは、このブラウザにある同じ名前のキャラシ（この卓が先）の立ち絵を見せる
function ownFace(s) {
  const n = short(s.name); if (!n) return '';
  const L = S.db.sheets.filter(e => short(e.data.name) === n && face(e.data));
  const e = L.find(x => x.table === tbl().id) || L[0]; return e ? face(e.data) : '';
}
// noFace：キャラシコードかURLから来たもの（立ち絵が入っていないので、差しかえるときは前の立ち絵を残す）
function gmAdd(list, extra, noFace) {
  let add = 0, upd = 0, skip = 0; let last = null;
  list.forEach(d => {
    const name = short(d.name);
    const old = name ? tbl().gm.find(e => short(e.data.name) === name) : null;
    if (old) { const was = old.data; old.data = ST.normalize(d); if (noFace && !old.data.portraits.length && was.portraits && was.portraits.length) { old.data.portraits = was.portraits; old.data.portraitIndex = was.portraitIndex; } old.addedAt = Date.now(); upd++; last = old.id; }
    else if (tbl().gm.length < tbl().slots) { const e = { id: ST.newId(), addedAt: Date.now(), data: ST.normalize(d) }; tbl().gm.push(e); add++; last = e.id; }
    else skip++;
  });
  if (last) S.gmTab = last;
  saveNow(); renderGm();
  gmMsg([add && `${add}人を並べました`, upd && `${upd}人を最新のキャラシに差しかえました`, skip && `PCの人数（${tbl().slots}人）を超える${skip}人は並べていません`].filter(Boolean).join('。') + (extra || '') || '並べるキャラシがありませんでした', !!skip && !add && !upd);
}
// GM画面のPCの並び替え（タブの順＝早見表の列の順）。並びは卓の gm 配列の順番そのもの
function gmMove(from, to) {
  const L = tbl().gm; if (from === to || from < 0 || to < 0 || from >= L.length || to >= L.length) return;
  const before = L.slice(), [e] = L.splice(from, 1); L.splice(to, 0, e); saveNow(); renderGm();
  $(`#v-gm .gtab[data-id="${CSS.escape(e.id)}"]`)?.focus();
  toast(`「${nm(e.data.name)}」を${to + 1}番目にしました`, { undo: () => { tbl().gm = before; saveNow(); if (S.view === 'gm') renderGm(); } });
}
let gmDrag = -1;
document.addEventListener('dragstart', e => { const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); if (!t) return; gmDrag = +t.dataset.gi; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.textContent.trim()); t.classList.add('dragging'); });
document.addEventListener('dragend', () => { gmDrag = -1; $$('#v-gm .gtab.dragging,#v-gm .gtab.dropto').forEach(x => x.classList.remove('dragging', 'dropto')); });
document.addEventListener('dragover', e => { if (gmDrag < 0) return; const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); $$('#v-gm .gtab.dropto').forEach(x => x !== t && x.classList.remove('dropto')); if (!t) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (+t.dataset.gi !== gmDrag) t.classList.add('dropto'); });
document.addEventListener('drop', e => { if (gmDrag < 0) return; const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); if (!t) return; e.preventDefault(); const f = gmDrag; gmDrag = -1; gmMove(f, +t.dataset.gi); });
document.addEventListener('keydown', e => { if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return; const t = e.target.closest && e.target.closest('#v-gm .gtab[data-gi]'); if (!t) return; e.preventDefault(); const i = +t.dataset.gi; gmMove(i, i + (e.key === 'ArrowLeft' ? -1 : 1)); });
function renderGm() {
  $('#v-list').innerHTML = '';
  const L = tbl().gm;
  if (S.gmTab !== 'table' && !gmEntry()) S.gmTab = L.length ? L[0].id : null;
  gmViewNav();
  const tabs = L.map((e, i) => `<span class="gtw"><button type="button" class="gtab" data-act="gmTab" data-id="${esc(e.id)}" data-gi="${i}" aria-pressed="${S.gmTab === e.id}"${L.length > 1 ? ` draggable="true" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight" title="ドラッグか Alt＋←→ で並べ替え（早見表の列も同じ順になります）"` : ''}><i class="pcdot" style="--pc:${gmColor(e.data, i)}"></i><span class="tx" title="${esc(short(e.data.name) || '名前なし')}">${esc(short(e.data.name) || '名前なし')}</span></button><button type="button" class="gx" data-act="gmRemove" data-id="${esc(e.id)}" title="GM画面から外す" aria-label="${esc(nm(e.data.name))}をGM画面から外す">${I('x')}</button></span>`).join('')
    + (L.length ? `<button type="button" class="gtab" data-act="gmTab" data-id="table" aria-pressed="${S.gmTab === 'table'}">${I('table')}早見表</button>` : '');
  // 卓の名前と人数は、上の見出しの帯（保存の表示の左）に。卓の切り替えと「貼る・読み込む」は、PCが並んでいれば一番下へ
  const ht = $('#hdTbl'); if (ht) ht.innerHTML = `<span class="tag count" title="${esc(tbl().name)}">${I('dice-5')}<span class="tx">${esc(tbl().name)}</span></span><span class="tag count">${L.length}／${tbl().slots}人</span>`;
  const add = `${tableBar('card', true)}
      <details class="card gmadd"${L.length ? '' : ' open'}><summary><h3>${I('clipboard-paste')}キャラシコードを貼る・JSONを読み込む</h3></summary>
        <p class="lead">PLから受け取ったキャラシコード（URLのままでも）を貼って「並べる」。JSONファイルなら「JSONファイルを選ぶ」か、ここへドラッグ。何人分でも、ほかの文章ごとまとめて貼ってOKです。同じPC名をもう一度貼ると、最新のキャラシに差しかわります。並べられるのは、この卓の「PCの人数」（卓の設定、今は${tbl().slots}人）まで。卓を切り替えると、別の卓の全員が並びます。</p>
        <label class="fld"><span>キャラシコード</span><textarea id="gmCode" class="code" rows="4" placeholder="DH3:…&#10;DH3:…"></textarea></label>
        <div class="row mt8"><button type="button" class="btn pri" data-act="gmRead">${I('clipboard-paste')}並べる</button><button type="button" class="btn" data-act="gmPick">${I('upload')}JSONファイルを選ぶ</button><input id="gmFile" type="file" accept=".json,application/json" multiple class="sr" tabindex="-1" aria-hidden="true"><button type="button" class="btn" data-act="gmLocal"${tSheets().length ? '' : ' disabled'}>${I('users')}この卓の自分のキャラシを並べる</button>${L.length ? `<button type="button" class="btn danger" data-act="gmClear">${I('x')}全員外す</button>` : ''}</div>
        <p class="msg mt8 mb0" id="gmMsg" role="status"></p></details>`;
  $('#v-gm').innerHTML = `<h2 id="h-gm" class="sr">GM画面（${esc(tbl().name)}・${L.length}／${tbl().slots}人）</h2>` + (L.length ? `<div class="gtabs" role="group" aria-label="見るPC">${tabs}</div><div id="gmBody"></div><div class="gmfoot">${add}</div>` : `${add}<p class="empty">まだだれも並んでいません。上にキャラシコードを貼ってください。</p>`);
  if (!L.length) return;
  if (S.gmTab === 'table') { $('#v-roll').innerHTML = ''; renderGmTable(); return; }
  const i = L.indexOf(gmEntry());
  if (S.gmView !== 'full') { $('#v-roll').innerHTML = ''; $('#gmBody').innerHTML = gmViewBtns('in') + sumHtml(gmEntry().data, gmColor(gmEntry().data, i), true); fitSum(); return; }
  renderRoll('#gmBody', gmColor(gmEntry().data, i));
  $('#gmBody').insertAdjacentHTML('afterbegin', gmViewBtns('in'));
  $('#gmBody').insertAdjacentHTML('beforeend', `<h3 class="gsub">キャラシ<small>読むだけ。直すときはPLに頼んで、新しいコードをもらってください</small></h3><div class="sheet">${sheetView(gmEntry().data)}</div>
      <div class="row mt16"><button type="button" class="btn danger" data-act="gmRemove">${I('x')}このPCをGM画面から外す</button><span class="msg">受け取った日時：${esc(new Date(gmEntry().addedAt).toLocaleString('ja-JP'))}</span></div>`);
}
// ---- まとめ：1人分を、スクロールしなくても1画面で見られるように（見るだけ。PLの「まとめ」タブとGM画面で同じものを使う）
// 「まとめ／判定・くわしく」の切り替え。広い画面では上のタブの「GM画面」の隣（nv）、せまい画面では中身のいちばん上（in）に出す（CSSで片方だけ見せる）
function gmViewNav() {
  const nv = $('#nav'); if (!nv) return;
  const old = nv.querySelector('.gview'), on = S.view === 'gm'; nv.classList.toggle('ongm', on);
  const html = on && S.gmTab !== 'table' && tbl().gm.length ? gmViewBtns('nv') : '';
  if (old) old.outerHTML = html; else if (html) nv.insertAdjacentHTML('beforeend', html);
}
const gmViewBtns = where => `<div class="gview ${where}" role="group" aria-label="GM画面の表示のしかた"><button type="button" class="btn sm" data-act="gmView" data-v="sum" aria-pressed="${S.gmView !== 'full'}">${I('id-card')}まとめ</button><button type="button" class="btn sm" data-act="gmView" data-v="full" aria-pressed="${S.gmView === 'full'}">${I('dice-5')}判定・くわしく</button></div>`;
// 判定数の早見表
function renderGmTable() {
  const L = tbl().gm, all = L.map(e => R.checks(e.data)), rows = [], groups = ['戦闘能力値']; let hidG = 0;
  const gid = g => 'gmg-' + ['戦闘能力値', '戦闘技能', '武器', '術技', '能力値', '一般技能', '闘技・魔術'].indexOf(g);
  const sgnS = v => v > 0 ? '+' + v : '−' + Math.abs(v);
  // GMがセッション中に見る順に。闘技・魔術は数が多いので、最初は閉じておく（押すと開く）
  ['戦闘技能', '武器', '術技', '能力値', '一般技能', '闘技・魔術'].forEach(g => {
    const names = []; all.forEach(C2 => C2.filter(c => c.g === g).forEach(c => { if (!names.includes(c.n)) names.push(c.n); }));
    if (!names.length) return;
    groups.push(g);
    if (g === '闘技・魔術') rows.push(`<tr class="g" id="${gid(g)}"><th colspan="${L.length + 1}" scope="colgroup"><button type="button" class="gtog" data-act="gmSp" aria-expanded="${!!S.gmSpOpen}" aria-controls="gmSp">${I('chevron-right')}${g}<small>${names.length}件</small></button></th></tr></tbody><tbody id="gmSp"${S.gmSpOpen ? '' : ' hidden'}>`);
    else rows.push(`<tr class="g" id="${gid(g)}"><th colspan="${L.length + 1}" scope="colgroup" tabindex="-1"><span class="gl">${I(GRPICON[g])}${g}</span></th></tr>`);
    names.forEach(n => {
      const vals = all.map(C2 => C2.find(c => c.g === g && c.n === n));
      // 絞り込み中：一般技能は、だれかがレベル・補正を持っている行だけ
      if (g === '一般技能' && S.skFew && !vals.some(c => c && R.varied(c))) { hidG++; return; }
      const star = ['戦闘技能', '武器', '術技'].includes(g); // ★は戦闘で使うものだけ（ほかは数字だけで見る）
      const tot = vals.map(c => c ? c.dice * 10 + c.mod : -1e9), mx = Math.max(...tot), many = tot.filter(v => v === mx).length, have = vals.filter(Boolean).length;
      rows.push(`<tr><th scope="row">${esc(n)}</th>` + vals.map((c, i) => !c ? '<td class="num dim">—</td>'
        : `<td class="num ${star && tot[i] === mx && many === 1 && have > 1 ? 'best' : ''}"><button type="button" class="tn" data-act="gmGo" data-id="${L[i].id}" data-k="${esc(c.k)}">${c.dice}${c.mod ? `<small>${sgnS(c.mod)}</small>` : ''}<span class="sr">：${esc(short(L[i].data.name))}の${esc(n)}</span></button></td>`).join('') + '</tr>');
    });
  });
  const st = (l, f) => `<tr><th scope="row">${l}</th>${L.map(e => { const r = C.calc(e.data); return `<td class="num">${esc(fmt(f(r, e.data)))}</td>`; }).join('')}</tr>`;
  if (hidG) rows.push(`<tr class="hidrow"><td colspan="${L.length + 1}">ほかの一般技能${hidG}個は、全員レベルも補正もなく、能力値と同じ判定数です</td></tr>`);
  // 表の上の「とび先」：見たい種類の行へすぐ行けるように
  const jump = groups.map(g => `<button type="button" class="btn sm gjump" data-act="gmJump" data-g="${gid(g)}">${g}</button>`).join('');
  $('#gmBody').innerHTML = `<div class="gmtools">${skFewBtn()}<button type="button" class="btn sm qbtn" data-act="gmNotes" aria-pressed="${!!S.gmNotes}" aria-controls="gmLead" title="早見表の見方を出す">${I('circle-help')}<span class="sr">早見表の見方を出す</span></button><nav class="gjumps" aria-label="早見表の中を移動">${jump}</nav></div>
      <p class="lead" id="gmLead"${S.gmNotes ? '' : ' hidden'}>全員の判定数（＋キャラシの補正）を並べています。列の順は、上のPCのタブをドラッグ（または Alt＋←→）すると入れ替わります。★は、戦闘技能・武器・術技で、そのPCだけが一番多いもの（同点のときは付けません）。数字を押すと、そのPCの判定コマンドが開きます。</p>
      <div class="card"><div class="scroll" tabindex="0" role="region" aria-label="早見表（横にスクロールできます）"><table class="t cmp" style="${L.map((e, i) => `--c${i + 2}:${gmColor(e.data, i)}`).join(';')}">
      <colgroup><col class="lab">${L.map(() => '<col class="pcc">').join('')}</colgroup>
      <thead><tr><th scope="col">判定</th>${L.map((e, i) => `<th class="num pch" scope="col" style="--pc:${gmColor(e.data, i)}"><i class="pcdot"></i> <span class="tx" title="${esc(short(e.data.name) || '名前なし')}">${esc(short(e.data.name) || '名前なし')}</span></th>`).join('')}</tr></thead>
      <tbody><tr class="g" id="${gid('戦闘能力値')}"><th colspan="${L.length + 1}" scope="colgroup" tabindex="-1"><span class="gl">${I('heart-pulse')}戦闘能力値</span></th></tr>${st('生命力', r => r.hp)}${st('気力', r => r.mp)}${st('イニシアチブ', r => r.init)}${st('装甲値', r => r.armor.total)}${st('戦闘移動', r => r.moveBattle)}${st('総ランク', r => r.rankTotal)}${st('所持金', r => r.money.toLocaleString('ja-JP'))}${rows.join('')}</tbody></table></div></div>`;
}
// キャラシを読むだけの表示（判定ツール現行版の renderSheet を移したもの）
function sheetView(s) {
  const r = C.calc(s);
  const sec = (t, inner, wide, sub) => `<div class="card ${wide ? 'wide' : ''}"><h3>${t}${sub ? `<small>${sub}</small>` : ''}</h3>${inner}</div>`;
  const tbl = (head, rows) => `<div class="scroll"><table class="t stack"><thead><tr>${head.map(h => `<th class="${h[1] || ''}">${h[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const td = (v, cls, l) => `<td class="${cls || ''}" data-l="${esc(l || '')}">${v == null || v === '' ? '' : esc(v)}</td>`;
  let h = '';
  h += sec('能力値', tbl([['能力値'], ['基礎', 'num'], ['P', 'num'], ['成長', 'num'], ['その他', 'num'], ['判定数', 'num']], D.ABILITIES.map(a => { const x = r.abilities[a]; return `<tr>${td(a, 'big', '能力値')}${td(x.base, 'num', '基礎')}${td(x.p || '', 'num', 'P')}${td(x.grow || '', 'num', '成長')}${td((x.other || 0) + (x.penalty || 0) || '', 'num', 'その他')}${td(x.dice, 'num big', '判定数')}</tr>`; })),
    false, r.pLeft != null ? `能力値P 残り ${r.pLeft}` : '');
  h += sec('術技', r.arts.length ? tbl([['術技'], ['合計ランク', 'num'], ['レベル', 'num'], ['対応能力'], ['判定数', 'num']], r.arts.map(a => `<tr>${td(a.n, 'big', '術技')}${td(a.rank, 'num', '合計ランク')}${td(a.lv, 'num', 'レベル')}${td(a.ab, '', '対応能力')}${td(a.dice, 'num big', '判定数')}</tr>`)) : '<p class="empty">なし</p>');
  const sk = L => tbl([['技能'], ['能力値'], ['レベル', 'num'], ['判定数', 'num'], ['補正', 'num']], L.filter(x => x.dice != null).map(x => `<tr>${td(x.n, '', '技能')}${td(x.ab, '', '能力値')}${td(x.lv || '', 'num', 'レベル')}${td(x.dice, 'num big', '判定数')}${td(x.mod, 'num', '補正')}</tr>`));
  { const L = [...r.skills.map(x => [x, false]), ...r.connections.map(x => [x, true])].filter(([x]) => x.dice != null);
    const few = S.skFew ? L.filter(([x, extra]) => extra || x.lv > 0 || R.parseMod(x.mod) !== 0) : L;
    h += sec('一般技能', few.length ? sk(few.map(([x]) => x)) : '<p class="empty">レベル・補正のある一般技能はありません</p>', false, S.skFew && few.length < L.length ? `レベル・補正のあるものだけ（ほか${L.length - few.length}個は能力値と同じ）` : ''); }
  h += sec('戦闘技能', sk(r.combat));
  if (s.weapons.length) h += sec('武器', tbl([['武器'], ['対応能力'], ['判定数', 'num'], ['命中補正', 'num'], ['牽制・通常・渾身（基準値→ダメージ）'], ['タイプ'], ['備考']], s.weapons.map(w => `<tr>${td(w.n, 'big', '武器')}${td(w.ab, '', '対応能力')}${td(R.weaponDice(w, r).dice, 'num big', '判定数')}${td(w.mod, 'num', '命中補正')}${td(R.STANCES.map((x, i) => (w.tg || [])[i] != null ? `${x.name}${w.tg[i]}→${(w.dm || [])[i] ?? '-'}` : '').filter(Boolean).join('　'), '', '基準値→ダメージ')}${td(w.type, '', 'タイプ')}${td(w.note, '', '備考')}</tr>`)), true);
  if (s.combos.length) h += sec('連撃表', tbl([['術技'], ['連撃回数', 'num'], ['増加値補正', 'num'], ['チット補正', 'num']], s.combos.map(c => `<tr>${td(c.art, 'big', '術技')}${td(c.n || '', 'num', '連撃回数')}${td(c.inc || '', 'num', '増加値補正')}${td(c.chit || '', 'num', 'チット補正')}</tr>`)));
  if (s.spells.length) h += sec('闘技・魔術', `<div class="spells">${s.spells.map((x, i) => `<div class="sp"><h4>${esc(x.n)}<small>${esc(x.art)}・ランク${esc(x.rank)}</small></h4>${s.arts.some(a => a.n === x.art) ? `<button type="button" class="btn sm gosp" data-act="gmSel" data-k="m:${i}">${I('dice-5')}この闘技で判定</button>` : ''}<div class="m">${[x.when && '機会 ' + x.when, x.area && '範囲 ' + x.area, x.range && '射程 ' + x.range, x.time && '時間 ' + x.time, x.cost && '消費 ' + x.cost].filter(Boolean).map(esc).join('・')}</div><p>${esc(x.eff)}</p></div>`).join('')}</div>`, true, `${s.spells.length}件`);
  const a = s.armor;
  const eq = [`<p class="mb10 m0t">${a.name ? `<span class="tag">防具</span> ${esc(a.name)}` : '防具なし'}　装甲値 <b>${r.armor.total}</b>${a.shield ? `　<span class="tag">盾</span> ${esc(a.shield)}（避け+${r.shieldBonus}）` : ''}${r.armor.penalty ? '　<span class="warn">重装：敏捷力−2・戦闘移動−10</span>' : ''}</p>`,
    s.items.length ? tbl([['魔具'], ['場所'], ['装備'], ['効果']], s.items.map(i => `<tr>${td(i.n, 'big', '魔具')}${td(i.at, '', '場所')}${td(i.on ? '装備' : '', '', '装備')}${td(i.eff, '', '効果')}</tr>`)) : '',
    s.beasts.length ? tbl([['獣甲'], ['場所'], ['種別'], ['効果']], s.beasts.map(i => `<tr>${td(i.n, 'big', '獣甲')}${td(i.at, '', '場所')}${td(i.kind, '', '種別')}${td(i.eff, '', '効果')}</tr>`)) : ''].join('');
  h += sec('防具・魔具', eq);
  if (s.goods.length) h += sec('アイテム', tbl([['名前'], ['効果'], ['数', 'num']], s.goods.map(g => `<tr>${td(g.n + (g.once ? '（使い捨て）' : ''), 'big', '名前')}${td(g.eff, '', '効果')}${td(g.q, 'num', '数')}</tr>`)));
  if (s.ledger.length) { let t = 0; h += sec('収支の記録', tbl([['内容'], ['収入', 'num'], ['支出', 'num'], ['残り', 'num']], s.ledger.map(e => { const a = Math.abs(Number(e.amount) || 0); t += e.kind === 'out' ? -a : a;
    return `<tr>${td(e.note, '', '内容')}${td(e.kind === 'out' ? '' : a.toLocaleString('ja-JP'), 'num', '収入')}${td(e.kind === 'out' ? a.toLocaleString('ja-JP') : '', 'num', '支出')}${td(t.toLocaleString('ja-JP'), 'num big', '残り')}</tr>`; })), false, `所持金 ${r.money.toLocaleString('ja-JP')}Di`); }
  const corr = s.corruption.slice(0, r.corruptionMax).filter(Boolean).length;
  h += sec('基本情報', `<p class="memo">${esc([s.sex && '性別 ' + s.sex, s.age && '年齢 ' + s.age, s.affiliation && '所属紫杯連 ' + s.affiliation, '所持金 ' + Number(r.money).toLocaleString('ja-JP') + 'Di', `堕落P ${corr}／${r.corruptionMax}`, s.raceAbilities.filter(x => String(x).trim()).length ? '種族能力 ' + s.raceAbilities.filter(x => String(x).trim()).join('・') : ''].filter(Boolean).join('　'))}</p>${s.memo ? `<div class="memo mt10">${esc(s.memo)}</div>` : ''}`, true);
  if (s.growth.length) h += sec('成長の記録', tbl([['回'], ['FP', 'num'], ['生命力', 'num'], ['気力', 'num'], ['一般技能'], ['戦闘技能'], ['メモ']], s.growth.map((g, i) => { const u = r.growthUse[i];
    return `<tr>${td(i + 1 + '回目' + (g.date ? ' ' + g.date : ''), '', '回')}${td(`${u.used}/${u.fp}`, 'num', 'FP')}${td(g.hp || '', 'num', '生命力')}${td(g.mp || '', 'num', '気力')}${td(g.skill, '', '一般技能')}${td(g.combat, '', '戦闘技能')}${td([g.reset ? '堕落リセット（総ランク成長−1）' : '', g.rank ? `ランク+${g.rank}` : '', g.memo].filter(Boolean).join('　'), '', 'メモ')}</tr>`; })), true, `生命力 +${r.hpGrow}・気力 +${r.mpGrow}`);
  if (s.rankGrowth.length) h += sec('総ランク成長', tbl([['ランク', 'num'], ['生命力', 'num'], ['気力', 'num'], ['ｲﾆｼｱﾁﾌﾞ', 'num'], ['能力値'], ['メモ']], s.rankGrowth.map(x => `<tr>${td(x.rank, 'num', 'ランク')}${td(x.hp || '', 'num', '生命力')}${td(x.mp || '', 'num', '気力')}${td(x.init || '', 'num', 'イニシアチブ')}${td([x.ab1, x.ab2].filter(Boolean).join('・'), '', '能力値')}${td(x.note, '', 'メモ')}</tr>`)), true, `総ランク${r.rankTotal}：${r.rankGrowthDue}回分`);
  return h;
}
