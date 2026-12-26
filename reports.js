// ============================================
// التقارير — بقالة البوتريس (يومي + شهري)
// ============================================

const MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

function formatTime12(dateOrISO) {
  let d;
  if (dateOrISO instanceof Date) d = dateOrISO;
  else if (typeof dateOrISO === 'string') d = new Date(dateOrISO);
  else d = new Date();
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const period = h < 12 ? 'ص' : 'م';
  h = h % 12;
  if (h === 0) h = 12;
  return String(h).padStart(2, '0') + ':' + m + ' ' + period;
}

function formatTimeFromISO(iso) {
  if (!iso) return '';
  return formatTime12(new Date(iso));
}

function getMonthNameAr(monthNumber) {
  return MONTHS_AR[monthNumber - 1] || '';
}

function getMonthEndDate(monthStr) {
  const parts = monthStr.split('-');
  const y = parseInt(parts[0]);
  const m = parseInt(parts[1]);
  const lastDay = new Date(y, m, 0).getDate();
  return monthStr + '-' + String(lastDay).padStart(2, '0');
}

function shiftDateISO(isoDate, days) {
  const d = new Date(isoDate + 'T12:00:00');
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function printReportPDF(filename) {
  const oldTitle = document.title;
  document.title = filename;
  setTimeout(() => window.print(), 150);
  setTimeout(() => { document.title = oldTitle; }, 60000);
  try {
    window.addEventListener('afterprint', function handler() {
      document.title = oldTitle;
      window.removeEventListener('afterprint', handler);
    }, { once: true });
  } catch (e) {}
}

async function generateReportPDF(elementId) {
  const element = document.getElementById(elementId);
  if (!element) throw new Error('report element not found');
  if (typeof html2canvas === 'undefined' || typeof window.jspdf === 'undefined') {
    alert('مكتبة إنشاء PDF لم تُحمَّل بعد.\nتأكد من الاتصال بالإنترنت مرة واحدة (مع VPN) ثم أعد المحاولة.');
    throw new Error('libraries not loaded');
  }
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch (e) {}
  }
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false
  });
  const imgData = canvas.toDataURL('image/jpeg', 0.92);
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  let position = 0;
  let heightLeft = imgHeight;
  pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
  heightLeft -= pageHeight;
  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
    heightLeft -= pageHeight;
  }
  return pdf;
}

async function sendReportToWhatsApp(filename, elementId, onSuccess, sendBtnId) {
  const btn = document.getElementById(sendBtnId || 'btn-send-wa');
  const oldHTML = btn ? btn.innerHTML : '';
  try {
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ جاري التحضير...'; }
    const pdf = await generateReportPDF(elementId);
    const blob = pdf.output('blob');
    const file = new File([blob], filename + '.pdf', { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename, text: 'بقالة البوتريس' });
      if (typeof onSuccess === 'function') onSuccess();
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename + '.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      alert('تم حفظ الملف في التنزيلات.\nافتح واتساب وأرفق الملف يدوياً.');
      if (typeof onSuccess === 'function') onSuccess();
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {}
    else { console.error('خطأ', err); alert('حدث خطأ في إنشاء الملف. حاول مرة أخرى.'); }
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = oldHTML; }
  }
}

// حساب حركة الزبون حتى تاريخ معين (لتقرير يومي سابق أو حالي)
function calcCustomerUpToDate(customerId, targetDate, invoices, items, payments) {
  const cid = Number(customerId);
  const allInvoices = (invoices || []).filter(inv =>
    Number(inv.customer_id) === cid && inv.status !== 'voided' && inv.invoice_date
  );
  const allPayments = (payments || []).filter(p =>
    Number(p.customer_id) === cid && p.payment_date
  );

  const beforeInvoices = allInvoices.filter(inv => inv.invoice_date < targetDate);
  const beforeIds = new Set(beforeInvoices.map(i => i.id));
  const beforeSales = (items || [])
    .filter(it => beforeIds.has(it.invoice_id) && !it.deleted)
    .reduce((s, it) => s + (it.price || 0), 0);
  const beforePaid = allPayments
    .filter(p => p.payment_date < targetDate)
    .reduce((s, p) => s + (p.amount || 0), 0);
  const balanceBefore = beforeSales - beforePaid;

  const dayInvoices = allInvoices.filter(inv => inv.invoice_date === targetDate);
  const dayPayments = allPayments.filter(p => p.payment_date === targetDate);
  const daySales = (items || [])
    .filter(it => dayInvoices.some(inv => inv.id === it.invoice_id) && !it.deleted)
    .reduce((s, it) => s + (it.price || 0), 0);
  const dayPaid = dayPayments.reduce((s, p) => s + (p.amount || 0), 0);

  return {
    balanceBefore: balanceBefore,
    daySales: daySales,
    dayPaid: dayPaid,
    balanceEnd: balanceBefore + daySales - dayPaid,
    dayInvoices: dayInvoices,
    dayPayments: dayPayments
  };
}

