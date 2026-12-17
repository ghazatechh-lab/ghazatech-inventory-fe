import React from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const NATIVE_FORMATS = ["code_39", "code_128", "ean_13", "ean_8", "upc_a", "upc_e", "qr_code"];

// Native detection is useful on Android, but it can miss dense 1D labels.
// Decode locally with ZXing as well; no camera images leave the browser.
async function createSoftwareDecoder() {
  const {
    MultiFormatReader, BarcodeFormat, DecodeHintType,
    RGBLuminanceSource, BinaryBitmap, HybridBinarizer,
  } = await import("@zxing/library");
  const hints = new Map([
    [DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.CODE_39, BarcodeFormat.CODE_128, BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
      BarcodeFormat.QR_CODE,
    ]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  const reader = new MultiFormatReader();
  reader.setHints(hints);
  return (context, width, height) => {
    const rgba = context.getImageData(0, 0, width, height).data;
    const grayscale = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; i < grayscale.length; i++, j += 4) {
      grayscale[i] = (rgba[j] + 2 * rgba[j + 1] + rgba[j + 2]) >> 2;
    }
    try {
      const source = new RGBLuminanceSource(grayscale, width, height);
      return reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source))).getText();
    } catch (_) {
      return ""; // No readable barcode in this frame.
    } finally {
      reader.reset();
    }
  };
}

async function createNativeDetector() {
  if (!("BarcodeDetector" in window)) return null;
  try {
    const supported = typeof window.BarcodeDetector.getSupportedFormats === "function"
      ? await window.BarcodeDetector.getSupportedFormats() : NATIVE_FORMATS;
    const formats = NATIVE_FORMATS.filter(format => supported.includes(format));
    return formats.length ? new window.BarcodeDetector({ formats }) : null;
  } catch (_) {
    return null;
  }
}

