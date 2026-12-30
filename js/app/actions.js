// ボタンの動き：data-act のついたボタンを押したとき、コピーとファイルの書き出し・読み込み
async function copy(text, msgEl, ok) {
  let done = false;
  try { await navigator.clipboard.writeText(text); done = true; } catch (e) { /* 下の方法で */ }
  if (!done) { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { done = document.execCommand('copy'); } catch (e) { } t.remove(); }
  // できたらお知らせ（トースト）で。できなかったときは、押したボタンのそばにも理由を残す
  if (done) { toast(ok); if (msgEl) { msgEl.textContent = ''; msgEl.classList.remove('bad'); } }
  else { toast('コピーできませんでした', { kind: 'bad' }); if (msgEl) { msgEl.textContent = 'コピーできませんでした。ブラウザがクリップボードを許していないかもしれません'; msgEl.classList.add('bad'); } }
  return done;
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = String(name).replace(/[\\/:*?"<>|\s]+/g, '_') + '.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function addSheets(list, msg) {
  if (!list.length) return;
  const skipped = Math.max(0, list.length - room());
  if (skipped) {
    list = list.slice(0, room());
    if (!list.length) return fail(`PCの人数（${tbl().slots}人）がいっぱいです。人数を増やすか、いらないキャラシを削除してから読み込んでください`);
    msg = `${list.length}人分を読み込みました（人数の上限のため、残り${skipped}人は読み込んでいません）：${list.map(s => nm(s.name)).join('、')}`;
  }
  list.forEach(s => { const d = ST.normalize(s); if (!d.pcNo || tSheets().some(e => e.data.pcNo === d.pcNo)) d.pcNo = nextPcNo(); S.db.sheets.push({ id: ST.newId(), updatedAt: Date.now(), table: tbl().id, data: d }); });
  S.db.current = S.db.sheets[S.db.sheets.length - list.length].id;
  saveNow(); renderList(); navRender();
  const m = $('#inMsg'); if (m) { m.textContent = ''; m.classList.remove('bad'); }
  toast(msg);
}
// 書き出したファイルに入れられなかった立ち絵があれば知らせる（読み出せなかった画像は、書き出すときに外している）
const refWarn = x => { const n = ST.countRefs(x); if (n) toast(`立ち絵${n}枚は、このブラウザから画像を読み出せなかったので、ファイルに入っていません。編集画面の立ち絵の欄を見てください`, { kind: 'bad', ms: 12000 }); };
// 読み込めなかった理由を、どうすればよいかまで言う（JSONの書き方の誤りは、そのままだと英語の説明になるため）
const failMsg = err => { const m = err && err.message || String(err || '');
  if (err instanceof SyntaxError) return 'JSONとして読めません。ファイルが途中で切れているか、別の形のファイルです。このアプリで保存したJSONを選んでください';
  return m; };
// キャラシコードを読めなかった理由。途中で切れたコードは、展開や解読の途中で英語の誤りになるので、コードの話として言い直す
const codeErr = err => (/[ぁ-ん]/.test(err && err.message || '') && !(err instanceof SyntaxError) ? err
  : new Error('キャラシコードが途中で切れているか、壊れています。「DH」から最後の文字まで、もう一度コピーして貼ってください'));
const fail = (err, el) => { el = el || $('#inMsg'); const why = failMsg(err); toast(`読み込めませんでした：${why}`, { kind: 'bad', ms: 10000 }); if (el) { el.textContent = '読み込めませんでした：' + why; el.classList.add('bad'); } };

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) {
    const j = e.target.closest('a[data-jump]'); if (j) { e.preventDefault(); const t = document.getElementById(j.getAttribute('href').slice(1)); const dd = t.querySelector('details.secd'); if (dd && !dd.open) dd.open = true; if (t.classList.contains('sec')) S.tocPin = t.id; t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); (j.dataset.focus ? t.querySelector(`[data-p="${CSS.escape(j.dataset.focus)}"]`) : null || t.querySelector('input,select,textarea') || t.querySelector('.btn.add'))?.focus({ preventScroll: true }); }
    return;
  }
  const act = b.dataset.act, list = b.dataset.list, i = +b.dataset.i;
  const byId = id => S.db.sheets.find(x => x.id === id);
  const target = b.dataset.id ? byId(b.dataset.id) : entry();
  const msgEl = b.dataset.id ? $(`[data-msg="${b.dataset.id}"]`) : $('#eMsg');
  switch (act) {
    case 'pcColorReset': { const s = sh(); if (!s) return; s.pcColor = ''; touch(); update(); $('#v-edit input[name="pcno"]:checked')?.focus(); return; }
    case 'porAdd': { pePick('add'); return; }
    case 'porEdit': { peOpen(); return; }
    case 'add': {
      const s = sh(); const nx = BLANK[list](); if (b.dataset.kind) nx.kind = b.dataset.kind; s[list].push(nx); S.open.add(nx); touch(); { const sc = b.closest('.sec.is0'); if (sc) setSecOpen(sc.id, true); } renderEdit();
      const rowsEl = $$(`#v-edit [data-row^="${list}-"]`); const last = rowsEl[rowsEl.length - 1];
      const f = last && last.querySelector('input:not([type=checkbox]),select,textarea'); if (f) { f.focus(); }
      return;
    }
    case 'del': case 'up': case 'down': {
      const s = sh(), L = s[list];
      if (act === 'del') {
        const x = L[i], lbl = x && (x.n || x.art || (list === 'ledger' && x.note)), name = lbl ? `「${lbl}」` : `${i + 1}行目`;
        // 収支の行を消すと、その行を指していた「購入済み」の印も外れる（カートがまた押せるようになる）ので、知らせる
        const unpaid = list === 'ledger' && x && x.id ? ['weapons', 'items', 'beasts', 'goods'].reduce((t, k) => t + (s[k] || []).filter(y => y && y.paidId === x.id).length, 0) : 0;
        L.splice(i, 1); touch(); renderEdit();
        toast(`${name}を消しました${unpaid ? `。この行で記録した${unpaid}つの「購入済み」の印も外れました（カートがまた押せます）` : ''}`, { undo: () => { if (sh() !== s) return; L.splice(Math.min(i, L.length), 0, x); S.open.add(x); touch(); renderEdit(); const f = $$(`#v-edit [data-row^="${list}-"]`)[i]; f?.querySelector('input,select,textarea,button')?.focus(); } });
        const rowsEl = $$(`#v-edit [data-row^="${list}-"]`); const next = rowsEl[Math.min(i, rowsEl.length - 1)];
        (next ? next.querySelector('[data-act="del"]') : $(`#v-edit [data-act="add"][data-list="${list}"]`))?.focus();
      } else {
        const j = act === 'up' ? i - 1 : i + 1; if (j < 0 || j >= L.length) return;
        [L[i], L[j]] = [L[j], L[i]]; touch(); renderEdit();
        const nb = $(`#v-edit [data-act="${act}"][data-list="${list}"][data-i="${j}"]`);
        (nb && !nb.disabled ? nb : $(`#v-edit [data-act="del"][data-list="${list}"][data-i="${j}"]`))?.focus();
      }
      return;
    }
    case 'ledgerSum': {
      // これまでの収支を「繰越」の1行にまとめる。所持金は変わらない。購入済みの印は、まとめた行を指すように付け替える
      const s = sh(), old = s.ledger; if (!old || old.length < 2) return;
      const total = old.reduce((t, e) => t + (e.kind === 'out' ? -1 : 1) * Math.abs(Number(e.amount) || 0), 0);
      const d = new Date(), e = { id: ST.newId(), kind: total < 0 ? 'out' : 'in', amount: Math.abs(total), note: `${d.getMonth() + 1}/${d.getDate()}までの繰越（${old.length}件をまとめました）` };
      const ids = new Set(old.map(x => x.id).filter(Boolean)), moved = [];
      ['weapons', 'items', 'beasts', 'goods'].forEach(k => (s[k] || []).forEach(x => { if (x && x.paidId && ids.has(x.paidId)) { moved.push([x, x.paidId]); x.paidId = e.id; } }));
      s.ledger = [e]; touch(); renderEdit(); $('#v-edit [data-act="ledgerSum"]')?.closest('.sec')?.querySelector('[data-p="ledger.0.note"]')?.focus();
      toast(`収支の記録${old.length}件を、繰越の1行にまとめました（所持金 ${yen(total)}Di はそのまま）`, { undo: () => { if (sh() !== s || s.ledger.length !== 1 || s.ledger[0] !== e) return; s.ledger = old; moved.forEach(([x, id]) => { x.paidId = id; }); touch(); renderEdit(); } });
      return;
    }
    case 'buy': {
      const s = sh(), x = s[list][i]; if (!x || paidOf(s, x)) return; const c = buyCost(list, x), price = c.total; if (!price) return;
      // 収支の金額の上限（9,999,999Di）をこえる買い物は記録しない（数の打ちまちがいのことが多いため）
      if (price > 9999999) { toast(`${x.n || 'アイテム'}の金額が ${yen(price)}Di になり、記録できる上限（9,999,999Di）をこえます。値段と数を見直してください`, { kind: 'bad' }); return; }
      const kind = { items: '魔具', beasts: '獣甲', goods: 'アイテム', weapons: '武器' }[list];
      const e = { id: ST.newId(), kind: 'out', amount: price, note: `${x.n || kind}${c.q > 1 ? '×' + c.q : ''}購入` }; s.ledger.push(e); x.paidId = e.id; touch(); renderEdit();
      $(`#v-edit [data-p="${list}.${i}.price"]`)?.focus();
      toast(`${x.n || kind}${c.q > 1 ? `を${c.q}個` : 'の'}購入を記録しました（−${c.q > 1 ? `${yen(c.p)}Di×${c.q}＝` : ''}${yen(price)}Di）`, { undo: () => { if (sh() !== s) return; s.ledger = s.ledger.filter(y => y !== e); x.paidId = ''; touch(); renderEdit(); } });
      return;
    }
    case 'tog': {
      const x = sh()[list][i]; if (!x) return; const open = !S.open.has(x); if (open) S.open.add(x); else S.open.delete(x);
      b.setAttribute('aria-expanded', String(open)); document.getElementById(b.getAttribute('aria-controls')).hidden = !open; return;
    }
    case 'togAll': {
      const L = sh()[list], open = !L.every(x => S.open.has(x)); L.forEach(x => (open ? S.open.add(x) : S.open.delete(x)));
      renderEdit(); $(`#v-edit [data-act="togAll"][data-list="${list}"]`)?.focus(); return;
    }
    case 'slots': {
      tbl().slots = ST.clampSlots(b.dataset.n); saveNow(); rerenderTableViews();
      $(`[data-act="slots"][data-n="${tbl().slots}"]`)?.focus(); return;
    }
    case 'tblEdit': S.tblEdit = !S.tblEdit; rerenderTableViews(); (S.tblEdit ? $('[data-tf="name"]') : $('.tpick [data-act="tblEdit"]'))?.focus(); return;
    case 'tblNewOpen': S.step = 1; S.nt = { name: '', scenario: tbl().scenario, slots: tbl().slots, startMoney: tbl().startMoney }; S.tblEdit = false; rerenderTableViews(); $('#ntName')?.focus(); return;
    case 'tblCancel': S.nt = null; S.step = null; rerenderTableViews(); $('[data-act="tblNewOpen"]')?.focus(); return;
    case 'ntSlots': S.nt.slots = ST.clampSlots(b.dataset.n); $$('[data-act="ntSlots"]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); return;
    case 'tblCreate': {
      const d = S.nt; if (!d) return;
      if (!String(d.name).trim()) { $('#ntMsg').textContent = '卓の名前を入れてください'; $('#ntName').focus(); return; }
      const t = ST.newTable({ name: d.name.trim(), scenario: d.scenario.trim(), slots: d.slots, startMoney: d.startMoney }); S.db.tables.push(t);
      S.nt = null; S.step = 2; switchTable(t.id);
      toast(`卓「${t.name}」を立てました。次は「新規キャラクターシートを作る」です`);
      ($('#v-list [data-act="new"]') || $('#tblSel'))?.focus(); return;
    }
    case 'goStep': {
      const n = +b.dataset.n; if (S.nt && n !== 1) { S.nt = null; } S.step = n; renderList();
      const sec = $('#step-' + n); if (!sec) return;
      const fits = sec.offsetHeight < innerHeight * 0.75;
      sec.scrollIntoView({ block: fits ? 'center' : 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      sec.querySelector('h3')?.focus({ preventScroll: true }); return;
    }
    case 'jumpImport': { const el = $('#s-import'); el?.scrollIntoView({ block: 'start' }); $('#inCode')?.focus({ preventScroll: true }); return; }
    case 'tblDel': {
      const t = tbl(); if (S.db.tables.length < 2 || S.db.sheets.some(x => x.table === t.id) || t.gm.length) return;
      const at = S.db.tables.indexOf(t);
      S.db.tables = S.db.tables.filter(x => x !== t); S.tblEdit = false; switchTable(S.db.tables[0].id);
      toast(`卓「${t.name}」を消しました`, { ms: 10000, undo: () => { if (S.db.tables.includes(t)) return; S.db.tables.splice(Math.min(at, S.db.tables.length), 0, t); switchTable(t.id); } }); return;
    }
    case 'new': {
      if (!room()) return;
      const ns = C.newSheet(); ns.ledger[0].amount = tbl().startMoney; ns.pcNo = nextPcNo(); // 卓の初期所持金、空いているPCの色
      const e2 = { id: ST.newId(), updatedAt: Date.now(), table: tbl().id, data: ns };
      S.db.sheets.push(e2); S.db.current = e2.id; saveNow(); go('edit', true); return;
    }
    case 'open': S.db.current = b.dataset.id; saveNow(); $('#v-edit').innerHTML = ''; go('edit', true); return;
    case 'openRoll': S.db.current = b.dataset.id; saveNow(); $('#v-edit').innerHTML = ''; go('roll', true); return;
    // ---- 判定ビルダー
    case 'ck': {
      const c = curChecks().find(x => x.k === b.dataset.k); if (!c) return;
      selectCheck(c);
      const inList = !!b.closest('#rChecks');
      renderBuilder();
      if (!inList) { $('#bName')?.focus(); return; }
      return; // 細い幅でもページは動かさない（コマンドは画面の下の帯に出る）
    }
    case 'rNotes': { S.rNotes = !S.rNotes; b.setAttribute('aria-pressed', S.rNotes); $('#rChecks')?.classList.toggle('notes', S.rNotes); return; }
    case 'sumPick': {
      const gm = !!b.closest('#v-gm'), s = gm ? gmEntry()?.data : sh(); if (!s) return;
      const c = R.checks(s).find(x => x.k === b.dataset.k), box = b.closest('.sumv')?.querySelector('.sdet'); if (!c || !box) return;
      b.closest('.sumv').querySelectorAll('.schip').forEach(x => x.setAttribute('aria-pressed', x === b));
      const sgnS = v => v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
      const lines = R.targetsFor(c, c.kind).map(t => ({ t, cmd: R.command(c, { kind: c.kind, t: t.t, x: 0, m: 0 }), v: R.varCommand(c, { kind: c.kind, t: t.t, x: 0, m: 0 }) }));
      box.innerHTML = `<div class="sdh"><b>${esc(c.n)}</b><span>${esc([c.g, c.ab].filter(Boolean).join('・'))}・判定数 ${c.dice}${c.mod ? '・補正 ' + sgnS(c.mod) : ''}・${c.kind === 'GA' ? '戦闘判定' : '通常判定'}</span></div>
          ${lines.map(({ t, cmd, v }, i) => `<div class="sdl"><code>${esc(cmd)}</code><span class="snote">${t.name ? `${esc(t.name)}・基準値${t.t}${t.dm != null && t.dm !== '' ? `・ダメージ${esc(t.dm)}` : ''}` : `目標値${t.t}`}</span><span class="sdb"><button type="button" class="btn sm" data-act="sumCopy" data-c="${esc(cmd)}">${ICON.copy}コピー</button><button type="button" class="btn sm" data-act="sumCopy" data-c="${esc(v)}" title="チャットパレット用（判定数を変数にした形）">変数の形</button></span></div>`).join('')}
          <div class="row"><button type="button" class="btn sm" data-act="${gm ? 'gmSel' : 'goRoll'}" data-k="${esc(c.k)}">${I('dice-5')}判定画面へ（追加ダイス・修正）</button><span class="msg" role="status"></span></div>`;
      return;
    }
    case 'tmOpen': tmOpen(); return;
    case 'spTog': {
      const x = ((b.closest('#v-gm') ? gmEntry()?.data : sh())?.spells || [])[i]; if (!x) return; const open = !S.sumOpen.has(x); if (open) S.sumOpen.add(x); else S.sumOpen.delete(x);
      b.setAttribute('aria-expanded', String(open)); document.getElementById(b.getAttribute('aria-controls')).hidden = !open; return;
    }
    case 'cmTog': {
      const [kk, n] = b.dataset.k.split('.'), x = ((b.closest('#v-gm') ? gmEntry()?.data : sh())?.[kk] || [])[n]; if (!x) return; const open = !S.sumOpen.has(x); if (open) S.sumOpen.add(x); else S.sumOpen.delete(x);
      b.setAttribute('aria-expanded', String(open)); document.getElementById(b.getAttribute('aria-controls')).hidden = !open; return;
    }
    case 'sumCopy': return copy(b.dataset.c, b.closest('.sdet').querySelector('.msg'), 'コピーしました。ココフォリアのチャットに貼ってね');
    case 'gmView': { S.gmView = b.dataset.v; renderGm(); $$(`[data-act="gmView"][data-v="${S.gmView}"]`).find(x => x.offsetParent)?.focus({ preventScroll: true }); return; }
    case 'gmNotes': { S.gmNotes = !S.gmNotes; b.setAttribute('aria-pressed', S.gmNotes); const t = $('#gmLead'); if (t) t.hidden = !S.gmNotes; return; }
    case 'sheetTog': { S.sheetOpen = !S.sheetOpen; b.setAttribute('aria-expanded', S.sheetOpen); $('#bld')?.classList.toggle('open', S.sheetOpen); sheetSize(); return; }
    case 'sheetClose': { const k = S.r.sel; S.r.sel = null; S.sheetOpen = false; renderBuilder(); $$('#rChecks .ck[aria-pressed="true"]').forEach(x => x.setAttribute('aria-pressed', 'false')); if (k) $(`#rChecks [data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); return; }
    case 'addInc': { const c = curChecks().find(x => x.k === S.r.sel); const inc = c && R.comboFor(c, S.r.ach).inc; if (!inc) return;
      S.r.x = Math.min(30, S.r.x + inc); renderBuilder(); toast(`次の連撃の増加に+${inc}しました（増加 ${S.r.x}）`); return; }
    case 'goRoll': S.pendingSel = b.dataset.k; go('roll', true); return;
    case 'skFewE': {
      S.skFewE = !S.skFewE; try { localStorage.setItem('dh-sk-few-edit', S.skFewE ? '1' : '0'); } catch (err) { /* 覚えられなくても動く */ }
      b.outerHTML = skFewEBtn(); fewSkills(); $('#v-edit [data-act="skFewE"]')?.focus(); return;
    }
    case 'skFew': {
      S.skFew = !S.skFew; try { localStorage.setItem('dh-sk-few', S.skFew ? '1' : '0'); } catch (err) { /* 覚えられなくても動く */ }
      if (S.view === 'gm') renderGm(); else { $$('.skfew').forEach(x => { x.outerHTML = skFewBtn(); }); renderChecks(); }
      $('.skfew')?.focus(); return;
    }
    case 'gmSel': { const c = R.checks(gmEntry().data).find(x => x.k === b.dataset.k); if (!c) return; S.gmView = 'full'; selectCheck(c); renderGm(); if (!NARROW()) $('#bld')?.scrollIntoView({ block: 'start' }); $('#bName')?.focus({ preventScroll: true }); return; }
    case 'kind': { S.r.kind = b.dataset.kind; const c = curChecks().find(x => x.k === S.r.sel); if (c) S.r.t = R.defaultTarget(c, S.r.kind); } renderBuilder(); $(`#bld [data-kind="${S.r.kind}"]`)?.focus(); return;
    case 't': S.r.t = +b.dataset.t; renderBuilder(); $(`#tSeg [data-t="${S.r.t}"]`)?.focus(); return;
    case 'step': {
      const c = curChecks().find(x => x.k === S.r.sel); if (!c) return; const d = +b.dataset.d;
      if (b.dataset.step === 'a') { S.r.ach = Math.max(0, Math.min(99, (S.r.ach === '' || S.r.ach == null ? 0 : +S.r.ach) + d)); renderBuilder(); return; }
      if (b.dataset.step === 'x') S.r.x = Math.max(Math.min(0, -c.dice), Math.min(30, S.r.x + d)); else S.r.m = Math.max(-20, Math.min(20, S.r.m + d));
      renderBuilder(); return;
    }
    case 'reset': S.r.m = 0; renderBuilder(); return;      // 修正値だけ0に
    case 'resetX': S.r.x = 0; renderBuilder(); return;     // 増加だけ0に
    case 'backList': { const c = $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`) || $('#rq'); c.scrollIntoView({ block: 'center' }); c.focus({ preventScroll: true }); return; }
    case 'cpCmd': return copy($('#cmd').textContent, $('#cpMsg'), 'コピーしました。ココフォリアのチャットに貼って送信してね');
    case 'cpVar': { const c = curChecks().find(x => x.k === S.r.sel); if (c) copy(R.varCommand(c, { kind: S.r.kind, t: S.r.t, x: S.r.x, m: S.r.m }), $('#cpMsg'), '変数の形でコピーしました。チャットパレットに貼ってね'); return; }
    case 'cpKoma': return copy(JSON.stringify(R.koma(rollSheet())), $('#kMsg'), 'コマをコピーしました。ココフォリアの盤面で貼り付けてね');
    case 'cardRoll': { const rs = rollSheet(); if (rs) DH_CARD.open(rs, C.calc(rs), pcc(rs), { key: S.view === 'gm' ? 'gm-' + (S.gmTab || '') : (entry() || {}).id, title: tbl().scenario }); return; }
    case 'cpPal': return copy(R.palette(rollSheet()), $('#kMsg'), 'チャットパレットをコピーしました');
    // ---- GM画面
    case 'gmRead': {
      const codes = ST.findCodes($('#gmCode').value);
      if (!codes.length) return gmMsg('キャラシコード（「DH」で始まる文字）が見つかりません', true);
      const list = [], bad = [];
      for (const c of codes) { try { list.push(await ST.decode(c)); } catch (err) { bad.push(c.slice(0, 12) + '…'); } }
      gmAdd(list, bad.length ? `（読めなかったコード：${bad.length}件）` : '', true); if (list.length) $('#gmCode').value = ''; return;
    }
    case 'gmPick': $('#gmFile')?.click(); return;
    case 'gmJump': {
      const id = b.dataset.g; if (id === 'gmg-6' && !S.gmSpOpen) { S.gmSpOpen = true; const t = $('#gmSp'); if (t) t.hidden = false; $('#v-gm [data-act="gmSp"]')?.setAttribute('aria-expanded', 'true'); }
      const row = document.getElementById(id); if (!row) return;
      row.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      (row.querySelector('button') || row.querySelector('th'))?.focus({ preventScroll: true }); return;
    }
    case 'gmLocal': gmAdd(tSheets().map(e => JSON.parse(JSON.stringify(e.data))), ''); return;
    case 'gmSp': { S.gmSpOpen = !S.gmSpOpen; b.setAttribute('aria-expanded', S.gmSpOpen); const t = $('#gmSp'); if (t) t.hidden = !S.gmSpOpen; return; }
    case 'gmTab': S.gmTab = b.dataset.id; S.r = { sel: null, kind: 'G', t: 3, x: 0, m: 0, q: '' }; renderGm(); $(`#v-gm [data-act="gmTab"][data-id="${S.gmTab}"]`)?.focus(); return;
    case 'gmGo': {
      S.gmTab = b.dataset.id; const c = R.checks(gmEntry().data).find(x => x.k === b.dataset.k);
      S.r = { sel: c ? c.k : null, kind: c ? c.kind : 'G', t: c ? R.defaultTarget(c, c.kind) : 4, x: 0, m: 0, q: '' };
      renderGm(); showSel(); return;
    }
    case 'gmRemove': {
      // タブの×からは、そのPCを。PCの画面の下のボタンからは、今見ているPCを外す
      const e = b.dataset.id ? tbl().gm.find(x => x.id === b.dataset.id) : gmEntry(); if (!e) return; const at = tbl().gm.indexOf(e), wasCur = S.gmTab === e.id;
      tbl().gm = tbl().gm.filter(x => x !== e); if (wasCur) S.gmTab = (tbl().gm[0] || {}).id || 'table'; if (!tbl().gm.length) S.gmTab = null; saveNow(); renderGm();
      const nx = tbl().gm[Math.min(at, tbl().gm.length - 1)]; (nx ? $(`#v-gm .gtab[data-id="${CSS.escape(nx.id)}"]`) : $('#gmCode'))?.focus();
      toast(`「${nm(e.data.name)}」をGM画面から外しました`, { undo: () => { if (tbl().gm.length >= tbl().slots) return; tbl().gm.splice(at, 0, e); if (wasCur) S.gmTab = e.id; saveNow(); if (S.view === 'gm') renderGm(); } });
      return;
    }
    case 'gmClear': { const t = tbl(), was = t.gm, tab = S.gmTab; t.gm = []; S.gmTab = null; saveNow(); renderGm();
      toast('GM画面のPCを全員外しました（PLのキャラシそのものは消えていません）', { ms: 10000, undo: () => { if (t.gm.length) return; t.gm = was; S.gmTab = tab; saveNow(); renderGm(); } }); return; }
    case 'toVault': {
      if (!target || target.table === ST.VAULT) return;
      const from = target.table, wasCur = S.db.current === target.id; target.table = ST.VAULT;
      if (wasCur) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
      saveNow(); renderList(); navRender(); $('#vault h3')?.focus({ preventScroll: true });
      toast(`「${nm(target.data.name)}」を保管庫へしまいました`, { undo: () => { if (target.table !== ST.VAULT) return; target.table = from; if (wasCur) S.db.current = target.id; saveNow(); renderList(); navRender(); } });
      return;
    }
    case 'fromVault': {
      if (!target || target.table !== ST.VAULT) return;
      if (!room()) { toast(`「${tbl().name}」は人数いっぱいです（PC ${tbl().slots}人）。「卓の設定を変える」で人数を増やすか、ほかのキャラシを保管庫へしまってから出してください`); return; }
      const oldNo = target.data.pcNo, used = new Set(tSheets().map(e => String(e.data.pcNo || '')));
      if (!oldNo || used.has(String(oldNo))) target.data.pcNo = nextPcNo(); // PCの色が重なるときは、空いている色に
      target.table = tbl().id; target.updatedAt = Date.now();
      saveNow(); renderList(); navRender(); $(`#v-list [data-act="open"][data-id="${CSS.escape(target.id)}"]`)?.focus();
      toast(`「${nm(target.data.name)}」を「${tbl().name}」へ出しました`, { undo: () => { if (target.table === ST.VAULT) return; target.table = ST.VAULT; target.data.pcNo = oldNo; if (S.db.current === target.id) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; } saveNow(); renderList(); navRender(); } });
      return;
    }
    case 'dup': {
      if (!room()) return;
      const copyData = ST.normalize(JSON.parse(JSON.stringify(target.data))); copyData.name = (copyData.name || '名前なし') + '（コピー）'; copyData.pcNo = nextPcNo();
      S.db.sheets.splice(S.db.sheets.indexOf(target) + 1, 0, { id: ST.newId(), updatedAt: Date.now(), table: target.table, data: copyData }); saveNow(); renderList(); return;
    }
    case 'remove': {
      // 確認のダイアログは出さず、すぐ消して「元に戻す」を出す（ほかの「消す」と同じ作法）
      // 並びの控え。続けて消したときは、最初に消す前の並びを使い続ける（どの順に「元に戻す」を押しても、元の並びになるように）
      const now = S.db.sheets, kept = (S.delOrder || []).filter(x => now.includes(x));
      const order = S.delOrder = kept.length === now.length && kept.every((x, k) => x === now[k]) ? S.delOrder : now.slice();
      const at = order.indexOf(target), wasCur = S.db.current === target.id;
      S.db.sheets = S.db.sheets.filter(x => x !== target);
      if (wasCur) { S.db.current = (tSheets()[0] || {}).id || null; $('#v-edit').innerHTML = ''; }
      saveNow(); renderList(); navRender(); $('#v-list [data-act="new"]')?.focus();
      toast(`「${nm(target.data.name)}」を削除しました${(tbl().gm || []).some(g => short(g.data.name) && short(g.data.name) === short(target.data.name)) ? '（GM画面の分は残ります）' : ''}`, { ms: 10000, keep: true, undo: () => {
        if (S.db.sheets.includes(target)) return;
        // 消す前に後ろにいた人の前（いなければ、前にいた人の後ろ）へ入れる
        const L = S.db.sheets, nx = order.slice(at + 1).find(x => L.includes(x)), pv = order.slice(0, at).reverse().find(x => L.includes(x));
        L.splice(nx ? L.indexOf(nx) : pv ? L.indexOf(pv) + 1 : L.length, 0, target); if (wasCur) { S.db.current = target.id; $('#v-edit').innerHTML = ''; }
        saveNow(); renderList(); navRender(); toast(`「${nm(target.data.name)}」を元に戻しました`);
      } });
      return;
    }
    case 'code': {
      if (!target) return;
      try { const code = await ST.encode(target.data); await copy(code, msgEl, 'キャラシコードをコピーしました。DiscordなどでGMに送ってね'); }
      catch (err) { toast('書き出せませんでした', { kind: 'bad' }); if (msgEl) { msgEl.textContent = '書き出せませんでした'; msgEl.classList.add('bad'); } }
      return;
    }
    case 'url': {
      if (!target) return;
      try { const u = ST.codeUrl(location.href, await ST.encode(target.data)); // 漢字の形（DH2）でURLを作る：英数字の形（DH1）より約2.3分の1の長さ
        await copy(u, msgEl, u.length > 2000 ? `URLをコピーしました。${u.length}文字あるので、Discordでは長すぎて送れないかもしれません。そのときはキャラシコードで送ってね` : 'URLをコピーしました。開くと、このキャラシを読み込めます'); }
      catch (err) { toast('書き出せませんでした', { kind: 'bad' }); }
      return;
    }
    case 'text': {
      if (!target) return; const t = DH_TEXT.toText(target.data);
      await copy(t, msgEl, t.length > 2000 ? `テキストでコピーしました（${t.length}字）。Discordの1回分（2000字）を超えるので、分けて貼ってね` : 'テキストでコピーしました。Discordなどに貼れます');
      return;
    }
    case 'histTake': {
      const e = entry(); if (!e) return; const before = e.data, v = (S.hist[e.id] || [])[i]; if (!v) return;
      const d = ST.takeVersion(S.hist, e.id, i, JSON.parse(jj(before)), e.updatedAt); if (!d) return;
      d.portraits = before.portraits; d.portraitIndex = before.portraitIndex; // 立ち絵は版の履歴に入れていないので、今のものを残す
      e.data = d; e.updatedAt = Date.now(); S.savedJ.set(e.id, { j: jj(d), at: e.updatedAt }); ST.saveHistory(S.hist); saveNow(); renderEdit();
      toast(`${whenStr(v.at)} の版に戻しました`, { undo: () => { if (entry() !== e) return; e.data = before; (S.hist[e.id] || []).shift(); e.updatedAt = Date.now();
        S.savedJ.set(e.id, { j: jj(before), at: e.updatedAt }); ST.saveHistory(S.hist); saveNow(); renderEdit(); } });
      return;
    }
    case 'manReset': {
      const s = sh(), L = manOn(s, b.dataset.grp); if (!L.length) return; const was = L.map(([p]) => [p, getP(s, p)]);
      L.forEach(([p]) => setP(s, p, 0)); touch(); renderEdit();
      $(`#v-edit [data-p="${CSS.escape(L[0][0])}"]`)?.focus();
      toast(`手で足した数を消して、計算値に戻しました（${L.map(x => x[1]).join('・')}）`, { undo: () => { if (sh() !== s) return; was.forEach(([p, v]) => setP(s, p, v)); touch(); renderEdit(); } });
      return;
    }
    case 'urlAdd': { const u = S.urlSheet; if (!u) return; S.urlSheet = null; if (!room()) { S.urlSheet = u; return; } addSheets([u], `URLから「${nm(u.name)}」を読み込みました`); return; }
    case 'urlGm': { const u = S.urlSheet; if (!u) return; S.urlSheet = null; gmAdd([u], '', true); go('gm'); return; }
    case 'urlNo': S.urlSheet = null; renderList(); $('#step-2 h3')?.focus({ preventScroll: true }); return;
    case 'card': if (target) DH_CARD.open(target.data, C.calc(target.data), pcc(target.data), { key: target.id, title: (S.db.tables.find(t => t.id === target.table) || {}).scenario || '' }); return;
    case 'json': await S.ready; if (target) { download(short(target.data.name) || 'キャラシ', ST.toJson(target.data)); toast('JSONファイルを保存しました'); refWarn(target.data); } return;
    case 'jsonAll': { await S.ready; const d = new Date(); download(`キャラシ_${tbl().name}_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`, ST.toJson(tSheets().map(x => x.data))); toast(`${tSheets().length}人分をJSONファイルに保存しました`); refWarn(tSheets().map(x => x.data)); return; }
    case 'backup': {
      if (!S.db.sheets.length) return;
      await S.ready;
      const d = new Date(), ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      try { download(`十文字版CS_まるごと控え_${ymd}`, ST.toBackup(S.db)); }
      catch (err) { toast('控えを保存できませんでした', { kind: 'bad' }); return; }
      S.db.backupAt = Date.now(); S.db.backupSnooze = 0; await askPersist(); saveNow(); renderList();
      toast(`まるごと控えを保存しました（卓${S.db.tables.length}つ・キャラシ${S.db.sheets.length}人分）`); refWarn(S.db.sheets.map(x => x.data)); return;
    }
    case 'bkLater': S.db.backupSnooze = Date.now() + BACKUP_EVERY; saveNow(); renderList(); $('#step-2 h3')?.focus({ preventScroll: true }); return;
    case 'pickFile': $('#inFile').click(); return;
    case 'readCode': {
      const v = $('#inCode').value.trim(); if (!v) return fail('キャラシコードを貼り付けてください');
      // Discord のメッセージごと貼られても読めるように、文の中からコードを拾う
      // まずそのまま読む（コードの途中に改行が入っていても読める）。だめなら、文の中から1つだけのコードを拾って読む
      try { let s; try { s = await ST.decode(v); } catch (e) { const found = ST.findCodes(v); if (found.length !== 1) throw e; s = await ST.decode(found[0]); }
        addSheets([s], `「${nm(s.name)}」を読み込みました`); }
      catch (err) { fail(codeErr(err)); }
      return;
    }
    case 'readSheet': {
      const v = $('#inSheet').value; if (!v.trim()) return fail('スプレッドシートの中身を貼り付けてください');
      try { const r = IM.importSheets(v).map(x => x.sheet); if (!r.length) throw new Error('名前のあるPCが見つかりません');
        addSheets(r, `${r.length}人分を取り込みました：${r.map(s => short(s.name)).join('、')}`); }
      catch (err) { fail(err); }
      return;
    }
  }
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'inFile') return;
  const f = e.target.files && e.target.files[0]; if (!f) return;
  // セキュリティの作法：読むファイルの大きさに上限を設ける（とても大きなファイルで、タブが固まらないように）。
  // 立ち絵の入ったまるごと控えでも数MBなので、50MBあれば足りる
  if (f.size > 50 * 1024 * 1024) { e.target.value = ''; return fail(new Error('ファイルが大きすぎます（50MBまで）。このアプリで保存したJSONファイルを選んでください')); }
  try {
    const text = await f.text();
    if (!text.trim()) throw new Error('ファイルが空です。保存のときに中身が入らなかったようです。もう一度書き出したファイルを選んでください');
    const b = ST.parseBackup(text);
    if (b) { // まるごと控え：今あるものは残して、ないものだけ戻す
      const r = ST.mergeBackup(S.db, b);
      saveNow(); renderList(); navRender();
      const m = $('#inMsg'); if (m) { m.textContent = ''; m.classList.remove('bad'); }
      const got = [r.tables && `卓${r.tables}つ`, r.sheets && `キャラシ${r.sheets}人分`, r.gm && `GM画面のPC${r.gm}人分`].filter(Boolean).join('・');
      toast(got ? `まるごと控えから${got}を戻しました${r.same ? `（もうある${r.same}人分はそのまま）` : ''}` : 'まるごと控えの中身は、もう全部このブラウザにあります', { kind: got ? 'ok' : 'info', ms: 8000 });
    } else { const r = ST.fromJson(text); addSheets(r, `${r.length}人分を読み込みました：${r.map(s => nm(s.name)).join('、')}`); }
  }
  catch (err) { fail(err); }
  e.target.value = '';
});
addEventListener('hashchange', () => { if (ST.codeFromHash(location.hash) != null) takeUrlCode().then(route); else route(); });
// コードが貼られたら「コードを読み込む」を主ボタンに
document.addEventListener('input', e => { if (e.target.id === 'inCode') $('[data-act="readCode"]')?.classList.toggle('pri', !!e.target.value.trim()); });
