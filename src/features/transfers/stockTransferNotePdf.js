import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const text = (value, fallback = "—") => String(value ?? "").trim() || fallback;
const quantity = (value) => Number(value || 0);

/** A stock movement document, NOT a tax invoice. No client-supplied stock data is trusted. */
export function downloadStockTransferNote(transfer, { receipt = false } = {}) {
  if (!transfer || !["IN_TRANSIT", "DISPATCHED", "RECEIVED"].includes(String(transfer.status).toUpperCase())) {
    throw new Error("The transfer note is available after dispatch.");
  }
  if (receipt && String(transfer.status).toUpperCase() !== "RECEIVED") {
    throw new Error("A receiving invoice is available only after the transfer has been received.");
  }
  const isReceipt = receipt || String(transfer.status).toUpperCase() === "RECEIVED";
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 13;
  const items = Array.isArray(transfer.items) ? transfer.items : transfer.items?.results || [];
  const sent = items.reduce((sum, row) => sum + quantity(row.dispatched_quantity), 0);
  const received = items.reduce((sum, row) => sum + quantity(row.received_quantity), 0);
  const fromName = [transfer.from_branch_name || transfer.from_branch?.branch_name, transfer.from_branch_code || transfer.from_branch?.branch_code].filter(Boolean).join(" / ") || "—";
  const toName = [transfer.to_branch_name || transfer.to_branch?.branch_name, transfer.to_branch_code || transfer.to_branch?.branch_code].filter(Boolean).join(" / ") || "—";
  const number = text(transfer.transfer_number, "TRANSFER");
  const date = text(transfer.dispatch_date || transfer.transfer_date);

  // Wordmark / company letterhead
  doc.setFont("helvetica", "bold");
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(31); doc.text("GC", margin, 25);
  doc.setDrawColor(216, 0, 27); doc.setLineWidth(1.4); doc.line(31, 21, 35, 21);
  doc.setDrawColor(140, 140, 140); doc.setLineWidth(.35); doc.line(39, 11, 39, 31);
  doc.setFontSize(16); doc.text("GHAZA COMPUTER TR. L.L.C", 44, 17);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.4);
  doc.text("Shop No. 7, J & P Signal, Sharjah, UAE", 44, 23);
  doc.text("+971 6 5424010  |  ghazacomp@gmail.com", 44, 29);

  doc.setFillColor(238, 239, 241); doc.roundedRect(margin, 36, pageWidth - margin * 2, 15, 1.5, 1.5, "F");
  doc.setFillColor(220, 0, 25); doc.rect(pageWidth - margin - 6, 36, 2.5, 15, "F");
  doc.setTextColor(20, 20, 20); doc.setFont("helvetica", "bold"); doc.setFontSize(16);
  doc.text(isReceipt ? "STOCK RECEIVING INVOICE" : "STOCK TRANSFER NOTE", margin + 4, 46.5);

  function field(label, value, x, y, width) {
    doc.setDrawColor(174, 177, 185); doc.setLineWidth(.25);
    doc.rect(x, y, width, 21);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.3); doc.text(label, x + 3, y + 6);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.2);
    const lines = doc.splitTextToSize(text(value), width - 6).slice(0, 2);
    doc.text(lines, x + 3, y + 12);
  }
  const half = (pageWidth - 2 * margin) / 2;
  field("TRANSFER NO.", number, margin, 56, half);
  field(isReceipt ? "RECEIVED DATE" : "DISPATCH DATE", isReceipt ? transfer.received_date : date, margin + half, 56, half);
  field("SENDER BRANCH", fromName, margin, 77, half);
  field("RECEIVER BRANCH", toName, margin + half, 77, half);

  const tableRows = items.map((row, index) => [
    String(index + 1),
    text(row.sku),
    [text(row.product_name), row.variant_label ? text(row.variant_label) : ""].filter(Boolean).join(" / "),
    text(row.source_rack_code),
    text(row.destination_rack_code, isReceipt ? "—" : "Pending"),
    String(quantity(row.dispatched_quantity)),
    String(quantity(row.received_quantity)),
  ]);
  autoTable(doc, {
    startY: 103,
    head: [["No.", "SKU", "Product description", "From rack", "To rack", "Sent", "Received"]],
    body: [...tableRows, ["", "", "TOTAL QUANTITY", "", "", String(sent), String(received)]],
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9, cellPadding: 3, lineColor: [180, 183, 189], lineWidth: .2, textColor: [28, 33, 40] },
    headStyles: { fillColor: [39, 42, 46], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 27 }, 3: { cellWidth: 23 }, 4: { cellWidth: 23 }, 5: { cellWidth: 16, halign: "center" }, 6: { cellWidth: 19, halign: "center" } },
    margin: { left: margin, right: margin, bottom: 75 },
    didParseCell: (data) => {
      if (data.section === "body" && data.row.index === tableRows.length) {
        data.cell.styles.fillColor = [238, 239, 241];
        data.cell.styles.fontStyle = "bold";
      }
    },
  });
  let y = doc.lastAutoTable.finalY + 10;
  if (y > 223) { doc.addPage(); y = 21; }
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text("REMARKS / DISCREPANCIES", margin + 2, y);
  y += 7; doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
  const remarks = text(transfer.notes, "No remarks recorded.");
  doc.text(doc.splitTextToSize(remarks, pageWidth - 2 * margin - 4).slice(0, 3), margin + 2, y);
  y += 17;
  if (y > 233) { doc.addPage(); y = 23; }
  const col = (pageWidth - 2 * margin) / 3;
  ["Prepared by", "Collected by", "Received by"].forEach((label, index) => {
    const x = margin + index * col;
    doc.setFillColor(239, 240, 242); doc.rect(x, y, col, 11, "F");
    doc.setDrawColor(170, 170, 170); doc.rect(x, y, col, 40);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(label, x + 3, y + 7);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    const person = index === 0 ? transfer.requested_by_name : index === 1 ? transfer.dispatched_by_name : transfer.received_by_name;
    doc.text(`Name: ${text(person, "_________________")}`.slice(0, 33), x + 3, y + 19);
    doc.text("Signature: ______________", x + 3, y + 28);
    doc.text(`Date: ${index === 2 ? text(transfer.received_date, "___________") : index === 1 ? text(transfer.dispatch_date, "___________") : date}`.slice(0, 31), x + 3, y + 36);
  });
  doc.setFont("helvetica", "italic"); doc.setFontSize(8); doc.setTextColor(90, 90, 90);
  doc.text("For internal inventory control only. Not a tax invoice.", margin + 2, y + 48);
  doc.setDrawColor(216, 0, 27); doc.setLineWidth(.6); doc.line(margin, y + 53, pageWidth - margin, y + 53);
  doc.save(`${isReceipt ? "Stock-Receiving-Invoice" : "Stock-Transfer-Note"}-${number.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`);
}