export default function CameraBarcodeScanner({ onScan, disabled = false, preserveWhitespace = false }) {
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [zoom, setZoom] = React.useState(null);
  const onScanRef = React.useRef(onScan);
  onScanRef.current = onScan;
  const videoRef = React.useRef(null);
  const streamRef = React.useRef(null);
  const close = () => setOpen(false);

  React.useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    let delivered = false;
    let timer;
    let guidanceTimer;
    let stream;
    setError("");
    setStatus("Starting camera…");
    setZoom(null);

    const stop = () => {
      clearTimeout(timer);
      clearTimeout(guidanceTimer);
      stream?.getTracks().forEach(track => track.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (videoRef.current && videoRef.current.srcObject === stream) {
        videoRef.current.srcObject = null;
      }
    };
    const finish = raw => {
      const value = String(raw ?? "");
      const code = preserveWhitespace ? value : value.trim();
      if (cancelled || delivered || !code.trim()) return false;
      delivered = true;
      stop();
      setOpen(false);
      onScanRef.current?.(code);
      return true;
    };

    const start = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError("Camera access requires HTTPS or localhost and a browser with camera support.");
        return;
      }

      // Load both engines independently, so unsupported native formats do not
      // prevent the software reader from decoding the printed label.
      let software = null;
      let native = null;
      const softwareReady = createSoftwareDecoder().then(decoder => {
        software = decoder;
      }).catch(() => {});
      const nativeReady = createNativeDetector().then(detector => {
        native = detector;
      });

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (cancelled) { stop(); return; }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        let capabilities = {};
        try { capabilities = track?.getCapabilities?.() || {}; } catch (_) { /* Optional camera controls. */ }
        if (Array.isArray(capabilities.focusMode) && capabilities.focusMode.includes("continuous")) {
          track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        }
        if (capabilities.zoom && Number.isFinite(capabilities.zoom.min) && Number.isFinite(capabilities.zoom.max) && capabilities.zoom.max > capabilities.zoom.min) {
          const { min, max, step } = capabilities.zoom;
          setZoom({ min, max, step: step || 0.1, value: track.getSettings().zoom ?? min });
        }
        const video = videoRef.current;
        if (!video) { stop(); return; }
        video.srcObject = stream;
        await video.play();
        await Promise.all([softwareReady, nativeReady]);
        if (cancelled) return;
        if (!software && !native) {
          setError("Barcode decoder could not load. Use manual barcode/SKU entry or a hardware scanner.");
          stop();
          return;
        }
        setStatus("Scanning…");
        guidanceTimer = setTimeout(() => {
          if (!cancelled && !delivered) setStatus("Still scanning — move closer and keep the entire barcode and its white edges inside the guide.");
        }, 7000);
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) {
          setError("Camera frames cannot be processed in this browser. Use manual entry or a hardware scanner.");
          stop();
          return;
        }
        let frame = 0;
        const detect = async () => {
          if (cancelled || delivered) return;
          if (video.readyState >= 2 && video.videoWidth && context) {
            try {
              // Alternate a centered strip and the full frame at a high
              // resolution. The strip improves 1D reads; the full frame
              // handles rotated or off-center labels and QR codes.
              const full = frame++ % 2 === 1;
              const sw = full ? video.videoWidth : Math.round(video.videoWidth * 0.98);
              const sh = full ? video.videoHeight : Math.round(video.videoHeight * 0.48);
              const sx = Math.round((video.videoWidth - sw) / 2);
              const sy = Math.round((video.videoHeight - sh) / 2);
              const scale = Math.min(1, 1920 / Math.max(sw, sh));
              canvas.width = Math.max(1, Math.round(sw * scale));
              canvas.height = Math.max(1, Math.round(sh * scale));
              context.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
              if (native) {
                try {
                  const matches = await native.detect(canvas);
                  if (cancelled || delivered) return;
                  if (matches.some(match => finish(match.rawValue))) return;
                } catch (_) {
                  native = null; // Fall back immediately on detector failure.
                }
              }
              if (cancelled || delivered) return;
              if (software && finish(software(context, canvas.width, canvas.height))) return;
              if (!native && !software) {
                setError("Camera barcode decoding is unavailable. Use manual entry or a hardware scanner.");
                stop();
                return;
              }
            } catch (_) {
              // Retry transient frame capture errors.
            }
          }
          if (!cancelled && !delivered) timer = setTimeout(detect, 160);
        };
        detect();
      } catch (cameraError) {
        if (!cancelled) setError(cameraError?.message || "Unable to access the camera.");
        stop();
      }
    };
    start();
    return () => { cancelled = true; stop(); };
  }, [open, preserveWhitespace]);

  const updateZoom = async value => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ zoom: value }] });
      setZoom(current => current && { ...current, value: track.getSettings().zoom ?? value });
    } catch (_) {
      // Hardware zoom is optional. Continue scanning at the current zoom.
    }
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        <Camera className="mr-2 h-4 w-4" /> Scan Barcode
      </Button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Scan product barcode" className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-4 text-slate-900 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-semibold">Scan Product Barcode</h3>
              <button type="button" aria-label="Close barcode scanner" onClick={close}><X className="h-5 w-5" /></button>
            </div>
            <div className="relative overflow-hidden rounded-lg bg-slate-900">
              <video ref={videoRef} muted playsInline autoPlay className="block max-h-[45vh] min-h-36 w-full object-contain" />
              {!error && <div aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-1/2 h-[38%] -translate-y-1/2 rounded-md border-2 border-white/80"><div className="absolute inset-x-0 top-1/2 h-px bg-red-500/80" /></div>}
            </div>
            {zoom && !error && <label className="mt-3 flex items-center gap-3 text-sm">Zoom <input type="range" aria-label="Camera zoom" min={zoom.min} max={zoom.max} step={zoom.step} value={zoom.value} onChange={event => updateZoom(Number(event.target.value))} className="min-w-0 flex-1" /></label>}
            {error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : <>
              <p role="status" className="mt-3 text-sm font-medium text-slate-700">{status}</p>
              <p className="mt-1 text-sm text-slate-600">Keep the bars horizontal. Fill the guide with the barcode, including both white edges.</p>
            </>}
            <div className="mt-4 flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={close}>Cancel</Button></div>
          </div>
        </div>
      )}
    </>
  );
}
