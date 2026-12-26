// ============================
// نموذج الفاتورة (جديد / تعديل)
// ============================
let invoiceFormItems = [];

function renderInvoiceForm(app, invoiceId, preselectedCustomerId) {
  Promise.all([
    dbGetAll('customers'),
    invoiceId ? dbGet('invoices', parseInt(invoiceId)) : Promise.resolve(null),
    invoiceId ? dbGetAll('invoice_items') : Promise.resolve([])
  ]).then(([customers, invoice, allItems]) => {
    if (invoiceId && !invoice) {
      app.innerHTML = '<div class="page"><div class="empty-state">الفاتورة غير موجودة</div></div>';
      return;
    }

    const isEdit = !!invoice;
    const invoiceItems = isEdit
      ? allItems.filter((it) => it.invoice_id === invoice.id && !it.deleted)
      : [];

    invoiceFormItems = invoiceItems.map((it) => ({
      id: it.id,
      item_name: it.item_name,
      quantity: it.quantity !== undefined ? it.quantity : 1,
      unit_price: it.unit_price !== undefined ? it.unit_price : it.price
    }));

    if (invoiceFormItems.length === 0) {
      invoiceFormItems.push({ id: null, item_name: '', quantity: 1, unit_price: '' });
    }

    const selectedCustomer = isEdit
      ? String(invoice.customer_id)
      : (preselectedCustomerId ? String(preselectedCustomerId) : '');

    renderInvoiceFormContent(app, isEdit, invoice, customers, selectedCustomer);
  }).catch((err) => {
    console.error('خطأ في تحميل الفاتورة', err);
    app.innerHTML = '<div class="page"><div class="empty-state">حدث خطأ في التحميل</div></div>';
  });
}

function renderInvoiceFormContent(app, isEdit, invoice, customers, selectedCustomerId) {
  const title = isEdit ? 'تعديل فاتورة' : 'فاتورة جديدة';
  const dateValue = isEdit ? invoice.invoice_date : getTodayISO();

  let customerOptionsHtml = '';
  if (customers.length === 0) {
    customerOptionsHtml = '<option value="">لا يوجد زبائن — أضف زبوناً أولاً</option>';
  } else {
    customerOptionsHtml = '<option value="">اختر الزبون...</option>' + customers.map((c) =>
      '<option value="' + c.id + '"' + (String(c.id) === selectedCustomerId ? ' selected' : '') + '>' + escapeHtml(c.name) + '</option>'
    ).join('');
  }

  let cancelHref = '#/customers';
  if (isEdit && invoice) {
    cancelHref = '#/customer/' + invoice.customer_id;
  } else if (selectedCustomerId) {
    cancelHref = '#/customer/' + selectedCustomerId;
  }

  const voidBtnHtml = isEdit
    ? '<button class="btn btn-danger" id="btn-void-invoice" style="flex: 1;">حذف الفاتورة</button>'
    : '';

  app.innerHTML = `
    <style>
      /* نموذج الفاتورة — خط أكبر، أسود، عريض لسهولة الكتابة والقراءة */
      .invoice-form .input-field {
        font-size: 18px !important;
        font-weight: 700 !important;
        color: #000000 !important;
      }
      .invoice-form .form-label {
        font-size: 16px !important;
        font-weight: 700 !important;
        color: #000000 !important;
      }
      .invoice-form .invoice-item-label {
        font-size: 16px !important;
        font-weight: 700 !important;
        color: #000000 !important;
      }
      .invoice-form .invoice-item-number-field label,
      .invoice-form .invoice-item-total label {
        font-size: 14px !important;
        font-weight: 700 !important;
        color: #000000 !important;
      }
      .invoice-form .invoice-item-total-value {
        font-size: 18px !important;
        font-weight: 700 !important;
        color: #000000 !important;
      }
      .invoice-form .invoice-total-label {
        font-size: 16px !important;
        font-weight: 700 !important;
      }
      .invoice-form .invoice-total-value {
        font-weight: 700 !important;
      }
    </style>

    <div class="page">
      <div class="screen-header">
        <a href="${cancelHref}" class="btn-back">→ رجوع</a>
        <h2 class="screen-title">${title}</h2>
      </div>

      <div class="form-card invoice-form">
        <div class="form-group">
          <label class="form-label">الزبون *</label>
          <select id="invoice-customer" class="input-field" ${customers.length === 0 ? 'disabled' : ''}>
            ${customerOptionsHtml}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">التاريخ</label>
          <input type="date" id="invoice-date" class="input-field" value="${dateValue}">
        </div>

        <div class="form-group">
          <label class="form-label">الأصناف</label>
          <div id="invoice-items-list" class="invoice-items-list"></div>
          <button type="button" id="btn-add-item" class="btn btn-secondary" style="margin-top: 8px;">+ إضافة صنف</button>
        </div>

        <div class="invoice-total-box">
          <div class="invoice-total-label">إجمالي الفاتورة</div>
          <div class="invoice-total-value" id="invoice-total">0</div>
          <div class="invoice-total-unit">ريال يمني</div>
        </div>

        <div id="form-error" class="form-error" style="display:none;"></div>

        <div class="form-actions">
          <button class="btn btn-primary" id="btn-save-invoice" style="flex: 2;">حفظ الفاتورة</button>
          <a href="${cancelHref}" class="btn btn-secondary" style="flex: 1;">إلغاء</a>
        </div>
        ${voidBtnHtml}
      </div>
    </div>
  `;

  renderInvoiceItems();
  updateInvoiceTotal();

  document.getElementById('btn-add-item').addEventListener('click', () => {
    invoiceFormItems.push({ id: null, item_name: '', quantity: 1, unit_price: '' });
    renderInvoiceItems();
    updateInvoiceTotal();
  });

  document.getElementById('btn-save-invoice').addEventListener('click', () => {
    saveInvoice(isEdit, invoice);
  });

  if (isEdit) {
    const voidBtn = document.getElementById('btn-void-invoice');
    if (voidBtn) {
      voidBtn.addEventListener('click', () => {
        if (!confirm('هل أنت متأكد من حذف هذه الفاتورة؟')) return;
        voidInvoice(invoice);
      });
    }
  }
}

