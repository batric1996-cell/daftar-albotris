# حالة مشروع بقالة البوتريس — ملف مرجعي

آخر تحديث: 2026-12-25

## نظرة عامة
- **الاسم:** بقالة البوتريس
- **النشاط:** دفتر ديون زبائن بقالة (اليمن) — بيع بالدين + تسديدات
- **العملة:** ريال يمني (أعداد صحيحة فقط)
- **اللغة:** العربية فقط — RTL
- **التقنية:** PWA (HTML/CSS/JS) + IndexedDB + Service Worker
- **الاستضافة:** GitHub Pages
- **يعمل دون إنترنت:** نعم
- **الثيم:** #0002f3 (أزرق ملكي) + أبيض + #f5f5ff / #e6e6ff
- **الخط:** Al-Mohanad Extra Bold — ملف: AL-Mohanad-Extra-Bold.ttf (L كبير)
- **التطوير:** من الهاتف فقط (متصفح GitHub + Acode سابقاً)

## الروابط
- المستودع: https://github.com/batric1996-cell/daftar-albotris
- التطبيق: https://batric1996-cell.github.io/daftar-albotris/
- Actions: https://github.com/batric1996-cell/daftar-albotris/actions
- ملاحظة: github.io محجوب بدون VPN أو DNS خاص (one.one.one.one). بعد التثبيت يعمل دون إنترنت.

## الملفات (18)
- index.html — الصفحة الوحيدة + CDN
- manifest.json — بيانات PWA + الأيقونات
- service-worker.js — الكاش + العمل دون إنترنت — الإصدار الحالي: daftar-v16
- base.css — الخط + المتغيرات + RTL
- layout.css — الترويسة + الشريط السفلي
- components.css — الأزرار + البطاقات
- report.css — تنسيقات التقارير
- db.js — IndexedDB + الجداول
- calc.js — دوال الحساب
- customers.js — الزبائن
- invoices.js — الفواتير + التعديل + void
- payments.js — التسديدات
- reports.js — التقرير اليومي + Web Share
- settings.js — رقم واتساب المالك
- app.js — الراوتر + الرئيسية
- AL-Mohanad-Extra-Bold.ttf — الخط
- icon-192.png, icon-512.png — الأيقونات

## قاعدة البيانات (daftar_albotris_db)
- customers: id, name, phone, created_at
- invoices: id, customer_id, invoice_date, created_at, updated_at, status (active/voided)
- invoice_items: id, invoice_id, item_name, quantity, unit_price, price, deleted
- payments: id, customer_id, amount, payment_date, note, created_at
- daily_reports: id, report_date, day_name_ar, sent_at, sent_at_full, report_month, edited, summary
- audit_logs: id, entity_type, entity_id, action, old_data, new_data, created_at (append-only)
- app_settings: key, value (whatsapp_number)

## قواعد ذهبية
- الرصيد لا يُخزَّن — يُحسب: الرصيد = مجموع الفواتير − مجموع التسديدات
- الحذف soft delete (علم deleted)
- الفاتورة الملغاة status = 'voided'
- audit_logs لا يُعدَّل ولا يُحذف
- منع تعديل فاتورة إذا نتج رصيد سالب
- منع تسديد أكبر من الرصيد

## ما يعمل الآن
- الرئيسية (5 بطاقات: مشتريات جديدة، تسديد، الزبائن، التقارير، الإعدادات)
- الزبائن — قائمة، بحث، إضافة، تعديل، ملف كامل مع سجل الحركات
- المشتريات — فاتورة بأصناف متعددة
- تعديل الفاتورة (soft delete items) + منع الرصيد السالب
- إلغاء الفاتورة (void)
- التسديدات (جزئي/كامل + منع تجاوز الرصيد)
- الإعدادات (رقم واتساب المالك)
- التقرير اليومي (تصميم احترافي + ألوان لكل عميل)
- زرّان في أعلى التقرير: 📄 حفظ PDF + 📤 إرسال إلى واتساب
- Web Share API (html2canvas + jsPDF → PDF → navigator.share)
- احتياطي: إذا فشل Web Share → تنزيل + رسالة
- تسجيل الإرسال في daily_reports + شارة خضراء
- CDN مخزّن في Service Worker v16 (يعمل دون إنترنت بعد أول تحميل)