// حساب حركة الزبون في شهر معين
function calcCustomerMonth(customerId, monthStr, invoices, items, payments) {
  const cid = Number(customerId);
  const monthStart = monthStr + '-01';
  const monthEnd = getMonthEndDate(monthStr);

  const allInvoices = (invoices || []).filter(inv =>
    Number(inv.customer_id) === cid && inv.status !== 'voided' && inv.invoice_date
  );
  const allPayments = (payments || []).filter(p =>
    Number(p.customer_id) === cid && p.payment_date
  );

  const beforeInvoices = allInvoices.filter(inv => inv.invoice_date < monthStart);
  const beforeIds = new Set(beforeInvoices.map(i => i.id));
  const beforeSales = (items || [])
    .filter(it => beforeIds.has(it.invoice_id) && !it.deleted)
    .reduce((s, it) => s + (it.price || 0), 0);
  const beforePaid = allPayments
    .filter(p => p.payment_date < monthStart)
    .reduce((s, p) => s + (p.amount || 0), 0);
  const prevDebt = beforeSales - beforePaid;

  const monthInvoices = allInvoices.filter(inv =>
    inv.invoice_date >= monthStart && inv.invoice_date <= monthEnd
  );
  const monthPayments = allPayments.filter(p =>
    p.payment_date >= monthStart && p.payment_date <= monthEnd
  );
  const monthSales = (items || [])
    .filter(it => monthInvoices.some(inv => inv.id === it.invoice_id) && !it.deleted)
    .reduce((s, it) => s + (it.price || 0), 0);
  const monthPaid = monthPayments.reduce((s, p) => s + (p.amount || 0), 0);

  return {
    prevDebt: prevDebt,
    monthSales: monthSales,
    monthPaid: monthPaid,
    balanceEnd: prevDebt + monthSales - monthPaid,
    invoicesCount: monthInvoices.length,
    paymentsCount: monthPayments.length
  };
}

// ============================================
// شاشة التقارير الرئيسية
// ============================================
function renderReportsScreen(app) {
  app.innerHTML = `
    <div class="page">
      <div class="screen-header"><h2 class="screen-title">التقارير</h2></div>
      <div class="actions-grid">
        <a href="#/reports/daily" class="action-btn primary">
          <div class="action-title">تقرير يومي</div>
          <div class="action-desc">حركات اليوم المختار</div>
        </a>
        <a href="#/reports/monthly" class="action-btn primary">
          <div class="action-title">تقرير شهري</div>
          <div class="action-desc">ملخص حسابات الشهر</div>
        </a>
        <a href="#/reports/statement" class="action-btn primary">
          <div class="action-title">تقرير زبون</div>
          <div class="action-desc">كشف حساب تفصيلي</div>
        </a>
        <a href="#/settings" class="action-btn">
          <div class="action-title">رقم واتساب</div>
          <div class="action-desc">تغيير الرقم</div>
        </a>
      </div>
    </div>
  `;
}

// ============================================
// التقرير اليومي
// ============================================
let currentDailyDate = null;

