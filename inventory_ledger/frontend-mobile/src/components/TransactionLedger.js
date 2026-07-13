import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import {
  Card, Text, IconButton, DataTable, Chip, ActivityIndicator,
  Portal, Dialog, Button, SegmentedButtons, Menu,
} from 'react-native-paper';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastProvider';
import useBreakpoint from '../hooks/useBreakpoint';
import SearchableSelect from './SearchableSelect';
import EditTransactionModal from './EditTransactionModal';
import TransactionDetailModal from './TransactionDetailModal';
import DateRangeField, { toIsoDate } from './DateRangeField';
import { EXPORT_SUPPORTED, exportSheet, printReport } from '../utils/exportUtils';

const PAGE_SIZE = 10;

const LEDGER_COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'transaction_type', label: 'Type' },
  { key: 'product_name', label: 'Product' },
  { key: 'category_name', label: 'Category' },
  { key: 'quantity', label: 'Qty' },
  { key: 'person', label: 'Person / Dept' },
  { key: 'reason', label: 'Reason' },
];

/**
 * The full transaction ledger: server-side filtering (date range, In/Out,
 * category, product) and server-side pagination, so it never loads more than
 * one page of rows. Renders as a table on md/lg and as stacked cards on sm,
 * where a 7-column table can't fit. Includes inline correction and delete.
 */