function renderInvoiceItems() {
  const listEl = document.getElementById('invoice-items-list');
  if (!listEl) return;

  listEl.innerHTML = invoiceFormItems.map((item, idx) => {
    const q = Number(item.quantity) || 0;
    const p = Number(item.unit_price) || 0;
    const rowTotal = q * p;
    return `
      <div class="invoice-item-row" data-index="${idx}">
        <div class="invoice-item-header">
          <span class="invoice-item-label">صنف ${idx + 1}</span>
          <button type="button" class="btn-delete-item" data-index="${idx}">× حذف</button>
        </div>
        <input type="text" class="input-field item-name" placeholder="اسم الصنف" value="${escapeHtml(item.item_name)}" data-index="${idx}" data-field="item_name" autocomplete="off">
        <div class="invoice-item-numbers">
          <div class="invoice-item-number-field">
            <label>الكمية</label>
            <input type="number" class="input-field" value="${item.quantity}" data-index="${idx}" data-field="quantity" min="1" inputmode="numeric">
          </div>
          <div class="invoice-item-number-field">
            <label>سعر الوحدة</label>
            <input type="number" class="input-field" value="${item.unit_price}" data-index="${idx}" data-field="unit_price" min="0" inputmode="numeric">
          </div>
          <div class="invoice-item-total">
            <label>الإجمالي</label>
            <div class="invoice-item-total-value">${formatNumber(rowTotal)}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('input').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.index);
      const field = e.target.dataset.field;
      if (!invoiceFormItems[idx]) return;

      if (field === 'item_name') {
        invoiceFormItems[idx].item_name = e.target.value;
      } else if (field === 'quantity') {
        invoiceFormItems[idx].quantity = e.target.value;
      } else if (field === 'unit_price') {
        invoiceFormItems[idx].unit_price = e.target.value;
      }

      const row = listEl.querySelector('.invoice-item-row[data-index="' + idx + '"]');
      if (row) {
        const q = Number(invoiceFormItems[idx].quantity) || 0;
        const p = Number(invoiceFormItems[idx].unit_price) || 0;
        const totalEl = row.querySelector('.invoice-item-total-value');
        if (totalEl) totalEl.textContent = formatNumber(q * p);
      }

      updateInvoiceTotal();
    });
  });

  listEl.querySelectorAll('.btn-delete-item').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.index);
      invoiceFormItems.splice(idx, 1);
      if (invoiceFormItems.length === 0) {
        invoiceFormItems.push({ id: null, item_name: '', quantity: 1, unit_price: '' });
      }
      renderInvoiceItems();
      updateInvoiceTotal();
    });
  });
}

function updateInvoiceTotal() {
  const totalEl = document.getElementById('invoice-total');
  if (!totalEl) return;
  const total = invoiceFormItems.reduce((sum, it) => {
    const q = Number(it.quantity) || 0;
    const p = Number(it.unit_price) || 0;
    return sum + q * p;
  }, 0);
  totalEl.textContent = formatNumber(total);
}

function saveInvoice(isEdit, invoice) {
  const customerEl = document.getElementById('invoice-customer');
  const dateEl = document.getElementById('invoice-date');
  const errorEl = document.getElementById('form-error');
  const btn = document.getElementById('btn-save-invoice');

  if (!customerEl || !errorEl || !btn) return;

  const customerId = parseInt(customerEl.value);
  if (!customerId) {
    errorEl.textContent = 'الرجاء اختيار الزبون';
    errorEl.style.display = 'block';
    return;
  }

  const invoiceDate = dateEl && dateEl.value ? dateEl.value : getTodayISO();

  const validItems = [];
  for (let i = 0; i < invoiceFormItems.length; i++) {
    const it = invoiceFormItems[i];
    const name = (it.item_name || '').trim();
    const qty = Math.round(Number(it.quantity) || 0);
    const price = Math.round(Number(it.unit_price) || 0);

    if (!name && !price) continue;
    if (!name) {
      errorEl.textContent = 'الرجاء إدخال اسم الصنف في السطر ' + (i + 1);
      errorEl.style.display = 'block';
      return;
    }
    if (qty <= 0) {
      errorEl.textContent = 'الكمية يجب أن تكون أكبر من صفر (صنف ' + (i + 1) + ')';
      errorEl.style.display = 'block';
      return;
    }
    if (price <= 0) {
      errorEl.textContent = 'سعر الوحدة يجب أن يكون أكبر من صفر (صنف ' + (i + 1) + ')';
      errorEl.style.display = 'block';
      return;
    }

    validItems.push({
      id: it.id,
      item_name: name,
      quantity: qty,
      unit_price: price,
      price: qty * price
    });
  }

  if (validItems.length === 0) {
    errorEl.textContent = 'الفاتورة يجب أن تحتوي على صنف واحد على الأقل';
    errorEl.style.display = 'block';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'جاري الحفظ...';
  errorEl.style.display = 'none';

  if (isEdit) {
    saveInvoiceEdit(invoice, customerId, invoiceDate, validItems, errorEl, btn);
  } else {
    saveInvoiceNew(customerId, invoiceDate, validItems, errorEl, btn);
  }
}

function saveInvoiceNew(customerId, invoiceDate, items, errorEl, btn) {
  const now = new Date().toISOString();
  const newInvoice = {
    customer_id: customerId,
    invoice_date: invoiceDate,
    created_at: now,
    updated_at: now,
    status: 'active'
  };

  dbAdd('invoices', newInvoice)
    .then((invoiceId) => {
      const ops = items.map((it) => dbAdd('invoice_items', {
        invoice_id: invoiceId,
        item_name: it.item_name,
        quantity: it.quantity,
        unit_price: it.unit_price,
        price: it.price,
        deleted: false
      }));
      return Promise.all(ops).then(() => invoiceId);
    })
    .then((invoiceId) => {
      const total = items.reduce((s, i) => s + i.price, 0);
      return logAudit('invoice', invoiceId, 'add', null, {
        customer_id: customerId,
        invoice_date: invoiceDate,
        items: items.map((it) => ({ name: it.item_name, qty: it.quantity, unit: it.unit_price, total: it.price })),
        total: total
      }).then(() => invoiceId);
    })
    .then(() => {
      location.hash = '#/customer/' + customerId;
    })
    .catch((err) => {
      console.error('خطأ في الحفظ', err);
      errorEl.textContent = 'حدث خطأ في الحفظ، حاول مرة أخرى';
      errorEl.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'حفظ الفاتورة';
    });
}

function saveInvoiceEdit(invoice, customerId, invoiceDate, validItems, errorEl, btn) {
  Promise.all([
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([invoices, allItems, payments]) => {
    const oldInvoiceItems = allItems.filter((it) => it.invoice_id === invoice.id && !it.deleted);
    const oldTotal = oldInvoiceItems.reduce((s, it) => s + (it.price || 0), 0);
    const newTotal = validItems.reduce((s, it) => s + it.price, 0);

    const customerPayments = payments.filter((p) => Number(p.customer_id) === customerId);
    const totalPaid = customerPayments.reduce((s, p) => s + (p.amount || 0), 0);

    const otherInvoices = invoices.filter((inv) =>
      Number(inv.customer_id) === customerId && inv.status !== 'voided' && inv.id !== invoice.id
    );
    const otherIds = otherInvoices.map((inv) => inv.id);
    const otherItems = allItems.filter((it) => otherIds.includes(it.invoice_id) && !it.deleted);
    const otherDebt = otherItems.reduce((s, it) => s + (it.price || 0), 0);

    const newBalance = (otherDebt + newTotal) - totalPaid;

    if (newBalance < 0) {
      errorEl.textContent = 'لا يمكن حفظ التعديل — سيصبح الرصيد سالباً (' + formatNumber(newBalance) + '). عدّل التسديدات أولاً.';
      errorEl.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'حفظ الفاتورة';
      return;
    }

    const now = new Date().toISOString();
    const updatedInvoice = Object.assign({}, invoice, {
      customer_id: customerId,
      invoice_date: invoiceDate,
      updated_at: now
    });

    const oldById = {};
    oldInvoiceItems.forEach((it) => { oldById[it.id] = it; });

    const keptIds = new Set();
    const toAdd = [];
    const toUpdate = [];

    validItems.forEach((it) => {
      if (it.id) {
        keptIds.add(it.id);
        toUpdate.push(it);
      } else {
        toAdd.push(it);
      }
    });

    const toDelete = oldInvoiceItems.filter((it) => !keptIds.has(it.id));

    dbPut('invoices', updatedInvoice)
      .then(() => {
        const ops = [];
        toAdd.forEach((it) => {
          ops.push(dbAdd('invoice_items', {
            invoice_id: invoice.id,
            item_name: it.item_name,
            quantity: it.quantity,
            unit_price: it.unit_price,
            price: it.price,
            deleted: false
          }));
        });
        toUpdate.forEach((it) => {
          const old = oldById[it.id];
          if (!old) return;
          ops.push(dbPut('invoice_items', Object.assign({}, old, {
            item_name: it.item_name,
            quantity: it.quantity,
            unit_price: it.unit_price,
            price: it.price
          })));
        });
        toDelete.forEach((it) => {
          ops.push(dbPut('invoice_items', Object.assign({}, it, { deleted: true })));
        });
        return Promise.all(ops);
      })
      .then(() => {
        return logAudit('invoice', invoice.id, 'edit',
          { total: oldTotal, items_count: oldInvoiceItems.length },
          {
            total: newTotal,
            items_count: validItems.length,
            added: toAdd.length,
            updated: toUpdate.length,
            deleted: toDelete.length
          }
        );
      })
      .then(() => {
        location.hash = '#/customer/' + customerId;
      })
      .catch((err) => {
        console.error('خطأ في الحفظ', err);
        errorEl.textContent = 'حدث خطأ في الحفظ، حاول مرة أخرى';
        errorEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'حفظ الفاتورة';
      });
  });
}

function voidInvoice(invoice) {
  Promise.all([
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([invoices, allItems, payments]) => {
    const customerId = Number(invoice.customer_id);
    const customerPayments = payments.filter((p) => Number(p.customer_id) === customerId);
    const totalPaid = customerPayments.reduce((s, p) => s + (p.amount || 0), 0);

    const otherInvoices = invoices.filter((inv) =>
      Number(inv.customer_id) === customerId && inv.status !== 'voided' && inv.id !== invoice.id
    );
    const otherIds = otherInvoices.map((inv) => inv.id);
    const otherItems = allItems.filter((it) => otherIds.includes(it.invoice_id) && !it.deleted);
    const otherDebt = otherItems.reduce((s, it) => s + (it.price || 0), 0);

    const newBalance = otherDebt - totalPaid;

    if (newBalance < 0) {
      alert('لا يمكن حذف الفاتورة — سيصبح الرصيد سالباً (' + formatNumber(newBalance) + '). عدّل التسديدات أولاً.');
      return;
    }

    const updated = Object.assign({}, invoice, {
      status: 'voided',
      updated_at: new Date().toISOString()
    });

    dbPut('invoices', updated)
      .then(() => logAudit('invoice', invoice.id, 'void', { status: 'active' }, { status: 'voided' }))
      .then(() => {
        location.hash = '#/customer/' + customerId;
      })
      .catch((err) => {
        console.error('خطأ', err);
        alert('حدث خطأ في الحذف');
      });
  });
}
