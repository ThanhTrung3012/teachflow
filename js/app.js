// Điểm vào của ứng dụng: xác thực, SoftUI shell, đồng bộ dock/submenu, tìm kiếm nhanh, bộ định tuyến (#/trang).
import * as store from './store.js';
import { toast, $, icon } from './ui.js';
import { esc, fmtDate } from './util.js';
import * as dashboard from './pages/dashboard.js';
import * as classes from './pages/classes.js';
import * as calendar from './pages/calendar.js';
import * as results from './pages/results.js';
import * as salary from './pages/salary.js';
import * as income from './pages/income.js';
import * as settings from './pages/settings.js';
import { openEventForm } from './forms.js';

const PAGES = { dashboard, classes, calendar, results, salary, income, settings };

let shellReady = false;
let loadingUid = null;
let authFromForm = false;
let wasSignedIn = false;
let renderedKey = null;
let featherFrame = 0;

// ---------------------------------------------------------------- Preferences (SoftUI + Salary privacy)
export function applySoftPreferences() {
  const root = document.documentElement;
  const accent = localStorage.getItem('teachflow:accent') || '';
  const compact = localStorage.getItem('teachflow:compact') === '1';
  const reduced = localStorage.getItem('teachflow:motion') === 'reduced';
  if (accent) root.dataset.accent = accent;
  else delete root.dataset.accent;
  root.dataset.density = compact ? 'compact' : 'comfortable';
  root.dataset.motion = reduced ? 'reduced' : 'full';
  window.dispatchEvent(new CustomEvent('glass:preferences'));
}

export function setSalaryHidden(hidden) {
  localStorage.setItem('teachflow-hide-salary', hidden ? '1' : '0');
  document.body.classList.toggle('salary-hidden', hidden);
  const label = document.getElementById('salary-privacy-label');
  if (label) label.textContent = hidden ? 'Hiện lương' : 'Ẩn lương';
  window.dispatchEvent(new CustomEvent('teachflow:salary-privacy', { detail: { hidden } }));
}

export function isSalaryHidden() {
  return localStorage.getItem('teachflow-hide-salary') === '1';
}

function syncAccountChrome() {
  if (!store.state.user) return;
  const name = store.teacherName();
  const avatarUrl = store.teacherAvatar();
  const initial = (name[0] || '?').toUpperCase();
  const nameEl = document.getElementById('account-name');
  const avatarEl = document.getElementById('account-avatar');
  const toggleEl = document.getElementById('account-toggle');
  if (nameEl) nameEl.textContent = name;
  if (avatarEl) {
    if (avatarUrl) {
      if (avatarEl.dataset.avatarUrl !== avatarUrl) {
        avatarEl.dataset.avatarUrl = avatarUrl;
        avatarEl.classList.add('has-portrait');
        const img = document.createElement('img');
        img.src = avatarUrl;
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        img.decoding = 'async';
        img.addEventListener('error', () => {
          avatarEl.classList.remove('has-portrait');
          avatarEl.textContent = initial;
        }, { once: true });
        avatarEl.replaceChildren(img);
      }
    } else {
      delete avatarEl.dataset.avatarUrl;
      avatarEl.classList.remove('has-portrait');
      avatarEl.textContent = initial;
    }
  }
  if (toggleEl) toggleEl.setAttribute('aria-label', `Tài khoản ${name}`);
}

// ---------------------------------------------------------------- Scroll feathering inside #page-content
function updateFeather() {
  featherFrame = 0;
  const content = document.getElementById('page-content');
  if (!content) return;
  const max = Math.max(0, content.scrollHeight - content.clientHeight);
  const size = Math.min(28, Math.max(16, content.clientHeight * 0.05));
  const top = max > 1 && content.scrollTop > 1 ? Math.min(size, content.scrollTop) : 0;
  const bottom = max > 1 && max - content.scrollTop > 1 ? Math.min(size, max - content.scrollTop) : 0;
  content.style.setProperty('--content-fade-top', `${top}px`);
  content.style.setProperty('--content-fade-bottom', `${bottom}px`);
}

