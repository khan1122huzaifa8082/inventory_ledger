import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Portal, Modal, Text, TextInput, Button, HelperText, SegmentedButtons } from 'react-native-paper';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastProvider';

/**
 * Correct a mistaken ledger row. The product isn't editable here (if the wrong
 * product was picked, delete the row and re-enter) but the manager can fix the
 * direction (In/Out), quantity, person, and reason — the common mistakes.
 */
export default function EditTransactionModal({ visible, transaction, onDismiss }) {
  const { updateTransaction } = useApp();
  const { showToast } = useToast();
  const [type, setType] = useState('IN');
  const [quantity, setQuantity] = useState('');
  const [person, setPerson] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible && transaction) {
      setType(transaction.transaction_type);
      setQuantity(String(transaction.quantity));
      setPerson(transaction.person ?? '');
      setReason(transaction.reason ?? '');
      setError('');
    }
  }, [visible, transaction]);

  const handleSave = async () => {
    const qty = parseInt(quantity, 10);
    if (!qty || qty <= 0) return setError('Quantity must be greater than zero.');

    setSaving(true);
    setError('');
    const result = await updateTransaction(transaction.id, {
      transaction_type: type,
      quantity: qty,
      person: type === 'OUT' ? person.trim() : '',
      reason: reason.trim() || null,
    });
    setSaving(false);

    if (result.ok) {
      showToast('Transaction corrected.', 'success');
      onDismiss();
    } else {
      // e.g. the correction would push the product negative.
      setError(result.error);
    }
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.title}>Correct Transaction</Text>
        {transaction ? (
          <Text style={styles.subtitle}>{transaction.product_name}</Text>
        ) : null}

        <SegmentedButtons
          value={type}
          onValueChange={setType}
          style={styles.field}
          buttons={[
            { value: 'IN', label: 'Stock-In' },
            { value: 'OUT', label: 'Stock-Out' },
          ]}
        />
        <TextInput
          mode="outlined"
          label="Quantity"
          keyboardType="numeric"
          value={quantity}
          onChangeText={setQuantity}
          style={styles.field}
        />
        {type === 'OUT' && (
          <TextInput
            mode="outlined"
            label="Person / Dept"
            value={person}
            onChangeText={setPerson}
            style={styles.field}
          />
        )}
        <TextInput
          mode="outlined"
          label="Reason (optional)"
          value={reason}
          onChangeText={setReason}
          style={styles.field}
        />
        <HelperText type="error" visible={!!error}>{error}</HelperText>
        <View style={styles.actions}>
          <Button onPress={onDismiss} disabled={saving}>Cancel</Button>
          <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>Save</Button>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#fff', margin: 24, padding: 20, borderRadius: 8, maxWidth: 420, alignSelf: 'center', width: '100%' },
  title: { marginBottom: 4 },
  subtitle: { color: '#737373', marginBottom: 12 },
  field: { marginBottom: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
});
