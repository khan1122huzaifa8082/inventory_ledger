import React, { useMemo, useRef, useState } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { TextInput, Text, Portal, Surface } from 'react-native-paper';

/**
 * Typeahead picker used everywhere a product/category is selected.
 * Filters `items` client-side as the user types instead of forcing them
 * to scroll a long native <select>. Optionally shows a pinned "add new"
 * row (used to trigger quick-add modals from within Stock In / forms).
 */
export default function SearchableSelect({
  label,
  items = [],
  value,
  onSelect,
  getLabel = (item) => item.name,
  getKey = (item) => item.id,
  getDescription,
  placeholder = 'Type to search...',
  addNewLabel,
  onAddNew,
  disabled = false,
  style,
  error,
  testID,
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [anchorLayout, setAnchorLayout] = useState(null);
  const anchorRef = useRef(null);

  const selectedItem = useMemo(
    () => items.find((i) => String(getKey(i)) === String(value)),
    [items, value, getKey]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => {
      const label = getLabel(i).toLowerCase();
      const desc = getDescription ? (getDescription(i) || '').toLowerCase() : '';
      return label.includes(q) || desc.includes(q);
    });
  }, [items, query, getLabel, getDescription]);

  const openDropdown = () => {
    if (disabled) return;
    anchorRef.current?.measureInWindow((x, y, width, height) => {
      setAnchorLayout({ x, y: y + height, width });
      setOpen(true);
      setQuery('');
    });
  };

  const closeDropdown = () => {
    setOpen(false);
    setQuery('');
  };

  const handleSelect = (item) => {
    onSelect(item);
    closeDropdown();
  };

  const handleAddNew = () => {
    const typed = query;
    closeDropdown();
    onAddNew?.(typed);
  };

  return (
    <View style={style} ref={anchorRef} collapsable={false}>
      <TextInput
        mode="outlined"
        dense
        testID={testID}
        label={label}
        placeholder={placeholder}
        value={open ? query : selectedItem ? getLabel(selectedItem) : ''}
        onFocus={openDropdown}
        onChangeText={(text) => {
          setQuery(text);
          if (!open) openDropdown();
        }}
        editable={!disabled}
        error={!!error}
        right={
          <TextInput.Icon
            icon={open ? 'chevron-up' : 'chevron-down'}
            onPress={openDropdown}
            forceTextInputFocus={false}
          />
        }
      />

      {open && anchorLayout && (
        <Portal>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={closeDropdown}
          />
          <Surface
            style={[
              styles.dropdown,
              { top: anchorLayout.y, left: anchorLayout.x, width: anchorLayout.width },
            ]}
            elevation={4}
          >
            <FlatList
              data={filtered}
              keyExtractor={(item) => String(getKey(item))}
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 260 }}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No matches</Text>
              }
              renderItem={({ item }) => {
                const desc = getDescription ? getDescription(item) : null;
                return (
                  <TouchableOpacity style={styles.row} onPress={() => handleSelect(item)}>
                    <Text>{getLabel(item)}</Text>
                    {desc ? <Text style={styles.rowDescription} numberOfLines={1}>{desc}</Text> : null}
                  </TouchableOpacity>
                );
              }}
              ListFooterComponent={
                onAddNew ? (
                  <TouchableOpacity
                    testID={testID ? `${testID}-add-new` : undefined}
                    style={styles.addNewRow}
                    onPress={handleAddNew}
                  >
                    <Text style={styles.addNewText}>
                      {addNewLabel || `+ Add new${query ? ` "${query}"` : ''}`}
                    </Text>
                  </TouchableOpacity>
                ) : null
              }
            />
          </Surface>
        </Portal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dropdown: { position: 'absolute', borderRadius: 6, overflow: 'hidden', backgroundColor: '#fff' },
  row: { paddingVertical: 10, paddingHorizontal: 14 },
  rowDescription: { fontSize: 12, color: '#737373', marginTop: 2 },
  emptyText: { padding: 14, color: '#737373' },
  addNewRow: { paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: '#e0e0e0' },
  addNewText: { color: '#171717', fontWeight: '600' },
});
