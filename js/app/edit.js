// 編集画面：節の見出しと開け閉め、画面の組み立て、目次、自動計算の表示、未入力や手入力の目印、版の履歴の小窓
// 用語の短い説明（「？」に足す）
const TERM = { dice: '判定数：判定で振るダイスの数', p: 'P：フリーポイントを、その能力値に振った数', std3: '基準③：出目が3以上のダイスを成功として数える',
  ach: '達成数：成功したダイスの数に、修正値を足したもの', mod: '補正：振ったあと、成功の数に足す数', inc: '連撃増加値：次の連撃で増えるダイスの数', chit: '闘技チット：達成数で決まるチットの数' };
const terms = (...k) => k.map(x => TERM[x]).join('\n');
const SECS = [['s-basic', '基本情報'], ['s-ab', '能力値'], ['s-bt', '戦闘能力値'], ['s-arts', '術技'], ['s-sk', '一般技能'], ['s-cb', '戦闘技能'],
  ['s-sp', '闘技・魔術'], ['s-wp', '武器'], ['s-combo', '連撃表'], ['s-armor', '防具・盾'], ['s-items', '魔具・獣甲'], ['s-goods', 'アイテム'], ['s-money', '所持金・収支'], ['s-grow', '成長の記録'], ['s-rank', '総ランク成長']];
const SEC_CLOSED = ['s-money', 's-grow', 's-rank']; // 最初は閉じておく節
const secOpenKey = 'dh-sec-open';
const secState = (() => { try { return JSON.parse(localStorage.getItem(secOpenKey) || '{}') || {}; } catch (e) { return {}; } })();
const isSecOpen = id => (id in secState ? !!secState[id] : !SEC_CLOSED.includes(id));
function setSecOpen(id, open) { secState[id] = open; try { localStorage.setItem(secOpenKey, JSON.stringify(secState)); } catch (e) { /* 覚えられなくても動く */ } }
// help：「？」に足す説明（用語の意味や、欄の使い方）。side：見出しの右、「？」の左に置くボタン。empty：中身がないときに見出しの行へ置く「足す」ボタン（節は1行の高さになる）
const sec = (id, title, sub, inner, { help = '', empty = '', side = '' } = {}) => {
  // 見出しの補足説明は、いつも出しておかず「？」のツールチップに（必要なときだけ読む）。数の入った短い要約（〜件）だけは見出しに残す
  const short = sub && /^\d+件$/.test(sub);
  const head = `${I(SECICON[id], 'hic')}<span class="sect">${esc(title)}</span>${short && !empty ? `<small>${sub}</small>` : ''}`;
  const tipT = [short ? '' : sub, help].filter(Boolean).join('\n');
  const tip = tipT ? `<button type="button" class="tipb" data-tip="${esc(tipT)}" aria-label="「${esc(title)}」の説明">${I('circle-help')}</button>` : '';
  if (id === 's-basic') return `<section class="sec" id="${id}" aria-labelledby="${id}-h"><h3 id="${id}-h">${head}</h3>${tip}${inner}</section>`;
  if (empty) return `<section class="sec is0" id="${id}" aria-labelledby="${id}-h"><div class="shd0"><h3 id="${id}-h">${head}</h3>${EMPTY}${empty}</div>${tip}</section>`;
  return `<section class="sec" id="${id}" aria-labelledby="${id}-h">${side}${tip}<details class="secd" data-sec="${id}"${isSecOpen(id) ? ' open' : ''}><summary><h3 id="${id}-h">${head}</h3>${I('chevron-down', 'chev')}</summary><div class="secb">${inner}</div></details></section>`;
};
document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('secd')) setSecOpen(d.dataset.sec, d.open); }, true);

// 堕落P：種族ごとの数だけ並べ、いちばん右（最後の1つ）は色を変える
function corruptionBoxes(s) {
  const max = C.calc(s).corruptionMax;
  return `<div class="row corr">${s.corruption.slice(0, max).map((_, i) => {
    const last = i === max - 1;
    return `<label class="ckl${last ? ' last' : ''}"><input type="checkbox" data-p="corruption.${i}"${s.corruption[i] ? ' checked' : ''} aria-label="堕落P ${i + 1}つ目${last ? '（最後の1つ）' : ''}"></label>`;
  }).join('')}</div>`;
}

