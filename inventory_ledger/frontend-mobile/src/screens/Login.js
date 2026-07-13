import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, TextInput, Button, HelperText, Surface } from 'react-native-paper';
import { useApp } from '../context/AppContext';

export default function Login() {
  const { baseUrl, login } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (!username || !password) {
      setError('Please enter both username and password.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${baseUrl}/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (response.ok) {
        login(data.token, username);
      } else {
        setError('Invalid credentials. Please try again.');
      }
    } catch (err) {
      setError('Could not connect to the backend server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Surface style={styles.card} elevation={2}>
        <Text variant="headlineSmall" style={styles.title}>Inventory Ledger</Text>
        <Text variant="bodyMedium" style={styles.subtitle}>Manager Login</Text>

        <TextInput
          mode="outlined"
          label="Username"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          style={styles.field}
        />
        <TextInput
          mode="outlined"
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          style={styles.field}
          onSubmitEditing={handleLogin}
        />
        <HelperText type="error" visible={!!error}>{error}</HelperText>

        <Button mode="contained" onPress={handleLogin} loading={loading} disabled={loading}>
          Log In
        </Button>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', justifyContent: 'center', alignItems: 'center', width: '100%', height: '100%' },
  card: { width: '100%', maxWidth: 400, backgroundColor: '#fff', padding: 32, borderRadius: 8 },
  title: { fontWeight: '700', color: '#171717' },
  subtitle: { color: '#737373', marginBottom: 24, marginTop: 4 },
  field: { marginBottom: 4 },
});
