import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Portal, Modal, Text, Button, DataTable, Chip, ActivityIndicator } from 'react-native-paper';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastProvider';
import { IMPORT_SUPPORTED, pickSpreadsheet, mapImportRows } from '../utils/importUtils';

/**
 * Bulk Stock-In from a spreadsheet. Flow: pick file → auto-parse & match
 * products → user verifies the preview → submit the valid rows through the
 * atomic bulk endpoint (all-or-nothing).
 */
export default function ImportStockInModal({ visible, onDismiss }) {
  const { products, createTransactions } = useApp();
  const { showToast } = useToast();
  const [fileName, setFileName] = useState('');
  const [entries, setEntries] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setFileName('');
    setEntries(null);
    setParsing(false);
    setSubmitting(false);
  };

  const close = () => {
    reset();
    onDismiss();
  };

  const handlePick = async () => {
    if (!IMPORT_SUPPORTED) {
      showToast('File import is available in the web app; the native build will add it.', 'info');
      return;
    }
    setParsing(true);
    try {
      const picked = await pickSpreadsheet();
      if (!picked) return; // cancelled
      if (!picked.rows.length) {
        showToast('That file has no rows.', 'error');
        return;
      }
      const { productKey, quantityKey, entries: mapped } = mapImportRows(picked.rows, products);
      if (!productKey || !quantityKey) {
        showToast('Could not find "Product" and "Quantity" columns in that file.', 'error');
        return;
      }
      setFileName(picked.fileName);
      setEntries(mapped);
    } catch (err) {
      showToast('Could not read that file. Use a .csv or .xlsx export.', 'error');
    } finally {
      setParsing(false);
    }
  };

  const validEntries = entries ? entries.filter((e) => e.valid) : [];
  const invalidCount = entries ? entries.length - validEntries.length : 0;

  const handleSubmit = async () => {
    if (validEntries.length === 0) return;
    setSubmitting(true);
    const result = await createTransactions(
      validEntries.map((e) => ({
        product: e.matched.id,
        transaction_type: 'IN',
        quantity: e.quantity,
      }))
    );
    setSubmitting(false);
    if (result.ok) {
      showToast(`Imported ${validEntries.length} stock-in row(s).`, 'success');
      close();
    } else {
      showToast(result.error, 'error');
    }
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={close} contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.title}>Import Stock-In from File</Text>
        <Text style={styles.subtitle}>
          Upload a CSV or Excel file with "Product" and "Quantity" columns. Product names must match
          existing products. Review the preview, then confirm.
        </Text>

        <View style={styles.pickRow}>
          <Button mode="outlined" icon="file-upload" onPress={handlePick} disabled={parsing || submitting}>
            {entries ? 'Choose a different file' : 'Choose file'}
          </Button>
          {parsing ? <ActivityIndicator style={{ marginLeft: 12 }} /> : null}
          {fileName ? <Text style={styles.fileName}>{fileName}</Text> : null}
        </View>

        {entries ? (
          <>
            <View style={styles.summaryRow}>
              <Chip compact style={styles.okChip} textStyle={styles.okText}>
                {validEntries.length} ready
              </Chip>
              {invalidCount > 0 ? (
                <Chip compact style={styles.badChip} textStyle={styles.badText}>
                  {invalidCount} with issues (skipped)
                </Chip>
              ) : null}
            </View>

            <ScrollView style={styles.previewScroll}>
              <DataTable>
                <DataTable.Header>
                  <DataTable.Title style={styles.rowCol}>#</DataTable.Title>
                  <DataTable.Title style={{ flex: 3 }}>Product (from file)</DataTable.Title>
                  <DataTable.Title numeric style={styles.qtyCol}>Qty</DataTable.Title>
                  <DataTable.Title style={{ flex: 2 }}>Status</DataTable.Title>
                </DataTable.Header>
                {entries.map((e) => (
                  <DataTable.Row key={e.index}>
                    <DataTable.Cell style={styles.rowCol}>{e.index}</DataTable.Cell>
                    <DataTable.Cell style={{ flex: 3 }}>{e.rawName || '—'}</DataTable.Cell>
                    <DataTable.Cell numeric style={styles.qtyCol}>{String(e.quantity)}</DataTable.Cell>
                    <DataTable.Cell style={{ flex: 2 }}>
                      <Text style={e.valid ? styles.okText : styles.badText}>
                        {e.valid ? 'Ready' : e.status}
                      </Text>
                    </DataTable.Cell>
                  </DataTable.Row>
                ))}
              </DataTable>
            </ScrollView>
          </>
        ) : null}

        <View style={styles.actions}>
          <Button onPress={close} disabled={submitting}>Cancel</Button>
          <Button
            mode="contained"
            onPress={handleSubmit}
            loading={submitting}
            disabled={submitting || validEntries.length === 0}
          >
            {validEntries.length > 0 ? `Import ${validEntries.length} row(s)` : 'Import'}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#fff', margin: 24, padding: 20, borderRadius: 8, maxWidth: 640, alignSelf: 'center', width: '100%', maxHeight: '85%' },
  title: { marginBottom: 4 },
  subtitle: { color: '#737373', marginBottom: 16 },
  pickRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  fileName: { color: '#404040', fontSize: 13, marginLeft: 4 },
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  previewScroll: { maxHeight: 320 },
  rowCol: { flex: 0.5 },
  qtyCol: { flex: 0.8, paddingRight: 12 },
  okChip: { backgroundColor: '#f0fdf4' },
  badChip: { backgroundColor: '#fef2f2' },
  okText: { color: '#16a34a' },
  badText: { color: '#dc2626' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 },
});
