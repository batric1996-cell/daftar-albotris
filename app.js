let dbReady = false;

function initApp() {
  openDB()
    .then(() => { dbReady = true; router(); })
    .catch((err) => { console.error('فشل فتح قاعدة البيانات', err); dbReady = false; router(); });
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

  if (path === '/' || path === '') renderHome(app);
  else if (path === '/customers') renderCustomersScreen(app);
  else if (path === '/customer/new') renderCustomerForm(app, null);
  else if (/^\/customer\/\d+$/.test(path)) renderCustomerDetail(app, path.split('/')[2]);
  else if (/^\/customer\/\d+\/edit$/.test(path)) renderCustomerForm(app, path.split('/')[2]);
  else if (path === '/invoice/new') renderInvoiceForm(app, null, query.customer || null);
  else if (/^\/invoice\/\d+\/edit$/.test(path)) renderInvoiceForm(app, path.split('/')[2], null);
  else if (path === '/payment/new') renderPaymentForm(app, query.customer || null);
  else if (path === '/reports') renderReportsScreen(app);
  else if (path === '/reports/daily') {
    if (query.date) renderDailyReportWithDate(app, query.date);
    else renderDailyReportScreen(app);
  }
  else if (path === '/reports/monthly') renderMonthlyReportScreen(app, query.month || null);
  else if (path === '/reports/statement') renderCustomerStatementScreen(app, query);
  else if (path === '/settings') renderSettingsScreen(app);
  else if (path === '/products') renderProductsScreen(app);
  else renderHome(app);
}

function updateActiveNav(path) {
  document.querySelectorAll('.nav-item').forEach((el) => {
    const route = el.getAttribute('data-route');
    const cleanRoute = route ? route.replace(/^#/, '') : '';
    let active = (cleanRoute === path);
    if (cleanRoute === '/customers' && path.startsWith('/customer/')) active = true;
    if (cleanRoute === '/reports' && path.startsWith('/reports')) active = true;
    el.classList.toggle('active', active);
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
        <div class="stat-box"><div class="stat-label">عدد الزبائن</div><div class="stat-value" id="home-customers-count">0</div></div>
        <div class="stat-box"><div class="stat-label">عدد الفواتير</div><div class="stat-value" id="home-invoices-count">0</div></div>
      </div>
      <div class="section-title">إجراءات سريعة</div>
      <div class="actions-grid">
        <a href="#/invoice/new" class="action-btn primary"><div class="action-title">مشتريات جديدة</div><div class="action-desc">تسجيل فاتورة</div></a>
        <a href="#/payment/new" class="action-btn"><div class="action-title">تسديد</div><div class="action-desc">دفعة من زبون</div></a>
        <a href="#/customers" class="action-btn"><div class="action-title">الزبائن</div><div class="action-desc">قائمة وبحث</div></a>
        <a href="#/products" class="action-btn"><div class="action-title">الأصناف</div><div class="action-desc">كتالوج المنتجات</div></a>
        <a href="#/reports" class="action-btn"><div class="action-title">التقارير</div><div class="action-desc">PDF إلى واتساب</div></a>
        <a href="#/settings" class="action-btn"><div class="action-title">الإعدادات</div><div class="action-desc">رقم واتساب</div></a>
      </div>
    </div>`;
  if (dbReady) loadHomeStats();
}

function loadHomeStats() {
  Promise.all([dbGetAll('customers'), dbGetAll('invoices'), dbGetAll('invoice_items'), dbGetAll('payments')])
    .then(([customers, invoices, items, payments]) => {
      const stats = calcGlobalStats(customers, invoices, items, payments);
      const balEl = document.getElementById('home-total-balance');
      const custEl = document.getElementById('home-customers-count');
      const invEl = document.getElementById('home-invoices-count');
      if (balEl) balEl.textContent = formatNumber(stats.totalBalance);
      if (custEl) custEl.textContent = formatNumber(stats.customersCount);
      if (invEl) invEl.textContent = formatNumber(stats.invoicesCount);
    }).catch((err) => console.error('خطأ إحصائيات', err));
}

window.addEventListener('hashchange', router);
window.addEventListener('load', initApp);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' })
    .then((reg) => { reg.update(); })
    .catch(() => {});
}
