import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Portal, Modal, Text, TextInput, Button, HelperText } from 'react-native-paper';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastProvider';
import SearchableSelect from './SearchableSelect';

/**
 * Edit an existing product's master data (name, description, category, alert
 * threshold). Quantity is intentionally NOT editable here — stock only moves
 * through Stock-In / Stock-Out so the ledger stays the single source of truth.
 */
export default function EditProductModal({ visible, product, onDismiss }) {
  const { categories, updateProduct } = useApp();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(null);
  const [threshold, setThreshold] = useState('10');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible && product) {
      setName(product.name ?? '');
      setDescription(product.description ?? '');
      setCategoryId(product.category ?? null);
      setThreshold(String(product.low_stock_threshold ?? 10));
      setError('');
    }
  }, [visible, product]);

  const handleSave = async () => {
    if (!name.trim()) return setError('Product name is required.');
    if (!categoryId) return setError('Please select a category.');
    setSaving(true);
    setError('');
    try {
      await updateProduct(product.id, {
        name: name.trim(),
        description: description.trim(),
        category: categoryId,
        low_stock_threshold: parseInt(threshold, 10) || 0,
      });
      showToast('Product updated.', 'success');
      onDismiss();
    } catch (err) {
      setError('Could not update product. The name may already be in use.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.title}>Edit Product</Text>
        <TextInput
          mode="outlined"
          label="Product name"
          value={name}
          onChangeText={setName}
          style={styles.field}
        />
        <TextInput
          mode="outlined"
          label="Description (optional)"
          placeholder="e.g., Bathroom roll / CEO premium"
          value={description}
          onChangeText={setDescription}
          style={styles.field}
        />
        <SearchableSelect
          label="Category"
          items={categories}
          value={categoryId}
          onSelect={(item) => setCategoryId(item.id)}
          style={styles.field}
        />
        <TextInput
          mode="outlined"
          label="Low stock threshold"
          value={threshold}
          onChangeText={setThreshold}
          keyboardType="numeric"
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
  title: { marginBottom: 12 },
  field: { marginBottom: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
});