function renderEdit() {
  const s = sh(); if (!s) return;
  let h = '';
  // 基本情報
  h += sec('s-basic', '基本情報', '', `<div class="g8 basic">`
    + fld('PC名', inp('name', 'PC名', { ph: '名前なし' }), 's3')
    + fld('PL名', inp('pl', 'PL名', { ph: '例：あなたの名前' }), 's3')
    + `<div class="fld s2 moneyf"><div class="flab"><span aria-hidden="true">所持金</span><a href="#s-money" data-jump class="hint" title="所持金は収支の記録から計算されます">収支の記録へ</a></div><div class="unit moneyv" role="group" aria-label="所持金"><output class="out big" data-o="v:money"></output><small>Di</small></div></div>`
    + fld('種族', sel('race', '種族', [['', '選んでください'], ...Object.keys(D.RACES)]), 's2 racef')
    + fld('性別', inp('sex', '性別', { ph: '例：不明' }), 's1')
    + fld('年齢', inp('age', '年齢', { ph: '例：27' }), 's2')
    + fld('所属紫杯連', inp('affiliation', '所属紫杯連', { ph: '例：砂塵の紫杯連' }), 's3')
    + fld('種族能力', `<textarea data-p="raceAbilities" data-lines aria-label="種族能力（1行に1つ）" rows="2" placeholder="1行に1つずつ書けます">${esc((s.raceAbilities || []).join('\n').replace(/\n+$/, ''))}</textarea>`, 's8')
    + s.creeds.map((c, i) => fld(`信条${i + 1}`, `<div class="creed">${inp(`creeds.${i}.n`, `信条${i + 1}`, { ph: i ? '例：弱い者を見捨てること' : '例：受けた恩は必ず返す' })}${sel(`creeds.${i}.v`, `信条${i + 1}の肯定・否定`, ['肯定', '否定'])}</div>`, 's4')).join('')
    + `<div class="fld s8 corrpc">${fld('堕落P', corruptionBoxes(s))}`
    + `<fieldset class="fld swatches${hexOk(s.pcColor) ? ' custom' : ''}"><legend>PCの色</legend><div class="row">${[1, 2, 3, 4, 5].filter(n => n <= tbl().slots || String(n) === String(s.pcNo)).map(n => `<label class="sw" style="--pc:${PCC[n]}"><input type="radio" name="pcno" value="${n}" data-p="pcNo"${String(s.pcNo) === String(n) ? ' checked' : ''}><span class="swd" aria-hidden="true"></span><span class="sr">PC${n}（${PCN[n]}）</span></label>`).join('')}<label class="sw swc${hexOk(s.pcColor) ? ' on' : ''}" data-o="pcswatch" style="--pc:${hexOk(s.pcColor) ? s.pcColor : 'transparent'}" title="色を自分で選ぶ"><input type="color" data-p="pcColor" value="${esc(hexOk(s.pcColor) ? s.pcColor : PCHEX[s.pcNo] || '#c89640')}" aria-label="PCの色を自分で選ぶ"><span class="swd" aria-hidden="true"></span></label><button type="button" class="btn sm" data-act="pcColorReset"${hexOk(s.pcColor) ? '' : ' hidden'}>番号の色に戻す</button><span class="hint" data-o="pcname"></span></div></fieldset></div>`
    + `<div class="fld s8 pormemo"><div class="porw" id="porBox" role="group" aria-label="立ち絵">${portraitUi(s)}</div>${fld('メモ', txt('memo', 'メモ', 'HO、口調、外見など'), 'memof')}</div>`
    + `</div>`, { help: 'はじめに種族を選ぶと、能力値の基礎値とフリーポイントが入ります。' });

  // 能力値
  const abCols = 'minmax(5em,1fr) 3em 3.6em 3em 3.6em 5em', abM = '4rem 2rem 2.8rem 2rem 2.8rem minmax(3rem,1fr)';
  h += sec('s-ab', '能力値', '判定数＝基礎＋P＋成長＋その他。成長は「総ランク成長」（ランク40以上）から自動で入ります',
    `<div class="abwrap"><div class="abtab"><div class="lh keep ab" style="--cols:${abCols};--mcols:${abM}" aria-hidden="true"><div>能力値</div><div class="num">基礎</div><div class="num">P</div><div class="num">成長</div><div class="num">その他</div><div class="num">判定数</div></div>`
    + D.ABILITIES.map(a => `<div class="lr keep ab" style="--cols:${abCols};--mcols:${abM}">${cell('', `<span class="nm">${a}</span>`, 'full')}${cell('基礎', out(`ab:${a}:base`))}${cell('P', inp(`abilities.${a}.p`, `${a}のP`, { num: true, blank0: true }))}${cell('成長', out(`ab:${a}:grow`))}${cell('その他', inp(`abilities.${a}.other`, `${a}のその他`, { num: true, blank0: true }))}${cell('判定数', out(`ab:${a}:dice`, 'big'))}</div>`).join('')
    + `<p class="formula" data-o="pinfo"></p><p class="manline" data-man="ab" hidden></p></div><figure class="radar" data-radar></figure></div>`, { help: terms('dice', 'p') });

  // 戦闘能力値
  const btCols = 'minmax(6.5em,1fr) 3.2em 3.6em 3.6em 4.4em;--mcols:minmax(5rem,1fr) 2.6rem 3rem 3rem 3.4rem';
  // 生命力・気力・イニシアチブを同じ列（成長・その他・魔具など・合計）で並べる。成長＝成長の記録＋総ランク成長
  const btRow = (nm, f, grow, other, item, total) => `<div class="lr keep bt" style="--cols:${btCols}">${cell('', `<span class="nm">${nm}</span><span class="formula inl" data-o="f:${f}"></span>`, 'full nmf')}${cell('成長', out(grow))}${cell('その他', other)}${cell('魔具など', item)}${cell('合計', out(total, 'big'))}</div>`;
  h += sec('s-bt', '戦闘能力値', '',
    `<div class="lh keep bt" style="--cols:${btCols}" aria-hidden="true"><div></div><div class="num">成長</div><div class="num">その他</div><div class="num">魔具など</div><div class="num">合計</div></div>`
    + btRow('生命力', 'hp', 'g:hpGrowAll', inp('hp.other', '生命力のその他', { num: true, blank0: true }), inp('hp.item', '生命力の魔具などの補正', { num: true, blank0: true }), 'v:hp')
    + btRow('気力', 'mp', 'g:mpGrowAll', inp('mp.other', '気力のその他', { num: true, blank0: true }), inp('mp.item', '気力の魔具などの補正', { num: true, blank0: true }), 'v:mp')
    + btRow('イニシアチブ', 'init', 'g:rankInit', inp('init.other', 'イニシアチブのその他', { num: true, blank0: true }), inp('init.item', 'イニシアチブの魔具などの補正', { num: true, blank0: true }), 'v:init')
    + `<p class="formula" data-o="f:move"></p><p class="manline" data-man="bt" hidden></p>`
    + `<p class="note mt6">合計＝能力値の部分＋成長＋その他＋魔具など。成長は、成長の記録（振ったポイント×3）と総ランク成長の分が自動で入ります。</p>`,
    { help: '成長と合計は自動で出ます。装備や特別な効果で増減する分だけ、「その他」「魔具など」に入れてください。' });

  // 術技
  h += sec('s-arts', '術技', '合計ランクは「闘技・魔術」のランクを足して自動で出ます',
    rows('arts', 'minmax(8em,1.4fr) minmax(7em,1fr) 4.5em 3em 5em auto',
      [['術技'], ['対応能力'], ['合計ランク', 'num'], ['Lv', 'num'], ['判定数', 'num']],
      (a, i) => cell('術技', sel(`arts.${i}.n`, `${i + 1}つ目の術技`, [['', '例：刀術'], ...D.ARTS, ...(a.n && !D.ARTS.includes(a.n) ? [a.n] : [])]), 'full')
        + cell('対応能力', sel(`arts.${i}.ab`, `${a.n || i + 1 + 'つ目の術技'}の対応能力`, ABS))
        + cell('合計ランク', out(`art:${i}:rank`)) + cell('Lv', out(`art:${i}:lv`)) + cell('判定数', out(`art:${i}:dice`, 'big')),
      '術技', a => a.n, 'ma'), { help: terms('dice'), empty: s.arts.length ? '' : addBtn('arts', '術技') });

  // 一般技能
  const skCols = 'minmax(6em,1fr) 3em 3.4em 3em 5em 5.5em;--mcols:minmax(4.2rem,1fr) 1.8rem 2.6rem 1.8rem 3rem 4rem';
  const skHead = `<div class="lh keep sk" style="--cols:${skCols}" aria-hidden="true"><div>技能</div><div class="num">基本</div><div class="num">作成時</div><div class="num">成長</div><div class="num">判定数</div><div class="num">補正</div></div>`;
  const skRow = (k, n, base, lvP, modP) => `<div class="lr keep sk"${k.startsWith('sk:') ? ` data-sk="${esc(n)}"` : ''} style="--cols:${skCols}">${cell('', `<span class="nm">${esc(n)}</span>`, 'full')}${cell('基本', out(`${k}:base`))}${cell('作成時', inp(lvP, `${n}の作成時のレベル`, { num: true, blank0: true }))}${cell('成長', out(`${k}:lvGrow`, 'grow'))}${cell('判定数', out(`${k}:dice`, 'big'))}${cell('補正', modInp(modP, `${n}の補正`))}</div>`;
  h += sec('s-sk', '一般技能', 'レベル＝作成時（術技で習得したものなど）＋成長（成長の記録から自動）。補正は判定のときの修正値になります',
    // 左の列＝筋力・敏捷力・精神力、右の列＝強靭力・感覚・知力。列ごとに上から詰めて、短いまとまりの下に隙間ができないようにする
    // （1列のときは order で元の順「筋力→強靭力→敏捷力…」に戻す）
    `<div class="row sktools">${skFewEBtn()}<span class="hint" data-skfewn></span></div>`
    + '<div class="sgrid">' + [0, 1].map(col => '<div class="scol">' + D.ABILITIES.map((a, k) => {
      if (k % 2 !== col) return '';
      const L = D.GENERAL_SKILLS.filter(x => x.ab === a);
      return `<div class="sgrp" style="order:${k}"><h4>${a}<small>判定数 <span data-o="ab:${a}:dice"></span></small></h4>${skHead}${L.map(x => skRow(`sk:${x.n}`, x.n, null, `skills.${x.n}.lv`, `skills.${x.n}.mod`)).join('')}</div>`;
    }).join('') + '</div>').join('') + '</div>'
    + `<div class="sgrp own"><h4>自分で足した一般技能<small>コネなど。名前は自由に書いて、対応能力を選ぶ（「-」なら判定なし）</small></h4>`
    + rows('connections', 'minmax(7em,1.2fr) minmax(5.5em,1fr) 3em 3.4em 3em 5em 5.5em auto',
      [['名前'], ['対応能力'], ['基本', 'num'], ['作成時', 'num'], ['成長', 'num'], ['判定数', 'num'], ['補正', 'num']],
      (c, i) => cell('名前', inp(`connections.${i}.n`, `${i + 1}つ目の足した一般技能の名前`, { ph: '例：所属紫杯連、部下' }), 'full') + cell('対応能力', sel(`connections.${i}.ab`, `${c.n || i + 1 + 'つ目の足した一般技能'}の対応能力`, ABS))
        + cell('基本', out(`cn:${i}:base`)) + cell('作成時', inp(`connections.${i}.lv`, `${c.n}の作成時のレベル`, { num: true, blank0: true })) + cell('成長', out(`cn:${i}:lvGrow`, 'grow'))
        + cell('判定数', out(`cn:${i}:dice`, 'big')) + cell('補正', modInp(`connections.${i}.mod`, `${c.n}の補正`)),
      '一般技能', c => c.n) + `</div>`, { help: terms('dice', 'ach', 'mod') });

  // 戦闘技能
  h += sec('s-cb', '戦闘技能', '作成時は、防御か避けに1レベル、精神抵抗に1レベル。防御・避けは基準値3で固定、避けには盾の修正が足されます',
    skHead + D.COMBAT_SKILLS.map(x => skRow(`cb:${x.n}`, x.n, null, `combat.${x.n}.lv`, `combat.${x.n}.mod`)).join(''), { help: terms('std3', 'dice', 'mod') });

  // 闘技・魔術
  h += sec('s-sp', '闘技・魔術', `${s.spells.length}件`, `<div class="items">${s.spells.map((x, i) => `<div class="item" data-row="spells-${i}">
      <div class="ihead"><button type="button" class="itog" data-act="tog" data-list="spells" data-i="${i}" aria-expanded="${S.open.has(x)}" aria-controls="ib-spells-${i}">${I('chevron-down', 'chev')}<b>${esc(x.n || (i + 1) + 'つ目')}</b><span class="isub">${esc(`${x.art || '術技なし'}・ランク${x.rank || 0}`)}</span></button>${GRIP}<button type="button" class="ib goroll" data-act="goRoll" data-k="m:${i}" aria-label="${esc((x.n || (i + 1) + 'つ目') + 'で判定する')}" title="この闘技・魔術で判定">${I('dice-5')}</button>${ctl('spells', i, s.spells.length, x.n).replace('ctl full', 'ctl')}</div>
      <div class="g8 ibody" id="ib-spells-${i}"${S.open.has(x) ? '' : ' hidden'}>${fld('名称', inp(`spells.${i}.n`, '名称'), 's3')}${fld('術技', artSel(`spells.${i}.art`, '術技', x.art, '選んでください') + `<span class="warn" data-o="sp:${i}"></span>`, 's2')}${fld('ランク', inp(`spells.${i}.rank`, 'ランク', { num: true }), 's1')}
      ${fld('機会', sel(`spells.${i}.when`, '機会', [...WHEN, ...(x.when && !WHEN.includes(x.when) ? [x.when] : [])]), 's2')}<div class="s8 sprow">${fld('範囲', inp(`spells.${i}.area`, '範囲', { ph: '例：単体' }))}${fld('射程', inp(`spells.${i}.range`, '射程', { ph: '例：20m' }))}${fld('時間', inp(`spells.${i}.time`, '時間', { ph: '例：1ラウンド' }))}${fld('消費', inp(`spells.${i}.cost`, '消費', { ph: '例：気力4' }))}<div class="fld palck"><label class="ckl"><input type="checkbox" data-p="spells.${i}.pal"${x.pal !== false ? ' checked' : ''}>チャットパレットに表示</label></div></div>
      ${fld('効果', txt(`spells.${i}.eff`, '効果'), 's8')}</div></div>`).join('')}</div><div class="row add">${addBtn('spells', '闘技・魔術')}${togAll('spells')}</div>`,
    { help: '「:::」の印をつかむと、並べ替えられます。名前を押すと、機会・射程・効果などの欄が開きます。ダイスの印を押すと、その闘技・魔術の判定に進みます。', empty: s.spells.length ? '' : addBtn('spells', '闘技・魔術'), side: tmBtn() });

  // 武器
  h += sec('s-wp', '武器', '対応能力と対応術技を選ぶと、判定数は自動（対応能力の判定数＋術技のレベル）。基準値は左から牽制・通常・渾身', `<div class="items">${s.weapons.map((w, i) => `<div class="item" data-row="weapons-${i}">
      <div class="ihead"><button type="button" class="itog" data-act="tog" data-list="weapons" data-i="${i}" aria-expanded="${S.open.has(w)}" aria-controls="ib-weapons-${i}">${I('chevron-down', 'chev')}<b>${esc(w.n || (i + 1) + 'つ目')}</b><span class="isub">${esc(wpSub(w))}</span></button><button type="button" class="ib goroll" data-act="goRoll" data-k="w:${i}:${esc(w.n)}" aria-label="${esc((w.n || (i + 1) + 'つ目') + 'で判定する')}" title="この武器で判定">${I('dice-5')}</button>${ctl('weapons', i, s.weapons.length, w.n).replace('ctl full', 'ctl')}</div>
      <div class="g8 ibody" id="ib-weapons-${i}"${S.open.has(w) ? '' : ' hidden'}>${fld('名称', inp(`weapons.${i}.n`, '名称'), 's4')}${fld('対応能力', sel(`weapons.${i}.ab`, '対応能力', ABS), 's2')}${fld('対応術技', artSel(`weapons.${i}.art`, '対応術技', w.art, 'なし'), 's2')}
      ${fld('備考', inp(`weapons.${i}.note`, '備考'), 's4')}${fld('タイプ', inp(`weapons.${i}.type`, 'タイプ', { ph: '刀、剣など' }), 's2')}${fld('値段', priceCell('weapons', i, w, '武器').replace(/^<div class="" data-l="値段">/, '<div>'), 's2')}
      <div class="s8 wprow"><div class="tgdm2" role="group" aria-label="基準値とダメージ"><span></span>${R.STANCES.map(x => `<span class="th">${esc(x.name)}</span>`).join('')}<span class="rh">基準値</span>${R.STANCES.map((x, k) => inp(`weapons.${i}.tg.${k}`, `${x.name}の基準値`, { num: true })).join('')}<span class="rh">ダメージ</span>${R.STANCES.map((x, k) => inp(`weapons.${i}.dm.${k}`, `${x.name}のときの基本ダメージ`, { num: true })).join('')}</div>${fld('判定数', `<div class="wdice"><output class="out big" data-o="wd:${i}"></output>${inp(`weapons.${i}.dice`, '判定数（手で入れる）', { num: true })}</div>`, 'wdf')}${fld('命中補正', modInp(`weapons.${i}.mod`, `${w.n || (i + 1) + 'つ目の武器'}の命中補正`), 'wmf')}<div class="fld palck"><label class="ckl"><input type="checkbox" data-p="weapons.${i}.pal"${w.pal !== false ? ' checked' : ''}>チャットパレットに表示</label></div></div></div></div>`).join('')}</div><div class="row add">${addBtn('weapons', '武器')}${togAll('weapons')}</div>`,
    { help: terms('dice', 'mod'), empty: s.weapons.length ? '' : addBtn('weapons', '武器') });

  // 連撃表
  h += sec('s-combo', '連撃表', '術技ごとの連撃回数と補正',
    rows('combos', 'minmax(7em,16em) 5em 5em 5em minmax(auto,1fr);--mcols:minmax(0,1fr) 3.4rem 3.4rem 3.8rem', [['術技'], ['連撃回数', 'num'], ['増加補正', 'num'], ['チット補正', 'num']],
      (c, i) => cell('術技', artSel(`combos.${i}.art`, `${i + 1}行目の術技`, c.art, '選んでください')) + cell('連撃回数', inp(`combos.${i}.n`, `${c.art || '連撃表'}の連撃回数`, { num: true, blank0: true }))
        + cell('増加値補正', inp(`combos.${i}.inc`, `${c.art || '連撃表'}の増加値補正`, { num: true, blank0: true })) + cell('チット補正', inp(`combos.${i}.chit`, `${c.art || '連撃表'}のチット補正`, { num: true, blank0: true })),
      '連撃表の行', c => c.art, 'keep cmb')
    + `<p class="note mt12">連撃増加値＝(達成数−1)÷2（上限7）＋増加値補正。闘技チットは達成数0〜6で1、7〜で2、14〜で3、19〜で4、23〜で5。</p>`,
    { help: terms('ach', 'inc', 'chit'), empty: s.combos.length ? '' : addBtn('combos', '連撃表の行') });

  // 防具・盾
  h += sec('s-armor', '防具・盾', '装甲値＝防具＋強靭力÷2（切り上げ）＋他補正', `<div class="g8">`
    + fld('防具', sel('armor.name', '防具', [['', 'なし'], ...Object.entries(D.ARMORS).map(([k, v]) => [k, `${k}（${v.def}${v.penalty ? '・重装' : ''}）`])]), 's2')
    + fld('他補正', inp('armor.other', '装甲値の他補正', { num: true, blank0: true }), 's1')
    + fld('盾', sel('armor.shield', '盾', [['', 'なし'], ...Object.entries(D.SHIELDS).map(([k, v]) => [k, `${k}（避け+${v}）`])]), 's2')
    + fld('重装ペナルティ', chk('armor.penalty', '', '敏捷力−2・戦闘移動−10'), 's3')
    + `</div><p class="formula mt10" data-o="f:armor"></p><p class="manline" data-man="armor" hidden></p>`);

  // 魔具・獣甲（2つの表の列は同じ幅。4列目は、魔具＝装備、獣甲＝種別）
  const ITEM_COLS = '4em minmax(6em,.8fr) minmax(8em,1.7fr) 4em 6.4em auto';
  h += sec('s-items', '魔具・獣甲', '',
    `<div class="sgrp"><h4>魔具</h4>` + rows('items', ITEM_COLS, [['装備箇所'], ['名称'], ['効果'], ['装備', 'num'], ['値段']],
      (x, i) => cell('装備箇所', inp(`items.${i}.at`, `${i + 1}つ目の魔具の装備箇所`, { ph: '指1' })) + cell('名称', inp(`items.${i}.n`, `${i + 1}つ目の魔具の名称`, { ph: '例：抗魔の指輪' }))
        + cell('効果', inp(`items.${i}.eff`, `${x.n || '魔具'}の効果`, { ph: '例：抵抗に+1' }), 'full')
        + cell('装備', chk(`items.${i}.on`, `${x.n || '魔具'}を装備している`)) + priceCell('items', i, x, '魔具'),
      '魔具', x => x.n, 'mi') + `</div>`
    + `<div class="sgrp"><h4>獣甲</h4>` + rows('beasts', ITEM_COLS, [['装備箇所'], ['名称'], ['効果'], ['種別'], ['値段']],
      (x, i) => cell('装備箇所', inp(`beasts.${i}.at`, `${i + 1}つ目の獣甲の装備箇所`, { ph: '額' })) + cell('名称', inp(`beasts.${i}.n`, `${i + 1}つ目の獣甲の名称`, { ph: '例：剛角' }))
        + cell('効果', inp(`beasts.${i}.eff`, `${x.n || '獣甲'}の効果`, { ph: '例：素手のダメージ+3' }), 'full') + cell('種別', inp(`beasts.${i}.kind`, `${x.n || '獣甲'}の種別`, { ph: '攻撃' }))
        + priceCell('beasts', i, x, '獣甲'),
      '獣甲', x => x.n) + `</div>`,
    { help: '「値段」を入れてカートの印を押すと、所持金から引かれます。', empty: s.items.length || s.beasts.length ? '' : addBtn('items', '魔具') + addBtn('beasts', '獣甲') });

  // 所持品
  h += sec('s-goods', 'アイテム', '',
    rows('goods', 'minmax(6em,.9fr) minmax(8em,1.6fr) 3em 2.6em 7em auto', [['名称'], ['効果'], ['数', 'num'], ['使捨', 'num'], ['値段']],
      (g, i) => cell('名称', inp(`goods.${i}.n`, `${i + 1}つ目のアイテムの名称`, { ph: '例：縄 10m' }), 'full')
        + cell('効果', inp(`goods.${i}.eff`, `${g.n || 'アイテム'}の効果`, { ph: '例：生命力を回復する' }), 'full')
        + cell('数', inp(`goods.${i}.q`, `${g.n || 'アイテム'}の数`)) + cell('使い捨て', chk(`goods.${i}.once`, `${g.n || 'アイテム'}は使い捨て`)) + priceCell('goods', i, g, 'アイテム'),
      'アイテム', g => g.n, 'mg'),
    { help: '「値段」を入れてカートの印を押すと、値段×数が所持金から引かれます。', empty: s.goods.length ? '' : addBtn('goods', 'アイテム') });

  // 所持金・収支の記録
  h += sec('s-money', '所持金・収支の記録', '所持金は、この記録の合計で決まります',
    rows('ledger', '6.5em 8em minmax(8em,1fr) 6.5em auto', [['収入・支出'], ['金額', 'num'], ['内容'], ['残り', 'num']],
      (e, i) => cell('収入・支出', sel(`ledger.${i}.kind`, `${i + 1}行目は収入か支出か`, [['in', '収入'], ['out', '支出']]))
        + cell('金額', inp(`ledger.${i}.amount`, `${i + 1}行目の金額（Di）`, { num: true, blank0: true, ph: 'Di' }))
        + cell('内容', inp(`ledger.${i}.note`, `${i + 1}行目の内容`, { ph: '例：セッション報酬、〈抗魔〉購入' }))
        + cell('残り', out(`lg:${i}`)),
      null, e => e.note)
    + `<div class="row add">${addBtn('ledger', '収入').replace('data-list="ledger"', 'data-list="ledger" data-kind="in"').replace(I('plus'), I('circle-plus'))}${addBtn('ledger', '支出').replace('data-list="ledger"', 'data-list="ledger" data-kind="out"').replace(I('plus'), I('circle-minus'))}<button type="button" class="btn" data-act="ledgerSum"${s.ledger.length < 2 ? ' disabled' : ''}>${I('archive')}これまでの記録を1行にまとめる</button></div>`
    + `<p class="moneysum">所持金 <output class="out" data-o="v:money"></output><small>Di</small><span class="warn" data-o="moneywarn"></span></p>
      <p class="note">魔具・獣甲・アイテム・武器の「値段」を入れて、カートのボタン（${I('shopping-cart')}購入を記録）を押すと、「〇〇購入」の支出がここに足されます。アイテムは「値段×数」を引きます。記録が長くなったら「これまでの記録を1行にまとめる」で、今の所持金を1行の繰越にできます（購入済みの印はそのまま）。</p>`);

  // 成長の記録（1回ごと）：入手FPを、生命力・気力（2まで）、一般技能・戦闘技能（1つずつ）に割り振る
  const gSkills = growthSkillOpts(s);
  const gCombat = [['', '（なし）'], ...D.COMBAT_SKILLS.map(x => [C.growthKey(x.n), C.growthKey(x.n)])];
  const withCur = (opts, v) => (v && !opts.some(o => o[0] === v) ? [...opts, [v, v]] : opts);
  h += sec('s-grow', '成長の記録', `1回ごとに入手FPを割り振ります（1ポイント1FP）。生命力・気力は${D.GROWTH.hpMax}まで（1ポイント＝+${D.GROWTH.perPoint}）、一般技能・戦闘技能は1つずつ+1レベル`,
    rows('growth', '3.2em 4.6em 4.6em 4.6em minmax(7em,1fr) minmax(6em,.9fr) auto', [['回'], ['入手FP'], ['生命力'], ['気力'], ['一般技能'], ['戦闘技能']],
      (g, i) => cell('', `<span class="nm">${i + 1}回目</span>`, 'full') + cell('入手FP', inp(`growth.${i}.fp`, `成長${i + 1}回目の入手FP`, { num: true }))
        + cell('生命力', inp(`growth.${i}.hp`, `成長${i + 1}回目の生命力`, { num: true, blank0: true }))
        + cell('気力', inp(`growth.${i}.mp`, `成長${i + 1}回目の気力`, { num: true, blank0: true }))
        + cell('一般技能', sel(`growth.${i}.skill`, `成長${i + 1}回目に上げた一般技能`, withCur(gSkills, g.skill)))
        + cell('戦闘技能', sel(`growth.${i}.combat`, `成長${i + 1}回目に上げた戦闘技能`, withCur(gCombat, C.growthKey(g.combat)).map(o => o)))
        + `<div class="full line gline">${chk(`growth.${i}.reset`, `成長${i + 1}回目は堕落リセット`, '堕落リセット（総ランク成長が1点減る）')}`
        + `<label class="gdate"><span>日付</span><input ${DATE_T} data-p="growth.${i}.date" value="${esc(g.date || '')}" aria-label="成長${i + 1}回目の日付"></label>`
        + `<label class="gsm"><span>獲得ランク</span>${inp(`growth.${i}.rank`, `成長${i + 1}回目の獲得ランク`, { num: true, blank0: true })}</label>`
        // FPの使い方は「メモ」の見出しの右に（メモ欄を戦闘技能の右端まで伸ばすため）
        + `<div class="gmemo"><div class="gmemoh"><label for="gm-${i}">メモ</label><output class="guse" data-o="gu:${i}"></output></div>${inp(`growth.${i}.memo`, `成長${i + 1}回目のメモ`, { ph: '例：第3話、〈抗魔〉入手' }).replace('<input ', `<input id="gm-${i}" `)}</div></div>`,
      '成長', g => '')
    + `<p class="formula mt10" data-o="f:grow"></p><p class="note">記録した技能は、技能の欄の「成長」に自動で足されます。</p>`);

  // 総ランク成長（10ランクごと、手で入れる。ランク40以上の回は能力値も）
  const abOpts = [['', '（なし）'], ...D.ABILITIES.map(a => [a, a])];
  h += sec('s-rank', '総ランク成長', `総ランク${D.RANK_GROWTH.every}ごとに1回。入れた分が生命力・気力・イニシアチブに足されます。ランク${D.RANK_GROWTH.abilityFrom}以上の回は能力値も成長します`,
    rows('rankGrowth', '4.6em 4em 4em 4.6em minmax(6em,1fr) minmax(6em,1fr) minmax(6em,1fr) auto', [['ランク'], ['生命力'], ['気力'], ['イニシアチブ'], ['能力値成長1'], ['能力値成長2'], ['メモ']],
      (x, i) => cell('ランク', inp(`rankGrowth.${i}.rank`, `${i + 1}行目のランク`, { num: true }))
        + cell('生命力', inp(`rankGrowth.${i}.hp`, `ランク成長${i + 1}行目の生命力`, { num: true, blank0: true }))
        + cell('気力', inp(`rankGrowth.${i}.mp`, `ランク成長${i + 1}行目の気力`, { num: true, blank0: true }))
        + cell('イニシアチブ', inp(`rankGrowth.${i}.init`, `ランク成長${i + 1}行目のイニシアチブ`, { num: true, blank0: true }))
        + cell('能力値成長1', sel(`rankGrowth.${i}.ab1`, `ランク成長${i + 1}行目の能力値成長1`, abOpts))
        + cell('能力値成長2', sel(`rankGrowth.${i}.ab2`, `ランク成長${i + 1}行目の能力値成長2`, abOpts))
        + cell('メモ', inp(`rankGrowth.${i}.note`, `ランク成長${i + 1}行目のメモ`, { ph: '例：第3話のあと' })),
      '総ランク成長', x => `ランク${x.rank}`)
    + `<p class="formula mt10" data-o="rgdue"></p>`);

  // 大：生命力・気力、中：イニシアチブ・装甲値、小：そのほか
  const stats = [['生命力', 'v:hp', '', 'l'], ['気力', 'v:mp', '', 'l'], ['イニシアチブ', 'v:init', '', 'm'], ['装甲値', 'v:armor.total', '', 'm'], ['総ランク', 'v:rankTotal', '', 's'], ['戦闘移動', 'v:moveBattle', 'm', 's'], ['全力移動', 'v:moveFull', 'm', 's'], ['所持金', 'v:money', 'Di', 's']];
  const statHtml = ([l, k, u, z]) => `<div class="stat ${z}" data-stat="${k}"><span>${I(STATICON[l])}${l}</span><b><span data-o="${k}"></span>${u ? `<small>${u}</small>` : ''}</b></div>`;
  const etbl = S.db.tables.find(t => t.id === (entry() || {}).table) || tbl();
  $('#v-edit').innerHTML = `<div class="ehead"><h2 id="h-edit"><i class="pcdot" data-o="dot"></i><span data-o="name"></span><small class="tag count" title="卓：${esc(etbl.name)}">${I('dice-5')}<span class="tx">卓：${esc(etbl.name)}</span></small></h2>
      <div class="row"><button type="button" class="btn pri" data-act="code">${ICON.copy}キャラシコードをコピー</button><button type="button" class="btn" data-act="card">${I('image-down')}キャラカードを画像で保存</button><button type="button" class="btn" popovertarget="exMenu">${I('ellipsis')}ほかの書き出し</button><button type="button" class="btn" popovertarget="histMenu">${I('history')}版の履歴</button><span class="msg" id="eMsg" role="status"></span></div>
      <div class="menu" id="exMenu" popover role="group" aria-label="ほかの書き出し"><button type="button" data-act="url">${I('link')}URLをコピー（開くと読み込める）</button><button type="button" data-act="text">${I('file-text')}テキストでコピー（Discordなどに貼る）</button><button type="button" data-act="json">${ICON.dl}JSONで保存</button></div>
      <div class="menu hist" id="histMenu" popover role="group" aria-label="版の履歴"></div>
      <p class="missing" data-miss hidden></p></div>
      <nav class="mtoc" aria-label="項目へ移動（スマホ）">${SECS.map(([id, t]) => `<a href="#${id}" data-jump>${t}</a>`).join('')}</nav>
      <div class="edit"><div class="form">${h}</div>
      <aside class="side" aria-label="自動計算の結果"><div class="stats">${stats.filter(x => x[3] !== 's').map(statHtml).join('')}</div><div class="stats sub">${stats.filter(x => x[3] === 's').map(statHtml).join('')}</div>
      <nav class="toc" aria-label="項目へ移動">${SECS.map(([id, t]) => `<a href="#${id}" data-jump>${I(SECICON[id])}${t}</a>`).join('')}</nav></aside></div>`;
  refreshLists();
  update();
  fewSkills();
  measureSticky();
  watchToc();
}
// 目次：今いる節（上端がヘッダーの下を通り過ぎた最後の節）のリンクに印（aria-current）
// 自分でスクロールしたら（ホイール・指・キー）、目次で選んだ節の印を外して、見えている所に合わせる
['wheel', 'touchmove', 'keydown'].forEach(t => addEventListener(t, e => { if (S.tocPin && (t !== 'keydown' || /^(Arrow|Page|Home|End| )/.test(e.key))) S.tocPin = null; }, { passive: true }));
function markToc() {
  if (S.view !== 'edit') return;
  const mt = $('#v-edit .mtoc'), mh = mt && mt.offsetParent ? mt.offsetHeight : 0;
  const line = (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 0) + mh + (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--strip')) || 0) + 40;
  const secs = $$('#v-edit .sec'); if (!secs.length) return;
  let id = secs[0].id;
  secs.forEach(el => { if (el.getBoundingClientRect().top <= line) id = el.id; });
  if (innerHeight + scrollY >= document.body.scrollHeight - 2) id = secs[secs.length - 1].id; // いちばん下まで来たら最後の節
  // 目次で選んだ節は、自分でスクロールするまで印をそのままにする（ページの下のほうの節は、上まで動かせず、別の節に印が移ってしまうため）
  if (S.tocPin) { const t = document.getElementById(S.tocPin), r = t && t.getBoundingClientRect(); if (r && r.bottom > line && r.top < innerHeight) id = S.tocPin; else S.tocPin = null; }
  $$('#v-edit .toc a, #v-edit .mtoc a').forEach(a => { if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  // スマホの目次：今いる節のチップが見えるところまで横に動かす
  const ma = mt && mt.querySelector('[aria-current]');
  if (ma && mt.scrollWidth > mt.clientWidth) { const l = ma.offsetLeft - (mt.clientWidth - ma.offsetWidth) / 2; if (Math.abs(mt.scrollLeft - l) > 4) mt.scrollLeft = Math.max(0, l); }
}
function watchToc() { markToc(); }
let tocRaf = 0;
addEventListener('scroll', () => { if (!tocRaf) tocRaf = requestAnimationFrame(() => { tocRaf = 0; markToc(); }); }, { passive: true });

// ---- 自動計算の表示を更新（入力欄は作り直さないので、入力中のフォーカスが外れない）
function update() {
  const s = sh(); if (!s) return;
  const r = C.calc(s);
  // 能力値のレーダー：キャラの個性（形）がひと目で分かる
  $$('#v-edit [data-radar]').forEach(f => { f.innerHTML = window.DH_RADAR ? DH_RADAR.svg(D.ABILITIES.map(a => ({ label: a, v: r.abilities[a].dice })), { id: 'radar-ab', size: 236, pad: 54, tickSize: 12 }) : ''; });
  // 堕落P：埋まった割合（0〜1）。キャラシの縁がじわりと暗くなる演出に使う
  { const max = r.corruptionMax, n = s.corruption.slice(0, max).filter(Boolean).length, v = $('#v-edit');
    if (v) { v.style.setProperty('--corr', (n / max).toFixed(3)); v.dataset.corr = n >= max ? 'full' : n ? 'some' : ''; } }
  const A = a => fmt(r.abilities[a].dice);
  const artOf = i => (s.arts[i] && s.arts[i].n) ? r.arts.find(a => a.n === s.arts[i].n) : null;
  const val = k => {
    const [t, a, b] = k.split(':');
    switch (t) {
      case 'name': return short(s.name) || '名前なし';
      case 'g': return a.split('.').reduce((x, y) => (x == null ? x : x[y]), r); // 成長の合計（+つきで出す）
      case 'v': return a.split('.').reduce((x, y) => (x == null ? x : x[y]), r);
      case 'ab': return r.abilities[a][b];
      case 'art': { const o = artOf(+a); return o ? o[b] : null; }
      case 'sk': { const o = r.skills.find(x => x.n === a); return o && o[b]; }
      case 'cn': { const o = r.connections[+a]; return o && o[b]; }
      case 'cb': { const o = r.combat.find(x => x.n === a); return o && o[b]; }
      case 'sp': { const n = (s.spells[+a] || {}).art; return n && !s.arts.some(x => x.n === n) ? '「術技」の欄にない術技です（ランクが合計されません）' : ''; }
      case 'wp': {
        const w = s.weapons[+a]; if (!w) return ''; const d = R.weaponDice(w, r);
        if (d.auto) return `自動：${w.ab}${d.abDice}＋${d.art.n}Lv${d.art.lv}`;
        return '対応能力と対応術技を選ぶと自動で入ります。今は手で入れた数';
      }
      case 'wd': { const w = s.weapons[+a]; return w ? R.weaponDice(w, r).dice : null; }
      case 'lg': { let t = 0; for (let k = 0; k <= +a; k++) { const e = s.ledger[k]; if (e) t += (e.kind === 'out' ? -1 : 1) * Math.abs(Number(e.amount) || 0); } return t.toLocaleString('ja-JP'); }
      case 'gu': { const u = r.growthUse[+a]; if (!u) return ''; 
        return (u.reset ? '堕落リセット（総ランク成長−1）　' : '') + `FP 使用 ${u.used}／${u.fp}` + (u.left > 0 ? `（${u.left}余り）` : '') + (u.errs.length ? '　' + u.errs.join('、') : ''); }
      case 'rgdue': { const due = r.rankGrowthDue, have = s.rankGrowth.length;
        return `総ランク${r.rankTotal}：ランク成長は${due}回分${r.rankGrowthCut ? `（堕落リセットで−${r.rankGrowthCut}）` : ''}（入力 ${have}回）` + (have < due ? `　あと${due - have}回分を入れてください` : '') + `。合計：生命力 +${r.rankHp}・気力 +${r.rankMp}・イニシアチブ +${r.rankInit}`; }
      case 'moneywarn': return r.money < 0 ? '　所持金がマイナスです' : '';
      case 'pinfo': return r.pFree == null ? '種族を選ぶと、基礎値とフリーポイントが入ります。' : `能力値P：使用 ${r.pUsed}／未使用 ${Math.max(0, r.pLeft)}（フリーポイント ${r.pFree}。基礎＋Pは${D.ABILITY_CAP}まで）` + (r.pLeft < 0 ? `　フリーポイントより${-r.pLeft}多く振っています` : '')
        + (r.abOver.length ? `　${r.abOver.map(x => `${x}（基礎＋P ${r.abilities[x].base + r.abilities[x].p}）`).join('・')}が${D.ABILITY_CAP}を超えています。Pを減らしてください` : '')
        + (r.abilities['敏捷力'].penalty ? '　※重装ペナルティで敏捷力−2' : '');
      case 'f': return formula(a, r, s, A);
      default: return '';
    }
  };
  $$('#v-edit [data-o]').forEach(el => {
    const k = el.dataset.o;
    if (k === 'pcswatch') { el.style.setProperty('--pc', hexOk(s.pcColor) ? s.pcColor : 'transparent'); el.classList.toggle('on', hexOk(s.pcColor)); el.closest('.swatches')?.classList.toggle('custom', hexOk(s.pcColor));
      const rb = $('#v-edit [data-act="pcColorReset"]'); if (rb) rb.hidden = !hexOk(s.pcColor);
      $$('#porBox .porbig,#porBox .porth').forEach(x => x.style.setProperty('--pc', pcc(s))); peTint(); return; }
    if (k === 'dot') { el.style.setProperty('--pc', pcc(s)); el.closest('h2')?.style.setProperty('--pc', pcc(s)); return; }
    if (k === 'pcname') { el.textContent = s.pcNo ? `PC${s.pcNo}（${hexOk(s.pcColor) ? '自分で選んだ色' : PCN[s.pcNo]}）` : hexOk(s.pcColor) ? '自分で選んだ色' : ''; return; }
    const v = val(k);
    if (k.startsWith('g:') || (!k.startsWith('f:') && /:(lvGrow|grow)$/.test(k))) { el.textContent = v ? sgn(v) : v == null ? fmt(v) : '0'; el.classList.toggle('zero', !v); return; }
    if (k.startsWith('gu:')) { el.classList.toggle('warn', /まで|足りません|マイナス/.test(v)); }
    if (k === 'rgdue') { el.classList.toggle('bad-t', /あと/.test(v)); }
    const txt = (k.startsWith('sp:') || k.startsWith('wp:') || k.startsWith('f:') || k.startsWith('gu:') || k === 'rgdue' || k === 'pinfo' || k === 'moneywarn') ? (v || '') : k === 'v:money' ? Number(v).toLocaleString('ja-JP') : fmt(v);
    if (/^v:(hp|mp|init|armor|money|rankTotal)/.test(k) || el.closest('.stat')) countTo(el, txt); else el.textContent = txt;
    if (k.startsWith('wp:')) el.className = 'hint';
    if (el.classList.contains('big')) el.dataset.len = Math.min(7, String(txt).length); // 桁が多いときは文字を小さく（数は省略しない）
  });
  const bad = (r.pLeft != null && r.pLeft < 0) || r.abOver.length > 0;
  $$('[data-o="pinfo"]').forEach(el => el.classList.toggle('bad-t', bad));
  // 武器・闘技のカード見出しと、術技名の候補
  $$('#v-edit .item').forEach(el => { const [l, i] = el.dataset.row.split('-'); const x = s[l][+i]; if (!x) return;
    el.querySelector('.itog b').textContent = x.n || (+i + 1) + 'つ目';
    const warn = l === 'spells' && x.art && !s.arts.some(a => a.n === x.art);
    el.querySelector('.isub').textContent = l === 'spells' ? `${x.art || '術技なし'}・ランク${x.rank || 0}${warn ? '（術技の欄にない）' : ''}` : wpSub(x, r);
    el.querySelector('.isub').classList.toggle('warn', !!warn); });
  s.weapons.forEach((w, i) => { const auto = R.weaponDice(w, r).auto; const o = $(`#v-edit [data-o="wd:${i}"]`), n = $(`#v-edit [data-p="weapons.${i}.dice"]`);
    if (o) o.hidden = !auto; if (n && document.activeElement !== n) n.hidden = auto; });
  // 堕落リセットの回も割り振れる（総ランク成長が1回分減るだけ）
  s.rankGrowth.forEach((x, i) => ['ab1', 'ab2'].forEach(f => { const el = $(`#v-edit [data-p="rankGrowth.${i}.${f}"]`); if (!el) return;
    const ok = Number(x.rank) >= D.RANK_GROWTH.abilityFrom; el.disabled = !ok; el.title = ok ? '' : `ランク${D.RANK_GROWTH.abilityFrom}以上の回だけ選べます`; }));
  $$('#v-edit .buy').forEach(bt => { const x = s[bt.dataset.list][+bt.dataset.i]; if (!x) return;
    const kind = { items: '魔具', beasts: '獣甲', goods: 'アイテム', weapons: '武器' }[bt.dataset.list], paid = paidOf(s, x), lbl = buyLabel(s, x, kind, bt.dataset.list);
    bt.disabled = paid || !(Number(x.price) > 0); bt.classList.toggle('paid', paid); bt.setAttribute('aria-label', lbl); bt.title = lbl;
    if (bt.dataset.paid !== String(paid)) { bt.dataset.paid = String(paid); bt.innerHTML = I(paid ? 'check' : 'shopping-cart'); } }); // 押した瞬間に中身を作り直すとクリックが消えるので、変わったときだけ
  $$('[data-stat="v:money"]').forEach(el => el.classList.toggle('bad', r.money < 0));
  markManual(s);
  markMissing(s);
  fewSkills(true);
  refreshLists();
  navRender();
  // 種族が変わったら、能力値のPの上限も変わる
  $$('#v-edit [data-p$=".p"][data-num]').forEach(el => { const b = boundsOf(el.dataset.p); if (b && el.getAttribute('max') !== String(b[1])) { el.setAttribute('max', b[1]); el.title = `${b[0]}〜${b[1]}の数`; } });
  // PCの数の欄（文字の欄）は、範囲の外を自分で調べて赤くする（type="number" の :invalid と同じ見た目）
  $$('#v-edit input[data-numtxt]').forEach(el => { const t = numStr(el.value), x = Number(t), lo = el.getAttribute('min'), hi = el.getAttribute('max');
    const bad = t !== '' && (!Number.isFinite(x) || (lo != null && lo !== '' && x < Number(lo)) || (hi != null && hi !== '' && x > Number(hi)));
    if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); });
  setTitle();
}
// ---- 手で足した数の目印：自動計算の値に「その他」を足していたら、合計に小さな印をつけ、「計算値に戻す」を出す
const MAN = { ab: D.ABILITIES.map(a => [`abilities.${a}.other`, a, `ab:${a}:dice`]),
  bt: [['hp.other', '生命力', 'v:hp'], ['mp.other', '気力', 'v:mp'], ['init.other', 'イニシアチブ', 'v:init']],
  armor: [['armor.other', '装甲値', 'v:armor.total']] };
const manOn = (s, grp) => MAN[grp].filter(([p]) => Number(getP(s, p)) || 0);
function markManual(s) {
  Object.keys(MAN).forEach(grp => {
    MAN[grp].forEach(([p, l, o]) => { const v = Number(getP(s, p)) || 0, t = v ? `手で足した数（その他 ${sgn(v)}）が入っています` : '';
      $$(`#v-edit [data-o="${o}"]`).forEach(el => { el.classList.toggle('man', !!v); if (v) el.title = t; else el.removeAttribute('title'); });
      $$(`#v-edit [data-stat="${o}"]`).forEach(el => { el.classList.toggle('man', !!v); if (v) el.title = t; else el.removeAttribute('title'); }); });
    const L = manOn(s, grp), el = $(`#v-edit [data-man="${grp}"]`); if (!el) return;
    const html = L.length ? `${I('pencil')}<span>手で足した数：${L.map(([p, l]) => `${esc(l)} ${sgn(Number(getP(s, p)))}`).join('、')}<small>（合計の右上に印がつきます）</small></span><button type="button" class="btn sm" data-act="manReset" data-grp="${grp}">${I('rotate-ccw')}計算値に戻す</button>` : '';
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } el.hidden = !L.length;
  });
}
// ---- 未入力：PC名・PL名・種族・信条・振っていない能力値P。編集のタブに数を出し、見出しの下に一覧（押すとその欄へ）
function missingOf(s) {
  const r = C.calc(s), L = [];
  if (!s.race) L.push(['種族', 'race', 's-basic']); // 種族を選ぶと計算が動き出すので、いちばん先に
  if (!String(s.name || '').trim()) L.push(['PC名', 'name', 's-basic']);
  if (!String(s.pl || '').trim()) L.push(['PL名', 'pl', 's-basic']);
  (s.creeds || []).forEach((c, i) => { if (!String(c.n || '').trim()) L.push([`信条${i + 1}`, `creeds.${i}.n`, 's-basic']); });
  if (r.pLeft > 0) L.push([`能力値P（あと${r.pLeft}）`, `abilities.${D.ABILITIES[0]}.p`, 's-ab']);
  return L;
}
function markMissing(s) {
  const el = $('#v-edit [data-miss]'); if (!el) return;
  const L = missingOf(s);
  const html = L.length ? `${I('circle-help')}<span>まだ入っていない所（${L.length}）：${L.map(([l, p, sid]) => `<a href="#${sid}" data-jump data-focus="${esc(p)}">${esc(l)}</a>`).join('、')}</span>` : '';
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } el.hidden = !L.length;
  // 種族がまだなら、種族の欄を「まずここから」と目立たせる。種族かPC名が空のあいだは、コードのコピーを控えめな色に
  $('#v-edit .racef')?.classList.toggle('first', !s.race);
  $('#v-edit .ehead [data-act="code"]')?.classList.toggle('pri', !!(s.race && String(s.name || '').trim()));
}
// ---- 一般技能：「レベル・補正のあるものだけ」（編集）。隠した行の入力欄は残っているので、保存する中身は変わらない
// show：入力中に使う。新しくレベルがついた行を出すだけで、消した行はその場では隠さない（書いている欄が急に消えないように）
function fewSkills(show) {
  const s = sh(), box = $('#v-edit .sgrid'); if (!s || !box) return;
  const r = C.calc(s); let n = 0;
  r.skills.forEach(x => { const row = box.querySelector(`[data-sk="${CSS.escape(x.n)}"]`); if (!row) return;
    const k = s.skills[x.n] || {}, on = !!(Number(k.lv) || x.lvGrow || String(k.mod ?? '').trim());
    if (!S.skFewE) row.hidden = false; else if (on) row.hidden = false; else if (!show) row.hidden = true;
    if (row.hidden) n++; });
  box.querySelectorAll('.sgrp').forEach(g => { g.hidden = ![...g.querySelectorAll('[data-sk]')].some(x => !x.hidden); });
  const all = n === r.skills.length, h = $('#v-edit [data-skfewn]');
  if (h) h.textContent = !S.skFewE ? '' : all ? 'レベル・補正のある一般技能は、まだありません' : n ? `ほか${n}個を隠しています` : '';
}
// ---- 版の履歴の小窓の中身（開くときに作る）
const whenStr = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
function histHtml() {
  const e = entry(); if (!e) return '';
  const L = (S.hist[e.id] || []).slice(0, ST.HIST_MAX);
  if (!L.length) return `<p class="hnote">まだ前の版はありません。編集すると、変える前の版がこのブラウザに残ります（10分以上あけて編集するたびに1つ、直近${ST.HIST_MAX}版まで）。</p>`;
  return `<p class="hnote">押すと、その版に戻します。今の版も履歴に残るので、すぐに戻し直せます。</p>` + L.map((v, i) => { const d = ST.diffSections(v.data, e.data);
    return `<button type="button" data-act="histTake" data-i="${i}">${I('history')}<span><span><b>${whenStr(v.at)}</b> の版</span><small>${d.length ? '今と違う所：' + esc(d.join('・')) : '今と同じ中身'}</small></span></button>`; }).join('');
}
document.addEventListener('beforetoggle', e => { if (e.target.id === 'histMenu' && e.newState === 'open') e.target.innerHTML = histHtml(); }, true);

