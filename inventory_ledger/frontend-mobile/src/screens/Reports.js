import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Card, Text, IconButton, DataTable, ActivityIndicator, Menu, Button, TextInput } from 'react-native-paper';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastProvider';
import usePagination from '../hooks/usePagination';
import useBreakpoint from '../hooks/useBreakpoint';
import TransactionLedger from '../components/TransactionLedger';
import SearchableSelect from '../components/SearchableSelect';
import DateRangeField, { toIsoDate } from '../components/DateRangeField';
import { EXPORT_SUPPORTED, exportSheet, printReport } from '../utils/exportUtils';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const REPORT_COLUMNS = [
  { key: 'product_name', label: 'Product' },
  { key: 'category', label: 'Category' },
  { key: 'opening_stock', label: 'Opening' },
  { key: 'stock_in', label: 'In' },
  { key: 'stock_out', label: 'Out' },
  { key: 'closing_stock', label: 'Closing' },
];

export default function Reports() {
  const { baseUrl, authHeaders } = useApp();
  const { showToast } = useToast();
  const { isSm } = useBreakpoint();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1); // 1-12
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState(null); // category name
  const [productQuery, setProductQuery] = useState('');
  // When a custom range is picked it overrides the month stepper until cleared.
  const [range, setRange] = useState(null); // { startDate, endDate } | null

  const rangeActive = !!(range?.startDate && range?.endDate);
  const periodLabel = rangeActive
    ? `${toIsoDate(range.startDate)} → ${toIsoDate(range.endDate)}`
    : `${MONTH_NAMES[month - 1]} ${year}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const query = rangeActive
      ? `date_from=${toIsoDate(range.startDate)}&date_to=${toIsoDate(range.endDate)}`
      : `year=${year}&month=${month}`;
    fetch(`${baseUrl}/reports/monthly/?${query}`, { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setReport(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year, month, range, rangeActive, baseUrl, authHeaders]);

  // One flat list with the category on each row, instead of a table per category.
  const flatRows = useMemo(() => {
    if (!report) return [];
    return report.categories.flatMap((cat) =>
      cat.products.map((p) => ({ ...p, category: cat.category }))
    );
  }, [report]);

  // Category options come from the report itself, so only categories with
  // products this period are offered.
  const categoryOptions = useMemo(
    () => (report ? report.categories.map((c) => ({ id: c.category, name: c.category })) : []),
    [report]
  );

  const filteredRows = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return flatRows.filter(
      (r) =>
        (!categoryFilter || r.category === categoryFilter) &&
        (!q || r.product_name.toLowerCase().includes(q))
    );
  }, [flatRows, categoryFilter, productQuery]);

  const table = usePagination(filteredRows, 10);
  const hasFilters = !!(categoryFilter || productQuery);

  const clearFilters = () => {
    setCategoryFilter(null);
    setProductQuery('');
    table.setPage(0);
  };

  const shiftMonth = (delta) => {
    let newMonth = month + delta;
    let newYear = year;
    if (newMonth > 12) {
      newMonth = 1;
      newYear += 1;
    } else if (newMonth < 1) {
      newMonth = 12;
      newYear -= 1;
    }
    setMonth(newMonth);
    setYear(newYear);
  };

  const handleExportReport = (kind) => {
    setExportMenuOpen(false);
    if (!EXPORT_SUPPORTED) {
      showToast('Export is available in the web app; on-device export ships with the native build.', 'info');
      return;
    }
    if (filteredRows.length === 0) {
      showToast('No report data to export for this period.', 'info');
      return;
    }
    const filename = rangeActive
      ? `opening_closing_${toIsoDate(range.startDate)}_${toIsoDate(range.endDate)}`
      : `opening_closing_${year}_${String(month).padStart(2, '0')}`;
    try {
      if (kind === 'print') {
        printReport({
          title: `Opening & Closing Stock — ${periodLabel}`,
          subtitle: `${filteredRows.length} product(s) · generated ${new Date().toLocaleString()}`,
          sections: [{ columns: REPORT_COLUMNS, rows: filteredRows }],
        });
      } else {
        exportSheet({
          filename,
          sheetName: 'Opening-Closing',
          columns: REPORT_COLUMNS,
          rows: filteredRows,
          bookType: kind,
        });
      }
    } catch (err) {
      showToast('Export failed. Please try again.', 'error');
    }
  };

  // Single Menu instance; anchored in the header on md/lg, or down in the
  // filter row on sm where the header has no horizontal room left.
  const exportMenu = (
    <Menu
      visible={exportMenuOpen}
      onDismiss={() => setExportMenuOpen(false)}
      anchor={
        <Button mode="outlined" icon="download" onPress={() => setExportMenuOpen(true)}>
          Export
        </Button>
      }
    >
      <Menu.Item leadingIcon="file-delimited" onPress={() => handleExportReport('csv')} title="CSV" />
      <Menu.Item leadingIcon="file-excel" onPress={() => handleExportReport('xlsx')} title="Excel (.xlsx)" />
      <Menu.Item leadingIcon="printer" onPress={() => handleExportReport('print')} title="Print / PDF" />
    </Menu>
  );

  const statCell = (label, value) => (
    <View style={styles.statCell}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={[styles.container, isSm && styles.containerSm]}>
      <Card style={styles.card}>
        <Card.Content>
          <View style={styles.monthHeaderRow}>
            <Text variant="titleMedium">Opening &amp; Closing Stock</Text>
            <View style={styles.monthPicker}>
              {rangeActive ? (
                <>
                  <Text style={styles.monthLabel}>{periodLabel}</Text>
                  <IconButton icon="close" size={18} onPress={() => setRange(null)} />
                </>
              ) : (
                <>
                  <IconButton icon="chevron-left" onPress={() => shiftMonth(-1)} />
                  <Text style={styles.monthLabel}>{periodLabel}</Text>
                  <IconButton icon="chevron-right" onPress={() => shiftMonth(1)} />
                </>
              )}
              {!isSm && exportMenu}
            </View>
          </View>
          <Text style={styles.subtitle}>
            Stock on hand at the start of the period vs. what came in, went out, and remains.
          </Text>

          <View style={styles.filterRow}>
            <SearchableSelect
              label="Category"
              items={categoryOptions}
              value={categoryFilter}
              onSelect={(item) => {
                setCategoryFilter(item.id);
                table.setPage(0);
              }}
              style={styles.filterField}
            />
            <TextInput
              mode="outlined"
              dense
              label="Search product"
              value={productQuery}
              onChangeText={(v) => {
                setProductQuery(v);
                table.setPage(0);
              }}
              style={styles.searchField}
            />
            <DateRangeField
              label="Custom date range"
              value={range}
              onChange={(r) => {
                setRange(r);
                table.setPage(0);
              }}
              style={styles.dateField}
            />
            {hasFilters ? (
              <Button onPress={clearFilters} compact style={styles.clearBtn}>Clear</Button>
            ) : null}
            {isSm && exportMenu}
          </View>

          {loading ? (
            <ActivityIndicator style={{ marginVertical: 24 }} />
          ) : filteredRows.length === 0 ? (
            <Text style={styles.emptyText}>
              {hasFilters ? 'No products match these filters.' : 'No product activity for this period.'}
            </Text>
          ) : isSm ? (
            <>
              {table.pageItems.map((p) => (
                <View key={p.product_id} style={styles.reportCard}>
                  <View style={styles.reportCardTop}>
                    <Text style={styles.reportProduct} numberOfLines={1}>{p.product_name}</Text>
                    <Text style={styles.categoryText}>{p.category}</Text>
                  </View>
                  <View style={styles.statRow}>
                    {statCell('Opening', p.opening_stock)}
                    {statCell('In', p.stock_in)}
                    {statCell('Out', p.stock_out)}
                    {statCell('Closing', p.closing_stock)}
                  </View>
                </View>
              ))}
              {table.hasPagination && (
                <DataTable.Pagination
                  page={table.page}
                  numberOfPages={table.numberOfPages}
                  onPageChange={table.setPage}
                  label={`${table.from + 1}-${table.to} of ${table.total}`}
                />
              )}
            </>
          ) : (
            <DataTable>
              <DataTable.Header>
                <DataTable.Title style={{ flex: 2 }}>Product</DataTable.Title>
                <DataTable.Title style={styles.categoryCol}>Category</DataTable.Title>
                <DataTable.Title numeric style={styles.numericCol}>Opening</DataTable.Title>
                <DataTable.Title numeric style={styles.numericCol}>In</DataTable.Title>
                <DataTable.Title numeric style={styles.numericCol}>Out</DataTable.Title>
                <DataTable.Title numeric style={styles.numericColLast}>Closing</DataTable.Title>
              </DataTable.Header>
              {table.pageItems.map((p) => (
                <DataTable.Row key={p.product_id}>
                  <DataTable.Cell style={{ flex: 2 }}>{p.product_name}</DataTable.Cell>
                  <DataTable.Cell style={styles.categoryCol}>
                    <Text style={styles.categoryText}>{p.category}</Text>
                  </DataTable.Cell>
                  <DataTable.Cell numeric style={styles.numericCol}>{p.opening_stock}</DataTable.Cell>
                  <DataTable.Cell numeric style={styles.numericCol}>{p.stock_in}</DataTable.Cell>
                  <DataTable.Cell numeric style={styles.numericCol}>{p.stock_out}</DataTable.Cell>
                  <DataTable.Cell numeric style={styles.numericColLast}>{p.closing_stock}</DataTable.Cell>
                </DataTable.Row>
              ))}
              {table.hasPagination && (
                <DataTable.Pagination
                  page={table.page}
                  numberOfPages={table.numberOfPages}
                  onPageChange={table.setPage}
                  label={`${table.from + 1}-${table.to} of ${table.total}`}
                />
              )}
            </DataTable>
          )}
        </Card.Content>
      </Card>

      <Text variant="titleMedium" style={styles.sectionTitle}>Full Transaction Ledger</Text>
      <TransactionLedger />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, paddingBottom: 48 },
  containerSm: { padding: 12 },
  card: { marginBottom: 24 },
  monthHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' },
  monthPicker: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  monthLabel: { fontSize: 14, fontWeight: '600', color: '#171717', minWidth: 110, textAlign: 'center' },
  subtitle: { color: '#737373', marginBottom: 12 },
  filterRow: { flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 },
  filterField: { flex: 1, minWidth: 160 },
  searchField: { flex: 1, minWidth: 160 },
  dateField: { flex: 1, minWidth: 190 },
  clearBtn: { alignSelf: 'center' },
  sectionTitle: { marginBottom: 12, color: '#171717' },
  emptyText: { color: '#737373', fontStyle: 'italic', paddingVertical: 16 },
  categoryCol: { flex: 1.2 },
  categoryText: { color: '#737373', fontSize: 13 },
  numericCol: { flex: 1, paddingRight: 20 },
  numericColLast: { flex: 1, paddingRight: 8 },
  reportCard: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f5f5f5' },
  reportCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  reportProduct: { fontSize: 14, fontWeight: '600', color: '#171717', flexShrink: 1 },
  statRow: { flexDirection: 'row', marginTop: 8 },
  statCell: { flex: 1 },
  statLabel: { fontSize: 11, color: '#a3a3a3' },
  statValue: { fontSize: 15, fontWeight: '600', color: '#171717', marginTop: 2 },
});
