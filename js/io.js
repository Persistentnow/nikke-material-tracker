/* ==========================================================================
   Unified Data Import / Export & Legacy Migration Engine (V1/V2/V3/V4)
   Supports:
   - Export: Full Excel Workbook (.xlsx), Smart Dual-Mode Excel Template (.xlsx),
             CSV Quick Template (.csv), CSV Data (.csv), Full JSON Backup (.json)
   - Import: Auto-detects JSON (V1/V2/V3/V4 backup OR raw localStorage array),
             CSV / TSV (pasted from Excel/WPS or file, V1/V2/V3/V4 headers),
             Excel (.xlsx/.xls — Simple Quick-Fill, Detailed Per-Run, Legacy V1/V2)
   - Safe Dry-Run Preview + Conflict Modes (skip | overwrite | replace)
   ========================================================================== */
(function (NMT) {
  'use strict';

  const CN_NUMS = ['一', '二', '三', '四', '五'];

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // -------------------- Header Alias Helper --------------------
  function pickVal(row, aliases) {
    for (const key of aliases) {
      if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
        return row[key];
      }
    }
    return '';
  }

  function hasAnyKey(row, keys) {
    return keys.some((k) => Object.prototype.hasOwnProperty.call(row, k));
  }

  function parseBooleanDouble(raw) {
    const s = String(raw ?? '').trim().toLowerCase();
    return s === '是' || s === '1' || s === 'true' || s === 'yes' || s === 'y' || s === '双倍' || s === '2x';
  }

  function parseRuleProfileFromText(raw, fallbackId) {
    const s = String(raw ?? '').trim().toLowerCase();
    if (!s) return fallbackId;
    if (s.includes('国际') || s.includes('global') || s.includes('v2') || s.includes('新')) return 'global_v2';
    if (s.includes('国服') || s.includes('cn') || s.includes('旧') || s.includes('classic')) return 'cn_classic';
    return fallbackId;
  }

  function parseStageNumber(raw, profile) {
    const match = String(raw ?? '').match(/\d+/);
    if (!match) return profile.defaultStage;
    const n = Math.min(profile.maxStage, Math.max(1, parseInt(match[0], 10)));
    return String(n);
  }

  // -------------------- Normalize Legacy JSON Record --------------------
  function normalizeLegacyRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const dateStr = NMT.utils.formatDateValue(raw.date);
    if (!dateStr) return null;

    const profileId = NMT.RULE_PROFILES[raw.ruleProfile] ? raw.ruleProfile : 'cn_classic';
    const profile = NMT.calc.getRuleProfile(profileId);
    const isDouble = Boolean(raw.isDouble);
    const div = isDouble ? 2 : 1;

    let baseRuns;
    if (Array.isArray(raw.runs) && raw.runs.length > 0) {
      baseRuns = raw.runs.map((r) => ({
        m: Math.max(0, Number(r.m) || 0),
        stage: parseStageNumber(r.stage, profile),
        parts: Math.max(0, Math.round((Number(r.parts) || 0) / div))
      }));
    } else {
      // V1 / V2 / V3 format
      const fallbackStage = raw.stage && raw.stage !== 'mixed'
        ? parseStageNumber(raw.stage, profile)
        : profile.defaultStage;
      const s1 = raw.stage1 !== undefined ? parseStageNumber(raw.stage1, profile) : fallbackStage;
      const s2 = raw.stage2 !== undefined ? parseStageNumber(raw.stage2, profile) : fallbackStage;
      const s3 = raw.stage3 !== undefined ? parseStageNumber(raw.stage3, profile) : fallbackStage;

      const totalParts = Number(raw.parts) || 0;
      const hasPerParts = raw.parts1 !== undefined || raw.parts2 !== undefined || raw.parts3 !== undefined;
      let p1, p2, p3;
      if (hasPerParts) {
        p1 = Math.max(0, Math.round((Number(raw.parts1) || 0) / div));
        p2 = Math.max(0, Math.round((Number(raw.parts2) || 0) / div));
        p3 = Math.max(0, Math.round((Number(raw.parts3) || 0) / div));
      } else if (totalParts > 0) {
        const baseTotal = Math.round(totalParts / div);
        const avg = Math.round(baseTotal / 3);
        p1 = avg;
        p2 = avg;
        p3 = Math.max(0, baseTotal - avg * 2);
      } else {
        p1 = NMT.calc.getStageParts(s1, profileId);
        p2 = NMT.calc.getStageParts(s2, profileId);
        p3 = NMT.calc.getStageParts(s3, profileId);
      }

      baseRuns = [
        { m: Math.max(0, Number(raw.m1) || 0), stage: s1, parts: p1 },
        { m: Math.max(0, Number(raw.m2) || 0), stage: s2, parts: p2 },
        { m: Math.max(0, Number(raw.m3) || 0), stage: s3, parts: p3 }
      ];
    }

    const built = NMT.calc.buildRecord({
      date: dateStr,
      ruleProfile: profileId,
      runs: baseRuns,
      isDouble
    });

    // Preserve original snapshotted expectation if present and valid in legacy record
    if (raw.stageExpectation !== undefined && raw.stageExpectation !== null && !Number.isNaN(Number(raw.stageExpectation)) && Number(raw.stageExpectation) > 0) {
      built.stageExpectation = Number(raw.stageExpectation);
      built.diff = (built.totalModules - built.stageExpectation).toFixed(2);
    }

    return built;
  }

  // -------------------- Tabular Row Parser (Simple / Detailed / Legacy CSV & Excel) --------------------
  function parseTabularRows(rows, sourceLabelHint = '') {
    const activeProfile = NMT.store.getActiveRuleProfile();
    const records = [];
    const errors = [];
    let detectedKind = sourceLabelHint || '表格数据';

    if (!Array.isArray(rows) || rows.length === 0) {
      return { formatLabel: detectedKind, records: [], errors: [{ row: 0, msg: '未检测到有效数据行' }], expectations: null, settings: null };
    }

    // Detect table layout from first non-empty object keys
    const sampleRow = rows[0];
    const isSimpleTemplate = hasAnyKey(sampleRow, ['通用阶段', '通用阶段(1-9)', '统一阶段', '阶段(1-9)']) ||
      (hasAnyKey(sampleRow, ['第1次模组', '第1次']) && !hasAnyKey(sampleRow, ['第1次阶段', '第一次阶段', '阶段1']));
    const isDetailedTemplate = hasAnyKey(sampleRow, ['第一次阶段', '第1次阶段', '阶段1', '第一次零件', '第1次零件', '零件1']);
    const isLegacyV1 = !isSimpleTemplate && !isDetailedTemplate && hasAnyKey(sampleRow, ['第一次获取', '第一次', '零件数量', '零件']);

    if (isSimpleTemplate) detectedKind = `${sourceLabelHint || '表格'} · 极简速填格式`;
    else if (isDetailedTemplate) detectedKind = `${sourceLabelHint || '表格'} · 逐次精细格式`;
    else if (isLegacyV1) detectedKind = `${sourceLabelHint || '表格'} · 老版兼容格式`;

    rows.forEach((row, idx) => {
      const rowNo = idx + 2;

      // Skip totally blank lines or instruction/hint rows
      const rawDate = pickVal(row, ['日期', 'date', 'Date', '记录日期']);
      const allValuesEmpty = Object.values(row).every((v) => String(v ?? '').trim() === '');
      if (allValuesEmpty) return;

      // Skip template placeholder note rows if date is blank and no modules entered
      if (!rawDate) {
        const hasAnyMod = [1, 2, 3, 4, 5].some((i) =>
          pickVal(row, [`第${i}次模组`, `第${CN_NUMS[i - 1]}次模组`, `第${CN_NUMS[i - 1]}次获取`, `第${CN_NUMS[i - 1]}次`]) !== ''
        );
        if (!hasAnyMod) return;
        errors.push({ row: rowNo, msg: '日期为空' });
        return;
      }

      const dateStr = NMT.utils.formatDateValue(rawDate);
      if (!dateStr) {
        // Ignore non-date separator/footer rows like "合计"
        if (/合计|总计|说明|示例/.test(String(rawDate))) return;
        errors.push({ row: rowNo, msg: `日期格式无法识别：「${rawDate}」` });
        return;
      }

      const rawRule = pickVal(row, ['规则版本', '规则版本(国服/国际)', '版本', 'ruleProfile']);
      let profileId = parseRuleProfileFromText(rawRule, activeProfile.id);

      const rawDouble = pickVal(row, ['是否双倍', '是否双倍(是/否)', '双倍', 'isDouble']);
      const isDouble = parseBooleanDouble(rawDouble);

      let runList = [];

      if (isDetailedTemplate) {
        // Auto-detect global_v2 if stage 8/9 or 4th/5th run is present
        for (let i = 1; i <= 5; i++) {
          const cn = CN_NUMS[i - 1];
          const mVal = pickVal(row, [`第${i}次模组`, `第${cn}次模组`, `第${cn}次`, `m${i}`]);
          const sVal = pickVal(row, [`第${i}次阶段`, `第${cn}次阶段`, `阶段${i}`, `stage${i}`]);
          const pVal = pickVal(row, [`第${i}次零件`, `第${cn}次零件`, `零件${i}`, `parts${i}`]);

          if (i >= 4 && mVal === '' && sVal === '' && pVal === '') continue;

          if (i >= 4 || Number(String(sVal).match(/\d+/)?.[0] || 0) >= 8) {
            if (!rawRule) profileId = 'global_v2';
          }
          const prof = NMT.calc.getRuleProfile(profileId);
          const stage = parseStageNumber(sVal, prof);
          const defParts = NMT.calc.getStageParts(stage, profileId);
          let partsNum = pVal !== '' ? Math.max(0, parseInt(pVal, 10) || 0) : defParts;

          // If importing an exported CSV/Excel that already doubled parts, normalize back to base parts
          const isAlreadyDoubledExport = hasAnyKey(row, ['模组总数', '总产出', '折合总产出', '欧非差值']);
          if (isAlreadyDoubledExport && isDouble && pVal !== '' && partsNum >= defParts * 1.5) {
            partsNum = Math.round(partsNum / 2);
          }

          runList.push({
            m: Math.max(0, parseInt(mVal, 10) || 0),
            stage,
            parts: partsNum
          });
        }
      } else if (isSimpleTemplate) {
        const rawStage = pickVal(row, ['通用阶段', '通用阶段(1-9)', '统一阶段', '阶段(1-9)', '阶段', 'stage']);
        const stageNumGuess = Number(String(rawStage).match(/\d+/)?.[0] || 0);
        const m4 = pickVal(row, ['第4次模组(选填)', '第4次模组', '第四次模组', '第4次', 'm4']);
        const m5 = pickVal(row, ['第5次模组(选填)', '第5次模组', '第五次模组', '第5次', 'm5']);

        if (!rawRule && (stageNumGuess >= 8 || m4 !== '' || m5 !== '')) {
          profileId = 'global_v2';
        }
        const prof = NMT.calc.getRuleProfile(profileId);
        const stage = parseStageNumber(rawStage, prof);
        const defParts = NMT.calc.getStageParts(stage, profileId);

        const modVals = [
          pickVal(row, ['第1次模组', '第一次模组', '第1次', '第一次', 'm1']),
          pickVal(row, ['第2次模组', '第二次模组', '第2次', '第二次', 'm2']),
          pickVal(row, ['第3次模组', '第三次模组', '第3次', '第三次', 'm3'])
        ];
        if (m4 !== '') modVals.push(m4);
        if (m5 !== '') modVals.push(m5);

        // Skip unedited blank template rows (date filled, but all 3 module cells empty)
        const allModsEmpty = modVals.every((v) => v === '');
        if (allModsEmpty) return;

        const customTotalPartsRaw = pickVal(row, ['自定义零件总数(留空自动算)', '自定义零件总数', '零件总数', '总零件', '零件数量', '零件']);
        let customBasePartsList = null;
        if (customTotalPartsRaw !== '') {
          const customTotal = Math.max(0, parseInt(customTotalPartsRaw, 10) || 0);
          const avg = Math.round(customTotal / modVals.length);
          customBasePartsList = modVals.map((_, i) =>
            i < modVals.length - 1 ? avg : Math.max(0, customTotal - avg * (modVals.length - 1))
          );
        }

        runList = modVals.map((mv, i) => ({
          m: Math.max(0, parseInt(mv, 10) || 0),
          stage,
          parts: customBasePartsList ? customBasePartsList[i] : defParts
        }));
      } else {
        // Legacy V1 Excel / CSV format (single stage + 3 module cols + total parts)
        const rawStage = pickVal(row, ['阶段', 'stage']);
        const stageNumGuess = Number(String(rawStage).match(/\d+/)?.[0] || 0);
        if (!rawRule && stageNumGuess >= 8) profileId = 'global_v2';
        const prof = NMT.calc.getRuleProfile(profileId);
        const stage = parseStageNumber(rawStage, prof);

        const m1 = Math.max(0, parseInt(pickVal(row, ['第一次获取', '第一次', '第1次模组', '第一次模组', 'm1']), 10) || 0);
        const m2 = Math.max(0, parseInt(pickVal(row, ['第二次获取', '第二次', '第2次模组', '第二次模组', 'm2']), 10) || 0);
        const m3 = Math.max(0, parseInt(pickVal(row, ['第三次获取', '第三次', '第3次模组', '第三次模组', 'm3']), 10) || 0);

        const rawTotalParts = pickVal(row, ['零件数量', '总零件', '零件', 'parts']);
        const defPerRun = NMT.calc.getStageParts(stage, profileId);
        let baseTotal = rawTotalParts !== '' ? Math.max(0, parseInt(rawTotalParts, 10) || 0) : defPerRun * 3;
        if (isDouble && rawTotalParts !== '' && baseTotal >= defPerRun * 3 * 1.5) {
          baseTotal = Math.round(baseTotal / 2);
        }
        const avg = Math.round(baseTotal / 3);
        runList = [
          { m: m1, stage, parts: avg },
          { m: m2, stage, parts: avg },
          { m: m3, stage, parts: Math.max(0, baseTotal - avg * 2) }
        ];
      }

      if (runList.length === 0) {
        errors.push({ row: rowNo, msg: '未找到有效的拦截数据' });
        return;
      }

      records.push(NMT.calc.buildRecord({
        date: dateStr,
        ruleProfile: profileId,
        runs: runList,
        isDouble
      }));
    });

    return {
      formatLabel: detectedKind,
      records,
      errors,
      expectations: null,
      settings: null
    };
  }

  // -------------------- CSV / TSV Text Parser (RFC-4180 + Tab-Separated Paste) --------------------
  function parseDelimitedText(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!clean) return [];

    const firstLine = clean.split('\n')[0];
    const delimiter = firstLine.includes('\t') ? '\t' : ',';

    const lines = [];
    let curRow = [];
    let curField = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"' && clean[i + 1] === '"') {
          curField += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          curField += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        curRow.push(curField.trim());
        curField = '';
      } else if (ch === '\n') {
        curRow.push(curField.trim());
        if (curRow.some((c) => c !== '')) lines.push(curRow);
        curRow = [];
        curField = '';
      } else {
        curField += ch;
      }
    }
    curRow.push(curField.trim());
    if (curRow.some((c) => c !== '')) lines.push(curRow);

    if (lines.length < 2) return [];
    const headers = lines[0];
    return lines.slice(1).map((cols) => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = cols[idx] !== undefined ? cols[idx] : '';
      });
      return obj;
    });
  }

  // -------------------- Unified Auto-Detect Parsers --------------------
  function parseJSONText(text) {
    const parsed = JSON.parse(text);
    let rawList = null;
    let formatLabel = 'JSON 备份';
    let expectations = null;
    let settings = null;

    if (Array.isArray(parsed)) {
      rawList = parsed;
      formatLabel = '老系统 localStorage 原始数组 (nikkeRecords)';
    } else if (parsed && Array.isArray(parsed.records)) {
      rawList = parsed.records;
      const ver = parsed.version ? `V${parsed.version}` : 'V1/V2';
      formatLabel = `JSON 备份文件 (${ver})`;
      expectations = parsed.expectations || null;
      settings = parsed.settings || null;
    } else {
      throw new Error('JSON 中未找到 records 数组或记录列表');
    }

    const records = [];
    const errors = [];
    rawList.forEach((item, idx) => {
      const norm = normalizeLegacyRecord(item);
      if (norm) records.push(norm);
      else errors.push({ row: idx + 1, msg: '记录缺少有效日期或格式异常' });
    });

    return { formatLabel, records, errors, expectations, settings };
  }

  function parseAnyText(text) {
    const trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!trimmed) {
      throw new Error('内容为空，请先粘贴数据或选择文件');
    }
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return parseJSONText(trimmed);
    }
    const rows = parseDelimitedText(trimmed);
    if (!rows.length) {
      throw new Error('未能识别为有效 JSON 或表格数据（请确保包含表头行）');
    }
    return parseTabularRows(rows, '粘贴/CSV 文本');
  }

  function parseExcelBuffer(arrayBuffer) {
    if (typeof XLSX === 'undefined') {
      throw new Error('Excel 解析库尚未加载完成，请稍后重试');
    }
    const workbook = XLSX.read(new Uint8Array(arrayBuffer), {
      type: 'array',
      cellDates: false,
      cellNF: true
    });

    // Prefer first data sheet (skip instruction sheet if somehow first)
    const sheetName = workbook.SheetNames.find((n) => !/说明|指南|对照/.test(n)) || workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { raw: true, defval: '' });
    return parseTabularRows(rows, `Excel (${sheetName})`);
  }

  function parseUploadedFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('未选择文件'));
      const ext = (file.name.split('.').pop() || '').toLowerCase();

      if (ext === 'xlsx' || ext === 'xls') {
        const reader = new FileReader();
        reader.onload = (e) => {
          try { resolve(parseExcelBuffer(e.target.result)); }
          catch (err) { reject(err); }
        };
        reader.onerror = () => reject(new Error('读取 Excel 文件失败'));
        reader.readAsArrayBuffer(file);
      } else {
        const reader = new FileReader();
        reader.onload = (e) => {
          try { resolve(parseAnyText(e.target.result)); }
          catch (err) { reject(err); }
        };
        reader.onerror = () => reject(new Error('读取文本文件失败'));
        reader.readAsText(file);
      }
    });
  }

  // -------------------- Dry-Run Diff & Commit Engine --------------------
  function analyzeImportPreview(parsedResult) {
    // Deduplicate incoming records by date (keep latest row in file)
    const uniqueMap = new Map();
    parsedResult.records.forEach((rec) => uniqueMap.set(rec.date, rec));
    const uniqueRecords = Array.from(uniqueMap.values());

    const existingDates = new Set(NMT.store.state.records.map((r) => r.date));
    let newCount = 0;
    let conflictCount = 0;

    uniqueRecords.forEach((r) => {
      if (existingDates.has(r.date)) conflictCount++;
      else newCount++;
    });

    return {
      ...parsedResult,
      records: uniqueRecords,
      newCount,
      conflictCount
    };
  }

  /**
   * Commit analyzed import under conflict strategy:
   * - 'skip': keep existing dates, insert only new dates
   * - 'overwrite': replace matching dates + insert new dates
   * - 'replace': clear all local records and replace with imported set
   */
  function commitImport(preview, mode = 'skip') {
    if (!preview || !preview.records.length) return { added: 0, updated: 0, skipped: 0 };

    let added = 0;
    let updated = 0;
    let skipped = 0;

    if (mode === 'replace') {
      NMT.store.replaceAll(preview.records, preview.expectations);
      if (preview.settings && typeof preview.settings === 'object') {
        NMT.store.state.settings = { ...NMT.store.state.settings, ...preview.settings };
        NMT.store.save();
      }
      added = preview.records.length;
      return { added, updated, skipped };
    }

    const toAdd = [];
    preview.records.forEach((rec) => {
      const existing = NMT.store.findByDate(rec.date);
      if (existing) {
        if (mode === 'overwrite') {
          NMT.store.updateRecord(existing.id, rec);
          updated++;
        } else {
          skipped++;
        }
      } else {
        toAdd.push(rec);
        added++;
      }
    });

    if (toAdd.length > 0) {
      NMT.store.addRecords(toAdd);
    }

    return { added, updated, skipped };
  }

  // -------------------- EXPORTS --------------------
  function exportJSON() {
    const payload = {
      records: NMT.store.state.records,
      expectations: NMT.store.state.expectations,
      settings: NMT.store.state.settings,
      exportDate: new Date().toISOString(),
      version: '3.1.0'
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `nikke-material-backup-${NMT.utils.getTodayString()}.json`);
    NMT.ui.showToast('JSON 完整备份已导出', 'success');
  }

  function exportCSV() {
    const records = [...NMT.store.state.records].sort((a, b) => b.date.localeCompare(a.date));
    const maxRuns = Math.max(3, ...records.map((r) => NMT.calc.getRecordRuns(r).length));

    const headers = ['日期', '规则版本', '拦截次数'];
    for (let i = 1; i <= maxRuns; i++) {
      headers.push(`第${i}次模组`, `第${i}次阶段`, `第${i}次零件`);
    }
    headers.push('总零件', '双倍', '模组总数', '零件折合', '折合总产出', '期望产出', '欧非差值');

    const rows = records.map((r) => {
      const m = NMT.calc.getRecordDisplayMetrics(r);
      const cols = [r.date, m.profileShortTag, m.runCount];
      for (let i = 0; i < maxRuns; i++) {
        const run = m.runs[i];
        if (run) cols.push(run.m, run.stage, run.parts);
        else cols.push('', '', '');
      }
      cols.push(
        m.parts,
        r.isDouble ? '是' : '否',
        m.totalModules,
        m.partsToMod.toFixed(2),
        m.totalProduction.toFixed(2),
        m.expected.toFixed(2),
        m.diff.toFixed(2)
      );
      return cols.join(',');
    });

    const csv = '\ufeff' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    downloadBlob(blob, `nikke-material-data-${NMT.utils.getTodayString()}.csv`);
    NMT.ui.showToast('CSV 数据表已导出', 'success');
  }

  /**
   * NEW: Export Full Current Data as a Multi-Sheet Excel Workbook (.xlsx)
   */
  function exportExcelData() {
    if (typeof XLSX === 'undefined') {
      NMT.ui.showToast('Excel 组件尚未加载完成，请稍后重试', 'error');
      return;
    }
    const records = [...NMT.store.state.records].sort((a, b) => b.date.localeCompare(a.date));
    if (!records.length) {
      NMT.ui.showToast('当前暂无记录可导出，可先下载空白录入模板', 'warning');
      return;
    }

    const maxRuns = Math.max(3, ...records.map((r) => NMT.calc.getRecordRuns(r).length));

    // Sheet 1: Re-importable Detail Records
    const detailRows = records.map((r) => {
      const m = NMT.calc.getRecordDisplayMetrics(r);
      const obj = {
        '日期': r.date,
        '规则版本': m.profileShortTag
      };
      for (let i = 0; i < maxRuns; i++) {
        const run = m.runs[i];
        obj[`第${i + 1}次模组`] = run ? run.m : '';
        obj[`第${i + 1}次阶段`] = run ? Number(run.stage) : '';
        obj[`第${i + 1}次零件`] = run ? run.parts : '';
      }
      obj['是否双倍'] = r.isDouble ? '是' : '否';
      obj['模组总数'] = m.totalModules;
      obj['总零件'] = m.parts;
      obj['折合总产出'] = Number(m.totalProduction.toFixed(2));
      obj['期望产出'] = Number(m.expected.toFixed(2));
      obj['欧非差值'] = Number(m.diff.toFixed(2));
      return obj;
    });

    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsDetail['!cols'] = [
      { wch: 13 }, { wch: 9 },
      ...Array(maxRuns * 3).fill({ wch: 10 }),
      { wch: 9 }, { wch: 10 }, { wch: 9 }, { wch: 11 }, { wch: 10 }, { wch: 10 }
    ];
    wsDetail['!autofilter'] = { ref: wsDetail['!ref'] };

    // Sheet 2: Monthly & Overall Telemetry Summary
    const summary = NMT.calc.computeSummary(records);
    const luck = NMT.calc.computeLuckReport(records);
    const months = NMT.calc.computeMonthlyGroups(records);

    const summaryRows = [
      { '月份/汇总': '【全部累计】', '记录天数': summary.days, '实际模组': Number(summary.totalModules.toFixed(2)), '理论期望': Number(summary.totalExpected.toFixed(2)), '欧非差值': Number(summary.diff.toFixed(2)), '折合总产出': Number(summary.totalProduction.toFixed(2)), '日均模组': Number(summary.avgModules.toFixed(2)), '备注': `${luck.tier.badge}（超越 ${luck.percentile.toFixed(1)}%）` },
      ...months.map((g) => ({
        '月份/汇总': g.monthLabel,
        '记录天数': `${g.days}/${g.daysInMonth}`,
        '实际模组': Number(g.totalModules.toFixed(2)),
        '理论期望': Number(g.totalExpected.toFixed(2)),
        '欧非差值': Number(g.diff.toFixed(2)),
        '折合总产出': Number(g.totalProduction.toFixed(2)),
        '日均模组': Number(g.avgDailyModules.toFixed(2)),
        '备注': g.diff >= 0 ? '高于期望' : '低于期望'
      }))
    ];

    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [
      { wch: 16 }, { wch: 10 }, { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 12 }, { wch: 10 }, { wch: 24 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsDetail, '拦截记录明细');
    XLSX.utils.book_append_sheet(wb, wsSummary, '月度统计报表');

    XLSX.writeFile(wb, `NIKKE模组统计报表_${NMT.utils.getTodayString()}.xlsx`);
    NMT.ui.showToast(`已导出完整 Excel 报表（共 ${records.length} 条记录）`, 'success');
  }

  /**
   * Upgraded Smart Dual-Mode Excel Template (.xlsx):
   * - Sheet 1: 极简速填模板（日常 3 秒填完！仅填阶段+模组数，零件自动换算，预填近 7 天未录日期）
   * - Sheet 2: 逐次精细模板（支持同日混打不同阶段与自定义单次零件）
   * - Sheet 3: 填写说明与阶段产出速查表
   */
  function exportExcelTemplate(prefillWeek = true) {
    if (typeof XLSX === 'undefined') {
      NMT.ui.showToast('Excel 组件尚未加载完成，请稍后重试', 'error');
      return;
    }

    const profile = NMT.store.getActiveRuleProfile();
    const runs = NMT.store.state.settings.dailyRuns || 3;
    const defStage = Number(NMT.store.state.settings.stageType || profile.defaultStage);
    const defParts = NMT.calc.getStageParts(defStage, profile.id);
    const today = NMT.utils.getTodayString();

    // Sheet 1: Simple Quick-Fill Template (Example rows + up to 7 blank recent dates)
    const simpleRows = [
      {
        '日期': NMT.utils.shiftDateString(today, -8),
        '规则版本(国服/国际)': profile.shortTag,
        '通用阶段(1-9)': defStage,
        '第1次模组': 1,
        '第2次模组': 0,
        '第3次模组': 2,
        '第4次模组(选填)': runs >= 4 ? 1 : '',
        '第5次模组(选填)': runs >= 5 ? 0 : '',
        '是否双倍(是/否)': '否',
        '自定义零件总数(留空自动算)': ''
      },
      {
        '日期': NMT.utils.shiftDateString(today, -7),
        '规则版本(国服/国际)': profile.shortTag,
        '通用阶段(1-9)': defStage,
        '第1次模组': 2,
        '第2次模组': 1,
        '第3次模组': 1,
        '第4次模组(选填)': runs >= 4 ? 2 : '',
        '第5次模组(选填)': runs >= 5 ? 1 : '',
        '是否双倍(是/否)': '是',
        '自定义零件总数(留空自动算)': ''
      }
    ];

    if (prefillWeek) {
      const existing = new Set(NMT.store.state.records.map((r) => r.date));
      for (let d = -6; d <= 0; d++) {
        const dt = NMT.utils.shiftDateString(today, d);
        if (existing.has(dt)) continue;
        const isDbl = NMT.calc.evaluateDoubleDate(dt).isDouble;
        simpleRows.push({
          '日期': dt,
          '规则版本(国服/国际)': profile.shortTag,
          '通用阶段(1-9)': defStage,
          '第1次模组': '',
          '第2次模组': '',
          '第3次模组': '',
          '第4次模组(选填)': '',
          '第5次模组(选填)': '',
          '是否双倍(是/否)': isDbl ? '是' : '否',
          '自定义零件总数(留空自动算)': ''
        });
      }
    }

    const wsSimple = XLSX.utils.json_to_sheet(simpleRows);
    wsSimple['!cols'] = [
      { wch: 13 }, { wch: 18 }, { wch: 14 },
      { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 16 }, { wch: 16 },
      { wch: 15 }, { wch: 24 }
    ];
    wsSimple['!autofilter'] = { ref: wsSimple['!ref'] };

    // Sheet 2: Detailed Per-Run Template (for mixed stages in a single day)
    const makeDetailRow = (date, mods, isDouble) => {
      const row = { '日期': date, '规则版本': profile.shortTag };
      for (let i = 0; i < runs; i++) {
        row[`第${i + 1}次模组`] = mods[i] ?? 1;
        row[`第${i + 1}次阶段`] = defStage;
        row[`第${i + 1}次零件`] = defParts;
      }
      row['是否双倍'] = isDouble ? '是' : '否';
      return row;
    };

    const detailSample = [
      makeDetailRow(NMT.utils.shiftDateString(today, -2), [1, 0, 1, 1, 0], false),
      makeDetailRow(NMT.utils.shiftDateString(today, -1), [2, 1, 1, 2, 1], true)
    ];
    const wsDetail = XLSX.utils.json_to_sheet(detailSample);
    wsDetail['!cols'] = [{ wch: 13 }, { wch: 10 }, ...Array(runs * 3).fill({ wch: 11 }), { wch: 10 }];

    // Sheet 3: Instructions & Stage Lookup Reference
    const refRows = [
      { '项目': '【极简速填说明】', '国服现行(新的希望)': '直接填第 1 张表，只需填日期 + 通用阶段 + 每次模组数即可！', '国际服新版(克拉肯强化)': '零件列留空时系统自动按阶段×次数×双倍换算；空白日期行未填模组会自动跳过。' },
      { '项目': '【快捷导入方式】', '国服现行(新的希望)': '支持直接把本 Excel 拖入网页导入区', '国际服新版(克拉肯强化)': '也可以直接在 Excel 中选中带表头的区域 Ctrl+C，再到网页里 Ctrl+V 粘贴导入！' },
      { '项目': '---', '国服现行(新的希望)': '--- 阶段零件 / 单次期望 ---', '国际服新版(克拉肯强化)': '--- 阶段零件 / 单次期望 ---' }
    ];
    for (let s = 1; s <= 9; s++) {
      const k = String(s);
      const cn = NMT.RULE_PROFILES.cn_classic.stages[k];
      const gl = NMT.RULE_PROFILES.global_v2.stages[k];
      refRows.push({
        '项目': `${k} 阶段`,
        '国服现行(新的希望)': cn ? `${cn.parts} 零件 / 单次期望 ${cn.normal}` : '（同 7 阶）',
        '国际服新版(克拉肯强化)': `${gl.parts} 零件 / 单次期望 ${gl.normal}`
      });
    }
    const wsRef = XLSX.utils.json_to_sheet(refRows);
    wsRef['!cols'] = [{ wch: 18 }, { wch: 44 }, { wch: 52 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsSimple, '极简速填模板');
    XLSX.utils.book_append_sheet(wb, wsDetail, '逐次精细模板');
    XLSX.utils.book_append_sheet(wb, wsRef, '填写说明与对照');

    XLSX.writeFile(wb, `NIKKE极简速填模板_${profile.shortTag}_${today}.xlsx`);
    NMT.ui.showToast('已下载智能双模 Excel 模板（含极简速填 + 逐次精细表）', 'success');
  }

  function exportCSVQuickTemplate() {
    const profile = NMT.store.getActiveRuleProfile();
    const defStage = NMT.store.state.settings.stageType || profile.defaultStage;
    const today = NMT.utils.getTodayString();
    const header = '日期,规则版本(国服/国际),通用阶段(1-9),第1次模组,第2次模组,第3次模组,第4次模组(选填),第5次模组(选填),是否双倍(是/否),自定义零件总数(留空自动算)';
    const sample1 = `${NMT.utils.shiftDateString(today, -1)},${profile.shortTag},${defStage},1,0,2,,,否,`;
    const sample2 = `${today},${profile.shortTag},${defStage},2,1,1,,,是,`;
    const csv = '\ufeff' + [header, sample1, sample2].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    downloadBlob(blob, `NIKKE极简速填模板_${profile.shortTag}.csv`);
    NMT.ui.showToast('CSV 极简速填模板已下载', 'success');
  }

  NMT.io = {
    exportJSON,
    exportCSV,
    exportExcelData,
    exportExcelTemplate,
    exportCSVQuickTemplate,
    parseUploadedFile,
    parseAnyText,
    analyzeImportPreview,
    commitImport
  };
})(window.NMT = window.NMT || {});
