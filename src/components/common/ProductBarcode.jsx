import React from "react";
import { Download, Printer } from "lucide-react";

// Code 39 supports uppercase A-Z, 0-9 and - . space $ / + %.
// Keep compatibility with existing Code 39 labels; use compact Code 128 B for stored barcodes.
const PATTERNS = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw",
  "3": "wnwwnnnnn", "4": "nnnwwnnnw", "5": "wnnwwnnnn",
  "6": "nnwwwnnnn", "7": "nnnwnnwnw", "8": "wnnwnnwnn",
  "9": "nnwwnnwnn", "A": "wnnnnwnnw", "B": "nnwnnwnnw",
  "C": "wnwnnwnnn", "D": "nnnnwwnnw", "E": "wnnnwwnnn",
  "F": "nnwnwwnnn", "G": "nnnnnwwnw", "H": "wnnnnwwnn",
  "I": "nnwnnwwnn", "J": "nnnnwwwnn", "K": "wnnnnnnww",
  "L": "nnwnnnnww", "M": "wnwnnnnwn", "N": "nnnnwnnww",
  "O": "wnnnwnnwn", "P": "nnwnwnnwn", "Q": "nnnnnnwww",
  "R": "wnnnnnwwn", "S": "nnwnnnwwn", "T": "nnnnwnwwn",
  "U": "wwnnnnnnw", "V": "nwwnnnnnw", "W": "wwwnnnnnn",
  "X": "nwnnwnnnw", "Y": "wwnnwnnnn", "Z": "nwwnwnnnn",
  "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn",
  "$": "nwnwnwnnn", "/": "nwnwnnnwn", "+": "nwnnnwnwn",
  "%": "nnnwnwnwn", "*": "nwnnwnwnn",
};

export const SIZES = [
  { value: "297x210", label: "297 × 210 mm (A4 landscape)", w: 297, h: 210 },
  { value: "297x105", label: "297 × 105 mm (Half A4 landscape)", w: 297, h: 105 },
  { value: "50x30", label: "50 × 30 mm (Standard)", w: 50, h: 30 },
  { value: "40x30", label: "40 × 30 mm", w: 40, h: 30 },
  { value: "60x40", label: "60 × 40 mm", w: 60, h: 40 },
  { value: "70x40", label: "70 × 40 mm", w: 70, h: 40 },
  { value: "100x50", label: "100 × 50 mm", w: 100, h: 50 },
];
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

function encodeCode39(text) {
  if (!text || [...text].some((char) => !PATTERNS[char] || char === "*")) return null;
  const bars = [];
  let x = 20;
  for (const char of `*${text}*`) {
    const pattern = PATTERNS[char];
    for (let i = 0; i < pattern.length; i += 1) {
      const width = pattern[i] === "w" ? 6 : 2;
      if (i % 2 === 0) bars.push({ x, width });
      x += width;
    }
    x += 2;
  }
  return { text, bars, width: x + 20, format: "Code 39" };
}

// Code 128 symbol widths, indexed by symbol value (including start/stop).
const CODE128_WIDTHS = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];

function encodeCode128(text) {
  if (!text || [...text].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) > 126)) return null;
  const values = Array.from(text, (char) => char.charCodeAt(0) - 32);
  const checksum = values.reduce((sum, value, index) => (sum + value * (index + 1)) % 103, 104 % 103);
  const symbols = [104, ...values, checksum, 106];
  const bars = [];
  let x = 20; // Ten-module quiet zone on each side.
  for (const symbol of symbols) {
    Array.from(CODE128_WIDTHS[symbol]).forEach((digit, index) => {
      const width = Number(digit) * 2;
      if (index % 2 === 0) bars.push({ x, width });
      x += width;
    });
  }
  return { text, bars, width: x + 20, format: "Code 128" };
}

export function encodeBarcode(value) {
  const text = String(value ?? "");
  return text.length >= 12 ? encodeCode128(text) || encodeCode39(text) : encodeCode39(text) || encodeCode128(text);
}

// The assigned product barcode is the preferred identifier; only fall back to the SKU if necessary.
export function encodeProductLabel(sku, barcode) {
  return encodeCode128(String(barcode ?? "")) || encodeBarcode(sku);
}

