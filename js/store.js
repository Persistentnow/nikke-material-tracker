/* ==========================================================================
   Centralized State & LocalStorage Persistence (V1/V2/V3/V4 Compatible)
   ========================================================================== */
(function (NMT) {
  'use strict';

  const state = {
    theme: NMT.THEMES.DARK,
    activeView: 'workspace', // 'workspace' | 'luck' | 'history'
    records: [],
    expectations: { ...NMT.DEFAULT_EXPECTATIONS },
    settings: { ...NMT.DEFAULT_SETTINGS },
    statsView: 'daily', // 'daily' | 'monthly'
    entryMode: 'single', // 'single' | 'batch'
    chartTab: 'trend', // 'trend' | 'luckCurve' | 'monthly' | 'insights'
    insightLens: 'burst', // 'burst' | 'weekday' | 'slot'
    chartRange: 'all', // 'all' | '30' | '7'
    sortBy: 'date', // 'date' | 'diff'
    filters: {
      startDate: '',
      endDate: '',
      stage: '',
      ruleProfile: '',
      search: ''
    },
    pagination: {
      page: 1,
      pageSize: 15
    },
    editingId: null,
    selectedIds: new Set(),
    undoBatches: []
  };

  function safeParse(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      console.warn(`Failed to parse localStorage key "${key}":`, e);
      return fallback;
    }
  }

  function load() {
    const savedTheme = localStorage.getItem(NMT.STORAGE_KEYS.THEME);
    if (savedTheme && Object.values(NMT.THEMES).includes(savedTheme)) {
      state.theme = savedTheme;
    }

    const savedRecords = safeParse(NMT.STORAGE_KEYS.RECORDS, []);
    state.records = Array.isArray(savedRecords) ? savedRecords : [];

    const savedExp = safeParse(NMT.STORAGE_KEYS.EXPECTATIONS, null);
    if (savedExp && typeof savedExp === 'object') {
      state.expectations = {
        daily: Number(savedExp.daily) || NMT.DEFAULT_EXPECTATIONS.daily,
        monthly: Number(savedExp.monthly) || NMT.DEFAULT_EXPECTATIONS.monthly
      };
    }

    const savedSettings = safeParse(NMT.STORAGE_KEYS.SETTINGS, null);
    if (savedSettings && typeof savedSettings === 'object') {
      const profileId = NMT.RULE_PROFILES[savedSettings.ruleProfile] ? savedSettings.ruleProfile : 'cn_classic';
      const profile = NMT.RULE_PROFILES[profileId];
      const rawRuns = Number(savedSettings.dailyRuns);
      const dailyRuns = profile.allowedRuns.includes(rawRuns) ? rawRuns : profile.defaultRuns;
      const rawStage = savedSettings.stageType ? String(savedSettings.stageType) : profile.defaultStage;
      const stageType = profile.stages[rawStage] ? rawStage : profile.defaultStage;

      const rawSched = savedSettings.doubleSchedule && typeof savedSettings.doubleSchedule === 'object'
        ? savedSettings.doubleSchedule
        : {};
      const doubleSchedule = {
        autoEnabled: rawSched.autoEnabled !== undefined ? Boolean(rawSched.autoEnabled) : NMT.DEFAULT_DOUBLE_SCHEDULE.autoEnabled,
        weekdays: Array.isArray(rawSched.weekdays) ? rawSched.weekdays.map(Number) : [...NMT.DEFAULT_DOUBLE_SCHEDULE.weekdays],
        ranges: Array.isArray(rawSched.ranges) ? rawSched.ranges : [],
        extraDates: Array.isArray(rawSched.extraDates) ? rawSched.extraDates : [],
        excludedDates: Array.isArray(rawSched.excludedDates) ? rawSched.excludedDates : []
      };

      state.settings = {
        ...NMT.DEFAULT_SETTINGS,
        ruleProfile: profileId,
        dailyRuns,
        doubleDays: savedSettings.doubleDays !== undefined ? Number(savedSettings.doubleDays) : NMT.DEFAULT_SETTINGS.doubleDays,
        normalDays: savedSettings.normalDays !== undefined ? Number(savedSettings.normalDays) : NMT.DEFAULT_SETTINGS.normalDays,
        stageType,
        plannerTarget: savedSettings.plannerTarget !== undefined ? Number(savedSettings.plannerTarget) : NMT.DEFAULT_SETTINGS.plannerTarget,
        plannerStock: savedSettings.plannerStock !== undefined ? Number(savedSettings.plannerStock) : NMT.DEFAULT_SETTINGS.plannerStock,
        plannerIncludeParts: savedSettings.plannerIncludeParts !== undefined ? Boolean(savedSettings.plannerIncludeParts) : NMT.DEFAULT_SETTINGS.plannerIncludeParts,
        doubleSchedule
      };
    } else {
      state.settings.doubleSchedule = {
        ...NMT.DEFAULT_DOUBLE_SCHEDULE,
        weekdays: [...NMT.DEFAULT_DOUBLE_SCHEDULE.weekdays],
        ranges: [],
        extraDates: [],
        excludedDates: []
      };
    }
  }

  function save() {
    try {
      localStorage.setItem(NMT.STORAGE_KEYS.RECORDS, JSON.stringify(state.records));
      localStorage.setItem(NMT.STORAGE_KEYS.EXPECTATIONS, JSON.stringify(state.expectations));
      localStorage.setItem(NMT.STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
      return true;
    } catch (e) {
      console.error('Failed to persist data:', e);
      return false;
    }
  }

  function saveTheme(theme) {
    state.theme = theme;
    try {
      localStorage.setItem(NMT.STORAGE_KEYS.THEME, theme);
    } catch (e) {
      console.warn('Theme persistence failed:', e);
    }
  }

  function getActiveRuleProfile() {
    return NMT.calc.getRuleProfile(state.settings.ruleProfile);
  }

  function setRuleProfile(profileId, customDailyRuns = null) {
    const prevProfileId = state.settings.ruleProfile;
    const profile = NMT.calc.getRuleProfile(profileId);
    const nextRuns = customDailyRuns && profile.allowedRuns.includes(Number(customDailyRuns))
      ? Number(customDailyRuns)
      : profile.allowedRuns.includes(state.settings.dailyRuns)
        ? state.settings.dailyRuns
        : profile.defaultRuns;

    const nextStage = prevProfileId !== profile.id
      ? profile.defaultStage
      : (profile.stages[state.settings.stageType] ? state.settings.stageType : profile.defaultStage);

    state.settings.ruleProfile = profile.id;
    state.settings.dailyRuns = nextRuns;
    state.settings.stageType = nextStage;

    // Update default daily/monthly expectations smoothly for reference target badge
    const smart = NMT.calc.computeSmartMonthlyExpectation(
      nextStage,
      state.settings.normalDays,
      state.settings.doubleDays,
      profile.id,
      nextRuns
    );
    state.expectations.daily = Number(smart.normalDaily.toFixed(2));
    state.expectations.monthly = Number(smart.monthlyTotal.toFixed(2));
    save();
  }

  function findByDate(dateStr) {
    return state.records.find((r) => r.date === dateStr) || null;
  }

  function findById(id) {
    return state.records.find((r) => r.id === id) || null;
  }

  function addRecords(recordsList) {
    state.records.push(...recordsList);
    save();
  }

  function updateRecord(id, updatedRecord) {
    const idx = state.records.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    state.records[idx] = { ...state.records[idx], ...updatedRecord, id };
    save();
    return true;
  }

  function deleteRecordsByIds(idsArray) {
    const idSet = new Set(idsArray);
    const removed = state.records.filter((r) => idSet.has(r.id)).map((r) => ({ ...r }));
    if (removed.length === 0) return 0;

    state.undoBatches.push(removed);
    if (state.undoBatches.length > 10) {
      state.undoBatches.shift();
    }

    state.records = state.records.filter((r) => !idSet.has(r.id));
    idsArray.forEach((id) => state.selectedIds.delete(id));
    save();
    return removed.length;
  }

  function undoLastDeletion() {
    if (state.undoBatches.length === 0) return 0;
    const batch = state.undoBatches.pop();
    let restored = 0;
    batch.forEach((rec) => {
      if (!state.records.some((r) => r.date === rec.date)) {
        state.records.push({ ...rec, id: Date.now() + Math.random() });
        restored++;
      }
    });
    if (restored > 0) save();
    return restored;
  }

  function replaceAll(records, expectations) {
    state.records = Array.isArray(records) ? records : [];
    if (expectations && typeof expectations === 'object') {
      state.expectations = {
        daily: Number(expectations.daily) || NMT.DEFAULT_EXPECTATIONS.daily,
        monthly: Number(expectations.monthly) || NMT.DEFAULT_EXPECTATIONS.monthly
      };
    }
    state.selectedIds.clear();
    state.editingId = null;
    state.pagination.page = 1;
    save();
  }

  function getFilteredAndSortedRecords() {
    const { startDate, endDate, stage, ruleProfile, search } = state.filters;
    const q = (search || '').trim().toLowerCase();

    const filtered = state.records.filter((r) => {
      if (startDate && r.date < startDate) return false;
      if (endDate && r.date > endDate) return false;

      if (ruleProfile) {
        const rp = r.ruleProfile || 'cn_classic';
        if (rp !== ruleProfile) return false;
      }

      if (stage) {
        const runs = NMT.calc.getRecordRuns(r);
        if (!runs.some((run) => String(run.stage) === stage)) {
          return false;
        }
      }

      if (q) {
        const m = NMT.calc.getRecordDisplayMetrics(r);
        const hay = `${r.date} ${m.stageDisplay} ${m.totalModules} ${m.parts} ${m.profileShortTag}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (state.sortBy === 'diff') {
        const da = NMT.calc.getRecordDisplayMetrics(a).diff;
        const db = NMT.calc.getRecordDisplayMetrics(b).diff;
        if (db !== da) return db - da;
      }
      return b.date.localeCompare(a.date);
    });
  }

  NMT.store = {
    state,
    load,
    save,
    saveTheme,
    getActiveRuleProfile,
    setRuleProfile,
    findByDate,
    findById,
    addRecords,
    updateRecord,
    deleteRecordsByIds,
    undoLastDeletion,
    replaceAll,
    getFilteredAndSortedRecords
  };
})(window.NMT = window.NMT || {});
