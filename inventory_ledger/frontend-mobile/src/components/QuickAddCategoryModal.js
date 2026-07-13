import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Portal, Modal, Text, TextInput, Button, HelperText } from 'react-native-paper';
import { useApp } from '../context/AppContext';

export default function QuickAddCategoryModal({ visible, initialName = '', onDismiss, onCreated }) {
  const { createCategory } = useApp();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (visible) {
      setName(initialName);
      setError('');
    }
  }, [visible, initialName]);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Category name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await createCategory({ name: name.trim() });
      onCreated?.(created);
      onDismiss();
    } catch (err) {
      setError('Could not create category. It may already exist.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.title}>New Category</Text>
        <TextInput
          mode="outlined"
          testID="quickadd-category-name"
          label="Category name"
          value={name}
          onChangeText={setName}
          autoFocus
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
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
});
