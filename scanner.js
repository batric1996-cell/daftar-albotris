// ============================
// ماسح الباركود — BarcodeDetector (V31 — متانة ودقة)
// ============================

let scannerState = {
  stream: null,
  onScan: null,
  onClose: null,
  overlay: null,
  sessionId: 0,
  processingScan: false,
  busy: false,
  lastScannedCode: null,
  lastDetectedAt: 0,
  framesWithoutDetection: 0,
  detector: null,
  canvas: null,
  ctx: null,
  startTime: 0,
  rotateToggle: 0
};

function isBarcodeSupported() {
  return ('BarcodeDetector' in window) && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
}

async function openBarcodeScanner(options) {
  if (!isBarcodeSupported()) {
    alert('المسح غير مدعوم في هذا المتصفح.\nاستخدم الكتابة اليدوية.');
    if (options && typeof options.onError === 'function') options.onError('not_supported');
    return;
  }

  // منع فتح ماسحين متزامنين
  if (scannerState.overlay) return;

  scannerState.sessionId++;
  const mySessionId = scannerState.sessionId;

  scannerState.processingScan = false;
  scannerState.busy = false;
  scannerState.lastScannedCode = null;
  scannerState.lastDetectedAt = 0;
  scannerState.framesWithoutDetection = 0;
  scannerState.rotateToggle = 0;
  scannerState.onScan = (options && options.onScan) ? options.onScan : function() { return 'continue'; };
  scannerState.onClose = (options && typeof options.onClose === 'function') ? options.onClose : function() {};

  showScannerOverlay();
  await startScannerCamera(mySessionId);
}

function showScannerOverlay() {
  const overlay = document.createElement('div');
  overlay.id = 'scanner-overlay';
  overlay.innerHTML = `
    <div class="scanner-wrap">
      <div class="scanner-header">
        <div class="scanner-title">📷 مسح الباركود</div>
        <button class="scanner-close" id="scanner-close">✕</button>
      </div>
      <div class="scanner-video-wrap">
        <video id="scanner-video" playsinline muted autoplay></video>
        <div class="scanner-frame"></div>
        <div class="scanner-hint">وجّه الكاميرا نحو الباركود — أي اتجاه</div>
      </div>
    </div>
    <style>
      #scanner-overlay {
        position: fixed; inset: 0;
        background: #000; z-index: 9999;
        display: flex; flex-direction: column;
        font-family: inherit;
      }
      .scanner-wrap { display: flex; flex-direction: column; height: 100%; }
      .scanner-header {
        display: flex; justify-content: space-between; align-items: center;
        padding: 14px 18px; background: var(--primary); color: #fff;
      }
      .scanner-title { font-size: 17px; font-weight: 800; }
      .scanner-close {
        background: rgba(255,255,255,0.2); border: none; color: #fff;
        width: 40px; height: 40px; border-radius: 50%;
        font-size: 18px; font-weight: 800; cursor: pointer;
      }
      .scanner-video-wrap {
        flex: 1; position: relative;
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; background: #000;
      }
      #scanner-video { width: 100%; height: 100%; object-fit: cover; }
      .scanner-frame {
        position: absolute; width: 82%; max-width: 320px; aspect-ratio: 1.6;
        border: 3px solid #00e676; border-radius: 14px;
        box-shadow: 0 0 0 9999px rgba(0,0,0,0.35);
        pointer-events: none;
      }
      .scanner-hint {
        position: absolute; bottom: 16px; left: 0; right: 0; text-align: center;
        color: #fff; font-size: 14px; font-weight: 800;
        text-shadow: 0 1px 3px rgba(0,0,0,0.9);
        pointer-events: none;
      }
    </style>
  `;
  document.body.appendChild(overlay);
  scannerState.overlay = overlay;

  document.getElementById('scanner-close').addEventListener('click', closeScanner);
}

async function startScannerCamera(mySessionId) {
  const video = document.getElementById('scanner-video');
  if (!video) return;

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 960 },
        height: { ideal: 720 }
      },
      audio: false
    });
  } catch (err) {
    let msg = 'لم نتمكن من فتح الكاميرا.';
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      msg = 'تم رفض إذن الكاميرا.\nافتح إعدادات المتصفح واسمح بالكاميرا لهذا الموقع.';
    } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      msg = 'لم نجد كاميرا في هذا الجهاز.';
    } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      msg = 'الكاميرا مشغولة بتطبيق آخر.\nأغلق التطبيقات التي تستخدم الكاميرا وحاول مرة أخرى.';
    } else if (err.name === 'OverconstrainedError') {
      msg = 'الكاميرا لا تدعم المواصفات المطلوبة.';
    } else if (err.name === 'SecurityError') {
      msg = 'يتطلب HTTPS لاستخدام الكاميرا.';
    }
    console.error('خطأ في فتح الكاميرا', err);
    alert(msg);
    closeScanner();
    return;
  }

  // تحقق من الجلسة — قد يكون المستخدم أغلق الماسح أثناء انتظار الإذن
  if (scannerState.sessionId !== mySessionId) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }

  scannerState.stream = stream;
  video.srcObject = stream;

  try { await video.play(); } catch (e) {}

  // تركيز مستمر + إضاءة تلقائية (إن مدعوم)
  try {
    const track = stream.getVideoTracks()[0];
    if (track && track.applyConstraints) {
      track.applyConstraints({
        advanced: [
          { focusMode: 'continuous' },
          { exposureMode: 'continuous' }
        ]
      }).catch(function() {});
    }
  } catch (e) {}

  // المهيأ — يدعم كل الصيغ التجارية
  let detector;
  try {
    detector = new BarcodeDetector({
      formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'qr_code']
    });
  } catch (e) {
    detector = new BarcodeDetector();
  }
  scannerState.detector = detector;

  // كانفاس واحد يُعاد استخدامه
  scannerState.canvas = document.createElement('canvas');
  scannerState.ctx = scannerState.canvas.getContext('2d', { willReadFrequently: false });

  scannerState.startTime = Date.now();

  startScannerLoop(video, mySessionId);
}

