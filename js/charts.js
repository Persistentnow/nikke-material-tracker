/* ==========================================================================
   Theme-Aware Chart.js Engine (Trend, Stage Distribution, Variance Histogram)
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
        try {
          Chart.register(p);
        } catch (e) {
          // Already registered
        }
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
    const cutoff = NMT.utils.shiftDateString(NMT.utils.getTodayString(), -(days - 1));
    return records.filter((r) => r.date >= cutoff);
  }

  function getPalette() {
    const v = NMT.utils.getCSSVar;
    return {
      module: v('--chart-module') || '#ff6b2b',
      moduleFill: v('--chart-module-fill') || 'rgba(255, 107, 43, 0.16)',
      ma: v('--chart-ma') || '#00d4ff',
      expect: v('--chart-expect') || '#f5b938',
      total: v('--chart-total') || '#10e593',
      totalFill: v('--chart-total-fill') || 'rgba(16, 229, 147, 0.10)',
      cumdiff: v('--chart-cumdiff') || '#c084fc',
      pos: v('--positive') || '#10e593',
      neg: v('--negative') || '#ff4560',
      grid: v('--chart-grid') || 'rgba(255,255,255,0.06)',
      text: v('--chart-text') || '#8c98ad',
      tooltipBg: v('--chart-tooltip-bg') || '#0f131c',
      tooltipBorder: v('--chart-tooltip-border') || 'rgba(255,255,255,0.14)',
      fontMono: "'JetBrains Mono', monospace",
      fontSans: "'Noto Sans SC', sans-serif"
    };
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

  function renderTrend(ctx, records, p) {
    const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
    const labels = sorted.map((r) => r.date);
    const moduleData = sorted.map((r) => NMT.calc.getRecordDisplayMetrics(r).totalModules);
    const expectData = sorted.map((r) => Number(NMT.calc.getRecordDisplayMetrics(r).expected.toFixed(2)));
    const totalData = sorted.map((r) => Number(NMT.calc.getRecordDisplayMetrics(r).totalProduction.toFixed(2)));

    // 7-day moving average
    const maData = moduleData.map((_, idx) => {
      const start = Math.max(0, idx - 6);
      const slice = moduleData.slice(start, idx + 1);
      return Number((slice.reduce((acc, n) => acc + n, 0) / slice.length).toFixed(2));
    });

    // Cumulative luck variance
    let cum = 0;
    const cumDiffData = sorted.map((r) => {
      cum += NMT.calc.getRecordDisplayMetrics(r).diff;
      return Number(cum.toFixed(2));
    });

    const dense = labels.length > 28;
    const zp = resolveZoomPlugin();

    chartInstance = new Chart(ctx, {
      type: 'line',
      plugins: zp ? [zp] : [],
      data: {
        labels,
        datasets: [
          {
            label: '定制模组',
            data: moduleData,
            borderColor: p.module,
            backgroundColor: p.moduleFill,
            borderWidth: 2,
            tension: 0.28,
            fill: true,
            pointRadius: dense ? 0 : 3.5,
            pointHoverRadius: 5,
            yAxisID: 'y'
          },
          {
            label: '7日均值',
            data: maData,
            borderColor: p.ma,
            backgroundColor: 'transparent',
            borderWidth: 2,
            borderDash: [6, 4],
            tension: 0.35,
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            yAxisID: 'y'
          },
          {
            label: '期望产出',
            data: expectData,
            borderColor: p.expect,
            backgroundColor: 'transparent',
            borderWidth: 1.5,
            borderDash: [4, 4],
            tension: 0.2,
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            yAxisID: 'y'
          },
          {
            label: '折合总产出',
            data: totalData,
            borderColor: p.total,
            backgroundColor: p.totalFill,
            borderWidth: 1.8,
            tension: 0.28,
            fill: false,
            pointRadius: dense ? 0 : 2.5,
            pointHoverRadius: 5,
            yAxisID: 'y'
          },
          {
            label: '累计欧非差值',
            data: cumDiffData,
            borderColor: p.cumdiff,
            backgroundColor: 'transparent',
            borderWidth: 2,
            tension: 0.25,
            fill: false,
            pointRadius: dense ? 0 : 2.5,
            pointHoverRadius: 5,
            yAxisID: 'y1',
            hidden: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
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
            position: 'left',
            grid: { color: p.grid },
            ticks: { color: p.text, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '模组 / 总产出', color: p.text, font: { family: p.fontSans, size: 11 } }
          },
          y1: {
            display: 'auto',
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: { color: p.cumdiff, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '累计差值', color: p.cumdiff, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });
  }

  function renderStageDistribution(ctx, records, p) {
    const counts = {};
    const modules = {};
    for (let s = 1; s <= 9; s++) {
      counts[String(s)] = 0;
      modules[String(s)] = 0;
    }

    records.forEach((r) => {
      const runs = NMT.calc.getRecordRuns(r);
      runs.forEach((run) => {
        const key = String(run.stage);
        if (counts[key] !== undefined) {
          counts[key] += 1;
          modules[key] += run.m;
        }
      });
    });

    // Show stages that have data, or default active profile top stages
    const profile = NMT.store.getActiveRuleProfile();
    const activeKeys = Object.keys(counts).filter((k) => counts[k] > 0);
    const stageKeys = activeKeys.length > 0
      ? activeKeys
      : Array.from({ length: Math.min(3, profile.maxStage) }, (_, i) => String(profile.maxStage - 2 + i));

    const labels = stageKeys.map((k) => `${k} 阶段`);
    const countData = stageKeys.map((k) => counts[k]);
    const moduleData = stageKeys.map((k) => modules[k]);
    const avgRateData = stageKeys.map((k) =>
      counts[k] > 0 ? Number((modules[k] / counts[k]).toFixed(2)) : 0
    );

    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '拦截次数',
            data: countData,
            backgroundColor: p.ma,
            borderRadius: 4,
            yAxisID: 'y'
          },
          {
            label: '实际产出模组',
            data: moduleData,
            backgroundColor: p.module,
            borderRadius: 4,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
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
                if (idx === undefined) return '';
                return `单次平均模组: ${avgRateData[idx]}`;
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
            title: { display: true, text: '拦截次数', color: p.text, font: { family: p.fontSans, size: 11 } }
          },
          y1: {
            beginAtZero: true,
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: { color: p.module, precision: 0, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '模组总数', color: p.module, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });
  }

  function renderDiffHistogram(ctx, records, p) {
    const diffs = records.map((r) => NMT.calc.getRecordDisplayMetrics(r).diff);
    const minVal = Math.min(...diffs);
    const maxVal = Math.max(...diffs);
    const binSize = 0.5;
    const binStart = Math.floor(minVal / binSize) * binSize;
    const binEnd = Math.ceil(maxVal / binSize) * binSize;

    const labels = [];
    const counts = [];
    const colors = [];

    for (let b = binStart; b <= binEnd + 0.0001; b += binSize) {
      const lower = Number(b.toFixed(2));
      const upper = Number((b + binSize).toFixed(2));
      if (lower > maxVal + 0.0001) break;
      labels.push(`${lower >= 0 ? '+' : ''}${lower.toFixed(1)}~${upper >= 0 ? '+' : ''}${upper.toFixed(1)}`);
      const isLast = upper >= binEnd - 0.0001;
      const count = diffs.filter((d) => (isLast ? d >= lower && d <= upper + 0.001 : d >= lower && d < upper)).length;
      counts.push(count);
      const mid = (lower + upper) / 2;
      colors.push(mid >= 0 ? p.pos : p.neg);
    }

    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '出现天数',
            data: counts,
            backgroundColor: colors,
            borderRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            ...buildCommonTooltip(p),
            callbacks: {
              label: (ctxItem) => `出现 ${ctxItem.parsed.y} 天`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: p.text, maxRotation: 40, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '单日欧非差值区间', color: p.text, font: { family: p.fontSans, size: 11 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: p.grid },
            ticks: { color: p.text, precision: 0, font: { family: p.fontMono, size: 11 } },
            title: { display: true, text: '记录天数', color: p.text, font: { family: p.fontSans, size: 11 } }
          }
        }
      }
    });
  }

  function toggleResetZoom(show) {
    const btn = document.getElementById('btn-reset-zoom');
    if (btn) btn.classList.toggle('hidden', !show);
  }

  function render() {
    const canvas = document.getElementById('mainChart');
    const emptyEl = document.getElementById('chart-empty');
    const hintEl = document.getElementById('chart-hint-text');
    if (!canvas || typeof Chart === 'undefined') return;

    destroyChart();
    toggleResetZoom(false);

    const { records, chartTab, chartRange } = NMT.store.state;
    const filtered = filterByRange(records, chartRange);

    if (filtered.length === 0) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (hintEl) hintEl.textContent = '记录数据后将自动生成交互式趋势与欧非分布图';
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    const ctx = canvas.getContext('2d');
    const palette = getPalette();

    if (chartTab === 'trend') {
      renderTrend(ctx, filtered, palette);
      if (hintEl) hintEl.textContent = '提示：趋势图支持滚轮缩放与拖拽平移，点击图例可显示「累计欧非差值」曲线';
    } else if (chartTab === 'stage') {
      renderStageDistribution(ctx, filtered, palette);
      if (hintEl) hintEl.textContent = '按单次拦截阶段精准统计拦截次数与对应实际掉落模组数';
    } else {
      renderDiffHistogram(ctx, filtered, palette);
      if (hintEl) hintEl.textContent = '绿色区间代表单日模组高于期望（欧），红色区间代表低于期望（非）';
    }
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
