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
        app.innerHTML = `<div class="page"><div class="empty-state">الزبون غير موجود</div></div>`;
        return;
      }
      renderCustomerFormContent(app, customer);
    }).catch(() => {
      app.innerHTML = `<div class="page"><div class="empty-state">حدث خطأ في التحميل</div></div>`;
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

  app.innerHTML = `
    <div class="page">
      <div class="screen-header">
        <a href="#/customers" class="btn-back">→ الزبائن</a>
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
          <a href="#/customers" class="btn btn-secondary" style="flex: 1;">إلغاء</a>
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
      const updated = { ...customer, name: name, phone: phone };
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
    app.innerHTML = `<div class="page"><div class="empty-state">معرّف غير صالح</div></div>`;
    return;
  }

  Promise.all([
    dbGet('customers', id),
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([customer, invoices, items, payments]) => {
    if (!customer) {
      app.innerHTML = `<div class="page"><div class="empty-state">الزبون غير موجود</div></div>`;
      return;
    }

    const stats = calcCustomerStats(id, invoices, items, payments);
    const bal = stats.balance;
    const balDisplay = bal >= 0 ? formatNumber(bal) : formatNumber(Math.abs(bal));
    const balLabel = bal < 0 ? 'دفعة زائدة' : 'ريال يمني';

    app.innerHTML = `
      <div class="page">
        <div class="screen-header">
          <a href="#/customers" class="btn-back">→ الزبائن</a>
          <a href="#/customer/${id}/edit" class="btn btn-secondary btn-small">تعديل</a>
        </div>

        <div class="detail-header-card">
          <div class="detail-name">${escapeHtml(customer.name)}</div>
          <div class="detail-phone">${escapeHtml(customer.phone || 'بدون رقم هاتف')}</div>
        </div>

        <div class="detail-stats-grid">
          <div class="detail-stat-box">
            <div class="detail-stat-label">إجمالي الديون</div>
            <div class="detail-stat-value">${formatNumber(stats.totalDebt)}</div>
            <div class="detail-stat-unit">ريال</div>
          </div>
          <div class="detail-stat-box">
            <div class="detail-stat-label">إجمالي التسديدات</div>
            <div class="detail-stat-value">${formatNumber(stats.totalPaid)}</div>
            <div class="detail-stat-unit">ريال</div>
          </div>
        </div>

        <div class="detail-balance-card">
          <div class="detail-balance-label">الرصيد المتبقي</div>
          <div class="detail-balance-value">${balDisplay}</div>
          <div class="detail-balance-unit">${balLabel}</div>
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

        <div class="section-title">الحركات</div>
        <div class="placeholder" style="padding: 20px; margin-top: 0;">
          <div class="placeholder-desc">
            عدد الفواتير: ${stats.invoicesCount}<br>
            عدد التسديدات: ${stats.paymentsCount}<br>
            <br>
            التفاصيل الكاملة ستظهر في المرحلة القادمة
          </div>
        </div>
      </div>
    `;
  }).catch((err) => {
    console.error('خطأ في تحميل بيانات الزبون', err);
    app.innerHTML = `<div class="page"><div class="empty-state">حدث خطأ في التحميل</div></div>`;
  });
}
