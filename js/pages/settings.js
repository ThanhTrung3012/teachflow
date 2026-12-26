// Trang Cài đặt SoftUI: thông tin giáo viên, đơn giá gợi ý, tùy chỉnh giao diện SoftUI, PWA, sao lưu, đăng xuất.
import { esc } from '../util.js';
import * as store from '../store.js';
import { toast, downloadFile, icon, headHTML } from '../ui.js';
import { applySoftPreferences, setSalaryHidden, isSalaryHidden } from '../app.js';

export function render(root, { params = [], onSignOut }) {
  const s = store.state.settings;
  const u = store.state.user;
  const local = store.backendMode() === 'local';
  const focusBackup = params[0] === 'backup';

  const curAccent = localStorage.getItem('teachflow:accent') || '';
  const curCompact = localStorage.getItem('teachflow:compact') === '1';
  const curMotion = localStorage.getItem('teachflow:motion') !== 'reduced';
  const curDark = document.documentElement.dataset.theme === 'dark';
  const curHideSalary = isSalaryHidden();

  root.innerHTML = `
    ${headHTML(focusBackup ? 'Tài khoản & Sao lưu' : 'Cài đặt', 'Thông tin giáo viên, đơn giá mặc định, giao diện SoftUI và sao lưu dữ liệu.')}
    ${local ? '<div class="tf-alert tf-alert-warn">🧪 <b>Chế độ thử nghiệm:</b> chưa cấu hình Firebase nên dữ liệu chỉ lưu trong trình duyệt này. Điền <code>js/config.js</code> để dùng Firebase thật (xem README).</div>' : ''}

    <div class="settings-form">
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));align-items:start">
        <section class="form-sheet">
          <header class="form-section-head">
            <span class="form-section-icon">${icon('user')}</span>
            <div><h3>Thông tin giáo viên &amp; Đơn giá theo loại ca</h3><p>Khi đổi đơn giá ở đây, các buổi thuộc tháng chưa chốt lương sẽ tự động cập nhật thành tiền.</p></div>
          </header>
          <form id="set-form">
            <div class="form-grid">
              <div class="form-field full"><label for="set-teacher-name">Tên giáo viên (hiển thị là "GV chính / GV dạy")</label><div class="control-wrap"><input id="set-teacher-name" name="teacherName" value="${esc(s.teacherName)}" required></div></div>
              <div class="form-field"><label for="set-default-rate">Đơn giá lớp chính (đ/giờ)</label><div class="control-wrap"><input id="set-default-rate" type="number" name="defaultRate" min="0" step="1000" value="${s.defaultRate}"></div></div>
              <div class="form-field"><label for="set-trial-rate">Đơn giá ca Trial (đ/giờ)</label><div class="control-wrap"><input id="set-trial-rate" type="number" name="trialRate" min="0" step="1000" value="${s.trialRate}"></div></div>
              <div class="form-field full"><label for="set-makeup-rate">Đơn giá ca Dạy bù (đ/giờ)</label><div class="control-wrap"><input id="set-makeup-rate" type="number" name="makeupRate" min="0" step="1000" value="${s.makeupRate}"></div></div>
            </div>
            <div class="form-actions"><button class="btn btn-primary" type="submit">${icon('check')}Lưu cài đặt</button></div>
          </form>
        </section>

        <section class="form-sheet">
          <header class="form-section-head">
            <span class="form-section-icon">${icon('layers')}</span>
            <div><h3>Giao diện &amp; Hiển thị SoftUI</h3><p>Tùy chỉnh màu nhấn, mật độ bảng và quyền riêng tư.</p></div>
          </header>
          <div class="form-field" style="margin-bottom:10px">
            <label for="pref-accent">Màu nhấn (Accent)</label>
            <div class="control-wrap">
              <select id="pref-accent" aria-label="Màu nhấn giao diện">
                <option value="" ${curAccent === '' ? 'selected' : ''}>Xanh Slate (Mặc định)</option>
                <option value="Cyan" ${curAccent === 'Cyan' ? 'selected' : ''}>Xanh Ngọc (Cyan)</option>
                <option value="Violet" ${curAccent === 'Violet' ? 'selected' : ''}>Tím (Violet)</option>
              </select>
            </div>
          </div>
          <label class="setting-row">
            <div><strong>Giao diện tối (Dark theme)</strong><p>Chuyển giữa nền sáng và nền tối SoftUI.</p></div>
            <input class="switch" id="pref-dark" type="checkbox" role="switch" ${curDark ? 'checked' : ''}>
          </label>
          <label class="setting-row">
            <div><strong>Ẩn số tiền lương</strong><p>Làm mờ các con số tiền lương khi mở ở nơi công cộng.</p></div>
            <input class="switch" id="pref-hide-salary" type="checkbox" role="switch" ${curHideSalary ? 'checked' : ''}>
          </label>
          <label class="setting-row">
            <div><strong>Bảng dữ liệu gọn (Compact)</strong><p>Giảm khoảng cách dòng để xem nhiều buổi dạy hơn.</p></div>
            <input class="switch" id="pref-compact" type="checkbox" role="switch" ${curCompact ? 'checked' : ''}>
          </label>
          <label class="setting-row">
            <div><strong>Hiệu ứng chuyển động</strong><p>Bật hiệu ứng chuyển trang, cuộn số và gợn sóng SoftUI.</p></div>
            <input class="switch" id="pref-motion" type="checkbox" role="switch" ${curMotion ? 'checked' : ''}>
          </label>
        </section>

        <section class="form-sheet" id="backup-card">
          <header class="form-section-head">
            <span class="form-section-icon">${icon('shield')}</span>
            <div><h3>Tài khoản &amp; Sao lưu dữ liệu</h3><p>Quản lý phiên đăng nhập và xuất bản sao lưu JSON.</p></div>
          </header>
          <dl class="detail-facts" style="margin-bottom:14px">
            <div><dt>Email tài khoản</dt><dd>${esc(u.email)}</dd></div>
            <div><dt>Nơi lưu dữ liệu</dt><dd>${local ? 'Trình duyệt này (thử nghiệm)' : 'Firebase Firestore'}</dd></div>
          </dl>
          <div class="row-actions" style="flex-wrap:wrap">
            <button class="btn" type="button" id="backup">${icon('download')}Sao lưu dữ liệu (JSON)</button>
            <button class="btn btn-danger" type="button" id="logout">${icon('logout')}Đăng xuất</button>
          </div>
        </section>

        <section class="form-sheet" id="pwa-card">
          <header class="form-section-head">
            <span class="form-section-icon">${icon('download')}</span>
            <div><h3>Cài TeachFlow lên điện thoại</h3><p>Thêm TeachFlow vào màn hình chính để mở như ứng dụng độc lập.</p></div>
          </header>
          <div class="row-actions" style="margin-bottom:12px">
            <button class="btn btn-primary" id="install-app" type="button">${icon('plus')}Cài ứng dụng</button>
          </div>
          <p id="install-help" class="muted small" style="margin:0" aria-live="polite">Android: bấm “Cài ứng dụng” hoặc chọn “Cài đặt ứng dụng” trong menu trình duyệt. iPhone/iPad: mở bằng Safari, bấm nút Chia sẻ rồi chọn “Thêm vào MH chính”.</p>
        </section>
      </div>
    </div>`;

  root.querySelector('#set-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await store.saveSettings({
        teacherName: fd.get('teacherName').trim() || s.teacherName,
        defaultRate: Number(fd.get('defaultRate')) || 0,
        trialRate: Number(fd.get('trialRate')) || 0,
        makeupRate: Number(fd.get('makeupRate')) || 0,
      });
      if (res?.updatedSessions) {
        toast(`Đã lưu cài đặt và cập nhật thành tiền cho ${res.updatedSessions} buổi học${res.lockedSkipped ? ` (giữ nguyên ${res.lockedSkipped} buổi đã chốt lương)` : ''}.`);
      } else if (res?.lockedSkipped) {
        toast(`Đã lưu cài đặt (giữ nguyên ${res.lockedSkipped} buổi thuộc tháng đã chốt lương).`);
      } else {
        toast('Đã lưu cài đặt.');
      }
    } catch (ex) { toast(store.friendlyError(ex), 'err'); }
  });

  root.querySelector('#pref-accent').addEventListener('change', (e) => {
    localStorage.setItem('teachflow:accent', e.target.value);
    applySoftPreferences();
    toast('Đã cập nhật màu nhấn.');
  });
  root.querySelector('#pref-dark').addEventListener('change', (e) => {
    window.TeachFlowTheme?.set?.(e.target.checked ? 'dark' : 'light');
  });
  root.querySelector('#pref-hide-salary').addEventListener('change', (e) => {
    setSalaryHidden(e.target.checked);
  });
  root.querySelector('#pref-compact').addEventListener('change', (e) => {
    localStorage.setItem('teachflow:compact', e.target.checked ? '1' : '0');
    applySoftPreferences();
  });
  root.querySelector('#pref-motion').addEventListener('change', (e) => {
    localStorage.setItem('teachflow:motion', e.target.checked ? 'full' : 'reduced');
    applySoftPreferences();
  });

  const syncThemeSwitch = (e) => {
    const sw = root.querySelector('#pref-dark');
    if (sw) sw.checked = e.detail?.theme === 'dark';
  };
  const syncSalarySwitch = (e) => {
    const sw = root.querySelector('#pref-hide-salary');
    if (sw) sw.checked = !!e.detail?.hidden;
  };
  window.addEventListener('teachflow:theme', syncThemeSwitch);
  window.addEventListener('teachflow:salary-privacy', syncSalarySwitch);

  const installButton = root.querySelector('#install-app');
  const installHelp = root.querySelector('#install-help');
  const updateInstallState = () => {
    const available = Boolean(window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone);
    installButton.textContent = available ? 'Đã cài trên thiết bị này' : 'Cài ứng dụng';
    installButton.disabled = available;
  };
  installButton.onclick = () => {
    window.dispatchEvent(new Event('teachflow-install'));
    if (!window.matchMedia('(display-mode: standalone)').matches && !window.navigator.standalone) {
      installHelp.textContent = 'Nếu không thấy hộp thoại cài đặt, hãy mở menu trình duyệt và chọn “Thêm vào màn hình chính” hoặc “Cài đặt ứng dụng”. Trên iPhone/iPad, dùng Safari → Chia sẻ → Thêm vào MH chính.';
    }
  };
  window.addEventListener('teachflow-install-ready', updateInstallState);
  window.addEventListener('teachflow-installed', updateInstallState);
  updateInstallState();

  root.querySelector('#backup').onclick = () => downloadFile(`teachflow-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(store.exportAll(), null, 2), 'application/json');
  root.querySelector('#logout').onclick = onSignOut;

  if (focusBackup) {
    requestAnimationFrame(() => root.querySelector('#backup-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
}
