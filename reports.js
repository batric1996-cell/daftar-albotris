// ============================================
// التقارير — بقالة البوتريس (إصدار مبسّط)
// ============================================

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

function renderReportsScreen(app) {
  app.innerHTML = `
    <div class="page">
      <div class="screen-header"><h2 class="screen-title">التقارير</h2></div>
      <div class="actions-grid">
        <a href="#/reports/daily" class="action-btn primary">
          <div class="action-title">تقرير اليوم</div>
          <div class="action-desc">إرسال PDF إلى واتساب</div>
        </a>
        <a href="#/settings" class="action-btn">
          <div class="action-title">رقم واتساب</div>
          <div class="action-desc">تغيير الرقم</div>
        </a>
      </div>
      <div class="placeholder" style="padding:20px;margin-top:0;">
        <div class="placeholder-desc">قريباً: الكشف الشهري للزبون، كشف الحساب الكامل</div>
      </div>
    </div>
  `;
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

async function sendReportToWhatsApp(filename, elementId, onSuccess) {
  const btn = document.getElementById('btn-send-wa');
  const oldHTML = btn ? btn.innerHTML : '';
  try {
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ جاري التحضير...'; }

    const pdf = await generateReportPDF(elementId);
    const blob = pdf.output('blob');
    const file = new File([blob], filename + '.pdf', { type: 'application/pdf' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: filename,
        text: 'تقرير يومي — بقالة البوتريس'
      });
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
    if (err && err.name === 'AbortError') {
      // المستخدم ألغى المشاركة — لا شيء
    } else {
      console.error('خطأ', err);
      alert('حدث خطأ في إنشاء الملف. حاول مرة أخرى.');
    }
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = oldHTML; }
  }
}

