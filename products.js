// ============================
// الأصناف (كتالوج المنتجات)
// ============================

let productsScreenMode = 'list';
let productsScreenEditId = null;

function renderProductsScreen(app) {
  productsScreenMode = 'list';
  productsScreenEditId = null;
  renderProductsListScreen(app);
}

function renderProductsListScreen(app) {
  app.innerHTML = `
    <div class="page">
      <div class="screen-header">
        <h2 class="screen-title">الأصناف</h2>
        <button id="btn-new-product" class="btn btn-primary">+ صنف جديد</button>
      </div>
      <div class="search-box">
        <input type="text" id="search-products" class="input-field" placeholder="ابحث بالاسم أو الباركود..." autocomplete="off">
      </div>
      <div id="products-list" class="customers-list">
        <div class="empty-state">جاري التحميل...</div>
      </div>
    </div>
  `;

  document.getElementById('btn-new-product').addEventListener('click', () => {
    productsScreenMode = 'add';
    productsScreenEditId = null;
    renderProductFormContent(app, null);
  });

  const searchEl = document.getElementById('search-products');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => loadProductsList(e.target.value, app));
  }

  loadProductsList('', app);
}

function loadProductsList(searchTerm, app) {
  const listEl = document.getElementById('products-list');
  if (!listEl) return;

  dbGetAll('products').then((products) => {
    const term = (searchTerm || '').trim().toLowerCase();
    const filtered = products.filter((p) => {
      if (!term) return true;
      return (p.name || '').toLowerCase().includes(term) ||
             String(p.barcode || '').includes(term);
    });

    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📦</div>
          <div class="empty-title">${term ? 'لا نتائج مطابقة' : 'لا يوجد أصناف بعد'}</div>
          <div class="empty-desc">${term ? 'جرّب بحثاً آخر' : 'اضغط «صنف جديد» لإضافة أول صنف'}</div>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map((p) => {
      const barcodeTxt = p.barcode ? ('باركود: ' + escapeHtml(p.barcode)) : 'بدون باركود';
      return `
        <div class="customer-item product-item" data-id="${p.id}" style="cursor: pointer;">
          <div class="customer-item-info">
            <div class="customer-item-name">${escapeHtml(p.name)}</div>
            <div class="customer-item-phone">${barcodeTxt}</div>
          </div>
          <div class="customer-item-balance balance-owed">
            <div class="balance-value">${formatNumber(p.price)}</div>
            <div class="balance-label">ريال</div>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('.product-item').forEach((item) => {
      item.addEventListener('click', () => {
        const id = parseInt(item.dataset.id);
        dbGet('products', id).then((product) => {
          if (product) {
            productsScreenMode = 'edit';
            productsScreenEditId = id;
            renderProductFormContent(app, product);
          }
        });
      });
    });
  }).catch((err) => {
    console.error('خطأ في تحميل الأصناف', err);
    listEl.innerHTML = '<div class="empty-state">حدث خطأ في التحميل</div>';
  });
}

function renderProductFormContent(app, product) {
  const isEdit = product !== null;
  const title = isEdit ? 'تعديل صنف' : 'صنف جديد';
  const nameVal = isEdit ? escapeHtml(product.name) : '';
  const priceVal = isEdit ? String(product.price) : '';
  const barcodeVal = isEdit ? escapeHtml(product.barcode || '') : '';

  app.innerHTML = `
    <div class="page">
      <div class="screen-header">
        <a href="#/products" id="btn-back-products" class="btn-back">→ الأصناف</a>
        <h2 class="screen-title">${title}</h2>
      </div>

      <div class="form-card">
        <div class="form-group">
          <label class="form-label">اسم الصنف *</label>
          <input type="text" id="product-name" class="input-field" value="${nameVal}" placeholder="مثال: عسل يمني" autocomplete="off">
        </div>

        <div class="form-group">
          <label class="form-label">السعر (ريال) *</label>
          <input type="number" id="product-price" class="input-field" value="${priceVal}" placeholder="مثال: 25000" inputmode="numeric" min="1">
        </div>

        <div class="form-group">
          <label class="form-label">الباركود (اختياري)</label>
          <div id="product-scanner-slot"></div>
          <div style="display: flex; gap: 8px;">
            <input type="text" id="product-barcode" class="input-field" value="${barcodeVal}" placeholder="امسح أو اكتب الباركود" autocomplete="off" inputmode="numeric" style="flex: 1;">
            <button type="button" id="btn-scan-barcode" class="btn btn-primary" style="padding: 12px 18px; font-size: 18px;">📷</button>
          </div>
          <div style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">
            اتركه فارغاً للأصناف بدون باركود (خبز، روتي...)
          </div>
        </div>

        <div id="form-error" class="form-error" style="display:none;"></div>

        <div class="form-actions">
          <button class="btn btn-primary" id="btn-save-product" style="flex: 2;">حفظ</button>
          <a href="#/products" id="btn-cancel-product" class="btn btn-secondary" style="flex: 1;">إلغاء</a>
        </div>

        ${isEdit ? '<button class="btn btn-danger" id="btn-delete-product" style="width: 100%;">حذف الصنف</button>' : ''}
      </div>
    </div>
  `;

  const goList = (e) => {
    if (e) e.preventDefault();
    productsScreenMode = 'list';
    productsScreenEditId = null;
    renderProductsListScreen(app);
  };

  document.getElementById('btn-back-products').addEventListener('click', goList);
  document.getElementById('btn-cancel-product').addEventListener('click', goList);

  const scanBtn = document.getElementById('btn-scan-barcode');
  if (scanBtn) {
    scanBtn.addEventListener('click', () => {
      if (typeof openEmbeddedScanner === 'function') {
        openEmbeddedScanner('product-scanner-slot', (code) => {
          const bcEl = document.getElementById('product-barcode');
          if (bcEl) bcEl.value = code;
          setTimeout(() => { try { closeEmbeddedScanner(); } catch (e) {} }, 100);
          return 'close';
        }, { hideBtn: 'btn-scan-barcode' });
      }
    });
  }

  document.getElementById('btn-save-product').addEventListener('click', () => {
    saveProduct(isEdit, product, app);
  });

  if (isEdit) {
    const delBtn = document.getElementById('btn-delete-product');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        if (!confirm('هل أنت متأكد من حذف «' + product.name + '» نهائياً؟')) return;
        deleteProduct(product, app);
      });
    }
  }
}

function saveProduct(isEdit, product, app) {
  const nameEl = document.getElementById('product-name');
  const priceEl = document.getElementById('product-price');
  const barcodeEl = document.getElementById('product-barcode');
  const errorEl = document.getElementById('form-error');
  const btn = document.getElementById('btn-save-product');

  if (!nameEl || !priceEl || !errorEl || !btn) return;

  const name = nameEl.value.trim();
  const price = Math.round(Number(priceEl.value) || 0);
  const barcode = (barcodeEl ? barcodeEl.value.trim() : '');

  if (!name) {
    errorEl.textContent = 'الرجاء إدخال اسم الصنف';
    errorEl.style.display = 'block';
    return;
  }
  if (price <= 0) {
    errorEl.textContent = 'السعر يجب أن يكون أكبر من صفر';
    errorEl.style.display = 'block';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'جاري الحفظ...';
  errorEl.style.display = 'none';

  const checkPromise = barcode
    ? dbGetAll('products').then((all) => {
        const duplicate = all.find((p) => p.barcode === barcode && (!isEdit || p.id !== product.id));
        if (duplicate) throw new Error('DUPLICATE_BARCODE');
      })
    : Promise.resolve();

  checkPromise.then(() => {
    const now = new Date().toISOString();

    if (isEdit) {
      const updated = Object.assign({}, product, {
        name: name,
        price: price,
        barcode: barcode,
        updated_at: now
      });
      return dbPut('products', updated)
        .then(() => logAudit('product', product.id, 'edit',
          { name: product.name, price: product.price, barcode: product.barcode },
          { name: name, price: price, barcode: barcode }
        ))
        .then(() => {
          if (typeof invalidateInvoiceProductsCache === 'function') invalidateInvoiceProductsCache();
          productsScreenMode = 'list';
          productsScreenEditId = null;
          renderProductsListScreen(app);
        });
    } else {
      const newProduct = {
        name: name,
        price: price,
        barcode: barcode,
        created_at: now,
        updated_at: now
      };
      return dbAdd('products', newProduct)
        .then((id) => logAudit('product', id, 'add', null, newProduct))
        .then(() => {
          if (typeof invalidateInvoiceProductsCache === 'function') invalidateInvoiceProductsCache();
          productsScreenMode = 'list';
          productsScreenEditId = null;
          renderProductsListScreen(app);
        });
    }
  }).catch((err) => {
    if (err && err.message === 'DUPLICATE_BARCODE') {
      errorEl.textContent = 'هذا الباركود مسجل لصنف آخر';
    } else {
      console.error('خطأ في الحفظ', err);
      errorEl.textContent = 'حدث خطأ في الحفظ، حاول مرة أخرى';
    }
    errorEl.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'حفظ';
  });
}

function deleteProduct(product, app) {
  dbDelete('products', product.id)
    .then(() => logAudit('product', product.id, 'delete',
      { name: product.name, price: product.price, barcode: product.barcode }, null
    ))
    .then(() => {
      if (typeof invalidateInvoiceProductsCache === 'function') invalidateInvoiceProductsCache();
      productsScreenMode = 'list';
      productsScreenEditId = null;
      renderProductsListScreen(app);
    })
    .catch((err) => {
      console.error('خطأ في الحذف', err);
      alert('حدث خطأ في الحذف');
    });
}

// ============================
// دوال مساعدة (للمسح والاقتراحات في الفواتير)
// ============================
function findProductByBarcode(barcode) {
  return dbGetAll('products').then((products) => {
    return products.find((p) => p.barcode === barcode) || null;
  });
}

function addProductQuick(barcode, name, price) {
  const now = new Date().toISOString();
  return dbAdd('products', {
    barcode: barcode,
    name: name,
    price: price,
    created_at: now,
    updated_at: now
  }).then((id) => {
    if (typeof invalidateInvoiceProductsCache === 'function') invalidateInvoiceProductsCache();
    return id;
  });
}
