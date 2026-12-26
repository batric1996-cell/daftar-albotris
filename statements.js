// ============================================
// statements.js — كشف حساب الزبون (بقالة البوتريس)
// ============================================

function formatShortDate(isoDate) {
  const p = String(isoDate).split('-');
  if (p.length !== 3) return isoDate;
  return parseInt(p[2]) + ' ' + getMonthNameAr(parseInt(p[1])) + ' ' + p[0];
}

// الرصيد السابق والفترة والرصيد المتراكم
function calcCustomerStatement(customerId, fromDate, toDate, invoices, items, payments) {
  const cid = Number(customerId);
  const allInvoices = (invoices || []).filter(inv =>
    Number(inv.customer_id) === cid && inv.status !== 'voided' && inv.invoice_date
  );
  const allPayments = (payments || []).filter(p =>
    Number(p.customer_id) === cid && p.payment_date
  );

  // الرصيد السابق (كل ما قبل fromDate)
  const previousInvoiceIds = new Set();
  allInvoices.forEach(inv => { if (inv.invoice_date < fromDate) previousInvoiceIds.add(inv.id); });
  let previousSales = 0;
  (items || []).forEach(it => {
    if (previousInvoiceIds.has(it.invoice_id) && !it.deleted) previousSales += (it.price || 0);
  });
  let previousPaid = 0;
  allPayments.forEach(p => { if (p.payment_date < fromDate) previousPaid += (p.amount || 0); });
  const previousBalance = previousSales - previousPaid;

  // حركات الفترة
  const periodInvoices = allInvoices.filter(inv =>
    inv.invoice_date >= fromDate && inv.invoice_date <= toDate
  );
  const periodPayments = allPayments.filter(p =>
    p.payment_date >= fromDate && p.payment_date <= toDate
  );

  const transactions = [];
  periodInvoices.forEach(inv => {
    const invItems = (items || []).filter(it => it.invoice_id === inv.id && !it.deleted);
    const total = invItems.reduce((s, it) => s + (it.price || 0), 0);
    transactions.push({
      type: 'invoice', id: inv.id, date: inv.invoice_date,
      created_at: inv.created_at || '',
      time: inv.created_at ? formatTimeFromISO(inv.created_at) : '',
      total: total, items: invItems
    });
  });
  periodPayments.forEach(p => {
    transactions.push({
      type: 'payment', id: p.id, date: p.payment_date,
      created_at: p.created_at || '',
      time: p.created_at ? formatTimeFromISO(p.created_at) : '',
      amount: p.amount, note: p.note || ''
    });
  });

  transactions.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  let running = previousBalance;
  transactions.forEach(t => {
    if (t.type === 'invoice') running += t.total;
    else running -= t.amount;
    t.running_balance = running;
  });

  let periodDebts = 0, periodPaidAmt = 0;
  transactions.forEach(t => {
    if (t.type === 'invoice') periodDebts += t.total;
    else periodPaidAmt += t.amount;
  });

  return {
    previousBalance: previousBalance,
    periodDebts: periodDebts,
    periodPayments: periodPaidAmt,
    finalBalance: previousBalance + periodDebts - periodPaidAmt,
    transactions: transactions
  };
}

// تحويل الرقم الدولي — يمن/سعودي/دولي
function normalizeWhatsAppNumber(raw) {
  const digits = (raw || '').replace(/[^\d]/g, '');
  if (!digits) return { valid: false, error: 'الرجاء إدخال رقم المستلم' };
  if (digits.length === 9 && digits.startsWith('7')) return { valid: true, normalized: '967' + digits };
  if (digits.length === 9 && digits.startsWith('5')) return { valid: true, normalized: '966' + digits };
  if (digits.length === 10 && digits.startsWith('07')) return { valid: true, normalized: '967' + digits.substring(1) };
  if (digits.length === 10 && digits.startsWith('05')) return { valid: true, normalized: '966' + digits.substring(1) };
  if (digits.startsWith('0')) return { valid: false, error: 'رقم أرضي — يجب أن يبدأ بـ 7 (يمن) أو 5 (سعودي)' };
  if (digits.length >= 11 && digits.length <= 15) return { valid: true, normalized: digits };
  if (digits.length < 9) return { valid: false, error: 'الرقم قصير جداً' };
  return { valid: false, error: 'رقم غير صحيح' };
}

