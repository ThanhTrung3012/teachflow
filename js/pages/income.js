// Trang Thu nhập năm SoftUI: theo dõi thu nhập tự khai báo theo năm, tách biệt bảng lương KPI.
import { money } from '../util.js';
import * as store from '../store.js';
import { toast, icon, headHTML } from '../ui.js';

const FIELDS = [
  ['trackedSalary', 'Tiền lương'],
  ['trackedBonus', 'Tiền thưởng'],
];
const QUARTERLY_FIELD = ['preTaxIncome', 'Tổng thu nhập quý chưa tính thuế'];
let activeYear = null;

export function render(root) {
  const currentYear = Number(store.state.month.slice(0, 4));
  activeYear ??= currentYear;
  const selectedYear = activeYear;
  const months = Array.from({ length: 12 }, (_, i) => `${selectedYear}-${String(i + 1).padStart(2, '0')}`);
  const records = months.map((ym) => store.salaryOf(ym) || {});
  const val = (record, field) => Math.max(0, Number(record[field]) || 0);
  const rowTotal = (record) => FIELDS.reduce((sum, [field]) => sum + val(record, field), 0);
  const annual = records.reduce((sum, record) => sum + rowTotal(record), 0);
  const filledMonths = records.filter((record) => FIELDS.some(([field]) => val(record, field) > 0)).length;
  const average = filledMonths ? annual / filledMonths : 0;
  const totalFor = (field) => records.reduce((sum, record) => sum + val(record, field), 0);
  const thisYear = new Date().getFullYear();

  root.innerHTML = `
    ${headHTML(
      `Thu nhập năm ${selectedYear}`,
      'Ghi lại thu nhập theo tháng để theo dõi tổng và mức trung bình.',
      `<div class="select-field"><label for="income-year">Năm:</label><select id="income-year" aria-label="Chọn năm">${Array.from({ length: 7 }, (_, i) => thisYear - 3 + i).map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y}</option>`).join('')}</select></div>`,
    )}

    <div class="metric-grid">
      <article class="glass-card metric">
        <div class="metric-label">Tổng lương và thưởng năm<span class="metric-icon">${icon('wallet')}</span></div>
        <strong class="salary-value" id="income-summary-total">${money(annual)}</strong>
        <small id="income-summary-months">${filledMonths ? `Đã ghi ${filledMonths}/12 tháng` : 'Chưa có dữ liệu'}</small>
      </article>
      <article class="glass-card metric">
        <div class="metric-label">Trung bình / tháng<span class="metric-icon">${icon('chart')}</span></div>
        <strong class="salary-value" id="income-summary-average">${money(average)}</strong>
        <small id="income-summary-average-note">Tính trên ${filledMonths} tháng có lương hoặc thưởng</small>
      </article>
      <article class="glass-card metric">
        <div class="metric-label">Tổng tiền lương<span class="metric-icon">${icon('receipt')}</span></div>
        <strong class="salary-value" id="income-summary-salary">${money(totalFor('trackedSalary'))}</strong>
        <small>Trong năm ${selectedYear}</small>
      </article>
    </div>

    <section class="glass-card table-shell">
      <div style="padding:16px 18px 10px">
        <header class="panel-heading" style="margin-bottom:0">
          <div>
            <h3>Thu nhập theo tháng</h3>
            <p>Ghi tổng tiền giờ dạy dư của quý vào tháng cuối quý. Khoản này không cộng vào tổng lương, thưởng hay trung bình.</p>
          </div>
          <span class="badge slate">${icon('shield')}Dữ liệu riêng tư</span>
        </header>
      </div>
      <div class="table-scroll" tabindex="0">
        <table class="data-table income-table">
          <thead><tr><th>Tháng</th><th>Tiền lương</th><th>Tiền thưởng</th><th>${QUARTERLY_FIELD[1]}</th><th class="num">Tổng lương + thưởng</th></tr></thead>
          <tbody>${records.map((record, index) => `<tr>
            <th scope="row">Tháng ${index + 1}</th>
            ${FIELDS.map(([field, label]) => `<td><label class="visually-hidden" for="income-${index}-${field}">Tháng ${index + 1} — ${label}</label><input class="income-input" id="income-${index}-${field}" type="number" min="0" step="100000" inputmode="numeric" placeholder="0" value="${val(record, field) || ''}" data-month="${index}" data-field="${field}" aria-label="Tháng ${index + 1} — ${label}"></td>`).join('')}
            <td><label class="visually-hidden" for="income-${index}-${QUARTERLY_FIELD[0]}">Tháng ${index + 1} — ${QUARTERLY_FIELD[1]}</label><input class="income-input" id="income-${index}-${QUARTERLY_FIELD[0]}" type="number" min="0" step="100000" inputmode="numeric" placeholder="0" value="${val(record, QUARTERLY_FIELD[0]) || ''}" data-month="${index}" data-field="${QUARTERLY_FIELD[0]}" aria-label="Tháng ${index + 1} — ${QUARTERLY_FIELD[1]}"></td>
            <td class="num mono income-row-total" data-row-total="${index}">${money(rowTotal(record))}</td>
          </tr>`).join('')}</tbody>
          <tfoot><tr><td>Cả năm</td>${FIELDS.map(([field]) => `<td class="num mono income-col-total" data-field-total="${field}">${money(totalFor(field))}</td>`).join('')}<td class="num mono income-col-total" data-field-total="${QUARTERLY_FIELD[0]}">${money(totalFor(QUARTERLY_FIELD[0]))}</td><td class="num mono" id="income-grand-total">${money(annual)}</td></tr></tfoot>
        </table>
      </div>
      <div class="income-actions">
        <span class="muted small">Thay đổi sẽ được lưu khi bạn bấm nút.</span>
        <button class="btn btn-primary" type="button" id="save-income">${icon('check')}Lưu thu nhập năm</button>
      </div>
    </section>`;

  root.querySelector('#income-year').onchange = (event) => {
    activeYear = Number(event.target.value);
    render(root);
  };
  root.querySelector('.income-table').addEventListener('input', (event) => {
    if (!event.target.matches('.income-input')) return;
    const row = Number(event.target.dataset.month);
    const rowInputs = [...root.querySelectorAll(`.income-input[data-month="${row}"]`)];
    const rowSum = rowInputs.filter((input) => input.dataset.field !== QUARTERLY_FIELD[0]).reduce((sum, input) => sum + Math.max(0, Number(input.value) || 0), 0);
    root.querySelector(`[data-row-total="${row}"]`).textContent = money(rowSum);
    const trackedFields = [...FIELDS.map(([field]) => field), QUARTERLY_FIELD[0]];
    const sums = Object.fromEntries(trackedFields.map((field) => [field, [...root.querySelectorAll(`.income-input[data-field="${field}"]`)].reduce((sum, input) => sum + Math.max(0, Number(input.value) || 0), 0)]));
    trackedFields.forEach((field) => { root.querySelector(`[data-field-total="${field}"]`).textContent = money(sums[field]); });
    const grandTotal = FIELDS.reduce((sum, [field]) => sum + sums[field], 0);
    root.querySelector('#income-grand-total').textContent = money(grandTotal);
    const monthCount = Array.from({ length: 12 }, (_, index) => FIELDS.some(([field]) => Number(root.querySelector(`.income-input[data-month="${index}"][data-field="${field}"]`).value) > 0)).filter(Boolean).length;
    root.querySelector('#income-summary-total').textContent = money(grandTotal);
    root.querySelector('#income-summary-months').textContent = monthCount ? `Đã ghi ${monthCount}/12 tháng` : 'Chưa có dữ liệu';
    root.querySelector('#income-summary-average').textContent = money(monthCount ? grandTotal / monthCount : 0);
    root.querySelector('#income-summary-average-note').textContent = `Tính trên ${monthCount} tháng có lương hoặc thưởng`;
    root.querySelector('#income-summary-salary').textContent = money(sums.trackedSalary);
  });
  root.querySelector('#save-income').onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const values = months.map((_, index) => Object.fromEntries([...FIELDS.map(([field]) => field), QUARTERLY_FIELD[0]].map((field) => [field, Math.max(0, Math.round(Number(root.querySelector(`.income-input[data-month="${index}"][data-field="${field}"]`).value) || 0))])));
      await store.saveIncomeYear(selectedYear, values);
      toast(`Đã lưu thu nhập năm ${selectedYear}.`);
    } catch (error) {
      toast(store.friendlyError(error), 'err');
    } finally { button.disabled = false; }
  };
}