function svgMarkup(data) {
  const bars = data.bars.map(({ x, width }) =>
    `<rect x="${x}" y="4" width="${width}" height="72" fill="#000"/>`
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${data.width} 80" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Barcode ${escapeHtml(data.text)}"><rect width="${data.width}" height="80" fill="#fff"/>${bars}</svg>`;
}

// One print document for a batch; one label per selected paper page.
export function printBarcodeBatch(items, labelSize) {
  const size = SIZES.find(item => item.value === labelSize);
  const total = items.reduce((sum, item) => sum + Number(item.quantity), 0);
  if (!size || !items.length || !Number.isInteger(total) || total > 500 || items.some(item => !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || !encodeProductLabel(item.sku, item.barcode))) return false;
  const large = size.w === 297;
  const labels = items.map(item => {
    const data = encodeProductLabel(item.sku, item.barcode);
    const title = String(item.product_name || data.text);
    const font = large ? Math.min(size.h === 105 ? 43 : 62, 720 / Math.max(1, title.length)) : 7;
    const label = `<section class="sheet"><div class="label">${large ? "" : '<div class="company">GHAZA COMPUTER TR LLC</div>'}<div class="name" style="font-size:${font}pt">${escapeHtml(large ? title.toUpperCase() : title)}</div><div class="barcode" style="width:${large ? Math.min(260, Math.max(200, data.width * .23)) + 'mm' : '100%'}">${svgMarkup(data)}</div><div class="code">${escapeHtml(data.text)}</div>${data.text !== item.sku ? `<div class="sku">SKU: ${escapeHtml(item.sku)}</div>` : ""}</div></section>`;
    return label.repeat(Number(item.quantity));
  }).join("");
  const popup = window.open("", "_blank", "width=900,height=700");
  if (!popup) return false;
  popup.document.open();
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Barcode batch — ${total} labels</title><style>
    @page {size:${size.w}mm ${size.h}mm;margin:0} *{box-sizing:border-box} html,body{margin:0;padding:0;background:white;color:black;font-family:Arial,sans-serif} .sheet{width:${size.w}mm;height:${size.h}mm;padding:${large ? 3 : 1}mm;break-after:page;page-break-after:always;overflow:hidden} .sheet:last-child{break-after:auto;page-break-after:auto} .label{height:100%;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${large ? 4 : .6}mm;padding:${large ? 6 : .5}mm;${large ? 'border:.3mm solid #d1d5db;border-radius:7mm;' : ''}} .name{text-align:center;font-weight:800;overflow-wrap:anywhere;line-height:1.1} .company{font-size:7pt;font-weight:800} .barcode{height:${large ? (size.h === 105 ? 21 : 40) : Math.max(9, Math.min(18,size.h*.43))}mm;flex-shrink:0} .barcode svg{display:block;width:100%;height:100%} .code,.sku{text-align:center;overflow-wrap:anywhere;max-width:100%;font-size:${large ? 17 : 7}pt} </style></head><body>${labels}<script>window.addEventListener('load',function(){window.focus();window.print()});<\/script></body></html>`);
  popup.document.close();
  return true;
}

