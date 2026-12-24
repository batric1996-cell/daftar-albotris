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

function router() {
  const hash = location.hash || '#/';
  const app = document.getElementById('app');
  if (!app) return;

  updateActiveNav(hash);

  if (hash === '#/' || hash === '') {
    renderHome(app);
  } else if (hash === '#/customers') {
    renderPlaceholder(app, 'الزبائن', 'قائمة الزبائن والبحث والإضافة');
  } else if (hash === '#/invoice/new') {
    renderPlaceholder(app, 'مشتريات جديدة', 'تسجيل فاتورة بأصناف متعددة');
  } else if (hash === '#/payment/new') {
    renderPlaceholder(app, 'تسديد', 'تسجيل دفعة من زبون');
  } else if (hash === '#/reports') {
    renderPlaceholder(app, 'التقارير', 'تقرير اليوم وكشوف الحساب PDF');
  } else {
    renderHome(app);
  }
}

function updateActiveNav(hash) {
  document.querySelectorAll('.nav-item').forEach((el) => {
    const route = el.getAttribute('data-route');
    el.classList.toggle('active', route === hash);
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

      <div class="section-title">فحص قاعدة البيانات</div>
      <div class="placeholder" style="padding: 20px; margin-top: 0;">
        <div class="placeholder-desc" id="db-test-info">اضغط الزر لاختبار الحفظ الدائم</div>
        <button id="db-test-btn" class="back-btn" style="border: none;">اختبار الحفظ</button>
      </div>
    </div>
  `;

  if (dbReady) {
    loadHomeStats();
    loadDbTestCounter();
    const btn = document.getElementById('db-test-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        getSetting('test_counter', 0).then((val) => {
          const next = (Number(val) || 0) + 1;
          return setSetting('test_counter', next).then(() => {
            loadDbTestCounter();
          });
        });
      });
    }
  }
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

function loadDbTestCounter() {
  getSetting('test_counter', 0).then((val) => {
    const info = document.getElementById('db-test-info');
    if (info) {
      info.textContent = 'عدد مرات الاختبار المحفوظة: ' + formatNumber(val);
    }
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