// حساب تواريخ الفترة
function resolveStatementDates(period, month, year, from, to) {
  if (period === 'full') {
    return { fromDate: '0000-01-01', toDate: '9999-12-31', label: 'كل التاريخ', ok: true };
  }
  if (period === 'month') {
    const m = parseInt(month) || (new Date().getMonth() + 1);
    const y = parseInt(year) || new Date().getFullYear();
    const fromDate = y + '-' + String(m).padStart(2, '0') + '-01';
    const lastDay = new Date(y, m, 0).getDate();
    const toDate = y + '-' + String(m).padStart(2, '0') + '-' + String(lastDay).padStart(2, '0');
    return { fromDate, toDate, label: getMonthNameAr(m) + ' ' + y, ok: true, month: m, year: y };
  }
  // range
  if (from && to) {
    if (from > to) {
      return { ok: false, error: 'تاريخ البداية يجب أن يكون قبل تاريخ النهاية', label: 'فترة غير صحيحة' };
    }
    const fp = from.split('-'), tp = to.split('-');
    const fd = parseInt(fp[2]), fm = parseInt(fp[1]), fy = parseInt(fp[0]);
    const td = parseInt(tp[2]), tm = parseInt(tp[1]), ty = parseInt(tp[0]);
    let label;
    if (fm === tm && fy === ty) label = fd + ' - ' + td + ' ' + getMonthNameAr(fm) + ' ' + fy;
    else if (fy === ty) label = fd + ' ' + getMonthNameAr(fm) + ' - ' + td + ' ' + getMonthNameAr(tm) + ' ' + fy;
    else label = fd + ' ' + getMonthNameAr(fm) + ' ' + fy + ' - ' + td + ' ' + getMonthNameAr(tm) + ' ' + ty;
    return { fromDate: from, toDate: to, label, ok: true };
  }
  const today = getTodayISO();
  return { fromDate: today, toDate: today, label: formatShortDate(today), ok: true };
}

// قوائم منسدلة
function buildMonthsOptions(selectedMonth) {
  let h = '';
  for (let m = 1; m <= 12; m++) h += '<option value="' + m + '"' + (m === selectedMonth ? ' selected' : '') + '>' + getMonthNameAr(m) + '</option>';
  return h;
}
function buildYearsOptions(selectedYear) {
  let h = '';
  for (let y = 2040; y >= 2026; y--) h += '<option value="' + y + '"' + (y === selectedYear ? ' selected' : '') + '>' + y + '</option>';
  return h;
}
function buildDaysOptions(selectedDay) {
  let h = '';
  for (let d = 1; d <= 31; d++) h += '<option value="' + d + '"' + (d === selectedDay ? ' selected' : '') + '>' + d + '</option>';
  return h;
}

function buildStatementQuery(customerId, period, month, year, from, to) {
  const parts = ['customer=' + customerId, 'period=' + period];
  if (period === 'month') {
    parts.push('month=' + month);
    parts.push('year=' + year);
  } else if (period === 'range' && from && to) {
    parts.push('from=' + from);
    parts.push('to=' + to);
  }
  return parts.join('&');
}

