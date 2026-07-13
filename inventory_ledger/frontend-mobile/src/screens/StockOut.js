import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Card, Text, TextInput, Button, IconButton } from 'react-native-paper';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastProvider';
import SearchableSelect from '../components/SearchableSelect';
import useBreakpoint from '../hooks/useBreakpoint';

export default function StockOut() {
  const { products, createTransactions, fetchTransactions, dataVersion } = useApp();
  const { showToast } = useToast();
  const { isSm } = useBreakpoint();
  const [rows, setRows] = useState([{ productId: null, quantity: '', person: '', reason: '' }]);
  const [submitting, setSubmitting] = useState(false);
  const [recentOut, setRecentOut] = useState([]);

  const inStockProducts = products.filter((p) => p.quantity > 0);

  // Only the 8 most recent stock-outs, fetched from the server.
  useEffect(() => {
    let cancelled = false;
    fetchTransactions({ transaction_type: 'OUT', page_size: 8 })
      .then((data) => { if (!cancelled) setRecentOut(data.results || []); })
      .catch(() => { if (!cancelled) setRecentOut([]); });
    return () => { cancelled = true; };
  }, [fetchTransactions, dataVersion]);

  const addRow = () => setRows([...rows, { productId: null, quantity: '', person: '', reason: '' }]);

  const updateRow = (index, field, value) => {
    const newRows = [...rows];
    newRows[index] = { ...newRows[index], [field]: value };
    setRows(newRows);
  };

  const removeRow = (index) => {
    if (rows.length > 1) setRows(rows.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    const validRows = rows.filter(
      (r) => r.productId && r.quantity && r.person.trim() && parseInt(r.quantity, 10) > 0
    );
    if (validRows.length === 0) {
      showToast('Please fill in at least one valid row (Product, Qty, and Person are required).', 'error');
      return;
    }

    // Fast client-side guard for immediate feedback. The backend re-checks and
    // is the real source of truth (see the atomic bulk endpoint).
    for (const row of validRows) {
      const product = products.find((p) => p.id === row.productId);
      if (product && parseInt(row.quantity, 10) > product.quantity) {
        showToast(`Cannot dispatch ${row.quantity} of ${product.name}. Only ${product.quantity} in stock.`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = await createTransactions(
        validRows.map((row) => ({
          product: row.productId,
          transaction_type: 'OUT',
          quantity: parseInt(row.quantity, 10),
          person: row.person.trim(),
          reason: row.reason.trim() || null,
        }))
      );
      if (result.ok) {
        setRows([{ productId: null, quantity: '', person: '', reason: '' }]);
        showToast('Stock-Out recorded successfully!', 'success');
      } else {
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
            <Text variant="titleMedium" style={styles.title}>Record Stock-Out</Text>
            <Text style={styles.subtitle}>Only in-stock items are shown. Reason is optional.</Text>

            {rows.map((row, idx) => (
              <View key={idx} style={styles.row}>
                <SearchableSelect
                  label="Product"
                  items={inStockProducts}
                  getLabel={(p) => `${p.name} (${p.quantity} avail)`}
                  getDescription={(p) => p.description}
                  value={row.productId}
                  onSelect={(item) => updateRow(idx, 'productId', item.id)}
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
                <TextInput
                  mode="outlined"
                  label="Person / Dept"
                  value={row.person}
                  onChangeText={(v) => updateRow(idx, 'person', v)}
                  style={styles.personField}
                />
                <TextInput
                  mode="outlined"
                  label="Reason (optional)"
                  value={row.reason}
                  onChangeText={(v) => updateRow(idx, 'reason', v)}
                  style={styles.reasonField}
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
            <Text variant="titleMedium" style={styles.title}>Recent Stock-Out</Text>
            {recentOut.length === 0 ? (
              <Text style={styles.emptyText}>No stock-out activity yet.</Text>
            ) : (
              recentOut.map((t) => (
                <View key={t.id} style={styles.activityRow}>
                  <Text style={styles.activityProduct}>{t.product_name}</Text>
                  <Text style={styles.activityMeta}>
                    -{t.quantity} · {t.person}{t.reason ? ` · ${t.reason}` : ''}
                  </Text>
                  <Text style={styles.activityDate}>{new Date(t.date).toLocaleDateString()}</Text>
                </View>
              ))
            )}
          </Card.Content>
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, paddingBottom: 48 },
  containerSm: { padding: 12 },
  columns: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  formCard: { flex: 2, minWidth: 480 },
  formCardSm: { minWidth: '100%' },
  activityCard: { flex: 1, minWidth: 260 },
  title: { marginBottom: 4 },
  subtitle: { color: '#737373', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  productField: { flex: 3, minWidth: 180 },
  qtyField: { flex: 1, minWidth: 70 },
  personField: { flex: 2, minWidth: 140 },
  reasonField: { flex: 2, minWidth: 140 },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  activityRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f5f5f5' },
  activityProduct: { fontSize: 14, fontWeight: '600', color: '#171717' },
  activityMeta: { fontSize: 12, color: '#737373', marginTop: 2 },
  activityDate: { fontSize: 11, color: '#a3a3a3', marginTop: 2 },
  emptyText: { color: '#737373', fontStyle: 'italic' },
});