function renderDailyReportScreen(app) {
  app.innerHTML = '<div class="page"><div class="empty-state">جاري تحميل التقرير...</div></div>';
  const today = getTodayISO();
  const todayDate = new Date(today + 'T12:00:00');
  const dateDisplay = formatDateDisplay(today);

  Promise.all([
    dbGetAll('customers'), dbGetAll('invoices'),
    dbGetAll('invoice_items'), dbGetAll('payments'),
    getSetting('whatsapp_number', ''),
    dbGetAllByIndex('daily_reports', 'report_date', today)
  ]).then(([customers, invoices, items, payments, waNumber, todayReports]) => {
    const alreadySent = todayReports && todayReports.length > 0;

    const todayInvoices = invoices.filter((inv) => inv.invoice_date === today && inv.status !== 'voided');
    const todayPayments = payments.filter((p) => p.payment_date === today);

    const activeIds = new Set();
    todayInvoices.forEach((inv) => activeIds.add(Number(inv.customer_id)));
    todayPayments.forEach((p) => activeIds.add(Number(p.customer_id)));
    const activeCustomers = customers.filter((c) => activeIds.has(c.id));

    let daySales = 0, dayPayments = 0;
    todayInvoices.forEach((inv) => {
      items.filter((it) => it.invoice_id === inv.id && !it.deleted)
        .forEach((it) => { daySales += (it.price || 0); });
    });
    todayPayments.forEach((p) => { dayPayments += (p.amount || 0); });

    const globalStats = calcGlobalStats(customers, invoices, items, payments);

    const blocksHtml = activeCustomers.map((c, idx) => {
      const custInvoices = todayInvoices.filter((inv) => Number(inv.customer_id) === c.id);
      const custPayments = todayPayments.filter((p) => Number(p.customer_id) === c.id);
      const stats = calcCustomerStats(c.id, invoices, items, payments);
      const txs = [];
      custInvoices.forEach((inv) => {
        const invItems = items.filter((it) => it.invoice_id === inv.id && !it.deleted);
        const total = invItems.reduce((s, it) => s + (it.price || 0), 0);
        txs.push({ type: 'invoice', created_at: inv.created_at, time: formatTimeFromISO(inv.created_at), total: total, items: invItems });
      });
      custPayments.forEach((p) => {
        txs.push({ type: 'payment', created_at: p.created_at, time: formatTimeFromISO(p.created_at), amount: p.amount, note: p.note || '' });
      });
      txs.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));

      const txsHtml = txs.map((t) => {
        if (t.type === 'invoice') {
          return `<div class="r-trans">
            <div class="r-trans-head">
              <span class="r-time">${t.time}</span>
              <span class="r-badge r-badge-invoice">فاتورة</span>
              <span class="r-amount">${formatNumber(t.total)}</span>
            </div>
            <div class="r-items">
              ${t.items.map((it) => `<div class="r-item">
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

      return `<div class="r-customer">
        <div class="r-customer-head">
          <div class="r-customer-info">
            <div class="r-customer-num">${idx + 1}</div>
            <div>
              <div class="r-customer-name">${escapeHtml(c.name)}</div>
              <div class="r-customer-phone">${escapeHtml(c.phone || 'بدون رقم')}</div>
            </div>
          </div>
          <div class="r-customer-balance">
            <div class="r-balance-label">الرصيد</div>
            <div class="r-balance-value">${formatNumber(stats.balance)}</div>
          </div>
        </div>
        ${txsHtml}
      </div>`;
    }).join('');

    const now = new Date();
    const time12 = formatTime12(now);
    const cleanTime = time12.replace(':', '-');
    const filename = 'بقالة البوتريس - تقرير يومي - ' + dateDisplay + ' - ' + cleanTime;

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
            </div>
          </div>
          <div class="r-meta">
            <div class="r-meta-item"><span>رقم التقرير:</span> <b>${today}</b></div>
            <div class="r-meta-item"><span>وقت الإصدار:</span> <b>${time12}</b></div>
            <div class="r-meta-item"><span>الزبائن النشطين:</span> <b>${activeCustomers.length}</b></div>
          </div>
          <div class="r-stats">
            <div class="r-stat r-stat-main">
              <div class="r-stat-label">إجمالي الديون</div>
              <div class="r-stat-value">${formatNumber(globalStats.totalBalance)}</div>
              <div class="r-stat-unit">ريال يمني</div>
            </div>
            <div class="r-stat">
              <div class="r-stat-label">مبيعات اليوم</div>
              <div class="r-stat-value">${formatNumber(daySales)}</div>
              <div class="r-stat-unit">ريال</div>
            </div>
            <div class="r-stat">
              <div class="r-stat-label">تسديدات اليوم</div>
              <div class="r-stat-value">${formatNumber(dayPayments)}</div>
              <div class="r-stat-unit">ريال</div>
            </div>
          </div>
          <div class="r-section-title">تفاصيل ديون العملاء</div>
          ${blocksHtml || '<div class="r-empty">لا توجد حركات مسجلة في هذا اليوم</div>'}
          <div class="r-footer">
            <div class="r-signature">
              <div class="r-sig-line"></div>
              <div class="r-sig-label">توقيع المسؤول</div>
            </div>
            <div class="r-brand-footer">بقالة البوتريس — ${dateDisplay} — ${time12}</div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-save-pdf').addEventListener('click', () => {
      printReportPDF(filename);
    });

    document.getElementById('btn-send-wa').addEventListener('click', () => {
      sendReportToWhatsApp(filename, 'report-content', () => {
        const record = {
          report_date: today,
          day_name_ar: getDayNameAr(todayDate),
          sent_at: time12,
          sent_at_full: now.toISOString(),
          report_month: today.substring(0, 7),
          edited: false,
          summary: {
            total_debt: globalStats.totalBalance,
            day_sales: daySales,
            day_payments: dayPayments,
            active_customers: activeCustomers.length
          }
        };
        dbAdd('daily_reports', record).then(() => {
          const badge = document.querySelector('.sent-badge');
          if (!badge) {
            const bar = document.querySelector('.report-top-bar');
            if (bar) bar.insertAdjacentHTML('afterend', '<div class="sent-badge">✓ تم إرسال تقرير اليوم</div>');
          }
        }).catch(() => {});
      });
    });
  }).catch((err) => {
    console.error('خطأ التقرير', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التقرير</div></div>';
  });
}