function startScannerLoop(video, mySessionId) {
  const scheduleNext = () => {
    if (scannerState.sessionId !== mySessionId) return;
    if (typeof video.requestVideoFrameCallback === 'function') {
      video.requestVideoFrameCallback(step);
    } else {
      requestAnimationFrame(step);
    }
  };

  const step = () => {
    if (scannerState.sessionId !== mySessionId) return;
    if (scannerState.processingScan || scannerState.busy) {
      scheduleNext();
      return;
    }
    processVideoFrame(video, mySessionId).then(scheduleNext).catch(scheduleNext);
  };

  step();
}

async function processVideoFrame(video, mySessionId) {
  if (scannerState.sessionId !== mySessionId) return;
  if (!video || !video.videoWidth) return;
  if (video.readyState < 2) return;
  if (Date.now() - scannerState.startTime < 300) return; // تسخين

  scannerState.busy = true;
  let foundCode = null;

  try {
    const detector = scannerState.detector;
    if (!detector) { scannerState.busy = false; return; }

    // ===== المسار السريع: detect(video) المباشر =====
    try {
      const barcodes = await detector.detect(video);
      if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
        foundCode = barcodes[0].rawValue;
      }
    } catch (e) {}

    // ===== المسار البطيء: قصّ مستطيل + تدوير (محاولة واحدة لكل إطار) =====
    if (!foundCode) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const frameAspect = 1.6;
      const cropH = Math.min(Math.round(vh * 0.55), Math.round(vw / frameAspect));
      const cropW = Math.min(Math.round(cropH * frameAspect), Math.round(vw * 0.9));
      const cx = Math.round((vw - cropW) / 2);
      const cy = Math.round((vh - cropH) / 2);

      const rotations = [0, 90, 180, 270];
      const rot = rotations[scannerState.rotateToggle % rotations.length];
      scannerState.rotateToggle++;

      drawCropRotated(scannerState.ctx, scannerState.canvas, video, cx, cy, cropW, cropH, rot);

      try {
        const barcodes2 = await detector.detect(scannerState.canvas);
        if (barcodes2 && barcodes2.length > 0 && barcodes2[0].rawValue) {
          foundCode = barcodes2[0].rawValue;
        }
      } catch (e) {}
    }

  } catch (err) {}

  scannerState.busy = false;

  // ===== معالجة النتيجة =====
  if (foundCode) {
    handleFoundCode(foundCode);
  } else {
    // لا باركود في هذا الإطار — قد يكون الكود المُسح سابقاً قد اختفى
    scannerState.framesWithoutDetection++;
    if (scannerState.lastScannedCode &&
        scannerState.framesWithoutDetection >= 6 &&
        (Date.now() - scannerState.lastDetectedAt) > 500) {
      scannerState.lastScannedCode = null;
      scannerState.framesWithoutDetection = 0;
    }
  }
}

function handleFoundCode(code) {
  const now = Date.now();
  scannerState.framesWithoutDetection = 0;

  if (code === scannerState.lastScannedCode) {
    // نفس الكود — تحديث وقت آخر رؤية، عدم إعادة المسح
    scannerState.lastDetectedAt = now;
    return;
  }

  // كود جديد (أو نفس الكود بعد اختفائه)
  scannerState.lastScannedCode = code;
  scannerState.lastDetectedAt = now;
  scannerState.processingScan = true;

  if (navigator.vibrate) {
    try { navigator.vibrate(60); } catch (e) {}
  }

  Promise.resolve()
    .then(() => {
      if (typeof scannerState.onScan === 'function') return scannerState.onScan(code);
      return 'continue';
    })
    .then((result) => {
      if (result === 'close') {
        closeScanner();
      } else {
        scannerState.processingScan = false;
      }
    })
    .catch((err) => {
      console.error('scanner callback error', err);
      scannerState.processingScan = false;
    });
}

function drawCropRotated(ctx, canvas, video, sx, sy, sw, sh, rot) {
  if (rot === 90 || rot === 270) {
    canvas.width = sh;
    canvas.height = sw;
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(video, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  } else if (rot === 180) {
    canvas.width = sw;
    canvas.height = sh;
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI);
    ctx.drawImage(video, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  } else {
    canvas.width = sw;
    canvas.height = sh;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
  }
}

function closeScanner() {
  scannerState.sessionId++;

  if (scannerState.stream) {
    scannerState.stream.getTracks().forEach((t) => t.stop());
    scannerState.stream = null;
  }
  if (scannerState.overlay) {
    scannerState.overlay.remove();
    scannerState.overlay = null;
  }

  scannerState.lastScannedCode = null;
  scannerState.lastDetectedAt = 0;
  scannerState.framesWithoutDetection = 0;
  scannerState.processingScan = false;
  scannerState.busy = false;
  scannerState.detector = null;
  scannerState.canvas = null;
  scannerState.ctx = null;
  scannerState.rotateToggle = 0;

  const cb = scannerState.onClose;
  scannerState.onClose = null;
  scannerState.onScan = null;

  if (typeof cb === 'function') {
    try { cb(); } catch (e) {}
  }
}

window.addEventListener('hashchange', () => {
  if (scannerState.overlay) closeScanner();
});
