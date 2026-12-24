function renderSettingsScreen(app) {
  app.innerHTML = '<div class="page"><div class="empty-state">جاري التحميل...</div></div>';
  getSetting('whatsapp_number', '').then((num) => {
    app.innerHTML = `
      <div class="page">
        <div class="screen-header">
          <a href="#/" class="btn-back">→ الرئيسية</a>
          <h2 class="screen-title">رقم واتساب</h2>
        </div>

        <div class="settings-big-card">
          <div class="settings-icon">📱</div>
          <div class="settings-title">رقم واتساب البقالة</div>
          <div class="settings-desc">هذا الرقم ستُرسل إليه التقارير اليومية</div>

          <div class="settings-number-display ${num ? '' : 'empty'}" id="current-num-display">
            ${num ? escapeHtml(num) : 'لم يُحدَّد رقم بعد'}
          </div>

          <button class="btn btn-primary settings-edit-btn" id="btn-edit-num">
            ✏️ ${num ? 'تغيير الرقم' : 'إضافة رقم'}
          </button>
        </div>

        <div class="form-card" id="num-form-card" style="display:none;">
          <div class="form-group">
            <label class="form-label">أدخل الرقم الجديد</label>
            <input type="tel" id="set-whatsapp" class="input-field" value="${escapeHtml(num)}" placeholder="مثال: 967777123456" inputmode="numeric" autocomplete="off">
            <div style="font-size:12px;color:#64748b;margin-top:6px;line-height:1.5;">
              الرقم بصيغة دولية بدون + — ابدأ بمفتاح الدولة (مثلاً 967 لليمن، 966 للسعودية...)
            </div>
          </div>
          <div id="form-error" class="form-error" style="display:none;"></div>
          <div class="form-actions">
            <button class="btn btn-primary" id="btn-save-settings" style="flex:2;">💾 حفظ الرقم</button>
            <button class="btn btn-secondary" id="btn-cancel-settings" style="flex:1;">إلغاء</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-edit-num').addEventListener('click', () => {
      document.getElementById('num-form-card').style.display = 'flex';
      document.getElementById('current-num-display').style.display = 'none';
      document.getElementById('btn-edit-num').style.display = 'none';
      setTimeout(() => { document.getElementById('set-whatsapp').focus(); }, 100);
    });

    document.getElementById('btn-cancel-settings').addEventListener('click', () => {
      renderSettingsScreen(app);
    });

    document.getElementById('btn-save-settings').addEventListener('click', () => {
      const inp = document.getElementById('set-whatsapp');
      const errEl = document.getElementById('form-error');
      const btn = document.getElementById('btn-save-settings');
      const v = (inp.value || '').trim().replace(/[^\d]/g, '');

      if (!v) {
        errEl.textContent = 'الرجاء إدخال الرقم';
        errEl.style.display = 'block';
        return;
      }
      if (!/^\d{7,15}$/.test(v)) {
        errEl.textContent = 'الرقم غير صحيح — يجب أن يكون من 7 إلى 15 رقماً';
        errEl.style.display = 'block';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'جاري الحفظ...';

      setSetting('whatsapp_number', v).then(() => {
        btn.textContent = '✓ تم الحفظ';
        setTimeout(() => { location.hash = '#/'; }, 900);
      }).catch(() => {
        errEl.textContent = 'حدث خطأ في الحفظ';
        errEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = '💾 حفظ الرقم';
      });
    });
  });
}
