import { useState } from 'react';
import { Box, Button, TextField, Typography, Paper, Alert } from '@mui/material';

export default function App() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [token, setToken] = useState(localStorage.getItem('token'));

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const response = await fetch('http://127.0.0.1:8000/api/login/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (response.ok) {
        localStorage.setItem('token', data.token);
        setToken(data.token);
      } else {
        setError('Invalid credentials. Please try again.');
      }
    } catch (err) {
      setError('Could not connect to the server.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
  };

  // If logged in, show a temporary Dashboard placeholder
  if (token) {
    return (
      <Box sx={{ p: 4 }}>
        <Typography variant="h4" gutterBottom>Manager Dashboard</Typography>
        <Typography variant="body1">You are securely logged in.</Typography>
        <Button variant="contained" color="error" sx={{ mt: 2 }} onClick={handleLogout}>
          Log Out
        </Button>
      </Box>
    );
  }

  // If logged out, show the Login Form
  return (
    <Box sx={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#f5f5f5' }}>
      <Paper elevation={3} sx={{ p: 4, width: '100%', maxWidth: 400 }}>
        <Typography variant="h5" gutterBottom align="center" fontWeight="bold">
          Inventory Ledger
        </Typography>
        
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <form onSubmit={handleLogin}>
          <TextField
            fullWidth
            label="Username"
            variant="outlined"
            margin="normal"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <TextField
            fullWidth
            label="Password"
            type="password"
            variant="outlined"
            margin="normal"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button fullWidth type="submit" variant="contained" size="large" sx={{ mt: 2 }}>
            Log In
          </Button>
        </form>
      </Paper>
    </Box>
  );
}