function renderDailyReportScreen(app) {
  const today = getTodayISO();
  currentDailyDate = today;
  const todayDate = new Date(today + 'T12:00:00');
  const dateDisplay = formatDateDisplay(today);

  app.innerHTML = '<div class="page"><div class="empty-state">جاري تحميل التقرير...</div></div>';

  Promise.all([
    dbGetAll('customers'), dbGetAll('invoices'),
    dbGetAll('invoice_items'), dbGetAll('payments'),
    dbGetAllByIndex('daily_reports', 'report_date', today)
  ]).then(([customers, invoices, items, payments, todayReports]) => {
    const alreadySent = todayReports && todayReports.length > 0;
    const activeCustomers = customers.filter(c => {
      const s = calcCustomerUpToDate(c.id, today, invoices, items, payments);
      return s.daySales > 0 || s.dayPaid > 0;
    });

    const enriched = activeCustomers.map(c => ({
      customer: c,
      stats: calcCustomerUpToDate(c.id, today, invoices, items, payments)
    }));

    enriched.sort((a, b) => {
      if (b.stats.daySales !== a.stats.daySales) return b.stats.daySales - a.stats.daySales;
      return b.stats.dayPaid - a.stats.dayPaid;
    });

    let totalDaySales = 0, totalDayPaid = 0;
    enriched.forEach(e => {
      totalDaySales += e.stats.daySales;
      totalDayPaid += e.stats.dayPaid;
    });

    const blocksHtml = enriched.map((e, idx) => {
      const c = e.customer;
      const st = e.stats;
      const txs = [];
      st.dayInvoices.forEach(inv => {
        const invItems = items.filter(it => it.invoice_id === inv.id && !it.deleted);
        const total = invItems.reduce((s, it) => s + (it.price || 0), 0);
        txs.push({
          type: 'invoice',
          created_at: inv.created_at || '',
          time: formatTimeFromISO(inv.created_at),
          total: total,
          items: invItems
        });
      });
      st.dayPayments.forEach(p => {
        txs.push({
          type: 'payment',
          created_at: p.created_at || '',
          time: formatTimeFromISO(p.created_at),
          amount: p.amount,
          note: p.note || ''
        });
      });
      txs.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));

      const txsHtml = txs.map(t => {
        if (t.type === 'invoice') {
          return `<div class="r-trans">
            <div class="r-trans-head">
              <span class="r-time">${t.time}</span>
              <span class="r-badge r-badge-invoice">فاتورة</span>
              <span class="r-amount">${formatNumber(t.total)}</span>
            </div>
            <div class="r-items">
              ${t.items.map(it => `<div class="r-item">
                <span>${escapeHtml(it.item_name)} × ${it.quantity || 1}</span>
                <span>${formatNumber(it.price)}</span>
              </div>`).join('')}
            </div>
          </div>`;
        }
        return `<div class="r-trans r-trans-payment">
          <div class="r-trans-head">
            <span class="r-time">${t.time}</span>
            <span class="r-badge r-badge-payment">تسديد</span>
            <span class="r-amount r-amount-payment">${formatNumber(t.amount)}</span>
          </div>
          ${t.note ? `<div class="r-note">${escapeHtml(t.note)}</div>` : ''}
        </div>`;
      }).join('');

      return `<div class="r-customer r-color-${(idx % 10) + 1}">
        <div class="r-customer-head">
          <div class="r-customer-info">
            <div class="r-customer-num">${idx + 1}</div>
            <div>
              <div class="r-customer-name">${escapeHtml(c.name)}</div>
              <div class="r-customer-phone">${escapeHtml(c.phone || 'بدون رقم')}</div>
            </div>
          </div>
          <div class="r-customer-balance">
            <div class="r-balance-label">الباقي عليه</div>
            <div class="r-balance-value">${formatNumber(st.balanceEnd)}</div>
          </div>
        </div>
        ${txsHtml}
        <div class="r-customer-foot">
          ${st.balanceBefore !== 0 ? `<div class="r-foot-row"><span>رصيد سابق</span><span>${formatNumber(st.balanceBefore)}</span></div>` : ''}
          <div class="r-foot-row r-foot-red"><span>دين اليوم</span><span>${formatNumber(st.daySales)}</span></div>
          ${st.dayPaid > 0 ? `<div class="r-foot-row r-foot-green"><span>تسديد اليوم</span><span>${formatNumber(st.dayPaid)}</span></div>` : ''}
        </div>
      </div>`;
    }).join('');

    const now = new Date();
    const time12 = formatTime12(now);

    const sentBadge = alreadySent
      ? `<div class="sent-badge">✓ تم إرسال تقرير اليوم</div>`
      : '';

    app.innerHTML = `
      <div class="page">
        <div class="report-top-bar">
          <a href="#/reports" class="rab-back">→</a>
          <div class="rab-btns">
            <button class="rab-btn" id="btn-save-pdf">📄 حفظ PDF</button>
            <button class="rab-btn rab-primary" id="btn-send-wa">📤 إرسال إلى واتساب</button>
          </div>
        </div>

        <div class="r-date-picker-bar">
          <label>التاريخ:</label>
          <input type="date" id="daily-date-input" value="${today}">
          <button id="btn-daily-today" class="rab-btn">اليوم</button>
        </div>

        ${sentBadge}

        <div class="r-page" id="report-content">
          <div class="r-header">
            <div class="r-header-right">
              <div class="r-logo">ب</div>
              <div>
                <div class="r-brand">بقالة البوتريس</div>
                <div class="r-tagline">دفتر ديون الزبائن</div>
              </div>
            </div>
            <div class="r-header-left">
              <div class="r-title">تقرير يومي</div>
              <div class="r-title-date">${dateDisplay}</div>
              <div class="r-title-date">${time12}</div>
            </div>
          </div>

          <div class="stmt-stats-stack">
            <div class="stmt-stat-row debt">
              <span class="stmt-stat-label">ديون اليوم</span>
              <span class="stmt-stat-value">${formatNumber(totalDaySales)}</span>
              <span class="stmt-stat-unit">ريال يمني</span>
            </div>
            <div class="stmt-stat-row paid">
              <span class="stmt-stat-label">تسديدات اليوم</span>
              <span class="stmt-stat-value">${formatNumber(totalDayPaid)}</span>
              <span class="stmt-stat-unit">ريال يمني</span>
            </div>
          </div>

          <div class="r-section-title">تفاصيل العملاء</div>
          ${blocksHtml || '<div class="r-empty">لا توجد حركات مسجلة في هذا اليوم</div>'}

          <div class="r-check-box">
            <div class="r-check-row"><span>مجموع ديون اليوم</span><b>${formatNumber(totalDaySales)} ✓</b></div>
            <div class="r-check-row"><span>مجموع التسديدات</span><b>${formatNumber(totalDayPaid)} ✓</b></div>
          </div>
        </div>
      </div>
    `;

    const dateInput = document.getElementById('daily-date-input');
    dateInput.addEventListener('change', () => {
      if (dateInput.value) {
        location.hash = '#/reports/daily?date=' + dateInput.value;
      }
    });
    document.getElementById('btn-daily-today').addEventListener('click', () => {
      location.hash = '#/reports/daily';
    });

    const filename = 'بقالة البوتريس - تقرير يومي - ' + dateDisplay + ' - ' + time12.replace(':', '-');
    document.getElementById('btn-save-pdf').addEventListener('click', () => printReportPDF(filename));
    document.getElementById('btn-send-wa').addEventListener('click', () => {
      sendReportToWhatsApp(filename, 'report-content', () => {}, 'btn-send-wa');
    });
  }).catch(err => {
    console.error('خطأ التقرير اليومي', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التقرير</div></div>';
  });
}

