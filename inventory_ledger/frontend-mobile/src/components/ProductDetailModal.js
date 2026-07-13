import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Portal, Modal, Text, Button, Chip, Divider } from 'react-native-paper';

function FieldRow({ label, value }) {
  return (
    <View style={styles.fieldRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value || '—'}</Text>
    </View>
  );
}

/**
 * Drill-in for a stock-level row: the dashboard table stays lean and pressing
 * a product opens the full record (description, threshold, status) with an
 * Edit action.
 */
export default function ProductDetailModal({ visible, product, onDismiss, onEdit }) {
  if (!product) return null;
  const isLow = product.quantity <= product.low_stock_threshold;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text variant="titleMedium" style={styles.title} numberOfLines={2}>
            {product.name}
          </Text>
          <Chip compact mode="flat" style={isLow ? styles.chipDanger : styles.chipOk}
            textStyle={isLow ? styles.textDanger : styles.textSuccess}>
            {isLow ? 'LOW STOCK' : 'OK'}
          </Chip>
        </View>
        <Divider style={styles.divider} />

        <FieldRow label="Category" value={product.category_name} />
        <FieldRow label="Description" value={product.description} />
        <FieldRow label="Qty on hand" value={String(product.quantity)} />
        <FieldRow label="Low stock alert at" value={String(product.low_stock_threshold)} />

        <View style={styles.actions}>
          <Button onPress={onDismiss}>Close</Button>
          <Button mode="contained" onPress={() => onEdit(product)}>Edit</Button>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#fff', margin: 24, padding: 20, borderRadius: 8, maxWidth: 480, alignSelf: 'center', width: '100%' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  title: { flexShrink: 1 },
  divider: { marginVertical: 12 },
  fieldRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 7 },
  fieldLabel: { color: '#737373', fontSize: 13 },
  fieldValue: { color: '#171717', fontSize: 14, fontWeight: '500', flexShrink: 1, textAlign: 'right' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 },
  chipDanger: { backgroundColor: '#fef2f2' },
  chipOk: { backgroundColor: '#f0fdf4' },
  textDanger: { color: '#dc2626' },
  textSuccess: { color: '#16a34a' },
});
