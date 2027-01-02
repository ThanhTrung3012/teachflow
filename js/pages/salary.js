// Trang Lương SoftUI: tổng hợp theo tháng, thưởng / khấu trừ, thực nhận, và chốt lương.
import { esc, money, fmtHours, fmtDate, fmtMonth, round2 } from '../util.js';
import { netSalary, TYPE_LABEL, kpiSalary } from '../calc.js';
import * as store from '../store.js';
import { typeBadge, toast, confirmDialog, icon, headHTML } from '../ui.js';

const STATUS = { draft: 'Nháp', checked: 'Đã kiểm tra', locked: 'Đã chốt' };
const STATUS_TONE = { draft: 'slate', checked: 'blue', locked: 'green' };
const salaryValue = (n) => `<span class="salary-value">${money(n)}</span>`;
const OVERTIME_RATE = 180_000;

function quarterOvertimeInfo(ym) {
  const [year, month] = ym.split('-').map(Number);
  const quarterStart = Math.floor((month - 1) / 3) * 3 + 1;
  const quarterEnd = quarterStart + 2;
  const extraHours = Array.from({ length: month - quarterStart + 1 }, (_, i) => {
    const m = quarterStart + i;
    return Math.max(0, store.monthSummary(`${year}-${String(m).padStart(2, '0')}`).hours - 70);
  }).reduce((sum, h) => sum + h, 0);
  const rounded = Math.round(extraHours * 100) / 100;
  return {
    quarter: Math.floor((month - 1) / 3) + 1,
    accruedHours: rounded,
    accrued: rounded * OVERTIME_RATE,
    isQuarterEnd: month === quarterEnd,
  };
}