export default function TransactionLedger() {
  const { products, categories, fetchTransactions, deleteTransaction, dataVersion } = useApp();
  const { showToast } = useToast();
  const { isSm, isLg } = useBreakpoint();

  const [type, setType] = useState('');           // '', 'IN', 'OUT'
  const [categoryId, setCategoryId] = useState(null);
  const [productId, setProductId] = useState(null);
  const [dateRange, setDateRange] = useState(null); // { startDate, endDate } | null

  const [page, setPage] = useState(0);            // 0-based for DataTable
  const [data, setData] = useState({ count: 0, results: [] });
  const [loading, setLoading] = useState(false);

  const [detailTx, setDetailTx] = useState(null);
  const [editingTx, setEditingTx] = useState(null);
  const [deletingTx, setDeletingTx] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Product picker is scoped to the chosen category, if any.
  const productOptions = useMemo(
    () => (categoryId ? products.filter((p) => p.category === categoryId) : products),
    [products, categoryId]
  );

  // Same filters as the table, but without paging — also used to export
  // everything that matches, not just the visible page.
  const filterParams = useMemo(() => {
    const p = {};
    if (type) p.transaction_type = type;
    if (categoryId) p.category = categoryId;
    if (productId) p.product = productId;
    if (dateRange?.startDate && dateRange?.endDate) {
      p.date_from = toIsoDate(dateRange.startDate);
      p.date_to = toIsoDate(dateRange.endDate);
    }
    return p;
  }, [type, categoryId, productId, dateRange]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchTransactions({ ...filterParams, page_size: PAGE_SIZE, page: page + 1 })
      .then((res) => { if (!cancelled) setData(res); })
      .catch(() => { if (!cancelled) setData({ count: 0, results: [] }); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fetchTransactions, filterParams, page, dataVersion]);

  const changeFilter = (setter) => (value) => {
    setter(value);
    setPage(0); // any filter change returns to the first page
  };

  const clearFilters = () => {
    setType('');
    setCategoryId(null);
    setProductId(null);
    setDateRange(null);
    setPage(0);
  };

  const hasFilters = !!(type || categoryId || productId || dateRange);
  const numberOfPages = Math.max(1, Math.ceil(data.count / PAGE_SIZE));
  const from = data.count === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min((page + 1) * PAGE_SIZE, data.count);

  const confirmDelete = async () => {
    if (!deletingTx) return;
    setDeleting(true);
    const result = await deleteTransaction(deletingTx.id);
    setDeleting(false);
    setDeletingTx(null);
    showToast(result.ok ? 'Transaction deleted.' : result.error, result.ok ? 'success' : 'error');
  };

  const gatherAllRows = async () => {
    const collected = [];
    let pageNo = 1;
    // max_page_size on the server is 1000; loop in case the filter matches more.
    for (;;) {
      const res = await fetchTransactions({ ...filterParams, page: pageNo, page_size: 1000 });
      collected.push(...(res.results || []));
      if (!res.next || collected.length >= res.count) break;
      pageNo += 1;
    }
    return collected.map((tx) => ({
      date: new Date(tx.date).toLocaleString(),
      transaction_type: tx.transaction_type,
      product_name: tx.product_name,
      category_name: tx.category_name,
      quantity: tx.quantity,
      person: tx.person || '',
      reason: tx.reason || '',
    }));
  };

  const handleExport = async (kind) => {
    setExportMenuOpen(false);
    if (!EXPORT_SUPPORTED) {
      showToast('Export is available in the web app; on-device export ships with the native build.', 'info');
      return;
    }
    setExporting(true);
    try {
      const rows = await gatherAllRows();
      if (rows.length === 0) {
        showToast('Nothing to export for these filters.', 'info');
        return;
      }
      const filename = `transaction_ledger_${new Date().toISOString().slice(0, 10)}`;
      if (kind === 'print') {
        printReport({
          title: 'Transaction Ledger',
          subtitle: `${rows.length} transaction(s) · generated ${new Date().toLocaleString()}`,
          sections: [{ columns: LEDGER_COLUMNS, rows }],
        });
      } else {
        exportSheet({ filename, sheetName: 'Ledger', columns: LEDGER_COLUMNS, rows, bookType: kind });
      }
    } catch (err) {
      showToast('Export failed. Please try again.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const typeChip = (tx) => (
    <Chip compact mode="flat" style={tx.transaction_type === 'IN' ? styles.chipIn : styles.chipOut}
      textStyle={tx.transaction_type === 'IN' ? styles.chipTextIn : styles.chipTextOut}>
      {tx.transaction_type}
    </Chip>
  );

  const rowActions = (tx) => (
    <View style={styles.actionsRow}>
      <IconButton icon="pencil" size={18} onPress={() => setEditingTx(tx)} />
      <IconButton icon="delete-outline" size={18} iconColor="#dc2626" onPress={() => setDeletingTx(tx)} />
    </View>
  );

  const pagination = data.count > PAGE_SIZE && (
    <DataTable.Pagination
      page={page}
      numberOfPages={numberOfPages}
      onPageChange={setPage}
      label={`${from}-${to} of ${data.count}`}
    />
  );

  const emptyState = (
    <View style={styles.emptyState}>
      <Text style={styles.emptyText}>
        {hasFilters ? 'No transactions match these filters.' : 'No transactions recorded yet.'}
      </Text>
    </View>
  );

  return (
    <>
      <Card style={styles.filterCard}>
        <Card.Content>
          <View style={styles.filterRow}>
            <SegmentedButtons
              value={type}
              onValueChange={changeFilter(setType)}
              style={styles.typeButtons}
              buttons={[
                { value: '', label: 'All' },
                { value: 'IN', label: 'In' },
                { value: 'OUT', label: 'Out' },
              ]}
            />
            <SearchableSelect
              label="Category"
              items={categories}
              value={categoryId}
              onSelect={(item) => { changeFilter(setCategoryId)(item.id); setProductId(null); }}
              style={styles.filterField}
            />
            <SearchableSelect
              label="Product"
              items={productOptions}
              getDescription={(p) => p.description}
              value={productId}
              onSelect={(item) => changeFilter(setProductId)(item.id)}
              style={styles.filterField}
            />
            <DateRangeField
              label="Date range"
              value={dateRange}
              onChange={changeFilter(setDateRange)}
              style={styles.dateField}
            />
            {hasFilters ? (
              <Button onPress={clearFilters} compact style={styles.clearBtn}>Clear</Button>
            ) : null}
            <Menu
              visible={exportMenuOpen}
              onDismiss={() => setExportMenuOpen(false)}
              anchor={
                <Button
                  mode="outlined"
                  icon="download"
                  loading={exporting}
                  disabled={exporting}
                  onPress={() => setExportMenuOpen(true)}
                >
                  Export
                </Button>
              }
            >
              <Menu.Item leadingIcon="file-delimited" onPress={() => handleExport('csv')} title="CSV" />
              <Menu.Item leadingIcon="file-excel" onPress={() => handleExport('xlsx')} title="Excel (.xlsx)" />
              <Menu.Item leadingIcon="printer" onPress={() => handleExport('print')} title="Print / PDF" />
            </Menu>
          </View>
        </Card.Content>
      </Card>

      <Card>
        {isSm ? (
          <Card.Content>
            {loading ? (
              <ActivityIndicator style={{ marginVertical: 24 }} />
            ) : data.results.length === 0 ? (
              emptyState
            ) : (
              data.results.map((tx) => (
                <View key={tx.id} style={styles.txCard}>
                  <View style={styles.txCardTop}>
                    <Text style={styles.txProduct} numberOfLines={1}>{tx.product_name}</Text>
                    {typeChip(tx)}
                  </View>
                  <Text style={styles.txMeta}>
                    Qty {tx.quantity}
                    {tx.person ? ` · ${tx.person}` : ''}
                    {tx.reason ? ` · ${tx.reason}` : ''}
                  </Text>
                  <View style={styles.txCardBottom}>
                    <Text style={styles.txDate}>{new Date(tx.date).toLocaleString()}</Text>
                    {rowActions(tx)}
                  </View>
                </View>
              ))
            )}
            {pagination}
          </Card.Content>
        ) : (
          <DataTable>
            {/* Lean columns, Django-admin style: press a row for the full
                record (person, reason, recorded-by) plus Edit / Delete. */}
            <DataTable.Header>
              <DataTable.Title style={{ flex: 2 }}>Date</DataTable.Title>
              <DataTable.Title style={{ flex: 2 }}>Product</DataTable.Title>
              <DataTable.Title style={{ flex: 1 }}>Type</DataTable.Title>
              <DataTable.Title numeric style={styles.numericCol}>Qty</DataTable.Title>
              {isLg && <DataTable.Title style={styles.personCol}>Person / Dept</DataTable.Title>}
            </DataTable.Header>

            {loading ? (
              <ActivityIndicator style={{ marginVertical: 24 }} />
            ) : data.results.length === 0 ? (
              emptyState
            ) : (
              data.results.map((tx) => (
                <DataTable.Row key={tx.id} onPress={() => setDetailTx(tx)}>
                  <DataTable.Cell style={{ flex: 2 }}>
                    <Text style={styles.textMuted}>{new Date(tx.date).toLocaleString()}</Text>
                  </DataTable.Cell>
                  <DataTable.Cell style={{ flex: 2 }}>{tx.product_name}</DataTable.Cell>
                  <DataTable.Cell style={{ flex: 1 }}>{typeChip(tx)}</DataTable.Cell>
                  <DataTable.Cell numeric style={styles.numericCol}>{tx.quantity}</DataTable.Cell>
                  {isLg && (
                    <DataTable.Cell style={styles.personCol}>{tx.person || '-'}</DataTable.Cell>
                  )}
                </DataTable.Row>
              ))
            )}

            {pagination}
          </DataTable>
        )}
      </Card>

      <TransactionDetailModal
        visible={!!detailTx}
        transaction={detailTx}
        onDismiss={() => setDetailTx(null)}
        onEdit={(tx) => { setDetailTx(null); setEditingTx(tx); }}
        onDelete={(tx) => { setDetailTx(null); setDeletingTx(tx); }}
      />

      <EditTransactionModal
        visible={!!editingTx}
        transaction={editingTx}
        onDismiss={() => setEditingTx(null)}
      />

      <Portal>
        <Dialog visible={!!deletingTx} onDismiss={() => setDeletingTx(null)}>
          <Dialog.Title>Delete transaction?</Dialog.Title>
          <Dialog.Content>
            <Text>
              {deletingTx
                ? `This will reverse ${deletingTx.transaction_type === 'IN' ? '+' : '-'}${deletingTx.quantity} on "${deletingTx.product_name}" and adjust its stock on hand. This can't be undone.`
                : ''}
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDeletingTx(null)} disabled={deleting}>Cancel</Button>
            <Button onPress={confirmDelete} loading={deleting} disabled={deleting} textColor="#dc2626">
              Delete
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
}

const styles = StyleSheet.create({
  filterCard: { marginBottom: 12 },
  filterRow: { flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap' },
  typeButtons: { minWidth: 200 },
  filterField: { flex: 1, minWidth: 160 },
  dateField: { flex: 1, minWidth: 190 },
  clearBtn: { alignSelf: 'center' },
  emptyState: { padding: 24, alignItems: 'center' },
  emptyText: { color: '#737373', fontStyle: 'italic' },
  textMuted: { color: '#737373', fontSize: 13 },
  chipIn: { backgroundColor: '#171717' },
  chipOut: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#a3a3a3' },
  chipTextIn: { color: '#fff' },
  chipTextOut: { color: '#171717' },
  numericCol: { flex: 1, paddingRight: 20 },
  personCol: { flex: 1.5, paddingLeft: 16 },
  actionsRow: { flexDirection: 'row' },
  txCard: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f5f5f5' },
  txCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  txProduct: { fontSize: 14, fontWeight: '600', color: '#171717', flexShrink: 1 },
  txMeta: { fontSize: 13, color: '#404040', marginTop: 4 },
  txCardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  txDate: { fontSize: 12, color: '#a3a3a3' },
});
