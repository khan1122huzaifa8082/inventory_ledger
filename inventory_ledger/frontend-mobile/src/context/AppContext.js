import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// API root comes from frontend-mobile/.env (see .env.example). Expo inlines
// EXPO_PUBLIC_* at bundle time, so direct property access is required and a
// Metro restart (`npx expo start -c`) is needed after changing the file.
const BASE_URL =
  Platform.OS === 'android'
    ? process.env.EXPO_PUBLIC_API_URL_ANDROID || 'http://10.0.2.2:8000/api'
    : process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';
const STORAGE_KEY = 'inventory_ledger_auth';

const AppContext = createContext(null);

// Turn a DRF error payload into a single readable line for a toast. Handles the
// bulk endpoint's { row, errors } shape as well as plain field/detail errors.
function extractApiError(data) {
  if (!data) return 'Submission failed. Please try again.';
  if (data.row != null) {
    const errs = data.errors;
    let detail = '';
    if (typeof errs === 'string') detail = errs;
    else if (Array.isArray(errs)) detail = errs[0];
    else if (errs && typeof errs === 'object') {
      const firstKey = Object.keys(errs)[0];
      const val = errs[firstKey];
      detail = Array.isArray(val) ? val[0] : String(val);
    }
    return `Row ${data.row}: ${detail}`;
  }
  if (data.detail) return String(data.detail);
  if (Array.isArray(data) && data.length) return String(data[0]);
  if (typeof data === 'object') {
    const firstKey = Object.keys(data)[0];
    if (firstKey) {
      const val = data[firstKey];
      return `${firstKey}: ${Array.isArray(val) ? val[0] : String(val)}`;
    }
  }
  return 'Submission failed. Please try again.';
}

export function AppProvider({ children }) {
  const [token, setToken] = useState(null);
  const [username, setUsername] = useState('');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  // We no longer hold the entire ledger in memory (that made boot slow and
  // memory-heavy). Screens fetch just the page/slice they need via
  // fetchTransactions; the dashboard only needs the total count. `dataVersion`
  // bumps whenever transactions change so those screens re-fetch.
  const [transactionCount, setTransactionCount] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);
  const [restoring, setRestoring] = useState(true);

  // Restore the session on load so a page refresh doesn't log the user out.
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const { token: savedToken, username: savedUsername } = JSON.parse(raw);
          setToken(savedToken);
          setUsername(savedUsername);
        }
      } finally {
        setRestoring(false);
      }
    })();
  }, []);

  const authHeaders = useCallback(
    () => ({ Authorization: `Token ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const refreshProducts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/products/`, { headers: authHeaders() });
      if (res.ok) setProducts(await res.json());
    } catch (err) {
      console.error('Product refresh failed', err);
    }
  }, [token, authHeaders]);

  const refreshCategories = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/categories/`, { headers: authHeaders() });
      if (res.ok) setCategories(await res.json());
    } catch (err) {
      console.error('Category refresh failed', err);
    }
  }, [token, authHeaders]);

  // Cheap: page_size=1 returns just the paginated `count`, not the whole list.
  const refreshTransactionCount = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/transactions/?page_size=1`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setTransactionCount(data.count ?? 0);
      }
    } catch (err) {
      console.error('Transaction count refresh failed', err);
    }
  }, [token, authHeaders]);

  // Fetch a filtered/paged slice of the ledger. `params` is a plain object of
  // query params (page, page_size, transaction_type, product, category,
  // date_from, date_to). Returns the DRF page: { count, next, previous, results }.
  const fetchTransactions = useCallback(async (params = {}) => {
    if (!token) return { count: 0, results: [], next: null, previous: null };
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, val);
    });
    const res = await fetch(`${BASE_URL}/transactions/?${query.toString()}`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Failed to load transactions');
    return res.json();
  }, [token, authHeaders]);

  // Sync the cross-screen state after a mutation. Kept light: products +
  // categories + the transaction count, plus a version bump so any screen
  // showing a transaction list refetches its current slice.
  const refresh = useCallback(async () => {
    if (!token) return;
    await Promise.all([refreshProducts(), refreshCategories(), refreshTransactionCount()]);
    setDataVersion((v) => v + 1);
  }, [token, refreshProducts, refreshCategories, refreshTransactionCount]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = (newToken, loggedInUser) => {
    setToken(newToken);
    setUsername(loggedInUser);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ token: newToken, username: loggedInUser }));
  };

  const logout = () => {
    setToken(null);
    setUsername('');
    setProducts([]);
    setCategories([]);
    setTransactionCount(0);
    AsyncStorage.removeItem(STORAGE_KEY);
  };

  const createCategory = async ({ name }) => {
    const res = await fetch(`${BASE_URL}/categories/`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error('Failed to create category');
    const created = await res.json();
    // Only the category list changed — no need to re-pull the whole ledger.
    await refreshCategories();
    return created;
  };

  const createProduct = async ({ name, category, description, low_stock_threshold }) => {
    const res = await fetch(`${BASE_URL}/products/`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name, category, description, low_stock_threshold }),
    });
    if (!res.ok) throw new Error('Failed to create product');
    const created = await res.json();
    // Refresh products (new row + updated per-category counts). The ledger is
    // untouched by a product create, so we skip re-fetching transactions.
    await refreshProducts();
    return created;
  };

  const updateProduct = async (id, fields) => {
    const res = await fetch(`${BASE_URL}/products/${id}/`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(fields),
    });
    if (!res.ok) throw new Error('Failed to update product');
    const updated = await res.json();
    await refreshProducts();
    return updated;
  };

  // Create many stock movements atomically. The backend applies the whole
  // batch in one DB transaction, so partial application can't happen. Returns
  // { ok: true } or { ok: false, error } with a human-readable message.
  const createTransactions = async (items) => {
    try {
      const res = await fetch(`${BASE_URL}/transactions/bulk/`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ transactions: items }),
      });
      if (res.ok) {
        await refresh();
        return { ok: true };
      }
      const data = await res.json().catch(() => null);
      return { ok: false, error: extractApiError(data) };
    } catch (err) {
      return { ok: false, error: 'Could not reach the server. Please try again.' };
    }
  };

  // Correct a mistaken row. The backend reverses the original movement and
  // applies the new one atomically, re-validating stock, so on-hand stays sane.
  const updateTransaction = async (id, fields) => {
    try {
      const res = await fetch(`${BASE_URL}/transactions/${id}/`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(fields),
      });
      if (res.ok) {
        await refresh();
        return { ok: true };
      }
      const data = await res.json().catch(() => null);
      return { ok: false, error: extractApiError(data) };
    } catch (err) {
      return { ok: false, error: 'Could not reach the server. Please try again.' };
    }
  };

  // Delete a row and reverse its effect on the product total.
  const deleteTransaction = async (id) => {
    try {
      const res = await fetch(`${BASE_URL}/transactions/${id}/`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok || res.status === 204) {
        await refresh();
        return { ok: true };
      }
      const data = await res.json().catch(() => null);
      return { ok: false, error: extractApiError(data) };
    } catch (err) {
      return { ok: false, error: 'Could not reach the server. Please try again.' };
    }
  };

  const value = {
    baseUrl: BASE_URL,
    token,
    username,
    restoring,
    products,
    categories,
    transactionCount,
    dataVersion,
    authHeaders,
    refresh,
    refreshProducts,
    refreshCategories,
    fetchTransactions,
    login,
    logout,
    createCategory,
    createProduct,
    updateProduct,
    createTransactions,
    updateTransaction,
    deleteTransaction,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within an AppProvider');
  return ctx;
}
