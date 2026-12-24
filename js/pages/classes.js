// Trang Lớp học SoftUI: danh sách + chi tiết lớp (kèm danh sách buổi, nghỉ / khôi phục).
import { esc, money, fmtHours, fmtDate, DOW_SHORT, weekday, norm } from '../util.js';
import { CLASS_STATUS_LABEL, CLASS_TYPE_LABEL, STATUS_LABEL } from '../calc.js';
import * as store from '../store.js';
import { classStatusBadge, statusBadge, emptyState, confirmDialog, toast, icon, headHTML } from '../ui.js';
import { openClassForm, openEventForm, cancelSessionFlow, restoreSessionFlow } from '../forms.js';

const filters = { q: '', status: '' };

export const getStatusFilter = () => filters.status;
export const setStatusFilter = (st) => { filters.status = st || ''; };

const scheduleText = (c) => `${[...c.studyDays].sort((a, b) => ((a || 7) - (b || 7))).map((d) => (d === 0 ? 'CN' : 'T' + (d + 1))).join(' + ')} · ${c.startTime}–${c.endTime}`;

function progress(c) {
  const main = store.classMain(c.id);
  const active = main.filter((s) => s.status !== 'cancelled');
  const done = active.filter((s) => s.status === 'done').length;
  return { total: active.length, done, cancelled: main.length - active.length };
}

function completionDate(c) {
  const doneDates = store.classMain(c.id).filter((s) => s.status === 'done').map((s) => s.date).sort();
  return doneDates.at(-1) || c.endDate || '';
}

function sortClasses(classes) {
  return [...classes].sort((a, b) => {
    const aEnded = a.status === 'ended', bEnded = b.status === 'ended';
    if (aEnded !== bEnded) return aEnded ? 1 : -1;
    if (aEnded) return completionDate(b).localeCompare(completionDate(a)) || a.classCode.localeCompare(b.classCode);
    return a.classCode.localeCompare(b.classCode);
  });
}

