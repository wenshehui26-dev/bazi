/* 排盘结果的前端校正与提示。不依赖也不改动排盘接口，只在页面里补上接口的不足：
   1. 地支藏干：接口把「子」写成壬，通行表是癸。这里按通行表自己算十神。
   2. 格局：接口取的是「月干的十神」，通行取法看月令。这里改按月令本气取格（简化取法）。
   3. 日期范围：接口只支持 1901–2099 年；超出时给出准确提示，不再说「服务无法连接」。
   4. 节气交接：出生时辰里（前后各留 15 分钟的误差）正好有节气交接时，提醒月柱可能因具体时刻不同。 */
(() => {
  const STEMS = '甲乙丙丁戊己庚辛壬癸';
  const EL = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
  const GEN = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
  const CTL = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
  // 通行的地支藏干表（本气在前）。与接口相比只有「子」不同：接口给壬，这里是癸。
  const HID = { 子: '癸', 丑: '己癸辛', 寅: '甲丙戊', 卯: '乙', 辰: '戊乙癸', 巳: '丙庚戊', 午: '丁己', 未: '己丁乙', 申: '庚壬戊', 酉: '辛', 戌: '戊辛丁', 亥: '壬甲' };
  const LU = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };   // 建禄：日主在月支的禄位
  const REN = { 甲: '卯', 丙: '午', 戊: '午', 庚: '酉', 壬: '子' };                                                    // 羊刃：阳干在月支的刃位
  const JIE = { 1: '小寒', 2: '立春', 3: '惊蛰', 4: '清明', 5: '立夏', 6: '芒种', 7: '小暑', 8: '立秋', 9: '白露', 10: '寒露', 11: '立冬', 12: '大雪' };
  const HOUR_START = { 子时: -60, 丑时: 60, 寅时: 180, 卯时: 300, 辰时: 420, 巳时: 540, 午时: 660, 未时: 780, 申时: 900, 酉时: 1020, 戌时: 1140, 亥时: 1260 };   // 时辰起点，距出生当天 0 点的分钟数
  const MARGIN = 15;   // 接口的节气时刻实测最大差约 13 分钟，前后各留 15 分钟

  // 十神：以日主为准，看另一个天干与它的五行生克和阴阳
  function god(day, s) {
    const di = STEMS.indexOf(day), si = STEMS.indexOf(s);
    if (di < 0 || si < 0) return null;
    const de = EL[di], se = EL[si], same = (di % 2) === (si % 2);
    if (de === se) return same ? '比肩' : '劫财';
    if (GEN[de] === se) return same ? '食神' : '伤官';
    if (CTL[de] === se) return same ? '偏财' : '正财';
    if (CTL[se] === de) return same ? '七杀' : '正官';
    return same ? '偏印' : '正印';
  }
  const hidGods = (day, br) => [...(HID[br] || '')].map(s => god(day, s)).filter(Boolean);

  // 格局：按月令本气取格。月支是日主的禄位 → 建禄格，是阳干的刃位 → 羊刃格；
  // 其余看月令本气对日主是什么十神；本气是比肩/劫财又不是禄刃的，不硬给格局。
  function geju(day, monthGz) {
    const br = monthGz && monthGz[1];
    if (!br || !HID[br] || STEMS.indexOf(day) < 0) return '';
    if (LU[day] === br) return '建禄格';
    if (REN[day] === br) return '羊刃格';
    const g = god(day, HID[br][0]);
    if (g === '比肩' || g === '劫财') return '月令比劫（无明确格局）';
    return g + '格';
  }

  const rangeMsg = '出生日期不在可排盘范围内：支持 1901 年到 2099 年，日期需要真实存在。';
  const errText = err => (err && err.message === 'invalid_date' ? rangeMsg : '排盘服务暂时无法连接，请稍后再试。');

  // 节气交接提示。term 是接口的 term_info（prev_jie / next_jie，格式 YYYY-MM-DD HH:mm，北京时间）。
  function nodeText(term, y, m, d, timeKey, hourUnknown) {
    if (!term) return '';
    const birth = Date.UTC(y, m - 1, d);
    const known = !hourUnknown && timeKey in HOUR_START;
    for (const s of [term.prev_jie, term.next_jie]) {
      const x = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(s || '');
      if (!x) continue;
      const rel = (Date.UTC(+x[1], +x[2] - 1, +x[3]) - birth) / 60000 + (+x[4]) * 60 + (+x[5]);
      const hit = known ? (rel >= HOUR_START[timeKey] - MARGIN && rel <= HOUR_START[timeKey] + 120 + MARGIN) : (rel >= -MARGIN && rel < 1440 + MARGIN);
      if (!hit) continue;
      const name = JIE[+x[2]] || '节气';
      const when = `${+x[2]}月${+x[3]}日 ${x[4]}:${x[5]}`;
      const lichun = name === '立春' ? '立春也是年柱换年的界线，年柱也可能不同。' : '';
      return known
        ? `你出生的这个时辰里正好有节气交接（${name}，${when}）。月柱以交接时刻为界，而本站的节气时刻可能有几分钟误差；如果你的出生时间离这个时刻很近，月柱可能不同。${lichun}建议核对出生证明上的具体时间。`
        : `你出生那天正好有节气交接（${name}，${when}）。出生时辰未定，月柱可能是交接前或交接后的那个月；补上出生时辰后会更准。${lichun}`;
    }
    return '';
  }

  window.ChartFix = { HID, god, hidGods, geju, nodeText, errText, rangeMsg };
})();
