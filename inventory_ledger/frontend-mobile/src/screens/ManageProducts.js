import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Appbar, Card, Text, TextInput, Button, HelperText, DataTable } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import usePagination from '../hooks/usePagination';
import SearchableSelect from '../components/SearchableSelect';
import QuickAddCategoryModal from '../components/QuickAddCategoryModal';
import EditProductModal from '../components/EditProductModal';

export default function ManageProducts() {
  const { products, categories, createProduct } = useApp();
  const navigation = useNavigation();
  const { page, setPage, pageItems, numberOfPages, from, to, total, hasPagination } =
    usePagination(products, 10);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(null);
  const [threshold, setThreshold] = useState('10');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryModalSeed, setCategoryModalSeed] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);

  const handleCreate = async () => {
    if (!name.trim() || !categoryId) return;
    setLoading(true);
    setError('');
    try {
      await createProduct({
        name: name.trim(),
        category: categoryId,
        description: description.trim(),
        low_stock_threshold: parseInt(threshold, 10) || 10,
      });
      setName('');
      setDescription('');
      setCategoryId(null);
      setThreshold('10');
    } catch (err) {
      setError('Failed to create product. A product with that name may already exist.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Appbar.Header style={styles.header} elevated>
        <Appbar.BackAction onPress={() => navigation.navigate('Dashboard')} />
        <Appbar.Content title="Manage Products" />
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.container}>
        <Card style={styles.createCard}>
          <Card.Content>
            <Text variant="titleMedium" style={styles.cardTitle}>Register New Product</Text>
            <View style={styles.formGrid}>
              <TextInput
                mode="outlined"
                label="Product name"
                placeholder="e.g., Dell Monitor"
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
                addNewLabel="+ Add new category"
                onAddNew={(typed) => {
                  setCategoryModalSeed(typed);
                  setCategoryModalOpen(true);
                }}
                style={styles.field}
              />
              <TextInput
                mode="outlined"
                label="Low stock alert at"
                placeholder="10"
                keyboardType="numeric"
                value={threshold}
                onChangeText={setThreshold}
                style={styles.field}
              />
            </View>
            <HelperText type="error" visible={!!error}>{error}</HelperText>
            <Button mode="contained" onPress={handleCreate} loading={loading} disabled={loading || !categoryId}>
              Register Product
            </Button>
          </Card.Content>
        </Card>

        <Text variant="titleMedium" style={styles.sectionTitle}>
          Product Master Data ({products.length})
        </Text>
        <Text style={styles.sectionHint}>Tap a row to view and edit a product.</Text>
        <Card>
          <DataTable>
            {/* Press a row to open the full edit form — no cramped inline
                actions column. */}
            <DataTable.Header>
              <DataTable.Title style={{ flex: 2 }}>Name</DataTable.Title>
              <DataTable.Title style={{ flex: 2 }}>Description</DataTable.Title>
              <DataTable.Title style={{ flex: 1 }}>Category</DataTable.Title>
              <DataTable.Title numeric style={{ flex: 1 }}>Alert Threshold</DataTable.Title>
            </DataTable.Header>
            {pageItems.map((p) => (
              <DataTable.Row key={p.id} onPress={() => setEditingProduct(p)}>
                <DataTable.Cell style={{ flex: 2 }}>{p.name}</DataTable.Cell>
                <DataTable.Cell style={{ flex: 2 }}>
                  <Text style={styles.descriptionText} numberOfLines={1}>{p.description || '—'}</Text>
                </DataTable.Cell>
                <DataTable.Cell style={{ flex: 1 }}>{p.category_name}</DataTable.Cell>
                <DataTable.Cell numeric style={{ flex: 1 }}>{p.low_stock_threshold}</DataTable.Cell>
              </DataTable.Row>
            ))}

            {hasPagination && (
              <DataTable.Pagination
                page={page}
                numberOfPages={numberOfPages}
                onPageChange={setPage}
                label={`${from + 1}-${to} of ${total}`}
              />
            )}
          </DataTable>
        </Card>
      </ScrollView>

      <QuickAddCategoryModal
        visible={categoryModalOpen}
        initialName={categoryModalSeed}
        onDismiss={() => setCategoryModalOpen(false)}
        onCreated={(cat) => setCategoryId(cat.id)}
      />

      <EditProductModal
        visible={!!editingProduct}
        product={editingProduct}
        onDismiss={() => setEditingProduct(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  header: { backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#e0e0e0' },
  container: { padding: 24, paddingBottom: 48, maxWidth: 900, width: '100%' },
  createCard: { marginBottom: 24 },
  cardTitle: { marginBottom: 16 },
  formGrid: { flexDirection: 'row', gap: 16, marginBottom: 4, flexWrap: 'wrap' },
  field: { flex: 1, minWidth: 200 },
  sectionTitle: { marginBottom: 2, color: '#171717' },
  sectionHint: { color: '#a3a3a3', fontSize: 12, marginBottom: 12 },
  descriptionText: { color: '#737373', fontSize: 13 },
});
