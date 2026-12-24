// Thành phần giao diện SoftUI dùng chung: icon, toast, hộp thoại <dialog>, huy hiệu, bộ chọn tháng.
import { esc, fmtMonth, shiftMonth, currentMonth } from './util.js';
import { TYPE_LABEL, STATUS_LABEL, CLASS_STATUS_LABEL } from './calc.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ICON_NAMES = new Set([
  'archive', 'ban', 'bell', 'box', 'cart', 'chart', 'check', 'clock',
  'close', 'document', 'download', 'edit', 'expand', 'eye', 'grid', 'heart',
  'image', 'layers', 'left', 'list', 'mail', 'minus', 'plus', 'receipt',
  'refresh', 'return', 'right', 'search', 'settings', 'shield', 'star', 'tag',
  'trash', 'truck', 'upload', 'user', 'users', 'wallet',
]);

export function iconPath(name) {
  return `images/icons/${ICON_NAMES.has(name) ? name : 'grid'}.svg`;
}

export function icon(name) {
  return `<img class="ui-icon" src="${iconPath(name)}" alt="">`;
}

export function headHTML(title, description = '', actions = '') {
  return `
    <header class="page-head">
      <div>
        <h2>${esc(title)}</h2>
        ${description ? `<p>${esc(description)}</p>` : ''}
      </div>
      <div class="head-actions">${actions}</div>
    </header>`;
}

// ---------- Toast ----------
export function toast(message, kind = 'ok', ms = 4200) {
  const box = document.getElementById('toast-stack') || document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  const isErr = kind === 'err';
  el.className = `toast glass-popover${isErr ? ' error' : ''}`;
  el.setAttribute('role', isErr ? 'alert' : 'status');
  el.innerHTML = `${icon(isErr ? 'ban' : 'check')}<span>${esc(message)}</span>`;
  box.appendChild(el);
  setTimeout(() => el.classList.add('hide'), ms);
  setTimeout(() => el.remove(), ms + 360);
}

// ---------- Modal (<dialog class="glass-dialog">) ----------
let dialogSeq = 0;

/** Mở hộp thoại SoftUI. body là HTML. Trả về { el, close }. */
export function openModal({ title, subtitle = '', body, footer = '', wide = false, compact = false, danger = false, iconName = '', onClose }) {
  const root = document.getElementById('modal-root') || document.body;
  const dialog = document.createElement('dialog');
  const titleId = `tf-dialog-title-${++dialogSeq}`;
  const mark = iconName || (danger ? 'ban' : 'edit');

  dialog.className = 'glass-dialog app-dialog';
  dialog.dataset.size = wide ? 'wide' : compact ? 'compact' : 'standard';
  dialog.dataset.tone = danger ? 'danger' : 'neutral';
  dialog.setAttribute('aria-labelledby', titleId);
  dialog.innerHTML = `
    <div class="dialog-frame">
      <header class="dialog-head">
        <span class="dialog-emblem" aria-hidden="true">${icon(mark)}</span>
        <div class="dialog-heading">
          <h2 id="${titleId}" tabindex="-1">${esc(title)}</h2>
          ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
        </div>
        <button class="icon-btn dialog-close" type="button" data-close aria-label="Đóng">${icon('close')}</button>
      </header>
      <div class="dialog-body">${body}</div>
      ${footer ? `<footer class="dialog-footer"><div class="dialog-actions">${footer}</div></footer>` : ''}
    </div>`;

  root.appendChild(dialog);
  document.body.classList.add('modal-open');
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    dialog.remove();
    if (!document.querySelector('dialog[open]')) document.body.classList.remove('modal-open');
    onClose?.();
  };

  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('mousedown', (e) => {
    if (e.target === dialog) dialog._downOnBackdrop = true;
  });
  dialog.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]') || (e.target === dialog && dialog._downOnBackdrop)) close();
    dialog._downOnBackdrop = false;
  });

  dialog.querySelector(`#${titleId}`)?.focus({ preventScroll: true });
  return { el: dialog, close };
}

export function confirmDialog({ title = 'Xác nhận', message, okText = 'Đồng ý', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    const m = openModal({
      title,
      compact: true,
      danger,
      iconName: danger ? 'ban' : 'check',
      body: `<div class="dialog-message confirm-msg">${message}</div>`,
      footer: `<button class="btn" type="button" data-close>Hủy</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-ok>${icon('check')}${esc(okText)}</button>`,
      onClose: () => done(false),
    });
    m.el.querySelector('[data-ok]').addEventListener('click', () => { done(true); m.close(); });
  });
}

// ---------- Huy hiệu SoftUI ----------
const TYPE_TONE = { main: 'blue', trial: 'amber', makeup: 'green', personal: 'violet' };
const STATUS_TONE = { scheduled: 'blue', done: 'green', cancelled: 'rose' };
const CLASS_STATUS_TONE = { active: 'green', ended: 'slate', paused: 'amber' };

export const typeBadge = (t) => `<span class="badge ${TYPE_TONE[t] || 'slate'}"><i class="status-dot" aria-hidden="true"></i>${esc(TYPE_LABEL[t] || t)}</span>`;
export function statusBadge(e) {
  if (e.type === 'personal') return '<span class="muted">—</span>';
  return `<span class="badge ${STATUS_TONE[e.status] || 'slate'}"><i class="status-dot" aria-hidden="true"></i>${esc(STATUS_LABEL[e.status] || e.status)}</span>`;
}
export const classStatusBadge = (s) => `<span class="badge ${CLASS_STATUS_TONE[s] || 'slate'}"><i class="status-dot" aria-hidden="true"></i>${esc(CLASS_STATUS_LABEL[s] || s)}</span>`;

// ---------- Bộ chọn tháng ----------
export function monthPickerHTML(ym, { allowAll = false } = {}) {
  return `
    <div class="month-picker">
      <button class="icon-btn" type="button" data-month-step="-1" aria-label="Tháng trước" title="Tháng trước">${icon('left')}</button>
      <input type="month" data-month-input value="${ym || ''}" aria-label="Chọn tháng">
      <button class="icon-btn" type="button" data-month-step="1" aria-label="Tháng sau" title="Tháng sau">${icon('right')}</button>
      <button class="btn btn-sm" type="button" data-month-today>Tháng này</button>
      ${allowAll ? '<button class="btn btn-sm" type="button" data-month-all>Tất cả</button>' : ''}
    </div>`;
}
export function bindMonthPicker(root, getMonth, setMonth) {
  root.addEventListener('click', (e) => {
    const step = e.target.closest('[data-month-step]');
    if (step) setMonth(shiftMonth(getMonth() || currentMonth(), Number(step.dataset.monthStep)));
    if (e.target.closest('[data-month-today]')) setMonth(currentMonth());
    if (e.target.closest('[data-month-all]')) setMonth('');
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-month-input]')) setMonth(e.target.value || '');
  });
}

export const monthTitle = (ym) => (ym ? `THÁNG ${fmtMonth(ym)}` : 'TẤT CẢ CÁC THÁNG');

export function emptyState(text, action = '', iconName = 'box') {
  return `<div class="empty-state">${icon(iconName)}<h3>Chưa có dữ liệu</h3><p>${text}</p>${action}</div>`;
}

export function downloadFile(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
