import React, { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { TextInput } from 'react-native-paper';
import { DatePickerModal, en, registerTranslation } from 'react-native-paper-dates';

registerTranslation('en', en);

// Local-date ISO string (YYYY-MM-DD) without the UTC shift that
// Date.toISOString() would introduce for evening hours.
export function toIsoDate(d) {
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Read-only field that opens a calendar range picker on press — replaces the
 * type-it-yourself "YYYY-MM-DD" inputs. `value` is { startDate, endDate } or
 * null; onChange receives the same shape (both dates set) from the picker.
 */
export default function DateRangeField({ label = 'Date range', value, onChange, style }) {
  const [open, setOpen] = useState(false);
  const display =
    value?.startDate && value?.endDate
      ? `${toIsoDate(value.startDate)} → ${toIsoDate(value.endDate)}`
      : '';

  return (
    <>
      {/* pointerEvents none on the input so every press lands on the
          Pressable and opens the calendar, on web and native alike. */}
      <Pressable onPress={() => setOpen(true)} style={style}>
        <View style={styles.inputWrap}>
          <TextInput
            mode="outlined"
            dense
            label={label}
            value={display}
            editable={false}
            right={<TextInput.Icon icon="calendar-range" />}
          />
        </View>
      </Pressable>
      <DatePickerModal
        locale="en"
        mode="range"
        visible={open}
        onDismiss={() => setOpen(false)}
        startDate={value?.startDate ?? undefined}
        endDate={value?.endDate ?? undefined}
        onConfirm={({ startDate, endDate }) => {
          setOpen(false);
          if (startDate && endDate) onChange({ startDate, endDate });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  inputWrap: { pointerEvents: 'none' },
});