// ============================================
// الشاشة
// ============================================
function renderCustomerStatementScreen(app, query) {
  app.innerHTML = '<div class="page"><div class="empty-state">جاري التحميل...</div></div>';

  Promise.all([
    dbGetAll('customers'),
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments'),
    getSetting('last_statement_customer', ''),
    getSetting('whatsapp_number', '')
  ]).then(([customers, invoices, items, payments, lastCustId, ownerPhone]) => {
    if (customers.length === 0) {
      app.innerHTML = `
        <div class="page">
          <div class="report-top-bar"><a href="#/reports" class="rab-back">→</a></div>
          <div class="empty-state">
            <div class="empty-icon">👤</div>
            <div class="empty-title">لا يوجد زبائن</div>
            <div class="empty-desc">أضف زبوناً أولاً من شاشة الزبائن</div>
          </div>
        </div>`;
      return;
    }

    // تحديد الزبون
    let customer;
    if (query.customer) customer = customers.find(c => c.id === parseInt(query.customer));
    if (!customer && lastCustId) customer = customers.find(c => c.id === parseInt(lastCustId));
    if (!customer) customer = customers[0];
    setSetting('last_statement_customer', String(customer.id)).catch(() => {});

    // الفترة
    const period = query.period || 'month';
    const now = new Date();
    const month = parseInt(query.month) || (now.getMonth() + 1);
    const year = parseInt(query.year) || now.getFullYear();
    const from = query.from || '';
    const to = query.to || '';

    const dates = resolveStatementDates(period, month, year, from, to);
    const periodError = dates.ok ? '' : dates.error;
    const periodLabel = dates.label;
    const fromDate = dates.fromDate;
    const toDate = dates.toDate;

    const stmt = periodError ? null : calcCustomerStatement(customer.id, fromDate, toDate, invoices, items, payments);

    const customerOptions = customers.map(c =>
      '<option value="' + c.id + '"' + (c.id === customer.id ? ' selected' : '') + '>' +
      escapeHtml(c.name) + ' — ' + escapeHtml(c.phone || 'بدون رقم') + '</option>'
    ).join('');

    const time12 = formatTime12(new Date());
    const dateDisplay = formatDateDisplay(getTodayISO());
    const customerPhone = customer.phone || ownerPhone || '';

    // ===== الحركات =====
    let transactionsHtml = '';
    if (!periodError) {
      if (!stmt || stmt.transactions.length === 0) {
        transactionsHtml = '<div class="r-empty">لا توجد حركات في هذه الفترة</div>';
      } else {
        const byDate = {};
        stmt.transactions.forEach(t => { if (!byDate[t.date]) byDate[t.date] = []; byDate[t.date].push(t); });
        const sortedDates = Object.keys(byDate).sort();
        transactionsHtml = sortedDates.map(d => {
          const txsHtml = byDate[d].map(t => {
            const isAdvance = t.running_balance < 0;
            const runningLabel = isAdvance ? 'دفعة مقدمة' : 'الرصيد بعد الحركة';
            const runningValue = formatNumber(Math.abs(t.running_balance));
            if (t.type === 'invoice') {
              return `<div class="stmt-tx-card">
                <div class="stmt-tx-head">
                  <div class="stmt-tx-head-right">
                    <span class="stmt-tx-time">${t.time}</span>
                    <span class="stmt-tx-badge invoice">فاتورة</span>
                  </div>
                  <span class="stmt-tx-amount invoice">${formatNumber(t.total)}</span>
                </div>
                <div class="stmt-tx-items">
                  ${t.items.map(it => `<div class="stmt-tx-item">
                    <span class="stmt-tx-item-name">${escapeHtml(it.item_name)} × ${it.quantity || 1}</span>
                    <span class="stmt-tx-item-price">${formatNumber(it.price)}</span>
                  </div>`).join('')}
                </div>
                <div class="stmt-tx-running">
                  <span class="stmt-tx-running-lbl">${runningLabel}</span>
                  <span class="stmt-tx-running-val">${runningValue}</span>
                </div>
              </div>`;
            }
            return `<div class="stmt-tx-card payment">
              <div class="stmt-tx-head">
                <div class="stmt-tx-head-right">
                  <span class="stmt-tx-time">${t.time}</span>
                  <span class="stmt-tx-badge payment">تسديد</span>
                </div>
                <span class="stmt-tx-amount payment">${formatNumber(t.amount)}</span>
              </div>
              ${t.note ? '<div class="stmt-tx-note">' + escapeHtml(t.note) + '</div>' : ''}
              <div class="stmt-tx-running after-payment">
                <span class="stmt-tx-running-lbl">${runningLabel}</span>
                <span class="stmt-tx-running-val">${runningValue}</span>
              </div>
            </div>`;
          }).join('');
          return `<div class="stmt-day-block"><div class="stmt-day-chip">${formatDateDisplay(d)}</div>${txsHtml}</div>`;
        }).join('');
      }
    }

    // ===== الإحصائيات =====
    const statsHtml = periodError ? '' : `
      <div class="stmt-stats-stack">
        <div class="stmt-stat-row prev">
          <span class="stmt-stat-label">رصيد سابق</span>
          <span class="stmt-stat-value">${formatNumber(stmt.previousBalance)}</span>
          <span class="stmt-stat-unit">ريال</span>
        </div>
        <div class="stmt-stat-row debt">
          <span class="stmt-stat-label">ديون الفترة</span>
          <span class="stmt-stat-value">${formatNumber(stmt.periodDebts)}</span>
          <span class="stmt-stat-unit">ريال</span>
        </div>
        <div class="stmt-stat-row paid">
          <span class="stmt-stat-label">تسديدات الفترة</span>
          <span class="stmt-stat-value">${formatNumber(stmt.periodPayments)}</span>
          <span class="stmt-stat-unit">ريال</span>
        </div>
        <div class="stmt-stat-row final">
          <span class="stmt-stat-label">الباقي عليه</span>
          <span class="stmt-stat-value">${formatNumber(stmt.finalBalance)}</span>
          <span class="stmt-stat-unit">ريال يمني</span>
        </div>
      </div>`;

    const checkHtml = periodError ? '' : `
      <div class="stmt-check-box">
        <div class="stmt-check-row"><span>رصيد سابق</span><b>${formatNumber(stmt.previousBalance)}</b></div>
        <div class="stmt-check-row"><span>+ ديون الفترة</span><b>${formatNumber(stmt.periodDebts)}</b></div>
        <div class="stmt-check-row"><span>− تسديدات الفترة</span><b>${formatNumber(stmt.periodPayments)}</b></div>
        <div class="stmt-check-row total"><span>= الباقي عليه</span><b>${formatNumber(stmt.finalBalance)} ✓</b></div>
      </div>`;

    const bodyHtml = periodError
      ? `<div class="r-empty" style="margin:20px;">${escapeHtml(periodError)}</div>`
      : `${statsHtml}<div class="r-section-title">الحركات يوم بيوم</div><div class="stmt-transactions">${transactionsHtml}</div>${checkHtml}`;

    // أجزاء التاريخ للقوائم
    const fromParts = (from || getTodayISO()).split('-');
    const toParts = (to || getTodayISO()).split('-');

    app.innerHTML = `
      <div class="page">
        <div class="report-top-bar">
          <a href="#/reports" class="rab-back">→</a>
          <div class="rab-btns">
            <button class="rab-btn" id="stmt-btn-save">📄 حفظ PDF</button>
            <button class="rab-btn rab-primary" id="stmt-btn-send">📤 إرسال إلى واتساب</button>
          </div>
        </div>

        <div class="statement-controls">
          <div class="ctrl-block">
            <label class="ctrl-label">الزبون</label>
            <select id="stmt-customer" class="ctrl-select">${customerOptions}</select>
          </div>
          <div class="ctrl-block">
            <label class="ctrl-label">الفترة</label>
            <select id="stmt-period" class="ctrl-select">
              <option value="full" ${period === 'full' ? 'selected' : ''}>كشف حساب كامل (كل التاريخ)</option>
              <option value="month" ${period === 'month' ? 'selected' : ''}>شهر محدد</option>
              <option value="range" ${period === 'range' ? 'selected' : ''}>فترة من إلى</option>
            </select>
          </div>
          <div class="ctrl-month" id="ctrl-month" style="display:${period === 'month' ? 'flex' : 'none'};">
            <select id="stmt-month" class="ctrl-select-small">${buildMonthsOptions(month)}</select>
            <select id="stmt-year" class="ctrl-select-small">${buildYearsOptions(year)}</select>
          </div>
          <div class="ctrl-range" id="ctrl-range" style="display:${period === 'range' ? 'block' : 'none'};">
            <div class="ctrl-row">
              <label>من</label>
              <select id="stmt-from-day" class="ctrl-select-small">${buildDaysOptions(parseInt(fromParts[2]))}</select>
              <select id="stmt-from-month" class="ctrl-select-small">${buildMonthsOptions(parseInt(fromParts[1]))}</select>
              <select id="stmt-from-year" class="ctrl-select-small">${buildYearsOptions(parseInt(fromParts[0]))}</select>
            </div>
            <div class="ctrl-row">
              <label>إلى</label>
              <select id="stmt-to-day" class="ctrl-select-small">${buildDaysOptions(parseInt(toParts[2]))}</select>
              <select id="stmt-to-month" class="ctrl-select-small">${buildMonthsOptions(parseInt(toParts[1]))}</select>
              <select id="stmt-to-year" class="ctrl-select-small">${buildYearsOptions(parseInt(toParts[0]))}</select>
            </div>
          </div>
        </div>

        <div class="r-page" id="statement-report">
          <div class="r-header">
            <div class="r-header-right">
              <div class="r-logo">ب</div>
              <div>
                <div class="r-brand">بقالة البوتريس</div>
                <div class="r-tagline">دفتر ديون الزبائن</div>
              </div>
            </div>
            <div class="r-header-left">
              <div class="r-title">كشف حساب زبون</div>
              <div class="r-title-period">${escapeHtml(periodLabel)}</div>
            </div>
          </div>

          <div class="stmt-cust-card">
            <div class="stmt-phone">${escapeHtml(customer.phone || 'بدون رقم')}</div>
            <div class="stmt-name">${escapeHtml(customer.name)}</div>
          </div>

          ${bodyHtml}

          <div class="stmt-footer">
            بقالة البوتريس — كشف حساب — ${escapeHtml(customer.name)}
            <div class="stmt-issued">صدر في: ${dateDisplay} — ${time12}</div>
          </div>
        </div>
      </div>

      <div class="send-modal" id="stmt-modal">
        <div class="sm-card">
          <div class="sm-header">
            <div class="sm-title">إرسال كشف الحساب</div>
            <button class="sm-close" id="stmt-close">×</button>
          </div>
          <div class="sm-body">
            <div class="sm-customer-box">
              <div class="sm-customer-name">${escapeHtml(customer.name)}</div>
              <div class="sm-customer-period">${escapeHtml(periodLabel)}</div>
            </div>
            <label class="sm-field-label">رقم المستلم (واتساب)</label>
            <input type="tel" class="sm-input" id="stmt-phone-input" placeholder="967733111333" autocomplete="off" value="${escapeHtml(customerPhone)}">
            <div class="sm-hint">افتراضياً رقم الزبون. يمكنك تغييره لإرسال نسخة لرقم آخر.</div>
            <div class="sm-preview">
              <div class="sm-preview-label">سيُرسل إلى:</div>
              <div class="sm-preview-value" id="stmt-preview-name">—</div>
              <span class="sm-preview-num" id="stmt-preview-num"></span>
            </div>
            <div class="sm-error" id="stmt-error"></div>
            <div class="sm-actions">
              <button class="sm-btn sm-btn-send" id="stmt-btn-confirm"><span>📤</span> إرسال عبر واتساب (PDF مرفق)</button>
              <button class="sm-btn sm-btn-direct" id="stmt-btn-direct"><span>💬</span> فتح المحادثة مباشرة</button>
              <button class="sm-btn sm-btn-cancel" id="stmt-btn-cancel">إلغاء</button>
            </div>
          </div>
        </div>
      </div>
    `;

    // ===== أحداث القوائم =====
    document.getElementById('stmt-customer').addEventListener('change', (e) => {
      const q = buildStatementQuery(e.target.value, period, month, year, from, to);
      location.hash = '#/reports/statement?' + q;
    });
    document.getElementById('stmt-period').addEventListener('change', (e) => {
      const q = buildStatementQuery(customer.id, e.target.value, month, year, from, to);
      location.hash = '#/reports/statement?' + q;
    });
    ['stmt-month','stmt-year'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => {
        const m = document.getElementById('stmt-month').value;
        const y = document.getElementById('stmt-year').value;
        location.hash = '#/reports/statement?' + buildStatementQuery(customer.id, 'month', m, y, from, to);
      });
    });
    const updateRange = () => {
      const fd = document.getElementById('stmt-from-day').value;
      const fm = document.getElementById('stmt-from-month').value;
      const fy = document.getElementById('stmt-from-year').value;
      const td = document.getElementById('stmt-to-day').value;
      const tm = document.getElementById('stmt-to-month').value;
      const ty = document.getElementById('stmt-to-year').value;
      const nf = fy + '-' + String(fm).padStart(2, '0') + '-' + String(fd).padStart(2, '0');
      const nt = ty + '-' + String(tm).padStart(2, '0') + '-' + String(td).padStart(2, '0');
      location.hash = '#/reports/statement?' + buildStatementQuery(customer.id, 'range', month, year, nf, nt);
    };
    ['stmt-from-day','stmt-from-month','stmt-from-year','stmt-to-day','stmt-to-month','stmt-to-year'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', updateRange);
    });

    // ===== حفظ PDF =====
    const cleanTime = time12.replace(':', '-');
    const filename = 'بقالة البوتريس - كشف حساب - ' + customer.name + ' - ' + periodLabel + ' - ' + cleanTime;
    document.getElementById('stmt-btn-save').addEventListener('click', () => {
      printReportPDF(filename);
    });

    // ===== نافذة الإرسال =====
    const modal = document.getElementById('stmt-modal');
    const phoneInput = document.getElementById('stmt-phone-input');
    const previewName = document.getElementById('stmt-preview-name');
    const previewNum = document.getElementById('stmt-preview-num');
    const errorEl = document.getElementById('stmt-error');
    const btnConfirm = document.getElementById('stmt-btn-confirm');
    const btnDirect = document.getElementById('stmt-btn-direct');
    const btnCancel = document.getElementById('stmt-btn-cancel');
    const btnClose = document.getElementById('stmt-close');

    let currentNormalized = '';

    function validatePhone() {
      const raw = phoneInput.value.trim();
      const res = normalizeWhatsAppNumber(raw);
      errorEl.style.display = 'none';
      if (!res.valid) {
        errorEl.textContent = res.error;
        errorEl.style.display = 'block';
        btnConfirm.disabled = true;
        btnDirect.disabled = true;
        previewName.textContent = '—';
        previewNum.textContent = '';
        currentNormalized = '';
        return;
      }
      const entered = raw.replace(/[^\d]/g, '');
      const original = (customer.phone || '').replace(/[^\d]/g, '');
      previewName.textContent = (entered && original && entered === original)
        ? customer.name
        : 'رقم آخر (المستلم المخصص)';
      previewNum.textContent = res.normalized;
      currentNormalized = res.normalized;
      btnConfirm.disabled = false;
      btnDirect.disabled = false;
    }

    phoneInput.addEventListener('input', validatePhone);

    document.getElementById('stmt-btn-send').addEventListener('click', () => {
      modal.classList.add('show');
      validatePhone();
      setTimeout(() => phoneInput.focus(), 200);
    });

    const closeModal = () => modal.classList.remove('show');
    btnCancel.addEventListener('click', closeModal);
    btnClose.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

    btnConfirm.addEventListener('click', async () => {
      if (!currentNormalized) return;
      const oldHTML = btnConfirm.innerHTML;
      btnConfirm.disabled = true;
      btnConfirm.innerHTML = '<span>⏳</span> جاري التحضير...';
      try {
        const pdf = await generateReportPDF('statement-report');
        const blob = pdf.output('blob');
        const file = new File([blob], filename + '.pdf', { type: 'application/pdf' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: filename, text: 'كشف حساب — بقالة البوتريس' });
          closeModal();
        } else {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename + '.pdf';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          alert('تم حفظ الملف في التنزيلات.\nافتح واتساب وأرفقه يدوياً.');
          closeModal();
        }
      } catch (err) {
        if (err && err.name === 'AbortError') { /* أُلغيت المشاركة */ }
        else { console.error('خطأ', err); alert('حدث خطأ في إنشاء الملف. حاول مرة أخرى.'); }
      } finally {
        btnConfirm.innerHTML = oldHTML;
        btnConfirm.disabled = false;
      }
    });

    btnDirect.addEventListener('click', async () => {
      if (!currentNormalized) return;
      const oldHTML = btnDirect.innerHTML;
      btnDirect.disabled = true;
      btnDirect.innerHTML = '<span>⏳</span> جاري التحضير...';
      try {
        const pdf = await generateReportPDF('statement-report');
        const blob = pdf.output('blob');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename + '.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setTimeout(() => {
          window.open('https://wa.me/' + currentNormalized, '_blank');
          closeModal();
        }, 800);
      } catch (err) {
        console.error('خطأ', err);
        alert('حدث خطأ. حاول مرة أخرى.');
      } finally {
        btnDirect.innerHTML = oldHTML;
        btnDirect.disabled = false;
      }
    });
  }).catch(err => {
    console.error('خطأ', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التحميل</div></div>';
  });
}
