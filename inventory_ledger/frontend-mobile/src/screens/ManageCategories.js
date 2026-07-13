import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Appbar, Card, Text, TextInput, Button, HelperText, DataTable } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';

export default function ManageCategories() {
  const { categories, products, createCategory } = useApp();
  const navigation = useNavigation();
  const [newCatName, setNewCatName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    if (!newCatName.trim()) return;
    setLoading(true);
    setError('');
    try {
      await createCategory({ name: newCatName.trim() });
      setNewCatName('');
    } catch (err) {
      setError('Failed to create category. It may already exist.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Appbar.Header style={styles.header} elevated>
        <Appbar.BackAction onPress={() => navigation.navigate('Dashboard')} />
        <Appbar.Content title="Manage Categories" />
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.container}>
        <Card style={styles.createCard}>
          <Card.Content>
            <Text variant="titleMedium" style={styles.cardTitle}>Add New Category</Text>
            <View style={styles.formRow}>
              <TextInput
                mode="outlined"
                style={styles.input}
                placeholder="e.g., Electronics, Hardware, Office Supplies"
                value={newCatName}
                onChangeText={setNewCatName}
                onSubmitEditing={handleCreate}
              />
              <Button mode="contained" onPress={handleCreate} loading={loading} disabled={loading}>
                Save
              </Button>
            </View>
            <HelperText type="error" visible={!!error}>{error}</HelperText>
          </Card.Content>
        </Card>

        <Text variant="titleMedium" style={styles.sectionTitle}>
          Existing Categories ({categories.length})
        </Text>
        <Card>
          <DataTable>
            <DataTable.Header>
              <DataTable.Title>Name</DataTable.Title>
              <DataTable.Title numeric>Products</DataTable.Title>
            </DataTable.Header>
            {categories.map((cat) => (
              <DataTable.Row key={cat.id}>
                <DataTable.Cell>{cat.name}</DataTable.Cell>
                <DataTable.Cell numeric>
                  {products.filter((p) => p.category === cat.id).length}
                </DataTable.Cell>
              </DataTable.Row>
            ))}
          </DataTable>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#e0e0e0' },
  container: { padding: 24, paddingBottom: 48, maxWidth: 800, width: '100%' },
  createCard: { marginBottom: 24 },
  cardTitle: { marginBottom: 16 },
  formRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  input: { flex: 1 },
  sectionTitle: { marginBottom: 12, color: '#171717' },
});
