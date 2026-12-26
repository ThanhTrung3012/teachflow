// Trang Dashboard SoftUI: tổng quan theo tháng, KPI dial, biểu đồ giờ dạy theo ngày, kênh giờ công & lịch sắp tới.
import { esc, money, fmtHours, fmtDate, fmtDM, todayISO, nowHM, DOW_SHORT, weekday, fmtMonth, daysInMonth } from '../util.js';
import { netSalary, isCounted } from '../calc.js';
import * as store from '../store.js';
import { monthPickerHTML, bindMonthPicker, monthTitle, typeBadge, emptyState, toast, icon, headHTML } from '../ui.js';
import { openEventForm } from '../forms.js';

const FIXED_MONTHLY_SALARY = 11_000_000;
const OVERTIME_RATE = 180_000;

function quarterPay(ym) {
  const [year, month] = ym.split('-').map(Number);
  const quarterStart = Math.floor((month - 1) / 3) * 3 + 1;
  const quarterEnd = quarterStart + 2;
  const monthOvertime = (m) => {
    const hours = store.monthSummary(`${year}-${String(m).padStart(2, '0')}`).hours;
    const extraHours = Math.max(0, hours - 70);
    return { extraHours, amount: extraHours * OVERTIME_RATE };
  };
  const items = Array.from({ length: month - quarterStart + 1 }, (_, i) => monthOvertime(quarterStart + i));
  const accruedHours = Math.round(items.reduce((t, x) => t + x.extraHours, 0) * 100) / 100;
  const accrued = items.reduce((t, x) => t + x.amount, 0);
  return {
    quarter: Math.floor((month - 1) / 3) + 1,
    accruedHours,
    accrued,
    payout: month === quarterEnd ? accrued : 0,
  };
}

function fitOverviewAmount(dial) {
  const amount = dial?.querySelector('strong');
  if (!dial || !amount) return;
  const availableWidth = dial.clientWidth * 0.58;
  const scale = Math.min(1, availableWidth / Math.max(1, amount.offsetWidth));
  amount.style.setProperty('--dial-amount-scale', String(scale));
}

