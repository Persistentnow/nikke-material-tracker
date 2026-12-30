/* ==========================================================================
   Overload Rock Countdown Planner & Stage/Version Upgrade Yield Simulator
   ========================================================================== */
(function (NMT) {
  'use strict';

  function init() {
    const targetEl = document.getElementById('planner-target');
    const stockEl = document.getElementById('planner-stock');
    const partsEl = document.getElementById('planner-include-parts');

    const syncFromStore = () => {
      const s = NMT.store.state.settings;
      if (targetEl) targetEl.value = String(s.plannerTarget ?? 50);
      if (stockEl) stockEl.value = String(s.plannerStock ?? 0);
      if (partsEl) partsEl.checked = Boolean(s.plannerIncludeParts ?? true);
    };

    const onChange = () => {
      NMT.store.state.settings.plannerTarget = Math.max(1, NMT.utils.clampInt(targetEl?.value, 1));
      NMT.store.state.settings.plannerStock = Math.max(0, NMT.utils.clampInt(stockEl?.value, 0));
      NMT.store.state.settings.plannerIncludeParts = Boolean(partsEl?.checked);
      NMT.store.save();
      renderCountdown();
    };

    syncFromStore();
    targetEl?.addEventListener('input', onChange);
    stockEl?.addEventListener('input', onChange);
    partsEl?.addEventListener('change', onChange);
  }

  function renderCountdown() {
    const box = document.getElementById('planner-results');
    if (!box) return;

    const { records, settings } = NMT.store.state;
    const target = Math.max(1, Number(settings.plannerTarget) || 50);
    const stock = Math.max(0, Number(settings.plannerStock) || 0);
    const includeParts = Boolean(settings.plannerIncludeParts);
    const remaining = Math.max(0, target - stock);
    const progressPct = Math.min(100, Math.round((stock / target) * 100));

    // 1. Theoretical daily average under active rule profile (including monthly Full Burst ratio)
    const totalDays = Math.max(1, (settings.normalDays || 23) + (settings.doubleDays || 7));
    const smart = NMT.calc.computeSmartMonthlyExpectation(
      settings.stageType,
      settings.normalDays || 23,
      settings.doubleDays || 7,
      settings.ruleProfile,
      settings.dailyRuns
    );
    const theoryDaily = (includeParts ? smart.monthlyTotalWithParts : smart.monthlyTotal) / totalDays;

    // 2. Actual recent 30-day daily average
    const cutoff30 = NMT.utils.shiftDateString(NMT.utils.getTodayString(), -29);
    const recent = records.filter((r) => r.date >= cutoff30);
    const sample = recent.length >= 3 ? recent : records;
    let actualDaily = 0;
    if (sample.length > 0) {
      const sum = sample.reduce((acc, r) => {
        const m = NMT.calc.getRecordDisplayMetrics(r);
        return acc + (includeParts ? m.totalProduction : m.totalModules);
      }, 0);
      actualDaily = sum / sample.length;
    }

    const theoryDays = remaining === 0 ? 0 : Math.ceil(remaining / Math.max(0.01, theoryDaily));
    const theoryDate = NMT.utils.shiftDateString(NMT.utils.getTodayString(), theoryDays);

    const actualDays = actualDaily > 0
      ? (remaining === 0 ? 0 : Math.ceil(remaining / actualDaily))
      : null;
    const actualDate = actualDays !== null
      ? NMT.utils.shiftDateString(NMT.utils.getTodayString(), actualDays)
      : '--';

    // Overload gear budget reference: 1 T9M upgrade = 1 rock; full 4-piece overload = 4 rocks + rerolls
    const fullSets = Math.floor(target / 4);
    const rerollBudget = Math.max(0, target - 4);

    box.innerHTML = `
      <div class="planner-progress-row">
        <span>备战进度 <strong class="mono">${stock} / ${target}</strong> 颗（还差 <strong class="mono text-accent">${remaining}</strong> 颗）</span>
        <span class="mono text-cyan">${progressPct}%</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${progressPct}%"></div>
      </div>

      <div class="planner-eta-grid">
        <div class="planner-eta-card">
          <div class="planner-eta-label">按当前规则理论预估</div>
          <div class="planner-eta-days mono">${remaining === 0 ? '已达成' : `${theoryDays} 天`}</div>
          <div class="planner-eta-meta mono">日均 ${theoryDaily.toFixed(2)} · 预计 ${theoryDate}</div>
        </div>
        <div class="planner-eta-card">
          <div class="planner-eta-label">按个人实测效率预估</div>
          <div class="planner-eta-days mono text-cyan">${actualDays !== null ? (remaining === 0 ? '已达成' : `${actualDays} 天`) : '样本不足'}</div>
          <div class="planner-eta-meta mono">${actualDays !== null ? `实测 ${actualDaily.toFixed(2)}/日 · 预计 ${actualDate}` : '记录后自动测算'}</div>
        </div>
      </div>

      <div class="planner-budget-note">
        目标 ${target} 颗 ≈ 可完成 <strong>${fullSets} 套</strong> 满身超载（4件/套），或 1 套超载后剩余 <strong>${rerollBudget} 次</strong> 词条洗练预算。
      </div>
    `;
  }

  function renderUpgradeSimulator() {
    const container = document.getElementById('upgrade-simulator');
    if (!container) return;

    const { settings } = NMT.store.state;
    const norm = settings.normalDays || 23;
    const dbl = settings.doubleDays || 7;
    const curProfile = settings.ruleProfile;
    const curStage = String(settings.stageType);
    const curRuns = settings.dailyRuns || 3;

    const curBase = NMT.calc.computeSmartMonthlyExpectation(curStage, norm, dbl, curProfile, curRuns);

    const scenarios = [
      { label: '国服 5阶 · 3次', profile: 'cn_classic', stage: '5', runs: 3 },
      { label: '国服 6阶 · 3次', profile: 'cn_classic', stage: '6', runs: 3 },
      { label: '国服 7阶 · 3次', profile: 'cn_classic', stage: '7', runs: 3 },
      { label: '国际新版 7阶 · 3次', profile: 'global_v2', stage: '7', runs: 3 },
      { label: '国际新版 8阶 · 4次 (400级)', profile: 'global_v2', stage: '8', runs: 4 },
      { label: '国际新版 9阶 · 4次 (400级)', profile: 'global_v2', stage: '9', runs: 4 },
      { label: '国际新版 9阶 · 5次 (600级)', profile: 'global_v2', stage: '9', runs: 5 }
    ];

    let rowsHtml = '';
    scenarios.forEach((sc) => {
      const res = NMT.calc.computeSmartMonthlyExpectation(sc.stage, norm, dbl, sc.profile, sc.runs);
      const isCurrent = sc.profile === curProfile && sc.stage === curStage && sc.runs === curRuns;
      const deltaTotal = res.monthlyTotalWithParts - curBase.monthlyTotalWithParts;
      const deltaClass = Math.abs(deltaTotal) < 0.05 ? 'text-muted' : (deltaTotal > 0 ? 'text-positive' : 'text-negative');
      const deltaLabel = isCurrent
        ? '当前配置'
        : `${deltaTotal > 0 ? '+' : ''}${deltaTotal.toFixed(1)}/月`;

      rowsHtml += `
        <tr class="${isCurrent ? 'sim-current' : ''}">
          <td>
            <span class="sim-name">${sc.label}</span>
          </td>
          <td class="num-col">${res.monthlyTotal.toFixed(1)}</td>
          <td class="num-col text-cyan">${res.monthlyTotalWithParts.toFixed(1)}</td>
          <td class="num-col ${deltaClass}" style="font-weight:700;">${deltaLabel}</td>
        </tr>
      `;
    });

    container.innerHTML = `
      <table class="data-table sim-table">
        <thead>
          <tr>
            <th>方案（${norm}普 + ${dbl}双倍）</th>
            <th class="num-col">月期望模组</th>
            <th class="num-col">月折合总产</th>
            <th class="num-col">对比当前</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  }

  function render() {
    renderCountdown();
    renderUpgradeSimulator();
  }

  NMT.planner = {
    init,
    render
  };
})(window.NMT = window.NMT || {});
