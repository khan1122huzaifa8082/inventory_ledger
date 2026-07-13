import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Card, Text, TextInput, Button, IconButton } from 'react-native-paper';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastProvider';
import SearchableSelect from '../components/SearchableSelect';
import QuickAddProductModal from '../components/QuickAddProductModal';
import ImportStockInModal from '../components/ImportStockInModal';
import useBreakpoint from '../hooks/useBreakpoint';

export default function StockIn() {
  const { products, createTransactions, fetchTransactions, dataVersion } = useApp();
  const { showToast } = useToast();
  const { isSm } = useBreakpoint();
  const [recentIn, setRecentIn] = useState([]);
  const [importOpen, setImportOpen] = useState(false);

  // Pull only the 8 most recent stock-ins from the server (re-fetch whenever a
  // transaction changes) instead of scanning the whole in-memory ledger.
  useEffect(() => {
    let cancelled = false;
    fetchTransactions({ transaction_type: 'IN', page_size: 8 })
      .then((data) => { if (!cancelled) setRecentIn(data.results || []); })
      .catch(() => { if (!cancelled) setRecentIn([]); });
    return () => { cancelled = true; };
  }, [fetchTransactions, dataVersion]);
  const [rows, setRows] = useState([{ productId: null, quantity: '' }]);
  const [submitting, setSubmitting] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddSeed, setQuickAddSeed] = useState('');
  const [quickAddRowIndex, setQuickAddRowIndex] = useState(null);

  const addRow = () => setRows([...rows, { productId: null, quantity: '' }]);

  const updateRow = (index, field, value) => {
    const newRows = [...rows];
    newRows[index] = { ...newRows[index], [field]: value };
    setRows(newRows);
  };

  const removeRow = (index) => {
    if (rows.length > 1) setRows(rows.filter((_, i) => i !== index));
  };

  const openQuickAdd = (index, typed) => {
    setQuickAddRowIndex(index);
    setQuickAddSeed(typed);
    setQuickAddOpen(true);
  };

  const handleProductCreated = (product) => {
    if (quickAddRowIndex !== null) updateRow(quickAddRowIndex, 'productId', product.id);
  };

  const handleSubmit = async () => {
    const validRows = rows.filter((r) => r.productId && r.quantity && parseInt(r.quantity, 10) > 0);
    if (validRows.length === 0) {
      showToast('Please fill in at least one valid row.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createTransactions(
        validRows.map((row) => ({
          product: row.productId,
          transaction_type: 'IN',
          quantity: parseInt(row.quantity, 10),
        }))
      );
      if (result.ok) {
        // All rows applied atomically — safe to clear the form.
        setRows([{ productId: null, quantity: '' }]);
        showToast('Stock-In recorded successfully!', 'success');
      } else {
        // Nothing was applied; keep the rows so the user can fix and retry.
        showToast(result.error, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, isSm && styles.containerSm]}>
      <View style={styles.columns}>
        <Card style={[styles.formCard, isSm && styles.formCardSm]}>
          <Card.Content>
            <View style={styles.headerRow}>
              <Text variant="titleMedium" style={styles.title}>Record Stock-In</Text>
              <Button icon="file-upload" onPress={() => setImportOpen(true)}>Import from file</Button>
            </View>
            <Text style={styles.subtitle}>Log a bulk delivery. Add a row for each product received, or import a sheet.</Text>

            {rows.map((row, idx) => (
              <View key={idx} style={styles.row}>
                <SearchableSelect
                  testID={`stockin-product-${idx}`}
                  label="Product"
                  items={products}
                  getDescription={(p) => p.description}
                  value={row.productId}
                  onSelect={(item) => updateRow(idx, 'productId', item.id)}
                  addNewLabel="+ Add new product"
                  onAddNew={(typed) => openQuickAdd(idx, typed)}
                  style={styles.productField}
                />
                <TextInput
                  mode="outlined"
                  label="Qty"
                  keyboardType="numeric"
                  value={row.quantity}
                  onChangeText={(v) => updateRow(idx, 'quantity', v)}
                  style={styles.qtyField}
                />
                <IconButton icon="close" disabled={rows.length === 1} onPress={() => removeRow(idx)} />
              </View>
            ))}

            <View style={styles.actionRow}>
              <Button onPress={addRow}>+ Add Row</Button>
              <Button mode="contained" onPress={handleSubmit} loading={submitting} disabled={submitting}>
                Submit
              </Button>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.activityCard}>
          <Card.Content>
            <Text variant="titleMedium" style={styles.title}>Recent Stock-In</Text>
            {recentIn.length === 0 ? (
              <Text style={styles.emptyText}>No stock-in activity yet.</Text>
            ) : (
              recentIn.map((t) => (
                <View key={t.id} style={styles.activityRow}>
                  <Text style={styles.activityProduct}>{t.product_name}</Text>
                  <Text style={styles.activityMeta}>
                    +{t.quantity} · {new Date(t.date).toLocaleDateString()}
                  </Text>
                </View>
              ))
            )}
          </Card.Content>
        </Card>
      </View>

      <QuickAddProductModal
        visible={quickAddOpen}
        initialName={quickAddSeed}
        onDismiss={() => setQuickAddOpen(false)}
        onCreated={handleProductCreated}
      />

      <ImportStockInModal visible={importOpen} onDismiss={() => setImportOpen(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, paddingBottom: 48 },
  containerSm: { padding: 12 },
  columns: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  formCard: { flex: 2, minWidth: 420 },
  formCardSm: { minWidth: '100%' },
  activityCard: { flex: 1, minWidth: 260 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' },
  title: { marginBottom: 4 },
  subtitle: { color: '#737373', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  productField: { flex: 3, minWidth: 180 },
  qtyField: { flex: 1, minWidth: 70 },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  activityRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f5f5f5' },
  activityProduct: { fontSize: 14, fontWeight: '600', color: '#171717' },
  activityMeta: { fontSize: 12, color: '#737373', marginTop: 2 },
  emptyText: { color: '#737373', fontStyle: 'italic' },
});