function buildHoursChart(ym, monthEvents) {
  const counted = monthEvents.filter(isCounted);
  if (!counted.length) {
    return `<div class="chart-empty">${icon('chart')}<strong>Chưa có buổi tính công trong tháng ${esc(fmtMonth(ym))}</strong><span>Thêm lớp hoặc buổi dạy để xem biểu đồ giờ công theo ngày.</span></div>`;
  }
  const totalDays = daysInMonth(ym);
  const dailyHours = Array.from({ length: totalDays }, (_, i) => ({
    day: i + 1,
    iso: `${ym}-${String(i + 1).padStart(2, '0')}`,
    value: 0,
    sessions: 0,
  }));
  for (const ev of counted) {
    const idx = Number(ev.date.slice(8, 10)) - 1;
    if (dailyHours[idx]) {
      dailyHours[idx].value += Number(ev.hours) || 0;
      dailyHours[idx].sessions += 1;
    }
  }

  const peak = Math.max(2, ...dailyHours.map((d) => d.value));
  const step = peak <= 4 ? 1 : peak <= 8 ? 2 : Math.ceil(peak / 4);
  const max = step * 3;
  const left = 10, right = 590;

  const points = dailyHours.map((d, i) => ({
    label: `${String(d.day).padStart(2, '0')}/${ym.slice(5, 7)}`,
    value: Math.round(d.value * 100) / 100,
    sessions: d.sessions,
    x: left + (i * (right - left)) / Math.max(1, dailyHours.length - 1),
    y: 188 - Math.min(1, d.value / max) * 176,
  }));

  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangents = points.map((p, i) => {
    if (i === 0) return slopes[0] || 0;
    if (i === points.length - 1) return slopes.at(-1) || 0;
    const a = slopes[i - 1], b = slopes[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const n = (x) => Math.round(x * 100) / 100;
  let path = `M${n(points[0].x)} ${n(points[0].y)}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], h = (b.x - a.x) / 3;
    path += `C${n(a.x + h)} ${n(a.y + tangents[i - 1] * h)} ${n(b.x - h)} ${n(b.y - tangents[i] * h)} ${n(b.x)} ${n(b.y)}`;
  }
  const areaPath = `${path}L${n(points.at(-1).x)} 188H${n(points[0].x)}Z`;
  const ticks = [0, 1, 2, 3].map((i) => ({ value: step * i, y: 188 - (i * 176) / 3 }));
  const xTicks = [...new Set(Array.from({ length: 5 }, (_, i) => Math.round((i * (points.length - 1)) / 4)))];

  return `<div class="sales-chart" data-hours-chart data-chart-points="${esc(JSON.stringify(points))}" tabindex="0" role="group" aria-label="Biểu đồ giờ công theo ngày">
    <div class="chart-summary">
      <div><span class="chart-total-label">Tháng ${esc(fmtMonth(ym))} · ${counted.length} buổi tính công</span></div>
      <span class="chart-series-label"><i aria-hidden="true"></i>Theo ngày</span>
    </div>
    <div class="chart-plot-wrap">
      <div class="chart-y-axis" aria-hidden="true">${ticks.map((t) => `<span style="top:${t.y / 2}%">${t.value}h</span>`).join('')}</div>
      <div class="chart-canvas" data-chart-canvas>
        <svg class="glass-sales-plot" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="tf-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="var(--chart-main)" stop-opacity=".24"/><stop offset="1" stop-color="var(--chart-main)" stop-opacity=".02"/>
            </linearGradient>
          </defs>
          ${ticks.map((t) => `<line class="sales-gridline" x1="0" x2="600" y1="${n(t.y)}" y2="${n(t.y)}"/>`).join('')}
          <path d="${areaPath}" class="sales-area" fill="url(#tf-area-fill)" stroke="none"/>
          <path class="sales-line" d="${path}"/>
          <line class="chart-cursor" data-chart-guide x1="10" x2="10" y1="10" y2="188"/>
        </svg>
        ${points.filter((p) => p.value > 0).map((p) => `<span class="chart-dot" style="left:${p.x / 6}%;top:${p.y / 2}%" aria-hidden="true"></span>`).join('')}
        <span class="chart-active-dot" data-chart-active-dot aria-hidden="true"></span>
        <div class="sales-chart-tooltip" data-chart-tooltip role="tooltip" hidden><span data-chart-date></span><strong data-chart-value></strong></div>
      </div>
    </div>
    <div class="chart-x-axis" aria-hidden="true">${xTicks.map((i) => `<span style="left:${points[i].x / 6}%">${points[i].label}</span>`).join('')}</div>
  </div>`;
}

export function render(root) {
  const ym = store.state.month;
  const evs = store.monthEvents(ym);
  const sum = store.monthSummary(ym);
  const activeClasses = store.classesList().filter((c) => c.status === 'active').length;
  const sal = store.salaryOf(ym);
  const locked = sal?.status === 'locked';
  const { quarter, accruedHours, accrued: quarterOvertime, payout: overtimePayout } = quarterPay(ym);
  const net = netSalary(FIXED_MONTHLY_SALARY + overtimePayout, sal?.bonus, sal?.deduction);
  const basePay = locked ? sal.totalSalary : sum.amount;
  const stale = store.pastScheduled((e) => e.date.startsWith(ym));

  const t = todayISO(), n = nowHM();
  const upcoming = store.events()
    .filter((e) => e.status !== 'cancelled' && (e.date > t || (e.date === t && e.endTime > n)))
    .slice(0, 7);

  const channels = [
    ['main', 'Lớp chính', 'box', 'ocean'],
    ['trial', 'Trial', 'star', 'amber'],
    ['makeup', 'Dạy bù', 'refresh', 'mint'],
  ];
  const totalHoursForShare = Math.max(0.001, sum.hours);

  const channelHTML = `<div class="channel-breakdown">${channels.map(([k, label, ico, tone]) => {
    const b = sum.byType[k];
    const share = sum.hours ? Math.min(100, (b.hours / totalHoursForShare) * 100) : 0;
    return `<article class="channel-row channel-${tone}">
      <div class="channel-heading">
        <span class="channel-icon">${icon(ico)}</span>
        <span class="channel-name">${label}</span>
        <strong class="channel-amount">${fmtHours(b.hours)} giờ</strong>
      </div>
      <div class="progress channel-track" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${share.toFixed(1)}"><span style="width:${share}%"></span></div>
      <div class="channel-meta"><span>${b.sessions} buổi · <span class="salary-blur">${money(b.amount)}</span></span><span>${share.toFixed(1)}%</span></div>
    </article>`;
  }).join('')}</div>
  <div class="channel-meta-links">
    <span>Tổng cộng: <b class="salary-blur">${fmtHours(sum.hours)} giờ · ${money(sum.amount)}</b></span>
    <a class="btn btn-sm" href="#/results">Xem Bảng kết quả →</a>
  </div>`;

  root.innerHTML = `
    ${headHTML(`Tổng quan ${monthTitle(ym)}`, `Xin chào, ${store.teacherName()}`, monthPickerHTML(ym))}

    ${stale.length ? `<div class="tf-alert tf-alert-warn">
      <div class="tf-alert-head">
        <b>⏰ Cần xác nhận ${stale.length} buổi đã qua giờ</b>
        <button class="btn btn-sm btn-primary" type="button" id="mark-done">${icon('check')}Đánh dấu tất cả đã dạy</button>
      </div>
      <ul class="stale-list">${stale.map((e) => `<li><span><b>${esc(e.classCode || e.className || 'Lớp chưa đặt tên')}</b> · ${fmtDate(e.date)} · ${e.startTime}–${e.endTime}</span><button class="btn btn-sm" type="button" data-mark-session="${e.id}">${icon('check')}Đã dạy</button></li>`).join('')}</ul>
    </div>` : ''}

    ${locked ? `<div class="tf-alert tf-alert-info">🔒 Lương tháng ${fmtMonth(ym)} đã được chốt.</div>` : ''}

    <section class="overview-kpis" aria-label="Chỉ số lương và giờ công">
      <div class="overview-total">
        <div class="overview-dial" id="overview-dial">
          <span>Lương tháng (thực nhận)</span>
          <strong class="salary-value">${money(net)}</strong>
        </div>
        <p class="overview-comparison salary-blur">
          Lương cứng ${money(FIXED_MONTHLY_SALARY)}${overtimePayout ? ` · lương dư quý ${money(overtimePayout)}` : ''}${sal ? ` · thưởng ${money(sal.bonus)} · khấu trừ ${money(sal.deduction)}` : ''}
        </p>
      </div>
      <dl class="overview-stats">
        <div class="overview-stat">
          <dt><span class="metric-icon">${icon('clock')}</span>Tổng giờ công</dt>
          <dd><strong>${fmtHours(sum.hours)} giờ</strong><small>${fmtHours(sum.doneHours)} giờ đã dạy trong tháng ${esc(fmtMonth(ym))}</small></dd>
        </div>
        <div class="overview-stat">
          <dt><span class="metric-icon">${icon('wallet')}</span>Tiền công${locked ? ' (đã chốt)' : ' dự kiến'}</dt>
          <dd><strong class="salary-value">${money(basePay)}</strong><small>Đã dạy ${money(sum.doneAmount)} · Dự kiến ${money(sum.plannedAmount)} (theo đơn giá buổi)</small></dd>
        </div>
        <div class="overview-stat">
          <dt><span class="metric-icon">${icon('chart')}</span>Lương dư (tích lũy quý ${quarter})</dt>
          <dd><strong class="salary-value">${money(quarterOvertime)}</strong><small>${overtimePayout ? `Đã chi trả ${fmtHours(accruedHours)} giờ dư vào tháng cuối quý` : `Tích lũy ${fmtHours(accruedHours)} giờ vượt 70h/tháng · 180.000đ/giờ`}</small></dd>
        </div>
      </dl>
    </section>

    <div class="metric-grid">
      <article class="glass-card metric">
        <div class="metric-label">Lớp đang dạy<span class="metric-icon">${icon('box')}</span></div>
        <strong>${activeClasses}</strong>
        <small>Tổng ${store.classesList().length} lớp trong hệ thống</small>
      </article>
      <article class="glass-card metric">
        <div class="metric-label">Tổng số buổi dạy<span class="metric-icon">${icon('list')}</span></div>
        <strong>${sum.sessions}</strong>
        <small>${sum.cancelled ? `${sum.cancelled} buổi nghỉ không tính` : 'Chưa có buổi nghỉ'}</small>
      </article>
      <article class="glass-card metric">
        <div class="metric-label">Ca Trial<span class="metric-icon">${icon('star')}</span></div>
        <strong>${sum.byType.trial.sessions}</strong>
        <small>${fmtHours(sum.byType.trial.hours)} giờ trong tháng</small>
      </article>
      <article class="glass-card metric">
        <div class="metric-label">Buổi dạy bù<span class="metric-icon">${icon('refresh')}</span></div>
        <strong>${sum.byType.makeup.sessions}</strong>
        <small>${fmtHours(sum.byType.makeup.hours)} giờ trong tháng</small>
      </article>
    </div>

    <section class="glass-card workspace-card" style="margin-bottom:17px">
      <header class="panel-heading">
        <div><h3>Giờ công theo ngày</h3><p>Phân bổ số giờ tính công trong tháng ${esc(fmtMonth(ym))}</p></div>
        <a class="btn btn-sm" href="#/calendar">${icon('clock')}Mở lịch</a>
      </header>
      ${buildHoursChart(ym, evs)}
    </section>

    <div class="workspace-split split-balanced">
      <section class="glass-card workspace-card">
        <header class="panel-heading">
          <div><h3>Giờ công theo loại</h3><p>Đã dạy ${fmtHours(sum.doneHours)} giờ · Dự kiến ${fmtHours(sum.plannedHours)} giờ</p></div>
        </header>
        ${channelHTML}
      </section>
      <section class="glass-card workspace-card">
        <header class="panel-heading">
          <div><h3>Lịch dạy sắp tới</h3><p>Bấm vào buổi học để xem hoặc chỉnh sửa</p></div>
        </header>
        ${upcoming.length ? `<div class="upcoming-list">${upcoming.map((e) => `
          <button type="button" class="upcoming-item" data-id="${e.id}">
            <div class="up-date"><b>${fmtDM(e.date)}</b><small>${DOW_SHORT[weekday(e.date)]}</small></div>
            <div class="up-main">
              <strong>${esc(e.type === 'personal' ? e.className : e.classCode || e.className)}</strong>
              <small>${e.startTime} – ${e.endTime} · ${e.type === 'personal' ? 'Lịch cá nhân' : esc(e.course || e.className || '')}</small>
            </div>
            ${typeBadge(e.type)}
          </button>`).join('')}</div>` : emptyState('Chưa có lịch sắp tới.', '<a class="btn btn-sm btn-primary" href="#/calendar">Mở trang Lịch</a>', 'clock')}
      </section>
    </div>`;

  const dial = root.querySelector('#overview-dial');
  if (dial) {
    fitOverviewAmount(dial);
    new ResizeObserver(() => fitOverviewAmount(dial)).observe(dial);
  }

  // Interactive chart inspection
  const chart = root.querySelector('[data-hours-chart]');
  if (chart) {
    const points = JSON.parse(chart.dataset.chartPoints);
    const guide = chart.querySelector('[data-chart-guide]');
    const dot = chart.querySelector('[data-chart-active-dot]');
    const tooltip = chart.querySelector('[data-chart-tooltip]');
    const tDate = chart.querySelector('[data-chart-date]');
    const tVal = chart.querySelector('[data-chart-value]');
    const canvas = chart.querySelector('[data-chart-canvas]');

    const inspect = (idx) => {
      const i = Math.max(0, Math.min(points.length - 1, idx));
      const p = points[i];
      chart.dataset.activePoint = String(i);
      chart.classList.add('is-inspecting');
      guide.setAttribute('x1', p.x);
      guide.setAttribute('x2', p.x);
      dot.style.left = `${p.x / 6}%`;
      dot.style.top = `${p.y / 2}%`;
      tooltip.hidden = false;
      tooltip.style.setProperty('--tooltip-left', `${p.x / 6}%`);
      tooltip.style.setProperty('--tooltip-top', `${p.y / 2}%`);
      tooltip.dataset.placement = p.y < 72 ? 'below' : 'above';
      tDate.textContent = `${p.label} (${p.sessions} buổi)`;
      tVal.textContent = `${fmtHours(p.value)} giờ`;
    };
    const close = () => {
      chart.classList.remove('is-inspecting');
      tooltip.hidden = true;
    };
    const handlePointer = (e) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const idx = Math.round((((e.clientX - rect.left) / rect.width) * 600 - 10) / 580 * (points.length - 1));
      inspect(idx);
    };
    canvas.addEventListener('pointermove', handlePointer);
    canvas.addEventListener('pointerdown', handlePointer);
    canvas.addEventListener('pointerout', (e) => { if (e.pointerType !== 'touch' && !canvas.contains(e.relatedTarget)) close(); });
    chart.addEventListener('keydown', (e) => {
      const cur = Number(chart.dataset.activePoint || 0);
      const next = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: points.length - 1 }[e.key];
      if (next !== undefined) { e.preventDefault(); inspect(next); }
      else if (e.key === 'Escape') close();
    });
  }

  bindMonthPicker(root, () => store.state.month, (v) => store.setMonth(v));
  root.querySelector('#mark-done')?.addEventListener('click', async () => {
    try { toast(`Đã đánh dấu ${await store.markPastDone({ ym })} buổi là "Đã dạy".`); } catch (e) { toast(store.friendlyError(e), 'err'); }
  });
  root.querySelector('.stale-list')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-mark-session]'); if (!b) return;
    try { await store.markPastDone({ sessionId: b.dataset.markSession }); toast('Đã xác nhận buổi dạy.'); } catch (ex) { toast(store.friendlyError(ex), 'err'); }
  });
  root.querySelector('.upcoming-list')?.addEventListener('click', (e) => {
    const item = e.target.closest('.upcoming-item[data-id]');
    if (item) openEventForm({ id: item.dataset.id });
  });
}
