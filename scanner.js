// ============================
// ماسح الباركود — BarcodeDetector + كاميرا
// ============================

let scannerState = {
  stream: null,
  loopId: null,
  onScan: null,
  onClose: null,
  overlay: null,
  paused: false,
  lastCode: null,
  lastTime: 0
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
  scannerState.lastCode = null;
  scannerState.lastTime = 0;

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
        <div class="scanner-hint">وجّه الكاميرا نحو الباركود</div>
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
      }
      .scanner-hint {
        position: absolute; bottom: 16px; left: 0; right: 0; text-align: center;
        color: #fff; font-size: 14px; font-weight: 800;
        text-shadow: 0 1px 3px rgba(0,0,0,0.9);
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
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    scannerState.stream = stream;
    video.srcObject = stream;

    let detector;
    try {
      detector = new BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'qr_code']
      });
    } catch (e) {
      detector = new BarcodeDetector();
    }

    scannerState.loopId = setInterval(async () => {
      if (scannerState.paused) return;
      if (!video.videoWidth) return;

      try {
        const barcodes = await detector.detect(video);
        if (barcodes && barcodes.length > 0) {
          const code = barcodes[0].rawValue;
          if (code) handleScannerDetection(code);
        }
      } catch (err) {}
    }, 150);

  } catch (err) {
    console.error('خطأ في فتح الكاميرا', err);
    alert('لم نتمكن من فتح الكاميرا.\nتأكد من منح الإذن للمتصفح.');
    closeScanner();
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

  const cb = scannerState.onClose;
  scannerState.onClose = null;
  scannerState.onScan = null;

  if (typeof cb === 'function') {
    try { cb(); } catch (e) {}
  }
}

// إغلاق الماسح عند مغادرة الصفحة (تغيير hash)
window.addEventListener('hashchange', () => {
  if (scannerState.overlay) closeScanner();
});