export function render(root, { params, refresh, navigate }) {
  if (params[0]) return renderDetail(root, params[0], { refresh, navigate });
  const allClasses = store.classesList();
  const classes = sortClasses(allClasses.filter((c) => {
    if (filters.status && c.status !== filters.status) return false;
    const q = norm(filters.q);
    return !q || [c.classCode, c.className, c.course, c.students].some((x) => norm(x).includes(q));
  }));

  const statusTabs = [
    ['', 'Tất cả', allClasses.length],
    ...Object.entries(CLASS_STATUS_LABEL).map(([v, l]) => [v, l, allClasses.filter((c) => c.status === v).length]),
  ];

  root.innerHTML = `
    ${headHTML('Lớp học', `${allClasses.length} lớp · bấm vào lớp để xem lịch từng buổi`, `<button class="btn btn-primary" type="button" id="add-class">${icon('plus')}Thêm lớp</button>`)}

    <div class="view-tabs" role="group" aria-label="Lọc trạng thái lớp">
      ${statusTabs.map(([v, l, count]) => `<button class="view-tab" type="button" data-status-tab="${v}" aria-pressed="${filters.status === v}">${esc(l)} <span>${count}</span></button>`).join('')}
    </div>

    <div class="toolbar">
      <label class="field search-field">${icon('search')}<input type="search" id="q" placeholder="Tìm mã lớp, tên lớp, khóa học, học viên…" value="${esc(filters.q)}" aria-label="Tìm lớp học"></label>
      <div class="select-field"><label for="st">Trạng thái:</label><select id="st"><option value="">Tất cả trạng thái</option>${Object.entries(CLASS_STATUS_LABEL).map(([v, l]) => `<option value="${v}" ${filters.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>

    <div id="class-list">${listHTML(classes)}</div>`;

  root.querySelector('#add-class').onclick = () => openClassForm(null, (r) => navigate('classes/' + r.id));
  root.querySelector('#q').oninput = (e) => {
    filters.q = e.target.value;
    root.querySelector('#class-list').innerHTML = listHTML(sortClasses(store.classesList().filter((c) => (!filters.status || c.status === filters.status) && (!norm(filters.q) || [c.classCode, c.className, c.course, c.students].some((x) => norm(x).includes(norm(filters.q)))))));
  };
  root.querySelector('#st').onchange = (e) => { filters.status = e.target.value; refresh(); };
  root.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-status-tab]');
    if (tab) { filters.status = tab.dataset.statusTab; return refresh(); }
    const row = e.target.closest('[data-class]');
    if (row) navigate('classes/' + row.dataset.class);
    if (e.target.closest('[data-empty-add]')) openClassForm(null, (r) => navigate('classes/' + r.id));
  });
}

function listHTML(classes) {
  if (!classes.length) {
    return `<section class="glass-card">${emptyState('Chưa có lớp nào phù hợp.', `<button class="btn btn-primary" type="button" data-empty-add>${icon('plus')}Thêm lớp đầu tiên</button>`, 'box')}</section>`;
  }
  return `<section class="glass-card table-shell">
    <div class="table-scroll" tabindex="0" role="region" aria-label="Danh sách lớp học">
      <table class="data-table clickable classes-table">
        <thead><tr><th>Mã lớp</th><th>Tên lớp / Khóa học</th><th>Loại</th><th>Lịch học</th><th class="num">Giờ/buổi</th><th class="num">Đơn giá</th><th>Tiến độ</th><th>Kết thúc</th><th>Trạng thái</th></tr></thead>
        <tbody>${classes.map((c) => {
          const p = progress(c);
          const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
          return `<tr data-class="${c.id}">
            <td><strong>${esc(c.classCode)}</strong></td>
            <td><strong>${esc(c.className)}</strong>${c.course ? `<span class="cell-sub">${esc(c.course)}</span>` : ''}</td>
            <td>${CLASS_TYPE_LABEL[c.classType] || ''}</td>
            <td>${scheduleText(c)}</td>
            <td class="num mono">${fmtHours(c.duration)}</td>
            <td class="num mono salary-blur">${money(c.hourlyRate)}</td>
            <td><div class="table-progress"><div class="progress"><span style="width:${pct}%"></span></div><small>${p.done}/${p.total} buổi${p.cancelled ? ` · ${p.cancelled} nghỉ` : ''}</small></div></td>
            <td class="nowrap">${fmtDate(c.endDate)}</td>
            <td>${classStatusBadge(c.status)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>
  </section>`;
}

function renderDetail(root, id, { navigate }) {
  const c = store.getClass(id);
  if (!c) {
    root.innerHTML = `<section class="glass-card">${emptyState('Không tìm thấy lớp này.', '<a class="btn" href="#/classes">← Về danh sách lớp</a>', 'box')}</section>`;
    return;
  }
  const main = store.classMain(id);
  const p = progress(c);
  const makeups = store.sessionsList().filter((s) => s.classId === id && s.type !== 'main');
  const stale = main.filter((s) => store.pastScheduled((e) => e.id === s.id).length);

  root.innerHTML = `
    <header class="editor-head">
      <div class="editor-heading">
        <a class="btn editor-back" href="#/classes">${icon('left')}Danh sách lớp</a>
        <div class="editor-title">
          <span class="form-section-icon">${icon('box')}</span>
          <div>
            <h2>${esc(c.classCode)} · ${esc(c.className)}</h2>
            <p>${esc(c.course || 'Lớp giảng dạy')} · ${p.done}/${p.total} buổi đã dạy</p>
          </div>
        </div>
      </div>
      <div class="editor-actions">
        <button class="btn" type="button" id="edit">${icon('edit')}Sửa</button>
        <button class="btn btn-danger" type="button" id="del">${icon('trash')}Xóa lớp</button>
      </div>
    </header>

    <section class="glass-card" style="margin-top:16px;margin-bottom:16px">
      <dl class="detail-facts">
        <div><dt>Khóa học</dt><dd>${esc(c.course || '—')}</dd></div>
        <div><dt>Loại lớp / Học viên</dt><dd>${CLASS_TYPE_LABEL[c.classType]} · ${esc(c.students || '—')}</dd></div>
        <div><dt>Lịch học</dt><dd>${scheduleText(c)}</dd></div>
        <div><dt>Thời lượng · Đơn giá</dt><dd>${fmtHours(c.duration)} giờ/buổi · <span class="salary-blur">${money(c.hourlyRate)}/giờ</span></dd></div>
        <div><dt>Bắt đầu → Kết thúc</dt><dd>${fmtDate(c.startDate)} → ${fmtDate(c.endDate)}</dd></div>
        <div><dt>Tiến độ</dt><dd>${p.done}/${p.total} buổi đã dạy${p.cancelled ? ` · ${p.cancelled} buổi nghỉ` : ''}</dd></div>
        <div><dt>Trạng thái</dt><dd>${classStatusBadge(c.status)}</dd></div>
        <div><dt>Ghi chú</dt><dd>${esc(c.note || '—')}</dd></div>
      </dl>
    </section>

    ${stale.length ? `<div class="tf-alert tf-alert-warn">
      <div class="tf-alert-head">
        <span>⏰ <b>${stale.length} buổi</b> đã qua giờ nhưng chưa xác nhận.</span>
        <button class="btn btn-sm btn-primary" type="button" id="mark-done">${icon('check')}Đánh dấu tất cả đã dạy</button>
      </div>
    </div>` : ''}

    <section class="glass-card table-shell" style="margin-bottom:16px">
      <div style="padding:16px 18px 10px">
        <header class="panel-heading" style="margin-bottom:0">
          <div><h3>Các buổi học (${main.length})</h3><p>Buổi nghỉ được giữ lại; các buổi sau tự lùi 1 buổi.</p></div>
        </header>
      </div>
      <div class="table-scroll" tabindex="0">
        <table class="data-table has-action-column classes-sessions-table">
          <thead><tr><th>Buổi</th><th>Ngày</th><th>Thứ</th><th>Giờ</th><th class="num">Số giờ</th><th class="num">Đơn giá</th><th>Trạng thái</th><th>Tính công</th><th>Thao tác</th></tr></thead>
          <tbody>${main.map((s) => `
            <tr class="${s.status === 'cancelled' ? 'row-cancelled' : ''}" data-sid="${s.id}">
              <td>${s.lessonNo ? '#' + s.lessonNo : '—'}</td>
              <td class="nowrap">${fmtDate(s.date)}${s.autoExtra ? ' <span class="tag" title="Buổi tự thêm để bù buổi nghỉ">bù nghỉ</span>' : ''}${s.edited ? ' <span class="tag tag-gray" title="Đã chỉnh tay">sửa tay</span>' : ''}</td>
              <td>${DOW_SHORT[weekday(s.date)]}</td>
              <td class="nowrap">${s.startTime}–${s.endTime}</td>
              <td class="num mono">${fmtHours(s.hours)}</td>
              <td class="num mono salary-blur">${money(s.hourlyRate)}</td>
              <td>${statusBadge(s)}</td>
              <td>${s.status !== 'cancelled' && s.countWork ? 'Có' : 'Không'}</td>
              <td class="row-actions-cell">
                <div class="row-actions">
                  ${s.status === 'scheduled' ? `<button class="btn btn-sm" type="button" data-act="done">Đã dạy</button>` : ''}
                  ${s.status === 'done' ? `<button class="btn btn-sm" type="button" data-act="undo">Hoàn tác</button>` : ''}
                  ${s.status !== 'cancelled' ? `<button class="btn btn-sm btn-danger" type="button" data-act="cancel">Nghỉ</button>` : `<button class="btn btn-sm" type="button" data-act="restore">Khôi phục</button>`}
                  <button class="btn btn-sm" type="button" data-act="edit">Sửa</button>
                </div>
              </td>
            </tr>`).join('')}</tbody>
        </table>
      </div>
    </section>

    ${makeups.length ? `<section class="glass-card table-shell">
      <div style="padding:16px 18px 10px"><header class="panel-heading" style="margin-bottom:0"><div><h3>Trial / Dạy bù gắn với lớp này (${makeups.length})</h3></div></header></div>
      <div class="table-scroll" tabindex="0">
        <table class="data-table clickable" style="min-width:560px">
          <thead><tr><th>Ngày</th><th>Loại</th><th>Giờ</th><th class="num">Số giờ</th><th>Trạng thái</th></tr></thead>
          <tbody>${makeups.map((s) => `<tr data-eid="${s.id}"><td>${fmtDate(s.date)}</td><td>${s.type === 'makeup' ? 'Dạy bù' : 'Trial'}</td><td>${s.startTime}–${s.endTime}</td><td class="num mono">${fmtHours(s.hours)}</td><td>${statusBadge(s)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </section>` : ''}`;

  root.querySelector('#edit').onclick = () => openClassForm(c);
  root.querySelector('#del').onclick = async () => {
    const n = store.sessionsList().filter((s) => s.classId === id).length;
    const ok = await confirmDialog({
      title: `Xóa lớp ${c.classCode}?`, danger: true, okText: 'Xóa lớp',
      message: `Sẽ xóa lớp và <b>toàn bộ ${n} buổi</b> (kể cả buổi đã dạy và lịch sử nghỉ). Giờ công của các buổi này sẽ biến mất khỏi bảng kết quả.<br><br>Nếu lớp chỉ đã học xong, hãy đổi trạng thái thành <b>"Hoàn thành"</b> thay vì xóa.`,
    });
    if (!ok) return;
    try { await store.deleteClass(id); toast('Đã xóa lớp.'); navigate('classes'); } catch (e) { toast(store.friendlyError(e), 'err'); }
  };
  root.querySelector('#mark-done')?.addEventListener('click', async () => {
    try { toast(`Đã đánh dấu ${await store.markPastDone({ classId: id })} buổi là "Đã dạy".`); } catch (e) { toast(store.friendlyError(e), 'err'); }
  });
  root.addEventListener('click', async (e) => {
    const eid = e.target.closest('[data-eid]');
    if (eid) return openEventForm({ id: eid.dataset.eid });
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const sid = btn.closest('tr').dataset.sid;
    const act = btn.dataset.act;
    try {
      if (act === 'done') await store.updateEvent(sid, { status: 'done' });
      else if (act === 'undo') await store.updateEvent(sid, { status: 'scheduled' });
      else if (act === 'cancel') await cancelSessionFlow(sid);
      else if (act === 'restore') await restoreSessionFlow(sid);
      else if (act === 'edit') openEventForm({ id: sid });
    } catch (ex) { toast(store.friendlyError(ex), 'err'); }
  });
}
