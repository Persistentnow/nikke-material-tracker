/* ==========================================================================
   UI Primitives — Toasts (with Atomic Undo), Modals, Confirm Dialog, Theme
   ========================================================================== */
(function (NMT) {
  'use strict';

  let confirmResolver = null;

  /**
   * Show a tactical toast notification.
   * Optional action: { label: '撤销', onClick: fn }
   */
  function showToast(message, type = 'info', options = {}) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;

    const duration = options.duration || (options.action ? 8000 : 3200);
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(text);

    if (options.action && typeof options.action.onClick === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo-btn';
      btn.textContent = options.action.label || '撤销';
      btn.addEventListener('click', () => {
        options.action.onClick();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    stack.appendChild(toast);
    while (stack.children.length > 3) {
      stack.firstElementChild.remove();
    }

    setTimeout(() => {
      if (toast.parentNode) {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(16px)';
        toast.style.transition = 'all 180ms ease';
        setTimeout(() => toast.remove(), 190);
      }
    }, duration);
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.add('open');
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove('open');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop.open').forEach((m) => {
      if (m.id === 'modal-confirm' && confirmResolver) {
        resolveConfirm(false);
      } else {
        m.classList.remove('open');
      }
    });
  }

  function hasOpenModal() {
    return document.querySelector('.modal-backdrop.open') !== null;
  }

  /**
   * Promise-based custom tactical confirmation dialog.
   */
  function confirmDialog({ title = '确认操作', message = '确定继续吗？', confirmLabel = '确认执行', danger = true }) {
    return new Promise((resolve) => {
      confirmResolver = resolve;
      const titleEl = document.getElementById('confirm-title');
      const msgEl = document.getElementById('confirm-message');
      const okBtn = document.getElementById('confirm-ok-btn');

      if (titleEl) titleEl.textContent = title;
      if (msgEl) msgEl.textContent = message;
      if (okBtn) {
        okBtn.textContent = confirmLabel;
        okBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
      }
      openModal('modal-confirm');
    });
  }

  function resolveConfirm(result) {
    closeModal('modal-confirm');
    if (confirmResolver) {
      const fn = confirmResolver;
      confirmResolver = null;
      fn(result);
    }
  }

  function applyTheme(theme, silent = false) {
    const valid = Object.values(NMT.THEMES).includes(theme) ? theme : NMT.THEMES.DARK;
    document.documentElement.setAttribute('data-theme', valid);
    NMT.store.saveTheme(valid);

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === valid);
    });

    if (NMT.charts && typeof NMT.charts.render === 'function') {
      NMT.charts.render();
    }
    if (document.getElementById('modal-poster')?.classList.contains('open') && NMT.poster) {
      NMT.poster.renderPoster();
    }

    if (!silent) {
      showToast(`已切换至「${NMT.THEME_LABELS[valid] || valid}」主题`, 'info', { duration: 2000 });
    }
  }

  function initModals() {
    // Backdrop click & data-close-modal buttons
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          if (backdrop.id === 'modal-confirm') {
            resolveConfirm(false);
          } else {
            backdrop.classList.remove('open');
          }
        }
      });
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    document.getElementById('confirm-ok-btn')?.addEventListener('click', () => resolveConfirm(true));
    document.getElementById('confirm-cancel-btn')?.addEventListener('click', () => resolveConfirm(false));
    document.getElementById('confirm-close-x')?.addEventListener('click', () => resolveConfirm(false));
  }

  NMT.ui = {
    showToast,
    openModal,
    closeModal,
    closeAllModals,
    hasOpenModal,
    confirmDialog,
    applyTheme,
    initModals
  };
})(window.NMT = window.NMT || {});
