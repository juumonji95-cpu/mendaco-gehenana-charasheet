// 一覧画面（卓とキャラシ）：控えのおすすめ、URLで受け取ったキャラシ、保管庫、保存している量
// ---- 控え（まるごとJSON）のおすすめ
// 最後の控えのあとにキャラシが変わっていて、控えから3日以上たったら（一度も取っていなければすぐ）、一覧の上に小さな帯で知らせる。
// 「あとで」を押したら3日は出さない。ブラウザによっては、しばらく開かないと保存データが消されることがあるため（Safari は7日）
const DAY = 864e5, BACKUP_EVERY = 3 * DAY;
const lastChange = () => Math.max(0, ...S.db.sheets.map(e => e.updatedAt || 0));
const daysAgo = t => Math.floor((Date.now() - t) / DAY);
function backupDue() {
  const now = Date.now(), b = S.db.backupAt || 0;
  return S.db.sheets.length > 0 && lastChange() > b && now - b >= BACKUP_EVERY && now >= (S.db.backupSnooze || 0);
}
function backupInfo() {
  const b = S.db.backupAt || 0;
  if (!b) return 'まだ、まるごと控えを取っていません。';
  const d = new Date(b), when = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `最後のまるごと控え：${when}` + (lastChange() > b ? '（そのあとに変更あり）' : '（そのあとの変更なし）') + (S.persisted ? '。このブラウザに、データを消さないよう頼んであります。' : '');
}
function backupBand() {
  if (!backupDue()) return '';
  const b = S.db.backupAt || 0, n = b ? daysAgo(b) : 0;
  return `<div class="bkband" role="region" aria-label="控えのおすすめ">${I('archive')}<p><b>${b ? `最後の控えから${n}日たちました` : 'まだ控えを取っていません'}</b><span>キャラシはこのブラウザの中にだけあります。消えても戻せるよう、全部の卓とキャラシを1つのファイルにしておきましょう。</span></p>
      <div class="row"><button type="button" class="btn pri bk" data-act="backup">${I('archive')}まるごと控えを保存</button><button type="button" class="btn" data-act="bkLater">あとで</button></div></div>`;
}
// URL（#code=…）で受け取ったキャラシ：勝手には足さず、一覧の上で「読み込む／GM画面に並べる／読み込まない」を選んでもらう（開き直すたびに増えないように）
function urlBand() {
  const u = S.urlSheet; if (!u) return '';
  const who = [u.pl && 'PL ' + u.pl, u.race].filter(Boolean).join('・');
  return `<div class="bkband urlband" role="region" aria-label="URLから受け取ったキャラシ">${I('link')}<p><b>URLから「${esc(nm(u.name))}」のキャラシを受け取りました</b><span>${who ? esc(who) + '。' : ''}今の卓（${esc(tbl().name)}）に新しく足すか、GM画面に並べられます。今あるキャラシは上書きしません。${room() ? '' : `この卓は人数いっぱい（PC ${tbl().slots}人）なので、足すには「卓の設定を変える」で人数を増やしてください。`}</span></p>
      <div class="row"><button type="button" class="btn pri" data-act="urlAdd"${room() ? '' : ' disabled'}>${ICON.plus}今の卓に読み込む</button><button type="button" class="btn" data-act="urlGm">${I('crown')}GM画面に並べる</button><button type="button" class="btn" data-act="urlNo">読み込まない</button></div></div>`;
}
async function takeUrlCode() {
  const c = ST.codeFromHash(location.hash); if (c == null) return false;
  try { history.replaceState(null, '', location.pathname + location.search + '#list'); } catch (e) { location.hash = 'list'; }
  if (!c) { toast('URLのキャラシコードが読めませんでした（途中で切れているかもしれません）', { kind: 'bad', ms: 8000 }); return true; }
  try { S.urlSheet = await ST.decode(c); } catch (err) { toast('URLのキャラシが読めませんでした：' + codeErr(err).message, { kind: 'bad', ms: 8000 }); }
  return true;
}
// 「このサイトのデータを消さないで」とブラウザに頼む（ボタンを押したときだけ。断られても動きは同じ）
async function askPersist() {
  try { if (navigator.storage && navigator.storage.persist) S.persisted = await navigator.storage.persist(); } catch (e) { /* 頼めなくても動く */ }
}
try { navigator.storage?.persisted?.().then(v => { S.persisted = !!v; }).catch(() => {}); } catch (e) { /* なくても動く */ }

