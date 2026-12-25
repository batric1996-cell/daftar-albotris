// ============================================
// التقارير — بقالة البوتريس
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

function printWithFilename(filename) {
  const oldTitle = document.title;
  document.title = filename;
  window.print();
  setTimeout(() => { document.title = oldTitle; }, 60000);
  try {
    window.addEventListener('afterprint', function handler() {
      document.title = oldTitle;
      window.removeEventListener('afterprint', handler);
    }, { once: true });
  } catch (e) {}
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

    const sentBadge = alreadySent
      ? `<div class="sent-badge">✓ تم إرسال تقرير اليوم</div>`
      : '';

    app.innerHTML = `
      <div class="page">
        <div class="screen-header">
          <a href="#/reports" class="btn-back">→ التقارير</a>
          <button class="btn btn-secondary btn-small" id="btn-print-only">طباعة فقط</button>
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

        <div class="send-bar">
          <div class="send-bar-num" id="send-bar-num">
            ${waNumber ? 'سيُرسل إلى: ' + escapeHtml(waNumber) : '⚠ لم يُحدَّد رقم واتساب'}
          </div>
          <button class="send-btn-big" id="btn-start-send">
            <span class="send-btn-icon">📤</span>
            <span class="send-btn-text">إرسال التقرير إلى واتساب</span>
          </button>
        </div>
      </div>

      <div class="wizard-overlay" id="wizard" style="display:none;">
        <div class="wizard-card">
          <button class="wizard-close" id="wiz-close">×</button>
          <div class="wizard-steps">
            <div class="wizard-step" data-step="1"><span>١</span></div>
            <div class="wizard-step-line"></div>
            <div class="wizard-step" data-step="2"><span>٢</span></div>
            <div class="wizard-step-line"></div>
            <div class="wizard-step" data-step="3"><span>٣</span></div>
          </div>
          <div class="wizard-body" id="wiz-body"></div>
        </div>
      </div>
    `;

    function buildFilename() {
      const cleanTime = time12.replace(':', '-');
      return 'بقالة البوتريس - تقرير يومي - ' + dateDisplay + ' - ' + cleanTime;
    }

    document.getElementById('btn-print-only').addEventListener('click', () => {
      printWithFilename(buildFilename());
    });

    document.getElementById('btn-start-send').addEventListener('click', () => {
      if (!waNumber) {
        alert('الرجاء إدخال رقم واتساب أولاً من شاشة الإعدادات');
        location.hash = '#/settings';
        return;
      }
      openSendWizard();
    });

    document.getElementById('wiz-close').addEventListener('click', () => {
      closeWizard();
    });

    function openSendWizard() {
      document.getElementById('wizard').style.display = 'flex';
      showStep1();
    }

    function closeWizard() {
      document.getElementById('wizard').style.display = 'none';
    }

    function setStepIndicator(step) {
      document.querySelectorAll('.wizard-step').forEach((el) => {
        const s = parseInt(el.dataset.step);
        el.classList.toggle('active', s === step);
        el.classList.toggle('done', s < step);
      });
    }

    function getCurrentNumber() {
      return getSetting('whatsapp_number', '');
    }

    function showStep1() {
      setStepIndicator(1);
      getCurrentNumber().then((num) => {
        const body = document.getElementById('wiz-body');
        body.innerHTML = `
          <div class="wizard-icon">📄</div>
          <div class="wizard-title">الخطوة ١ — حفظ التقرير PDF</div>
          <div class="wizard-desc">اضغط الزر الأزرق لحفظ التقرير على هاتفك</div>

          <div class="wizard-num-box" id="wiz-num-box">
            <div class="wizard-num-label">سيُرسل إلى:</div>
            <div class="wizard-num-row">
              <div class="wizard-num-val" id="wiz-num-val">${escapeHtml(num)}</div>
              <button class="wizard-num-edit" id="wiz-num-edit">✏️ تغيير</button>
            </div>
            <div class="wizard-num-edit-box" id="wiz-num-edit-box" style="display:none;">
              <input type="tel" id="wiz-num-input" class="input-field" value="${escapeHtml(num)}" placeholder="مثال: 967777123456" inputmode="numeric" autocomplete="off">
              <div style="display:flex;gap:8px;margin-top:8px;">
                <button class="btn btn-primary btn-small" id="wiz-num-save" style="flex:1;">حفظ</button>
                <button class="btn btn-secondary btn-small" id="wiz-num-cancel" style="flex:1;">إلغاء</button>
              </div>
            </div>
          </div>

          <button class="wizard-btn wizard-btn-blue" id="wiz-btn-save-pdf">
            <span class="wizard-btn-icon">💾</span>
            <span class="wizard-btn-text">اضغط هنا لحفظ التقرير</span>
          </button>
          <button class="wizard-btn wizard-btn-green" id="wiz-btn-next-step" style="display:none;">
            <span class="wizard-btn-icon">←</span>
            <span class="wizard-btn-text">تم الحفظ — التالي</span>
          </button>
        `;

        document.getElementById('wiz-num-edit').addEventListener('click', () => {
          document.getElementById('wiz-num-box').classList.add('editing');
          document.getElementById('wiz-num-edit-box').style.display = 'block';
          document.getElementById('wiz-num-edit').style.display = 'none';
        });
        document.getElementById('wiz-num-cancel').addEventListener('click', () => {
          document.getElementById('wiz-num-box').classList.remove('editing');
          document.getElementById('wiz-num-edit-box').style.display = 'none';
          document.getElementById('wiz-num-edit').style.display = 'inline-flex';
        });
        document.getElementById('wiz-num-save').addEventListener('click', () => {
          const v = (document.getElementById('wiz-num-input').value || '').trim().replace(/[^\d]/g, '');
          if (!/^\d{7,15}$/.test(v)) {
            alert('الرجاء إدخال رقم صحيح (7 إلى 15 رقماً)');
            return;
          }
          setSetting('whatsapp_number', v).then(() => {
            document.getElementById('wiz-num-val').textContent = v;
            document.getElementById('wiz-num-box').classList.remove('editing');
            document.getElementById('wiz-num-edit-box').style.display = 'none';
            document.getElementById('wiz-num-edit').style.display = 'inline-flex';
            document.getElementById('send-bar-num').textContent = 'سيُرسل إلى: ' + v;
          });
        });

        document.getElementById('wiz-btn-save-pdf').addEventListener('click', () => {
          printWithFilename(buildFilename());
          setTimeout(() => {
            document.getElementById('wiz-btn-save-pdf').style.display = 'none';
            document.getElementById('wiz-btn-next-step').style.display = 'flex';
          }, 800);
        });

        document.getElementById('wiz-btn-next-step').addEventListener('click', () => {
          showStep2();
        });
      });
    }

    function showStep2() {
      setStepIndicator(2);
      getCurrentNumber().then((num) => {
        const body = document.getElementById('wiz-body');
        body.innerHTML = `
          <div class="wizard-icon">📱</div>
          <div class="wizard-title">الخطوة ٢ — فتح واتساب</div>
          <div class="wizard-desc">اضغط الزر الأخضر لفتح واتساب</div>
          <div class="wizard-num-tag">إلى الرقم: ${escapeHtml(num)}</div>

          <button class="wizard-btn wizard-btn-green" id="wiz-btn-open-wa">
            <span class="wizard-btn-icon">📱</span>
            <span class="wizard-btn-text">اضغط لفتح واتساب</span>
          </button>
          <button class="wizard-btn wizard-btn-blue" id="wiz-btn-next-step2" style="display:none;">
            <span class="wizard-btn-icon">←</span>
            <span class="wizard-btn-text">فتحت واتساب — التالي</span>
          </button>
          <button class="wizard-btn wizard-btn-gray" id="wiz-btn-back1">
            <span class="wizard-btn-icon">→</span>
            <span class="wizard-btn-text">رجوع</span>
          </button>
        `;

        document.getElementById('wiz-btn-open-wa').addEventListener('click', () => {
          const msg = encodeURIComponent('تقرير يوم ' + dateDisplay + ' — بقالة البوتريس');
          window.open('https://wa.me/' + num + '?text=' + msg, '_blank');
          setTimeout(() => {
            document.getElementById('wiz-btn-open-wa').style.display = 'none';
            document.getElementById('wiz-btn-next-step2').style.display = 'flex';
          }, 800);
        });

        document.getElementById('wiz-btn-next-step2').addEventListener('click', () => {
          showStep3();
        });

        document.getElementById('wiz-btn-back1').addEventListener('click', () => {
          showStep1();
        });
      });
    }

    function showStep3() {
      setStepIndicator(3);
      const body = document.getElementById('wiz-body');
      body.innerHTML = `
        <div class="wizard-icon">📤</div>
        <div class="wizard-title">الخطوة ٣ — إرسال الملف في واتساب</div>
        <div class="wizard-desc">داخل واتساب، اتبع هذه الخطوات:</div>

        <div class="wizard-steps-list">
          <div class="wizard-step-row">
            <div class="wizard-step-num">١</div>
            <div class="wizard-step-icon">📎</div>
            <div class="wizard-step-text">اضغط على علامة المشبك</div>
          </div>
          <div class="wizard-step-row">
            <div class="wizard-step-num">٢</div>
            <div class="wizard-step-icon">📄</div>
            <div class="wizard-step-text">اختر «مستند»</div>
          </div>
          <div class="wizard-step-row">
            <div class="wizard-step-num">٣</div>
            <div class="wizard-step-icon">📁</div>
            <div class="wizard-step-text">اختر ملف التقرير من التنزيلات</div>
          </div>
          <div class="wizard-step-row">
            <div class="wizard-step-num">٤</div>
            <div class="wizard-step-icon">➤</div>
            <div class="wizard-step-text">اضغط زر الإرسال الأخضر</div>
          </div>
        </div>

        <button class="wizard-btn wizard-btn-green" id="wiz-btn-done">
          <span class="wizard-btn-icon">✓</span>
          <span class="wizard-btn-text">تم الإرسال — إغلاق</span>
        </button>
        <button class="wizard-btn wizard-btn-gray" id="wiz-btn-back2">
          <span class="wizard-btn-icon">→</span>
          <span class="wizard-btn-text">رجوع</span>
        </button>
      `;

      document.getElementById('wiz-btn-done').addEventListener('click', () => {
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
          closeWizard();
          location.reload();
        }).catch(() => {
          closeWizard();
        });
      });

      document.getElementById('wiz-btn-back2').addEventListener('click', () => {
        showStep2();
      });
    }
  }).catch((err) => {
    console.error('خطأ التقرير', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التقرير</div></div>';
  });
}
