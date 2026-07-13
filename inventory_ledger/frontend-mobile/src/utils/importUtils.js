import { Platform } from 'react-native';
import * as XLSX from 'xlsx';

// Like export, file import is web-only for now; the native build will use
// expo-document-picker + expo-file-system to feed the same parsing/mapping.
export const IMPORT_SUPPORTED = Platform.OS === 'web';

/**
 * Open the browser file picker and parse the chosen CSV/XLSX. Resolves to
 * { fileName, rows } where rows is an array of header-keyed objects, or null if
 * the user cancels.
 */
export function pickSpreadsheet() {
  return new Promise((resolve, reject) => {
    if (!IMPORT_SUPPORTED) return reject(new Error('unsupported'));
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.xlsx,.xls';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const wb = XLSX.read(data, { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
          resolve({ fileName: file.name, rows });
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('read-failed'));
      reader.readAsArrayBuffer(file);
    };
    input.click();
  });
}

const findKey = (obj, re) => Object.keys(obj).find((k) => re.test(k));

/**
 * Map raw sheet rows to import candidates against existing products.
 * Returns { productKey, quantityKey, entries } where each entry carries the
 * matched product (or null) and a status so the user can verify before import.
 */
export function mapImportRows(rows, products) {
  const sample = rows[0] || {};
  const productKey = findKey(sample, /product|item|name|description/i);
  const quantityKey = findKey(sample, /qty|quantity|amount|count|stock/i);

  const byName = new Map(products.map((p) => [String(p.name).trim().toLowerCase(), p]));

  const entries = rows.map((row, i) => {
    const rawName = String(productKey ? row[productKey] : '').trim();
    const rawQty = quantityKey ? row[quantityKey] : '';
    const qty = parseInt(rawQty, 10);
    const matched = byName.get(rawName.toLowerCase()) || null;

    let status = 'ok';
    if (!rawName) status = 'Missing product name';
    else if (!matched) status = 'Unknown product';
    else if (!qty || qty <= 0) status = 'Invalid quantity';

    return {
      index: i + 1,
      rawName,
      quantity: Number.isNaN(qty) ? rawQty : qty,
      matched,
      valid: status === 'ok',
      status,
    };
  });

  return { productKey, quantityKey, entries };
}
