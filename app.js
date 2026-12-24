let dbReady = false;

function initApp() {
  openDB()
    .then(() => {
      dbReady = true;
      router();
    })
    .catch((err) => {
      console.error('فشل فتح قاعدة البيانات', err);
      dbReady = false;
      router();
    });
}

function parseHash(hash) {
  const cleaned = hash.replace(/^#/, '');
  const parts = cleaned.split('?');
  const path = parts[0] || '/';
  const query = {};
  if (parts[1]) {
    parts[1].split('&').forEach((pair) => {
      if (!pair) return;
      const kv = pair.split('=');
      const k = kv[0];
      const v = kv[1] || '';
      if (k) query[decodeURIComponent(k)] = decodeURIComponent(v);
    });
  }
  return { path: path, query: query };
}

function router() {
  const hash = location.hash || '#/';
  const app = document.getElementById('app');
  if (!app) return;

  const parsed = parseHash(hash);
  const path = parsed.path;
  const query = parsed.query;

  updateActiveNav(path);

  if (path === '/' || path === '') {
    renderHome(app);
  } else if (path === '/customers') {
    renderCustomersScreen(app);
  } else if (path === '/customer/new') {
    renderCustomerForm(app, null);
  } else if (/^\/customer\/\d+$/.test(path)) {
    const id = path.split('/')[2];
    renderCustomerDetail(app, id);
  } else if (/^\/customer\/\d+\/edit$/.test(path)) {
    const id = path.split('/')[2];
    renderCustomerForm(app, id);
  } else if (path === '/invoice/new') {
    renderInvoiceForm(app, null, query.customer || null);
  } else if (/^\/invoice\/\d+\/edit$/.test(path)) {
    const id = path.split('/')[2];
    renderInvoiceForm(app, id, null);
  } else if (path === '/payment/new') {
    renderPaymentForm(app, query.customer || null);
  } else if (path === '/reports') {
    renderPlaceholder(app, 'التقارير', 'تقرير اليوم وكشوف الحساب PDF');
  } else {
    renderHome(app);
  }
}

function updateActiveNav(path) {
  document.querySelectorAll('.nav-item').forEach((el) => {
    const route = el.getAttribute('data-route');
    const cleanRoute = route ? route.replace(/^#/, '') : '';
    el.classList.toggle('active', cleanRoute === path);
  });
}

function renderHome(app) {
  app.innerHTML = `
    <div class="page">
      <div class="top-card">
        <div class="top-card-label">إجمالي الديون</div>
        <div class="top-card-value" id="home-total-balance">0</div>
        <div class="top-card-unit">ريال يمني</div>
      </div>

      <div class="stat-row">
        <div class="stat-box">
          <div class="stat-label">عدد الزبائن</div>
          <div class="stat-value" id="home-customers-count">0</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">عدد الفواتير</div>
          <div class="stat-value" id="home-invoices-count">0</div>
        </div>
      </div>

      <div class="section-title">إجراءات سريعة</div>

      <div class="actions-grid">
        <a href="#/invoice/new" class="action-btn primary">
          <div class="action-title">مشتريات جديدة</div>
          <div class="action-desc">تسجيل فاتورة</div>
        </a>
        <a href="#/payment/new" class="action-btn">
          <div class="action-title">تسديد</div>
          <div class="action-desc">دفعة من زبون</div>
        </a>
        <a href="#/customers" class="action-btn">
          <div class="action-title">الزبائن</div>
          <div class="action-desc">قائمة وبحث</div>
        </a>
        <a href="#/reports" class="action-btn">
          <div class="action-title">التقارير</div>
          <div class="action-desc">PDF إلى واتساب</div>
        </a>
      </div>
    </div>
  `;

  if (dbReady) loadHomeStats();
}

function loadHomeStats() {
  Promise.all([
    dbGetAll('customers'),
    dbGetAll('invoices'),
    dbGetAll('invoice_items'),
    dbGetAll('payments')
  ]).then(([customers, invoices, items, payments]) => {
    const stats = calcGlobalStats(customers, invoices, items, payments);
    const balEl = document.getElementById('home-total-balance');
    const custEl = document.getElementById('home-customers-count');
    const invEl = document.getElementById('home-invoices-count');
    if (balEl) balEl.textContent = formatNumber(stats.totalBalance);
    if (custEl) custEl.textContent = formatNumber(stats.customersCount);
    if (invEl) invEl.textContent = formatNumber(stats.invoicesCount);
  }).catch((err) => {
    console.error('خطأ في تحميل الإحصائيات', err);
  });
}

function renderPlaceholder(app, title, desc) {
  app.innerHTML = `
    <div class="page">
      <div class="placeholder">
        <div class="placeholder-icon">📋</div>
        <div class="placeholder-title">${title}</div>
        <div class="placeholder-desc">${desc}<br>قيد الإنشاء — المرحلة القادمة</div>
        <a href="#/" class="back-btn">العودة للرئيسية</a>
      </div>
    </div>
  `;
}

window.addEventListener('hashchange', router);
window.addEventListener('load', initApp);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js')
    .then(() => console.log('✓ Service Worker مسجل'))
    .catch((err) => console.log('✗ فشل تسجيل Service Worker', err));
}
