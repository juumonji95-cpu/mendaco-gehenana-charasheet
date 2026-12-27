// はじまり：明るさ、別のタブとの合わせ、最初の画面を出す。必ず最後に読み込む
// ---- 明るさ
{ const old = $('#mode svg'); if (old) old.outerHTML = I('sun-moon'); }
{
  const MODES = ['auto', 'light', 'dark'], LBL = { auto: '自動', light: 'ライト', dark: 'ダーク' }, cur = () => document.documentElement.dataset.mode || 'auto';
  const paint = () => { const m = cur(); $('#modeT').textContent = LBL[m]; $('#mode').setAttribute('aria-label', '表示の明るさ：' + LBL[m] + '（押すと切り替え）'); };
  $('#mode').addEventListener('click', () => {
    const m = MODES[(MODES.indexOf(cur()) + 1) % 3];
    if (m === 'auto') delete document.documentElement.dataset.mode; else document.documentElement.dataset.mode = m;
    try { if (m === 'auto') localStorage.removeItem('dh-mode'); else localStorage.setItem('dh-mode', m); } catch (err) { }
    paint();
  });
  paint();
}

// ---- ほかのタブで保存されたら読み直す（同じブラウザでタブを2つ開いても、片方の変更で上書きしない）
addEventListener('storage', e => {
  if (e.key !== ST.KEY || e.newValue == null) return;
  clearTimeout(S.saveT); S.saveT = null;
  const cur = S.db.current, table = S.db.table;
  S.db = ST.load(); S.hist = ST.loadHistory(new Set(S.db.sheets.map(x => x.id))); snapSaved();
  const db = S.db; S.ready = hydrateDb(db).then(() => { if (db === S.db) { ['list', 'edit', 'roll', 'sum', 'gm'].forEach(v => { $('#v-' + v).innerHTML = ''; }); route(); } });
  if (S.db.sheets.some(x => x.id === cur)) S.db.current = cur;
  if (S.db.tables.some(x => x.id === table)) S.db.table = table;
  ['list', 'edit', 'roll', 'sum', 'gm'].forEach(v => { if (v !== S.view) $('#v-' + v).innerHTML = ''; });
  tmClose(); $('#v-' + S.view).innerHTML = ''; route();
  toast('別のタブでの変更を読み込みました', { kind: 'info' });
});

addEventListener('resize', () => { const nv = $('#nav'); if (nv) nv.classList.toggle('more', nv.scrollWidth > nv.clientWidth + 2); }, { passive: true });

// ---- はじまり
// 立ち絵：保存データには IndexedDB の目印だけが入っているので、画像を取り出して戻す。戻ったら、見えている画面を描き直す
S.ready = hydrateDb(S.db).then(() => {
  if (S.view && $('#v-' + S.view)?.innerHTML) { $('#v-' + S.view).innerHTML = ''; route(); }
  ST.save(S.db); // 古い保存データ（立ち絵がそのまま入っている）を、目印の形へ移す
  setTimeout(() => ST.sweepImages(S.db), 5000);
});
// 開いていたキャラシが今の卓にないときは、今の卓の最初のキャラシにする
if (entry() && entry().table !== tbl().id) S.db.current = (tSheets()[0] || {}).id || null;
if (S.db.ok) {
  status('保存済み', 'ok');
  // はじめて開いたときだけ、保存のしくみを1回お知らせする
  let seen = true; try { seen = !!localStorage.getItem('dh-intro-seen'); localStorage.setItem('dh-intro-seen', '1'); } catch (e) { /* 覚えられなくても動く */ }
  if (!seen) setTimeout(() => toast('キャラシはこのブラウザに自動で保存されます（ほかの人には見えません）', { ms: 8000 }), 400);
} else { status('保存できません', 'bad'); setTimeout(() => toast('このブラウザでは保存できない設定です。キャラシコードかJSONで書き出すのを忘れずに', { ms: 12000 }), 400); }
if (ST.codeFromHash(location.hash) != null) takeUrlCode().then(route); else route();