function queueFeather() {
  if (!featherFrame) featherFrame = requestAnimationFrame(updateFeather);
}

// ---------------------------------------------------------------- Router & Dock Sync
const parseRoute = () => {
  const raw = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const parts = raw.split('/');
  return { page: PAGES[parts[0]] ? parts[0] : 'dashboard', params: parts.slice(1), raw };
};

export const navigate = (path) => {
  const target = '#/' + path;
  if (location.hash === target) renderPage();
  else location.hash = target;
};

function resolveNavTarget(page, params) {
  if (page === 'dashboard') return ['home', 'Dashboard'];
  if (page === 'results') return ['home', 'Bảng kết quả'];
  if (page === 'classes') {
    if (params[0]) return ['classes', 'Tất cả lớp học'];
    const st = classes.getStatusFilter?.() || '';
    if (st === 'active') return ['classes', 'Đang dạy'];
    if (st === 'ended') return ['classes', 'Hoàn thành'];
    return ['classes', 'Tất cả lớp học'];
  }
  if (page === 'calendar') {
    const mode = calendar.getMode?.() || 'month';
    if (mode === 'week') return ['calendar', 'Lịch tuần'];
    if (mode === 'day') return ['calendar', 'Lịch ngày'];
    return ['calendar', 'Lịch tháng'];
  }
  if (page === 'salary') return ['finance', 'Lương tháng'];
  if (page === 'income') return ['finance', 'Thu nhập năm'];
  if (page === 'settings') {
    return params[0] === 'backup' ? ['admin', 'Tài khoản & Sao lưu'] : ['admin', 'Cài đặt chung'];
  }
  return ['home', 'Dashboard'];
}

function renderPage(forceEnter = false) {
  if (!shellReady || !store.state.user) return;
  syncAccountChrome();
  const { page, params, raw } = parseRoute();
  const content = document.getElementById('page-content');
  if (!content) return;

  const routeKey = `${page}:${params.join('/')}:${classes.getStatusFilter?.() || ''}:${calendar.getMode?.() || ''}`;
  const entering = forceEnter || (renderedKey !== null && renderedKey !== raw);

  const [navView, navLabel] = resolveNavTarget(page, params);
  window.GlassNavigation?.sync?.(navView, navLabel);

  const drawContent = () => {
    const scrollTop = entering ? 0 : content.scrollTop;
    const root = document.createElement('div');
    root.className = 'page-root';
    content.replaceChildren(root);
    try {
      PAGES[page].render(root, {
        params,
        refresh: () => renderPage(false),
        navigate,
        onSignOut: signOut,
      });
    } catch (e) {
      console.error(e);
      root.innerHTML = `<div class="tf-alert tf-alert-warn">Không hiển thị được trang này: ${esc(e.message)}</div>`;
    }
    content.scrollTop = scrollTop;
    queueFeather();
    renderedKey = raw;
    if (entering) {
      window.GlassMotion?.mount?.(content, { enter: true });
    }
  };

  if (entering && window.GlassMotion) {
    window.GlassMotion.swap(content, drawContent, { enter: true });
  } else {
    window.GlassMotion?.finish?.();
    drawContent();
  }
}

