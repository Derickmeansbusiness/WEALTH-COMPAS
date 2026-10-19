import type { ReportModel } from './reportData';
import { toCSV, downloadText, downloadBlob } from '@/lib/csv';
import { appConfig } from '@/config/app.config';

function slug(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
export function reportFileBase(r: ReportModel, periodStart: string) {
  return `wealth-compass-${slug(r.title.replace(/report|statement|summary|analysis|review/gi, '').trim() || r.id)}-${periodStart.slice(0, 7)}`;
}

export function exportCSV(r: ReportModel, periodStart: string) {
  const rows: (string | number)[][] = [[r.title], [`Period: ${r.periodLabel}`], [`Generated: ${new Date(r.generatedAt).toISOString()}`], [`Currency: ${r.currency}`], []];
  rows.push(['Key figures']);
  for (const k of r.kpis) rows.push([k.label, k.value, k.sub ?? '']);
  for (const t of r.tables) { rows.push([], [t.title], t.columns); for (const row of t.rows) rows.push(row); }
  if (r.highlights.length) { rows.push([], ['Highlights']); for (const h of r.highlights) rows.push([h]); }
  rows.push([], ['Notes']); for (const n of r.notes) rows.push([n]);
  downloadText(toCSV(rows), `${reportFileBase(r, periodStart)}.csv`, 'text/csv;charset=utf-8');
}

/** PDF via jsPDF + autoTable, loaded lazily so the pdf chunk is only fetched on demand. */
export async function exportPDF(r: ReportModel, periodStart: string) {
  const [{ jsPDF }, tableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = tableMod.default ?? tableMod.autoTable;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const margin = 40;
  doc.setFillColor(16, 29, 48); doc.rect(0, 0, W, 70, 'F');
  doc.setTextColor(217, 188, 118); doc.setFontSize(9); doc.text(`${appConfig.app.name.toUpperCase()} · ${appConfig.app.edition}`, margin, 26);
  doc.setTextColor(255, 255, 255); doc.setFontSize(18); doc.text(r.title, margin, 50);
  doc.setTextColor(100, 116, 139); doc.setFontSize(10);
  doc.text(`Period: ${r.periodLabel}   ·   Reporting currency: ${r.currency}   ·   Generated: ${new Date(r.generatedAt).toLocaleString()}`, margin, 90);
  let y = 108;
  if (r.kpis.length) {
    const colW = (W - margin * 2) / Math.min(4, r.kpis.length);
    r.kpis.forEach((k, i) => {
      const x = margin + (i % 4) * colW; const yy = y + Math.floor(i / 4) * 52;
      doc.setFillColor(243, 245, 242); doc.roundedRect(x, yy, colW - 8, 44, 6, 6, 'F');
      doc.setTextColor(100, 116, 139); doc.setFontSize(8); doc.text(k.label.toUpperCase(), x + 8, yy + 14);
      doc.setTextColor(16, 29, 48); doc.setFontSize(13); doc.text(k.value, x + 8, yy + 30);
      if (k.sub) { doc.setFontSize(7); doc.setTextColor(100, 116, 139); doc.text(k.sub.slice(0, 48), x + 8, yy + 40); }
    });
    y += Math.ceil(r.kpis.length / 4) * 52 + 10;
  }
  if (r.highlights.length) {
    doc.setTextColor(8, 127, 99); doc.setFontSize(11); doc.text('Highlights', margin, y); y += 6;
    doc.setTextColor(16, 29, 48); doc.setFontSize(9);
    for (const h of r.highlights) { const lines = doc.splitTextToSize(`• ${h}`, W - margin * 2) as string[]; doc.text(lines, margin, y + 12); y += 12 * lines.length; }
    y += 10;
  }
  for (const t of r.tables) {
    if (y > H - 140) { doc.addPage(); y = 60; }
    doc.setFontSize(10); doc.setTextColor(16, 29, 48); doc.text(t.title, margin, y);
    autoTable(doc, {
      startY: y + 6,
      head: [t.columns],
      body: t.rows.length ? t.rows.map((row) => row.map((c) => String(c))) : [['No records in this period']],
      margin: { left: margin, right: margin, bottom: 56 },
      styles: { fontSize: 8, cellPadding: 4, textColor: [16, 29, 48] },
      headStyles: { fillColor: [8, 127, 99], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 249, 247] },
      columnStyles: Object.fromEntries((t.align ?? []).map((a, i) => [i, { halign: a }])),
    });
    const last = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    y = (last?.finalY ?? y) + 22;
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7); doc.setTextColor(100, 116, 139);
    const foot = doc.splitTextToSize(`${r.notes.join(' ')} ${appConfig.legal.disclaimer}`, W - margin * 2) as string[];
    doc.text(foot.slice(0, 3), margin, H - 36);
    doc.text(`Page ${i} of ${pages}`, W - margin, H - 14, { align: 'right' });
  }
  downloadBlob(doc.output('blob'), `${reportFileBase(r, periodStart)}.pdf`);
}
