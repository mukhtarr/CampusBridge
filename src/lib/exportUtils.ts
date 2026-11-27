import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  // Neutralize spreadsheet formula injection characters
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function exportToPDF(params: {
  filename: string;
  title: string;
  subtitle: string;
  summaryItems: Array<{ label: string; value: string | number }>;
  headers: string[];
  rows: Array<Array<string | number>>;
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(params.title, 40, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(params.subtitle, 40, 62);
  doc.text(`Generated on ${new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}`, 40, 76);

  if (params.summaryItems.length > 0) {
    let xPos = 40;
    const yPos = 98;
    params.summaryItems.slice(0, 5).forEach((item) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label.toUpperCase(), xPos, yPos);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(String(item.value), xPos, yPos + 15);
      xPos += 145;
    });
  }

  autoTable(doc, {
    startY: params.summaryItems.length > 0 ? 132 : 95,
    head: [params.headers],
    body: params.rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: {
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 40, right: 40 },
  });

  const outName = params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`;
  doc.save(outName);
}
