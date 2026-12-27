// 判定・ココフォリアの画面：判定の一覧と、判定ビルダー
// 判定の一覧の群と、ココフォリアの欄は、たためる。たたんだかどうかはブラウザに覚えておく
const rollOpenKey = 'dh-roll-open';
const rollState = (() => { try { return JSON.parse(localStorage.getItem(rollOpenKey) || '{}') || {}; } catch (e) { return {}; } })();
const isRollOpen = id => (id in rollState ? !!rollState[id] : true);
document.addEventListener('toggle', e => { const d = e.target; if (!d.dataset || !d.dataset.rsec) return; if ((d.dataset.rsec.startsWith('g:') && S.r.q.trim())) return;
  rollState[d.dataset.rsec] = d.open; try { localStorage.setItem(rollOpenKey, JSON.stringify(rollState)); } catch (err) { /* 覚えられなくても動く */ } }, true);
const curChecks = () => R.checks(rollSheet());
// 一般技能の絞り込み：レベル・補正のあるもの（と自分で足した技能）だけ並べる。判定画面・GM画面で共通、ブラウザに覚えておく
S.skFewE = (() => { try { return localStorage.getItem('dh-sk-few-edit') === '1'; } catch (e) { return false; } })();
S.skFew = (() => { try { return localStorage.getItem('dh-sk-few') === '1'; } catch (e) { return false; } })();
// 編集タブの「一般技能」のしぼり込みは、判定・GM画面とは別に覚える（はじめは全部出す）
const skFewEBtn = () => `<button type="button" class="btn sm" data-act="skFewE" aria-pressed="${!!S.skFewE}">${I(S.skFewE ? 'check' : 'list-checks')}レベル・補正のあるものだけ</button>`;
const skFewBtn = () => `<button type="button" class="btn sm skfew" data-act="skFew" aria-pressed="${S.skFew}">${I(S.skFew ? 'check' : 'list-checks')}一般技能はレベル・補正のあるものだけ</button>`;
function selectCheck(c) {
  Object.assign(S.r, { sel: c.k, kind: c.kind, x: 0, m: 0, t: R.defaultTarget(c, c.kind), ach: '' });
  $$('#rChecks .ck').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === c.k)));
}
// 細い幅（判定の一覧とコマンドが1列に並ぶ幅）
const NARROW = () => matchMedia('(max-width:900px)').matches;
// 下にくっついたコマンドの帯の高さだけ、ページの下をあける（一覧の最後が帯に隠れないように）。お知らせも帯の上に出す
let sheetRO = null, sheetEl = null;
function sheetSize() {
  // 帯の高さが中身で変わったときも測り直す
  { const b = $('#bld'); if (b && b !== sheetEl && 'ResizeObserver' in window) { sheetRO = sheetRO || new ResizeObserver(() => sheetSize()); if (sheetEl) sheetRO.unobserve(sheetEl); sheetRO.observe(b); sheetEl = b; } }
  const bl = $('#bld'), on = !!(bl && bl.classList.contains('on') && NARROW() && bl.getClientRects().length > 0);
  document.documentElement.style.setProperty('--sheetH', on ? Math.ceil(bl.getBoundingClientRect().height) + 'px' : '0px');
}
addEventListener('resize', () => sheetSize());
// 選んだ判定を見せる：広い幅は右のコマンドへ、細い幅は一覧の中の、選んだボタンへ
function showSel() {
  if (NARROW()) { const el = $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }); }
  else { $('#bld')?.scrollIntoView({ block: 'start' }); $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`)?.focus({ preventScroll: true }); }
}
// Esc で下の帯を閉じる（細い幅）
document.addEventListener('keydown', e => { if (e.key === 'Escape' && NARROW() && $('#bld.on') && e.target.closest && e.target.closest('#bld')) { e.preventDefault(); $('#bld [data-act="sheetClose"]')?.click(); } });
function renderRoll(target = '#v-roll', color) {
  const s = rollSheet(); if (!s) return;
  // 同じidの部品が2か所にできないよう、もう片方は空にする
  if (target === '#v-roll') { const g = $('#gmBody'); if (g) g.innerHTML = ''; } else $('#v-roll').innerHTML = '';
  const r = C.calc(s);
  // 判定タブでは数値の帯と信条を出さない（GM画面では、まとめと同じ見出しを出す）
  const gm = target !== '#v-roll';
  // 編集タブに「まだ入っていない所」の行があるときは、判定タブも同じだけあけて、中身の始まる高さをそろえる
  const miss = !gm && missingOf(s).length ? ' hasmiss' : '';
  $(target).innerHTML = `${gm ? sumHead(s, color, true, r) : `<div class="pchead nostats${miss}">
        <h2 id="h-roll">${face(s) ? `<img class="rollface" src="${esc(face(s))}" alt="" style="--pc:${color || pcc(s)}">` : ''}<i class="pcdot" style="--pc:${color || pcc(s)}"></i>${esc(short(s.name) || '名前なし')}</h2>
        <div class="row pcmeta"><a class="btn sm" href="#edit">${I('pencil')}このキャラシを編集</a><span class="who">${esc([s.pl && 'PL ' + s.pl, s.race, '総ランク ' + r.rankTotal].filter(Boolean).join('・'))}</span></div>
      </div>`}
      <div class="play">
        <div>
          <div class="findrow"><div class="find">${I('search', 'fic')}<label class="sr" for="rq">技能・武器をさがす</label><input id="rq" type="search" placeholder="技能・武器をさがす（例：隠密、銘刀）" autocomplete="off" value="${esc(S.r.q)}"></div>
          ${skFewBtn()}<button type="button" class="btn sm qbtn" data-act="rNotes" aria-pressed="${!!S.rNotes}" aria-controls="rChecks" title="判定の種類ごとの説明を出す">${I('circle-help')}<span class="sr">判定の種類ごとの説明を出す</span></button></div>
          <div id="rChecks"${S.rNotes ? ' class="notes"' : ''}></div>
        </div>
        <aside class="rside" aria-label="判定コマンドとココフォリア">
          <div class="card bld" id="bld">
            <h3><span id="bName">判定を選んでね</span><small id="bInfo"></small><span class="sheetctl"><button type="button" class="btn sm" data-act="sheetTog" aria-expanded="${!!S.sheetOpen}" aria-controls="bBody">${I('chevron-up', 'tog')}<span>くわしく</span></button><button type="button" class="btn sm" data-act="sheetClose" title="閉じる">${I('x')}<span class="sr">判定コマンドを閉じる</span></button></span></h3>
            <p class="lead m0" id="bHint"><span class="wide">左</span><span class="narrow">上</span>の一覧から技能や武器を押すと、ここに判定コマンドができます。</p>
            <div id="bBody" hidden>
              <div class="brow"><span class="lb" id="lbKind">判定の種類</span><div class="seg" role="group" aria-labelledby="lbKind"><button type="button" data-act="kind" data-kind="G" aria-pressed="true">通常判定</button><button type="button" data-act="kind" data-kind="GA" aria-pressed="false">戦闘判定</button></div></div>
              <div class="brow"><span class="lb" id="lbT">目標値</span><div class="seg" role="group" aria-labelledby="lbT" id="tSeg"></div></div>
              <div class="brow"><span class="lb" id="lbX">追加ダイス</span><div class="step" role="group" aria-labelledby="lbX"><button type="button" data-act="step" data-step="x" data-d="-1" aria-label="1つ減らす">−</button><input id="xIn" class="stepin" ${NUM_T} step="1"${NUM_KB} aria-labelledby="lbX"><button type="button" data-act="step" data-step="x" data-d="1" aria-label="1つ増やす">＋</button></div><button class="btn sm" type="button" data-act="resetX" aria-label="増加を0に戻す">${I('rotate-ccw')}元に戻す</button><span class="msg" id="xTot" aria-live="polite"></span></div>
              <div class="brow"><span class="lb" id="lbM">修正値</span><div class="step" role="group" aria-labelledby="lbM"><button type="button" data-act="step" data-step="m" data-d="-1" aria-label="修正値を1下げる">−</button><output id="mOut" aria-live="polite"></output><button type="button" data-act="step" data-step="m" data-d="1" aria-label="修正値を1上げる">＋</button></div><button class="btn sm" type="button" data-act="reset" aria-label="修正値を0に戻す">${I('rotate-ccw')}元に戻す</button></div>
              <div id="dmg"></div>
              <div id="spellInfo"></div>
              <div class="cmd"><code id="cmd"></code><div class="sub" id="cmdSub"></div><span class="var" id="cmdVar"></span></div>
              <div class="brow"><button class="btn pri" type="button" data-act="cpCmd">${ICON.copy}コマンドをコピー</button><button class="btn sm" type="button" data-act="cpVar">${ICON.copy}変数の形でコピー</button></div>
              <p class="msg" id="cpMsg" role="status"></p>
              <div id="comboBox" class="combo" hidden>
                <div class="brow"><label class="lb" for="achIn" id="lbA">達成数</label><div class="step" role="group" aria-labelledby="lbA"><button type="button" data-act="step" data-step="a" data-d="-1" aria-label="達成数を1減らす">−</button><input id="achIn" class="stepin" ${NUM_T} min="0" step="1"${NUM_KB} placeholder="結果"><button type="button" data-act="step" data-step="a" data-d="1" aria-label="達成数を1増やす">＋</button></div><span class="btn sm ghost-sp" aria-hidden="true">${I('rotate-ccw')}元に戻す</span><span class="msg">ダイスボットの「成功」＋修正の数</span></div>
                <dl class="cres" aria-live="polite"><div><dt>連撃増加値</dt><dd id="cbInc">—</dd></div><div><dt>闘技チット</dt><dd id="cbChit">—</dd></div><div><dt>ダメージ修正</dt><dd id="cbDmg">—</dd></div><div><dt>連撃回数</dt><dd id="cbN">—</dd></div></dl>
                <p class="msg" id="cbNote"></p>
                <div class="brow"><button type="button" class="btn sm" data-act="addInc" id="cbAdd" disabled>${I('plus')}次の連撃の増加に足す</button></div>
                <details><summary>${I('zap')}連撃表を見る</summary><div class="scroll"><table class="t ctab" id="cbTable"></table></div></details>
              </div>
              <button type="button" class="btn sm back" data-act="backList">${I('arrow-up')}判定の一覧に戻る</button>
              <details class="howd" id="howd"${S.howOpen ? ' open' : ''}><summary>${I('book-open')}判定のしくみ</summary><ul class="how" id="how"></ul></details>
            </div>
          </div>
          <details class="card ccf" id="ccf" data-rsec="ccf"${isRollOpen('ccf') ? ' open' : ''}>
            <summary><h3>${I('copy')}ココフォリアに持っていく</h3>${I('chevron-down', 'chev')}</summary>
            <p class="lead mt0">コマには生命力・気力・堕落Pと、技能ごとの判定数が変数で入り、チャットパレットもついてきます。一般技能は、レベルや補正があるもの・自分で足したものだけを並べます。</p>
            <div class="brow mt0"><button class="btn pri" type="button" data-act="cpKoma">${ICON.copy}コマをコピー</button><button class="btn sm" type="button" data-act="cpPal">${I('scroll-text')}チャットパレットだけコピー</button><button class="btn sm" type="button" data-act="cardRoll">${I('image-down')}キャラカードを画像で保存</button></div>
            <p class="msg" id="kMsg" role="status"></p>
            <ol class="how"><li>「コマをコピー」を押す</li><li>ココフォリアの部屋で、盤面をクリックしてから貼り付け（Ctrl+V／⌘V）</li><li>チャットパレットの行を選び、修正や（戦闘で連撃などがあれば）増加の「+0」を書きかえて振る。牽制・通常・渾身は行ごとに分かれています</li></ol>
            <details><summary>チャットパレットの中身を見る</summary><pre id="palPre" class="pal" tabindex="0" aria-label="チャットパレットの中身"></pre></details>
          </details>
        </aside>
      </div>`;
  $('#palPre').textContent = R.palette(s, r);
  renderChecks(); renderBuilder();
}
function renderChecks() {
  const L = curChecks(), q = S.r.q.trim();
  const sgnS = v => v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
  const btn = c => `<button type="button" class="ck ${c.dice > 0 ? '' : 'zero'}" data-act="ck" data-k="${esc(c.k)}" aria-pressed="${S.r.sel === c.k}"><span class="n">${esc(c.n)}</span><span class="a">${esc(c.ab || '')}</span><span class="d">${c.dice}${c.mod ? `<small>${sgnS(c.mod)}</small>` : ''}</span></button>`;
  // 能力値・戦闘技能は3列（3・3）。一般技能は能力値ごとにまとめて、能力値が変わるところで改行する
  const body = (g, G) => {
    if (g === '一般技能') {
      const sub = [...D.ABILITIES.map(a => [a, G.filter(c => !c.extra && c.ab === a)]), ['自分で足した技能', G.filter(c => c.extra || !D.ABILITIES.includes(c.ab))]];
      return sub.filter(([, X]) => X.length).map(([a, X]) => `<div class="cksub"><h4>${esc(a)}</h4><div class="cks">${X.map(btn).join('')}</div></div>`).join('');
    }
    return `<div class="cks${g === '能力値' || g === '戦闘技能' ? ' c3' : ''}">${G.map(btn).join('')}</div>`;
  };
  $('#rChecks').innerHTML = !L.length ? '<p class="empty">種族を選ぶと、判定の一覧が出ます。「編集」で種族と能力値を入れてください。</p>'
    : ['武器', '術技', '戦闘技能', '能力値', '一般技能'].map(g => { // 戦闘でよく振る武器・術技を上に。闘技・魔術は一覧に出さない（術技で振る）
      // 絞り込み中でも、さがしているときは見つかったものを全部出す
      const few = S.skFew && !q && g === '一般技能';
      const all = L.filter(c => c.g === g && (!q || c.n.includes(q) || (c.ab || '').includes(q))), G = few ? all.filter(R.varied) : all;
      const hid = all.length - G.length, hidNote = hid ? `<p class="note skhid">ほかの一般技能${hid}個は、レベルも補正もなく、能力値と同じ判定数です（上のボタンで全部出せます）</p>` : '';
      if (!G.length) return few && hid ? `<details class="grp" data-rsec="g:${g}" open><summary><h3>${I(GRPICON[g])}${g}<span class="cnt">0</span></h3>${I('chevron-down', 'chev')}</summary>${hidNote}</details>` : '';
      // 探しているときは、たたんだ群もひらいて見せる
      return `<details class="grp" data-rsec="g:${g}"${q || isRollOpen('g:' + g) ? ' open' : ''}><summary><h3>${I(GRPICON[g])}${g}<span class="cnt">${G.length}</span>${R.GNOTE[g] ? `<small class="gnote">${R.GNOTE[g]}</small>` : ''}</h3>${I('chevron-down', 'chev')}</summary>` + body(g, G) + hidNote + '</details>';
    }).join('') || '<p class="empty">見つかりませんでした</p>';
}
function renderBuilder() {
  const c = curChecks().find(x => x.k === S.r.sel), o = S.r;
  const sgnS = v => v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
  $('#bBody').hidden = !c; $('#bHint').hidden = !!c;
  // 細い幅では、判定を選ぶとコマンドが画面の下にくっついて出る（一覧の場所はそのまま）
  const bl = $('#bld'); if (bl) { bl.classList.toggle('on', !!c); bl.classList.toggle('open', !!S.sheetOpen); } sheetSize();
  // 押したボタンが下の帯に隠れたときだけ、隠れた分だけ少し動かす
  if (c && NARROW() && bl && bl.classList.contains('on')) { const el = $(`#rChecks [data-k="${CSS.escape(S.r.sel || '')}"]`), top = bl.getBoundingClientRect().top; if (el) { const b = el.getBoundingClientRect().bottom; if (b > top - 8 && b < innerHeight + 4) scrollBy({ top: b - top + 12 }); } }
  if (!c) { $('#bName').textContent = '判定を選んでね'; $('#bInfo').textContent = ''; return; }
  $('#bName').textContent = c.br[0] + c.n + c.br[1];
  $('#bName').tabIndex = -1;
  $('#bInfo').textContent = `${c.g}${c.ab ? '・' + c.ab : ''}　判定数 ${c.dice}${c.mod ? '・補正 ' + sgnS(c.mod) : ''}`;
  $$('#bld [data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === o.kind)));
  const T = R.targetsFor(c, o.kind), stance = o.kind === 'GA' && !c.fixed;
  if (!T.some(x => x.t === o.t)) o.t = R.defaultTarget(c, o.kind);
  const cur = T.find(x => x.t === o.t) || {};
  $('#tSeg').innerHTML = stance
    ? T.map(x => `<button type="button" data-act="t" data-t="${x.t}" aria-pressed="${x.t === o.t}"><span class="sn">${x.name}</span>${x.t}<span class="sr">（基準値）</span></button>`).join('')
    : `<span class="fixedv">${c.fixed || o.t}</span><span class="msg padx">${c.fixed ? '防御・避けは3で固定' : '通常判定は4で固定'}</span>`;
  $('#tSeg').classList.toggle('seg', stance); $('#tSeg').classList.toggle('stance', stance);
  $('#lbT').textContent = stance ? '基準値' : '目標値';
  const total = R.diceOf(c, o.x); // 0以下は0個で振る
  $('#lbX').textContent = o.kind === 'GA' ? '増加' : '追加ダイス';
  const xi = $('#xIn'); if (document.activeElement !== xi) xi.value = String(o.x);
  $('#xTot').textContent = o.kind === 'GA' ? `連撃などで増えたダイス。合計 ${total}個（判定数${c.dice}${o.x ? sgnS(o.x) : ''}）` : `合計 ${total}個${c.dice + o.x < 0 ? `（判定数${c.dice + o.x}なので0個で振ります。達成数は修正値だけ）` : ''}`;
  $('#mOut').textContent = sgnS(c.mod + o.m);
  $('#dmg').innerHTML = stance && T.some(x => x.dm != null) ? `<div class="dmg" aria-label="基準値ごとの基本ダメージ">${T.map(x => `<span class="${x.t === o.t ? 'on' : ''}">${x.name}：ダメージ ${x.dm ?? '-'}</span>`).join('')}</div>` : '';
  $('#cmd').textContent = R.command(c, o);
  $('#cmdSub').textContent = `ダイス${total}個・${stance ? `基準値${o.t}（${cur.name || '-'}）` : `目標値${c.fixed || o.t}`}・修正${sgnS(c.mod + o.m)}・${o.kind === 'GA' ? '戦闘判定' : '通常判定'}`;
  // 変数の形は、ココフォリアのチャットパレットに置いて使う形。修正が0でも「+0」を書いておき、振る前にそこを書きかえられるようにしている
  $('#cmdVar').innerHTML = `変数の形：${esc(R.varCommand(c, { kind: o.kind, t: o.t, x: o.x, m: o.m }))}<small>（チャットパレット用。修正が0でも「+0」を書いておくので、振る前にそこを書きかえられます）</small>`;
  $('#spellInfo').innerHTML = ''; // 闘技・魔術の一覧は出さない（術技で振る）
  // 連撃表：戦闘判定のときだけ
  const cb = $('#comboBox'); cb.hidden = o.kind !== 'GA';
  if (o.kind === 'GA') {
    const ai = $('#achIn'); if (document.activeElement !== ai) ai.value = o.ach ?? '';
    const has = o.ach !== '' && o.ach != null, r2 = R.comboFor(c, has ? o.ach : 0);
    $('#cbInc').textContent = has ? (r2.inc == null ? 'なし' : '+' + r2.inc) : '—';
    $('#cbChit').textContent = has ? String(r2.chit) : '—';
    $('#cbDmg').textContent = has && c.lv >= 5 ? (r2.dmg ? '+' + r2.dmg : 'なし') : '—';
    $('#cbN').textContent = r2.count ? `${r2.count}回` : '—';
    $('#cbNote').textContent = c.combo ? `連撃表（${r2.art}）の補正込み${r2.incMod ? `：増加値補正${r2.incMod > 0 ? '+' : ''}${r2.incMod}` : ''}${r2.chitMod ? `、チット補正${r2.chitMod > 0 ? '+' : ''}${r2.chitMod}` : ''}。ダイスボットの表示は補正なしの値です`
      : (c.art ? `連撃表に「${c.art}」の行がないので、補正なしの値です` : '術技と結びついていないので、補正なしの値です');
    if (c.lv < 5) $('#cbNote').textContent += '。ダメージ修正は術技Lv5から';
    $('#cbAdd').disabled = !(has && r2.inc);
    $('#cbTable').innerHTML = `<thead><tr><th scope="col">達成数</th><th scope="col" class="num">連撃増加値</th><th scope="col" class="num">闘技チット</th>${c.lv >= 5 ? '<th scope="col" class="num">ダメージ修正</th>' : ''}</tr></thead><tbody>`
      + R.comboTable(c).map(x => `<tr${has && +o.ach >= x.from && (x.to == null || +o.ach <= x.to) ? ' class="on"' : ''}><td>${x.to == null ? `${x.from}〜` : x.from === x.to ? x.from : `${x.from}〜${x.to}`}</td><td class="num">${x.inc == null ? '—' : '+' + x.inc}</td><td class="num">${x.chit}</td>${c.lv >= 5 ? `<td class="num">${x.dmg ? '+' + x.dmg : '—'}</td>` : ''}</tr>`).join('') + '</tbody>';
  }
  $('#how').innerHTML = [`出目が${c.fixed || o.t}以上のダイス1個で1成功。成功の数に修正値を足したものが達成数。`, '2個以上振って、全部のダイスが同じ目で、すべて成功していたら、成功の数が2倍（幸運の助け）。修正値はそのあとに足します。',
    o.kind === 'GA' ? '戦闘判定は基準値で振ります。基準値は武器ごとに違い、牽制・通常・渾身の順に当たりにくくなります。連撃の増加値と闘技チットも結果に表示されます。' : '通常判定の目標値は4で固定です。攻撃や術技は「戦闘判定」にすると基準値で振れます。',
    o.kind === 'GA' ? '連撃などでダイスが増えたら「増加」に入れてください。コマンドは (判定数+増加)GA基準値 の形で、ココフォリアのダイスボットがカッコの中を先に計算します。' : '',
    stance && c.g === '術技' ? (c.via ? `基準値とダメージは武器〈${c.via}〉のものを使っています。` : '基準値は武器ごとに違います。武器欄の「対応術技」でこの術技を選ぶと、その武器の基準値を使います（今は牽制3・通常4・渾身5）。') : '',
    stance && c.g !== '術技' && c.g !== '武器' ? '武器を使わない判定なので、基準値は牽制3・通常4・渾身5にしています。' : ''].filter(Boolean).map(t => `<li>${t}</li>`).join('');
}
document.addEventListener('input', e => {
  if (e.target.id === 'rq') { S.r.q = e.target.value; renderChecks(); }
  if (e.target.id === 'achIn') { const v = numStr(e.target.value); S.r.ach = v === '' ? '' : Math.max(0, parseInt(v, 10) || 0); renderBuilder(); }
  if (e.target.id === 'xIn') { // 増加・追加ダイスを直接入力
    const c = curChecks().find(x => x.k === S.r.sel); if (!c) return;
    const v = parseInt(numStr(e.target.value), 10); S.r.x = Number.isFinite(v) ? Math.max(Math.min(0, -c.dice), Math.min(30, v)) : 0; renderBuilder();
  }
});