function renderDailyReportWithDate(app, dateStr) {
  const target = dateStr || getTodayISO();
  const todayDate = new Date(target + 'T12:00:00');
  const dateDisplay = formatDateDisplay(target);

  app.innerHTML = '<div class="page"><div class="empty-state">جاري تحميل التقرير...</div></div>';

  Promise.all([
    dbGetAll('customers'), dbGetAll('invoices'),
    dbGetAll('invoice_items'), dbGetAll('payments')
  ]).then(([customers, invoices, items, payments]) => {
    const activeCustomers = customers.filter(c => {
      const s = calcCustomerUpToDate(c.id, target, invoices, items, payments);
      return s.daySales > 0 || s.dayPaid > 0;
    });

    const enriched = activeCustomers.map(c => ({
      customer: c,
      stats: calcCustomerUpToDate(c.id, target, invoices, items, payments)
    }));

    enriched.sort((a, b) => {
      if (b.stats.daySales !== a.stats.daySales) return b.stats.daySales - a.stats.daySales;
      return b.stats.dayPaid - a.stats.dayPaid;
    });

    let totalDaySales = 0, totalDayPaid = 0;
    enriched.forEach(e => {
      totalDaySales += e.stats.daySales;
      totalDayPaid += e.stats.dayPaid;
    });

    const blocksHtml = enriched.map((e, idx) => {
      const c = e.customer;
      const st = e.stats;
      const txs = [];
      st.dayInvoices.forEach(inv => {
        const invItems = items.filter(it => it.invoice_id === inv.id && !it.deleted);
        const total = invItems.reduce((s, it) => s + (it.price || 0), 0);
        txs.push({
          type: 'invoice',
          created_at: inv.created_at || '',
          time: formatTimeFromISO(inv.created_at),
          total: total,
          items: invItems
        });
      });
      st.dayPayments.forEach(p => {
        txs.push({
          type: 'payment',
          created_at: p.created_at || '',
          time: formatTimeFromISO(p.created_at),
          amount: p.amount,
          note: p.note || ''
        });
      });
      txs.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));

      const txsHtml = txs.map(t => {
        if (t.type === 'invoice') {
          return `<div class="r-trans">
            <div class="r-trans-head">
              <span class="r-time">${t.time}</span>
              <span class="r-badge r-badge-invoice">فاتورة</span>
              <span class="r-amount">${formatNumber(t.total)}</span>
            </div>
            <div class="r-items">
              ${t.items.map(it => `<div class="r-item">
                <span>${escapeHtml(it.item_name)} × ${it.quantity || 1}</span>
                <span>${formatNumber(it.price)}</span>
              </div>`).join('')}
            </div>
          </div>`;
        }
        return `<div class="r-trans r-trans-payment">
          <div class="r-trans-head">
            <span class="r-time">${t.time}</span>
            <span class="r-badge r-badge-payment">تسديد</span>
            <span class="r-amount r-amount-payment">${formatNumber(t.amount)}</span>
          </div>
          ${t.note ? `<div class="r-note">${escapeHtml(t.note)}</div>` : ''}
        </div>`;
      }).join('');

      return `<div class="r-customer r-color-${(idx % 10) + 1}">
        <div class="r-customer-head">
          <div class="r-customer-info">
            <div class="r-customer-num">${idx + 1}</div>
            <div>
              <div class="r-customer-name">${escapeHtml(c.name)}</div>
              <div class="r-customer-phone">${escapeHtml(c.phone || 'بدون رقم')}</div>
            </div>
          </div>
          <div class="r-customer-balance">
            <div class="r-balance-label">الباقي عليه</div>
            <div class="r-balance-value">${formatNumber(st.balanceEnd)}</div>
          </div>
        </div>
        ${txsHtml}
        <div class="r-customer-foot">
          ${st.balanceBefore !== 0 ? `<div class="r-foot-row"><span>رصيد سابق</span><span>${formatNumber(st.balanceBefore)}</span></div>` : ''}
          <div class="r-foot-row r-foot-red"><span>دين اليوم</span><span>${formatNumber(st.daySales)}</span></div>
          ${st.dayPaid > 0 ? `<div class="r-foot-row r-foot-green"><span>تسديد اليوم</span><span>${formatNumber(st.dayPaid)}</span></div>` : ''}
        </div>
      </div>`;
    }).join('');

    const now = new Date();
    const time12 = formatTime12(now);

    app.innerHTML = `
      <div class="page">
        <div class="report-top-bar">
          <a href="#/reports" class="rab-back">→</a>
          <div class="rab-btns">
            <button class="rab-btn" id="btn-save-pdf">📄 حفظ PDF</button>
            <button class="rab-btn rab-primary" id="btn-send-wa">📤 إرسال إلى واتساب</button>
          </div>
        </div>

        <div class="r-date-picker-bar">
          <label>التاريخ:</label>
          <input type="date" id="daily-date-input" value="${target}">
          <button id="btn-daily-today" class="rab-btn">اليوم</button>
        </div>

        <div class="r-page" id="report-content">
          <div class="r-header">
            <div class="r-header-right">
              <div class="r-logo">ب</div>
              <div>
                <div class="r-brand">بقالة البوتريس</div>
                <div class="r-tagline">دفتر ديون الزبائن</div>
              </div>
            </div>
            <div class="r-header-left">
              <div class="r-title">تقرير يومي</div>
              <div class="r-title-date">${dateDisplay}</div>
              <div class="r-title-date">${time12}</div>
            </div>
          </div>

          <div class="stmt-stats-stack">
            <div class="stmt-stat-row debt">
              <span class="stmt-stat-label">ديون اليوم</span>
              <span class="stmt-stat-value">${formatNumber(totalDaySales)}</span>
              <span class="stmt-stat-unit">ريال يمني</span>
            </div>
            <div class="stmt-stat-row paid">
              <span class="stmt-stat-label">تسديدات اليوم</span>
              <span class="stmt-stat-value">${formatNumber(totalDayPaid)}</span>
              <span class="stmt-stat-unit">ريال يمني</span>
            </div>
          </div>

          <div class="r-section-title">تفاصيل العملاء</div>
          ${blocksHtml || '<div class="r-empty">لا توجد حركات مسجلة في هذا اليوم</div>'}

          <div class="r-check-box">
            <div class="r-check-row"><span>مجموع ديون اليوم</span><b>${formatNumber(totalDaySales)} ✓</b></div>
            <div class="r-check-row"><span>مجموع التسديدات</span><b>${formatNumber(totalDayPaid)} ✓</b></div>
          </div>
        </div>
      </div>
    `;

    const dateInput = document.getElementById('daily-date-input');
    dateInput.addEventListener('change', () => {
      if (dateInput.value) {
        location.hash = '#/reports/daily?date=' + dateInput.value;
      }
    });
    document.getElementById('btn-daily-today').addEventListener('click', () => {
      location.hash = '#/reports/daily';
    });

    const filename = 'بقالة البوتريس - تقرير يومي - ' + dateDisplay + ' - ' + time12.replace(':', '-');
    document.getElementById('btn-save-pdf').addEventListener('click', () => printReportPDF(filename));
    document.getElementById('btn-send-wa').addEventListener('click', () => {
      sendReportToWhatsApp(filename, 'report-content', () => {}, 'btn-send-wa');
    });
  }).catch(err => {
    console.error('خطأ التقرير اليومي', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التقرير</div></div>';
  });
}

