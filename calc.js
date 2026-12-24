// محرك الحسابات — دوال نقية لا تلمس قاعدة البيانات

function formatNumber(n) {
  const num = Math.round(Number(n) || 0);
  return num.toLocaleString('en-US');
}

// إجمالي فاتورة من أصنافها (يتجاهل المحذوف)
function calcInvoiceTotal(items) {
  return (items || []).reduce((sum, item) => {
    if (item && item.deleted) return sum;
    return sum + (Math.round(Number(item.price)) || 0);
  }, 0);
}

// ملخص زبون واحد من الحركات
function calcCustomerStats(customerId, invoices, items, payments) {
  const activeInvoices = (invoices || []).filter(
    (inv) => inv.customer_id === customerId && inv.status !== 'voided'
  );
  const activeInvoiceIds = new Set(activeInvoices.map((inv) => inv.id));

  const customerItems = (items || []).filter(
    (it) => activeInvoiceIds.has(it.invoice_id) && !it.deleted
  );

  const totalDebt = customerItems.reduce(
    (sum, it) => sum + (Math.round(Number(it.price)) || 0),
    0
  );

  const customerPayments = (payments || []).filter(
    (p) => p.customer_id === customerId
  );

  const totalPaid = customerPayments.reduce(
    (sum, p) => sum + (Math.round(Number(p.amount)) || 0),
    0
  );

  const balance = totalDebt - totalPaid;

  return {
    totalDebt: totalDebt,
    totalPaid: totalPaid,
    balance: balance,
    invoicesCount: activeInvoices.length,
    paymentsCount: customerPayments.length
  };
}

// إجماليات عامة للتطبيق كله
function calcGlobalStats(customers, invoices, items, payments) {
  const activeInvoices = (invoices || []).filter((inv) => inv.status !== 'voided');
  const activeInvoiceIds = new Set(activeInvoices.map((inv) => inv.id));
  const activeItems = (items || []).filter(
    (it) => activeInvoiceIds.has(it.invoice_id) && !it.deleted
  );

  const totalDebt = activeItems.reduce(
    (sum, it) => sum + (Math.round(Number(it.price)) || 0),
    0
  );
  const totalPaid = (payments || []).reduce(
    (sum, p) => sum + (Math.round(Number(p.amount)) || 0),
    0
  );
  const totalBalance = totalDebt - totalPaid;

  return {
    totalDebt: totalDebt,
    totalPaid: totalPaid,
    totalBalance: totalBalance,
    customersCount: (customers || []).length,
    invoicesCount: activeInvoices.length,
    paymentsCount: (payments || []).length
  };
}

// التحقق من المدخلات
function isValidCustomerName(name) {
  return typeof name === 'string' && name.trim().length > 0;
}

function isValidPositiveAmount(amount) {
  const n = Number(amount);
  return Number.isFinite(n) && Math.round(n) > 0;
}

function canPayAmount(amount, currentBalance) {
  if (!isValidPositiveAmount(amount)) return false;
  return Math.round(Number(amount)) <= Math.round(Number(currentBalance) || 0);
}

// التاريخ واليوم بالعربية
function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function getDayNameAr(dateObj) {
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const d = dateObj || new Date();
  return days[d.getDay()];
}
