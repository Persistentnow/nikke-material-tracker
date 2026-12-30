/* ==========================================================================
   ARK Luck Forensics Lab — Z-Score Gauge, Drop Distribution, Feats & Heatmap
   ========================================================================== */
(function (NMT) {
  'use strict';

  function renderHero(report) {
    const enTag = document.getElementById('luck-en-tag');
    const title = document.getElementById('luck-rank-title');
    const quote = document.getElementById('luck-quote');
    const sampleRuns = document.getElementById('luck-sample-runs');
    const zEl = document.getElementById('luck-zscore');
    const winEl = document.getElementById('luck-winrate');
    const pctEl = document.getElementById('luck-percentile');
    const fill = document.getElementById('luck-gauge-fill');
    const needle = document.getElementById('luck-gauge-needle');
    const mathEl = document.getElementById('luck-math-summary');
    const demoBtn = document.getElementById('btn-lab-load-demo');

    if (demoBtn) demoBtn.classList.toggle('hidden', report.days > 0);

    if (enTag) {
      enTag.textContent = report.tier.enTag;
      enTag.className = `luck-en-tag ${report.tier.tone}`;
    }
    if (title) {
      title.textContent = report.tier.badge;
      title.className = `luck-rank-title ${report.tier.tone}`;
    }
    if (quote) quote.textContent = report.tier.quote;

    if (sampleRuns) sampleRuns.textContent = String(report.totalRuns);
    if (zEl) {
      const sign = report.zScore > 0 ? '+' : '';
      zEl.textContent = `${sign}${report.zScore.toFixed(2)}σ`;
      zEl.className = `mono ${report.days === 0 ? '' : (report.zScore >= 0 ? 'text-positive' : 'text-negative')}`;
    }
    if (winEl) winEl.textContent = report.days > 0 ? `${report.overExpectRate.toFixed(1)}%` : '--%';

    const pct = report.days > 0 ? report.percentile : 50;
    if (pctEl) {
      pctEl.textContent = `${pct.toFixed(1)}%`;
      pctEl.className = `mono ${report.days === 0 ? '' : (pct >= 50 ? 'text-positive' : 'text-negative')}`;
    }
    if (fill) fill.style.width = `${pct}%`;
    if (needle) needle.style.left = `${pct}%`;

    if (mathEl) {
      mathEl.textContent = report.days > 0
        ? `实际 ${report.totalModules} 模组 · 理论均值 μ=${report.totalExpected.toFixed(2)} · 差值 ${NMT.utils.formatSigned(report.diff)} · 标准差 σ=${report.stdDev.toFixed(2)}`
        : '暂无记录样本，等待数据接入...';
    }
  }

  function renderDropDistribution(report) {
    const container = document.getElementById('drop-dist-list');
    const sub = document.getElementById('drop-dist-subtitle');
    if (!container) return;

    if (sub) {
      sub.textContent = report.normalRuns > 0
        ? `NORMAL RUNS // 基于 ${report.normalRuns} 次普通日单次拦截（排除双倍日失真）`
        : 'NORMAL RUNS // 需至少 1 次普通日拦截以对比官方离散概率';
    }

    container.innerHTML = '';

    if (report.normalRuns === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:26px 12px;"><p>暂无普通日拦截样本</p></div>';
      return;
    }

    const maxPct = Math.max(
      10,
      ...report.dropDistribution.map((d) => Math.max(d.actualPct, d.expectedPct))
    );

    const frag = document.createDocumentFragment();
    report.dropDistribution.forEach((d) => {
      const row = document.createElement('div');
      row.className = 'drop-dist-row';

      const actualW = Math.min(100, (d.actualPct / maxPct) * 100);
      const expectW = Math.min(100, (d.expectedPct / maxPct) * 100);
      const delta = d.actualPct - d.expectedPct;
      // For 0 drops, lower actual than expected is lucky; for >=1 drops, higher is lucky
      const isGood = d.k === 0 ? delta <= 0 : delta >= 0;
      const toneClass = Math.abs(delta) < 0.8 ? 'text-muted' : (isGood ? 'text-positive' : 'text-negative');

      row.innerHTML = `
        <div class="drop-dist-head">
          <span class="drop-dist-name">
            <span class="drop-dot k${d.k}"></span>
            <span>${d.label}</span>
          </span>
          <span class="drop-dist-nums mono">
            <strong>${d.actualCount}次</strong> (${d.actualPct.toFixed(1)}%)
            <span class="text-muted">vs 理论 ${d.expectedPct.toFixed(1)}%</span>
            <span class="${toneClass}">(${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%)</span>
          </span>
        </div>
        <div class="drop-bars">
          <div class="drop-bar-track">
            <div class="drop-bar-actual k${d.k}" style="width:${actualW.toFixed(1)}%"></div>
          </div>
          <div class="drop-bar-track theory">
            <div class="drop-bar-expected" style="width:${expectW.toFixed(1)}%"></div>
          </div>
        </div>
      `;
      frag.appendChild(row);
    });
    container.appendChild(frag);
  }

  function renderFeats(report) {
    const grid = document.getElementById('feats-grid');
    if (!grid) return;

    const feats = [
      {
        label: '当日全光头惨案',
        value: `${report.zeroDays} 天`,
        sub: report.days > 0 ? `占比 ${report.zeroDayRate.toFixed(1)}%（当日 0 模组）` : '尚未遭遇光头',
        tone: report.zeroDays > 0 ? 'negative' : 'positive'
      },
      {
        label: '单次 3+ 颗极限金光',
        value: `${report.tripleGoldCount} 次`,
        sub: '单次拦截 1% 级别超级爆发',
        tone: report.tripleGoldCount > 0 ? 'gold' : ''
      },
      {
        label: '单日最高爆发 (MVP)',
        value: report.maxModulesDay ? `${report.maxModulesDay.totalModules} 模组` : '--',
        sub: report.maxModulesDay
          ? `${report.maxModulesDay.date} (${NMT.utils.formatSigned(report.maxModulesDay.diff)})`
          : '等待记录',
        tone: 'positive'
      },
      {
        label: '历史最黑一日',
        value: report.worstDay ? NMT.utils.formatSigned(report.worstDay.diff) : '--',
        sub: report.worstDay
          ? `${report.worstDay.date}（仅 ${report.worstDay.totalModules} 模组）`
          : '等待记录',
        tone: 'negative'
      },
      {
        label: '最长连欧纪录',
        value: `${report.maxLuckyStreak} 天`,
        sub: '连续单日产出 ≥ 理论期望',
        tone: 'positive'
      },
      {
        label: '最长连非纪录',
        value: `${report.maxUnluckyStreak} 天`,
        sub: '连续单日产出 < 理论期望',
        tone: report.maxUnluckyStreak >= 3 ? 'negative' : ''
      }
    ];

    grid.innerHTML = '';
    const frag = document.createDocumentFragment();
    feats.forEach((f) => {
      const card = document.createElement('div');
      card.className = `feat-card ${f.tone}`;
      card.innerHTML = `
        <div class="feat-label"></div>
        <div class="feat-val mono"></div>
        <div class="feat-sub mono"></div>
      `;
      card.querySelector('.feat-label').textContent = f.label;
      card.querySelector('.feat-val').textContent = f.value;
      card.querySelector('.feat-sub').textContent = f.sub;
      frag.appendChild(card);
    });
    grid.appendChild(frag);
  }

  function classifyHeatmapLevel(day) {
    if (!day) return 'lv-empty';
    if (day.totalModules === 0) return 'lv-neg2';
    if (day.diff >= 1.2) return 'lv-pos2';
    if (day.diff >= 0.15) return 'lv-pos1';
    if (day.diff > -0.15) return 'lv-flat';
    if (day.diff > -1.2) return 'lv-neg1';
    return 'lv-neg2';
  }

  function renderHeatmap(report) {
    const shell = document.getElementById('luck-heatmap');
    const readout = document.getElementById('heatmap-readout');
    if (!shell) return;

    const map = new Map();
    report.dailyPoints.forEach((pt) => map.set(pt.date, pt));

    // Anchor end date to latest record or today
    const today = NMT.utils.getTodayString();
    const latest = report.dailyPoints.length > 0
      ? report.dailyPoints[report.dailyPoints.length - 1].date
      : today;
    const endDateStr = latest > today ? latest : today;
    const endParts = NMT.utils.extractDateParts(endDateStr);
    const endUTC = new Date(Date.UTC(endParts.year, endParts.month - 1, endParts.day, 12, 0, 0));

    // Align grid to Sunday end of week, spanning 52 weeks (full year GitHub-style)
    const weeks = 52;
    const dow = endUTC.getUTCDay(); // 0=Sun..6=Sat
    const daysToSunday = dow === 0 ? 0 : 7 - dow;
    const gridEnd = new Date(endUTC.getTime() + daysToSunday * 86400000);
    const gridStart = new Date(gridEnd.getTime() - (weeks * 7 - 1) * 86400000);

    shell.innerHTML = '';

    // Weekday left rail
    const rail = document.createElement('div');
    rail.className = 'hm-weekdays mono';
    ['一', '', '三', '', '五', '', '日'].forEach((lbl) => {
      const s = document.createElement('span');
      s.textContent = lbl;
      rail.appendChild(s);
    });

    const columnsWrap = document.createElement('div');
    columnsWrap.className = 'hm-columns';

    let lastMonth = -1;
    for (let w = 0; w < weeks; w++) {
      const col = document.createElement('div');
      col.className = 'hm-week-col';

      const weekFirstDate = new Date(gridStart.getTime() + w * 7 * 86400000);
      const mNum = weekFirstDate.getUTCMonth() + 1;
      const monthTag = document.createElement('div');
      monthTag.className = 'hm-month-tag mono';
      if (mNum !== lastMonth) {
        monthTag.textContent = `${mNum}月`;
        lastMonth = mNum;
      }
      col.appendChild(monthTag);

      for (let d = 0; d < 7; d++) {
        const dt = new Date(gridStart.getTime() + (w * 7 + d) * 86400000);
        const dateStr = NMT.utils.formatUTCDate(dt);
        const info = map.get(dateStr);

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `hm-cell ${classifyHeatmapLevel(info)}`;
        if (dateStr > endDateStr) {
          cell.classList.add('is-future');
          cell.disabled = true;
        }
        cell.setAttribute('aria-label', info
          ? `${dateStr} 模组 ${info.totalModules} 差值 ${NMT.utils.formatSigned(info.diff)}`
          : `${dateStr} 无记录`
        );

        const showInfo = () => {
          if (!readout) return;
          if (!info) {
            readout.textContent = `${dateStr} · 当日暂无异常拦截记录`;
          } else {
            const burst = info.isDouble ? ' · [FULL BURST 2X]' : '';
            readout.textContent = `${info.date} · 阶段 ${info.stageDisplay} · 模组 ${info.totalModules} / 期望 ${info.expected.toFixed(2)} · 欧非差值 ${NMT.utils.formatSigned(info.diff)} · 零件 ${info.parts}${burst}`;
          }
        };

        cell.addEventListener('mouseenter', showInfo);
        cell.addEventListener('focus', showInfo);
        cell.addEventListener('click', showInfo);

        col.appendChild(cell);
      }

      columnsWrap.appendChild(col);
    }

    shell.append(rail, columnsWrap);
  }

  function render() {
    const report = NMT.calc.computeLuckReport(NMT.store.state.records);
    renderHero(report);
    renderDropDistribution(report);
    renderFeats(report);
    renderHeatmap(report);
    if (NMT.planner && typeof NMT.planner.render === 'function') {
      NMT.planner.render();
    }
    return report;
  }

  NMT.luck = {
    render
  };
})(window.NMT = window.NMT || {});
