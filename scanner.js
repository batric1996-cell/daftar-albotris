// ============================
// ماسح الباركود — BarcodeDetector (محسّن للسرعة — v30)
// ============================

let scannerState = {
  stream: null,
  loopId: null,
  onScan: null,
  onClose: null,
  overlay: null,
  paused: false,
  busy: false,
  closed: true,
  lastCode: null,
  lastTime: 0,
  detector: null,
  canvas: null,
  ctx: null,
  frameCount: 0,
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

  scannerState.onScan = (options && options.onScan) ? options.onScan : function() { return 'continue'; };
  scannerState.onClose = (options && typeof options.onClose === 'function') ? options.onClose : function() {};
  scannerState.paused = false;
  scannerState.busy = false;
  scannerState.closed = false;
  scannerState.lastCode = null;
  scannerState.lastTime = 0;
  scannerState.frameCount = 0;
  scannerState.rotateToggle = 0;

  showScannerOverlay();
  await startScannerCamera();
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

async function startScannerCamera() {
  const video = document.getElementById('scanner-video');
  if (!video) return;

  try {
    // كاميرا متوسطة الدقة — أسرع معالجة
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 960 },
        height: { ideal: 720 }
      },
      audio: false
    });
    scannerState.stream = stream;
    video.srcObject = stream;

    try { await video.play(); } catch (e) {}

    // تركيز مستمر + ضبط إضاءة تلقائي (إن مدعوم)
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

    // كانفاس واحد يُعاد استخدامه (بدون إنشاء متكرر)
    scannerState.canvas = document.createElement('canvas');
    scannerState.ctx = scannerState.canvas.getContext('2d', { willReadFrequently: false });

    // تسخين الكاميرا (300ms للتركيز والإضاءة)
    scannerState.startTime = Date.now();

    startScannerLoop(video);

  } catch (err) {
    console.error('خطأ في فتح الكاميرا', err);
    alert('لم نتمكن من فتح الكاميرا.\nتأكد من منح الإذن للمتصفح.');
    closeScanner();
  }
}

function startScannerLoop(video) {
  const scheduleNext = () => {
    if (scannerState.closed) return;
    if (typeof video.requestVideoFrameCallback === 'function') {
      video.requestVideoFrameCallback(step);
    } else {
      requestAnimationFrame(step);
    }
  };

  const step = () => {
    if (scannerState.closed) return;

    if (scannerState.paused || scannerState.busy) {
      scheduleNext();
      return;
    }

    processVideoFrame(video).then(scheduleNext).catch(scheduleNext);
  };

  step();
}

async function processVideoFrame(video) {
  if (!video || !video.videoWidth || scannerState.closed) return;

  // فترة تسخين (300ms) لاستقرار التركيز
  if (Date.now() - scannerState.startTime < 300) return;

  scannerState.busy = true;
  try {
    const detector = scannerState.detector;
    if (!detector) { scannerState.busy = false; return; }

    // ===== المسار السريع: detect(video) المباشر =====
    let barcodes = [];
    try { barcodes = await detector.detect(video); } catch (e) { barcodes = []; }

    if (barcodes && barcodes.length > 0) {
      const code = barcodes[0].rawValue;
      if (code) {
        scannerState.busy = false;
        handleScannerDetection(code);
        return;
      }
    }

    // ===== المسار البطيء: قصّ + تدوير (محاولة واحدة لكل إطار بالتناوب) =====
    scannerState.frameCount++;

    // انتظر إطاراً واحداً قبل بدء محاولات التدوير (فرصة للمسار السريع)
    if (scannerState.frameCount < 2) { scannerState.busy = false; return; }

    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // قصّ مركزي مربع (منطقة الإطار الأخضر تقريباً)
    const cropSize = Math.round(Math.min(vw, vh) * 0.7);
    const cx = Math.round((vw - cropSize) / 2);
    const cy = Math.round((vh - cropSize) / 2);

    // دوران بالتناوب: 90° ثم 270° ثم 90° ...
    const rot = (scannerState.rotateToggle % 2 === 0) ? 90 : 270;
    scannerState.rotateToggle++;

    drawCropRotated(scannerState.ctx, scannerState.canvas, video, cx, cy, cropSize, cropSize, rot);

    try { barcodes = await detector.detect(scannerState.canvas); } catch (e) { barcodes = []; }

    if (barcodes && barcodes.length > 0) {
      const code = barcodes[0].rawValue;
      if (code) {
        scannerState.busy = false;
        handleScannerDetection(code);
        return;
      }
    }
  } catch (err) {}

  scannerState.busy = false;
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
  } else {
    canvas.width = sw;
    canvas.height = sh;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
  }
}

function handleScannerDetection(code) {
  if (scannerState.paused) return;
  const now = Date.now();
  if (code === scannerState.lastCode && (now - scannerState.lastTime) < 1500) return;

  scannerState.lastCode = code;
  scannerState.lastTime = now;
  scannerState.paused = true;

  if (navigator.vibrate) {
    try { navigator.vibrate(60); } catch (e) {}
  }

  Promise.resolve(scannerState.onScan(code)).then((result) => {
    if (result === 'close') {
      closeScanner();
    } else {
      scannerState.paused = false;
    }
  }).catch((err) => {
    console.error('scanner callback error', err);
    scannerState.paused = false;
  });
}

function closeScanner() {
  scannerState.closed = true;

  if (scannerState.loopId) {
    clearInterval(scannerState.loopId);
    scannerState.loopId = null;
  }
  if (scannerState.stream) {
    scannerState.stream.getTracks().forEach((t) => t.stop());
    scannerState.stream = null;
  }
  if (scannerState.overlay) {
    scannerState.overlay.remove();
    scannerState.overlay = null;
  }

  scannerState.lastCode = null;
  scannerState.lastTime = 0;
  scannerState.paused = false;
  scannerState.busy = false;
  scannerState.detector = null;
  scannerState.canvas = null;
  scannerState.ctx = null;
  scannerState.frameCount = 0;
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