// ---- 保管庫の棚：名前・PL名で探す、種族でしぼる、並べかえる
function vaultRows() {
  const q = S.vq.trim().toLowerCase(), all = vSheets();
  const L = all.filter(e => (!S.vr || (e.data.race || '') === S.vr) && (!q || [e.data.name, e.data.pl, e.data.memo].some(v => String(v || '').toLowerCase().includes(q))));
  const key = { upd: (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0), name: (a, b) => short(a.data.name).localeCompare(short(b.data.name), 'ja'), made: (a, b) => all.indexOf(a) - all.indexOf(b) }[S.vs] || (() => 0);
  L.sort(key);
  const full = room() === 0;
  $('#vaultN') && ($('#vaultN').textContent = L.length === all.length ? '' : `${all.length}人中 ${L.length}人を表示`);
  if (!L.length) return `<p class="msg">${all.length ? '条件に合うキャラクターシートがありません。' : ''}</p>`;
  return L.map(e => { const s = e.data, r = C.calc(s), id = esc(e.id);
    return `<li class="vrow" style="--pc:${pcc(s)}">${face(s) ? `<img class="csface" src="${esc(face(s))}" alt="">` : `<i class="pcdot" aria-hidden="true"></i>`}
        <div class="vtx"><b id="vn-${id}">${esc(short(s.name) || '名前なし')}</b><span class="meta">${[s.pl && 'PL ' + s.pl, s.race || '種族未選択', '総ランク ' + r.rankTotal].filter(Boolean).map(esc).join('・')}</span></div>
        <div class="row"><button type="button" class="btn" data-act="fromVault" data-id="${id}" aria-describedby="vn-${id}"${full ? ' aria-disabled="true" title="今の卓は人数いっぱいです"' : ''}>${I('arrow-up')}今の卓へ出す</button><button type="button" class="btn" data-act="open" data-id="${id}" aria-describedby="vn-${id}">${I('pencil')}開く</button><button type="button" class="btn more" popovertarget="vm-${id}" aria-label="${esc(short(s.name) || '名前なし')}のほかの操作">${I('ellipsis')}</button></div>
        <div class="menu" id="vm-${id}" popover role="group" aria-label="${esc(short(s.name) || '名前なし')}のほかの操作"><button type="button" data-act="code" data-id="${id}">${ICON.copy}キャラシコードをコピー</button><button type="button" data-act="json" data-id="${id}">${ICON.dl}JSONで保存</button><button type="button" class="danger" data-act="remove" data-id="${id}">${ICON.del}削除</button></div></li>`; }).join('');
}
function vaultSec() {
  const all = vSheets(), races = [...new Set(all.map(e => e.data.race || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ja'));
  if (S.vr && !races.includes(S.vr)) S.vr = '';
  return `<section class="ssec mb16" id="vault" aria-labelledby="vault-h"${S.nt ? ' hidden' : ''}>
      <div class="shead"><h3 id="vault-h" tabindex="-1">${I('archive')}<span>保管庫</span><small class="tag count">${all.length}人</small></h3></div>
      <p class="lead">卓に入れていないキャラクターシートの棚です。人数の上限はありません。卓のキャラシは、カードの「…」→「保管庫へしまう」で入れられます。</p>
      ${all.length ? `<div class="vtools row">
        <label class="fld vq"><span>名前・PL名で探す</span><input id="vq" type="search" value="${esc(S.vq)}" autocomplete="off"></label>
        ${races.length > 1 ? `<label class="fld"><span>種族</span><select id="vr"><option value="">すべて</option>${races.map(x => `<option${x === S.vr ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
        <label class="fld"><span>並び順</span><select id="vs">${[['upd', '更新が新しい順'], ['name', '名前順'], ['made', 'しまった順']].map(([v, t]) => `<option value="${v}"${v === S.vs ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <p class="msg" id="vaultN" role="status"></p></div>
      <ul class="vlist" id="vaultList">${vaultRows()}</ul>` : ''}
    </section>`;
}
const redrawVault = () => { const el = $('#vaultList'); if (el) el.innerHTML = vaultRows(); };
document.addEventListener('input', e => { if (e.target.id === 'vq') { S.vq = e.target.value; redrawVault(); } });
document.addEventListener('change', e => { if (e.target.id === 'vr') { S.vr = e.target.value; redrawVault(); } if (e.target.id === 'vs') { S.vs = e.target.value; redrawVault(); } });

// ---- このブラウザに保存している量。ブラウザの保存（localStorage）は、おおよそ500万字が上限
// （同じアドレス（github.io）のほかの自作ツールの分もふくめて数える）。立ち絵は別の倉庫（IndexedDB）なので数えない
const LS_MAX = 5000000;
function lsUsed() { let n = 0; try { const ls = localStorage; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); n += k.length + (ls.getItem(k) || '').length; } } catch (e) { return -1; } return n; }
function usageHtml() {
  const n = lsUsed(); if (n < 0) return '';
  const pct = Math.min(100, Math.round(n / LS_MAX * 100)), warn = pct >= 80;
  return `<p class="usage${warn ? ' warn' : ''}">このブラウザに保存している量：上限のおよそ${pct < 1 ? '1%未満' : pct + '%'}<meter min="0" max="100" low="60" high="80" optimum="0" value="${pct}" aria-label="保存している量（上限に対する割合）"></meter>${warn ? '<br>もうすぐいっぱいです。まるごと控えを保存してから、使わないキャラシや版の履歴を消してください' : ''}</p>`;
}
let usageWarned = false;
function usageCheck() { // 8割をこえたら、1回だけ知らせる
  if (usageWarned) return; const n = lsUsed(); if (n < 0 || n / LS_MAX < 0.8) return;
  usageWarned = true; toast('このブラウザの保存が、もうすぐいっぱいです（上限のおよそ8割）。まるごと控えを保存してから、使わないキャラシを消してください', { kind: 'bad', ms: 12000 });
}

function renderList() {
  requestAnimationFrame(measureSticky);
  $('#v-gm').innerHTML = ''; // 卓の帯は一覧とGM画面の両方にあるので、同じidが2つにならないよう片方は空にする
  const L = tSheets();
  const when = t => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const full = room() === 0;
  // 未入力が残っているキャラシがあるうちは、手順2（作る）を「今ここ」にする。全部うまったら手順3（GMに渡す）
  const missN = L.reduce((n, e) => n + missingOf(e.data).length, 0);
  const step = S.step || (S.nt ? 1 : !L.length || missN ? 2 : 3);
  const cur = n => (step === n ? ' is-cur' : '');
  const newBtn = (cls = 'pri') => `<button type="button" class="btn ${cls}" data-act="new"${full ? ' disabled aria-describedby="fullMsg"' : ''}>${ICON.plus}新規キャラクターシートを作る</button>`;
  $('#v-list').innerHTML = `<h2 id="h-list" class="sr">卓とキャラクターシート</h2>
      <ol class="flow" aria-label="使い方の流れ（押すとその区画へ移動）">${[['卓を決める', '卓', '選ぶ・立てる'], ['キャラクターシートを作る', 'キャラシ', '今の卓に作る'], ['GMに渡す', 'GMへ', 'キャラシコードを送る']].map(([a, sh2, b], i) => `<li><button type="button" class="stepbtn" data-act="goStep" data-n="${i + 1}"${step === i + 1 ? ' aria-current="step"' : ''}><span class="stepno" aria-hidden="true">${i + 1}</span><span><b><span class="lg">${a}</span><span class="smv" aria-hidden="true">${sh2}</span></b><small>${b}</small></span></button></li>`).join('')}</ol>
      ${urlBand()}
      ${backupBand()}
      ${tableBar('stepsec' + cur(1))}
      <section class="ssec stepsec${cur(2)} mb16" id="step-2" aria-labelledby="ssec-h"${S.nt ? ' hidden' : ''}>
        <div class="shead"><h3 id="ssec-h" tabindex="-1"><span class="stepno" aria-hidden="true">2</span><span>「<span data-tname>${esc(tbl().name || '名前のない卓')}</span>」のキャラクターシート</span><small class="tag count">${L.length}／${tbl().slots}人</small></h3>${L.length ? newBtn() : ''}</div>
        ${L.length > tbl().slots ? `<p class="msg bad">この卓のキャラクターシート（${L.length}人）が人数より多いです。消えはしませんが、新しくは作れません。</p>` : full ? `<p class="msg" id="fullMsg">この卓は人数いっぱいです。増やすときは「卓の設定を変える」でPCの人数を変えてください。</p>` : ''}
      ${L.length ? `<div class="cards">${L.map(e => { const s = e.data, r = C.calc(s); return `<article class="cs ${e.id === S.db.current ? 'cur' : ''}" style="--pc:${pcc(s)}" aria-labelledby="cs-${esc(e.id)}">        <h3 id="cs-${esc(e.id)}">${face(s) ? `<img class="csface" src="${esc(face(s))}" alt="">` : ''}<i class="pcdot" style="--pc:${pcc(s)}"></i>${esc(short(s.name) || '名前なし')}</h3>
        <div class="meta">${[s.pl && 'PL ' + s.pl, s.race || '種族未選択', '総ランク ' + r.rankTotal, e.updatedAt && '更新 ' + when(e.updatedAt)].filter(Boolean).map(esc).join('・')}</div>
        <div class="row"><button type="button" class="btn" data-act="open" data-id="${esc(e.id)}">${I('pencil')}編集する</button><button type="button" class="btn" data-act="openRoll" data-id="${esc(e.id)}">${I('dice-5')}判定</button><button type="button" class="btn more" popovertarget="mn-${esc(e.id)}" aria-label="ほかの操作：キャラシコード・URL・テキスト・JSON・複製・削除" title="キャラシコード・URL・テキスト・JSON・複製・削除">${I('ellipsis')}</button><span class="msg" role="status" data-msg="${esc(e.id)}"></span></div>
        <div class="menu" id="mn-${esc(e.id)}" popover role="group" aria-label="${esc(short(s.name) || '名前なし')}のほかの操作"><button type="button" data-act="code" data-id="${esc(e.id)}">${ICON.copy}キャラシコードをコピー</button><button type="button" data-act="url" data-id="${esc(e.id)}">${I('link')}URLをコピー</button><button type="button" data-act="text" data-id="${esc(e.id)}">${I('file-text')}テキストでコピー</button><button type="button" data-act="json" data-id="${esc(e.id)}">${ICON.dl}JSONで保存</button><button type="button" data-act="dup" data-id="${esc(e.id)}"${full ? ' disabled' : ''}>${I('user-plus')}複製</button><button type="button" data-act="toVault" data-id="${esc(e.id)}">${I('archive')}保管庫へしまう</button><button type="button" class="danger" data-act="remove" data-id="${esc(e.id)}">${ICON.del}削除</button></div>
        ${S.db.tables.length > 1 ? `<label class="fld mt6"><span>別の卓へ移す</span><select data-move="${esc(e.id)}"><option value="">移す先を選ぶ</option>${S.db.tables.filter(t => t.id !== tbl().id).map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>` : ''}</article>`; }).join('')}</div>`
      : `<div class="emptybox"><p class="big">${I('scroll-text')}この卓には、まだキャラクターシートがありません</p>
            <p class="msg">ここで新しく作るか、前に書き出したキャラシコード・JSONから読み込みます。${S.db.tables.length > 1 ? 'ほかの卓のキャラクターシートは、上の「今の卓」を切り替えると見られます。' : ''}</p>
            <div class="row mt12">${newBtn()}<button type="button" class="btn" data-act="jumpImport">${I('upload')}キャラシコード・JSONから読み込む</button></div></div>`}
      </section>
      ${vaultSec()}
      <section class="ssec stepsec${cur(3)} mb16" id="step-3" aria-labelledby="xsec-h"${S.nt ? ' hidden' : ''}>
        <div class="shead"><h3 id="xsec-h" tabindex="-1"><span class="stepno" aria-hidden="true">3</span>GMに渡す・控えを取る・読み込む</h3></div>
        <p class="lead">GMには、下のボタンでコピーしたキャラシコードを、Discordなどで送ってください。キャラクターシートはこのブラウザに自動で保存され、ほかの人には見えません。ブラウザのデータを消すと消えるので、ときどき下の「まるごと控えを保存」で控えを取っておいてください。</p>
        ${tSheets().length ? `<div class="row gmpass">${tSheets().map(e => `<button type="button" class="btn" data-act="code" data-id="${esc(e.id)}"><i class="pcdot" style="--pc:${pcc(e.data)}"></i>${ICON.copy}${esc(nm(e.data.name))}のキャラシコード</button>`).join('')}</div>` : ''}
      <div class="lgrid" id="s-import">
        <div class="card"><h3>${I('upload')}読み込む</h3>
          <p class="lead">読み込んだキャラクターシートは、今の卓（${esc(tbl().name)}）に新しく足されます（今あるものは上書きしません）。</p>
          <label class="fld"><span>キャラシコード（「DH」で始まる1行）</span><textarea id="inCode" class="code" rows="3" placeholder="DH3:…"></textarea></label>
          <div class="row mt8"><button type="button" class="btn" data-act="readCode">${I('clipboard-paste')}コードを読み込む</button></div>
          <div class="row mt14"><button type="button" class="btn" data-act="pickFile">${I('upload')}JSONファイルを選ぶ</button><input id="inFile" type="file" accept=".json,application/json" class="sr" tabindex="-1" aria-hidden="true"></div>
          <details class="mt10 imp"><summary>${I('chevron-right')}スプレッドシートから取り込む（今までのキャラシを移す）</summary>
            <p class="lead">Googleスプレッドシートの「キャラシ」タブで、左上のA1を選んでから全体を選択（Ctrl+A／⌘A）してコピーし、ここに貼り付けてください。名前のあるPCを全員取り込みます。</p>
            <label class="fld"><span>貼り付ける場所</span><textarea id="inSheet" rows="4" class="code"></textarea></label>
            <div class="row mt8"><button type="button" class="btn" data-act="readSheet">${I('table')}取り込む</button></div></details>
          <p class="msg mt10" id="inMsg" role="status"></p></div>
        <div class="card"><h3>${ICON.dl}控えを取る・まとめて書き出す</h3>
          <p class="lead">「まるごと控え」は、すべての卓・キャラシ・GM画面の並びを1つのJSONファイルにします。ブラウザのデータが消えたときは、「JSONファイルを選ぶ」でこのファイルを選ぶと戻せます（今あるものは上書きしません）。</p>
          <div class="row"><button type="button" class="btn pri bk" data-act="backup"${S.db.sheets.length ? '' : ' disabled'}>${I('archive')}まるごと控えを保存</button></div>
          <p class="msg mt6" id="bkInfo">${esc(backupInfo())}</p>${usageHtml()}
          <p class="lead mt10">今の卓（${esc(tbl().name)}）のキャラシだけを1つのJSONにするときは、こちら。別のPCに移すときや、GMにまとめて渡すときに。</p>
          <button type="button" class="btn" data-act="jsonAll"${L.length ? '' : ' disabled'}>${ICON.dl}今の卓の全員分をJSONで保存</button></div>
      </div></section>`;
  if (S.vq || S.vr) redrawVault(); // しぼりこみ中は、表示している人数も出す
}