// ============================================
// التقرير الشهري
// ============================================
function renderMonthlyReportScreen(app, monthStr) {
  const now = new Date();
  const currentMonth = monthStr || (now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'));
  const parts = currentMonth.split('-');
  const year = parseInt(parts[0]);
  const month = parseInt(parts[1]);
  const monthName = getMonthNameAr(month);
  const monthLabel = monthName + ' ' + year;

  const years = [];
  for (let y = year + 1; y >= year - 3; y--) years.push(y);
  let monthOptions = '';
  for (let m = 1; m <= 12; m++) {
    monthOptions += `<option value="${m}" ${m === month ? 'selected' : ''}>${MONTHS_AR[m - 1]}</option>`;
  }
  let yearOptions = '';
  years.forEach(y => {
    yearOptions += `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`;
  });

  app.innerHTML = '<div class="page"><div class="empty-state">جاري تحميل التقرير الشهري...</div></div>';

  Promise.all([
    dbGetAll('customers'), dbGetAll('invoices'),
    dbGetAll('invoice_items'), dbGetAll('payments')
  ]).then(([customers, invoices, items, payments]) => {
    const enriched = [];
    let totalMonthSales = 0, totalMonthPaid = 0, totalBalanceEnd = 0;
    let totalInvoices = 0, totalPaymentsCount = 0;

    customers.forEach(c => {
      const st = calcCustomerMonth(c.id, currentMonth, invoices, items, payments);
      if (st.balanceEnd > 0 || st.monthSales > 0 || st.monthPaid > 0) {
        enriched.push({ customer: c, stats: st });
        totalMonthSales += st.monthSales;
        totalMonthPaid += st.monthPaid;
        totalBalanceEnd += st.balanceEnd;
        totalInvoices += st.invoicesCount;
        totalPaymentsCount += st.paymentsCount;
      }
    });

    enriched.sort((a, b) => b.stats.balanceEnd - a.stats.balanceEnd);

    const blocksHtml = enriched.map((e, idx) => {
      const c = e.customer;
      const st = e.stats;
      return `<div class="r-customer r-month-card r-color-${(idx % 10) + 1}">
        <div class="r-customer-head">
          <div class="r-customer-info">
            <div class="r-customer-num">${idx + 1}</div>
            <div>
              <div class="r-customer-name">${escapeHtml(c.name)}</div>
              <div class="r-customer-phone">${escapeHtml(c.phone || 'بدون رقم')}</div>
            </div>
          </div>
          <div class="r-customer-balance">
            <div class="r-balance-label">الباقي عليه</div>
            <div class="r-balance-value">${formatNumber(st.balanceEnd)}</div>
          </div>
        </div>
        <div class="r-month-rows">
          <div class="r-mrow"><span>ديون شهور سابقة</span><span>${formatNumber(st.prevDebt)}</span></div>
          <div class="r-mrow r-mrow-red"><span>دين هذا الشهر</span><span>${formatNumber(st.monthSales)}</span></div>
          <div class="r-mrow r-mrow-green"><span>سدّد هذا الشهر</span><span>${formatNumber(st.monthPaid)}</span></div>
        </div>
      </div>`;
    }).join('');

    const time12 = formatTime12(new Date());

    app.innerHTML = `
      <div class="page">
        <div class="report-top-bar">
          <a href="#/reports" class="rab-back">→</a>
          <div class="rab-btns">
            <button class="rab-btn" id="btn-save-pdf">📄 حفظ PDF</button>
            <button class="rab-btn rab-primary" id="btn-send-wa">📤 إرسال إلى واتساب</button>
          </div>
        </div>

        <div class="r-date-picker-bar">
          <select id="month-sel" class="rab-select">${monthOptions}</select>
          <select id="year-sel" class="rab-select">${yearOptions}</select>
        </div>

        <div class="r-page" id="report-content">
          <div class="r-header">
            <div class="r-header-right">
              <div class="r-logo">ب</div>
              <div>
                <div class="r-brand">بقالة البوتريس</div>
                <div class="r-tagline">دفتر ديون الزبائن</div>
              </div>
            </div>
            <div class="r-header-left">
              <div class="r-title">تقرير شهري</div>
              <div class="r-title-date">${monthLabel}</div>
              <div class="r-title-date">${time12}</div>
            </div>
          </div>

          <div class="stmt-stats-stack">
            <div class="stmt-stat-row debt">
              <span class="stmt-stat-label">دين هذا الشهر</span>
              <span class="stmt-stat-value">${formatNumber(totalMonthSales)}</span>
              <span class="stmt-stat-unit">ريال</span>
            </div>
            <div class="stmt-stat-row paid">
              <span class="stmt-stat-label">سدّد هذا الشهر</span>
              <span class="stmt-stat-value">${formatNumber(totalMonthPaid)}</span>
              <span class="stmt-stat-unit">ريال</span>
            </div>
            <div class="stmt-stat-row final">
              <span class="stmt-stat-label">إجمالي الديون آخر الشهر</span>
              <span class="stmt-stat-value">${formatNumber(totalBalanceEnd)}</span>
              <span class="stmt-stat-unit">ريال</span>
            </div>
          </div>

          <div class="r-section-title">ملخص حسابات العملاء</div>
          ${blocksHtml || '<div class="r-empty">لا توجد حركات في هذا الشهر</div>'}

          <div class="r-check-box">
            <div class="r-check-row"><span>مجموع دين هذا الشهر</span><b>${formatNumber(totalMonthSales)} ✓</b></div>
            <div class="r-check-row"><span>مجموع سدّد هذا الشهر</span><b>${formatNumber(totalMonthPaid)} ✓</b></div>
            <div class="r-check-row"><span>مجموع الباقي عليه</span><b>${formatNumber(totalBalanceEnd)} ✓</b></div>
          </div>

          <div class="r-month-counts">
            عدد الفواتير: ${totalInvoices} | عدد التسديدات: ${totalPaymentsCount}
          </div>
        </div>
      </div>
    `;

    const goMonth = () => {
      const mVal = document.getElementById('month-sel').value;
      const yVal = document.getElementById('year-sel').value;
      location.hash = '#/reports/monthly?month=' + yVal + '-' + String(mVal).padStart(2, '0');
    };
    document.getElementById('month-sel').addEventListener('change', goMonth);
    document.getElementById('year-sel').addEventListener('change', goMonth);

    const filename = 'بقالة البوتريس - تقرير شهري - ' + monthLabel + ' - ' + time12.replace(':', '-');
    document.getElementById('btn-save-pdf').addEventListener('click', () => printReportPDF(filename));
    document.getElementById('btn-send-wa').addEventListener('click', () => {
      sendReportToWhatsApp(filename, 'report-content', () => {}, 'btn-send-wa');
    });
  }).catch(err => {
    console.error('خطأ التقرير الشهري', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التقرير الشهري</div></div>';
  });
}