const wpSub = (w, r) => { const d = R.weaponDice(w, r || C.calc(sh())), m = R.parseMod(w.mod); return `${w.ab || '-'}${w.art ? '・' + w.art : ''}・判定数${d.dice ?? 0}${d.auto ? '' : '（手入力）'}${m ? `・命中補正${sgn(m)}` : ''}`; };
function formula(k, r, s, A) {
  if (r.hp == null) return k === 'grow' ? '' : '種族を選ぶと計算されます。';
  switch (k) {
    // 戦闘能力値：成長・その他・魔具などは右の列に出るので、ここは元になる能力値の部分だけ
    case 'hp': return `筋力${A('筋力')}＋強靭力${A('強靭力')}×2＋20`;
    case 'mp': return `感覚${A('感覚')}＋精神力${A('精神力')}＋知力${A('知力')}＋10`;
    case 'init': return `敏捷力${A('敏捷力')}×2＋感覚${A('感覚')}`;
    case 'move': return `全力移動 ${r.moveFull}m（敏捷力×30＋50）・戦闘移動 ${r.moveBattle}m（敏捷力×5${r.armor.penalty ? '−10' : ''}）`;
    case 'armor': return `装甲値 ${r.armor.total}　＝ 防具${r.armor.def} ＋ 強靭力の半分${r.armor.half} ＋ 他補正${r.armor.other}`
      + (r.shieldBonus ? `　／避け ${sgn(r.shieldBonus)}（盾）` : '') + (r.armor.penalty ? '　／重装：敏捷力−2・戦闘移動−10' : '');
    case 'grow': { const rs = s.growth.filter(g => g.reset).length, fp = r.growthUse.reduce((t, u) => t + u.fp, 0), used = r.growthUse.reduce((t, u) => t + u.used, 0), rk = s.growth.reduce((t, g) => t + (Number(g.rank) || 0), 0);
      return `成長 ${s.growth.length}回${rs ? `（うち堕落リセット ${rs}回）` : ''}：入手FP 合計${fp}（使用${used}）・獲得ランク 合計${rk}・生命力 ＋${r.hpGrow}・気力 ＋${r.mpGrow}`; }
  }
  return '';
}
// 成長の記録で選べる一般技能：決まった一般技能と、自分で足した一般技能（名前のあるもの）
const growthSkillOpts = s => [['', '（なし）'], ...[...new Set([...D.GENERAL_SKILLS.map(x => x.n), ...(s ? s.connections.map(c => c.n).filter(Boolean) : [])])].map(n => [n, n])];
function refreshLists() {
  const s = sh();
  // 成長の記録の「一般技能」：一般技能を足したり名前を変えたりしたら、その場で選択肢に入れる（欄は作り直さない）
  const o = s ? growthSkillOpts(s) : null;
  if (s) $$('#v-edit select[data-p^="growth."][data-p$=".skill"]').forEach(el => {
    // 選択肢の並びが前と同じなら何もしない（成長が多いと、欄ごとに作り直すだけで重くなるため。innerHTML を読んで比べるのも重い）
    const v = getP(s, el.dataset.p) || '', L = (v && !o.some(x => x[0] === v) ? [...o, [v, v]] : o), sig = L.map(x => x[0]).join('\n');
    if (el._sig === sig) { if (el.value !== v) el.value = v; return; }
    el.innerHTML = L.map(([val, t]) => `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(t)}</option>`).join(''); el._sig = sig;
  });
  const opts = L => L.map(n => `<option value="${esc(n)}">`).join('');
  $('#dl-arts').innerHTML = opts(D.ARTS);
  $('#dl-myarts').innerHTML = s ? opts([...new Set(s.arts.map(a => a.n).filter(Boolean))]) : '';
  $('#dl-skills').innerHTML = opts([...D.GENERAL_SKILLS.map(x => x.n), ...(s ? s.connections.map(c => c.n) : [])]);
  $('#dl-combat').innerHTML = opts(D.COMBAT_SKILLS.map(x => x.n.replace(/\s.*$/, '')));
  // 武器の「対応術技」：術技の名前が変わっても、選択肢をその場で合わせる（入力欄は作り直さない）
  if (s) $$('#v-edit select[data-arts]').forEach(el => {
    const v = getP(s, el.dataset.p) || '';
    const html = artOpts(v, el.dataset.arts).map(([val, t]) => `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
    if (el.innerHTML !== html) el.innerHTML = html;
  });
}
