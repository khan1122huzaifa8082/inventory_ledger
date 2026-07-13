import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Card, Text, DataTable, Chip } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import usePagination from '../hooks/usePagination';
import useBreakpoint from '../hooks/useBreakpoint';

export default function Dashboard() {
  const { products, categories, transactionCount } = useApp();
  const navigation = useNavigation();
  const { isSm } = useBreakpoint();
  const lowStockItems = products.filter((p) => p.quantity <= p.low_stock_threshold);
  const { page, setPage, pageItems, numberOfPages, from, to, total, hasPagination } =
    usePagination(products, 10);

  return (
    <ScrollView contentContainerStyle={[styles.container, isSm && styles.containerSm]}>
      <View style={styles.statsRow}>
        <Card style={styles.statCard} onPress={() => navigation.navigate('ManageProducts')}>
          <Card.Content>
            <Text style={styles.statLabel}>TOTAL PRODUCTS</Text>
            <Text style={styles.statValue}>{products.length}</Text>
            <Text style={styles.statHint}>Tap to manage</Text>
          </Card.Content>
        </Card>
        <Card style={styles.statCard} onPress={() => navigation.navigate('ManageCategories')}>
          <Card.Content>
            <Text style={styles.statLabel}>CATEGORIES</Text>
            <Text style={styles.statValue}>{categories.length}</Text>
            <Text style={styles.statHint}>Tap to manage</Text>
          </Card.Content>
        </Card>
        <Card style={[styles.statCard, lowStockItems.length > 0 && styles.statCardDanger]}>
          <Card.Content>
            <Text style={styles.statLabel}>LOW STOCK ALERTS</Text>
            <Text style={[styles.statValue, lowStockItems.length > 0 && styles.textDanger]}>
              {lowStockItems.length}
            </Text>
          </Card.Content>
        </Card>
        <Card style={styles.statCard}>
          <Card.Content>
            <Text style={styles.statLabel}>TRANSACTIONS</Text>
            <Text style={styles.statValue}>{transactionCount}</Text>
          </Card.Content>
        </Card>
      </View>

      <Text variant="titleMedium" style={styles.sectionTitle}>Current Stock Levels</Text>
      <Card>
        <DataTable>
          <DataTable.Header>
            <DataTable.Title style={{ flex: 2 }}>Product</DataTable.Title>
            <DataTable.Title style={{ flex: 1 }}>Category</DataTable.Title>
            <DataTable.Title numeric style={styles.numericCol}>Qty on Hand</DataTable.Title>
            <DataTable.Title style={styles.statusCol}>Status</DataTable.Title>
          </DataTable.Header>

          {products.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No products yet. Tap "Total Products" above to add some.</Text>
            </View>
          ) : (
            pageItems.map((p) => {
              const isLow = p.quantity <= p.low_stock_threshold;
              return (
                <DataTable.Row key={p.id}>
                  <DataTable.Cell style={{ flex: 2 }}>{p.name}</DataTable.Cell>
                  <DataTable.Cell style={{ flex: 1 }}>{p.category_name}</DataTable.Cell>
                  <DataTable.Cell numeric style={styles.numericCol}>{p.quantity}</DataTable.Cell>
                  <DataTable.Cell style={styles.statusCol}>
                    <Chip compact mode="flat" style={isLow ? styles.chipDanger : styles.chipOk}
                      textStyle={isLow ? styles.textDanger : styles.textSuccess}>
                      {isLow ? 'LOW STOCK' : 'OK'}
                    </Chip>
                  </DataTable.Cell>
                </DataTable.Row>
              );
            })
          )}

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
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, paddingBottom: 48 },
  containerSm: { padding: 12 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 24 },
  statCard: { flex: 1, minWidth: 150 },
  statCardDanger: { backgroundColor: '#fef2f2' },
  statLabel: { fontSize: 12, fontWeight: '600', color: '#737373', letterSpacing: 0.5 },
  statValue: { fontSize: 28, fontWeight: '700', color: '#171717', marginTop: 8 },
  statHint: { fontSize: 11, color: '#a3a3a3', marginTop: 4 },
  textDanger: { color: '#dc2626' },
  textSuccess: { color: '#16a34a' },
  sectionTitle: { marginBottom: 12, color: '#171717' },
  emptyState: { padding: 24, alignItems: 'center' },
  emptyText: { color: '#737373', fontStyle: 'italic' },
  chipDanger: { backgroundColor: '#fef2f2' },
  chipOk: { backgroundColor: '#f0fdf4' },
  numericCol: { flex: 1, paddingRight: 24 },
  statusCol: { flex: 1, paddingLeft: 8 },
});
