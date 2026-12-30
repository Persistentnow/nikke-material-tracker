/* ==========================================================================
   Pure Calculation & Probability Forensics Engine (V1/V2/V3/V4 Compatible)
   ========================================================================== */
(function (NMT) {
  'use strict';

  function getRuleProfile(profileId) {
    return NMT.RULE_PROFILES[profileId] || NMT.RULE_PROFILES.cn_classic;
  }

  function getStageConfig(stage, profileId = 'cn_classic') {
    const profile = getRuleProfile(profileId);
    const s = String(stage);
    if (profile.stages[s]) return profile.stages[s];
    // Fallback if legacy record has stage 8/9 under cn_classic -> use maxStage
    const maxKey = String(profile.maxStage);
    return profile.stages[maxKey] || profile.stages['7'];
  }

  function getStageParts(stage, profileId = 'cn_classic') {
    return getStageConfig(stage, profileId).parts;
  }

  function getStageExpectation(stage, isDouble, profileId = 'cn_classic') {
    const cfg = getStageConfig(stage, profileId);
    return isDouble ? cfg.double : cfg.normal;
  }

  /**
   * Normalize any stored record (V1/V2/V3/V4) into an array of runs:
   * [{ m, stage, parts (base pre-double), finalParts }]
   */
  function getRecordRuns(record) {
    const isDouble = Boolean(record.isDouble);
    const div = isDouble ? 2 : 1;

    if (Array.isArray(record.runs) && record.runs.length > 0) {
      return record.runs.map((run) => {
        const finalParts = Number(run.parts) || 0;
        return {
          m: Math.max(0, Number(run.m) || 0),
          stage: String(run.stage || '7'),
          parts: finalParts,
          baseParts: Math.round(finalParts / div)
        };
      });
    }

    // Legacy 3-run record (V1/V2/V3)
    const fallbackStage = String(record.stage && record.stage !== 'mixed' ? record.stage : '7');
    const s1 = String(record.stage1 || fallbackStage);
    const s2 = String(record.stage2 || fallbackStage);
    const s3 = String(record.stage3 || fallbackStage);

    const totalParts = Number(record.parts) || 0;
    const avgParts = Math.round(totalParts / 3);
    const p1 = record.parts1 !== undefined ? Number(record.parts1) : avgParts;
    const p2 = record.parts2 !== undefined ? Number(record.parts2) : avgParts;
    const p3 = record.parts3 !== undefined ? Number(record.parts3) : Math.max(0, totalParts - p1 - p2);

    return [
      { m: Number(record.m1) || 0, stage: s1, parts: p1, baseParts: Math.round(p1 / div) },
      { m: Number(record.m2) || 0, stage: s2, parts: p2, baseParts: Math.round(p2 / div) },
      { m: Number(record.m3) || 0, stage: s3, parts: p3, baseParts: Math.round(p3 / div) }
    ];
  }

  /**
   * Compute expected modules for a record, always prioritizing snapshotted stageExpectation.
   */
  function getRecordExpectation(record, fallbackDaily = 2.28) {
    if (
      record.stageExpectation !== undefined &&
      record.stageExpectation !== null &&
      !Number.isNaN(Number(record.stageExpectation))
    ) {
      return Number(record.stageExpectation);
    }

    const profileId = record.ruleProfile || 'cn_classic';
    const runs = getRecordRuns(record);
    if (runs.length > 0) {
      return runs.reduce((sum, run) => sum + getStageExpectation(run.stage, record.isDouble, profileId), 0);
    }
    return fallbackDaily;
  }

  /**
   * Build a canonical V4 MaterialRecord from dynamic `runs` array (or legacy m1/m2/m3).
   * Note: input `run.parts` are BASE (pre-double) parts; stored `parts` are final (post-double)
   * for 100% backward compatibility with V1/V2/V3 records.
   */
  function buildRecord(raw, existingId = null) {
    const profileId = raw.ruleProfile || (NMT.store ? NMT.store.state.settings.ruleProfile : 'cn_classic');
    const isDouble = Boolean(raw.isDouble);
    const mult = isDouble ? 2 : 1;

    let rawRuns;
    if (Array.isArray(raw.runs) && raw.runs.length > 0) {
      rawRuns = raw.runs.map((r) => ({
        m: Math.max(0, Number(r.m) || 0),
        stage: String(r.stage || getRuleProfile(profileId).defaultStage),
        baseParts: Math.max(0, Number(r.parts) || 0)
      }));
    } else {
      rawRuns = [
        { m: Math.max(0, Number(raw.m1) || 0), stage: String(raw.stage1 || '7'), baseParts: Math.max(0, Number(raw.parts1) || 0) },
        { m: Math.max(0, Number(raw.m2) || 0), stage: String(raw.stage2 || '7'), baseParts: Math.max(0, Number(raw.parts2) || 0) },
        { m: Math.max(0, Number(raw.m3) || 0), stage: String(raw.stage3 || '7'), baseParts: Math.max(0, Number(raw.parts3) || 0) }
      ];
    }

    const storedRuns = rawRuns.map((r) => ({
      m: r.m,
      stage: r.stage,
      parts: r.baseParts * mult
    }));

    const totalModules = storedRuns.reduce((acc, r) => acc + r.m, 0);
    const totalParts = storedRuns.reduce((acc, r) => acc + r.parts, 0);
    const partsToModNum = totalParts / 100;
    const partsToMod = partsToModNum.toFixed(2);
    const totalProduction = (totalModules + partsToModNum).toFixed(2);

    const uniqueStages = new Set(storedRuns.map((r) => r.stage));
    const mainStage = uniqueStages.size === 1 ? storedRuns[0].stage : 'mixed';

    const stageExpectation = Number(
      storedRuns
        .reduce((acc, r) => acc + getStageExpectation(r.stage, isDouble, profileId), 0)
        .toFixed(4)
    );
    const diff = (totalModules - stageExpectation).toFixed(2);

    // Populate legacy fields for first 3 runs so old tools/exports never break
    const r0 = storedRuns[0] || { m: 0, stage: '7', parts: 0 };
    const r1 = storedRuns[1] || { m: 0, stage: '7', parts: 0 };
    const r2 = storedRuns[2] || { m: 0, stage: '7', parts: 0 };

    return {
      id: existingId !== null ? existingId : Date.now() + Math.random(),
      date: raw.date,
      ruleProfile: profileId,
      runCount: storedRuns.length,
      runs: storedRuns,
      m1: r0.m,
      m2: r1.m,
      m3: r2.m,
      stage1: r0.stage,
      stage2: r1.stage,
      stage3: r2.stage,
      parts1: r0.parts,
      parts2: r1.parts,
      parts3: r2.parts,
      parts: totalParts,
      stage: mainStage,
      isDouble,
      totalModules,
      partsToMod,
      totalProduction,
      diff,
      stageExpectation
    };
  }

  function getRecordDisplayMetrics(record) {
    const runs = getRecordRuns(record);
    const totalModules = runs.reduce((acc, r) => acc + r.m, 0);
    const parts = Number(record.parts) !== undefined && !Number.isNaN(Number(record.parts))
      ? Number(record.parts)
      : runs.reduce((acc, r) => acc + r.parts, 0);
    const partsToMod = parts / 100;
    const totalProduction = totalModules + partsToMod;
    const expected = getRecordExpectation(record);
    const diff = totalModules - expected;

    const stages = runs.map((r) => r.stage);
    const uniqueStages = new Set(stages);
    const stageDisplay = runs.length <= 3
      ? stages.join('/')
      : uniqueStages.size === 1
        ? `${stages[0]}阶×${runs.length}`
        : stages.join('/');

    const modulesBreakdown = runs.map((r) => r.m).join(' + ');
    const profile = getRuleProfile(record.ruleProfile || 'cn_classic');

    return {
      runs,
      runCount: runs.length,
      totalModules,
      parts,
      partsToMod,
      totalProduction,
      expected,
      diff,
      stageDisplay,
      modulesBreakdown,
      profileId: profile.id,
      profileShortTag: profile.shortTag
    };
  }

  // -------------------- Standard Normal CDF (Abramowitz & Stegun) --------------------
  function normalCDF(z) {
    if (z < -8) return 0;
    if (z > 8) return 1;
    const sign = z < 0 ? -1 : 1;
    const x = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * x);
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const erf = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-x * x);
    return 0.5 * (1 + sign * erf);
  }

  function getLuckTierByPercentile(pct) {
    for (const tier of NMT.LUCK_TIERS) {
      if (pct >= tier.minPct) return tier;
    }
    return NMT.LUCK_TIERS[NMT.LUCK_TIERS.length - 1];
  }

  /**
   * Compute single-run theoretical mean & variance from discrete PMF [P0, P1, P2, P3].
   * On Full Burst 2X days, expected drops double (independent 2x roll => mean*2, variance*2).
   */
  function getRunDistributionStats(stage, isDouble, profileId = 'cn_classic') {
    const cfg = getStageConfig(stage, profileId);
    const pmf = cfg.pmf || [0.42, 0.4066, 0.1676, 0.0058];
    let mean = 0;
    let secondMoment = 0;
    pmf.forEach((p, k) => {
      mean += k * p;
      secondMoment += k * k * p;
    });
    const variance = Math.max(0.01, secondMoment - mean * mean);
    const mult = isDouble ? 2 : 1;
    return {
      mean: getStageExpectation(stage, isDouble, profileId),
      variance: variance * mult,
      pmf
    };
  }

  /**
   * Complete RNG Forensics Report for「ARK 欧非鉴定实验室」.
   */
  function computeLuckReport(records) {
    const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
    const days = sorted.length;

    let totalRuns = 0;
    let totalModules = 0;
    let totalParts = 0;
    let totalExpected = 0;
    let totalVariance = 0;

    // Drop bucket counts on normal days (for apples-to-apples 0/1/2/3 comparison)
    let normalRuns = 0;
    const actualBuckets = [0, 0, 0, 0]; // 0, 1, 2, 3+
    const expectedBuckets = [0, 0, 0, 0];

    // All-runs high-roll counters
    let tripleGoldCount = 0; // single run >= 3 modules
    let zeroDays = 0; // days with 0 total modules ("全光头")
    let overExpectDays = 0;

    // Streaks
    let curLuckyStreak = 0;
    let maxLuckyStreak = 0;
    let curUnluckyStreak = 0;
    let maxUnluckyStreak = 0;

    // Extremes
    let bestDay = null;
    let worstDay = null;
    let maxModulesDay = null;

    const dailyPoints = [];

    sorted.forEach((rec) => {
      const m = getRecordDisplayMetrics(rec);
      const profileId = rec.ruleProfile || 'cn_classic';

      totalRuns += m.runCount;
      totalModules += m.totalModules;
      totalParts += m.parts;
      totalExpected += m.expected;

      m.runs.forEach((run) => {
        const dist = getRunDistributionStats(run.stage, rec.isDouble, profileId);
        totalVariance += dist.variance;

        if (run.m >= 3) tripleGoldCount += 1;

        if (!rec.isDouble) {
          normalRuns += 1;
          const bIdx = Math.min(3, Math.max(0, run.m));
          actualBuckets[bIdx] += 1;
          for (let k = 0; k < 4; k++) {
            expectedBuckets[k] += dist.pmf[k] || 0;
          }
        }
      });

      if (m.totalModules === 0) zeroDays += 1;

      if (m.diff >= 0) {
        overExpectDays += 1;
        curLuckyStreak += 1;
        curUnluckyStreak = 0;
        if (curLuckyStreak > maxLuckyStreak) maxLuckyStreak = curLuckyStreak;
      } else {
        curUnluckyStreak += 1;
        curLuckyStreak = 0;
        if (curUnluckyStreak > maxUnluckyStreak) maxUnluckyStreak = curUnluckyStreak;
      }

      const dayObj = {
        date: rec.date,
        totalModules: m.totalModules,
        expected: m.expected,
        diff: m.diff,
        stageDisplay: m.stageDisplay,
        isDouble: Boolean(rec.isDouble),
        parts: m.parts,
        runCount: m.runCount
      };
      dailyPoints.push(dayObj);

      if (!bestDay || dayObj.diff > bestDay.diff) bestDay = dayObj;
      if (!worstDay || dayObj.diff < worstDay.diff) worstDay = dayObj;
      if (!maxModulesDay || dayObj.totalModules > maxModulesDay.totalModules ||
         (dayObj.totalModules === maxModulesDay.totalModules && dayObj.diff > maxModulesDay.diff)) {
        maxModulesDay = dayObj;
      }
    });

    const diff = totalModules - totalExpected;
    const stdDev = Math.sqrt(Math.max(totalVariance, 0.0001));
    const zScore = days > 0 ? diff / stdDev : 0;
    const percentile = days > 0 ? Math.min(99.9, Math.max(0.1, normalCDF(zScore) * 100)) : 50;
    const tier = days > 0 ? getLuckTierByPercentile(percentile) : {
      id: 'empty',
      badge: '等待数据接入',
      enTag: 'AWAITING TELEMETRY',
      tone: '',
      quote: '录入至少 1 天异常拦截记录后，系统将启动概率论欧非鉴定。'
    };

    const dropDistribution = [0, 1, 2, 3].map((k) => {
      const labels = ['0 颗（光头）', '1 颗模组', '2 颗（双黄）', '3+ 颗（极限金光）'];
      const actualCount = actualBuckets[k];
      const expectedCount = expectedBuckets[k];
      const actualPct = normalRuns > 0 ? (actualCount / normalRuns) * 100 : 0;
      const expectedPct = normalRuns > 0 ? (expectedCount / normalRuns) * 100 : 0;
      return {
        k,
        label: labels[k],
        actualCount,
        expectedCount,
        actualPct,
        expectedPct
      };
    });

    return {
      days,
      totalRuns,
      normalRuns,
      totalModules,
      totalParts,
      totalProduction: totalModules + totalParts / 100,
      totalExpected,
      diff,
      stdDev,
      zScore,
      percentile,
      tier,
      overExpectDays,
      overExpectRate: days > 0 ? (overExpectDays / days) * 100 : 0,
      zeroDays,
      zeroDayRate: days > 0 ? (zeroDays / days) * 100 : 0,
      tripleGoldCount,
      maxLuckyStreak,
      maxUnluckyStreak,
      bestDay,
      worstDay,
      maxModulesDay,
      dropDistribution,
      dailyPoints
    };
  }

  function computeSummary(records) {
    let totalModules = 0;
    let totalParts = 0;
    let totalExpected = 0;
    let totalProduction = 0;

    records.forEach((r) => {
      const m = getRecordDisplayMetrics(r);
      totalModules += m.totalModules;
      totalParts += m.parts;
      totalExpected += m.expected;
      totalProduction += m.totalProduction;
    });

    const days = records.length;
    const diff = totalModules - totalExpected;
    const avgModules = days > 0 ? totalModules / days : 0;
    const avgExpected = days > 0 ? totalExpected / days : 0;
    const avgProduction = days > 0 ? totalProduction / days : 0;
    const yieldRatio = totalExpected > 0 ? (totalModules / totalExpected) * 100 : 0;

    return {
      days,
      totalModules,
      totalParts,
      totalExpected,
      totalProduction,
      diff,
      avgModules,
      avgExpected,
      avgProduction,
      yieldRatio,
      luckStatus: getLuckStatus(diff, days)
    };
  }

  function getLuckStatus(diff, days) {
    if (days === 0) return { label: '待记录', tone: '' };
    const perDay = diff / days;
    if (perDay >= 0.45) return { label: '欧皇附体', tone: 'positive' };
    if (perDay >= 0.1) return { label: '略高于期望', tone: 'positive' };
    if (perDay > -0.1) return { label: '符合期望', tone: 'gold' };
    if (perDay > -0.45) return { label: '略低于期望', tone: 'negative' };
    return { label: '非酋预警', tone: 'negative' };
  }

  function computeMonthlyGroups(records) {
    const groups = {};

    records.forEach((r) => {
      const parts = NMT.utils.extractDateParts(r.date);
      if (!parts) return;
      const key = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
      if (!groups[key]) {
        const daysInMonth = new Date(parts.year, parts.month, 0).getDate();
        groups[key] = {
          key,
          year: parts.year,
          month: parts.month,
          monthLabel: `${parts.year}年 ${NMT.MONTH_NAMES[parts.month - 1]}`,
          daysInMonth,
          days: 0,
          totalModules: 0,
          totalParts: 0,
          totalProduction: 0,
          totalExpected: 0,
          records: []
        };
      }
      const m = getRecordDisplayMetrics(r);
      const g = groups[key];
      g.days += 1;
      g.totalModules += m.totalModules;
      g.totalParts += m.parts;
      g.totalProduction += m.totalProduction;
      g.totalExpected += m.expected;
      g.records.push(r);
    });

    return Object.values(groups)
      .sort((a, b) => (a.key < b.key ? 1 : -1))
      .map((g) => ({
        ...g,
        diff: g.totalModules - g.totalExpected,
        avgDailyModules: g.days > 0 ? g.totalModules / g.days : 0,
        avgDailyProduction: g.days > 0 ? g.totalProduction / g.days : 0,
        coveragePct: Math.min(100, Math.round((g.days / g.daysInMonth) * 100))
      }));
  }

  function computeSmartMonthlyExpectation(stage, normalDays, doubleDays, profileId = 'cn_classic', dailyRuns = 3) {
    const s = String(stage || '7');
    const runs = Math.max(1, Number(dailyRuns) || 3);
    const normalDaily = getStageExpectation(s, false, profileId) * runs;
    const doubleDaily = getStageExpectation(s, true, profileId) * runs;
    const normalPartsDaily = (getStageParts(s, profileId) * runs) / 100;
    const doublePartsDaily = (getStageParts(s, profileId) * 2 * runs) / 100;
    const normalTotal = normalDaily * normalDays;
    const doubleTotal = doubleDaily * doubleDays;
    const monthlyPartsMod = normalPartsDaily * normalDays + doublePartsDaily * doubleDays;
    return {
      normalDaily,
      doubleDaily,
      normalTotal,
      doubleTotal,
      monthlyTotal: normalTotal + doubleTotal,
      monthlyTotalWithParts: normalTotal + doubleTotal + monthlyPartsMod
    };
  }

  /**
   * Generate realistic 21-day demo data matching the active rule profile & daily runs!
   */
  function generateDemoRecords(profileId = 'cn_classic', dailyRuns = 3) {
    const today = NMT.utils.getTodayString();
    const profile = getRuleProfile(profileId);
    const topStage = String(profile.maxStage);
    const midStage = String(Math.max(5, profile.maxStage - 1));
    const runs = profile.allowedRuns.includes(dailyRuns) ? dailyRuns : profile.defaultRuns;

    const seeds = [
      { m: [1, 0, 1, 1, 0], s: topStage, d: false },
      { m: [0, 0, 0, 0, 0], s: topStage, d: false }, // 光头惨案
      { m: [2, 1, 0, 1, 1], s: topStage, d: false },
      { m: [0, 1, 1, 0, 1], s: midStage, d: false },
      { m: [1, 1, 1, 2, 1], s: topStage, d: false },
      { m: [2, 2, 1, 2, 1], s: topStage, d: true },
      { m: [1, 2, 1, 1, 2], s: topStage, d: true },
      { m: [0, 0, 1, 1, 0], s: midStage, d: false },
      { m: [1, 1, 0, 0, 1], s: topStage, d: false },
      { m: [3, 1, 0, 1, 1], s: topStage, d: false }, // 单次 3 颗极限金光!
      { m: [1, 1, 2, 1, 0], s: topStage, d: false },
      { m: [0, 1, 0, 0, 1], s: midStage, d: false },
      { m: [2, 1, 2, 2, 1], s: topStage, d: true },
      { m: [1, 2, 2, 1, 2], s: topStage, d: true },
      { m: [1, 0, 1, 1, 1], s: topStage, d: false },
      { m: [2, 1, 1, 0, 1], s: topStage, d: false },
      { m: [0, 1, 0, 1, 0], s: midStage, d: false },
      { m: [1, 2, 0, 1, 1], s: topStage, d: false },
      { m: [2, 0, 1, 2, 1], s: topStage, d: false },
      { m: [2, 2, 2, 1, 2], s: topStage, d: true },
      { m: [1, 1, 1, 1, 1], s: topStage, d: false }
    ];

    return seeds.map((seed, idx) => {
      const date = NMT.utils.shiftDateString(today, -(seeds.length - 1 - idx));
      const runList = [];
      for (let i = 0; i < runs; i++) {
        const st = i === 1 && seed.s === midStage ? midStage : seed.s;
        runList.push({
          m: seed.m[i] ?? 1,
          stage: st,
          parts: getStageParts(st, profileId)
        });
      }
      return buildRecord({
        date,
        ruleProfile: profileId,
        runs: runList,
        isDouble: seed.d
      });
    });
  }

  /**
   * Evaluate whether a YYYY-MM-DD date is a scheduled Full Burst 2X day.
   * Priority:
   *  1. excludedDates -> false (user explicitly marked off)
   *  2. extraDates    -> true  (user manually pinned single 2X date)
   *  3. ranges        -> true  (festival / event period match)
   *  4. weekdays      -> true  (recurring weekday rule, e.g., Sat/Sun)
   */
  function evaluateDoubleDate(dateStr, schedule) {
    const sched = schedule || (NMT.store ? NMT.store.state.settings.doubleSchedule : NMT.DEFAULT_DOUBLE_SCHEDULE);
    if (!sched || !sched.autoEnabled || !dateStr) {
      return { isDouble: false, reason: '', source: 'none' };
    }

    const parts = NMT.utils.extractDateParts(dateStr);
    if (!parts) return { isDouble: false, reason: '', source: 'none' };

    if (Array.isArray(sched.excludedDates) && sched.excludedDates.includes(dateStr)) {
      return { isDouble: false, reason: '已手动排除', source: 'excluded' };
    }

    if (Array.isArray(sched.extraDates) && sched.extraDates.includes(dateStr)) {
      return { isDouble: true, reason: '单日双倍预设', source: 'extra' };
    }

    if (Array.isArray(sched.ranges)) {
      for (const r of sched.ranges) {
        if (r && r.start && r.end && dateStr >= r.start && dateStr <= r.end) {
          return { isDouble: true, reason: r.name || '节日双倍活动', source: 'range' };
        }
      }
    }

    const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
    const dow = dt.getUTCDay(); // 0=Sun..6=Sat
    if (Array.isArray(sched.weekdays) && sched.weekdays.includes(dow)) {
      const wdNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      return { isDouble: true, reason: `常规${wdNames[dow]}双倍`, source: 'weekday' };
    }

    return { isDouble: false, reason: '', source: 'none' };
  }

  /**
   * Count scheduled double vs normal days in a given year & month (1..12).
   */
  function countMonthDoubleDays(year, month, schedule) {
    const daysInMonth = new Date(year, month, 0).getDate();
    let doubleDays = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (evaluateDoubleDate(dateStr, schedule).isDouble) {
        doubleDays++;
      }
    }
    return {
      daysInMonth,
      doubleDays,
      normalDays: daysInMonth - doubleDays
    };
  }

  NMT.calc = {
    getRuleProfile,
    getStageConfig,
    getStageParts,
    getStageExpectation,
    getRecordRuns,
    getRecordExpectation,
    buildRecord,
    getRecordDisplayMetrics,
    normalCDF,
    getLuckTierByPercentile,
    getRunDistributionStats,
    computeLuckReport,
    computeSummary,
    getLuckStatus,
    computeMonthlyGroups,
    computeSmartMonthlyExpectation,
    evaluateDoubleDate,
    countMonthDoubleDays,
    generateDemoRecords
  };
})(window.NMT = window.NMT || {});