function bindShellEvents() {
  const workspace = document.getElementById('workspace');
  const content = document.getElementById('page-content');

  workspace.addEventListener('viewchange', (e) => {
    if (!shellReady || !store.state.user) return;
    const { view, subview } = e.detail || {};
    if (view === 'home') {
      navigate(subview === 'Bảng kết quả' ? 'results' : 'dashboard');
    } else if (view === 'classes') {
      const st = subview === 'Đang dạy' ? 'active' : subview === 'Hoàn thành' ? 'ended' : '';
      classes.setStatusFilter?.(st);
      navigate('classes');
    } else if (view === 'calendar') {
      const mode = subview === 'Lịch tuần' ? 'week' : subview === 'Lịch ngày' ? 'day' : 'month';
      calendar.setMode?.(mode);
      navigate('calendar');
    } else if (view === 'finance') {
      navigate(subview === 'Thu nhập năm' ? 'income' : 'salary');
    } else if (view === 'admin') {
      navigate(subview === 'Tài khoản & Sao lưu' ? 'settings/backup' : 'settings');
    }
  });

  workspace.addEventListener('account:editprofile', () => navigate('settings'));
  workspace.addEventListener('account:logout', () => signOut());

  document.getElementById('toggle-salary-privacy')?.addEventListener('click', () => {
    setSalaryHidden(!isSalaryHidden());
    document.getElementById('account-dropdown').hidden = true;
    document.getElementById('account-toggle')?.setAttribute('aria-expanded', 'false');
  });

  content.addEventListener('scroll', queueFeather, { passive: true });
  content.addEventListener('toggle', (e) => {
    if (e.target.matches('details')) queueFeather();
  }, true);
  window.addEventListener('resize', queueFeather);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(queueFeather).observe(content);

  initGlobalSearch();
}

// ---------------------------------------------------------------- Global Search (⌘ K)
function initGlobalSearch() {
  const box = document.getElementById('global-search');
  const input = document.getElementById('global-search-input');
  const resultsEl = document.getElementById('global-search-results');
  if (!box || !input || !resultsEl) return;

  const limit = 8;
  const pageEntries = [
    { title: 'Dashboard · Tổng quan tháng', kind: 'Trang', ico: 'grid', run: () => navigate('dashboard') },
    { title: 'Bảng kết quả · Đối chiếu giờ dạy', kind: 'Trang', ico: 'list', run: () => navigate('results') },
    { title: 'Lớp học · Danh sách lớp', kind: 'Trang', ico: 'box', run: () => { classes.setStatusFilter?.(''); navigate('classes'); } },
    { title: 'Lịch dạy · Tháng / Tuần / Ngày', kind: 'Trang', ico: 'clock', run: () => navigate('calendar') },
    { title: 'Lương tháng · KPI & chốt lương', kind: 'Trang', ico: 'wallet', run: () => navigate('salary') },
    { title: 'Thu nhập năm · Theo dõi 12 tháng', kind: 'Trang', ico: 'chart', run: () => navigate('income') },
    { title: 'Cài đặt · Giáo viên, giao diện & sao lưu', kind: 'Trang', ico: 'settings', run: () => navigate('settings') },
  ];

  let entries = [];
  let selected = -1;

  function findMatches(rawQuery) {
    const q = rawQuery.trim().toLowerCase();
    const out = pageEntries.filter((p) => !q || p.title.toLowerCase().includes(q)).slice(0, limit);
    if (out.length === limit || !store.state.user) return out;

    for (const c of store.classesList()) {
      const label = `${c.classCode} · ${c.className}${c.course ? ' · ' + c.course : ''}`;
      if (label.toLowerCase().includes(q) || (c.students || '').toLowerCase().includes(q)) {
        out.push({ title: label, kind: 'Lớp học', ico: 'box', run: () => navigate(`classes/${c.id}`) });
        if (out.length === limit) return out;
      }
    }

    for (const ev of store.events()) {
      const title = ev.type === 'personal' ? ev.className : `${ev.classCode || ev.className}${ev.lessonNo ? ' · B' + ev.lessonNo : ''}`;
      const label = `${fmtDate(ev.date)} ${ev.startTime} · ${title}`;
      const haystack = `${label} ${ev.student || ''} ${ev.course || ''} ${ev.note || ''}`.toLowerCase();
      if (q && haystack.includes(q)) {
        out.push({ title: label, kind: 'Buổi học', ico: 'clock', run: () => openEventForm({ id: ev.id }) });
        if (out.length === limit) return out;
      }
    }
    return out;
  }

  function build() {
    entries = findMatches(input.value);
    selected = -1;
    input.removeAttribute('aria-activedescendant');
    resultsEl.innerHTML = entries.length
      ? entries.map((x, i) => `<div class="global-search-option" id="search-result-${i}" role="option" aria-selected="false" data-search-result="${i}">${icon(x.ico)}<span>${esc(x.title)}</span><small>${esc(x.kind)}</small></div>`).join('')
      : '<p class="search-empty" role="status">Không tìm thấy kết quả phù hợp.</p>';
    resultsEl.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function open() { box.classList.add('is-open'); build(); }
  function close() {
    box.classList.remove('is-open');
    resultsEl.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    selected = -1;
  }
  function run(i) {
    const entry = entries[i];
    if (!entry) return;
    close();
    input.value = '';
    input.blur();
    entry.run();
  }

  input.addEventListener('focus', open);
  input.addEventListener('input', build);
  resultsEl.addEventListener('pointerdown', (e) => {
    const row = e.target.closest('[data-search-result]');
    if (row) { e.preventDefault(); run(Number(row.dataset.searchResult)); }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); input.blur(); }
    else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      if (!entries.length) return;
      selected = selected < 0
        ? (e.key === 'ArrowDown' ? 0 : entries.length - 1)
        : (selected + (e.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length;
      for (const [i, row] of [...resultsEl.querySelectorAll('[role="option"]')].entries()) {
        row.setAttribute('aria-selected', i === selected ? 'true' : 'false');
      }
      input.setAttribute('aria-activedescendant', `search-result-${selected}`);
      resultsEl.children[selected]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(selected < 0 ? 0 : selected);
    }
  });
  document.addEventListener('pointerdown', (e) => { if (!box.contains(e.target)) close(); });
  box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget)) close(); });
  document.addEventListener('keydown', (e) => {
    if (document.documentElement.dataset.session === 'signed-in' && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) {
        if (document.activeElement === input) open();
        else input.focus();
      }
    }
  });
}

