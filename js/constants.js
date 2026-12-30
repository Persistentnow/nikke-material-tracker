/* ==========================================================================
   Constants & Dual-Version Rule Engine (CN Classic vs Global V2 Overhaul)
   ========================================================================== */
(function (NMT) {
  'use strict';

  NMT.THEMES = {
    DARK: 'dark',
    LIGHT: 'light',
    NIKKE: 'nikke'
  };

  NMT.THEME_LABELS = {
    dark: '暗夜方舟',
    light: '极昼白银',
    nikke: '朝圣黑金'
  };

  // Preserved 100% compatible with V1/V2/V3 localStorage keys
  NMT.STORAGE_KEYS = {
    THEME: 'nikke-theme',
    RECORDS: 'nikkeRecords',
    EXPECTATIONS: 'nikkeExpect',
    SETTINGS: 'nikkeSettings'
  };

  /**
   * Dual Rule Presets for Anomaly Interception (Kraken):
   * - cn_classic: 《胜利女神：新的希望》现行版本 (1~7阶递进, 每日3次)
   * - global_v2:  NIKKE 国际服强化版本 (1~9阶独立上调, 每日3/4/5次含同步器400/600额外次数)
   *
   * Each stage defines:
   * - parts: guaranteed Custom Module Shards per run (pre-double)
   * - normal: expected direct Custom Modules per run (normal day)
   * - double: expected direct Custom Modules per run (Full Burst 2X day)
   * - triggerRate: probability of dropping bonus Custom Module(s)
   * - pmf: discrete probability distribution [P(0), P(1), P(2), P(3)] on a normal run
   */
  NMT.RULE_PROFILES = {
    cn_classic: {
      id: 'cn_classic',
      name: '国服现行',
      fullName: '《胜利女神：新的希望》现行规则',
      shortTag: '国服',
      description: '1~7 阶段递进奖励（7阶满档 37 零件），固定每日 3 次拦截',
      maxStage: 7,
      defaultStage: '7',
      allowedRuns: [3],
      defaultRuns: 3,
      stages: {
        '1': { parts: 16, normal: 0.3283, double: 0.6566, triggerRate: 0.31, pmf: [0.6900, 0.2917, 0.0183, 0.0000] },
        '2': { parts: 17, normal: 0.3389, double: 0.6778, triggerRate: 0.32, pmf: [0.6800, 0.3011, 0.0189, 0.0000] },
        '3': { parts: 25, normal: 0.5130, double: 1.0260, triggerRate: 0.42, pmf: [0.5800, 0.3270, 0.0930, 0.0000] },
        '4': { parts: 26, normal: 0.5340, double: 1.0680, triggerRate: 0.43, pmf: [0.5700, 0.3260, 0.1040, 0.0000] },
        '5': { parts: 27, normal: 0.5533, double: 1.1067, triggerRate: 0.44, pmf: [0.5600, 0.3267, 0.1133, 0.0000] },
        '6': { parts: 35, normal: 0.7167, double: 1.4367, triggerRate: 0.56, pmf: [0.4400, 0.4090, 0.1454, 0.0056] },
        '7': { parts: 37, normal: 0.7600, double: 1.5200, triggerRate: 0.58, pmf: [0.4200, 0.4066, 0.1676, 0.0058] }
      }
    },
    global_v2: {
      id: 'global_v2',
      name: '国际服新版',
      fullName: 'NIKKE 国际服新版本（克拉肯强化）',
      shortTag: '国际',
      description: '1~9 阶段独立上调（7/8/9阶 45/47/50 零件），支持同步器 400/600 级解锁 4~5 次/日',
      maxStage: 9,
      defaultStage: '9',
      allowedRuns: [3, 4, 5],
      defaultRuns: 4,
      stages: {
        '1': { parts: 20, normal: 0.4025, double: 0.8050, triggerRate: 0.38, pmf: [0.6200, 0.3575, 0.0225, 0.0000] },
        '2': { parts: 21, normal: 0.4130, double: 0.8260, triggerRate: 0.39, pmf: [0.6100, 0.3670, 0.0230, 0.0000] },
        '3': { parts: 28, normal: 0.5980, double: 1.1960, triggerRate: 0.49, pmf: [0.5100, 0.3820, 0.1080, 0.0000] },
        '4': { parts: 29, normal: 0.6150, double: 1.2300, triggerRate: 0.50, pmf: [0.5000, 0.3850, 0.1150, 0.0000] },
        '5': { parts: 30, normal: 0.6350, double: 1.2700, triggerRate: 0.51, pmf: [0.4900, 0.3850, 0.1250, 0.0000] },
        '6': { parts: 42, normal: 0.8116, double: 1.6232, triggerRate: 0.62, pmf: [0.3800, 0.4346, 0.1792, 0.0062] },
        '7': { parts: 45, normal: 0.8509, double: 1.7018, triggerRate: 0.65, pmf: [0.3500, 0.4556, 0.1879, 0.0065] },
        '8': { parts: 47, normal: 0.8771, double: 1.7542, triggerRate: 0.67, pmf: [0.3300, 0.4696, 0.1937, 0.0067] },
        '9': { parts: 50, normal: 0.9032, double: 1.8064, triggerRate: 0.69, pmf: [0.3100, 0.4837, 0.1994, 0.0069] }
      }
    }
  };

  NMT.RUN_COUNT_LABELS = {
    3: '3 次/日（基础）',
    4: '4 次/日（同步器 400+）',
    5: '5 次/日（同步器 600+）'
  };

  // Legacy aliases kept for compatibility
  NMT.STAGE_EXPECTATIONS = NMT.RULE_PROFILES.cn_classic.stages;
  NMT.STAGE_PARTS = Object.fromEntries(
    Object.entries(NMT.RULE_PROFILES.cn_classic.stages).map(([k, v]) => [k, v.parts])
  );

  NMT.MONTH_NAMES = [
    '1月', '2月', '3月', '4月', '5月', '6月',
    '7月', '8月', '9月', '10月', '11月', '12月'
  ];

  NMT.DEFAULT_DOUBLE_SCHEDULE = {
    autoEnabled: true,
    weekdays: [6, 0], // 0=周日, 1=周一 ... 6=周六
    ranges: [],       // [{ id, name, start, end }]
    extraDates: [],   // ['YYYY-MM-DD'] manually included single dates
    excludedDates: [] // ['YYYY-MM-DD'] manually excluded dates overriding weekday rule
  };

  NMT.DEFAULT_SETTINGS = {
    ruleProfile: 'cn_classic',
    dailyRuns: 3,
    doubleDays: 7,
    normalDays: 23,
    stageType: '7',
    plannerTarget: 50,
    plannerStock: 0,
    plannerIncludeParts: true,
    doubleSchedule: NMT.DEFAULT_DOUBLE_SCHEDULE
  };

  NMT.DEFAULT_EXPECTATIONS = {
    daily: 2.28,
    monthly: 84.36
  };

  // NIKKE-Flavored Luck Tiers based on Z-Score Cumulative Percentile
  NMT.LUCK_TIERS = [
    {
      minPct: 95,
      id: 'pilgrim',
      badge: 'SSR 朝圣者体质',
      enTag: 'PILGRIM BLESSING · TOP 5%',
      tone: 'positive',
      quote: '方舟概率学奇迹！克拉肯见你都要连夜扛着触手逃跑。'
    },
    {
      minPct: 80,
      id: 'burst',
      badge: '全爆裂欧皇',
      enTag: 'FULL BURST LUCKY · TOP 20%',
      tone: 'positive',
      quote: '刀刀暴击、石头连爆，超载词条自由就在眼前。'
    },
    {
      minPct: 60,
      id: 'above',
      badge: '微欧先锋',
      enTag: 'ABOVE NOMINAL',
      tone: 'positive',
      quote: '稳稳跑赢理论均值，保持这个手气继续推进！'
    },
    {
      minPct: 40,
      id: 'nominal',
      badge: '方舟标准打工人',
      enTag: 'NOMINAL YIELD',
      tone: 'gold',
      quote: '严格遵循大数定律，不悲不喜，稳定积蓄战力。'
    },
    {
      minPct: 20,
      id: 'charity',
      badge: '克拉肯的慈善家',
      enTag: 'BELOW NOMINAL',
      tone: 'negative',
      quote: '零件是此刻最温暖的慰藉，明天换个顺手时段再打。'
    },
    {
      minPct: 0,
      id: 'cursed',
      badge: '纯血非酋预警',
      enTag: 'CRITICAL RNG DEFICIT · BOTTOM 20%',
      tone: 'negative',
      quote: '建议立刻去前哨基地洗脸，或者把这笔账算在舒恩头上。'
    }
  ];
})(window.NMT = window.NMT || {});