export function render(root) {
  const ym = store.state.month;
  const [yy, mm] = ym.split('-');
  const live = store.liveSalary(ym);
  const sal = store.salaryOf(ym);
  const locked = sal?.status === 'locked';
  const status = sal?.status || 'draft';

  const d = locked
    ? { classes: sal.totalClasses, sessions: sal.totalSessions, hours: sal.totalHours, main: sal.mainHours, trial: sal.trialHours, makeup: sal.makeupHours, amount: sal.totalSalary, sessionAmount: (sal.lines || []).reduce((s, l) => s + l.amount, 0), lines: sal.lines || [] }
    : { classes: live.sum.classes, sessions: live.sum.sessions, hours: live.sum.hours, main: live.sum.byType.main.hours, trial: live.sum.byType.trial.hours, makeup: live.sum.byType.makeup.hours, amount: kpiSalary(live.sum.hours), sessionAmount: live.sum.amount, lines: live.lines };
  const bonus = sal?.bonus || 0, deduction = sal?.deduction || 0;

  const drift = locked && (live.sum.kpiAmount !== sal.totalSalary || live.sum.hours !== sal.totalHours);
  const stale = locked ? [] : store.pastScheduled((e) => e.date.startsWith(ym));
  const qInfo = quarterOvertimeInfo(ym);

  const byClass = new Map();
  for (const l of d.lines) {
    const k = `${l.type === 'trial' ? 'Trial' : l.classCode || l.className}|${l.type === 'makeup' ? 'makeup' : l.type === 'trial' ? 'trial' : 'main'}`;
    const o = byClass.get(k) || { name: l.type === 'trial' ? 'Trial' : l.classCode || l.className, type: l.type, sessions: 0, hours: 0, amount: 0 };
    o.sessions++; o.hours += l.hours; o.amount += l.amount;
    byClass.set(k, o);
  }
  const classRows = [...byClass.values()].sort((a, b) => a.name.localeCompare(b.name));

  const years = [Number(yy) - 1, Number(yy), Number(yy) + 1];
  const monthControls = `
    <div class="select-field"><label for="sel-m">Tháng:</label><select id="sel-m" aria-label="Tháng">${Array.from({ length: 12 }, (_, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${Number(mm) === i + 1 ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('')}</select></div>
    <div class="select-field"><label for="sel-y">Năm:</label><select id="sel-y" aria-label="Năm">${years.map((y) => `<option ${y === Number(yy) ? 'selected' : ''}>${y}</option>`).join('')}</select></div>`;

  root.innerHTML = `
    ${headHTML(
      `Lương tháng ${fmtMonth(ym)}`,
      'Lương KPI: có giờ công nhận 11.000.000đ lương cứng cho tối đa 70 giờ; từ giờ thứ 71 cộng 180.000đ/giờ.',
      `<span class="badge ${STATUS_TONE[status] || 'slate'}"><i class="status-dot" aria-hidden="true"></i>${locked ? 'Đã chốt' : STATUS[status]}</span>${monthControls}`,
    )}

    ${locked ? `<div class="tf-alert tf-alert-info">🔒 Tháng này đã chốt${sal.lockedAt ? ' lúc ' + new Date(sal.lockedAt).toLocaleString('vi-VN') : ''}. Số liệu bên dưới là bản đã chốt và sẽ không tự thay đổi. Muốn sửa buổi dạy hoặc lương, hãy bấm "Mở khóa".</div>` : ''}
    ${drift ? `<div class="tf-alert tf-alert-warn">⚠️ Dữ liệu buổi dạy hiện tại (${fmtHours(live.sum.hours)} giờ · ${money(live.sum.kpiAmount)}) khác bản đã chốt. Bản đã chốt vẫn được giữ nguyên.</div>` : ''}
    ${stale.length ? `<div class="tf-alert tf-alert-warn">
      <div class="tf-alert-head">
        <b>⏰ Cần xác nhận ${stale.length} buổi đã qua giờ</b>
        <div class="row-actions">
          <button class="btn btn-sm btn-primary" type="button" id="mark-done">${icon('check')}Đánh dấu tất cả đã dạy</button>
          <a class="btn btn-sm" href="#/results">Xem bảng kết quả</a>
        </div>
      </div>
      <ul class="stale-list">${stale.map((e) => `<li><span><b>${esc(e.classCode || e.className || 'Lớp chưa đặt tên')}</b> · ${fmtDate(e.date)} · ${e.startTime}–${e.endTime}</span><button class="btn btn-sm" type="button" data-mark-session="${e.id}">${icon('check')}Đã dạy</button></li>`).join('')}</ul>
    </div>` : ''}

    <div class="metric-grid">
      <article class="glass-card metric"><div class="metric-label">Tổng lớp<span class="metric-icon">${icon('box')}</span></div><strong>${d.classes}</strong><small>Lớp có giờ tính công</small></article>
      <article class="glass-card metric"><div class="metric-label">Tổng buổi<span class="metric-icon">${icon('list')}</span></div><strong>${d.sessions}</strong><small>Buổi tính công</small></article>
      <article class="glass-card metric"><div class="metric-label">Tổng giờ công<span class="metric-icon">${icon('clock')}</span></div><strong>${fmtHours(d.hours)} giờ</strong><small>Chính ${fmtHours(d.main)}h · Trial ${fmtHours(d.trial)}h · Bù ${fmtHours(d.makeup)}h</small></article>
      <article class="glass-card metric"><div class="metric-label">Lương dư tích lũy quý ${qInfo.quarter}<span class="metric-icon">${icon('chart')}</span></div><strong class="salary-value">${money(qInfo.accrued)}</strong><small>${qInfo.isQuarterEnd ? `Chi trả ${fmtHours(qInfo.accruedHours)} giờ dư vào tháng cuối quý` : `${fmtHours(qInfo.accruedHours)} giờ vượt 70h/tháng · chi trả cuối quý`}</small></article>
    </div>

    <div class="workspace-split split-salary">
      <section class="glass-card workspace-card">
        <header class="panel-heading"><div><h3>Bảng lương</h3><p>Thực nhận = Tổng tiền công + Thưởng − Khấu trừ</p></div><span class="metric-icon">${icon('wallet')}</span></header>
        <div class="pay-row"><span>Lương KPI</span><b>${salaryValue(d.amount)}</b></div>
        <div class="pay-row"><span>Đối chiếu theo đơn giá buổi</span><b class="muted">${salaryValue(d.sessionAmount)}</b></div>
        <label class="pay-row"><span>＋ Thưởng (đ)</span><input type="number" id="bonus" min="0" step="1000" value="${bonus}" ${locked ? 'disabled' : ''}></label>
        <label class="pay-row"><span>－ Khấu trừ (đ)</span><input type="number" id="deduction" min="0" step="1000" value="${deduction}" ${locked ? 'disabled' : ''}></label>
        <div class="pay-row pay-total"><span>Thực nhận</span><b id="net" class="salary-value">${money(netSalary(d.amount, bonus, deduction))}</b></div>
        <div class="row-actions" style="flex-wrap:wrap;margin-top:14px">
          ${locked
            ? `<button class="btn" type="button" id="unlock">${icon('refresh')}Mở khóa để chỉnh sửa</button>`
            : `<button class="btn" type="button" id="save-draft">Lưu nháp</button>
               <button class="btn" type="button" id="save-checked">${icon('check')}Đã kiểm tra</button>
               <button class="btn btn-primary" type="button" id="lock">${icon('shield')}Chốt lương</button>`}
        </div>
      </section>

      <section class="glass-card table-shell">
        <div style="padding:16px 18px 10px"><header class="panel-heading" style="margin-bottom:0"><div><h3>Đối chiếu theo lớp</h3><p>Tổng hợp theo lớp trong tháng ${esc(fmtMonth(ym))}</p></div></header></div>
        ${classRows.length ? `<div class="table-scroll" tabindex="0"><table class="data-table salary-compare-table">
          <thead><tr><th>Lớp</th><th>Loại</th><th class="num">Buổi</th><th class="num">Giờ</th><th class="num">Tiền</th></tr></thead>
          <tbody>${classRows.map((r) => `<tr><td><strong>${esc(r.name)}</strong></td><td>${typeBadge(r.type)}</td><td class="num mono">${r.sessions}</td><td class="num mono">${fmtHours(r.hours)}</td><td class="num mono salary-blur">${money(r.amount)}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="2">Tổng</td><td class="num mono">${d.sessions}</td><td class="num mono">${fmtHours(round2(classRows.reduce((s, r) => s + r.hours, 0)))}</td><td class="num mono salary-blur"><b>${money(classRows.reduce((s, r) => s + r.amount, 0))}</b></td></tr></tfoot>
        </table></div>` : `<div style="padding:18px;color:var(--muted)">Chưa có buổi nào được tính công trong tháng này.</div>`}
      </section>
    </div>

    <section class="glass-card workspace-card">
      <details class="tf-details">
        <summary><b>Chi tiết ${d.lines.length} buổi được tính công</b> — đơn giá từng buổi để đối chiếu, tổng lương tính theo KPI tháng</summary>
        <div class="table-scroll" style="max-height:56vh" tabindex="0"><table class="data-table" style="min-width:680px">
          <thead><tr><th>Ngày</th><th>Loại</th><th>Lớp</th><th>Giờ</th><th class="num">Số giờ</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th></tr></thead>
          <tbody>${d.lines.map((l) => `<tr><td class="nowrap">${fmtDate(l.date)}</td><td>${esc(TYPE_LABEL[l.type])}</td><td>${esc(l.classCode || l.className)}</td><td class="nowrap mono">${l.startTime}–${l.endTime}</td><td class="num mono">${fmtHours(l.hours)}</td><td class="num mono salary-blur">${money(l.rate)}</td><td class="num mono salary-blur">${money(l.amount)}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="4">Tổng</td><td class="num mono">${fmtHours(d.hours)}</td><td></td><td class="num mono salary-blur"><b>${money(d.lines.reduce((s, l) => s + l.amount, 0))}</b></td></tr></tfoot>
        </table></div>
      </details>
    </section>`;

  const setYM = () => store.setMonth(`${root.querySelector('#sel-y').value}-${root.querySelector('#sel-m').value}`);
  root.querySelector('#sel-m').onchange = setYM;
  root.querySelector('#sel-y').onchange = setYM;

  const val = (id) => Math.max(0, Math.round(Number(root.querySelector(id)?.value) || 0));
  const updateNet = () => { root.querySelector('#net').textContent = money(netSalary(d.amount, val('#bonus'), val('#deduction'))); };
  root.querySelector('#bonus')?.addEventListener('input', updateNet);
  root.querySelector('#deduction')?.addEventListener('input', updateNet);

  const save = async (st, msg) => {
    try { await store.saveSalary(ym, { bonus: val('#bonus'), deduction: val('#deduction'), status: st }); toast(msg); } catch (e) { toast(store.friendlyError(e), 'err'); }
  };
  root.querySelector('#save-draft')?.addEventListener('click', () => save('draft', 'Đã lưu nháp.'));
  root.querySelector('#save-checked')?.addEventListener('click', () => save('checked', 'Đã đánh dấu đã kiểm tra.'));
  root.querySelector('#lock')?.addEventListener('click', async () => {
    const net = netSalary(live.sum.kpiAmount, val('#bonus'), val('#deduction'));
    const ok = await confirmDialog({
      title: `Chốt lương tháng ${fmtMonth(ym)}?`, okText: 'Chốt lương',
      message: `Thực nhận: <b>${money(net)}</b> (${fmtHours(live.sum.hours)} giờ, ${live.sum.sessions} buổi).<br>Sau khi chốt, số liệu được giữ cố định và <b>không thể sửa các buổi dạy của tháng này</b> cho tới khi bạn mở khóa.${stale.length ? `<br><br>⚠️ Còn ${stale.length} buổi đã qua nhưng chưa xác nhận "Đã dạy".` : ''}`,
    });
    if (ok) save('locked', 'Đã chốt lương.');
  });
  root.querySelector('#unlock')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Mở khóa lương', okText: 'Mở khóa', message: 'Mở khóa để chỉnh sửa các buổi dạy và bảng lương của tháng này? Bản đã chốt sẽ được thay bằng số liệu hiện tại khi bạn chốt lại.' });
    if (!ok) return;
    try { await store.unlockSalary(ym); toast('Đã mở khóa. Trạng thái: Đã kiểm tra.'); } catch (e) { toast(store.friendlyError(e), 'err'); }
  });
  root.querySelector('#mark-done')?.addEventListener('click', async () => {
    try { toast(`Đã đánh dấu ${await store.markPastDone({ ym })} buổi là "Đã dạy".`); } catch (e) { toast(store.friendlyError(e), 'err'); }
  });
  root.querySelector('.stale-list')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-mark-session]'); if (!b) return;
    try { await store.markPastDone({ sessionId: b.dataset.markSession }); toast('Đã xác nhận buổi dạy.'); } catch (ex) { toast(store.friendlyError(ex), 'err'); }
  });
}
