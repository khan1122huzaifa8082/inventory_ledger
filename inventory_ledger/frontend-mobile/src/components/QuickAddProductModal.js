import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Portal, Modal, Text, TextInput, Button, HelperText } from 'react-native-paper';
import { useApp } from '../context/AppContext';
import SearchableSelect from './SearchableSelect';
import QuickAddCategoryModal from './QuickAddCategoryModal';

export default function QuickAddProductModal({ visible, initialName = '', onDismiss, onCreated }) {
  const { categories, createProduct } = useApp();
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(null);
  const [threshold, setThreshold] = useState('10');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryModalSeed, setCategoryModalSeed] = useState('');

  useEffect(() => {
    if (visible) {
      setName(initialName);
      setDescription('');
      setCategoryId(null);
      setThreshold('10');
      setError('');
    }
  }, [visible, initialName]);

  const handleSave = async () => {
    if (!name.trim()) return setError('Product name is required.');
    if (!categoryId) return setError('Please select or create a category.');
    setSaving(true);
    setError('');
    try {
      const created = await createProduct({
        name: name.trim(),
        category: categoryId,
        description: description.trim(),
        low_stock_threshold: parseInt(threshold, 10) || 0,
      });
      onCreated?.(created);
      onDismiss();
    } catch (err) {
      setError('Could not create product. A product with that name may already exist.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.title}>New Product</Text>
        <TextInput
          mode="outlined"
          testID="quickadd-product-name"
          label="Product name"
          value={name}
          onChangeText={setName}
          autoFocus
          style={styles.field}
        />
        <TextInput
          mode="outlined"
          testID="quickadd-product-description"
          label="Description (optional)"
          placeholder="e.g., Bathroom roll / CEO premium"
          value={description}
          onChangeText={setDescription}
          style={styles.field}
        />
        <SearchableSelect
          testID="quickadd-product-category"
          label="Category"
          items={categories}
          value={categoryId}
          onSelect={(item) => setCategoryId(item.id)}
          addNewLabel="+ Add new category"
          onAddNew={(typed) => {
            setCategoryModalSeed(typed);
            setCategoryModalOpen(true);
          }}
          style={styles.field}
        />
        <TextInput
          mode="outlined"
          testID="quickadd-product-threshold"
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

      <QuickAddCategoryModal
        visible={categoryModalOpen}
        initialName={categoryModalSeed}
        onDismiss={() => setCategoryModalOpen(false)}
        onCreated={(cat) => setCategoryId(cat.id)}
      />
    </Portal>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#fff', margin: 24, padding: 20, borderRadius: 8, maxWidth: 420, alignSelf: 'center', width: '100%' },
  title: { marginBottom: 12 },
  field: { marginBottom: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
});