// ---------------------------------------------------------------- Auth UI
function bindLoginForm() {
  const form = document.getElementById('login-form');
  const titleEl = document.getElementById('login-title');
  const nameField = document.getElementById('login-name-field');
  const nameInput = document.getElementById('login-name');
  const emailInput = document.getElementById('login-email');
  const passInput = document.getElementById('login-password');
  const passToggle = document.getElementById('login-password-toggle');
  const errEl = document.getElementById('login-error');
  const submitBtn = document.getElementById('login-submit');
  const forgotBtn = document.getElementById('login-forgot');
  const googleWrap = document.getElementById('login-google-wrap');
  const googleBtn = document.getElementById('google-login');
  const localNote = document.getElementById('login-local-note');
  const tabLogin = document.getElementById('auth-tab-login');
  const tabSignup = document.getElementById('auth-tab-signup');

  let mode = 'login';

  function setError(msg = '') {
    errEl.hidden = !msg;
    errEl.textContent = msg;
  }

  function syncMode() {
    const local = store.backendMode() === 'local';
    const isSignup = mode === 'signup';
    localNote.hidden = !local;
    googleWrap.hidden = local;
    nameField.hidden = !isSignup;
    forgotBtn.hidden = isSignup || local;
    titleEl.textContent = isSignup ? 'Tạo tài khoản' : 'Đăng nhập';
    submitBtn.textContent = isSignup ? 'Tạo tài khoản' : 'Đăng nhập';
    passInput.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
    tabLogin.setAttribute('aria-selected', String(!isSignup));
    tabLogin.setAttribute('aria-pressed', String(!isSignup));
    tabSignup.setAttribute('aria-selected', String(isSignup));
    tabSignup.setAttribute('aria-pressed', String(isSignup));
    setError('');
  }

  for (const tab of [tabLogin, tabSignup]) {
    tab.addEventListener('click', () => {
      mode = tab.dataset.authMode;
      syncMode();
    });
  }

  passToggle.addEventListener('click', () => {
    const show = passInput.type === 'password';
    passInput.type = show ? 'text' : 'password';
    passToggle.textContent = show ? 'Ẩn' : 'Hiện';
    passToggle.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  });

  form.addEventListener('input', () => setError(''));

  forgotBtn.addEventListener('click', async () => {
    const email = emailInput.value.trim();
    if (!email) return setError('Nhập email trước, rồi bấm "Quên mật khẩu?".');
    try {
      await store.resetPassword(email);
      toast('Đã gửi email đặt lại mật khẩu.');
    } catch (ex) {
      setError(store.friendlyError(ex));
    }
  });

  googleBtn.addEventListener('click', async () => {
    googleBtn.disabled = true;
    authFromForm = true;
    setError('');
    try {
      await store.signInWithGoogle();
    } catch (ex) {
      authFromForm = false;
      setError(store.friendlyError(ex));
      googleBtn.disabled = false;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    const pw = passInput.value;
    if (!email || pw.length < 6) {
      setError('Vui lòng nhập email hợp lệ và mật khẩu (tối thiểu 6 ký tự).');
      (!email ? emailInput : passInput).focus();
      return;
    }
    submitBtn.disabled = true;
    authFromForm = true;
    setError('');
    try {
      if (mode === 'login') await store.signIn(email, pw);
      else await store.signUp(email, pw, nameInput.value.trim());
    } catch (ex) {
      authFromForm = false;
      setError(store.friendlyError(ex));
      submitBtn.disabled = false;
    }
  });

  return { resetUI: syncMode, unlockButtons: () => { submitBtn.disabled = false; googleBtn.disabled = false; } };
}

async function signOut() {
  try {
    await store.signOutUser();
  } catch (e) {
    toast(store.friendlyError(e), 'err');
  }
}

// ---------------------------------------------------------------- Boot
async function boot() {
  applySoftPreferences();
  setSalaryHidden(isSalaryHidden());
  bindShellEvents();
  const loginCtrl = bindLoginForm();
  const bootMsg = document.getElementById('boot-message');

  try {
    await store.initBackend();
  } catch (e) {
    console.error(e);
    if (bootMsg) {
      bootMsg.innerHTML = `Không kết nối được Firebase: ${esc(e.message)}<br><small>Kiểm tra lại <code>js/config.js</code> và kết nối mạng.</small>`;
    }
    return;
  }

  loginCtrl.resetUI();

  store.onAuthChange(async (user) => {
    if (!user) {
      loadingUid = null;
      shellReady = false;
      renderedKey = null;
      loginCtrl.resetUI();
      loginCtrl.unlockButtons();
      await window.TeachFlowSessionFx?.setSignedOut(wasSignedIn);
      wasSignedIn = false;
      return;
    }

    if (loadingUid === user.uid) return;
    loadingUid = user.uid;
    if (!authFromForm && bootMsg) bootMsg.textContent = 'Đang tải dữ liệu…';

    try {
      await store.loadUserData(user);
      shellReady = true;
      renderedKey = null;
      renderPage(false);
      const animateEnter = authFromForm;
      authFromForm = false;
      wasSignedIn = true;
      await window.TeachFlowSessionFx?.setSignedIn(animateEnter);
      window.GlassNavigation?.remeasure?.();
      loginCtrl.unlockButtons();
    } catch (e) {
      console.error(e);
      loadingUid = null;
      authFromForm = false;
      shellReady = false;
      toast(store.friendlyError(e), 'err', 8000);
      await store.signOutUser().catch(() => {});
      loginCtrl.resetUI();
      loginCtrl.unlockButtons();
      await window.TeachFlowSessionFx?.setSignedOut(false);
    }
  });

  store.subscribe(() => renderPage(false));
  window.addEventListener('hashchange', () => renderPage(true));

  // Refresh date-sensitive reminders when a lesson ends while the app remains open.
  setInterval(() => {
    const { page } = parseRoute();
    if (
      shellReady &&
      ['dashboard', 'salary'].includes(page) &&
      !document.querySelector('dialog[open]') &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
    ) {
      renderPage(false);
    }
  }, 30_000);
}

boot();
