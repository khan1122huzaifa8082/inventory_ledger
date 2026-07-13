import { Platform } from 'react-native';
import * as XLSX from 'xlsx';

// File export currently targets the web build (Blob download / print dialog).
// The native path (expo-sharing / expo-print / expo-file-system) lands with the
// mobile release; screens check this flag and show a toast if unsupported.
export const EXPORT_SUPPORTED = Platform.OS === 'web';

// columns: [{ key, label }], rows: array of plain objects → array-of-arrays.
function buildMatrix(columns, rows) {
  const header = columns.map((c) => c.label);
  const body = rows.map((r) => columns.map((c) => {
    const v = r[c.key];
    return v === null || v === undefined ? '' : v;
  }));
  return [header, ...body];
}

/**
 * Write a single-sheet CSV or XLSX and trigger a browser download.
 * bookType: 'csv' | 'xlsx'.
 */
export function exportSheet({ filename, sheetName = 'Sheet1', columns, rows, bookType = 'xlsx' }) {
  if (!EXPORT_SUPPORTED) throw new Error('unsupported');
  const ws = XLSX.utils.aoa_to_sheet(buildMatrix(columns, rows));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, String(sheetName).slice(0, 31));
  const ext = bookType === 'csv' ? 'csv' : 'xlsx';
  XLSX.writeFile(wb, `${filename}.${ext}`, { bookType });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sectionHtml({ heading, columns, rows }) {
  const head = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('');
  const body = rows.map((r) => (
    `<tr>${columns.map((c) => `<td>${escapeHtml(r[c.key])}</td>`).join('')}</tr>`
  )).join('');
  return `
    ${heading ? `<h2>${escapeHtml(heading)}</h2>` : ''}
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
  `;
}

/**
 * Open a print-ready window for the given sections. The browser's print dialog
 * doubles as "Save as PDF", covering both the print and PDF requirements.
 * sections: [{ heading, columns:[{key,label}], rows }].
 */
export function printReport({ title, subtitle, sections }) {
  if (!EXPORT_SUPPORTED) throw new Error('unsupported');
  const win = window.open('', '_blank');
  if (!win) throw new Error('popup-blocked');
  const body = sections.map(sectionHtml).join('');
  win.document.write(`
    <html>
      <head>
        <title>${escapeHtml(title)}</title>
        <style>
          body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #171717; padding: 24px; }
          h1 { font-size: 20px; margin: 0 0 4px; }
          h2 { font-size: 15px; margin: 24px 0 8px; }
          .subtitle { color: #737373; margin: 0 0 16px; font-size: 13px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 12px; }
          th, td { border: 1px solid #e0e0e0; padding: 6px 8px; text-align: left; }
          th { background: #f5f5f5; }
          @media print { button { display: none; } }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="subtitle">${escapeHtml(subtitle)}</p>` : ''}
        ${body}
      </body>
    </html>
  `);
  win.document.close();
  win.focus();
  // Give the new document a tick to lay out before invoking print.
  setTimeout(() => win.print(), 250);
}
