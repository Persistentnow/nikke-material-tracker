/* ==========================================================================
   Main Application Orchestrator V4 — 3-View Nav, Dual Rule Engine, Dynamic Runs
   ========================================================================== */
(function (NMT) {
  'use strict';

  window.addEventListener('error', (e) => {
    console.error('Unhandled error:', e.error || e.message);
  });

  window.addEventListener('unhandledrejection', (e) => {
    console.error('Unhandled rejection:', e.reason);
  });

  // Active form context (when editing an older record with a different rule/runCount,
  // form temporarily adopts that record's rule profile & runCount cleanly)
  let formRuleProfileId = 'cn_classic';
  let formRunCount = 3;

  // -------------------- 3-View Navigation --------------------
  function switchView(viewName) {
    const valid = ['workspace', 'luck', 'history'].includes(viewName) ? viewName : 'workspace';
    NMT.store.state.activeView = valid;

    document.querySelectorAll('[data-view]').forEach((btn) => {
      const active = btn.dataset.view === valid;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    ['workspace', 'luck', 'history'].forEach((v) => {
      document.getElementById(`view-${v}`)?.classList.toggle('hidden', v !== valid);
    });

    if (valid === 'workspace') {
      NMT.charts.render();
    } else if (valid === 'luck') {
      NMT.luck.render();
    } else if (valid === 'history') {
      renderHistory();
    }
  }

  // -------------------- Dynamic Run Cards (3 / 4 / 5 Runs & 1~9 Stages) --------------------
  function renderDynamicRunCards(prefillRuns = null) {
    const stack = document.getElementById('runs-stack');
    const quickBar = document.getElementById('quick-all-stage-btns');
    if (!stack) return;

    const profile = NMT.calc.getRuleProfile(formRuleProfileId);
    const defaultStage = profile.stages[NMT.store.state.settings.stageType]
      ? NMT.store.state.settings.stageType
      : profile.defaultStage;

    // 1. Quick-Apply-All-Stage Bar
    if (quickBar) {
      quickBar.innerHTML = '';
      for (let s = 1; s <= profile.maxStage; s++) {
        const key = String(s);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'stage-micro-btn';
        btn.textContent = `${key}阶`;
        btn.title = `将全部 ${formRunCount} 次设为 ${key} 阶段 (${profile.stages[key].parts}零件)`;
        btn.addEventListener('click', () => {
          const defParts = NMT.calc.getStageParts(key, profile.id);
          for (let i = 1; i <= formRunCount; i++) {
            setRunStage(i, key);
            const pEl = document.getElementById(`parts-${i}`);
            if (pEl) pEl.value = String(defParts);
          }
          updateLivePreview();
        });
        quickBar.appendChild(btn);
      }
    }

    // 2. Render Run 01 .. Run 0N
    stack.innerHTML = '';
    stack.classList.toggle('multi-runs', formRunCount >= 4);

    const frag = document.createDocumentFragment();
    for (let i = 1; i <= formRunCount; i++) {
      const seed = prefillRuns && prefillRuns[i - 1] ? prefillRuns[i - 1] : null;
      const runM = seed ? seed.m : 0;
      const runStage = seed && profile.stages[String(seed.stage)] ? String(seed.stage) : defaultStage;
      const runParts = seed ? seed.baseParts : NMT.calc.getStageParts(runStage, profile.id);

      const card = document.createElement('div');
      card.className = 'run-card';
      card.dataset.run = String(i);

      // Build compact 1..maxStage pills HTML
      let pillsHtml = '';
      for (let s = 1; s <= profile.maxStage; s++) {
        const key = String(s);
        pillsHtml += `<button type="button" class="stage-pill${key === runStage ? ' active' : ''}" data-stage="${key}" title="${key}阶段 (${profile.stages[key].parts}零件)">${key}</button>`;
      }

      card.innerHTML = `
        <div class="run-index">
          <span class="run-index-tag">RUN</span>
          <span class="run-index-num">${String(i).padStart(2, '0')}</span>
        </div>
        <div class="run-controls">
          <div class="run-top-row">
            <span class="run-field-label">定制模组</span>
            <div class="stepper">
              <button type="button" class="stepper-btn" data-step="-1" data-target="modules-${i}" aria-label="第${i}次模组减一">−</button>
              <input type="number" id="modules-${i}" class="stepper-input" min="0" value="${runM}" required aria-label="第${i}次模组数量">
              <button type="button" class="stepper-btn" data-step="1" data-target="modules-${i}" aria-label="第${i}次模组加一">+</button>
            </div>
          </div>
          <div class="run-top-row">
            <span class="run-field-label">阶段</span>
            <div class="stage-pills compact" data-stage-group="${i}">${pillsHtml}</div>
            <input type="hidden" id="stage-${i}" value="${runStage}">
          </div>
        </div>
        <div class="parts-box">
          <span class="run-field-label">零件数</span>
          <div class="parts-input-wrap">
            <svg width="13" height="13"><use href="#ico-shard"></use></svg>
            <input type="number" id="parts-${i}" class="parts-input" min="0" value="${runParts}" required aria-label="第${i}次零件数量">
          </div>
        </div>
      `;

      // Bind stepper buttons
      card.querySelectorAll('.stepper-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = card.querySelector(`#${btn.dataset.target}`);
          if (!target) return;
          const step = parseInt(btn.dataset.step, 10) || 0;
          target.value = String(Math.max(0, (parseInt(target.value, 10) || 0) + step));
          updateLivePreview();
        });
      });

      // Bind stage pills
      card.querySelectorAll('.stage-pill').forEach((pill) => {
        pill.addEventListener('click', () => {
          const st = pill.dataset.stage;
          setRunStage(i, st);
          const pInput = document.getElementById(`parts-${i}`);
          if (pInput) pInput.value = String(NMT.calc.getStageParts(st, profile.id));
          updateLivePreview();
        });
      });

      card.querySelector(`#modules-${i}`)?.addEventListener('input', updateLivePreview);
      card.querySelector(`#parts-${i}`)?.addEventListener('input', updateLivePreview);

      frag.appendChild(card);
    }

    stack.appendChild(frag);
    updateRuleHeaderBadges();
    updateLivePreview();
  }

  function setRunStage(runIndex, stage) {
    const s = String(stage);
    const hidden = document.getElementById(`stage-${runIndex}`);
    if (hidden) hidden.value = s;
    const group = document.querySelector(`.stage-pills[data-stage-group="${runIndex}"]`);
    if (group) {
      group.querySelectorAll('.stage-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.stage === s);
      });
    }
  }

  function updateRuleHeaderBadges() {
    const activeProfile = NMT.store.getActiveRuleProfile();
    const activeRuns = NMT.store.state.settings.dailyRuns || 3;

    const topBtn = document.getElementById('btn-open-settings');
    const topLabel = document.getElementById('topbar-rule-label');
    if (topBtn) topBtn.classList.toggle('is-global', activeProfile.id === 'global_v2');
    if (topLabel) topLabel.textContent = `${activeProfile.shortTag} · ${activeRuns}次`;

    const formProfile = NMT.calc.getRuleProfile(formRuleProfileId);
    const sub = document.getElementById('entry-rule-subtitle');
    if (sub) {
      sub.textContent = `${formProfile.name} · 1~${formProfile.maxStage}阶 · 每日 ${formRunCount} 次`;
    }
  }

  function syncBurstToggleVisual(autoReason = '') {
    const chk = document.getElementById('double-parts-check');
    const lbl = document.getElementById('burst-toggle-label');
    const tag = document.getElementById('burst-auto-tag');
    if (chk && lbl) lbl.classList.toggle('active', chk.checked);
    if (tag) {
      if (autoReason && chk && chk.checked) {
        tag.textContent = `自动命中 · ${autoReason}`;
        tag.classList.remove('hidden');
      } else {
        tag.classList.add('hidden');
      }
    }
  }

  function applyScheduledDoubleForCurrentDate() {
    if (NMT.store.state.editingId !== null) return;
    const dateVal = document.getElementById('record-date')?.value || NMT.utils.getTodayString();
    const chk = document.getElementById('double-parts-check');
    if (!chk) return;
    const res = NMT.calc.evaluateDoubleDate(dateVal);
    chk.checked = res.isDouble;
    syncBurstToggleVisual(res.isDouble ? res.reason : '');
    updateLivePreview();
  }

  function readSingleForm() {
    const runs = [];
    for (let i = 1; i <= formRunCount; i++) {
      runs.push({
        m: NMT.utils.clampInt(document.getElementById(`modules-${i}`)?.value, 0),
        stage: document.getElementById(`stage-${i}`)?.value || '7',
        parts: NMT.utils.clampInt(document.getElementById(`parts-${i}`)?.value, 0)
      });
    }
    return {
      date: document.getElementById('record-date')?.value || '',
      ruleProfile: formRuleProfileId,
      runs,
      isDouble: Boolean(document.getElementById('double-parts-check')?.checked)
    };
  }

  function updateDateExistsBanner() {
    const banner = document.getElementById('date-exists-banner');
    if (!banner) return;
    if (NMT.store.state.editingId !== null) {
      banner.classList.add('hidden');
      return;
    }
    const dateVal = document.getElementById('record-date')?.value;
    banner.classList.toggle('hidden', !(dateVal && NMT.store.findByDate(dateVal)));
  }

  function updateLivePreview() {
    const raw = readSingleForm();
    const preview = NMT.calc.buildRecord(raw);
    const diffNum = parseFloat(preview.diff);

    const expEl = document.getElementById('realtime-expectation');
    const prodEl = document.getElementById('realtime-production');
    const diffEl = document.getElementById('realtime-difference');

    if (expEl) expEl.textContent = preview.stageExpectation.toFixed(2);
    if (prodEl) prodEl.textContent = preview.totalProduction;
    if (diffEl) {
      diffEl.textContent = NMT.utils.formatSigned(diffNum, 2);
      diffEl.className = `live-metric-val ${diffNum >= 0 ? 'text-positive' : 'text-negative'}`;
    }
  }

  function resetSingleForm(keepDate = false) {
    NMT.store.state.editingId = null;
    formRuleProfileId = NMT.store.state.settings.ruleProfile || 'cn_classic';
    formRunCount = NMT.store.state.settings.dailyRuns || 3;

    if (!keepDate) {
      const dateEl = document.getElementById('record-date');
      if (dateEl) dateEl.value = NMT.utils.getTodayString();
    }

    document.getElementById('edit-mode-banner')?.classList.add('hidden');
    const submitText = document.getElementById('submit-btn-text');
    if (submitText) submitText.textContent = '提交今日记录';

    renderDynamicRunCards(null);
    applyScheduledDoubleForCurrentDate();
    updateDateExistsBanner();
  }

  function startEditRecord(id) {
    const rec = NMT.store.findById(id);
    if (!rec) return;

    switchView('workspace');
    if (NMT.store.state.entryMode !== 'single') {
      setEntryMode('single');
    }

    NMT.store.state.editingId = rec.id;
    const runs = NMT.calc.getRecordRuns(rec);
    formRuleProfileId = rec.ruleProfile || 'cn_classic';
    formRunCount = runs.length;

    document.getElementById('record-date').value = rec.date;
    const chk = document.getElementById('double-parts-check');
    if (chk) chk.checked = Boolean(rec.isDouble);
    syncBurstToggleVisual();

    renderDynamicRunCards(runs);

    const banner = document.getElementById('edit-mode-banner');
    const lbl = document.getElementById('edit-mode-label');
    if (lbl) lbl.textContent = `正在编辑 ${rec.date} 的记录（${NMT.calc.getRuleProfile(formRuleProfileId).shortTag} · ${formRunCount}次）`;
    if (banner) banner.classList.remove('hidden');
    document.getElementById('date-exists-banner')?.classList.add('hidden');

    const submitText = document.getElementById('submit-btn-text');
    if (submitText) submitText.textContent = '更新此条记录';

    document.getElementById('entry-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    NMT.ui.showToast(`已载入 ${rec.date} 的记录`, 'info');
  }

  function handleSingleSubmit(e) {
    e.preventDefault();
    const raw = readSingleForm();
    const check = NMT.utils.validateRecordInput(raw);
    if (!check.isValid) {
      NMT.ui.showToast(check.errors.join('；'), 'error');
      return;
    }

    const editingId = NMT.store.state.editingId;
    if (editingId !== null) {
      const conflict = NMT.store.findByDate(raw.date);
      if (conflict && conflict.id !== editingId) {
        NMT.ui.showToast(`日期 ${raw.date} 已被另一条记录占用`, 'error');
        return;
      }
      const built = NMT.calc.buildRecord(raw, editingId);
      NMT.store.updateRecord(editingId, built);
      NMT.ui.showToast(`${raw.date} 记录已更新`, 'success');
      resetSingleForm();
    } else {
      if (NMT.store.findByDate(raw.date)) {
        NMT.ui.showToast(`${raw.date} 已有记录，可点击上方「加载编辑」修改`, 'warning');
        updateDateExistsBanner();
        return;
      }
      const built = NMT.calc.buildRecord(raw);
      NMT.store.addRecords([built]);
      NMT.ui.showToast(
        `${raw.date} 已入库（模组 ${built.totalModules} / 差值 ${NMT.utils.formatSigned(parseFloat(built.diff))}）`,
        'success'
      );
      resetSingleForm();
    }

    refreshAll();
  }

  // -------------------- KPI & Monthly Rendering --------------------
  function renderStats() {
    const { records, statsView, expectations } = NMT.store.state;
    const summary = NMT.calc.computeSummary(records);

    const navCount = document.getElementById('nav-history-count');
    if (navCount) navCount.textContent = String(records.length);

    document.getElementById('kpi-days-badge').textContent = `${summary.days} 天`;
    document.getElementById('kpi-actual-total').textContent = summary.totalModules.toFixed(2);
    document.getElementById('kpi-actual-avg').textContent = `${summary.avgModules.toFixed(2)} / 日`;

    document.getElementById('kpi-expected-total').textContent = summary.totalExpected.toFixed(2);
    document.getElementById('kpi-expected-avg').textContent = `${summary.avgExpected.toFixed(2)} / 日`;

    const targetLabel = statsView === 'monthly'
      ? `月标 ${expectations.monthly.toFixed(1)}`
      : `日标 ${expectations.daily.toFixed(2)}`;
    document.getElementById('kpi-target-badge').textContent = targetLabel;

    const diffEl = document.getElementById('kpi-diff-total');
    const diffCard = document.getElementById('kpi-diff-card');
    const luckBadge = document.getElementById('kpi-luck-badge');
    const ratioEl = document.getElementById('kpi-yield-ratio');

    diffEl.textContent = NMT.utils.formatSigned(summary.diff, 2);
    diffEl.className = `kpi-value ${summary.days === 0 ? '' : (summary.diff >= 0 ? 'text-positive' : 'text-negative')}`;
    diffCard.classList.toggle('is-negative', summary.days > 0 && summary.diff < 0);

    luckBadge.textContent = summary.luckStatus.label;
    luckBadge.className = `kpi-badge ${summary.luckStatus.tone}`;
    ratioEl.textContent = summary.totalExpected > 0 ? `${summary.yieldRatio.toFixed(1)}%` : '--%';

    document.getElementById('kpi-parts-badge').textContent = `${summary.totalParts} 零件`;
    document.getElementById('kpi-production-total').textContent = summary.totalProduction.toFixed(2);
    document.getElementById('kpi-production-avg').textContent = `${summary.avgProduction.toFixed(2)} / 日`;

    const monthlyPanel = document.getElementById('monthly-panel');
    const monthlyContainer = document.getElementById('monthly-stats-container');
    if (statsView === 'monthly') {
      const groups = NMT.calc.computeMonthlyGroups(records);
      monthlyPanel.classList.remove('hidden');
      monthlyContainer.innerHTML = '';

      if (!groups.length) {
        monthlyContainer.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><p>暂无月度统计数据</p></div>';
      } else {
        const frag = document.createDocumentFragment();
        groups.forEach((g) => {
          const card = document.createElement('article');
          card.className = 'month-card';
          const diffClass = g.diff >= 0 ? 'text-positive' : 'text-negative';
          const targetPct = expectations.monthly > 0
            ? Math.min(100, Math.round((g.totalModules / expectations.monthly) * 100))
            : g.coveragePct;

          card.innerHTML = `
            <div class="month-card-head">
              <span class="month-card-title"></span>
              <span class="month-card-days"></span>
            </div>
            <div class="progress-track" title="记录覆盖率 ${g.coveragePct}%">
              <div class="progress-fill" style="width:${targetPct}%"></div>
            </div>
            <div class="month-metrics">
              <div class="month-metric"><span>实际模组</span><strong>${g.totalModules.toFixed(2)}</strong></div>
              <div class="month-metric"><span>理论期望</span><strong>${g.totalExpected.toFixed(2)}</strong></div>
              <div class="month-metric"><span>月度差值</span><strong class="${diffClass}">${NMT.utils.formatSigned(g.diff)}</strong></div>
              <div class="month-metric"><span>日均模组</span><strong>${g.avgDailyModules.toFixed(2)}</strong></div>
              <div class="month-metric"><span>折合总产</span><strong class="text-cyan">${g.totalProduction.toFixed(2)}</strong></div>
              <div class="month-metric"><span>日均折合</span><strong>${g.avgDailyProduction.toFixed(2)}</strong></div>
            </div>
          `;
          card.querySelector('.month-card-title').textContent = g.monthLabel;
          card.querySelector('.month-card-days').textContent = `${g.days} / ${g.daysInMonth} 天`;
          frag.appendChild(card);
        });
        monthlyContainer.appendChild(frag);
      }
    } else {
      monthlyPanel.classList.add('hidden');
    }
  }

  // -------------------- History Table & Pagination --------------------
  function updateSelectionUI(pageRecords) {
    const selected = NMT.store.state.selectedIds;
    const bar = document.getElementById('selection-bar');
    const countLabel = document.getElementById('selected-count-label');
    const headAll = document.getElementById('head-select-all');
    const barAll = document.getElementById('select-all-bar');

    if (bar) bar.classList.toggle('visible', selected.size > 0);
    if (countLabel) countLabel.textContent = `已选择 ${selected.size} 条`;

    const allOnPageSelected = pageRecords.length > 0 && pageRecords.every((r) => selected.has(r.id));
    if (headAll) headAll.checked = allOnPageSelected;
    if (barAll) barAll.checked = allOnPageSelected;
  }

  function renderHistory() {
    const tbody = document.getElementById('history-table-body');
    const emptyEl = document.getElementById('history-empty-state');
    const emptyText = document.getElementById('history-empty-text');
    const subtitle = document.getElementById('history-count-subtitle');
    const pagBar = document.getElementById('pagination-bar');
    if (!tbody) return;

    const { filters, pagination, selectedIds, records } = NMT.store.state;
    const hasFilter = Boolean(filters.startDate || filters.endDate || filters.stage || filters.ruleProfile || filters.search);
    document.getElementById('btn-clear-filters')?.classList.toggle('hidden', !hasFilter);

    const list = NMT.store.getFilteredAndSortedRecords();
    if (subtitle) {
      subtitle.textContent = hasFilter
        ? `MISSION LOG // 筛选命中 ${list.length} / 总计 ${records.length} 条`
        : `MISSION LOG // 共 ${records.length} 条记录`;
    }

    tbody.innerHTML = '';

    if (list.length === 0) {
      emptyEl.classList.remove('hidden');
      emptyText.textContent = hasFilter ? '当前筛选条件下没有匹配的记录' : '暂无历史记录，请在「工作台」录入第一条数据';
      pagBar.classList.add('hidden');
      updateSelectionUI([]);
      return;
    }

    emptyEl.classList.add('hidden');

    const totalPages = Math.max(1, Math.ceil(list.length / pagination.pageSize));
    if (pagination.page > totalPages) pagination.page = totalPages;
    if (pagination.page < 1) pagination.page = 1;

    const start = (pagination.page - 1) * pagination.pageSize;
    const pageRecords = list.slice(start, start + pagination.pageSize);
    const frag = document.createDocumentFragment();

    pageRecords.forEach((rec) => {
      const m = NMT.calc.getRecordDisplayMetrics(rec);
      const tr = document.createElement('tr');
      if (selectedIds.has(rec.id)) tr.classList.add('selected');

      const tdSel = document.createElement('td');
      tdSel.style.textAlign = 'center';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'tactical-check';
      chk.checked = selectedIds.has(rec.id);
      chk.setAttribute('aria-label', `选择 ${rec.date}`);
      chk.addEventListener('change', () => {
        if (chk.checked) { selectedIds.add(rec.id); tr.classList.add('selected'); }
        else { selectedIds.delete(rec.id); tr.classList.remove('selected'); }
        updateSelectionUI(pageRecords);
      });
      tdSel.appendChild(chk);

      const tdDate = document.createElement('td');
      tdDate.className = 'mono';
      tdDate.style.fontWeight = '600';
      tdDate.textContent = rec.date;

      const tdRule = document.createElement('td');
      const rTag = document.createElement('span');
      rTag.className = `rule-tag${m.profileId === 'global_v2' ? ' global' : ''}`;
      rTag.textContent = `${m.profileShortTag}·${m.runCount}次`;
      tdRule.appendChild(rTag);

      const tdStage = document.createElement('td');
      const chip = document.createElement('span');
      const isTopTier = m.runs.every((r) => Number(r.stage) >= 7);
      chip.className = `stage-chip${isTopTier ? ' s7' : ''}`;
      chip.textContent = m.stageDisplay;
      tdStage.appendChild(chip);

      const tdBreakdown = document.createElement('td');
      tdBreakdown.className = 'mono mobile-hide text-muted';
      tdBreakdown.style.fontSize = '0.78rem';
      tdBreakdown.textContent = m.modulesBreakdown;

      const tdParts = document.createElement('td');
      tdParts.className = 'num-col';
      tdParts.appendChild(document.createTextNode(String(m.parts)));
      if (rec.isDouble) {
        const b = document.createElement('span');
        b.className = 'burst-pill';
        b.textContent = '2X';
        tdParts.appendChild(b);
      }

      const mkNum = (val, mobileHide = false, extraClass = '') => {
        const td = document.createElement('td');
        td.className = `num-col${mobileHide ? ' mobile-hide' : ''}${extraClass ? ' ' + extraClass : ''}`;
        td.textContent = String(val);
        return td;
      };

      const tdTotalMod = mkNum(m.totalModules, false, 'text-accent');
      tdTotalMod.style.fontWeight = '700';

      const tdPartsMod = mkNum(m.partsToMod.toFixed(2), true);
      const tdTotalProd = mkNum(m.totalProduction.toFixed(2), true, 'text-cyan');

      const tdDiff = document.createElement('td');
      tdDiff.className = 'num-col';
      const pill = document.createElement('span');
      pill.className = `diff-pill ${m.diff >= 0 ? 'pos' : 'neg'}`;
      pill.textContent = NMT.utils.formatSigned(m.diff, 2);
      tdDiff.appendChild(pill);

      const tdAct = document.createElement('td');
      tdAct.style.textAlign = 'right';
      const actWrap = document.createElement('div');
      actWrap.className = 'row-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'row-action-btn';
      editBtn.title = '编辑';
      editBtn.innerHTML = '<svg width="14" height="14"><use href="#ico-edit"></use></svg>';
      editBtn.addEventListener('click', () => startEditRecord(rec.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'row-action-btn del';
      delBtn.title = '删除';
      delBtn.innerHTML = '<svg width="14" height="14"><use href="#ico-trash"></use></svg>';
      delBtn.addEventListener('click', () => deleteRecordsWithUndo([rec.id], `确定删除 ${rec.date} 的记录吗？`));

      actWrap.append(editBtn, delBtn);
      tdAct.appendChild(actWrap);

      tr.append(tdSel, tdDate, tdRule, tdStage, tdBreakdown, tdParts, tdTotalMod, tdPartsMod, tdTotalProd, tdDiff, tdAct);
      frag.appendChild(tr);
    });

    tbody.appendChild(frag);
    updateSelectionUI(pageRecords);
    renderPagination(list.length, totalPages);
  }

  function renderPagination(totalItems, totalPages) {
    const bar = document.getElementById('pagination-bar');
    if (!bar) return;

    const { page, pageSize } = NMT.store.state.pagination;
    if (totalItems <= 15 && pageSize === 15) {
      bar.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden');
    bar.innerHTML = '';

    const sizeWrap = document.createElement('div');
    sizeWrap.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const sel = document.createElement('select');
    sel.className = 'select mono';
    sel.style.cssText = 'width:auto;padding:4px 8px;font-size:0.78rem;';
    [15, 20, 30, 50].forEach((n) => {
      const opt = document.createElement('option');
      opt.value = String(n);
      opt.textContent = `${n} 条/页`;
      if (n === pageSize) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => {
      NMT.store.state.pagination.pageSize = parseInt(sel.value, 10);
      NMT.store.state.pagination.page = 1;
      renderHistory();
    });
    const info = document.createElement('span');
    info.className = 'mono';
    info.textContent = `第 ${page}/${totalPages} 页 · 共 ${totalItems} 条`;
    sizeWrap.append(sel, info);

    const pagesWrap = document.createElement('div');
    pagesWrap.className = 'pagination-pages';
    const addBtn = (label, targetPage, disabled, active = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `page-btn${active ? ' active' : ''}`;
      b.textContent = label;
      b.disabled = disabled;
      b.addEventListener('click', () => {
        NMT.store.state.pagination.page = targetPage;
        renderHistory();
      });
      pagesWrap.appendChild(b);
    };

    addBtn('«', 1, page === 1);
    addBtn('‹', page - 1, page === 1);
    const maxVis = 5;
    let pStart = Math.max(1, page - 2);
    let pEnd = Math.min(totalPages, pStart + maxVis - 1);
    if (pEnd - pStart < maxVis - 1) pStart = Math.max(1, pEnd - maxVis + 1);
    for (let i = pStart; i <= pEnd; i++) addBtn(String(i), i, false, i === page);
    addBtn('›', page + 1, page === totalPages);
    addBtn('»', totalPages, page === totalPages);

    bar.append(sizeWrap, pagesWrap);
  }

  async function deleteRecordsWithUndo(ids, message) {
    const ok = await NMT.ui.confirmDialog({
      title: '删除记录',
      message,
      confirmLabel: '确认删除',
      danger: true
    });
    if (!ok) return;

    const deleted = NMT.store.deleteRecordsByIds(ids);
    if (deleted > 0) {
      if (ids.includes(NMT.store.state.editingId)) resetSingleForm();
      refreshAll();
      NMT.ui.showToast(`已删除 ${deleted} 条记录`, 'success', {
        duration: 9000,
        action: {
          label: '撤销删除',
          onClick: () => {
            const restored = NMT.store.undoLastDeletion();
            if (restored > 0) {
              refreshAll();
              NMT.ui.showToast(`已恢复 ${restored} 条记录`, 'success');
            }
          }
        }
      });
    }
  }

  // -------------------- Entry Mode & Rule/Settings Modal --------------------
  function setEntryMode(mode) {
    NMT.store.state.entryMode = mode;
    const isBatch = mode === 'batch';

    document.querySelectorAll('[data-entry-mode]').forEach((btn) => {
      const active = btn.dataset.entryMode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.getElementById('single-entry-form')?.classList.toggle('hidden', isBatch);
    document.getElementById('batch-entry-panel')?.classList.toggle('hidden', !isBatch);
    document.getElementById('cockpit-grid')?.classList.toggle('batch-expanded', isBatch);
  }

  function syncSettingsModalFields() {
    const { expectations, settings, statsView } = NMT.store.state;
    const profile = NMT.store.getActiveRuleProfile();

    // Highlight rule card
    document.querySelectorAll('[data-rule-card]').forEach((card) => {
      card.classList.toggle('active', card.dataset.ruleCard === profile.id);
    });

    // Sync daily runs buttons
    document.querySelectorAll('[data-daily-runs]').forEach((btn) => {
      const cnt = Number(btn.dataset.dailyRuns);
      const allowed = profile.allowedRuns.includes(cnt);
      btn.disabled = !allowed;
      btn.classList.toggle('active', cnt === settings.dailyRuns);
      btn.style.opacity = allowed ? '1' : '0.35';
    });

    // Stage reference strip
    const refStrip = document.getElementById('stage-ref-strip');
    if (refStrip) {
      refStrip.innerHTML = '';
      for (let s = 1; s <= profile.maxStage; s++) {
        const key = String(s);
        const cfg = profile.stages[key];
        const chip = document.createElement('span');
        chip.className = 'stage-ref-chip';
        chip.innerHTML = `<strong>${key}阶</strong> ${cfg.parts}件 / ${(cfg.normal * settings.dailyRuns).toFixed(2)}日均`;
        refStrip.appendChild(chip);
      }
    }

    // Stage select for smart calculator
    const stageEl = document.getElementById('stage-type');
    if (stageEl) {
      stageEl.innerHTML = '';
      for (let s = profile.maxStage; s >= 1; s--) {
        const key = String(s);
        const cfg = profile.stages[key];
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = `${key}阶段 (单次 ${cfg.parts}零件 · 日均 ${(cfg.normal * settings.dailyRuns).toFixed(2)})`;
        stageEl.appendChild(opt);
      }
      stageEl.value = profile.stages[settings.stageType] ? settings.stageType : profile.defaultStage;
    }

    const typeEl = document.getElementById('expectation-type');
    const valEl = document.getElementById('expectation-value');
    const dblEl = document.getElementById('double-days');
    const normEl = document.getElementById('normal-days');

    if (typeEl) typeEl.value = statsView;
    if (valEl) valEl.value = (statsView === 'monthly' ? expectations.monthly : expectations.daily).toFixed(2);
    if (dblEl) dblEl.value = String(settings.doubleDays);
    if (normEl) normEl.value = String(settings.normalDays);

    updateSmartFormulaPreview();
  }

  function updateSmartFormulaPreview() {
    const dbl = NMT.utils.clampInt(document.getElementById('double-days')?.value, 0);
    const norm = NMT.utils.clampInt(document.getElementById('normal-days')?.value, 0);
    const stage = document.getElementById('stage-type')?.value || '7';
    const { ruleProfile, dailyRuns } = NMT.store.state.settings;
    const res = NMT.calc.computeSmartMonthlyExpectation(stage, norm, dbl, ruleProfile, dailyRuns);

    const el = document.getElementById('monthly-calc-formula');
    if (el) {
      el.textContent = `公式（${dailyRuns}次/日）：${norm}普 × ${res.normalDaily.toFixed(2)} + ${dbl}双倍 × ${res.doubleDaily.toFixed(2)} = ${res.monthlyTotal.toFixed(2)} 模组/月（含零件约 ${res.monthlyTotalWithParts.toFixed(1)}）`;
    }
  }

  function applyActiveRuleChange(profileId, customRuns = null) {
    NMT.store.setRuleProfile(profileId, customRuns);
    const profile = NMT.store.getActiveRuleProfile();
    const runs = NMT.store.state.settings.dailyRuns;

    if (NMT.store.state.editingId === null) {
      formRuleProfileId = profile.id;
      formRunCount = runs;
      renderDynamicRunCards(null);
    } else {
      updateRuleHeaderBadges();
    }

    NMT.batch.syncRuleOptions();
    syncSettingsModalFields();
    refreshAll();
    NMT.ui.showToast(`已切换规则：${profile.name}（1~${profile.maxStage}阶 · 每日 ${runs} 次）`, 'info');
  }

  function loadDemoData() {
    const { ruleProfile, dailyRuns } = NMT.store.state.settings;
    const existing = new Set(NMT.store.state.records.map((r) => r.date));
    const demo = NMT.calc.generateDemoRecords(ruleProfile, dailyRuns).filter((r) => !existing.has(r.date));
    if (!demo.length) {
      NMT.ui.showToast('最近 21 天均已有记录，无需重复载入', 'info');
      return;
    }
    NMT.store.addRecords(demo);
    NMT.ui.closeModal('modal-io');
    refreshAll();
    NMT.ui.showToast(`已载入 ${demo.length} 天演示数据（含光头日与3颗极限金光样本）`, 'success');
  }

  // -------------------- Full UI Sync --------------------
  function refreshAll() {
    updateRuleHeaderBadges();
    renderStats();
    renderHistory();
    NMT.charts.render();
    NMT.luck.render();
    updateDateExistsBanner();
  }

  // -------------------- Event Wiring --------------------
  function bindEvents() {
    // 3-View Navigation
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.getElementById('btn-jump-luck')?.addEventListener('click', () => switchView('luck'));

    // Theme buttons
    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => NMT.ui.applyTheme(btn.dataset.theme));
    });

    // Topbar modals
    const setSettingsTab = (tabName) => {
      document.querySelectorAll('[data-settings-tab]').forEach((b) => {
        const active = b.dataset.settingsTab === tabName;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.getElementById('settings-tab-rules')?.classList.toggle('hidden', tabName !== 'rules');
      document.getElementById('settings-tab-schedule')?.classList.toggle('hidden', tabName !== 'schedule');
      if (tabName === 'schedule') renderScheduleUI();
    };

    document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setSettingsTab(btn.dataset.settingsTab));
    });

    document.getElementById('btn-open-settings')?.addEventListener('click', () => {
      syncSettingsModalFields();
      setSettingsTab('rules');
      NMT.ui.openModal('modal-settings');
    });
    document.getElementById('btn-open-double-schedule')?.addEventListener('click', () => {
      syncSettingsModalFields();
      setSettingsTab('schedule');
      NMT.ui.openModal('modal-settings');
    });
    document.getElementById('btn-open-monthly-calc')?.addEventListener('click', () => {
      syncSettingsModalFields();
      setSettingsTab('rules');
      document.getElementById('expectation-type').value = 'monthly';
      document.getElementById('expectation-value').value = NMT.store.state.expectations.monthly.toFixed(2);
      NMT.ui.openModal('modal-settings');
    });
    document.getElementById('btn-open-io')?.addEventListener('click', () => NMT.ui.openModal('modal-io'));

    // -------------------- Full Burst Double Schedule Controls --------------------
    const todayParts = NMT.utils.extractDateParts(NMT.utils.getTodayString());
    let calYear = todayParts.year;
    let calMonth = todayParts.month;

    const getSchedule = () => NMT.store.state.settings.doubleSchedule;

    const renderScheduleCalendar = () => {
      const grid = document.getElementById('sched-mini-cal');
      const titleEl = document.getElementById('sched-cal-title');
      const sumEl = document.getElementById('sched-cal-summary');
      if (!grid) return;

      const sched = getSchedule();
      const stats = NMT.calc.countMonthDoubleDays(calYear, calMonth, sched);
      if (titleEl) titleEl.textContent = `${calYear}年 ${calMonth}月 双倍预览`;
      if (sumEl) sumEl.textContent = `本月 ${stats.doubleDays} 天双倍 / ${stats.normalDays} 天普通`;

      grid.innerHTML = '';
      ['一', '二', '三', '四', '五', '六', '日'].forEach((w) => {
        const h = document.createElement('div');
        h.className = 'cal-dow';
        h.textContent = w;
        grid.appendChild(h);
      });

      const firstDow = new Date(Date.UTC(calYear, calMonth - 1, 1, 12, 0, 0)).getUTCDay(); // 0=Sun..6=Sat
      const padLeft = firstDow === 0 ? 6 : firstDow - 1;
      for (let p = 0; p < padLeft; p++) {
        const empty = document.createElement('div');
        empty.className = 'cal-empty';
        grid.appendChild(empty);
      }

      const todayStr = NMT.utils.getTodayString();
      for (let d = 1; d <= stats.daysInMonth; d++) {
        const dateStr = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const evalRes = NMT.calc.evaluateDoubleDate(dateStr, sched);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cal-day';
        if (evalRes.isDouble) {
          btn.classList.add('is-double');
          if (evalRes.source === 'range' || evalRes.source === 'extra') btn.classList.add('is-range');
        } else if (evalRes.source === 'excluded') {
          btn.classList.add('is-excluded');
        }
        if (dateStr === todayStr) btn.classList.add('is-today');
        btn.textContent = String(d);
        btn.title = evalRes.isDouble ? `${dateStr}：${evalRes.reason}（点击可取消该日双倍）` : `${dateStr}：普通日（点击可设为临时双倍）`;

        btn.addEventListener('click', () => {
          toggleSingleCalendarDate(dateStr);
        });
        grid.appendChild(btn);
      }
    };

    const toggleSingleCalendarDate = (dateStr) => {
      const sched = getSchedule();
      const currently = NMT.calc.evaluateDoubleDate(dateStr, sched);

      // Remove from both override lists first
      sched.extraDates = sched.extraDates.filter((d) => d !== dateStr);
      sched.excludedDates = sched.excludedDates.filter((d) => d !== dateStr);

      // Check base rule (ranges + weekdays) without single-day overrides
      const baseEval = NMT.calc.evaluateDoubleDate(dateStr, { ...sched, extraDates: [], excludedDates: [] });

      if (currently.isDouble) {
        // User wants it OFF -> if base rule says ON, add to excludedDates
        if (baseEval.isDouble) sched.excludedDates.push(dateStr);
      } else {
        // User wants it ON -> if base rule says OFF, add to extraDates
        if (!baseEval.isDouble) sched.extraDates.push(dateStr);
      }

      NMT.store.save();
      renderScheduleUI();
      applyScheduledDoubleForCurrentDate();
    };

    const renderScheduleRanges = () => {
      const list = document.getElementById('sched-range-list');
      if (!list) return;
      const sched = getSchedule();
      list.innerHTML = '';

      if (!sched.ranges.length) {
        list.innerHTML = '<div style="font-size:0.74rem;color:var(--text-muted);padding:4px 2px;">暂无特殊节日区间，可通过上方表单或快捷按钮一键添加（如周年庆、春节、元旦双倍）</div>';
        return;
      }

      sched.ranges.forEach((r) => {
        const item = document.createElement('div');
        item.className = 'sched-range-item';
        const left = document.createElement('div');
        left.innerHTML = `<span class="sched-range-name"></span> <span class="sched-range-dates"></span>`;
        left.querySelector('.sched-range-name').textContent = r.name || '节日双倍';
        left.querySelector('.sched-range-dates').textContent = `${r.start} ~ ${r.end}`;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'row-action-btn del';
        delBtn.title = '移除该活动区间';
        delBtn.innerHTML = '<svg width="13" height="13"><use href="#ico-trash"></use></svg>';
        delBtn.addEventListener('click', () => {
          sched.ranges = sched.ranges.filter((x) => x.id !== r.id);
          NMT.store.save();
          renderScheduleUI();
          applyScheduledDoubleForCurrentDate();
        });

        item.append(left, delBtn);
        list.appendChild(item);
      });
    };

    const renderScheduleUI = () => {
      const sched = getSchedule();
      const autoChk = document.getElementById('sched-auto-enabled');
      if (autoChk) autoChk.checked = Boolean(sched.autoEnabled);

      document.querySelectorAll('#sched-weekday-pills .wd-pill').forEach((btn) => {
        btn.classList.toggle('active', sched.weekdays.includes(Number(btn.dataset.wd)));
      });

      const startInput = document.getElementById('sched-range-start');
      const endInput = document.getElementById('sched-range-end');
      if (startInput && !startInput.value) startInput.value = NMT.utils.getTodayString();
      if (endInput && !endInput.value) endInput.value = NMT.utils.shiftDateString(NMT.utils.getTodayString(), 2);

      renderScheduleRanges();
      renderScheduleCalendar();
    };

    document.getElementById('sched-auto-enabled')?.addEventListener('change', (e) => {
      getSchedule().autoEnabled = e.target.checked;
      NMT.store.save();
      renderScheduleCalendar();
      applyScheduledDoubleForCurrentDate();
    });

    document.querySelectorAll('#sched-weekday-pills .wd-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wd = Number(btn.dataset.wd);
        const sched = getSchedule();
        if (sched.weekdays.includes(wd)) {
          sched.weekdays = sched.weekdays.filter((x) => x !== wd);
        } else {
          sched.weekdays.push(wd);
        }
        NMT.store.save();
        renderScheduleUI();
        applyScheduledDoubleForCurrentDate();
      });
    });

    const addFestivalRange = (name, start, end) => {
      if (!start || !end) {
        NMT.ui.showToast('请选择活动的起止日期', 'warning');
        return;
      }
      if (start > end) {
        NMT.ui.showToast('活动开始日期不能晚于结束日期', 'error');
        return;
      }
      const sched = getSchedule();
      sched.ranges.push({
        id: Date.now() + Math.random(),
        name: (name || '节日全爆裂').trim(),
        start,
        end
      });
      NMT.store.save();
      const sp = NMT.utils.extractDateParts(start);
      if (sp) { calYear = sp.year; calMonth = sp.month; }
      renderScheduleUI();
      applyScheduledDoubleForCurrentDate();
      NMT.ui.showToast(`已添加双倍活动：${name || '节日全爆裂'}（${start} ~ ${end}）`, 'success');
    };

    document.getElementById('btn-add-sched-range')?.addEventListener('click', () => {
      const nameEl = document.getElementById('sched-range-name');
      const startEl = document.getElementById('sched-range-start');
      const endEl = document.getElementById('sched-range-end');
      addFestivalRange(nameEl?.value || '节日双倍', startEl?.value, endEl?.value);
      if (nameEl) nameEl.value = '';
    });

    document.getElementById('btn-preset-next-7d')?.addEventListener('click', () => {
      const today = NMT.utils.getTodayString();
      addFestivalRange('7日活动全爆裂', today, NMT.utils.shiftDateString(today, 6));
    });

    document.getElementById('btn-preset-newyear')?.addEventListener('click', () => {
      const nextYear = todayParts.month === 12 ? todayParts.year + 1 : todayParts.year;
      addFestivalRange(`${nextYear} 元旦双倍`, `${nextYear}-01-01`, `${nextYear}-01-03`);
    });

    document.getElementById('btn-cal-prev')?.addEventListener('click', () => {
      calMonth -= 1;
      if (calMonth < 1) { calMonth = 12; calYear -= 1; }
      renderScheduleCalendar();
    });

    document.getElementById('btn-cal-next')?.addEventListener('click', () => {
      calMonth += 1;
      if (calMonth > 12) { calMonth = 1; calYear += 1; }
      renderScheduleCalendar();
    });

    document.getElementById('btn-clear-cal-overrides')?.addEventListener('click', () => {
      const sched = getSchedule();
      sched.extraDates = [];
      sched.excludedDates = [];
      NMT.store.save();
      renderScheduleCalendar();
      applyScheduledDoubleForCurrentDate();
      NMT.ui.showToast('已清除全部单日微调标记', 'info');
    });

    document.getElementById('btn-sync-month-days')?.addEventListener('click', () => {
      const nowP = NMT.utils.extractDateParts(NMT.utils.getTodayString());
      const cnt = NMT.calc.countMonthDoubleDays(nowP.year, nowP.month, getSchedule());
      NMT.store.state.settings.doubleDays = cnt.doubleDays;
      NMT.store.state.settings.normalDays = cnt.normalDays;
      NMT.store.save();
      document.getElementById('double-days').value = String(cnt.doubleDays);
      document.getElementById('normal-days').value = String(cnt.normalDays);
      updateSmartFormulaPreview();
      NMT.planner.render();
      NMT.ui.showToast(`已按 ${nowP.year}年${nowP.month}月双倍日程填入：${cnt.doubleDays} 双倍天 + ${cnt.normalDays} 普通天`, 'success');
    });

    // Stats View Switch
    document.querySelectorAll('[data-stats-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        NMT.store.state.statsView = btn.dataset.statsView;
        document.querySelectorAll('[data-stats-view]').forEach((b) => {
          const active = b.dataset.statsView === NMT.store.state.statsView;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        renderStats();
      });
    });

    // Entry Mode Switch
    document.querySelectorAll('[data-entry-mode]').forEach((btn) => {
      btn.addEventListener('click', () => setEntryMode(btn.dataset.entryMode));
    });

    // Date navigation
    const dateInput = document.getElementById('record-date');
    dateInput?.addEventListener('change', () => {
      updateDateExistsBanner();
      applyScheduledDoubleForCurrentDate();
    });

    document.getElementById('btn-prev-day')?.addEventListener('click', () => {
      dateInput.value = NMT.utils.shiftDateString(dateInput.value || NMT.utils.getTodayString(), -1);
      updateDateExistsBanner();
      applyScheduledDoubleForCurrentDate();
    });

    document.getElementById('btn-next-day')?.addEventListener('click', () => {
      const next = NMT.utils.shiftDateString(dateInput.value || NMT.utils.getTodayString(), 1);
      if (next <= NMT.utils.getTodayString()) {
        dateInput.value = next;
        updateDateExistsBanner();
        applyScheduledDoubleForCurrentDate();
      } else {
        NMT.ui.showToast('不能选择未来的日期', 'info', { duration: 1800 });
      }
    });

    document.getElementById('btn-today')?.addEventListener('click', () => {
      dateInput.value = NMT.utils.getTodayString();
      updateDateExistsBanner();
      applyScheduledDoubleForCurrentDate();
    });

    document.getElementById('btn-load-existing')?.addEventListener('click', () => {
      const rec = NMT.store.findByDate(dateInput.value);
      if (rec) startEditRecord(rec.id);
    });

    document.getElementById('btn-cancel-edit')?.addEventListener('click', () => {
      resetSingleForm();
      NMT.ui.showToast('已退出编辑模式', 'info', { duration: 1800 });
    });

    document.getElementById('double-parts-check')?.addEventListener('change', () => {
      syncBurstToggleVisual();
      updateLivePreview();
    });

    document.getElementById('single-entry-form')?.addEventListener('submit', handleSingleSubmit);
    document.getElementById('btn-reset-form')?.addEventListener('click', () => resetSingleForm(true));

    // Charts
    document.querySelectorAll('[data-chart-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        NMT.store.state.chartTab = btn.dataset.chartTab;
        document.querySelectorAll('[data-chart-tab]').forEach((b) => {
          const active = b.dataset.chartTab === NMT.store.state.chartTab;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        NMT.charts.render();
      });
    });

    document.querySelectorAll('[data-insight-lens]').forEach((btn) => {
      btn.addEventListener('click', () => {
        NMT.store.state.insightLens = btn.dataset.insightLens;
        document.querySelectorAll('[data-insight-lens]').forEach((b) => {
          const active = b.dataset.insightLens === NMT.store.state.insightLens;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        NMT.charts.render();
      });
    });

    document.querySelectorAll('[data-chart-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        NMT.store.state.chartRange = btn.dataset.chartRange;
        document.querySelectorAll('[data-chart-range]').forEach((b) =>
          b.classList.toggle('active', b.dataset.chartRange === NMT.store.state.chartRange)
        );
        NMT.charts.render();
      });
    });

    document.getElementById('btn-reset-zoom')?.addEventListener('click', () => NMT.charts.resetZoom());
    document.getElementById('btn-load-demo')?.addEventListener('click', loadDemoData);
    document.getElementById('btn-lab-load-demo')?.addEventListener('click', loadDemoData);
    document.getElementById('btn-io-load-demo')?.addEventListener('click', loadDemoData);

    // History Sort & Filters
    document.querySelectorAll('[data-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        NMT.store.state.sortBy = btn.dataset.sort;
        document.querySelectorAll('[data-sort]').forEach((b) =>
          b.classList.toggle('active', b.dataset.sort === NMT.store.state.sortBy)
        );
        renderHistory();
      });
    });

    const onFilterChange = () => {
      NMT.store.state.filters = {
        startDate: document.getElementById('filter-start-date')?.value || '',
        endDate: document.getElementById('filter-end-date')?.value || '',
        ruleProfile: document.getElementById('filter-rule')?.value || '',
        stage: document.getElementById('filter-stage')?.value || '',
        search: document.getElementById('search-input')?.value || ''
      };
      NMT.store.state.pagination.page = 1;
      renderHistory();
    };
    ['filter-start-date', 'filter-end-date', 'filter-rule', 'filter-stage'].forEach((id) =>
      document.getElementById(id)?.addEventListener('change', onFilterChange)
    );
    document.getElementById('search-input')?.addEventListener('input', onFilterChange);

    document.getElementById('btn-clear-filters')?.addEventListener('click', () => {
      ['filter-start-date', 'filter-end-date', 'filter-rule', 'filter-stage', 'search-input'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      onFilterChange();
    });

    // History Batch Selection
    const togglePageAll = (checked) => {
      const list = NMT.store.getFilteredAndSortedRecords();
      const { page, pageSize } = NMT.store.state.pagination;
      list.slice((page - 1) * pageSize, page * pageSize).forEach((r) => {
        if (checked) NMT.store.state.selectedIds.add(r.id);
        else NMT.store.state.selectedIds.delete(r.id);
      });
      renderHistory();
    };

    document.getElementById('head-select-all')?.addEventListener('change', (e) => togglePageAll(e.target.checked));
    document.getElementById('select-all-bar')?.addEventListener('change', (e) => togglePageAll(e.target.checked));
    document.getElementById('btn-cancel-selection')?.addEventListener('click', () => {
      NMT.store.state.selectedIds.clear();
      renderHistory();
    });
    document.getElementById('btn-batch-delete')?.addEventListener('click', () => {
      const ids = Array.from(NMT.store.state.selectedIds);
      if (!ids.length) return;
      deleteRecordsWithUndo(ids, `确定批量删除已选中的 ${ids.length} 条记录吗？`);
    });

    // Settings Modal: Rule Cards & Daily Runs
    document.querySelectorAll('[data-rule-card]').forEach((card) => {
      card.addEventListener('click', () => {
        applyActiveRuleChange(card.dataset.ruleCard);
      });
    });

    document.querySelectorAll('[data-daily-runs]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        applyActiveRuleChange(NMT.store.state.settings.ruleProfile, Number(btn.dataset.dailyRuns));
      });
    });

    document.getElementById('expectation-type')?.addEventListener('change', (e) => {
      const valEl = document.getElementById('expectation-value');
      if (!valEl) return;
      const exp = NMT.store.state.expectations;
      valEl.value = (e.target.value === 'monthly' ? exp.monthly : exp.daily).toFixed(2);
    });

    ['double-days', 'normal-days', 'stage-type'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', () => {
        NMT.store.state.settings.doubleDays = NMT.utils.clampInt(document.getElementById('double-days')?.value, 0);
        NMT.store.state.settings.normalDays = NMT.utils.clampInt(document.getElementById('normal-days')?.value, 0);
        NMT.store.state.settings.stageType = document.getElementById('stage-type')?.value || '7';
        NMT.store.save();
        updateSmartFormulaPreview();
        NMT.planner.render();
      });
    });

    document.getElementById('btn-calculate-monthly')?.addEventListener('click', () => {
      const { doubleDays, normalDays, stageType, ruleProfile, dailyRuns } = NMT.store.state.settings;
      const res = NMT.calc.computeSmartMonthlyExpectation(stageType, normalDays, doubleDays, ruleProfile, dailyRuns);
      NMT.store.state.expectations.monthly = Number(res.monthlyTotal.toFixed(2));
      NMT.store.save();
      document.getElementById('expectation-type').value = 'monthly';
      document.getElementById('expectation-value').value = res.monthlyTotal.toFixed(2);
      renderStats();
      NMT.ui.showToast(`月度期望已测算并保存：${res.monthlyTotal.toFixed(2)} 模组`, 'success');
    });

    document.getElementById('btn-save-expectation')?.addEventListener('click', () => {
      const type = document.getElementById('expectation-type')?.value || 'daily';
      const val = Math.max(0, parseFloat(document.getElementById('expectation-value')?.value) || 0);
      NMT.store.state.expectations[type] = Number(val.toFixed(2));
      NMT.store.save();
      renderStats();
      NMT.ui.closeModal('modal-settings');
      NMT.ui.showToast('规则与目标设定已保存', 'success');
    });

    // -------------------- Unified Data I/O & Legacy Migration Center --------------------
    let pendingImportPreview = null;
    let importConflictMode = 'skip'; // 'skip' | 'overwrite' | 'replace'

    const setIOTab = (tabName) => {
      document.querySelectorAll('[data-io-tab]').forEach((b) => {
        const active = b.dataset.ioTab === tabName;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.getElementById('io-tab-import')?.classList.toggle('hidden', tabName !== 'import');
      document.getElementById('io-tab-export')?.classList.toggle('hidden', tabName !== 'export');
    };

    const clearImportPreview = () => {
      pendingImportPreview = null;
      document.getElementById('io-preview-box')?.classList.add('hidden');
      const fileInput = document.getElementById('unified-file-input');
      if (fileInput) fileInput.value = '';
    };

    const updateConfirmButtonText = () => {
      const btn = document.getElementById('btn-confirm-import');
      if (!btn || !pendingImportPreview) return;
      const { newCount, conflictCount, records } = pendingImportPreview;
      if (importConflictMode === 'replace') {
        btn.textContent = `清空本地并全量替换为 ${records.length} 条记录`;
      } else if (importConflictMode === 'overwrite') {
        btn.textContent = `确认写入 ${records.length} 条（新增 ${newCount} · 覆盖 ${conflictCount}）`;
      } else {
        btn.textContent = newCount > 0
          ? `确认导入 ${newCount} 条新记录（跳过 ${conflictCount} 条重复）`
          : `全部 ${conflictCount} 条日期已存在（可切换为「覆盖同日」）`;
      }
      btn.disabled = importConflictMode === 'skip' && newCount === 0;
    };

    const showImportPreview = (rawParsed) => {
      const analyzed = NMT.io.analyzeImportPreview(rawParsed);
      if (analyzed.records.length === 0) {
        const errHint = analyzed.errors.length ? `：${analyzed.errors[0].msg}` : '';
        NMT.ui.showToast(`未解析出可导入的有效记录${errHint}`, 'warning');
        return;
      }

      pendingImportPreview = analyzed;
      const box = document.getElementById('io-preview-box');
      const fmtEl = document.getElementById('io-preview-format');
      const statsEl = document.getElementById('io-preview-stats');
      const tableWrap = document.getElementById('io-preview-table-wrap');

      if (fmtEl) fmtEl.textContent = `已识别：${analyzed.formatLabel}`;
      if (statsEl) {
        const errPart = analyzed.errors.length > 0
          ? `<span class="text-negative">异常跳过 ${analyzed.errors.length} 行</span>`
          : '';
        statsEl.innerHTML = `
          <span>共解析 <strong>${analyzed.records.length}</strong> 条</span>
          <span class="text-positive">可新增 <strong>${analyzed.newCount}</strong> 条</span>
          <span style="color:var(--gold)">同日冲突 <strong>${analyzed.conflictCount}</strong> 条</span>
          ${errPart}
        `;
      }

      if (tableWrap) {
        const sample = analyzed.records.slice(0, 4);
        const rowsHtml = sample.map((rec) => {
          const m = NMT.calc.getRecordDisplayMetrics(rec);
          const isDup = Boolean(NMT.store.findByDate(rec.date));
          const status = isDup ? '<span style="color:var(--gold)">冲突</span>' : '<span class="text-positive">新增</span>';
          return `
            <tr>
              <td class="mono">${rec.date}</td>
              <td>${m.profileShortTag}·${m.runCount}次</td>
              <td class="mono">${m.stageDisplay}</td>
              <td class="mono">${m.totalModules}模 / ${m.parts}件${rec.isDouble ? ' (2X)' : ''}</td>
              <td class="mono">${NMT.utils.formatSigned(m.diff)}</td>
              <td>${status}</td>
            </tr>
          `;
        }).join('');
        const moreNote = analyzed.records.length > 4
          ? `<div style="padding:5px 8px;font-size:0.71rem;color:var(--text-muted);border-top:1px solid var(--border);">... 另有 ${analyzed.records.length - 4} 条记录已准备就绪</div>`
          : '';
        tableWrap.innerHTML = `
          <table class="io-preview-table">
            <thead>
              <tr><th>日期</th><th>版本</th><th>阶段</th><th>产出</th><th>差值</th><th>状态</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          ${moreNote}
        `;
      }

      updateConfirmButtonText();
      box?.classList.remove('hidden');
    };

    const handleFileUpload = async (file) => {
      if (!file) return;
      try {
        const parsed = await NMT.io.parseUploadedFile(file);
        showImportPreview(parsed);
      } catch (err) {
        console.error('File parse failed:', err);
        NMT.ui.showToast(`文件解析失败：${err.message}`, 'error');
      }
    };

    document.querySelectorAll('[data-io-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setIOTab(btn.dataset.ioTab));
    });

    const dropzone = document.getElementById('io-dropzone');
    const unifiedInput = document.getElementById('unified-file-input');

    dropzone?.addEventListener('click', () => unifiedInput?.click());
    dropzone?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        unifiedInput?.click();
      }
    });
    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleFileUpload(file);
    });
    unifiedInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handleFileUpload(file);
      e.target.value = '';
    });

    document.getElementById('btn-clear-preview')?.addEventListener('click', clearImportPreview);

    document.querySelectorAll('[data-import-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        importConflictMode = btn.dataset.importMode;
        document.querySelectorAll('[data-import-mode]').forEach((b) =>
          b.classList.toggle('active', b.dataset.importMode === importConflictMode)
        );
        updateConfirmButtonText();
      });
    });

    document.getElementById('btn-confirm-import')?.addEventListener('click', async () => {
      if (!pendingImportPreview) return;
      if (importConflictMode === 'replace' && NMT.store.state.records.length > 0) {
        const ok = await NMT.ui.confirmDialog({
          title: '确认全量替换',
          message: `全量替换会覆盖当前全部 ${NMT.store.state.records.length} 条本地记录并写入导入的 ${pendingImportPreview.records.length} 条记录，确定继续吗？`,
          confirmLabel: '确认替换',
          danger: true
        });
        if (!ok) return;
      }

      const res = NMT.io.commitImport(pendingImportPreview, importConflictMode);
      clearImportPreview();
      const pasteEl = document.getElementById('io-paste-area');
      if (pasteEl) pasteEl.value = '';

      resetSingleForm();
      NMT.batch.syncRuleOptions();
      refreshAll();
      NMT.ui.closeModal('modal-io');

      const parts = [];
      if (res.added > 0) parts.push(`新增 ${res.added} 条`);
      if (res.updated > 0) parts.push(`覆盖 ${res.updated} 条`);
      if (res.skipped > 0) parts.push(`跳过 ${res.skipped} 条重复`);
      NMT.ui.showToast(`导入完成：${parts.join('，') || '无变更'}`, 'success');
    });

    document.getElementById('btn-parse-paste')?.addEventListener('click', () => {
      const text = document.getElementById('io-paste-area')?.value || '';
      try {
        const parsed = NMT.io.parseAnyText(text);
        showImportPreview(parsed);
      } catch (err) {
        NMT.ui.showToast(err.message || '粘贴内容解析失败', 'error');
      }
    });

    document.getElementById('btn-copy-legacy-cmd')?.addEventListener('click', async () => {
      const cmd = "copy(JSON.stringify({records:JSON.parse(localStorage.getItem('nikkeRecords')||'[]'),expectations:JSON.parse(localStorage.getItem('nikkeExpect')||'{}'),settings:JSON.parse(localStorage.getItem('nikkeSettings')||'{}'),version:'legacy'}))";
      try {
        await navigator.clipboard.writeText(cmd);
        NMT.ui.showToast('已复制提取命令！在老站点按 F12 → Console 粘贴回车，再回到此处粘贴即可', 'success', { duration: 6000 });
      } catch (err) {
        const pasteEl = document.getElementById('io-paste-area');
        if (pasteEl) {
          pasteEl.value = cmd;
          pasteEl.select();
        }
        NMT.ui.showToast('已将提取命令填入下方输入框，请手动 Ctrl+C 复制', 'info');
      }
    });

    // Export & Template Actions
    document.getElementById('btn-export-excel-data')?.addEventListener('click', () => NMT.io.exportExcelData());
    document.getElementById('btn-export-json')?.addEventListener('click', () => NMT.io.exportJSON());
    document.getElementById('btn-export-csv')?.addEventListener('click', () => NMT.io.exportCSV());
    document.getElementById('btn-export-excel-tpl')?.addEventListener('click', () => NMT.io.exportExcelTemplate(true));
    document.getElementById('btn-export-csv-tpl')?.addEventListener('click', () => NMT.io.exportCSVQuickTemplate());

    document.getElementById('btn-clear-all-data')?.addEventListener('click', async () => {
      if (!NMT.store.state.records.length) {
        NMT.ui.showToast('当前没有任何记录', 'info');
        return;
      }
      const ok = await NMT.ui.confirmDialog({
        title: '清空全部本地记录',
        message: `此操作将删除全部 ${NMT.store.state.records.length} 条记录（建议先导出 JSON 备份）。确定继续吗？`,
        confirmLabel: '全部清空',
        danger: true
      });
      if (!ok) return;
      NMT.store.deleteRecordsByIds(NMT.store.state.records.map((r) => r.id));
      NMT.ui.closeModal('modal-io');
      resetSingleForm();
      refreshAll();
      NMT.ui.showToast('已清空全部本地记录', 'warning', {
        duration: 9000,
        action: {
          label: '撤销清空',
          onClick: () => {
            const restored = NMT.store.undoLastDeletion();
            if (restored > 0) {
              refreshAll();
              NMT.ui.showToast(`已恢复 ${restored} 条记录`, 'success');
            }
          }
        }
      });
    });

    // Global Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (NMT.ui.hasOpenModal() || NMT.store.state.activeView !== 'workspace') return;
        if (NMT.store.state.entryMode === 'single') {
          document.getElementById('single-entry-form')?.requestSubmit();
        } else {
          document.getElementById('btn-batch-submit')?.click();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (NMT.ui.hasOpenModal()) {
          NMT.ui.closeAllModals();
        } else if (NMT.store.state.editingId !== null) {
          resetSingleForm();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === '1') { e.preventDefault(); NMT.ui.applyTheme(NMT.THEMES.DARK); }
        else if (e.key === '2') { e.preventDefault(); NMT.ui.applyTheme(NMT.THEMES.LIGHT); }
        else if (e.key === '3') { e.preventDefault(); NMT.ui.applyTheme(NMT.THEMES.NIKKE); }
      }
    });
  }

  // -------------------- Bootstrap --------------------
  document.addEventListener('DOMContentLoaded', () => {
    NMT.store.load();
    NMT.ui.initModals();
    NMT.ui.applyTheme(NMT.store.state.theme, true);

    NMT.poster.init();
    NMT.planner.init();
    resetSingleForm();
    NMT.batch.init(refreshAll);
    bindEvents();
    refreshAll();
  });
})(window.NMT = window.NMT || {});
