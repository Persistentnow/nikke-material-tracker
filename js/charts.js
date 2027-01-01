/* ==========================================================================
   Theme-Aware Tactical Analytics Engine (V3.2)
   1. 产出趋势   (trend)     — Smart High-Density Mode (>60d highlights 7d MA!)
   2. 欧非心电图 (luckCurve) — Zero-line Green/Red Cumulative RNG + ±1σ Corridor
   3. 月度收成   (monthly)   — Stacked Modules + Parts Cap vs Monthly Expected Line
   4. 玄学透视   (insights)  — 3 Lenses: Burst vs Normal / Weekday Luck / Run Slot
   ========================================================================== */
(function (NMT) {
  'use strict';

  let chartInstance = null;
  let zoomPlugin = null;

  function resolveZoomPlugin() {
    if (zoomPlugin) return zoomPlugin;
    if (typeof Chart === 'undefined') return null;

    const candidates = [
      window.zoomPlugin,
      window.ZoomPlugin,
      window.ChartZoom,
      window['chartjs-plugin-zoom'],
      window['chartjs-plugin-zoom'] && window['chartjs-plugin-zoom'].default,
      window.ChartZoom && window.ChartZoom.default
    ];

    for (const p of candidates) {
      if (p && typeof p === 'object' && p.id) {
        try { Chart.register(p); } catch (e) {}
        zoomPlugin = p;
        return zoomPlugin;
      }
    }
    return null;
  }

  function filterByRange(records, range) {
    if (range === 'all') return records;
    const days = parseInt(range, 10);
    if (!days) return records;
    // Anchor cutoff to latest record date (or today if newer) so historical imports work cleanly too
    const today = NMT.utils.getTodayString();
    let anchor = today;
    records.forEach((r) => {
      if (r.date && r.date > anchor) anchor = r.date;
    });
    const cutoff = NMT.utils.shiftDateString(anchor, -(days - 1));
    return records.filter((r) => r.date >= cutoff);
  }

  function hexToRgba(color, alpha) {
    const c = (color || '').trim();
    if (c.startsWith('#') && (c.length === 7 || c.length === 4)) {
      let r, g, b;
      if (c.length === 7) {
        r = parseInt(c.slice(1, 3), 16);
        g = parseInt(c.slice(3, 5), 16);
        b = parseInt(c.slice(5, 7), 16);
      } else {
        r = parseInt(c[1] + c[1], 16);
        g = parseInt(c[2] + c[2], 16);
        b = parseInt(c[3] + c[3], 16);
      }
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return c;
  }

  function getPalette() {
    const v = NMT.utils.getCSSVar;
    return {
      module: v('--chart-module') || '#ff6629',
      moduleFill: v('--chart-module-fill') || 'rgba(255, 102, 41, 0.14)',
      ma: v('--chart-ma') || '#22d3ee',
      expect: v('--chart-expect') || '#f5b938',
      total: v('--chart-total') || '#10e593',
      totalFill: v('--chart-total-fill') || 'rgba(16, 229, 147, 0.09)',
      cumdiff: v('--chart-cumdiff') || '#c084fc',
      pos: v('--positive') || '#10e593',
      neg: v('--negative') || '#ff4560',
      grid: v('--chart-grid') || 'rgba(255,255,255,0.055)',
      text: v('--chart-text') || '#8c96a6',
      tooltipBg: v('--chart-tooltip-bg') || '#12151a',
      tooltipBorder: v('--chart-tooltip-border') || 'rgba(255,255,255,0.16)',
      fontMono: "'JetBrains Mono', monospace",
      fontSans: "'Noto Sans SC', sans-serif"
    };
  }

  function formatSignedTick(v) {
    const n = Number(Number(v).toFixed(2));
    if (Object.is(n, -0) || n === 0) return '0';
    return n > 0 ? `+${n}` : `${n}`;
  }

  function destroyChart() {
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
  }

  function buildCommonTooltip(p) {
    return {
      backgroundColor: p.tooltipBg,
      borderColor: p.tooltipBorder,
      borderWidth: 1,
      titleColor: '#f8fafc',
      bodyColor: '#cbd5e1',
      padding: 10,
      cornerRadius: 6,
      titleFont: { family: p.fontMono, size: 12, weight: '600' },
      bodyFont: { family: p.fontMono, size: 12 }
    };
  }

  function toggleResetZoom(show) {
    const btn = document.getElementById('btn-reset-zoom');
    if (btn) btn.classList.toggle('hidden', !show);
  }

  // ==========================================================================
  // 1. 产出趋势 (Smart High-Density Mode when > 60 days)
  // ==========================================================================
  function renderTrend(ctx, records, p) {
    const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
    const labels = sorted.map((r) => r.date);
    const moduleData = sorted.map((r) => NMT.calc.getRecordDisplayMetrics(r).totalModules);
    const expectData = sorted.map((r) => Number(NMT.calc.getRecordDisplayMetrics(r).expected.toFixed(2)));
    const totalData = sorted.map((r) => Number(NMT.calc.getRecordDisplayMetrics(r).totalProduction.toFixed(2)));

    // 7-day moving average of modules & total production
    const maData = moduleData.map((_, idx) => {
      const start = Math.max(0, idx - 6);
      const slice = moduleData.slice(start, idx + 1);
      return Number((slice.reduce((acc, n) => acc + n, 0) / slice.length).toFixed(2));
    });

    const isHighDensity = labels.length > 60;
    const isDense = labels.length > 28;
    const zp = resolveZoomPlugin();

    chartInstance = new Chart(ctx, {
      type: 'line',
      plugins: zp ? [zp] : [],
      data: {
        labels,
        datasets: [
          {
            label: '7日均值 (主趋势)',
            data: maData,
            borderColor: isHighDensity ? p.module : p.ma,
            backgroundColor: isHighDensity ? hexToRgba(p.module, 0.14) : 'transparent',
            borderWidth: isHighDensity ? 2.6 : 2,
            borderDash: isHighDensity ? [] : [6, 4],
            tension: 0.36,
            fill: isHighDensity,
            pointRadius: 0,
            pointHoverRadius: 5,
            order: 1
          },
          {
            label: '当日模组',
            data: moduleData,
            borderColor: isHighDensity ? hexToRgba(p.ma, 0.32) : p.module,
            backgroundColor: isHighDensity ? 'transparent' : p.moduleFill,
            borderWidth: isHighDensity ? 1 : 2,
            tension: 0.24,
            fill: !isHighDensity,
            pointRadius: isDense ? 0 : 3.5,
            pointHoverRadius: 5,
            order: 2
          },
          {
            label: '期望产出',
            data: expectData,
            borderColor: p.expect,
            backgroundColor: 'transparent',
            borderWidth: 1.4,
            borderDash: [4, 4],
            tension: 0.2,
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            order: 3
          },
          {
            label: '折合总产出',
            data: totalData,
            borderColor: hexToRgba(p.total, isHighDensity ? 0.52 : 0.92),
            backgroundColor: 'transparent',
            borderWidth: isHighDensity ? 1.2 : 1.8,
            tension: 0.28,
            fill: false,
            pointRadius: isDense ? 0 : 2.5,
            pointHoverRadius: 5,
            hidden: isHighDensity,
            order: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 420 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'start',
            labels: {
              color: p.text,
              boxWidth: 12,
              boxHeight: 12,
              padding: 14,
              font: { family: p.fontSans, size: 12 }
            }
          },
          tooltip: buildCommonTooltip(p),
          zoom: {
            pan: { enabled: true, mode: 'x' },
            zoom: {
              wheel: { enabled: true },
              pinch: { enabled: true },
              mode: 'x',
              onZoomComplete: () => toggleResetZoom(true)
            }
          }
        },
        scales: {
          x: {
            grid: { color: p.grid },
            ticks: {
              color: p.text,
              maxRotation: 40,
              autoSkip: true,
              maxTicksLimit: 12,
              font: { family: p.fontMono, size: 11 }
            }
          },
          y: {
            beginAtZero: true,
            grid: { color: p.grid },
            ticks: { color: p.text, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '定制模组（颗）', color: p.text, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });

    return isHighDensity
      ? `大数据平滑模式（${labels.length}天）：已强化 7 日均线为主视觉、淡化每日噪点；支持滚轮缩放查看任意区间明细`
      : '提示：支持滚轮缩放与拖拽平移，点击图例可开关任意曲线';
  }

  // ==========================================================================
  // 2. 欧非心电图 (0-Axis Emerald/Crimson Cumulative RNG + ±1σ Corridor)
  // ==========================================================================
  function renderLuckCurve(ctx, records, p) {
    const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
    const labels = [];
    const cumDiffs = [];
    const dailyDeltas = [];
    const upper1Sigma = [];
    const lower1Sigma = [];
    const zScores = [];

    let cumDiff = 0;
    let cumVar = 0;

    sorted.forEach((rec) => {
      const m = NMT.calc.getRecordDisplayMetrics(rec);
      const profileId = rec.ruleProfile || 'cn_classic';
      m.runs.forEach((run) => {
        cumVar += NMT.calc.getRunDistributionStats(run.stage, rec.isDouble, profileId).variance;
      });
      cumDiff += m.diff;
      const sd = Math.sqrt(Math.max(cumVar, 0.0001));

      labels.push(rec.date);
      cumDiffs.push(Number(cumDiff.toFixed(2)));
      dailyDeltas.push(Number(m.diff.toFixed(2)));
      upper1Sigma.push(Number(sd.toFixed(2)));
      lower1Sigma.push(Number((-sd).toFixed(2)));
      zScores.push(Number((cumDiff / sd).toFixed(2)));
    });

    const zp = resolveZoomPlugin();

    // Custom plugin draws bold horizontal 0 waterline
    const zeroLinePlugin = {
      id: 'nmtZeroLine',
      beforeDatasetsDraw(chart) {
        const yScale = chart.scales.y;
        if (!yScale) return;
        const yZero = yScale.getPixelForValue(0);
        const { left, right, top, bottom } = chart.chartArea;
        if (yZero < top || yZero > bottom) return;
        const c = chart.ctx;
        c.save();
        c.strokeStyle = hexToRgba(p.text, 0.45);
        c.lineWidth = 1.4;
        c.setLineDash([5, 5]);
        c.beginPath();
        c.moveTo(left, yZero);
        c.lineTo(right, yZero);
        c.stroke();
        c.restore();
      }
    };

    const isDense = labels.length > 35;

    chartInstance = new Chart(ctx, {
      type: 'line',
      plugins: zp ? [zeroLinePlugin, zp] : [zeroLinePlugin],
      data: {
        labels,
        datasets: [
          {
            label: '+1σ 欧气阈值',
            data: upper1Sigma,
            borderColor: hexToRgba(p.text, 0.3),
            backgroundColor: 'transparent',
            borderWidth: 1.1,
            borderDash: [4, 4],
            pointRadius: 0,
            pointHoverRadius: 0,
            fill: false,
            order: 3
          },
          {
            label: '±1σ 正常波动走廊',
            data: lower1Sigma,
            borderColor: hexToRgba(p.text, 0.3),
            backgroundColor: hexToRgba(p.text, 0.065),
            borderWidth: 1.1,
            borderDash: [4, 4],
            pointRadius: 0,
            pointHoverRadius: 0,
            fill: '-1', // Shade corridor cleanly between -1σ and +1σ
            order: 4
          },
          {
            label: '累计欧非差值',
            data: cumDiffs,
            borderColor: cumDiff >= 0 ? p.pos : p.neg,
            borderWidth: 2.5,
            tension: 0.22,
            pointRadius: isDense ? 0 : 3,
            pointHoverRadius: 5,
            pointBackgroundColor: (c) => ((c.raw ?? 0) >= 0 ? p.pos : p.neg),
            segment: {
              borderColor: (seg) => {
                const avg = ((seg.p0.parsed.y ?? 0) + (seg.p1.parsed.y ?? 0)) / 2;
                return avg >= 0 ? p.pos : p.neg;
              }
            },
            fill: {
              target: 'origin',
              above: hexToRgba(p.pos, 0.16),
              below: hexToRgba(p.neg, 0.16)
            },
            order: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 420 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'start',
            labels: {
              color: p.text,
              boxWidth: 12,
              boxHeight: 12,
              padding: 14,
              filter: (item) => item.datasetIndex !== 0, // Keep legend concise
              font: { family: p.fontSans, size: 12 }
            }
          },
          tooltip: {
            ...buildCommonTooltip(p),
            filter: (item) => item.datasetIndex === 2,
            callbacks: {
              label: (item) => {
                const i = item.dataIndex;
                const cVal = cumDiffs[i];
                const dVal = dailyDeltas[i];
                const zVal = zScores[i];
                const sd = upper1Sigma[i];
                return [
                  `累计差值: ${NMT.utils.formatSigned(cVal)} 模组`,
                  `当日波动: ${NMT.utils.formatSigned(dVal)}`,
                  `当时 Z-Score: ${zVal >= 0 ? '+' : ''}${zVal.toFixed(2)}σ`,
                  `±1σ 走廊: -${sd.toFixed(2)} ~ +${sd.toFixed(2)}`
                ];
              }
            }
          },
          zoom: {
            pan: { enabled: true, mode: 'x' },
            zoom: {
              wheel: { enabled: true },
              pinch: { enabled: true },
              mode: 'x',
              onZoomComplete: () => toggleResetZoom(true)
            }
          }
        },
        scales: {
          x: {
            grid: { color: p.grid },
            ticks: {
              color: p.text,
              maxRotation: 40,
              autoSkip: true,
              maxTicksLimit: 12,
              font: { family: p.fontMono, size: 11 }
            }
          },
          y: {
            grid: { color: p.grid },
            ticks: {
              color: p.text,
              font: { family: p.fontMono, size: 11 },
              callback: formatSignedTick
            },
            title: { display: true, text: '累计欧非差值（模组）', color: p.text, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });

    const latestZ = zScores[zScores.length - 1] ?? 0;
    const statusText = latestZ >= 1 ? '已冲破 +1σ 上沿（欧皇区间）' : latestZ <= -1 ? '低于 -1σ 下沿（深度非酋区间）' : '处于 ±1σ 正常概率走廊内';
    return `0 轴以上绿色为欧区、以下红色为非区；阴影为 ±1σ 波动走廊（当前累计 ${NMT.utils.formatSigned(cumDiff)}，${statusText}）`;
  }

  // ==========================================================================
  // 3. 月度收成对比 (Stacked Modules + Parts Cap vs Expected Line)
  // ==========================================================================
  function renderMonthlyHarvest(ctx, records, p) {
    const groups = NMT.calc.computeMonthlyGroups(records).sort((a, b) => a.key.localeCompare(b.key));
    const labels = groups.map((g) => g.key);
    const modData = groups.map((g) => Number(g.totalModules.toFixed(2)));
    const partsModData = groups.map((g) => Number((g.totalParts / 100).toFixed(2)));
    const expectData = groups.map((g) => Number(g.totalExpected.toFixed(2)));

    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'line',
            label: '当月理论期望 (模组)',
            data: expectData,
            borderColor: p.expect,
            backgroundColor: 'transparent',
            pointBackgroundColor: p.expect,
            pointBorderColor: '#ffffff',
            pointBorderWidth: 1.5,
            borderWidth: 2.2,
            borderDash: [5, 4],
            tension: 0.25,
            pointRadius: 4.5,
            pointHoverRadius: 6.5,
            stack: 'expect',
            order: 0
          },
          {
            type: 'bar',
            label: '成品定制模组',
            data: modData,
            backgroundColor: hexToRgba(p.module, 0.86),
            borderRadius: { topLeft: 0, topRight: 0, bottomLeft: 3, bottomRight: 3 },
            stack: 'harvest',
            order: 1
          },
          {
            type: 'bar',
            label: '零件折合模组',
            data: partsModData,
            backgroundColor: hexToRgba(p.ma, 0.72),
            borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 },
            stack: 'harvest',
            order: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 420 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'start',
            labels: {
              color: p.text,
              boxWidth: 12,
              boxHeight: 12,
              padding: 14,
              font: { family: p.fontSans, size: 12 }
            }
          },
          tooltip: {
            ...buildCommonTooltip(p),
            callbacks: {
              afterBody: (items) => {
                const idx = items[0]?.dataIndex;
                const g = groups[idx];
                if (!g) return '';
                return [
                  '──────────────',
                  `折合总产出: ${g.totalProduction.toFixed(2)}`,
                  `月度欧非差值: ${NMT.utils.formatSigned(g.diff)}`,
                  `记录天数: ${g.days}/${g.daysInMonth} 天 (日均 ${g.avgDailyModules.toFixed(2)})`
                ];
              }
            }
          }
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            ticks: { color: p.text, font: { family: p.fontMono, size: 11 } }
          },
          y: {
            stacked: true,
            beginAtZero: true,
            grid: { color: p.grid },
            ticks: { color: p.text, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '月度折合产出（模组）', color: p.text, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });

    const bestMonth = [...groups].sort((a, b) => b.totalProduction - a.totalProduction)[0];
    return bestMonth
      ? `共覆盖 ${groups.length} 个月份；最高产月份为 ${bestMonth.monthLabel}（折合 ${bestMonth.totalProduction.toFixed(1)} 模组，差值 ${NMT.utils.formatSigned(bestMonth.diff)}）`
      : '按月堆叠展示成品模组与零件折合产出，并叠加理论期望线对比';
  }

  // ==========================================================================
  // 4. 玄学透视 (3 Sub-Lenses: Burst vs Normal / Weekday Luck / Run Slot)
  // ==========================================================================
  function renderInsightsBurst(ctx, records, p) {
    const normal = { days: 0, mod: 0, exp: 0 };
    const burst = { days: 0, mod: 0, exp: 0 };

    records.forEach((r) => {
      const m = NMT.calc.getRecordDisplayMetrics(r);
      const bucket = r.isDouble ? burst : normal;
      bucket.days += 1;
      bucket.mod += m.totalModules;
      bucket.exp += m.expected;
    });

    const nAvg = normal.days > 0 ? normal.mod / normal.days : 0;
    const nExp = normal.days > 0 ? normal.exp / normal.days : 0;
    const bAvg = burst.days > 0 ? burst.mod / burst.days : 0;
    const bExp = burst.days > 0 ? burst.exp / burst.days : 0;

    const nRatio = nExp > 0 ? (nAvg / nExp) * 100 : 0;
    const bRatio = bExp > 0 ? (bAvg / bExp) * 100 : 0;

    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: [`普通日 (${normal.days}天)`, `Full Burst 双倍日 (${burst.days}天)`],
        datasets: [
          {
            label: '实测日均模组',
            data: [Number(nAvg.toFixed(2)), Number(bAvg.toFixed(2))],
            backgroundColor: [p.ma, p.module],
            borderRadius: 5,
            barPercentage: 0.55
          },
          {
            label: '理论期望日均',
            data: [Number(nExp.toFixed(2)), Number(bExp.toFixed(2))],
            backgroundColor: [hexToRgba(p.expect, 0.45), hexToRgba(p.expect, 0.45)],
            borderColor: p.expect,
            borderWidth: 1.5,
            borderRadius: 5,
            barPercentage: 0.55
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 420 },
        plugins: {
          legend: {
            position: 'top',
            align: 'start',
            labels: { color: p.text, font: { family: p.fontSans, size: 12 } }
          },
          tooltip: {
            ...buildCommonTooltip(p),
            callbacks: {
              afterBody: (items) => {
                const idx = items[0]?.dataIndex;
                const ratio = idx === 0 ? nRatio : bRatio;
                const diff = idx === 0 ? (normal.mod - normal.exp) : (burst.mod - burst.exp);
                return [`达成率: ${ratio.toFixed(1)}%`, `累计差值: ${NMT.utils.formatSigned(diff)}`];
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: p.text, font: { family: p.fontSans, size: 12, weight: '600' } }
          },
          y: {
            beginAtZero: true,
            grid: { color: p.grid },
            ticks: { color: p.text, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '日均定制模组（颗）', color: p.text, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });

    const verdictEl = document.getElementById('insights-verdict');
    if (verdictEl) {
      if (burst.days === 0) {
        verdictEl.textContent = `普通日达成率 ${nRatio.toFixed(1)}%（暂无双倍日样本）`;
      } else {
        const diffPct = bRatio - nRatio;
        const msg = diffPct >= 3 ? '双倍日更欧，血赚！' : diffPct <= -3 ? '双倍日偏非，体感暗改实锤？' : '双倍与普通日表现基本持平';
        verdictEl.textContent = `双倍 ${bRatio.toFixed(1)}% vs 普通 ${nRatio.toFixed(1)}% · ${msg}`;
      }
    }
    return '直观检验「双倍日是否暗改掉率」：对比普通日与 Full Burst 双倍日的实测日均与理论期望';
  }

  function renderInsightsWeekday(ctx, records, p) {
    // Order: Mon(1), Tue(2), Wed(3), Thu(4), Fri(5), Sat(6), Sun(0)
    const order = [1, 2, 3, 4, 5, 6, 0];
    const names = { 1: '周一', 2: '周二', 3: '周三', 4: '周四', 5: '周五', 6: '周六', 0: '周日' };
    const buckets = {};
    order.forEach((d) => { buckets[d] = { days: 0, diffSum: 0, modSum: 0 }; });

    records.forEach((r) => {
      const parts = NMT.utils.extractDateParts(r.date);
      if (!parts) return;
      const dow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)).getUTCDay();
      const m = NMT.calc.getRecordDisplayMetrics(r);
      buckets[dow].days += 1;
      buckets[dow].diffSum += m.diff;
      buckets[dow].modSum += m.totalModules;
    });

    const labels = order.map((d) => names[d]);
    const avgDiffs = order.map((d) => (buckets[d].days > 0 ? Number((buckets[d].diffSum / buckets[d].days).toFixed(2)) : 0));
    const colors = avgDiffs.map((v) => (v >= 0 ? hexToRgba(p.pos, 0.84) : hexToRgba(p.neg, 0.84)));

    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '日均欧非差值',
            data: avgDiffs,
            backgroundColor: colors,
            borderRadius: 5,
            barPercentage: 0.62
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 420 },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...buildCommonTooltip(p),
            callbacks: {
              label: (item) => {
                const d = order[item.dataIndex];
                const b = buckets[d];
                const avgMod = b.days > 0 ? (b.modSum / b.days).toFixed(2) : '0.00';
                return [
                  `日均差值: ${NMT.utils.formatSigned(avgDiffs[item.dataIndex])}`,
                  `日均模组: ${avgMod} 颗`,
                  `样本天数: ${b.days} 天`
                ];
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: p.text, font: { family: p.fontSans, size: 12, weight: '600' } }
          },
          y: {
            grid: { color: p.grid },
            ticks: {
              color: p.text,
              font: { family: p.fontMono, size: 11 },
              callback: formatSignedTick
            },
            title: { display: true, text: '日均欧非差值（模组）', color: p.text, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });

    const populated = order.filter((d) => buckets[d].days > 0);
    const verdictEl = document.getElementById('insights-verdict');
    if (verdictEl && populated.length > 0) {
      const luckiest = populated.reduce((a, b) => (buckets[a].diffSum / buckets[a].days >= buckets[b].diffSum / buckets[b].days ? a : b));
      const unluckiest = populated.reduce((a, b) => (buckets[a].diffSum / buckets[a].days <= buckets[b].diffSum / buckets[b].days ? a : b));
      verdictEl.textContent = `最欧：${names[luckiest]} (${NMT.utils.formatSigned(buckets[luckiest].diffSum / buckets[luckiest].days)}) · 最黑：${names[unluckiest]} (${NMT.utils.formatSigned(buckets[unluckiest].diffSum / buckets[unluckiest].days)})`;
    }
    return '按周一至周日统计一周手气表现（绿柱代表平均高于期望，红柱代表平均低于期望）';
  }

  function renderInsightsSlot(ctx, records, p) {
    const slots = {};
    let maxSlot = 3;

    records.forEach((r) => {
      const runs = NMT.calc.getRecordRuns(r);
      if (runs.length > maxSlot) maxSlot = runs.length;
      runs.forEach((run, idx) => {
        const key = idx + 1;
        if (!slots[key]) slots[key] = { count: 0, total: 0, hits: 0 };
        slots[key].count += 1;
        slots[key].total += run.m;
        if (run.m > 0) slots[key].hits += 1;
      });
    });

    const keys = [];
    for (let i = 1; i <= maxSlot; i++) {
      if (slots[i] && slots[i].count > 0) keys.push(i);
    }

    const labels = keys.map((k) => `第 ${k} 次拦截`);
    const totals = keys.map((k) => slots[k].total);
    const avgs = keys.map((k) => Number((slots[k].total / slots[k].count).toFixed(3)));

    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '累计掉落模组',
            data: totals,
            backgroundColor: hexToRgba(p.module, 0.85),
            borderRadius: 5,
            yAxisID: 'y',
            barPercentage: 0.52,
            order: 2
          },
          {
            label: '单次平均模组',
            data: avgs,
            type: 'line',
            borderColor: p.ma,
            backgroundColor: p.ma,
            pointBorderColor: '#ffffff',
            pointBorderWidth: 1.5,
            borderWidth: 2.5,
            pointRadius: 5.5,
            pointHoverRadius: 7.5,
            yAxisID: 'y1',
            order: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 420 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'start',
            labels: { color: p.text, font: { family: p.fontSans, size: 12 } }
          },
          tooltip: {
            ...buildCommonTooltip(p),
            callbacks: {
              afterBody: (items) => {
                const k = keys[items[0]?.dataIndex];
                const s = slots[k];
                if (!s) return '';
                const hitRate = ((s.hits / s.count) * 100).toFixed(1);
                return [`样本数: ${s.count} 次`, `出货率 (≥1颗): ${hitRate}%`];
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: p.text, font: { family: p.fontSans, size: 12, weight: '600' } }
          },
          y: {
            beginAtZero: true,
            position: 'left',
            grid: { color: p.grid },
            ticks: { color: p.text, precision: 0, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '累计掉落模组', color: p.text, font: { family: p.fontSans, size: 11 } }
          },
          y1: {
            beginAtZero: true,
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: { color: p.ma, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '单次平均模组', color: p.ma, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });

    const verdictEl = document.getElementById('insights-verdict');
    if (verdictEl && keys.length > 0) {
      const bestK = keys.reduce((a, b) => (slots[a].total / slots[a].count >= slots[b].total / slots[b].count ? a : b));
      verdictEl.textContent = `最欧顺位：第 ${bestK} 次拦截（均产 ${(slots[bestK].total / slots[bestK].count).toFixed(2)} 颗 / 累计 ${slots[bestK].total} 颗）`;
    }
    return '统计每日第 1 / 2 / 3 次（及国际服 4 / 5 次）的出货顺位表现，看看是开局热手还是压轴绝杀';
  }

  // ==========================================================================
  // Main Entry Point
  // ==========================================================================
  function render() {
    const canvas = document.getElementById('mainChart');
    const emptyEl = document.getElementById('chart-empty');
    const hintEl = document.getElementById('chart-hint-text');
    const subbar = document.getElementById('insights-subbar');
    if (!canvas || typeof Chart === 'undefined') return;

    destroyChart();
    toggleResetZoom(false);

    const { records, chartTab, insightLens, chartRange } = NMT.store.state;
    const filtered = filterByRange(records, chartRange);

    if (subbar) {
      subbar.classList.toggle('hidden', chartTab !== 'insights' || filtered.length === 0);
    }

    if (filtered.length === 0) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (hintEl) hintEl.textContent = '记录数据后将自动生成产出趋势、欧非心电图、月度收成与玄学透视';
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    const ctx = canvas.getContext('2d');
    const palette = getPalette();

    let hint = '';
    if (chartTab === 'trend') {
      hint = renderTrend(ctx, filtered, palette);
    } else if (chartTab === 'luckCurve') {
      hint = renderLuckCurve(ctx, filtered, palette);
    } else if (chartTab === 'monthly') {
      hint = renderMonthlyHarvest(ctx, filtered, palette);
    } else {
      if (insightLens === 'weekday') {
        hint = renderInsightsWeekday(ctx, filtered, palette);
      } else if (insightLens === 'slot') {
        hint = renderInsightsSlot(ctx, filtered, palette);
      } else {
        hint = renderInsightsBurst(ctx, filtered, palette);
      }
    }

    if (hintEl && hint) hintEl.textContent = hint;
  }

  function resetZoom() {
    if (chartInstance && typeof chartInstance.resetZoom === 'function') {
      chartInstance.resetZoom();
      toggleResetZoom(false);
    }
  }

  NMT.charts = {
    render,
    resetZoom
  };
})(window.NMT = window.NMT || {});
