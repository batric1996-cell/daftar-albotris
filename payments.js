function renderPaymentForm(app, preselectedCustomerId) {
  dbGetAll('customers').then((customers) => {
    if (customers.length === 0) {
      app.innerHTML = `
        <div class="page">
          <div class="screen-header">
            <a href="#/customers" class="btn-back">→ الزبائن</a>
            <h2 class="screen-title">تسديد</h2>
          </div>
          <div class="empty-state">
            <div class="empty-icon">👤</div>
            <div class="empty-title">لا يوجد زبائن بعد</div>
            <div class="empty-desc">أضف زبوناً أولاً من شاشة الزبائن</div>
          </div>
        </div>
      `;
      return;
    }

    const selectedCustomerId = preselectedCustomerId ? String(preselectedCustomerId) : '';
    const customerOptions = customers.map((c) =>
      '<option value="' + c.id + '"' + (String(c.id) === selectedCustomerId ? ' selected' : '') + '>' + escapeHtml(c.name) + '</option>'
    ).join('');

    const cancelHref = selectedCustomerId ? ('#/customer/' + selectedCustomerId) : '#/customers';

    app.innerHTML = `
      <div class="page">
        <div class="screen-header">
          <a href="${cancelHref}" class="btn-back">→ رجوع</a>
          <h2 class="screen-title">تسديد</h2>
        </div>

        <div class="form-card">
          <div class="form-group">
            <label class="form-label">الزبون *</label>
            <select id="payment-customer" class="input-field">
              <option value="">اختر الزبون...</option>
              ${customerOptions}
            </select>
          </div>

          <div id="payment-balance-info" class="payment-balance-info" style="display:none;">
            <div class="payment-balance-label">الرصيد المتبقي على الزبون</div>
            <div class="payment-balance-value" id="payment-current-balance">0</div>
            <div class="payment-balance-unit">ريال يمني</div>
          </div>

          <div class="form-group">
            <label class="form-label">التاريخ</label>
            <input type="date" id="payment-date" class="input-field" value="${getTodayISO()}">
          </div>

          <div class="form-group">
            <label class="form-label">المبلغ *</label>
            <input type="number" id="payment-amount" class="input-field" placeholder="مثال: 1000" min="0" inputmode="numeric">
          </div>

          <div class="form-group">
            <label class="form-label">ملاحظة (اختياري)</label>
            <input type="text" id="payment-note" class="input-field" placeholder="مثال: دفعة أولى" autocomplete="off">
          </div>

          <div id="form-error" class="form-error" style="display:none;"></div>

          <div class="form-actions">
            <button class="btn btn-primary" id="btn-save-payment" style="flex: 2;">تسجيل التسديد</button>
            <a href="${cancelHref}" class="btn btn-secondary" style="flex: 1;">إلغاء</a>
          </div>
        </div>
      </div>
    `;

    const customerEl = document.getElementById('payment-customer');
    customerEl.addEventListener('change', () => {
      loadCustomerBalanceForPayment(parseInt(customerEl.value));
    });

    if (selectedCustomerId) {
      loadCustomerBalanceForPayment(parseInt(selectedCustomerId));
    }

    document.getElementById('btn-save-payment').addEventListener('click', savePayment);
  }).catch((err) => {
    console.error('خطأ في تحميل الزبائن', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التحميل</div></div>';
  });
}

function loadCustomerBalanceForPayment(customerId) {
  const infoBox = document.getElementById('payment-balance-info');
  const balanceEl = document.getElementById('payment-current-balance');
  if (!infoBox || !balanceEl) return;

  if (!customerId) {
    infoBox.style.display = 'none';
    return;
  }

  Promise.all([
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([invoices, items, payments]) => {
    const stats = calcCustomerStats(customerId, invoices, items, payments);
    balanceEl.textContent = formatNumber(stats.balance) + ' ريال';
    infoBox.style.display = 'block';
  });
}

function savePayment() {
  const customerEl = document.getElementById('payment-customer');
  const dateEl = document.getElementById('payment-date');
  const amountEl = document.getElementById('payment-amount');
  const noteEl = document.getElementById('payment-note');
  const errorEl = document.getElementById('form-error');
  const btn = document.getElementById('btn-save-payment');

  if (!customerEl || !amountEl || !errorEl || !btn) return;

  const customerId = parseInt(customerEl.value);
  const amount = Math.round(Number(amountEl.value) || 0);
  const note = (noteEl ? noteEl.value.trim() : '');
  const paymentDate = dateEl && dateEl.value ? dateEl.value : getTodayISO();

  if (!customerId) {
    errorEl.textContent = 'الرجاء اختيار الزبون';
    errorEl.style.display = 'block';
    return;
  }

  if (amount <= 0) {
    errorEl.textContent = 'المبلغ يجب أن يكون أكبر من صفر';
    errorEl.style.display = 'block';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'جاري الحفظ...';
  errorEl.style.display = 'none';

  Promise.all([
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([invoices, items, payments]) => {
    const stats = calcCustomerStats(customerId, invoices, items, payments);

    if (amount > stats.balance) {
      errorEl.textContent = 'المبلغ أكبر من الرصيد المتبقي (' + formatNumber(stats.balance) + ' ريال)';
      errorEl.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'تسجيل التسديد';
      return;
    }

    const newPayment = {
      customer_id: customerId,
      amount: amount,
      payment_date: paymentDate,
      note: note,
      created_at: new Date().toISOString()
    };

    return dbAdd('payments', newPayment)
      .then((id) => logAudit('payment', id, 'add', null, newPayment).then(() => id))
      .then(() => {
        location.hash = '#/customer/' + customerId;
      })
      .catch((err) => {
        console.error('خطأ في الحفظ', err);
        errorEl.textContent = 'حدث خطأ في الحفظ، حاول مرة أخرى';
        errorEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'تسجيل التسديد';
      });
  });
}
