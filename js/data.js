// ゲヘナ～アナスタシス～ キャラシのデータ（スプレッドシート「データ欄」から）
// ブラウザでは window.DH_DATA、Node では module.exports で使う。
(function (root) {
  const ABILITIES = ['筋力', '強靭力', '敏捷力', '感覚', '精神力', '知力'];

  // 種族：基礎能力値（ABILITIES の順）とフリーポイント
  const RACES = {
    '人間':         { base: [1, 1, 1, 1, 1, 1], free: 14 },
    '天使':         { base: [1, 1, 2, 2, 2, 2], free: 8 },
    '堕天使':       { base: [2, 1, 2, 2, 2, 1], free: 8 },
    '銀糸の民':     { base: [1, 0, 1, 2, 3, 3], free: 8 },
    '獣人(肉食獣)': { base: [3, 2, 3, 1, 1, 0], free: 8 },
    '獣人(草食獣)': { base: [2, 3, 1, 2, 1, 1], free: 8 },
    '獣人(小動物)': { base: [0, 1, 3, 3, 2, 1], free: 8 },
    '獣人(有翼種)': { base: [2, 1, 4, 3, 1, 1], free: 6 },
    '獣人(水棲種)': { base: [2, 3, 1, 1, 2, 1], free: 8 },
    '甲蠍人':       { base: [3, 2, 3, 2, 1, 1], free: 6 },
    '半妖霊':       { base: [1, 1, 2, 2, 3, 3], free: 6, corruption: 5 }, // 堕落Pがほかより1少ない
    '海の民':       { base: [1, 1, 0, 4, 3, 3], free: 6 },
  };

  // 能力値の上限：作成時の「基礎＋P」はこの数まで（成長・その他は別）
  const ABILITY_CAP = 5;

  // 所持金：はじめに持っているお金（収支の記録の1行目）
  const START_MONEY = 1000;

  // 成長（1回ごと）：入手FP（ルールでは3。ハウスルールで増やすときは、成長の記録の行ごとに書きかえる）を、1ポイント1FPで割り振る。
  // 生命力・気力は2ポイントまで（1ポイント＝+3）、一般技能・戦闘技能はそれぞれ1つを+1レベル。堕落リセットした回も成長するが、総ランク成長が1回分減る。
  const GROWTH = { fp: 3, hpMax: 2, mpMax: 2, perPoint: 3 };
  // 総ランク成長：総ランク10ごとに1回（手で入れる）。ランク40以上の回は能力値も成長できる
  const RANK_GROWTH = { every: 10, abilityFrom: 40 };

  // 堕落Pの数（種族に corruption があればその数）
  const CORRUPTION_MAX = 6;

  // 防具：防御力。penalty=重装（敏捷力−2・戦闘移動−10）
  const ARMORS = {
    '防衣':     { def: 1, penalty: false },
    '皮の戦衣': { def: 2, penalty: false },
    '胸当て':   { def: 3, penalty: false },
    '軽甲鎧':   { def: 4, penalty: false },
    '鎖帷子':   { def: 5, penalty: true },
    '板金鎧':   { def: 6, penalty: true },
  };
  const ARMOR_PENALTY = { ability: '敏捷力', dice: -2, move: -10 };

  // 盾：避けの基本に足す修正
  const SHIELDS = { '小型盾': 1, '大型盾': 2 };

  // 術技レベル：合計ランクがこの値以上ならそのレベル（上から順に判定）
  // 高ランクに対応するときは、ここに行を足すだけでよい。
  const ART_LEVELS = [
    { rank: 90, lv: 8 },
    { rank: 70, lv: 7 },
    { rank: 50, lv: 6 },
    { rank: 35, lv: 5 },
    { rank: 24, lv: 4 },
    { rank: 9,  lv: 3 },
    { rank: 6,  lv: 2 },
    { rank: 1,  lv: 1 },
  ];

  const ARTS = ['刀術', '魂装術', '獣甲術', '暗殺術', '愧拳術', '雑芸術/ｿｰﾄﾞﾀﾞﾝｽ', '雑芸術/座空乗り',
    '雑芸術/火吹き', '雑芸術/鷹匠', '雑芸術/ｼﾞｬｸﾞﾘﾝｸﾞ', '炎術', '邪眼術', '神語術', '幻鏡術',
    '黒砂術', '妖霊使役', '覇杖術', '風術', '種族'];

  // 一般技能（対応能力は固定）。並びはスプレッドシートの左列→右列→追加。
  const GENERAL_SKILLS = [
    ['剛力', '筋力'], ['登攀', '筋力'], ['生存', '強靭力'],
    ['隠密', '敏捷力'], ['軽業', '敏捷力'], ['機械工作', '敏捷力'], ['騎乗', '敏捷力'], ['手業', '敏捷力'], ['舞踊', '敏捷力'],
    ['意思疎通', '感覚'], ['歌唱', '感覚'], ['感覚鍛錬', '感覚'], ['危険予知', '感覚'],
    ['裏知識', '精神力'], ['拷問', '精神力'], ['自我', '精神力'], ['賭博', '精神力'], ['枕事', '精神力'],
    ['応急手当', '知力'], ['記憶術', '知力'], ['交渉術', '知力'], ['探索', '知力'], ['土地勘', '知力'],
    ['文献', '知力'], ['魔術知識', '知力'], ['魔物知識', '知力'],
    ['水泳', '強靭力'], ['船乗り', '敏捷力'], ['操船術', '知力'],
  ].map(([n, ab]) => ({ n, ab }));

  // コネ：名前は自由に書く（シナリオごとに違うので、決まった名前は入れない）。新しいキャラシは空の行をこの数だけ用意する。対応能力をPLが選ぶ（'-' なら判定なし）
  const CONNECTION_ROWS = 0; // 自分で足す一般技能（コネなど）は、最初は0行。「一般技能を足す」で増やす

  // 戦闘技能。shield=true なら盾の修正を基本に足す
  const COMBAT_SKILLS = [
    { n: '先制', ab: '敏捷力' },
    { n: '防御 基準③', ab: '強靭力' },
    { n: '避け 基準③', ab: '敏捷力', shield: true },
    { n: '肉体抵抗', ab: '強靭力' },
    { n: '精神抵抗', ab: '精神力' },
  ];

  const DATA = { ABILITIES, RACES, ABILITY_CAP, START_MONEY, GROWTH, RANK_GROWTH, CORRUPTION_MAX, ARMORS, ARMOR_PENALTY, SHIELDS, ART_LEVELS, ARTS,
    GENERAL_SKILLS, CONNECTION_ROWS, COMBAT_SKILLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else root.DH_DATA = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