## قرارات التقرير اليومي (نهائية)
- الهيدر: [ب] بقالة البوتريس | تقرير يومي + دفتر ديون الزبائن | [اليوم] [الوقت 12h]
- تم إلغاء «القلوعة البوتريس»
- صندوقان علويان متساويان: 🔴 ديون اليوم | 🟢 تسديدات اليوم
- حُذف: إجمالي الديون، مبيعات اليوم، رقم التقرير، عدد الزبائن النشطين، توقيع المسؤول
- إخفاء شرطي: رصيد سابق إذا 0، تسديد اليوم إذا 0
- يظهر فقط: من أخذ أو سدّد اليوم (الخيار ج + أ)
- لا يظهر: من لم يتحرك إطلاقاً
- يوم بلا حركة: يفتح + «لا توجد حركات» + صفر
- الترتيب: الأكثر مبيعاً اليوم أولاً (الخيار د)
- ترقيم كل بطاقة (1، 2، 3...)
- زبون له فاتورتان: بطاقة واحدة — فصل بالفواتير + ترتيب زمني
- الأسفل: مجموع فواتير اليوم ✓ + مجموع التسديدات ✓

## ألوان العملاء (10 — تكرر بالتناوب)
1. #0002f3 أزرق ملكي
2. #ea580c برتقالي محروق
3. #be185d وردي داكن
4. #7c3aed بنفسجي
5. #b45309 ذهبي داكن
6. #0891b2 سماوي
7. #831843 عنابي
8. #4c1d95 بنفسجي داكن
9. #0e7490 أزرق مخضر
10. #166534 أخضر داكن جداً
(الأخضر #16a34a محجوز للتسديد فقط)

## تنسيقات
- الوقت: 12 ساعة + ص/م (05:02 ص / 07:30 م)
- الخط كبير وواضح
- الصنف والسعر ملاصقان على نفس السطر
- الاسم الكبير/الرصيد عمودان
- اسم ملف PDF: «بقالة البوتريس - تقرير يومي - الجمعة 25 ديسمبر 2026 - 05-02 ص.pdf»

## في النقاش (قبل كتابة الكود)
1. فصل الفواتير أم دمج الأصناف داخل بطاقة الزبون؟ (اقتراح: فصل)
2. للزبون الذي جاء وسدّد: ترتيب زمني (فاتورة → تسديد → فاتورة) أم الفواتير أولاً ثم التسديدات؟ (اقتراح: زمني)
3. خط فاصل بين فاتورتين؟

## ما لم يُبنَ بعد
- التقرير الشهري (نقاش لم يبدأ)
- تقرير الزبون (كشف حساب) — نقاش لم يبدأ
- تحديث التقرير اليومي بالتصميم الجديد (قرارات النقاش لم تُطبَّق بعد)

## إجراء التحديث القياسي
1. عدّل الملف في GitHub (القلم ✏️ ← تحديد الكل ← لصق ← Commit)
2. ارفع رقم الكاش في service-worker.js: v16 → v17 → v18 ...
3. Commit
4. انتظر دقيقتين (Actions أخضر ✓)
5. VPN + إنترنت
6. افتح التطبيق → 10 ثوانٍ
7. أغلق تماماً من Recent Apps
8. افتحه مرة أخرى (كرر إذا لزم)
⚠️ لا تستخدم «مسح بيانات الموقع» — يمسح IndexedDB.

## CDN
- html2canvas: https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js
- jsPDF: https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js

## دوال مساعدة موجودة
- calc.js: formatNumber, escapeHtml, formatDateDisplay, getDayNameAr, getTodayISO
- calc.js: calcCustomerStats(id, invoices, items, payments)
- calc.js: calcGlobalStats(customers, invoices, items, payments)
- reports.js: formatTime12, generateReportPDF, sendReportToWhatsApp, printReportPDF

## ملاحظة مهمة
عند المستخدم بيانات حقيقية (زبائن + فواتير + تسديدات + أرصدة حقيقية) — لا تمسحها.
