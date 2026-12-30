/* ==========================================================================
   Date, Formatting & Validation Utilities (Timezone-Safe)
   ========================================================================== */
(function (NMT) {
  'use strict';

  /**
   * Returns local today as YYYY-MM-DD without UTC drift.
   */
  function getTodayString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Extract numeric { year, month, day } from YYYY-MM-DD.
   */
  function extractDateParts(dateStr) {
    if (!dateStr) return null;
    const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    return {
      year: parseInt(match[1], 10),
      month: parseInt(match[2], 10),
      day: parseInt(match[3], 10)
    };
  }

  /**
   * Format a UTC Date into YYYY-MM-DD.
   */
  function formatUTCDate(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Shift a YYYY-MM-DD string by `deltaDays` safely in UTC noon.
   */
  function shiftDateString(dateStr, deltaDays) {
    const parts = extractDateParts(dateStr);
    if (!parts) return getTodayString();
    const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return formatUTCDate(dt);
  }

  /**
   * Compare two YYYY-MM-DD strings (-1, 0, 1).
   */
  function compareDateStrings(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  }

  /**
   * Generate inclusive array of YYYY-MM-DD dates between startStr and endStr.
   */
  function getDateRange(startStr, endStr) {
    const sParts = extractDateParts(startStr);
    const eParts = extractDateParts(endStr);
    if (!sParts || !eParts || startStr > endStr) return [];

    const out = [];
    const cur = new Date(Date.UTC(sParts.year, sParts.month - 1, sParts.day, 12, 0, 0));
    const end = new Date(Date.UTC(eParts.year, eParts.month - 1, eParts.day, 12, 0, 0));
    let guard = 0;

    while (cur <= end && guard < 400) {
      out.push(formatUTCDate(cur));
      cur.setUTCDate(cur.getUTCDate() + 1);
      guard++;
    }
    return out;
  }

  /**
   * Parse various Excel / string / serial date values into YYYY-MM-DD safely.
   */
  function formatDateValue(dateValue) {
    if (dateValue === null || dateValue === undefined || dateValue === '') return null;

    try {
      if (typeof dateValue === 'string') {
        const trimmed = dateValue.trim();

        const matchISO = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (matchISO) {
          return `${matchISO[1]}-${String(+matchISO[2]).padStart(2, '0')}-${String(+matchISO[3]).padStart(2, '0')}`;
        }

        const matchSlash = trimmed.match(/^(\d{4})[/](\d{1,2})[/](\d{1,2})$/);
        if (matchSlash) {
          return `${matchSlash[1]}-${String(+matchSlash[2]).padStart(2, '0')}-${String(+matchSlash[3]).padStart(2, '0')}`;
        }

        const matchUS = trimmed.match(/^(\d{1,2})[/](\d{1,2})[/](\d{4})$/);
        if (matchUS) {
          return `${matchUS[3]}-${String(+matchUS[1]).padStart(2, '0')}-${String(+matchUS[2]).padStart(2, '0')}`;
        }
        return null;
      }

      if (dateValue instanceof Date && !Number.isNaN(dateValue.getTime())) {
        return formatUTCDate(dateValue);
      }

      if (typeof dateValue === 'number' && dateValue > 0 && dateValue < 100000 && typeof XLSX !== 'undefined') {
        const dc = XLSX.SSF.parse_date_code(dateValue);
        if (dc && dc.y && dc.m && dc.d) {
          return `${dc.y}-${String(dc.m).padStart(2, '0')}-${String(dc.d).padStart(2, '0')}`;
        }
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  function formatSigned(num, digits = 2) {
    const val = Number(num) || 0;
    const fixed = val.toFixed(digits);
    return val > 0 ? `+${fixed}` : fixed;
  }

  function clampInt(val, min = 0) {
    const n = parseInt(val, 10);
    if (Number.isNaN(n)) return min;
    return Math.max(min, n);
  }

  function validateRecordInput(input) {
    const errors = [];
    if (!input.date || !extractDateParts(input.date)) {
      errors.push('请选择有效的日期');
    }
    const runs = Array.isArray(input.runs) ? input.runs : [];
    if (runs.length === 0) {
      errors.push('至少需要 1 次拦截记录');
    }
    for (let i = 0; i < runs.length; i++) {
      if (runs[i].m < 0 || runs[i].parts < 0) {
        errors.push(`第 ${i + 1} 次的模组或零件数量不能为负数`);
        break;
      }
      if (!runs[i].stage) {
        errors.push(`请选择第 ${i + 1} 次的拦截阶段`);
        break;
      }
    }
    return { isValid: errors.length === 0, errors };
  }

  function getCSSVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  NMT.utils = {
    getTodayString,
    extractDateParts,
    formatUTCDate,
    shiftDateString,
    compareDateStrings,
    getDateRange,
    formatDateValue,
    formatSigned,
    clampInt,
    validateRecordInput,
    getCSSVar
  };
})(window.NMT = window.NMT || {});
