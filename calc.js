// محرك الحسابات — دوال نقية لا تلمس قاعدة البيانات

function formatNumber(n) {
  const num = Math.round(Number(n) || 0);
  return num.toLocaleString('en-US');
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function calcInvoiceTotal(items) {
  return (items || []).reduce((sum, item) => {
    if (item && item.deleted) return sum;
    return sum + (Math.round(Number(item.price)) || 0);
  }, 0);
}

function calcCustomerStats(customerId, invoices, items, payments) {
  const cid = Number(customerId);
  const activeInvoices = (invoices || []).filter(
    (inv) => Number(inv.customer_id) === cid && inv.status !== 'voided'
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
    (p) => Number(p.customer_id) === cid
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

function formatDateDisplay(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return String(isoDate);
  const y = parseInt(parts[0]);
  const m = parseInt(parts[1]);
  const d = parseInt(parts[2]);
  const dateObj = new Date(y, m - 1, d);
  const dayName = getDayNameAr(dateObj);
  const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return dayName + ' ' + d + ' ' + months[m - 1] + ' ' + y;
}
