import React, { createContext, useCallback, useContext, useState } from 'react';
import { Portal, Snackbar } from 'react-native-paper';

/**
 * Cross-platform, non-blocking feedback. Replaces window.alert(), which only
 * exists on react-native-web and is a no-op (or crash) on a real device — so
 * this keeps the same UX on web today and on the native build later.
 */
const ToastContext = createContext(null);

const COLORS = {
  info: '#171717',
  success: '#16a34a',
  error: '#dc2626',
};

export function ToastProvider({ children }) {
  const [toast, setToast] = useState({ visible: false, message: '', type: 'info' });

  const showToast = useCallback((message, type = 'info') => {
    // Re-open even if already visible so a second message isn't swallowed.
    setToast({ visible: false, message, type });
    requestAnimationFrame(() => setToast({ visible: true, message, type }));
  }, []);

  const hide = useCallback(() => setToast((t) => ({ ...t, visible: false })), []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <Portal>
        <Snackbar
          visible={toast.visible}
          onDismiss={hide}
          duration={toast.type === 'error' ? 6000 : 3000}
          style={{ backgroundColor: COLORS[toast.type] || COLORS.info }}
          action={{ label: 'Dismiss', textColor: '#fff', onPress: hide }}
        >
          {toast.message}
        </Snackbar>
      </Portal>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}
