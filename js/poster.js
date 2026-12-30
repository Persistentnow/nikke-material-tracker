/* ==========================================================================
   Pure-Canvas High-DPI PNG Tactical Luck Report Card Generator
   ========================================================================== */
(function (NMT) {
  'use strict';

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawChamferRect(ctx, x, y, w, h, cut) {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
  }

  function getPosterColors() {
    const theme = NMT.store.state.theme;
    if (theme === 'light') {
      return {
        bg: '#eef0f4',
        card: '#ffffff',
        card2: '#f5f6fa',
        grid: 'rgba(17,20,26,0.045)',
        border: 'rgba(17,20,26,0.12)',
        text: '#11141a',
        secondary: '#4a5364',
        muted: '#7c8698',
        accent: '#ef4b0c',
        cyan: '#0088cc',
        gold: '#c98200',
        pos: '#059669',
        neg: '#dc2626'
      };
    }
    if (theme === 'nikke') {
      return {
        bg: '#070708',
        card: '#100f11',
        card2: '#1a171d',
        grid: 'rgba(224,176,82,0.055)',
        border: 'rgba(224,176,82,0.32)',
        text: '#f6f3ec',
        secondary: '#b5ad9f',
        muted: '#7c756a',
        accent: '#e0b052',
        cyan: '#b8d4e8',
        gold: '#f0c56b',
        pos: '#34d399',
        neg: '#f43f5e'
      };
    }
    return {
      bg: '#08090b',
      card: '#101216',
      card2: '#181c22',
      grid: 'rgba(255,255,255,0.032)',
      border: 'rgba(255,255,255,0.13)',
      text: '#f4f6f9',
      secondary: '#a1aab8',
      muted: '#687282',
      accent: '#ff5c1a',
      cyan: '#22d3ee',
      gold: '#f5b938',
      pos: '#10e593',
      neg: '#ff4560'
    };
  }

  function renderPoster() {
    const canvas = document.getElementById('poster-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const c = getPosterColors();
    const report = NMT.calc.computeLuckReport(NMT.store.state.records);
    const profile = NMT.store.getActiveRuleProfile();

    const fontSans = "'Noto Sans SC', 'Microsoft YaHei', sans-serif";
    const fontMono = "'JetBrains Mono', Consolas, monospace";
    const fontDisp = "'Chakra Petch', 'Noto Sans SC', sans-serif";

    // 1. Canvas Background + Tactical Micro-Grid
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle radial glow
    const grad = ctx.createRadialGradient(140, 80, 20, 140, 80, 520);
    grad.addColorStop(0, c.accent + '26');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 36) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Outer frame border
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Corner brackets
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 4;
    const bLen = 28;
    // Top-left
    ctx.beginPath(); ctx.moveTo(24, 24 + bLen); ctx.lineTo(24, 24); ctx.lineTo(24 + bLen, 24); ctx.stroke();
    // Bottom-right
    ctx.beginPath(); ctx.moveTo(W - 24 - bLen, H - 24); ctx.lineTo(W - 24, H - 24); ctx.lineTo(W - 24, H - 24 - bLen); ctx.stroke();

    // 2. Top Header
    drawChamferRect(ctx, 56, 56, 56, 56, 12);
    ctx.fillStyle = c.accent + '22';
    ctx.fill();
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw crystal icon inside emblem
    ctx.save();
    ctx.translate(84, 84);
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(14, -8); ctx.lineTo(14, 8);
    ctx.lineTo(0, 16); ctx.lineTo(-14, 8); ctx.lineTo(-14, -8);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 16); ctx.lineTo(0, 0); ctx.lineTo(14, -8);
    ctx.moveTo(-14, -8); ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = c.text;
    ctx.font = `700 30px ${fontDisp}`;
    ctx.fillText('NIKKE // ARK RNG FORENSICS', 130, 82);
    ctx.fillStyle = c.muted;
    ctx.font = `500 18px ${fontSans}`;
    ctx.fillText(`异常拦截战 · 定制模组欧非鉴定战报   |   ${profile.name}`, 130, 110);

    // Date stamp top right
    ctx.textAlign = 'right';
    ctx.fillStyle = c.cyan;
    ctx.font = `600 18px ${fontMono}`;
    ctx.fillText(NMT.utils.getTodayString(), W - 56, 82);
    ctx.fillStyle = c.muted;
    ctx.font = `500 15px ${fontMono}`;
    ctx.fillText(`${report.days} DAYS / ${report.totalRuns} RUNS`, W - 56, 108);
    ctx.textAlign = 'left';

    // Divider
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(56, 138); ctx.lineTo(W - 56, 138); ctx.stroke();

    // 3. Hero Rank Card
    const toneColor = report.tier.tone === 'positive' ? c.pos : report.tier.tone === 'negative' ? c.neg : c.gold;
    roundRect(ctx, 56, 164, W - 112, 268, 14);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = toneColor + '66';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Accent bar left
    ctx.fillStyle = toneColor;
    ctx.fillRect(56, 184, 6, 228);

    ctx.fillStyle = toneColor;
    ctx.font = `700 17px ${fontMono}`;
    ctx.fillText(report.tier.enTag, 88, 206);

    ctx.fillStyle = c.text;
    ctx.font = `700 46px ${fontSans}`;
    ctx.fillText(report.tier.badge, 88, 264);

    ctx.fillStyle = c.secondary;
    ctx.font = `500 20px ${fontSans}`;
    ctx.fillText(report.tier.quote, 88, 304);

    // Percentile Gauge inside Hero
    const pct = report.days > 0 ? report.percentile : 50;
    const gx = 88;
    const gy = 342;
    const gw = W - 176;

    ctx.fillStyle = c.muted;
    ctx.font = `500 17px ${fontSans}`;
    ctx.fillText('全服指挥官手气百分位', gx, gy);

    ctx.textAlign = 'right';
    ctx.fillStyle = toneColor;
    ctx.font = `700 28px ${fontMono}`;
    ctx.fillText(`超越 ${pct.toFixed(1)}% 指挥官  (Z=${report.zScore >= 0 ? '+' : ''}${report.zScore.toFixed(2)}σ)`, gx + gw, gy + 2);
    ctx.textAlign = 'left';

    // Track
    roundRect(ctx, gx, gy + 20, gw, 16, 8);
    ctx.fillStyle = c.card2;
    ctx.fill();

    const fillGrad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
    fillGrad.addColorStop(0, c.neg);
    fillGrad.addColorStop(0.5, c.gold);
    fillGrad.addColorStop(1, c.pos);
    roundRect(ctx, gx, gy + 20, Math.max(16, (gw * pct) / 100), 16, 8);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Marker dot
    const nx = gx + (gw * pct) / 100;
    ctx.beginPath();
    ctx.arc(nx, gy + 28, 12, 0, Math.PI * 2);
    ctx.fillStyle = c.text;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = toneColor;
    ctx.stroke();

    // 4. Four Core Telemetry Cells
    const kpiY = 456;
    const kpiGap = 16;
    const kpiW = (W - 112 - kpiGap * 3) / 4;
    const kpiH = 128;

    const kpis = [
      { label: '累计定制模组', val: `${report.totalModules}`, sub: `日均 ${report.days ? (report.totalModules / report.days).toFixed(2) : '0.00'}`, color: c.accent },
      { label: '累计欧非差值', val: NMT.utils.formatSigned(report.diff), sub: `理论 μ=${report.totalExpected.toFixed(1)}`, color: report.diff >= 0 ? c.pos : c.neg },
      { label: '折合总产出', val: report.totalProduction.toFixed(2), sub: `含 ${report.totalParts} 零件`, color: c.cyan },
      { label: '单日跑赢期望率', val: report.days ? `${report.overExpectRate.toFixed(1)}%` : '--%', sub: `${report.overExpectDays}/${report.days} 天`, color: c.gold }
    ];

    kpis.forEach((k, idx) => {
      const kx = 56 + idx * (kpiW + kpiGap);
      roundRect(ctx, kx, kpiY, kpiW, kpiH, 10);
      ctx.fillStyle = c.card;
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = k.color;
      ctx.fillRect(kx, kpiY + 14, 4, kpiH - 28);

      ctx.fillStyle = c.secondary;
      ctx.font = `600 16px ${fontSans}`;
      ctx.fillText(k.label, kx + 18, kpiY + 34);

      ctx.fillStyle = k.color;
      ctx.font = `700 34px ${fontMono}`;
      ctx.fillText(k.val, kx + 18, kpiY + 80);

      ctx.fillStyle = c.muted;
      ctx.font = `500 15px ${fontMono}`;
      ctx.fillText(k.sub, kx + 18, kpiY + 108);
    });

    // 5. Hall of Fame & Shame (2x3 Feats Grid)
    const featY = 612;
    ctx.fillStyle = c.muted;
    ctx.font = `700 16px ${fontDisp}`;
    ctx.fillText('HALL OF FAME & SHAME // 关键战绩档案', 56, featY);

    const fGap = 14;
    const fW = (W - 112 - fGap * 2) / 3;
    const fH = 104;
    const feats = [
      { label: '全光头惨案 (0模组日)', val: `${report.zeroDays} 天`, sub: `占比 ${report.zeroDayRate.toFixed(1)}%`, color: report.zeroDays > 0 ? c.neg : c.pos },
      { label: '单次 3+ 颗极限金光', val: `${report.tripleGoldCount} 次`, sub: '1% 超级爆发次数', color: c.gold },
      { label: '单日 MVP 爆发', val: report.maxModulesDay ? `${report.maxModulesDay.totalModules} 模组` : '--', sub: report.maxModulesDay ? report.maxModulesDay.date : '-', color: c.pos },
      { label: '历史最黑一日', val: report.worstDay ? NMT.utils.formatSigned(report.worstDay.diff) : '--', sub: report.worstDay ? report.worstDay.date : '-', color: c.neg },
      { label: '最长连欧纪录', val: `${report.maxLuckyStreak} 天`, sub: '连续跑赢期望', color: c.pos },
      { label: '最长连非纪录', val: `${report.maxUnluckyStreak} 天`, sub: '连续低于期望', color: c.neg }
    ];

    feats.forEach((f, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const fx = 56 + col * (fW + fGap);
      const fy = featY + 18 + row * (fH + fGap);

      roundRect(ctx, fx, fy, fW, fH, 10);
      ctx.fillStyle = c.card;
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = c.muted;
      ctx.font = `600 15px ${fontSans}`;
      ctx.fillText(f.label, fx + 18, fy + 30);

      ctx.fillStyle = f.color;
      ctx.font = `700 28px ${fontMono}`;
      ctx.fillText(f.val, fx + 18, fy + 66);

      ctx.fillStyle = c.secondary;
      ctx.font = `500 14px ${fontMono}`;
      ctx.fillText(f.sub, fx + 18, fy + 90);
    });

    // 6. Mini Cumulative Variance Sparkline Box
    const spY = 880;
    const spH = 226;
    roundRect(ctx, 56, spY, W - 112, spH, 12);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = c.secondary;
    ctx.font = `700 16px ${fontSans}`;
    ctx.fillText('累计欧非差值走势曲线 (CUMULATIVE RNG TRAJECTORY)', 80, spY + 34);

    const pts = report.dailyPoints.slice(-45);
    if (pts.length >= 2) {
      let running = 0;
      const cumArr = pts.map((pt) => {
        running += pt.diff;
        return running;
      });
      const minV = Math.min(0, ...cumArr);
      const maxV = Math.max(0, ...cumArr);
      const span = Math.max(1, maxV - minV);

      const plotX = 84;
      const plotY = spY + 58;
      const plotW = W - 168;
      const plotH = 136;

      // Zero baseline
      const zeroY = plotY + ((maxV - 0) / span) * plotH;
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(plotX, zeroY); ctx.lineTo(plotX + plotW, zeroY); ctx.stroke();
      ctx.restore();

      const coords = cumArr.map((v, i) => ({
        x: plotX + (i / (cumArr.length - 1)) * plotW,
        y: plotY + ((maxV - v) / span) * plotH
      }));

      // Fill area
      ctx.beginPath();
      ctx.moveTo(coords[0].x, zeroY);
      coords.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(coords[coords.length - 1].x, zeroY);
      ctx.closePath();
      ctx.fillStyle = (running >= 0 ? c.pos : c.neg) + '22';
      ctx.fill();

      // Stroke line
      ctx.beginPath();
      coords.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = running >= 0 ? c.pos : c.neg;
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // End marker
      const last = coords[coords.length - 1];
      ctx.beginPath();
      ctx.arc(last.x, last.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = c.text;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = running >= 0 ? c.pos : c.neg;
      ctx.stroke();
    } else {
      ctx.fillStyle = c.muted;
      ctx.font = `500 18px ${fontSans}`;
      ctx.textAlign = 'center';
      ctx.fillText('记录满 2 天即可绘制专属累计欧非走势轨迹', W / 2, spY + 132);
      ctx.textAlign = 'left';
    }

    // 7. Footer Watermark
    ctx.fillStyle = c.muted;
    ctx.font = `600 14px ${fontMono}`;
    ctx.fillText('NIKKE MATERIAL TRACKER · ARK OS', 56, H - 50);
    ctx.textAlign = 'right';
    ctx.fillStyle = c.accent;
    ctx.fillText('ANOMALY INTERCEPTION // KRAKEN', W - 56, H - 50);
    ctx.textAlign = 'left';
  }

  function openPosterModal() {
    renderPoster();
    NMT.ui.openModal('modal-poster');
  }

  function downloadPoster() {
    const canvas = document.getElementById('poster-canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `nikke-rng-report-${NMT.utils.getTodayString()}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    NMT.ui.showToast('战报 PNG 已开始下载', 'success');
  }

  async function copyPoster() {
    const canvas = document.getElementById('poster-canvas');
    if (!canvas) return;
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      NMT.ui.showToast('当前浏览器不支持直接复制图片，请点击下载 PNG', 'warning');
      return;
    }
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      NMT.ui.showToast('战报图片已复制到剪贴板，可直接 Ctrl+V 发群！', 'success');
    } catch (err) {
      console.warn('Copy poster failed:', err);
      NMT.ui.showToast('复制图片被浏览器限制，请使用「下载 PNG 战报」', 'warning');
    }
  }

  function init() {
    document.getElementById('btn-open-poster')?.addEventListener('click', openPosterModal);
    document.getElementById('btn-download-poster')?.addEventListener('click', downloadPoster);
    document.getElementById('btn-copy-poster')?.addEventListener('click', copyPoster);
  }

  NMT.poster = {
    init,
    renderPoster,
    openPosterModal
  };
})(window.NMT = window.NMT || {});
