/* ==========================================================================
   Multi-Template High-DPI PNG Share Poster Studio
   Templates:
   1. doro    — Doro 欧非双形态梗图卡 (1080x1080, Lucky Crystal / Unlucky Tangerine)
   2. scarlet — 红莲：暗影 · 绯红水墨斩击卡 (960x1220)
   3. crown   — 皇冠 · 白金圣殿礼赞卡 (960x1220)
   4. ark     — 方舟经典档案卡 (960x1220, Theme-Synced)
   ========================================================================== */
(function (NMT) {
  'use strict';

  const FONT_SANS = "'Noto Sans SC', 'Microsoft YaHei', sans-serif";
  const FONT_MONO = "'JetBrains Mono', Consolas, monospace";
  const FONT_DISP = "'Chakra Petch', 'Noto Sans SC', sans-serif";

  let currentTemplate = 'doro';
  let doroMood = 'auto'; // 'auto' | 'lucky' | 'unlucky'
  let commanderName = '';
  const imageCache = {};

  function loadEmbeddedImage(key) {
    if (imageCache[key]) return Promise.resolve(imageCache[key]);
    const src = NMT.POSTER_ASSETS && NMT.POSTER_ASSETS[key];
    if (!src) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        imageCache[key] = img;
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // -------------------- Canvas Geometry Helpers --------------------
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

  function drawStar(ctx, cx, cy, rOuter, rInner, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? rOuter : rInner;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSakuraPetal(ctx, x, y, size, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.8, -size * 0.6, size * 0.7, size * 0.6, 0, size);
    ctx.bezierCurveTo(-size * 0.7, size * 0.6, -size * 0.8, -size * 0.6, 0, -size);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCircularPortrait(ctx, img, cx, cy, radius, bgFill, ringColor, outerRingColor) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = bgFill;
    ctx.fill();
    ctx.clip();
    if (img) {
      ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 5;
    ctx.stroke();

    if (outerRingColor) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 10, 0, Math.PI * 2);
      ctx.strokeStyle = outerRingColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawChamferPortrait(ctx, img, x, y, size, cut, bgFill, borderColor) {
    ctx.save();
    drawChamferRect(ctx, x, y, size, size, cut);
    ctx.fillStyle = bgFill;
    ctx.fill();
    ctx.clip();
    if (img) {
      ctx.drawImage(img, x, y, size, size);
    }
    ctx.restore();

    drawChamferRect(ctx, x, y, size, size, cut);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawStamp(ctx, cx, cy, angleRad, line1, line2, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    roundRect(ctx, -118, -34, 236, 68, 8);
    ctx.fillStyle = color + '1A';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    roundRect(ctx, -111, -27, 222, 54, 4);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.font = `700 16px ${FONT_DISP}`;
    ctx.fillText(line1, 0, -4);
    ctx.font = `700 19px ${FONT_SANS}`;
    ctx.fillText(line2, 0, 20);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawSparkline(ctx, pts, x, y, w, h, lineColor, mutedColor, textColor, isLightBg = false) {
    if (pts.length < 2) {
      ctx.fillStyle = mutedColor;
      ctx.font = `500 17px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText('记录满 2 天即可绘制专属累计欧非走势轨迹', x + w / 2, y + h / 2 + 6);
      ctx.textAlign = 'left';
      return;
    }

    let running = 0;
    const cumArr = pts.map((pt) => {
      running += pt.diff;
      return running;
    });
    const minV = Math.min(0, ...cumArr);
    const maxV = Math.max(0, ...cumArr);
    const span = Math.max(1, maxV - minV);

    const zeroY = y + ((maxV - 0) / span) * h;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = mutedColor;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, zeroY);
    ctx.lineTo(x + w, zeroY);
    ctx.stroke();
    ctx.restore();

    const coords = cumArr.map((v, i) => ({
      x: x + (i / (cumArr.length - 1)) * w,
      y: y + ((maxV - v) / span) * h
    }));

    ctx.beginPath();
    ctx.moveTo(coords[0].x, zeroY);
    coords.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(coords[coords.length - 1].x, zeroY);
    ctx.closePath();
    ctx.fillStyle = lineColor + (isLightBg ? '26' : '24');
    ctx.fill();

    ctx.beginPath();
    coords.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    const last = coords[coords.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = textColor;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = lineColor;
    ctx.stroke();
  }

  function getArkColors() {
    const theme = NMT.store.state.theme;
    if (theme === 'light') {
      return {
        bg: '#eef0f3', card: '#ffffff', card2: '#f5f6fa',
        grid: 'rgba(17,20,26,0.045)', border: 'rgba(17,20,26,0.12)',
        text: '#11141a', secondary: '#4a5364', muted: '#7b8494',
        accent: '#ef4b0c', cyan: '#0088cc', gold: '#c98200', pos: '#059669', neg: '#dc2626'
      };
    }
    if (theme === 'nikke') {
      return {
        bg: '#070708', card: '#100f11', card2: '#1a171d',
        grid: 'rgba(224,176,82,0.055)', border: 'rgba(224,176,82,0.32)',
        text: '#f6f3ec', secondary: '#b5ad9f', muted: '#7c756a',
        accent: '#e0b052', cyan: '#b8d4e8', gold: '#f0c56b', pos: '#34d399', neg: '#f43f5e'
      };
    }
    return {
      bg: '#08090b', card: '#101216', card2: '#181c22',
      grid: 'rgba(255,255,255,0.032)', border: 'rgba(255,255,255,0.13)',
      text: '#f4f6f9', secondary: '#a1aab8', muted: '#687282',
      accent: '#ff5c1a', cyan: '#22d3ee', gold: '#f5b938', pos: '#10e593', neg: '#ff4560'
    };
  }

  function getCommanderLabel() {
    const clean = (commanderName || '').trim();
    return clean ? `指挥官 ${clean}` : '方舟指挥官';
  }

  // ==========================================================================
  // TEMPLATE 1: DORO 欧非双形态梗图卡 (1080 × 1080)
  // ==========================================================================
  async function drawDoroTemplate(canvas, report, profile) {
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    const W = 1080;
    const H = 1080;

    const isLucky = doroMood === 'lucky'
      ? true
      : doroMood === 'unlucky'
        ? false
        : report.diff >= 0;

    const img = await loadEmbeddedImage(isLucky ? 'doroLucky' : 'doroUnlucky');
    const pct = report.days > 0 ? report.percentile : 50;

    // Palette switches between Cheerful Sakura-Gold (Lucky) and Deadpan Lavender-Tangerine (Unlucky)
    const p = isLucky
      ? {
          bg: '#FFF4F7', card: '#FFFFFF', cardSoft: '#FFE8F0',
          border: '#F7C2D4', primary: '#E84A7F', accent: '#F59E0B',
          text: '#361B26', sub: '#7C4D60', muted: '#A6788A',
          pos: '#0D9468', neg: '#E11D48', stamp: '#E84A7F'
        }
      : {
          bg: '#F3F1F8', card: '#FFFFFF', cardSoft: '#EAE5F5',
          border: '#CFC6E3', primary: '#6B5B95', accent: '#EA580C',
          text: '#231D33', sub: '#5D5278', muted: '#897EA3',
          pos: '#0D9468', neg: '#DC2626', stamp: '#DC2626'
        };

    // 1. Background
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative pattern
    ctx.save();
    if (isLucky) {
      // Soft radial sunburst behind Doro
      const cx = W / 2, cy = 328;
      for (let i = 0; i < 16; i++) {
        const a0 = (i * Math.PI * 2) / 16;
        const a1 = a0 + Math.PI / 32;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 460, a0, a1);
        ctx.closePath();
        ctx.fillStyle = 'rgba(245, 158, 11, 0.065)';
        ctx.fill();
      }
    } else {
      // Soft diagonal comic rain stripes
      ctx.strokeStyle = 'rgba(107, 91, 149, 0.075)';
      ctx.lineWidth = 10;
      for (let x = -H; x < W + H; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x - 160, H);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Cute rounded outer frame
    roundRect(ctx, 28, 28, W - 56, H - 56, 26);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 4;
    ctx.stroke();

    // 2. Top Header Pill Banner
    roundRect(ctx, 58, 56, W - 116, 66, 16);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = p.primary;
    ctx.font = `700 24px ${FONT_DISP}`;
    ctx.fillText(isLucky ? 'DORO // 欧气认证中心' : 'DORO // 非酋橘子慰问处', 86, 98);

    ctx.textAlign = 'right';
    ctx.fillStyle = p.sub;
    ctx.font = `600 18px ${FONT_SANS}`;
    ctx.fillText(`${getCommanderLabel()}  ·  ${profile.shortTag}  ·  ${report.days}天样本`, W - 86, 96);
    ctx.textAlign = 'left';

    // 3. Centerpiece Doro Portrait Medallion + Floating Sparkles / Stamp
    const pcx = 300;
    const pcy = 344;
    drawCircularPortrait(ctx, img, pcx, pcy, 178, p.bg, p.primary, p.border);

    if (isLucky) {
      drawStar(ctx, 108, 210, 18, 7, '#F59E0B');
      drawStar(ctx, 488, 224, 15, 6, '#E84A7F');
      drawStar(ctx, 128, 476, 12, 5, '#E84A7F');
    } else {
      // Comic gloom sweat/drop lines top-left of portrait
      ctx.strokeStyle = p.primary;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      [105, 121, 137].forEach((lx, idx) => {
        ctx.beginPath();
        ctx.moveTo(lx, 182 + idx * 4);
        ctx.lineTo(lx, 224 + idx * 6);
        ctx.stroke();
      });
    }

    // Stamp tucked cleanly at bottom-right rim of medallion (zero collision with right column)
    drawStamp(
      ctx,
      362,
      494,
      -0.12,
      isLucky ? 'DORO APPROVED' : 'EMERGENCY ORANGE',
      isLucky ? '欧气爆棚认证' : '吃个橘子冷静下',
      p.stamp
    );

    // 4. Right Hero Verdict Column
    const rx = 532;
    const rw = W - rx - 60;

    // Speech bubble quote (clean 2-line natural phrasing)
    roundRect(ctx, rx, 166, rw, 86, 18);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const doroLines = isLucky
      ? (pct >= 90
          ? ['「石头多到抱不下啦！', '  分你一颗？才不给呢 :3」']
          : ['「今天的石头香喷喷的，', '  Doro 给你点个大赞！」'])
      : (report.zeroDays > 0
          ? ['「光头没关系...', '  Doro 请你吃个大橘子...」']
          : ['「克拉肯太抠门了，', '  吃口橘子回回血吧...」']);

    ctx.fillStyle = p.text;
    ctx.font = `700 21px ${FONT_SANS}`;
    ctx.fillText(doroLines[0], rx + 22, 202);
    ctx.fillText(doroLines[1], rx + 22, 232);

    // Rank Title
    ctx.fillStyle = p.primary;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText(report.tier.enTag, rx, 294);

    ctx.fillStyle = p.text;
    ctx.font = `700 48px ${FONT_SANS}`;
    ctx.fillText(report.tier.badge, rx, 352);

    // Huge Percentile Callout
    ctx.fillStyle = p.sub;
    ctx.font = `600 19px ${FONT_SANS}`;
    ctx.fillText('全服手气超越', rx, 404);

    ctx.fillStyle = isLucky ? p.pos : p.neg;
    ctx.font = `700 62px ${FONT_MONO}`;
    ctx.fillText(`${pct.toFixed(1)}%`, rx + 132, 420);

    // Gauge track
    roundRect(ctx, rx, 444, rw, 16, 8);
    ctx.fillStyle = p.cardSoft;
    ctx.fill();
    const gGrad = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    gGrad.addColorStop(0, '#E11D48');
    gGrad.addColorStop(0.5, '#F59E0B');
    gGrad.addColorStop(1, '#10B981');
    roundRect(ctx, rx, 444, Math.max(16, (rw * pct) / 100), 16, 8);
    ctx.fillStyle = gGrad;
    ctx.fill();

    ctx.fillStyle = p.muted;
    ctx.font = `600 16px ${FONT_MONO}`;
    ctx.fillText(`Z = ${report.zScore >= 0 ? '+' : ''}${report.zScore.toFixed(2)}σ   ·   μ = ${report.totalExpected.toFixed(1)}`, rx, 488);

    // 5. Core 4 Stat Tiles (Big Playful Cards)
    const sy = 556;
    const sGap = 16;
    const sW = (W - 116 - sGap * 3) / 4;
    const sH = 148;
    const stats = [
      { label: '累计定制模组', val: `${report.totalModules}`, sub: `日均 ${report.days ? (report.totalModules / report.days).toFixed(2) : '0.00'}`, color: p.primary },
      { label: '累计欧非差值', val: NMT.utils.formatSigned(report.diff), sub: `跑赢率 ${report.days ? report.overExpectRate.toFixed(0) : 0}%`, color: report.diff >= 0 ? p.pos : p.neg },
      { label: '折合总产出', val: report.totalProduction.toFixed(1), sub: `含 ${report.totalParts} 零件`, color: p.accent },
      { label: '全光头 / 3金光', val: `${report.zeroDays}天 / ${report.tripleGoldCount}次`, sub: `最长连欧 ${report.maxLuckyStreak}天`, color: p.text }
    ];

    stats.forEach((st, idx) => {
      const sx = 58 + idx * (sW + sGap);
      roundRect(ctx, sx, sy, sW, sH, 16);
      ctx.fillStyle = p.card;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = p.sub;
      ctx.font = `700 17px ${FONT_SANS}`;
      ctx.fillText(st.label, sx + 18, sy + 36);

      ctx.fillStyle = st.color;
      ctx.font = `700 ${st.val.length > 7 ? 27 : 38}px ${FONT_MONO}`;
      ctx.fillText(st.val, sx + 18, sy + 92);

      ctx.fillStyle = p.muted;
      ctx.font = `600 15px ${FONT_MONO}`;
      ctx.fillText(st.sub, sx + 18, sy + 126);
    });

    // 6. Bottom Highlights + Mini Sparkline Card
    const by = 730;
    const bh = 256;
    roundRect(ctx, 58, by, W - 116, bh, 18);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Left mini summary column
    ctx.fillStyle = p.primary;
    ctx.font = `700 18px ${FONT_SANS}`;
    ctx.fillText('DORO 战绩小本本', 86, by + 40);

    const notes = [
      `★ 单日 MVP：${report.maxModulesDay ? `${report.maxModulesDay.totalModules} 模组 (${report.maxModulesDay.date})` : '--'}`,
      `★ 最黑一日：${report.worstDay ? `${NMT.utils.formatSigned(report.worstDay.diff)} (${report.worstDay.date})` : '--'}`,
      `★ 最长连欧：${report.maxLuckyStreak} 天   |   最长连非：${report.maxUnluckyStreak} 天`,
      `★ 统计样本：共 ${report.days} 天 / ${report.totalRuns} 次异常拦截`
    ];
    ctx.fillStyle = p.text;
    ctx.font = `600 17px ${FONT_SANS}`;
    notes.forEach((line, idx) => {
      ctx.fillText(line, 86, by + 84 + idx * 38);
    });

    // Vertical divider
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(548, by + 26);
    ctx.lineTo(548, by + bh - 26);
    ctx.stroke();

    // Right sparkline
    ctx.fillStyle = p.sub;
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillText('欧非走势心电图', 576, by + 40);
    drawSparkline(
      ctx,
      report.dailyPoints.slice(-45),
      576,
      by + 62,
      W - 576 - 86,
      160,
      report.diff >= 0 ? p.pos : p.neg,
      p.muted,
      p.card,
      true
    );

    // Footer
    ctx.fillStyle = p.muted;
    ctx.font = `600 15px ${FONT_MONO}`;
    ctx.fillText(`NIKKE MATERIAL TRACKER · DORO EDITION`, 58, H - 52);
    ctx.textAlign = 'right';
    ctx.fillStyle = p.primary;
    ctx.fillText(`${NMT.utils.getTodayString()} // KRAKEN LOG`, W - 58, H - 52);
    ctx.textAlign = 'left';
  }

  // ==========================================================================
  // TEMPLATE 2: 红莲：暗影 · 绯红水墨斩击卡 (960 × 1220)
  // ==========================================================================
  async function drawScarletTemplate(canvas, report, profile) {
    canvas.width = 960;
    canvas.height = 1220;
    const ctx = canvas.getContext('2d');
    const W = 960;
    const H = 1220;
    const img = await loadEmbeddedImage('scarlet');
    const pct = report.days > 0 ? report.percentile : 50;

    const c = {
      bg: '#110A0C', card: '#1B1114', card2: '#26171C',
      border: 'rgba(229, 72, 92, 0.34)', gold: '#E5B85C',
      crimson: '#E5394E', crimsonBright: '#FF5C72',
      text: '#F7F1EE', sub: '#C4B0B4', muted: '#856F74',
      pos: '#34D399', neg: '#FF4D6A'
    };

    // 1. Obsidian-Crimson Background
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, W, H);

    // Crimson moon aura behind portrait
    const moon = ctx.createRadialGradient(210, 290, 20, 210, 290, 360);
    moon.addColorStop(0, 'rgba(229, 57, 78, 0.24)');
    moon.addColorStop(1, 'transparent');
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, W, H);

    // Dramatic diagonal katana slash across top-right
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(420, 0);
    ctx.lineTo(W, 250);
    ctx.lineTo(W, 266);
    ctx.lineTo(395, 0);
    ctx.closePath();
    const slashGrad = ctx.createLinearGradient(400, 0, W, 260);
    slashGrad.addColorStop(0, 'rgba(229, 57, 78, 0.0)');
    slashGrad.addColorStop(0.5, 'rgba(229, 57, 78, 0.65)');
    slashGrad.addColorStop(1, 'rgba(229, 184, 92, 0.9)');
    ctx.fillStyle = slashGrad;
    ctx.fill();
    ctx.restore();

    // Floating red sakura petals
    const petals = [
      [840, 120, 12, 0.4], [890, 210, 9, 1.1], [780, 190, 8, -0.5],
      [110, 470, 10, 0.7], [870, 520, 11, -0.8], [76, 860, 9, 0.3], [885, 940, 10, 1.2]
    ];
    petals.forEach(([px, py, ps, pa]) => drawSakuraPetal(ctx, px, py, ps, pa, 'rgba(229, 57, 78, 0.55)'));

    // Outer frame + Gold corners
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, W - 52, H - 52);

    ctx.strokeStyle = c.gold;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(26, 60); ctx.lineTo(26, 26); ctx.lineTo(60, 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W - 60, H - 26); ctx.lineTo(W - 26, H - 26); ctx.lineTo(W - 26, H - 60); ctx.stroke();

    // 2. Top Header
    ctx.fillStyle = c.gold;
    ctx.font = `700 28px ${FONT_DISP}`;
    ctx.fillText('SCARLET // 绯红一闪战报', 56, 82);
    ctx.fillStyle = c.sub;
    ctx.font = `500 17px ${FONT_SANS}`;
    ctx.fillText(`${getCommanderLabel()}  ·  异常拦截战克拉肯斩获记录  ·  ${profile.name}`, 56, 112);

    ctx.textAlign = 'right';
    ctx.fillStyle = c.crimsonBright;
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillText(NMT.utils.getTodayString(), W - 56, 82);
    ctx.fillStyle = c.muted;
    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillText(`${report.days} DAYS / ${report.totalRuns} RUNS`, W - 56, 110);
    ctx.textAlign = 'left';

    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(56, 134); ctx.lineTo(W - 56, 134); ctx.stroke();

    // 3. Hero Character Card (Chamfer Portrait Left + Blade Verdict Right)
    drawChamferRect(ctx, 56, 158, W - 112, 304, 18);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawChamferPortrait(ctx, img, 80, 180, 260, 16, '#140D10', c.gold);

    const hx = 368;
    const hw = W - hx - 82;
    ctx.fillStyle = c.crimsonBright;
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillText(`BLADE APPRAISAL · ${report.tier.enTag}`, hx, 210);

    ctx.fillStyle = c.text;
    ctx.font = `700 44px ${FONT_SANS}`;
    ctx.fillText(report.tier.badge, hx, 266);

    const scarletLine = report.diff >= 0
      ? '「花落剑成，此番收获颇丰，当浮一大白。」'
      : '「胜败乃兵家常事，且饮罢此杯再斩章鱼。」';
    ctx.fillStyle = c.gold;
    ctx.font = `500 19px ${FONT_SANS}`;
    ctx.fillText(scarletLine, hx, 306);

    // Percentile bar
    ctx.fillStyle = c.sub;
    ctx.font = `600 16px ${FONT_SANS}`;
    ctx.fillText('全服指挥官手气百分位', hx, 354);
    ctx.textAlign = 'right';
    ctx.fillStyle = c.gold;
    ctx.font = `700 28px ${FONT_MONO}`;
    ctx.fillText(`超越 ${pct.toFixed(1)}%`, hx + hw, 356);
    ctx.textAlign = 'left';

    roundRect(ctx, hx, 372, hw, 14, 7);
    ctx.fillStyle = c.card2;
    ctx.fill();
    const sGrad = ctx.createLinearGradient(hx, 0, hx + hw, 0);
    sGrad.addColorStop(0, c.crimson);
    sGrad.addColorStop(1, c.gold);
    roundRect(ctx, hx, 372, Math.max(14, (hw * pct) / 100), 14, 7);
    ctx.fillStyle = sGrad;
    ctx.fill();

    ctx.fillStyle = c.muted;
    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillText(`Z=${report.zScore >= 0 ? '+' : ''}${report.zScore.toFixed(2)}σ  ·  理论 μ=${report.totalExpected.toFixed(1)}  ·  标准差 σ=${report.stdDev.toFixed(2)}`, hx, 418);

    // 4. Core 4 KPIs
    const kpiY = 486;
    const kGap = 14;
    const kW = (W - 112 - kGap * 3) / 4;
    const kH = 122;
    const kpis = [
      { label: '斩获定制模组', val: `${report.totalModules}`, sub: `日均 ${report.days ? (report.totalModules / report.days).toFixed(2) : '0.00'}`, color: c.gold },
      { label: '累计欧非差值', val: NMT.utils.formatSigned(report.diff), sub: `理论 ${report.totalExpected.toFixed(1)}`, color: report.diff >= 0 ? c.pos : c.neg },
      { label: '折合总产出', val: report.totalProduction.toFixed(2), sub: `含 ${report.totalParts} 零件`, color: c.text },
      { label: '单日胜率', val: report.days ? `${report.overExpectRate.toFixed(1)}%` : '--%', sub: `${report.overExpectDays}/${report.days} 天`, color: c.crimsonBright }
    ];

    kpis.forEach((k, idx) => {
      const kx = 56 + idx * (kW + kGap);
      roundRect(ctx, kx, kpiY, kW, kH, 8);
      ctx.fillStyle = c.card;
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = k.color;
      ctx.fillRect(kx, kpiY, kW, 3);

      ctx.fillStyle = c.sub;
      ctx.font = `600 15px ${FONT_SANS}`;
      ctx.fillText(k.label, kx + 16, kpiY + 32);
      ctx.fillStyle = k.color;
      ctx.font = `700 32px ${FONT_MONO}`;
      ctx.fillText(k.val, kx + 16, kpiY + 76);
      ctx.fillStyle = c.muted;
      ctx.font = `500 14px ${FONT_MONO}`;
      ctx.fillText(k.sub, kx + 16, kpiY + 104);
    });

    // 5. 6 Feats Grid
    const fY = 636;
    ctx.fillStyle = c.gold;
    ctx.font = `700 16px ${FONT_DISP}`;
    ctx.fillText('CRIMSON RECORD // 斩击战绩档案', 56, fY);

    const fGap = 14;
    const fW = (W - 112 - fGap * 2) / 3;
    const fH = 98;
    const feats = [
      { label: '全光头惨案', val: `${report.zeroDays} 天`, sub: `占比 ${report.zeroDayRate.toFixed(1)}%`, color: report.zeroDays > 0 ? c.neg : c.pos },
      { label: '单次 3+ 颗金光', val: `${report.tripleGoldCount} 次`, sub: '一闪极限爆发', color: c.gold },
      { label: '单日 MVP 爆发', val: report.maxModulesDay ? `${report.maxModulesDay.totalModules} 模组` : '--', sub: report.maxModulesDay ? report.maxModulesDay.date : '-', color: c.pos },
      { label: '历史最黑一日', val: report.worstDay ? NMT.utils.formatSigned(report.worstDay.diff) : '--', sub: report.worstDay ? report.worstDay.date : '-', color: c.neg },
      { label: '最长连欧纪录', val: `${report.maxLuckyStreak} 天`, sub: '势如破竹', color: c.pos },
      { label: '最长连非纪录', val: `${report.maxUnluckyStreak} 天`, sub: '卧薪尝胆', color: c.crimsonBright }
    ];

    feats.forEach((f, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const fx = 56 + col * (fW + fGap);
      const fy = fY + 18 + row * (fH + fGap);

      roundRect(ctx, fx, fy, fW, fH, 8);
      ctx.fillStyle = c.card;
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = c.muted;
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillText(f.label, fx + 16, fy + 28);
      ctx.fillStyle = f.color;
      ctx.font = `700 26px ${FONT_MONO}`;
      ctx.fillText(f.val, fx + 16, fy + 62);
      ctx.fillStyle = c.sub;
      ctx.font = `500 13px ${FONT_MONO}`;
      ctx.fillText(f.sub, fx + 16, fy + 85);
    });

    // 6. Sparkline Box
    const spY = 890;
    const spH = 224;
    roundRect(ctx, 56, spY, W - 112, spH, 10);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = c.gold;
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillText('累计欧非轨迹 (SCARLET RNG TRAJECTORY)', 80, spY + 34);
    drawSparkline(ctx, report.dailyPoints.slice(-45), 84, spY + 56, W - 168, 138, c.crimsonBright, c.muted, c.text, false);

    // Footer
    ctx.fillStyle = c.muted;
    ctx.font = `600 14px ${FONT_MONO}`;
    ctx.fillText('NIKKE MATERIAL TRACKER · SCARLET EDITION', 56, H - 50);
    ctx.textAlign = 'right';
    ctx.fillStyle = c.gold;
    ctx.fillText('ANOMALY INTERCEPTION // KRAKEN', W - 56, H - 50);
    ctx.textAlign = 'left';
  }

  // ==========================================================================
  // TEMPLATE 3: 皇冠 · 白金圣殿礼赞卡 (960 × 1220)
  // ==========================================================================
  async function drawCrownTemplate(canvas, report, profile) {
    canvas.width = 960;
    canvas.height = 1220;
    const ctx = canvas.getContext('2d');
    const W = 960;
    const H = 1220;
    const img = await loadEmbeddedImage('crown');
    const pct = report.days > 0 ? report.percentile : 50;

    const c = {
      bg: '#FAF6EE', card: '#FFFFFF', card2: '#F2EAD9',
      gold: '#B8862D', goldBright: '#D8A94A', border: 'rgba(184, 134, 45, 0.34)',
      text: '#231D15', sub: '#6A5B47', muted: '#998A74',
      pos: '#0D9468', neg: '#C83246', royalBlue: '#2A6EA6'
    };

    // 1. Warm Ivory Porcelain Background
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, W, H);

    // Radiant golden aura behind portrait
    const halo = ctx.createRadialGradient(210, 300, 30, 210, 300, 360);
    halo.addColorStop(0, 'rgba(216, 169, 74, 0.22)');
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    // Double filigree royal border
    ctx.strokeStyle = c.goldBright;
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(34, 34, W - 68, H - 68);

    // Corner stars
    drawStar(ctx, 34, 34, 10, 4, c.gold);
    drawStar(ctx, W - 34, 34, 10, 4, c.gold);
    drawStar(ctx, 34, H - 34, 10, 4, c.gold);
    drawStar(ctx, W - 34, H - 34, 10, 4, c.gold);

    // 2. Royal Header
    ctx.fillStyle = c.gold;
    ctx.font = `700 28px ${FONT_DISP}`;
    ctx.fillText('CROWN KINGDOM // 白金圣殿嘉奖令', 58, 84);
    ctx.fillStyle = c.sub;
    ctx.font = `500 17px ${FONT_SANS}`;
    ctx.fillText(`致敬 ${getCommanderLabel()}  ·  定制模组国库账册  ·  ${profile.name}`, 58, 114);

    ctx.textAlign = 'right';
    ctx.fillStyle = c.gold;
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillText(NMT.utils.getTodayString(), W - 58, 84);
    ctx.fillStyle = c.muted;
    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillText(`${report.days} DAYS / ${report.totalRuns} RUNS`, W - 58, 112);
    ctx.textAlign = 'left';

    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(58, 136); ctx.lineTo(W - 58, 136); ctx.stroke();

    // 3. Royal Hero Card
    roundRect(ctx, 58, 160, W - 116, 304, 16);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawCircularPortrait(ctx, img, 210, 312, 124, '#FAF6EE', c.goldBright, c.border);
    drawStar(ctx, 94, 200, 12, 5, c.goldBright);
    drawStar(ctx, 326, 210, 9, 4, c.goldBright);

    const hx = 368;
    const hw = W - hx - 84;
    ctx.fillStyle = c.gold;
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillText(`ROYAL BLESSING · ${report.tier.enTag}`, hx, 212);

    ctx.fillStyle = c.text;
    ctx.font = `700 44px ${FONT_SANS}`;
    ctx.fillText(report.tier.badge, hx, 268);

    const crownLine = report.diff >= 0
      ? '「身为国王，子民的石头自然要堆满整座王国！」'
      : '「微臣莫慌！勤勉守卫者终将迎来国王的恩赐！」';
    ctx.fillStyle = c.sub;
    ctx.font = `600 19px ${FONT_SANS}`;
    ctx.fillText(crownLine, hx, 308);

    ctx.fillStyle = c.sub;
    ctx.font = `600 16px ${FONT_SANS}`;
    ctx.fillText('王国指挥官手气排名', hx, 356);
    ctx.textAlign = 'right';
    ctx.fillStyle = c.gold;
    ctx.font = `700 28px ${FONT_MONO}`;
    ctx.fillText(`超越 ${pct.toFixed(1)}%`, hx + hw, 358);
    ctx.textAlign = 'left';

    roundRect(ctx, hx, 374, hw, 14, 7);
    ctx.fillStyle = c.card2;
    ctx.fill();
    const rGrad = ctx.createLinearGradient(hx, 0, hx + hw, 0);
    rGrad.addColorStop(0, c.goldBright);
    rGrad.addColorStop(1, c.pos);
    roundRect(ctx, hx, 374, Math.max(14, (hw * pct) / 100), 14, 7);
    ctx.fillStyle = rGrad;
    ctx.fill();

    ctx.fillStyle = c.muted;
    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillText(`Z=${report.zScore >= 0 ? '+' : ''}${report.zScore.toFixed(2)}σ  ·  理论 μ=${report.totalExpected.toFixed(1)}  ·  标准差 σ=${report.stdDev.toFixed(2)}`, hx, 420);

    // 4. Core 4 KPIs
    const kpiY = 488;
    const kGap = 14;
    const kW = (W - 116 - kGap * 3) / 4;
    const kH = 122;
    const kpis = [
      { label: '国库定制模组', val: `${report.totalModules}`, sub: `日均 ${report.days ? (report.totalModules / report.days).toFixed(2) : '0.00'}`, color: c.gold },
      { label: '累计欧非差值', val: NMT.utils.formatSigned(report.diff), sub: `理论 ${report.totalExpected.toFixed(1)}`, color: report.diff >= 0 ? c.pos : c.neg },
      { label: '折合总产出', val: report.totalProduction.toFixed(2), sub: `含 ${report.totalParts} 零件`, color: c.royalBlue },
      { label: '跑赢期望天数', val: report.days ? `${report.overExpectRate.toFixed(1)}%` : '--%', sub: `${report.overExpectDays}/${report.days} 天`, color: c.text }
    ];

    kpis.forEach((k, idx) => {
      const kx = 58 + idx * (kW + kGap);
      roundRect(ctx, kx, kpiY, kW, kH, 10);
      ctx.fillStyle = c.card;
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = c.sub;
      ctx.font = `600 15px ${FONT_SANS}`;
      ctx.fillText(k.label, kx + 16, kpiY + 32);
      ctx.fillStyle = k.color;
      ctx.font = `700 32px ${FONT_MONO}`;
      ctx.fillText(k.val, kx + 16, kpiY + 76);
      ctx.fillStyle = c.muted;
      ctx.font = `500 14px ${FONT_MONO}`;
      ctx.fillText(k.sub, kx + 16, kpiY + 104);
    });

    // 5. 6 Feats Grid
    const fY = 638;
    ctx.fillStyle = c.gold;
    ctx.font = `700 16px ${FONT_DISP}`;
    ctx.fillText('KINGDOM CHRONICLE // 皇家战功记录', 58, fY);

    const fGap = 14;
    const fW = (W - 116 - fGap * 2) / 3;
    const fH = 98;
    const feats = [
      { label: '全光头惨案', val: `${report.zeroDays} 天`, sub: `占比 ${report.zeroDayRate.toFixed(1)}%`, color: report.zeroDays > 0 ? c.neg : c.pos },
      { label: '单次 3+ 颗金光', val: `${report.tripleGoldCount} 次`, sub: '圣殿超级赐福', color: c.gold },
      { label: '单日 MVP 爆发', val: report.maxModulesDay ? `${report.maxModulesDay.totalModules} 模组` : '--', sub: report.maxModulesDay ? report.maxModulesDay.date : '-', color: c.pos },
      { label: '历史最黑一日', val: report.worstDay ? NMT.utils.formatSigned(report.worstDay.diff) : '--', sub: report.worstDay ? report.worstDay.date : '-', color: c.neg },
      { label: '最长连欧纪录', val: `${report.maxLuckyStreak} 天`, sub: '荣耀连胜', color: c.pos },
      { label: '最长连非纪录', val: `${report.maxUnluckyStreak} 天`, sub: '静待黎明', color: c.sub }
    ];

    feats.forEach((f, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const fx = 58 + col * (fW + fGap);
      const fy = fY + 18 + row * (fH + fGap);

      roundRect(ctx, fx, fy, fW, fH, 10);
      ctx.fillStyle = c.card;
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = c.muted;
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillText(f.label, fx + 16, fy + 28);
      ctx.fillStyle = f.color;
      ctx.font = `700 26px ${FONT_MONO}`;
      ctx.fillText(f.val, fx + 16, fy + 62);
      ctx.fillStyle = c.sub;
      ctx.font = `500 13px ${FONT_MONO}`;
      ctx.fillText(f.sub, fx + 16, fy + 85);
    });

    // 6. Sparkline Card
    const spY = 892;
    const spH = 222;
    roundRect(ctx, 58, spY, W - 116, spH, 12);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = c.gold;
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillText('累计欧非轨迹 (ROYAL TREASURY TRAJECTORY)', 82, spY + 34);
    drawSparkline(ctx, report.dailyPoints.slice(-45), 86, spY + 56, W - 172, 136, c.gold, c.muted, c.card, true);

    // Footer
    ctx.fillStyle = c.muted;
    ctx.font = `600 14px ${FONT_MONO}`;
    ctx.fillText('NIKKE MATERIAL TRACKER · CROWN EDITION', 58, H - 52);
    ctx.textAlign = 'right';
    ctx.fillStyle = c.gold;
    ctx.fillText('ANOMALY INTERCEPTION // KRAKEN', W - 58, H - 52);
    ctx.textAlign = 'left';
  }

  // ==========================================================================
  // TEMPLATE 4: 方舟经典档案卡 (960 × 1220, Theme-Synced)
  // ==========================================================================
  function drawArkTemplate(canvas, report, profile) {
    canvas.width = 960;
    canvas.height = 1220;
    const ctx = canvas.getContext('2d');
    const W = 960;
    const H = 1220;
    const c = getArkColors();
    const pct = report.days > 0 ? report.percentile : 50;

    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, W, H);

    const grad = ctx.createRadialGradient(140, 80, 20, 140, 80, 520);
    grad.addColorStop(0, c.accent + '22');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(24, 52); ctx.lineTo(24, 24); ctx.lineTo(52, 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W - 52, H - 24); ctx.lineTo(W - 24, H - 24); ctx.lineTo(W - 24, H - 52); ctx.stroke();

    drawChamferRect(ctx, 56, 56, 56, 56, 12);
    ctx.fillStyle = c.accent + '22';
    ctx.fill();
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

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
    ctx.font = `700 30px ${FONT_DISP}`;
    ctx.fillText('NIKKE // ARK RNG FORENSICS', 130, 82);
    ctx.fillStyle = c.muted;
    ctx.font = `500 18px ${FONT_SANS}`;
    ctx.fillText(`${getCommanderLabel()} · 定制模组欧非鉴定战报 · ${profile.name}`, 130, 110);

    ctx.textAlign = 'right';
    ctx.fillStyle = c.cyan;
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.fillText(NMT.utils.getTodayString(), W - 56, 82);
    ctx.fillStyle = c.muted;
    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillText(`${report.days} DAYS / ${report.totalRuns} RUNS`, W - 56, 108);
    ctx.textAlign = 'left';

    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(56, 138); ctx.lineTo(W - 56, 138); ctx.stroke();

    const toneColor = report.tier.tone === 'positive' ? c.pos : report.tier.tone === 'negative' ? c.neg : c.gold;
    roundRect(ctx, 56, 164, W - 112, 268, 14);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = toneColor + '66';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = toneColor;
    ctx.fillRect(56, 184, 6, 228);

    ctx.fillStyle = toneColor;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText(report.tier.enTag, 88, 206);
    ctx.fillStyle = c.text;
    ctx.font = `700 46px ${FONT_SANS}`;
    ctx.fillText(report.tier.badge, 88, 264);
    ctx.fillStyle = c.secondary;
    ctx.font = `500 20px ${FONT_SANS}`;
    ctx.fillText(report.tier.quote, 88, 304);

    const gx = 88, gy = 342, gw = W - 176;
    ctx.fillStyle = c.muted;
    ctx.font = `500 17px ${FONT_SANS}`;
    ctx.fillText('全服指挥官手气百分位', gx, gy);
    ctx.textAlign = 'right';
    ctx.fillStyle = toneColor;
    ctx.font = `700 28px ${FONT_MONO}`;
    ctx.fillText(`超越 ${pct.toFixed(1)}% 指挥官  (Z=${report.zScore >= 0 ? '+' : ''}${report.zScore.toFixed(2)}σ)`, gx + gw, gy + 2);
    ctx.textAlign = 'left';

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

    const nx = gx + (gw * pct) / 100;
    ctx.beginPath();
    ctx.arc(nx, gy + 28, 12, 0, Math.PI * 2);
    ctx.fillStyle = c.text;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = toneColor;
    ctx.stroke();

    const kpiY = 456, kpiGap = 16, kpiW = (W - 112 - kpiGap * 3) / 4, kpiH = 128;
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
      ctx.font = `600 16px ${FONT_SANS}`;
      ctx.fillText(k.label, kx + 18, kpiY + 34);
      ctx.fillStyle = k.color;
      ctx.font = `700 34px ${FONT_MONO}`;
      ctx.fillText(k.val, kx + 18, kpiY + 80);
      ctx.fillStyle = c.muted;
      ctx.font = `500 15px ${FONT_MONO}`;
      ctx.fillText(k.sub, kx + 18, kpiY + 108);
    });

    const featY = 612, fGap = 14, fW = (W - 112 - fGap * 2) / 3, fH = 104;
    ctx.fillStyle = c.muted;
    ctx.font = `700 16px ${FONT_DISP}`;
    ctx.fillText('HALL OF FAME & SHAME // 关键战绩档案', 56, featY);

    const feats = [
      { label: '全光头惨案 (0模组日)', val: `${report.zeroDays} 天`, sub: `占比 ${report.zeroDayRate.toFixed(1)}%`, color: report.zeroDays > 0 ? c.neg : c.pos },
      { label: '单次 3+ 颗极限金光', val: `${report.tripleGoldCount} 次`, sub: '1% 超级爆发次数', color: c.gold },
      { label: '单日 MVP 爆发', val: report.maxModulesDay ? `${report.maxModulesDay.totalModules} 模组` : '--', sub: report.maxModulesDay ? report.maxModulesDay.date : '-', color: c.pos },
      { label: '历史最黑一日', val: report.worstDay ? NMT.utils.formatSigned(report.worstDay.diff) : '--', sub: report.worstDay ? report.worstDay.date : '-', color: c.neg },
      { label: '最长连欧纪录', val: `${report.maxLuckyStreak} 天`, sub: '连续跑赢期望', color: c.pos },
      { label: '最长连非纪录', val: `${report.maxUnluckyStreak} 天`, sub: '连续低于期望', color: c.neg }
    ];

    feats.forEach((f, idx) => {
      const col = idx % 3, row = Math.floor(idx / 3);
      const fx = 56 + col * (fW + fGap), fy = featY + 18 + row * (fH + fGap);
      roundRect(ctx, fx, fy, fW, fH, 10);
      ctx.fillStyle = c.card;
      ctx.fill();
      ctx.strokeStyle = c.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = c.muted;
      ctx.font = `600 15px ${FONT_SANS}`;
      ctx.fillText(f.label, fx + 18, fy + 30);
      ctx.fillStyle = f.color;
      ctx.font = `700 28px ${FONT_MONO}`;
      ctx.fillText(f.val, fx + 18, fy + 66);
      ctx.fillStyle = c.secondary;
      ctx.font = `500 14px ${FONT_MONO}`;
      ctx.fillText(f.sub, fx + 18, fy + 90);
    });

    const spY = 880, spH = 226;
    roundRect(ctx, 56, spY, W - 112, spH, 12);
    ctx.fillStyle = c.card;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = c.secondary;
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillText('累计欧非差值走势曲线 (CUMULATIVE RNG TRAJECTORY)', 80, spY + 34);
    drawSparkline(ctx, report.dailyPoints.slice(-45), 84, spY + 58, W - 168, 136, report.diff >= 0 ? c.pos : c.neg, c.muted, c.text, NMT.store.state.theme === 'light');

    ctx.fillStyle = c.muted;
    ctx.font = `600 14px ${FONT_MONO}`;
    ctx.fillText('NIKKE MATERIAL TRACKER · ARK OS', 56, H - 50);
    ctx.textAlign = 'right';
    ctx.fillStyle = c.accent;
    ctx.fillText('ANOMALY INTERCEPTION // KRAKEN', W - 56, H - 50);
    ctx.textAlign = 'left';
  }

  // -------------------- Orchestration & Export --------------------
  async function renderPoster() {
    const canvas = document.getElementById('poster-canvas');
    if (!canvas) return;

    const report = NMT.calc.computeLuckReport(NMT.store.state.records);
    const profile = NMT.store.getActiveRuleProfile();

    const moodBox = document.getElementById('doro-mood-controls');
    if (moodBox) moodBox.classList.toggle('hidden', currentTemplate !== 'doro');

    if (currentTemplate === 'doro') {
      await drawDoroTemplate(canvas, report, profile);
    } else if (currentTemplate === 'scarlet') {
      await drawScarletTemplate(canvas, report, profile);
    } else if (currentTemplate === 'crown') {
      await drawCrownTemplate(canvas, report, profile);
    } else {
      drawArkTemplate(canvas, report, profile);
    }
  }

  function openPosterModal() {
    renderPoster();
    NMT.ui.openModal('modal-poster');
  }

  function downloadPoster() {
    const canvas = document.getElementById('poster-canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `nikke-${currentTemplate}-report-${NMT.utils.getTodayString()}.png`;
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
    try {
      commanderName = localStorage.getItem('nikke-commander-name') || '';
    } catch (e) {
      commanderName = '';
    }
    const nameInput = document.getElementById('poster-commander-name');
    if (nameInput) {
      nameInput.value = commanderName;
      nameInput.addEventListener('input', () => {
        commanderName = nameInput.value;
        try { localStorage.setItem('nikke-commander-name', commanderName); } catch (e) {}
        renderPoster();
      });
    }

    document.querySelectorAll('[data-poster-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentTemplate = btn.dataset.posterTpl;
        document.querySelectorAll('[data-poster-tpl]').forEach((b) => {
          const active = b.dataset.posterTpl === currentTemplate;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        renderPoster();
      });
    });

    document.querySelectorAll('[data-doro-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        doroMood = btn.dataset.doroMood;
        document.querySelectorAll('[data-doro-mood]').forEach((b) =>
          b.classList.toggle('active', b.dataset.doroMood === doroMood)
        );
        renderPoster();
      });
    });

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
