// ماسح الباركود المدمج (V35)

let emb = {
  active: false, slot: null, stream: null, video: null, track: null,
  detector: null, canvas: null, ctx: null, running: false, busy: false,
  processing: false, lastCode: null, pendingCode: null, pendingCount: 0,
  pendingAt: 0, onScan: null, hideBtn: null,
  focusMin: null, focusMax: null, focusDistance: null
};

function isBarcodeSupported() {
  return ('BarcodeDetector' in window) && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
}

async function openEmbeddedScanner(slotId, onScan, options) {
  if (emb.active) return;
  const slot = document.getElementById(slotId);
  if (!slot) return;
  if (!isBarcodeSupported()) { alert('المسح غير مدعوم'); return; }

  emb.active = true; emb.slot = slot; emb.onScan = onScan;
  emb.lastCode = null; emb.pendingCode = null; emb.pendingCount = 0;
  emb.pendingAt = 0; emb.busy = false; emb.processing = false;

  if (options && options.hideBtn) {
    const btn = document.getElementById(options.hideBtn);
    if (btn) btn.style.display = 'none';
    emb.hideBtn = options.hideBtn;
  }

  slot.innerHTML = `
    <div class="es-wrap">
      <video class="es-video" playsinline muted autoplay></video>
      <div class="es-frame"></div>
      <div class="es-hint">وجّه الباركود داخل الإطار</div>
      <div class="es-controls">
        <button type="button" class="es-btn" id="es-btn-focus">⚙️</button>
        <button type="button" class="es-btn" id="es-btn-close">✕</button>
      </div>
      <button type="button" class="es-native-btn" id="es-native-btn">📱 كاميرا الهاتف (أوضح)</button>
    </div>
    <style>
      .es-wrap { position: relative; width: 100%; height: 240px; background: #000; border-radius: 12px; overflow: hidden; margin-bottom: 10px; }
      .es-video { width: 100%; height: 100%; object-fit: cover; display: block; }
      .es-frame { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 72%; height: 55%; border: 2px solid #00e676; border-radius: 8px; pointer-events: none; }
      .es-hint { position: absolute; top: 8px; left: 8px; background: rgba(0,0,0,0.6); color: #fff; padding: 4px 10px; border-radius: 12px; font-size: 11px; font-weight: 700; }
      .es-controls { position: absolute; top: 8px; right: 8px; display: flex; gap: 6px; }
      .es-btn { width: 34px; height: 34px; border-radius: 50%; background: rgba(0,0,0,0.6); color: #fff; border: none; font-size: 14px; cursor: pointer; }
      .es-native-btn { position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%); background: rgba(22,163,74,0.95); color: #fff; border: none; padding: 8px 16px; border-radius: 20px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; font-family: inherit; }
    </style>
  `;

  emb.video = slot.querySelector('.es-video');

  try {
    emb.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    emb.track = emb.stream.getVideoTracks()[0];
    emb.video.srcObject = emb.stream;
    try { await emb.video.play(); } catch (e) {}

    try {
      const caps = emb.track.getCapabilities ? emb.track.getCapabilities() : {};
      if (caps.focusDistance) {
        emb.focusMin = caps.focusDistance.min;
        emb.focusMax = caps.focusDistance.max;
        const saved = await getSetting('scanner_focus', '');
        if (saved !== '' && saved !== null) {
          emb.focusDistance = parseFloat(saved);
          emb.track.applyConstraints({ advanced: [{ focusDistance: emb.focusDistance }] }).catch(() => {});
        }
      }
    } catch (e) {}

    try {
      emb.detector = new BarcodeDetector({ formats: ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','code_93','itf'] });
    } catch (e) { emb.detector = new BarcodeDetector(); }

    emb.canvas = document.createElement('canvas');
    emb.ctx = emb.canvas.getContext('2d', { willReadFrequently: false });

    slot.querySelector('#es-btn-close').addEventListener('click', closeEmbeddedScanner);
    slot.querySelector('#es-btn-focus').addEventListener('click', toggleFocusPanel);
    slot.querySelector('#es-native-btn').addEventListener('click', useNativeFallback);

    emb.running = true;
    requestAnimationFrame(detectLoop);

  } catch (e) {
    alert('لم نتمكن من فتح الكاميرا');
    closeEmbeddedScanner();
  }
}

function detectLoop() {
  if (!emb.running) return;
  const video = emb.video;
  if (!video || !video.videoWidth || emb.busy || emb.processing) {
    requestAnimationFrame(detectLoop); return;
  }
  emb.busy = true;
  (async () => {
    try {
      let code = null;
      try {
        const codes = await emb.detector.detect(video);
        if (codes && codes.length && codes[0].rawValue) code = codes[0].rawValue;
      } catch (e) {}
      if (!code) {
        const vw = video.videoWidth, vh = video.videoHeight;
        const cw = Math.round(vw * 0.8), ch = Math.round(vh * 0.5);
        const cx = Math.round((vw - cw) / 2), cy = Math.round((vh - ch) / 2);
        const rots = [90, 270, 0];
        for (let i = 0; i < rots.length; i++) {
          drawRotated(emb.ctx, emb.canvas, video, cx, cy, cw, ch, rots[i]);
          try {
            const codes = await emb.detector.detect(emb.canvas);
            if (codes && codes.length && codes[0].rawValue) { code = codes[0].rawValue; break; }
          } catch (e) {}
        }
      }
      if (code) handleEmbeddedCode(code);
    } catch (e) {}
    emb.busy = false;
    if (emb.running) requestAnimationFrame(detectLoop);
  })();
}

function drawRotated(ctx, canvas, video, sx, sy, sw, sh, rot) {
  if (rot === 90 || rot === 270) {
    canvas.width = sh; canvas.height = sw;
    ctx.save(); ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(video, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  } else if (rot === 180) {
    canvas.width = sw; canvas.height = sh;
    ctx.save(); ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI);
    ctx.drawImage(video, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  } else {
    canvas.width = sw; canvas.height = sh;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
  }
}

function handleEmbeddedCode(code) {
  const now = Date.now();
  if (code === emb.lastCode) return;
  if (now - emb.pendingAt > 1200) { emb.pendingCode = null; emb.pendingCount = 0; }
  if (code === emb.pendingCode) emb.pendingCount++;
  else { emb.pendingCode = code; emb.pendingCount = 1; }
  emb.pendingAt = now;
  if (emb.pendingCount < 2) return;
  if (!isValidCheckDigit(code)) { emb.pendingCode = null; emb.pendingCount = 0; return; }
  emb.lastCode = code; emb.pendingCode = null; emb.pendingCount = 0;
  emb.processing = true;
  if (navigator.vibrate) { try { navigator.vibrate(60); } catch (e) {} }
  if (typeof showInvoiceToast === 'function') showInvoiceToast('✓ ' + code);
  Promise.resolve()
    .then(() => (typeof emb.onScan === 'function' ? emb.onScan(code) : 'continue'))
    .then(() => { emb.processing = false; })
    .catch(() => { emb.processing = false; });
}

function closeEmbeddedScanner() {
  emb.running = false; emb.active = false; emb.processing = false;
  if (emb.stream) { emb.stream.getTracks().forEach(t => t.stop()); emb.stream = null; emb.track = null; }
  if (emb.slot) { emb.slot.innerHTML = ''; emb.slot = null; }
  if (emb.hideBtn) { const btn = document.getElementById(emb.hideBtn); if (btn) btn.style.display = ''; emb.hideBtn = null; }
  emb.video = null; emb.detector = null; emb.lastCode = null;
  emb.pendingCode = null; emb.pendingCount = 0; emb.onScan = null;
}

function toggleFocusPanel() {
  const slot = emb.slot;
  if (!slot) return;
  const existing = slot.querySelector('.es-focus-panel');
  if (existing) { existing.remove(); return; }
  if (emb.focusMin === null || emb.focusMax === null) {
    if (typeof showInvoiceToast === 'function') showInvoiceToast('التركيز اليدوي غير مدعوم');
    return;
  }
  const initial = emb.focusDistance !== null ? emb.focusDistance : (emb.focusMin + emb.focusMax) / 2;
  const step = (emb.focusMax - emb.focusMin) / 200;
  const panel = document.createElement('div');
  panel.className = 'es-focus-panel';
  panel.innerHTML = `
    <div class="es-focus-title">اضبط التركيز حتى يصبح الباركود واضحاً</div>
    <input type="range" class="es-focus-slider" min="${emb.focusMin}" max="${emb.focusMax}" step="${step}" value="${initial}">
    <div class="es-focus-value">${initial.toFixed(2)}</div>
    <button type="button" class="es-focus-save" id="es-focus-save">✓ حفظ التركيز</button>
    <style>
      .es-focus-panel { position: absolute; inset: 0; background: rgba(0,0,0,0.88); color: #fff; padding: 14px; display: flex; flex-direction: column; gap: 10px; z-index: 10; border-radius: 12px; }
      .es-focus-title { font-size: 12px; font-weight: 700; text-align: center; }
      .es-focus-slider { width: 100%; }
      .es-focus-value { font-size: 20px; font-weight: 800; text-align: center; color: #00e676; }
      .es-focus-save { padding: 10px 16px; background: #16a34a; color: #fff; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; font-family: inherit; font-size: 14px; }
    </style>`;
  slot.querySelector('.es-wrap').appendChild(panel);
  const slider = panel.querySelector('.es-focus-slider');
  const valueEl = panel.querySelector('.es-focus-value');
  slider.addEventListener('input', () => {
    const v = parseFloat(slider.value);
    valueEl.textContent = v.toFixed(2);
    if (emb.track) emb.track.applyConstraints({ advanced: [{ focusDistance: v }] }).catch(() => {});
  });
  panel.querySelector('#es-focus-save').addEventListener('click', async () => {
    const v = parseFloat(slider.value);
    emb.focusDistance = v;
    await setSetting('scanner_focus', String(v));
    panel.remove();
    if (typeof showInvoiceToast === 'function') showInvoiceToast('✓ تم حفظ التركيز');
  });
}

function useNativeFallback() {
  const onScan = emb.onScan;
  closeEmbeddedScanner();
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.setAttribute('capture', 'environment');
  input.style.cssText = 'position:fixed;top:-1000px;opacity:0';
  document.body.appendChild(input);
  input.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    input.remove();
    if (!file) return;
    if (typeof showInvoiceToast === 'function') showInvoiceToast('🔍 جاري القراءة...');
    const code = await readBarcodeFromFile(file);
    if (!code) { if (typeof showInvoiceToast === 'function') showInvoiceToast('❌ لم يُقرأ'); return; }
    if (!isValidCheckDigit(code)) { if (typeof showInvoiceToast === 'function') showInvoiceToast('⚠️ باركود غير صالح'); return; }
    if (typeof onScan === 'function') onScan(code);
  });
  input.click();
}

function isValidCheckDigit(code) {
  if (!/^\d+$/.test(code)) return true;
  const len = code.length;
  if (len === 13) { let s=0; for(let i=0;i<12;i++) s+=parseInt(code[i])*(i%2===0?1:3); return ((10-(s%10))%10)===parseInt(code[12]); }
  if (len === 12) { let s=0; for(let i=0;i<11;i++) s+=parseInt(code[i])*(i%2===0?3:1); return ((10-(s%10))%10)===parseInt(code[11]); }
  if (len === 8)  { let s=0; for(let i=0;i<7;i++)  s+=parseInt(code[i])*(i%2===0?3:1); return ((10-(s%10))%10)===parseInt(code[7]); }
  return true;
}

async function readBarcodeFromFile(file) {
  try {
    const bitmap = await createImageBitmap(file);
    let target = bitmap;
    if (Math.max(bitmap.width, bitmap.height) > 4000) {
      const sc = 4000 / Math.max(bitmap.width, bitmap.height);
      const c = document.createElement('canvas');
      c.width = Math.round(bitmap.width * sc); c.height = Math.round(bitmap.height * sc);
      c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
      target = c;
    }
    const detector = new BarcodeDetector({ formats: ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','code_93','itf'] });
    try { const c = await detector.detect(target); if (c && c.length && c[0].rawValue) { bitmap.close(); return c[0].rawValue; } } catch (e) {}
    try { const c = await detector.detect(rotateBmp(target, 90)); if (c && c.length && c[0].rawValue) { bitmap.close(); return c[0].rawValue; } } catch (e) {}
    try { const c = await detector.detect(rotateBmp(target, 270)); if (c && c.length && c[0].rawValue) { bitmap.close(); return c[0].rawValue; } } catch (e) {}
    const cw = Math.round(target.width * 0.7), ch = Math.round(target.height * 0.7);
    const cx = Math.round((target.width - cw) / 2), cy = Math.round((target.height - ch) / 2);
    const cropped = document.createElement('canvas');
    cropped.width = cw; cropped.height = ch;
    cropped.getContext('2d').drawImage(target, cx, cy, cw, ch, 0, 0, cw, ch);
    try { const c = await detector.detect(cropped); if (c && c.length && c[0].rawValue) { bitmap.close(); return c[0].rawValue; } } catch (e) {}
    try { const c = await detector.detect(rotateBmp(cropped, 90)); if (c && c.length && c[0].rawValue) { bitmap.close(); return c[0].rawValue; } } catch (e) {}
    bitmap.close(); return null;
  } catch (e) { return null; }
}

function rotateBmp(source, degrees) {
  const canvas = document.createElement('canvas');
  const right = (degrees === 90 || degrees === 270);
  canvas.width = right ? source.height : source.width;
  canvas.height = right ? source.width : source.height;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

window.addEventListener('hashchange', () => { if (emb.active) closeEmbeddedScanner(); });
