// 卓：卓の選び方・新しい卓・設定（一覧とGM画面の上）、①②③の段階
// ---- ① 卓のセクション（一覧とGM画面の上）：今の卓を選ぶ・新しい卓を立てる・設定を変える
const money = v => Number(v || 0).toLocaleString('ja-JP') + 'Di';
const slotsSeg = (act, cur, lbl) => `<div class="seg" role="group" aria-labelledby="${lbl}">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-act="${act}" data-n="${k}" aria-pressed="${k === cur}">${k}人</button>`).join('')}</div>`;
// fold：GM画面では、卓の説明を折りたたむ（スマホで最初の1画面が卓の説明だけで埋まらないように）。見出しに卓の名前とシナリオだけ出す
function tableBar(cls = 'card', fold = false) {
  const t = tbl(), n = S.db.sheets.filter(e => e.table === t.id).length, canDel = S.db.tables.length > 1 && !n && !t.gm.length;
  const head = `<div class="shead"><h3 id="tsec-h" tabindex="-1"><span class="stepno" aria-hidden="true">1</span>卓</h3><span class="msg">遊ぶ卓（セッション）を選ぶか、新しく立てます。キャラクターシートとGM画面は卓ごとに分かれます。</span></div>`;
  // 新しい卓を立てるフォーム
  if (S.nt) {
    const d = S.nt;
    return `<section class="${cls} tsec mb16" id="step-1" aria-labelledby="tsec-h">${head}
        <div class="ntform"><h4>${ICON.plus}新しい卓を立てる</h4>
        <div class="grid mt8">
          <label class="fld"><span>卓の名前（必須）</span><input type="text" id="ntName" data-nt="name" value="${esc(d.name)}" autocomplete="off" placeholder="例：新ドキサバ2陣" aria-describedby="ntMsg"></label>
          <label class="fld w2"><span>シナリオ</span><input type="text" data-nt="scenario" value="${esc(d.scenario)}" autocomplete="off" placeholder="シナリオ名"></label>
          <label class="fld"><span>初期所持金</span><div class="unit"><input ${NUM_T} step="1" min="0" data-nt="startMoney" value="${esc(d.startMoney)}"><small>Di</small></div></label>
        </div>
        <div class="row mt12"><span id="ntSlotsLb" class="strong">PCの人数</span>${slotsSeg('ntSlots', d.slots, 'ntSlotsLb')}<span class="msg">この卓で作れるキャラクターシートの数です（あとで変えられます）</span></div>
        <div class="row mt14"><button type="button" class="btn pri" data-act="tblCreate">${I('check')}この内容で卓を立てる</button><button type="button" class="btn" data-act="tblCancel">やめる</button><span class="msg bad" id="ntMsg" role="status"></span></div></div></section>`;
  }
  const body = `<div class="row tpick"><label class="strong" for="tblSel">今の卓</label><select id="tblSel">${S.db.tables.map(x => `<option value="${esc(x.id)}"${x.id === t.id ? ' selected' : ''}>${esc(x.name || '名前のない卓')}</option>`).join('')}</select>
        <button type="button" class="btn" data-act="tblEdit" aria-expanded="${!!S.tblEdit}" aria-controls="tblForm">${I('pencil')}卓の設定を変える</button>
        <button type="button" class="btn" data-act="tblNewOpen">${ICON.plus}新しい卓を立てる</button></div>
      <dl class="tinfo"><div><dt>シナリオ</dt><dd data-ti="scenario">${esc(t.scenario || '（未設定）')}</dd></div><div><dt>PCの人数</dt><dd>${t.slots}人<small>（あと${Math.max(0, t.slots - n)}人作れる）</small></dd></div><div><dt>初期所持金</dt><dd data-ti="startMoney">${money(t.startMoney)}</dd></div></dl>
      <div id="tblForm" class="tform"${S.tblEdit ? '' : ' hidden'}>
        <h4>${I('pencil')}「${esc(t.name)}」の設定</h4>
        <div class="grid mt8">
          <label class="fld"><span>卓の名前</span><input type="text" data-tf="name" value="${esc(t.name)}" autocomplete="off"></label>
          <label class="fld w2"><span>シナリオ</span><input type="text" data-tf="scenario" value="${esc(t.scenario)}" autocomplete="off" placeholder="シナリオ名"></label>
          <label class="fld"><span>初期所持金（新しく作るキャラクターシート）</span><div class="unit"><input ${NUM_T} step="1" min="0" data-tf="startMoney" value="${esc(t.startMoney)}"><small>Di</small></div></label>
        </div>
        <div class="row mt12"><span id="lbSlots" class="strong">PCの人数</span>${slotsSeg('slots', t.slots, 'lbSlots')}
          <span class="msg">この卓で作れるキャラクターシートの数と、PC番号（PC1〜PC${t.slots}）・GM画面に並べる数です。</span></div>
        <div class="row mt12"><button type="button" class="btn" data-act="tblEdit">${I('check')}閉じる</button><button type="button" class="btn danger sm" data-act="tblDel"${canDel ? '' : ' disabled aria-describedby="tblDelNote"'}>${ICON.del}この卓を消す</button>
          ${canDel ? '' : `<span class="msg" id="tblDelNote">${S.db.tables.length > 1 ? '卓を消すには、先にキャラクターシートを別の卓へ移すか削除して、GM画面も空にしてください' : '卓が1つだけのときは消せません'}</span>`}</div>
      </div>`;
  if (fold) {
    // はじめは、GM画面にだれも並んでいないときだけ開いておく。開け閉めは、ページを開いている間だけ覚えておく
    const open = S.tblEdit || (S.gmTblOpen ?? !t.gm.length);
    return `<details class="${cls} tsec tfold mb16" id="step-1"${open ? ' open' : ''}><summary><h3 id="tsec-h">${I('dice-5')}<span class="tft">卓：<span data-tname>${esc(t.name || '名前のない卓')}</span></span><small data-ti="scenario">${esc(t.scenario || '（シナリオ未設定）')}</small></h3>${I('chevron-down', 'chev')}</summary>
        <p class="msg mt0">遊ぶ卓（セッション）を選ぶか、新しく立てます。キャラクターシートとGM画面は卓ごとに分かれます。</p>${body}</details>`;
  }
  return `<section class="${cls} tsec mb16" id="step-1" aria-labelledby="tsec-h">${head}
      ${body}</section>`;
}
// 開け閉めは、押したときだけ覚える（描き直しで open つきの details を入れたときにも toggle が起きるため）
document.addEventListener('click', e => { const sm = e.target.closest && e.target.closest('details.tfold>summary'); if (sm) S.gmTblOpen = !sm.parentElement.open; }, true);
function switchTable(id) {
  if (!S.db.tables.some(t => t.id === id)) return;
  S.db.table = id; S.nt = null; const L = tSheets();
  if (!L.some(e => e.id === S.db.current)) { S.db.current = (L[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
  S.gmTab = null; S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '', ach: '' };
  saveNow(); rerenderTableViews(); navRender();
}
// 段階の強調だけを、作り直さずに切り替える（区画の中の入力やボタンの操作を邪魔しない）
function markStep(n) {
  if (S.view !== 'list' || S.step === n) return;
  S.step = n;
  $$('#v-list .stepbtn').forEach(b => { if (+b.dataset.n === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  $$('#v-list .stepsec').forEach(sec => sec.classList.toggle('is-cur', sec.id === 'step-' + n));
}
const stepOf = el => { const sec = el && el.closest && el.closest('#v-list .stepsec'); return sec ? +sec.id.slice(5) : 0; };
document.addEventListener('pointerdown', e => { const n = stepOf(e.target); if (n) markStep(n); }, true);
document.addEventListener('focusin', e => { const n = stepOf(e.target); if (n) markStep(n); });
// ①②③の帯はスクロールしても残るので、その下に区画の見出しが来るよう、ヘッダーと帯の高さをCSSに渡す
function measureSticky() {
  const h = $('header'), f = $('#v-list .flow');
  const hh = h && getComputedStyle(h).position === 'sticky' ? h.offsetHeight : 0;
  document.documentElement.style.setProperty('--hdr', hh + 'px');
  // 編集の、項目のチップの帯と、生命力などの帯（画面の上に残るものだけ）の高さ
  const mt = $('#v-edit .mtoc'), st = $('#v-edit .side>.stats');
  document.documentElement.style.setProperty('--mtoch', (mt && mt.offsetParent ? mt.offsetHeight : 0) + 'px');
  document.documentElement.style.setProperty('--strip', (st && st.offsetParent && getComputedStyle(st).position === 'sticky' ? st.offsetHeight : 0) + 'px');
  document.documentElement.style.setProperty('--flowh', (f && f.offsetParent ? f.offsetHeight : 0) + 'px');
}
addEventListener('resize', measureSticky);
const rerenderTableViews = () => { if (S.view === 'gm') renderGm(); else renderList(); };
document.addEventListener('change', e => {
  if (e.target.id === 'tblSel') { switchTable(e.target.value); $('#tblSel')?.focus(); return; }
  const mv = e.target.dataset && e.target.dataset.move;
  if (mv && e.target.value) {
    const en = S.db.sheets.find(x => x.id === mv), to = S.db.tables.find(t => t.id === e.target.value); if (!en || !to) return;
    if (S.db.sheets.filter(x => x.table === to.id).length >= to.slots) { toast(`「${to.name}」は人数いっぱいです（PC ${to.slots}人）。「卓の設定を変える」で人数を増やしてから移してください`); e.target.value = ''; return; }
    const from = en.table; en.table = to.id;
    if (S.db.current === en.id) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
    saveNow(); renderList(); navRender();
    toast(`「${nm(en.data.name)}」を「${to.name}」へ移しました`, { undo: () => { en.table = from; saveNow(); renderList(); navRender(); } });
  }
});
// 卓の設定の入力（名前・シナリオ・初期所持金）
document.addEventListener('input', e => {
  const f = e.target.dataset && e.target.dataset.tf; if (!f) return;
  const t = tbl(); t[f] = f === 'startMoney' ? Math.max(0, Number(numStr(e.target.value)) || 0) : e.target.value;
  clearTimeout(S.saveT); S.saveT = setTimeout(saveNow, 400);
  const opt = $(`#tblSel option[value="${esc(t.id)}"]`); if (opt && f === 'name') opt.textContent = t.name || '名前のない卓';
  $$(`[data-ti="${f}"]`).forEach(dd => { dd.textContent = f === 'startMoney' ? money(t.startMoney) : (t[f] || '（未設定）'); });
  if (f === 'name') $$('[data-tname]').forEach(el => { el.textContent = t.name || '名前のない卓'; });
});
// 新しい卓のフォームの入力
document.addEventListener('input', e => {
  const f = e.target.dataset && e.target.dataset.nt; if (!f || !S.nt) return;
  S.nt[f] = f === 'startMoney' ? Math.max(0, Number(numStr(e.target.value)) || 0) : e.target.value;
  if (f === 'name' && e.target.value.trim()) $('#ntMsg').textContent = '';
});
