import React, { useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Lock, User } from 'lucide-react';
import { BASE } from '../api/client';

export default function AdminLogin() {
  const theme = useTheme();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [resetToken, setResetToken] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  React.useEffect(() => {
    fetch('/api/v1/onboarding/status')
      .then(res => res.json())
      .then(data => {
        if (data.setup_required) navigate('/setup');
      })
      .catch(console.error);
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // The backend accepts "email" field — supports username or email lookup
        body: JSON.stringify({ email: identifier, password }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        let errorMsg = 'Invalid credentials. Please try again.';
        if (errorData?.detail) {
          errorMsg = Array.isArray(errorData.detail) 
            ? errorData.detail[0]?.msg 
            : errorData.detail;
        }
        throw new Error(errorMsg);
      }

      const data = await response.json();
      localStorage.setItem('admin_token', data.access_token);
      localStorage.setItem('user_role', data.user.role);
      localStorage.setItem('user_name', data.user.name || data.user.email);
      
      if (data.user.role === 'KITCHEN') {
        navigate('/kitchen');
      } else {
        navigate('/admin/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const response = await fetch(`${BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: identifier }),
      });

      if (!response.ok) throw new Error('Request failed.');
      
      setSuccessMsg('If an account exists, a reset token was generated. Check console.');
      setMode('reset');
    } catch (err: any) {
      setError(err.message || 'Failed to request password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const response = await fetch(`${BASE}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, new_password: password }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.detail || 'Invalid or expired token.');
      }

      setSuccessMsg('Password reset successful. Please sign in.');
      setMode('login');
      setPassword('');
      setResetToken('');
    } catch (err: any) {
      setError(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-theme-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="ambient-glow bg-theme-primary top-0 left-0 w-96 h-96" />
      <div className="ambient-glow bg-accent-violet bottom-0 right-0 w-96 h-96" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-theme-surface border border-white/5 shadow-sm w-full max-w-md p-8 rounded-3xl relative z-10"
      >
        <div className="text-center mb-8">
          <div className="inline-flex p-3 bg-theme-primary/10 text-theme-primary rounded-2xl mb-4 border border-theme-primary/20">
            <Lock size={32} />
          </div>
          <h1 className="text-3xl font-black text-theme-main tracking-tight mb-2">Admin Access</h1>
          <p className="text-theme-muted text-sm">Sign in to manage {theme.brandName}</p>
        </div>

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <User size={18} className="text-theme-muted" />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Email or Username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full bg-theme-surface border border-white/5 rounded-xl py-3 pl-11 pr-4 text-theme-main placeholder-gray-500 focus:outline-none focus:border-theme-primary/50 transition-colors"
                />
              </div>
            </div>
            <div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Lock size={18} className="text-theme-muted" />
                </div>
                <input
                  type="password"
                  required
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-theme-surface border border-white/5 rounded-xl py-3 pl-11 pr-4 text-theme-main placeholder-gray-500 focus:outline-none focus:border-theme-primary/50 transition-colors"
                />
              </div>
            </div>

            <div className="text-right">
              <button 
                type="button" 
                onClick={() => { setMode('forgot'); setError(''); setSuccessMsg(''); }} 
                className="text-xs text-theme-muted hover:text-theme-main"
              >
                Forgot Password?
              </button>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-sm p-3 rounded-xl">
                {error}
              </div>
            )}
            
            {successMsg && (
              <div className="bg-green-500/10 border border-green-500/20 text-green-500 text-sm p-3 rounded-xl">
                {successMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-theme-primary hover:opacity-90 disabled:opacity-50 text-theme-main font-bold py-3 rounded-xl transition-all shadow-lg shadow-theme-primary/20 mt-4"
            >
              {loading ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <p className="text-sm text-theme-muted text-center mb-4">
              Enter your email to receive a password reset token.
            </p>
            <div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <User size={18} className="text-theme-muted" />
                </div>
                <input
                  type="email"
                  required
                  placeholder="Staff Email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full bg-theme-surface border border-white/5 rounded-xl py-3 pl-11 pr-4 text-theme-main placeholder-gray-500 focus:outline-none focus:border-theme-primary/50 transition-colors"
                />
              </div>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-sm p-3 rounded-xl">
                {error}
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                disabled={loading}
                className="w-1/3 bg-theme-surface border border-white/10 hover:bg-theme-surface/80 text-theme-main font-bold py-3 rounded-xl transition-all"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="w-2/3 bg-theme-primary hover:opacity-90 disabled:opacity-50 text-theme-main font-bold py-3 rounded-xl transition-all shadow-lg shadow-theme-primary/20"
              >
                {loading ? 'Sending...' : 'Send Reset Token'}
              </button>
            </div>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <p className="text-sm text-theme-muted text-center mb-4">
              Enter your reset token and a new password.
            </p>
            
            {successMsg && (
              <div className="bg-green-500/10 border border-green-500/20 text-green-500 text-sm p-3 rounded-xl">
                {successMsg}
              </div>
            )}

            <div>
              <input
                type="text"
                required
                placeholder="Reset Token (Check Console)"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full bg-theme-surface border border-white/5 rounded-xl py-3 px-4 text-theme-main placeholder-gray-500 focus:outline-none focus:border-theme-primary/50 transition-colors font-mono text-sm"
              />
            </div>
            <div>
              <input
                type="password"
                required
                placeholder="New Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-theme-surface border border-white/5 rounded-xl py-3 px-4 text-theme-main placeholder-gray-500 focus:outline-none focus:border-theme-primary/50 transition-colors"
              />
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-sm p-3 rounded-xl">
                {error}
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
                disabled={loading}
                className="w-1/3 bg-theme-surface border border-white/10 hover:bg-theme-surface/80 text-theme-main font-bold py-3 rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="w-2/3 bg-theme-primary hover:opacity-90 disabled:opacity-50 text-theme-main font-bold py-3 rounded-xl transition-all shadow-lg shadow-theme-primary/20"
              >
                {loading ? 'Resetting...' : 'Reset Password'}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