export default function ProductBarcode({ value, barcodeValue = "", productName = "", price = null }) {
  const [labelSize, setLabelSize] = React.useState("297x105");
  const [quantity, setQuantity] = React.useState("1");
  const sku = String(value ?? "");
  const data = encodeProductLabel(sku, barcodeValue);
  const usesStoredBarcode = Boolean(data && data.text !== sku);
  const size = SIZES.find((item) => item.value === labelSize);
  const large = size.w === 297;
  const title = String(productName || data?.text || "").trim().toUpperCase();
  const titlePt = Math.min(size.h === 105 ? 43 : 62, 720 / Math.max(1, title.length));
  const qty = Number(quantity);
  const qtyValid = Number.isInteger(qty) && qty >= 1 && qty <= 500 && String(quantity).trim() !== "";

  const download = () => {
    if (!data) return;
    const blob = new Blob([svgMarkup(data)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${data.text.replace(/[^A-Z0-9._-]/g, "_")}-barcode.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const printLabels = () => {
    if (!data || !size || !qtyValid) return;
    const printWindow = window.open("", "_blank", "width=720,height=680");
    if (!printWindow) {
      window.alert("Allow pop-ups for this site to print barcode labels.");
      return;
    }
    const priceNumber = Number(price);
    const priceLabel = price !== null && price !== undefined && String(price).trim() !== "" && Number.isFinite(priceNumber)
      ? `<div class="price">AED ${escapeHtml(priceNumber.toFixed(2))}</div>` : "";
    const skuLabel = escapeHtml(sku);
    const printedCode = escapeHtml(data.text);
    const codeLabel = usesStoredBarcode ? `<div class="sku">${printedCode}</div><div class="sku">SKU: ${skuLabel}</div>` : `<div class="sku">${skuLabel}</div>`;
    const company = "GHAZA COMPUTER TR LLC";
    const label = large ? `<div class="sheet"><div class="label large"><div class="name">${escapeHtml(title)}</div><div class="barcode">${svgMarkup(data)}</div>${codeLabel}</div></div>` : `<div class="label"><div class="company">${company}</div><div class="name">${escapeHtml(productName)}</div><div class="barcode">${svgMarkup(data)}</div>${codeLabel}${priceLabel}</div>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Print ${qty} barcode labels — ${skuLabel}</title>
      <style>
        @page { size: ${size.w}mm ${size.h}mm; margin: 0; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; font-family: Arial, sans-serif; color: #000; background: #fff; }
        .label { width: ${size.w}mm; height: ${size.h}mm; padding: 1.2mm 1.6mm; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; break-after: page; page-break-after: always; }
        .label:last-child { break-after: auto; page-break-after: auto; }
        .company { font-size: 7pt; font-weight: 800; text-align: center; line-height: 1.05; white-space: nowrap; }
        .name { width: 100%; text-align: center; font-size: 6.5pt; line-height: 1.15; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; margin-top: 0.5mm; }
        .barcode { width: 100%; height: ${Math.max(9, Math.min(18, size.h * 0.43))}mm; margin-top: 0.8mm; }
        .barcode svg { display: block; width: 100%; height: 100%; }
        .sku { font-size: 7pt; font-weight: 700; line-height: 1.1; margin-top: 0.5mm; }
        .price { font-size: 7pt; font-weight: 700; line-height: 1.1; }
        .sheet { width: ${size.w}mm; height: ${size.h}mm; padding: 3mm; break-after: page; page-break-after: always; overflow: hidden; }
        .sheet:last-child { break-after: auto; page-break-after: auto; }
        .sheet .label.large { break-after: auto; page-break-after: auto; padding: 5mm 8mm; border: 0.3mm solid #d1d5db; border-radius: 7mm; width: ${size.w - 6}mm; height: ${size.h - 6}mm; margin: 0; justify-content: center; gap: ${size.h === 105 ? 3 : 5}mm; }
        .large .name { font-size: ${titlePt}pt; font-weight: 800; line-height: 1.12; white-space: normal; overflow-wrap: anywhere; overflow: visible; margin: 0; }
        .large .barcode { width: ${Math.min(260, Math.max(200, data.width * 0.23))}mm; height: ${size.h === 105 ? 21 : 40}mm; margin-top: 0; flex-shrink: 0; }
        .large .sku { font-size: ${size.h === 105 ? 17 : 25}pt; font-weight: 400; margin-top: 0; text-align: center; overflow-wrap: anywhere; max-width: 100%; }
        @media screen { body { background: #edf2f7; } .label { background: white; margin: 8px auto; outline: 1px solid #cbd5e1; } }
        @media print { .label { margin: 0; outline: none; } }
      </style></head><body>${Array.from({ length: qty }, () => label).join("")}
      <script>window.addEventListener('load', function () { window.focus(); window.print(); });<\/script>
      </body></html>`;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  if (!data) return (
    <p className="text-sm text-amber-700 dark:text-amber-300">
      No scannable barcode is available. The SKU is unchanged; assign a product barcode to print labels.
    </p>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-white/10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Barcode preview — {data.text}</p>
          {usesStoredBarcode && <p className="mb-2 break-all text-xs text-slate-600">SKU: {sku} · Using stored product barcode</p>}
          {large && <p className="mb-3 break-words text-center text-xl font-extrabold text-black">{title}</p>}
          <svg role="img" aria-label={`${data.format} barcode ${data.text}`} viewBox={`0 0 ${data.width} 110`} className="mx-auto block h-auto w-full max-w-[780px]" preserveAspectRatio="xMidYMid meet" shapeRendering="crispEdges">
            <rect width={data.width} height="110" fill="white" />
            {data.bars.map(({ x, width }, index) => <rect key={index} x={x} y="10" width={width} height="70" fill="black" />)}
            <text x={data.width / 2} y="101" fill="black" fontSize="15" textAnchor="middle" fontFamily="Arial, sans-serif">{data.text}</text>
          </svg>
        </div>
        <div className="w-full space-y-3 lg:w-72">
          <div>
            <label htmlFor="barcode-label-size" className="mb-1 block text-xs font-semibold text-slate-700">Label size *</label>
            <select id="barcode-label-size" value={labelSize} onChange={(e) => setLabelSize(e.target.value)} required className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900">
              {SIZES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="barcode-label-qty" className="mb-1 block text-xs font-semibold text-slate-700">Number of labels *</label>
            <input id="barcode-label-qty" type="number" min="1" max="500" step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-invalid={!qtyValid} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900" />
            {!qtyValid && <p className="mt-1 text-xs text-red-600">Enter a whole number from 1 to 500.</p>}
          </div>
          <button type="button" disabled={!qtyValid} onClick={printLabels} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#eab62c] px-4 text-sm font-bold text-slate-950 hover:bg-[#dba620] disabled:cursor-not-allowed disabled:opacity-50">
            <Printer className="h-4 w-4" /> Print {qtyValid ? qty : ""} label{qty === 1 ? "" : "s"}
          </button>
          <button type="button" onClick={download} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50">
            <Download className="h-4 w-4" /> Download barcode SVG
          </button>
          <p className="text-xs text-slate-500">Choose the installed label printer in your browser's print dialog. Set paper size to match the selected label, scale to 100%, margins to none, and disable browser headers/footers. For 297 × 105 mm, use a custom paper size supported by your printer.</p>
        </div>
      </div>
    </div>
  );
}
