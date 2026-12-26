// ============================
// قائمة الزبائن
// ============================
function renderCustomersScreen(app) {
  app.innerHTML = `
    <div class="page">
      <div class="screen-header">
        <h2 class="screen-title">الزبائن</h2>
        <a href="#/customer/new" class="btn btn-primary">+ زبون جديد</a>
      </div>

      <div class="search-box">
        <input type="text" id="search-customers" class="input-field" placeholder="ابحث بالاسم أو رقم الهاتف..." autocomplete="off">
      </div>

      <div id="customers-list" class="customers-list">
        <div class="empty-state">جاري التحميل...</div>
      </div>
    </div>
  `;

  const searchEl = document.getElementById('search-customers');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      loadCustomersList(e.target.value);
    });
  }

  loadCustomersList('');
}

function loadCustomersList(searchTerm) {
  const listEl = document.getElementById('customers-list');
  if (!listEl) return;

  Promise.all([
    dbGetAll('customers'),
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([customers, invoices, items, payments]) => {
    const term = (searchTerm || '').trim().toLowerCase();
    const filtered = customers.filter((c) => {
      if (!term) return true;
      return (c.name || '').toLowerCase().includes(term) ||
             String(c.phone || '').includes(term);
    });

    const enriched = filtered.map((c) => ({
      customer: c,
      stats: calcCustomerStats(c.id, invoices, items, payments)
    }));

    enriched.sort((a, b) => b.stats.balance - a.stats.balance);

    if (enriched.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">👤</div>
          <div class="empty-title">${term ? 'لا نتائج مطابقة' : 'لا يوجد زبائن بعد'}</div>
          <div class="empty-desc">${term ? 'جرّب بحثاً آخر' : 'اضغط «زبون جديد» لإضافة أول زبون'}</div>
        </div>
      `;
      return;
    }

    listEl.innerHTML = enriched.map((e) => {
      const c = e.customer;
      const bal = e.stats.balance;
      let cls = 'balance-zero';
      let val = '0';
      let lbl = 'مسدد';
      if (bal > 0) {
        cls = 'balance-owed';
        val = formatNumber(bal);
        lbl = 'ريال';
      } else if (bal < 0) {
        cls = 'balance-credit';
        val = formatNumber(Math.abs(bal));
        lbl = 'دفعة زائدة';
      }
      return `
        <a href="#/customer/${c.id}" class="customer-item">
          <div class="customer-item-info">
            <div class="customer-item-name">${escapeHtml(c.name)}</div>
            <div class="customer-item-phone">${escapeHtml(c.phone || 'بدون رقم')}</div>
          </div>
          <div class="customer-item-balance ${cls}">
            <div class="balance-value">${val}</div>
            <div class="balance-label">${lbl}</div>
          </div>
        </a>
      `;
    }).join('');
  }).catch((err) => {
    console.error('خطأ في تحميل الزبائن', err);
    listEl.innerHTML = '<div class="empty-state">حدث خطأ في التحميل</div>';
  });
}

// ============================
// نموذج إضافة / تعديل زبون
// ============================
function renderCustomerForm(app, customerId) {
  const isEdit = customerId !== null && customerId !== undefined && customerId !== 'new';

  if (isEdit) {
    dbGet('customers', parseInt(customerId)).then((customer) => {
      if (!customer) {
        app.innerHTML = '<div class="page"><div class="empty-state">الزبون غير موجود</div></div>';
        return;
      }
      renderCustomerFormContent(app, customer);
    }).catch(() => {
      app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التحميل</div></div>';
    });
  } else {
    renderCustomerFormContent(app, null);
  }
}

function renderCustomerFormContent(app, customer) {
  const isEdit = customer !== null;
  const title = isEdit ? 'تعديل زبون' : 'زبون جديد';
  const nameVal = isEdit ? escapeHtml(customer.name) : '';
  const phoneVal = isEdit ? escapeHtml(customer.phone || '') : '';
  const cancelHref = isEdit ? ('#/customer/' + customer.id) : '#/customers';

  app.innerHTML = `
    <div class="page">
      <div class="screen-header">
        <a href="${cancelHref}" class="btn-back">→ رجوع</a>
        <h2 class="screen-title">${title}</h2>
      </div>

      <div class="form-card">
        <div class="form-group">
          <label class="form-label">اسم الزبون *</label>
          <input type="text" id="customer-name" class="input-field" value="${nameVal}" placeholder="مثال: محمد أحمد" autocomplete="off">
        </div>

        <div class="form-group">
          <label class="form-label">رقم الهاتف (اختياري)</label>
          <input type="tel" id="customer-phone" class="input-field" value="${phoneVal}" placeholder="مثال: 777123456" autocomplete="off" inputmode="numeric">
        </div>

        <div id="form-error" class="form-error" style="display:none;"></div>

        <div class="form-actions">
          <button class="btn btn-primary" id="btn-save-customer" style="flex: 2;">حفظ</button>
          <a href="${cancelHref}" class="btn btn-secondary" style="flex: 1;">إلغاء</a>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-save-customer').addEventListener('click', () => {
    const nameEl = document.getElementById('customer-name');
    const phoneEl = document.getElementById('customer-phone');
    const errorEl = document.getElementById('form-error');
    const btn = document.getElementById('btn-save-customer');

    if (!nameEl || !phoneEl || !btn) return;

    const name = nameEl.value.trim();
    const phone = phoneEl.value.trim();

    if (!isValidCustomerName(name)) {
      errorEl.textContent = 'الرجاء إدخال اسم الزبون';
      errorEl.style.display = 'block';
      return;
    }

    btn.disabled = true;
    btn.textContent = 'جاري الحفظ...';
    errorEl.style.display = 'none';

    if (isEdit) {
      const oldData = { name: customer.name, phone: customer.phone };
      const updated = Object.assign({}, customer, { name: name, phone: phone });
      dbPut('customers', updated)
        .then(() => logAudit('customer', customer.id, 'edit', oldData, { name: name, phone: phone }))
        .then(() => {
          location.hash = '#/customer/' + customer.id;
        })
        .catch((err) => {
          console.error('خطأ في الحفظ', err);
          errorEl.textContent = 'حدث خطأ في الحفظ، حاول مرة أخرى';
          errorEl.style.display = 'block';
          btn.disabled = false;
          btn.textContent = 'حفظ';
        });
    } else {
      const newCustomer = {
        name: name,
        phone: phone,
        created_at: new Date().toISOString()
      };
      dbAdd('customers', newCustomer)
        .then((id) => logAudit('customer', id, 'add', null, newCustomer).then(() => id))
        .then((id) => {
          location.hash = '#/customer/' + id;
        })
        .catch((err) => {
          console.error('خطأ في الحفظ', err);
          errorEl.textContent = 'حدث خطأ في الحفظ، حاول مرة أخرى';
          errorEl.style.display = 'block';
          btn.disabled = false;
          btn.textContent = 'حفظ';
        });
    }
  });
}

// ============================
// ملف الزبون
// ============================
function renderCustomerDetail(app, customerId) {
  const id = parseInt(customerId);
  if (!id) {
    app.innerHTML = '<div class="page"><div class="empty-state">معرّف غير صالح</div></div>';
    return;
  }

  Promise.all([
    dbGet('customers', id),
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([customer, invoices, items, payments]) => {
    if (!customer) {
      app.innerHTML = '<div class="page"><div class="empty-state">الزبون غير موجود</div></div>';
      return;
    }

    const stats = calcCustomerStats(id, invoices, items, payments);
    const bal = stats.balance;
    const balDisplay = bal >= 0 ? formatNumber(bal) : formatNumber(Math.abs(bal));
    const balLabel = bal < 0 ? 'دفعة زائدة' : 'ريال يمني';

    const customerInvoices = invoices
      .filter((inv) => Number(inv.customer_id) === id && inv.status !== 'voided');

    const customerPayments = payments
      .filter((p) => Number(p.customer_id) === id);

    const transactions = [];

    customerInvoices.forEach((inv) => {
      const invItems = items.filter((it) => it.invoice_id === inv.id && !it.deleted);
      const total = invItems.reduce((s, it) => s + (it.price || 0), 0);
      transactions.push({
        type: 'invoice',
        id: inv.id,
        created_at: inv.created_at,
        business_date: inv.invoice_date,
        total: total,
        items: invItems
      });
    });

    customerPayments.forEach((p) => {
      transactions.push({
        type: 'payment',
        id: p.id,
        created_at: p.created_at,
        business_date: p.payment_date,
        amount: p.amount,
        note: p.note || ''
      });
    });

    transactions.sort((a, b) => {
      const da = a.business_date || '';
      const db = b.business_date || '';
      if (da !== db) return db.localeCompare(da);
      return (b.created_at || '').localeCompare(a.created_at || '');
    });

    const transactionsHtml = transactions.length === 0
      ? '<div class="empty-state" style="padding: 24px;"><div class="empty-desc">لا توجد حركات بعد</div></div>'
      : transactions.map((t) => {
          if (t.type === 'invoice') {
            return `
              <div class="transaction-card transaction-invoice">
                <div class="transaction-header">
                  <div class="transaction-type">فاتورة</div>
                  <div class="transaction-amount">${formatNumber(t.total)} ريال</div>
                </div>
                <div class="transaction-date">${formatDateDisplay(t.business_date)}</div>
                <div class="transaction-items">
                  ${t.items.map((it) => `
                    <div class="transaction-item">
                      <span>${escapeHtml(it.item_name)} × ${it.quantity !== undefined ? it.quantity : 1}</span>
                      <span>${formatNumber(it.price)}</span>
                    </div>
                  `).join('')}
                </div>
                <div class="transaction-actions">
                  <a href="#/invoice/${t.id}/edit" class="btn btn-secondary btn-small">تعديل</a>
                </div>
              </div>
            `;
          } else {
            return `
              <div class="transaction-card transaction-payment">
                <div class="transaction-header">
                  <div class="transaction-type">تسديد</div>
                  <div class="transaction-amount">${formatNumber(t.amount)} ريال</div>
                </div>
                <div class="transaction-date">${formatDateDisplay(t.business_date)}</div>
                ${t.note ? '<div class="transaction-note">' + escapeHtml(t.note) + '</div>' : ''}
              </div>
            `;
          }
        }).join('');

    app.innerHTML = `
      <style>
        /* بطاقة اسم الزبون — تصغير الارتفاع */
        .detail-header-card.compact-header {
          padding: 12px 16px !important;
        }
        .detail-header-card.compact-header .detail-name {
          font-size: 20px !important;
        }
        .detail-header-card.compact-header .detail-phone {
          font-size: 15px !important;
        }
        /* صفوف الإحصائيات — تصغير الارتفاع */
        .stmt-stats-stack.compact-stats .stmt-stat-row {
          padding-top: 10px !important;
          padding-bottom: 10px !important;
        }
        /* أصناف الفواتير — خط أسود عريض أكبر */
        .transaction-item,
        .transaction-item span {
          font-size: 17px !important;
          font-weight: 700 !important;
          color: #000000 !important;
        }
      </style>

      <div class="page">
        <div class="screen-header">
          <a href="#/customers" class="btn-back">→ الزبائن</a>
          <a href="#/customer/${id}/edit" class="btn btn-secondary btn-small">تعديل البيانات</a>
        </div>

        <div class="detail-header-card compact-header">
          <div class="detail-name">${escapeHtml(customer.name)}</div>
          <div class="detail-phone">${escapeHtml(customer.phone || 'بدون رقم هاتف')}</div>
        </div>

        <div class="stmt-stats-stack compact-stats">
          <div class="stmt-stat-row debt">
            <span class="stmt-stat-label">إجمالي الديون</span>
            <span class="stmt-stat-value">${formatNumber(stats.totalDebt)}</span>
            <span class="stmt-stat-unit">ريال</span>
          </div>
          <div class="stmt-stat-row paid">
            <span class="stmt-stat-label">إجمالي التسديدات</span>
            <span class="stmt-stat-value">${formatNumber(stats.totalPaid)}</span>
            <span class="stmt-stat-unit">ريال</span>
          </div>
          <div class="stmt-stat-row final">
            <span class="stmt-stat-label">الرصيد المتبقي</span>
            <span class="stmt-stat-value">${balDisplay}</span>
            <span class="stmt-stat-unit">${balLabel}</span>
          </div>
        </div>

        <div class="section-title">إجراءات</div>
        <div class="actions-grid">
          <a href="#/invoice/new?customer=${id}" class="action-btn primary">
            <div class="action-title">فاتورة جديدة</div>
            <div class="action-desc">تسجيل مشتريات</div>
          </a>
          <a href="#/payment/new?customer=${id}" class="action-btn">
            <div class="action-title">تسديد</div>
            <div class="action-desc">تسجيل دفعة</div>
          </a>
        </div>

        <div class="section-title">الحركات (${transactions.length})</div>
        <div class="transactions-list">
          ${transactionsHtml}
        </div>
      </div>
    `;
  }).catch((err) => {
    console.error('خطأ في تحميل بيانات الزبون', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التحميل</div></div>';
  });
}
