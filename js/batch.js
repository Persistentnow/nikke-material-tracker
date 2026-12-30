/* ==========================================================================
   Dynamic Batch Entry Module — Adapts to Active Rule Profile (1-9 Stage, 3-5 Runs)
   ========================================================================== */
(function (NMT) {
  'use strict';

  let batchRows = [];
  let onCommittedCallback = null;

  function init(onCommitted) {
    onCommittedCallback = onCommitted;

    const today = NMT.utils.getTodayString();
    const startEl = document.getElementById('batch-start-date');
    const endEl = document.getElementById('batch-end-date');
    if (startEl) startEl.value = NMT.utils.shiftDateString(today, -6);
    if (endEl) endEl.value = today;

    document.getElementById('btn-generate-rows')?.addEventListener('click', generateRows);
    document.getElementById('btn-fill-default-parts')?.addEventListener('click', fillDefaultParts);
    document.getElementById('btn-copy-down-modules')?.addEventListener('click', copyFirstRowToAll);
    document.getElementById('btn-clear-all-batch')?.addEventListener('click', clearAllRows);
    document.getElementById('btn-batch-submit')?.addEventListener('click', submitBatch);

    syncRuleOptions();
    render();
  }

  function syncRuleOptions() {
    const profile = NMT.store.getActiveRuleProfile();
    const runs = NMT.store.state.settings.dailyRuns || 3;
    const stageSelect = document.getElementById('batch-default-stage');

    if (stageSelect) {
      const prev = stageSelect.value;
      stageSelect.innerHTML = '';
      for (let s = profile.maxStage; s >= 1; s--) {
        const key = String(s);
        const cfg = profile.stages[key];
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = `${key}阶段 (${cfg.parts}零件)`;
        stageSelect.appendChild(opt);
      }
      stageSelect.value = profile.stages[prev] ? prev : (NMT.store.state.settings.stageType || profile.defaultStage);
    }

    // Update dynamic table header for 3 / 4 / 5 runs
    const theadRow = document.getElementById('batch-table-head-row');
    if (theadRow) {
      let html = '<th>日期</th>';
      for (let i = 1; i <= runs; i++) {
        html += `<th>第 ${i} 次 (模/阶/件)</th>`;
      }
      html += '<th>双倍</th><th>小计</th><th>删</th>';
      theadRow.innerHTML = html;
    }

    // Adapt existing rows if run count changed
    if (batchRows.length > 0) {
      const defStage = stageSelect?.value || profile.defaultStage;
      const defParts = NMT.calc.getStageParts(defStage, profile.id);
      batchRows.forEach((row) => {
        row.ruleProfile = profile.id;
        while (row.runs.length < runs) {
          row.runs.push({ m: 0, stage: defStage, parts: defParts });
        }
        if (row.runs.length > runs) {
          row.runs = row.runs.slice(0, runs);
        }
      });
      render();
    }
  }

  function generateRows() {
    const startVal = document.getElementById('batch-start-date')?.value;
    const endVal = document.getElementById('batch-end-date')?.value;
    const profile = NMT.store.getActiveRuleProfile();
    const runCount = NMT.store.state.settings.dailyRuns || 3;
    const stage = document.getElementById('batch-default-stage')?.value || profile.defaultStage;

    if (!startVal || !endVal) {
      NMT.ui.showToast('请先选择起始和结束日期', 'warning');
      return;
    }
    if (startVal > endVal) {
      NMT.ui.showToast('起始日期不能晚于结束日期', 'error');
      return;
    }

    const dates = NMT.utils.getDateRange(startVal, endVal);
    const existing = new Set(NMT.store.state.records.map((r) => r.date));
    const defaultParts = NMT.calc.getStageParts(stage, profile.id);

    batchRows = dates
      .filter((d) => !existing.has(d))
      .map((date) => ({
        date,
        ruleProfile: profile.id,
        runs: Array.from({ length: runCount }, () => ({ m: 0, stage, parts: defaultParts })),
        isDouble: NMT.calc.evaluateDoubleDate(date).isDouble
      }));

    render();

    if (batchRows.length === 0) {
      NMT.ui.showToast('所选日期范围内全部日期均已有记录', 'info');
    } else {
      const dblCount = batchRows.filter((r) => r.isDouble).length;
      const dblNote = dblCount > 0 ? `，自动勾选 ${dblCount} 个双倍日` : '';
      NMT.ui.showToast(`已按「${profile.name} · ${runCount}次」生成 ${batchRows.length} 行${dblNote}`, 'success');
    }
  }

  function fillDefaultParts() {
    if (!batchRows.length) {
      NMT.ui.showToast('请先生成日期行', 'warning');
      return;
    }
    const profile = NMT.store.getActiveRuleProfile();
    const stage = document.getElementById('batch-default-stage')?.value || profile.defaultStage;
    const parts = NMT.calc.getStageParts(stage, profile.id);
    batchRows.forEach((row) => {
      row.runs.forEach((r) => {
        r.stage = stage;
        r.parts = parts;
      });
    });
    render();
    NMT.ui.showToast(`已按 ${stage} 阶段填充默认零件 (${parts}/次)`, 'success');
  }

  function copyFirstRowToAll() {
    if (batchRows.length < 2) {
      NMT.ui.showToast('至少需要 2 行记录才能向下复制', 'warning');
      return;
    }
    const first = batchRows[0];
    for (let i = 1; i < batchRows.length; i++) {
      batchRows[i].runs = first.runs.map((r) => ({ ...r }));
    }
    render();
    NMT.ui.showToast('已将首行的模组、阶段与零件配置复制到全部行', 'success');
  }

  async function clearAllRows() {
    if (!batchRows.length) return;
    const ok = await NMT.ui.confirmDialog({
      title: '清空批量列表',
      message: `确定要清空当前的 ${batchRows.length} 条待录入行吗？`,
      confirmLabel: '确认清空',
      danger: true
    });
    if (!ok) return;
    batchRows = [];
    render();
  }

  function updateSummary() {
    let totalModules = 0;
    let totalParts = 0;
    batchRows.forEach((row) => {
      const mult = row.isDouble ? 2 : 1;
      row.runs.forEach((r) => {
        totalModules += r.m;
        totalParts += r.parts * mult;
      });
    });

    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    set('batch-summary-count', String(batchRows.length));
    set('batch-summary-modules', String(totalModules));
    set('batch-summary-parts', String(totalParts));
    set('batch-summary-parts-to-modules', (totalParts / 100).toFixed(2));
  }

  function formatRowSubtotal(row) {
    const mult = row.isDouble ? 2 : 1;
    const mods = row.runs.reduce((a, r) => a + r.m, 0);
    const parts = row.runs.reduce((a, r) => a + r.parts * mult, 0);
    return `${mods}模 / ${parts}件`;
  }

  function render() {
    const tbody = document.getElementById('batch-table-body');
    const hint = document.getElementById('batch-empty-hint');
    if (!tbody) return;

    tbody.innerHTML = '';
    if (hint) hint.classList.toggle('hidden', batchRows.length > 0);

    const profile = NMT.store.getActiveRuleProfile();
    const frag = document.createDocumentFragment();

    batchRows.forEach((row, idx) => {
      const tr = document.createElement('tr');

      const tdDate = document.createElement('td');
      const dateInput = document.createElement('input');
      dateInput.type = 'date';
      dateInput.className = 'input mono';
      dateInput.style.cssText = 'padding:5px 7px;font-size:0.78rem;width:132px;';
      dateInput.value = row.date;
      dateInput.addEventListener('change', () => { row.date = dateInput.value; });
      tdDate.appendChild(dateInput);
      tr.appendChild(tdDate);

      const subtotalCell = document.createElement('td');
      subtotalCell.className = 'mono';
      subtotalCell.style.fontSize = '0.78rem';
      subtotalCell.textContent = formatRowSubtotal(row);

      const syncRow = () => {
        subtotalCell.textContent = formatRowSubtotal(row);
        updateSummary();
      };

      row.runs.forEach((runObj, rIdx) => {
        const td = document.createElement('td');
        const group = document.createElement('div');
        group.className = 'batch-acq-group';

        const mInput = document.createElement('input');
        mInput.type = 'number';
        mInput.min = '0';
        mInput.className = 'batch-mini-input';
        mInput.value = runObj.m;
        mInput.title = `第${rIdx + 1}次模组`;
        mInput.addEventListener('input', () => {
          runObj.m = NMT.utils.clampInt(mInput.value, 0);
          syncRow();
        });

        const sSelect = document.createElement('select');
        sSelect.className = 'batch-mini-select';
        for (let s = 1; s <= profile.maxStage; s++) {
          const key = String(s);
          const opt = document.createElement('option');
          opt.value = key;
          opt.textContent = `${key}阶`;
          if (String(runObj.stage) === key) opt.selected = true;
          sSelect.appendChild(opt);
        }

        const pInput = document.createElement('input');
        pInput.type = 'number';
        pInput.min = '0';
        pInput.className = 'batch-mini-input';
        pInput.value = runObj.parts;
        pInput.title = `第${rIdx + 1}次零件`;
        pInput.addEventListener('input', () => {
          runObj.parts = NMT.utils.clampInt(pInput.value, 0);
          syncRow();
        });

        sSelect.addEventListener('change', () => {
          runObj.stage = sSelect.value;
          const defParts = NMT.calc.getStageParts(sSelect.value, profile.id);
          runObj.parts = defParts;
          pInput.value = defParts;
          syncRow();
        });

        group.append(mInput, sSelect, pInput);
        td.appendChild(group);
        tr.appendChild(td);
      });

      const tdDouble = document.createElement('td');
      tdDouble.style.textAlign = 'center';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'tactical-check';
      chk.checked = row.isDouble;
      chk.addEventListener('change', () => {
        row.isDouble = chk.checked;
        syncRow();
      });
      tdDouble.appendChild(chk);
      tr.appendChild(tdDouble);

      tr.appendChild(subtotalCell);

      const tdDel = document.createElement('td');
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'row-action-btn del';
      delBtn.title = '移除该行';
      delBtn.innerHTML = '<svg width="14" height="14"><use href="#ico-trash"></use></svg>';
      delBtn.addEventListener('click', () => {
        batchRows.splice(idx, 1);
        render();
      });
      tdDel.appendChild(delBtn);
      tr.appendChild(tdDel);

      frag.appendChild(tr);
    });

    tbody.appendChild(frag);
    updateSummary();
  }

  function submitBatch() {
    if (!batchRows.length) {
      NMT.ui.showToast('当前没有待提交的批量记录', 'warning');
      return;
    }

    const existingDates = new Set(NMT.store.state.records.map((r) => r.date));
    const toInsert = [];
    let skipped = 0;

    batchRows.forEach((row) => {
      if (!row.date || existingDates.has(row.date)) {
        skipped++;
        return;
      }
      toInsert.push(NMT.calc.buildRecord({
        date: row.date,
        ruleProfile: row.ruleProfile || NMT.store.state.settings.ruleProfile,
        runs: row.runs,
        isDouble: row.isDouble
      }));
      existingDates.add(row.date);
    });

    if (!toInsert.length) {
      NMT.ui.showToast('所有行日期均已存在或无效，未提交任何记录', 'warning');
      return;
    }

    NMT.store.addRecords(toInsert);
    batchRows = [];
    render();

    const msg = skipped > 0
      ? `成功批量写入 ${toInsert.length} 条记录，跳过 ${skipped} 条重复日期`
      : `成功批量写入 ${toInsert.length} 条记录`;
    NMT.ui.showToast(msg, 'success');

    if (typeof onCommittedCallback === 'function') onCommittedCallback();
  }

  NMT.batch = {
    init,
    syncRuleOptions,
    render
  };
})(window.NMT = window.NMT || {});
