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
 * Django-admin-style drill-in: the ledger table stays lean (date, product,
 * type, qty) and pressing a row opens this full record with every field plus
 * the Edit / Delete actions.
 */
export default function TransactionDetailModal({ visible, transaction, onDismiss, onEdit, onDelete }) {
  if (!transaction) return null;
  const isIn = transaction.transaction_type === 'IN';

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text variant="titleMedium" style={styles.title} numberOfLines={2}>
            {transaction.product_name}
          </Text>
          <Chip compact mode="flat" style={isIn ? styles.chipIn : styles.chipOut}
            textStyle={isIn ? styles.chipTextIn : styles.chipTextOut}>
            {isIn ? 'Stock-In' : 'Stock-Out'}
          </Chip>
        </View>
        <Divider style={styles.divider} />

        <FieldRow label="Date" value={new Date(transaction.date).toLocaleString()} />
        <FieldRow label="Category" value={transaction.category_name} />
        <FieldRow label="Quantity" value={String(transaction.quantity)} />
        <FieldRow label="Person / Dept" value={transaction.person} />
        <FieldRow label="Reason" value={transaction.reason} />
        <FieldRow label="Recorded by" value={transaction.created_by_username} />

        <View style={styles.actions}>
          <Button textColor="#dc2626" onPress={() => onDelete(transaction)}>Delete</Button>
          <View style={styles.actionsRight}>
            <Button onPress={onDismiss}>Close</Button>
            <Button mode="contained" onPress={() => onEdit(transaction)}>Edit</Button>
          </View>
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
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  actionsRight: { flexDirection: 'row', gap: 8 },
  chipIn: { backgroundColor: '#171717' },
  chipOut: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#a3a3a3' },
  chipTextIn: { color: '#fff' },
  chipTextOut: { color: '#171717' },
});
