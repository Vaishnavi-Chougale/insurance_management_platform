import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { Shield, Lock, Mail, ArrowRight, AlertTriangle, Eye, EyeOff, ShieldCheck, UserCog, User } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail) => {
    setError('');
    setLoading(true);
    try {
      await login(demoEmail, 'password123');
      navigate('/');
    } catch (err) {
      setError(err.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-premium flex items-center justify-center p-6">

      <div className="w-full max-w-md glass-card rounded-3xl p-8 relative overflow-hidden">
        {/* Background gradient flares */}
        <div className="absolute -right-20 -top-20 w-44 h-44 rounded-full bg-blue-600/10 blur-3xl"></div>
        <div className="absolute -left-20 -bottom-20 w-44 h-44 rounded-full bg-purple-600/10 blur-3xl"></div>

        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-slate-100 font-outfit">Insurance Management</h2>
          <p className="text-slate-400 text-xs mt-2">Sign in to manage policies & AI risk verification</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-2xl flex items-center gap-3 text-xs leading-relaxed">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-4 top-3.5 w-4 h-4 text-slate-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full glass-input text-xs pl-12 pr-4 py-3.5 rounded-2xl focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Password</label>
            <div className="relative">
              <Lock className="absolute left-4 top-3.5 w-4 h-4 text-slate-500" />
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full glass-input text-xs pl-12 pr-12 py-3.5 rounded-2xl focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-3.5 text-slate-500 hover:text-blue-600 cursor-pointer transition-colors focus:outline-none"
              >
                {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold py-3.5 rounded-2xl mt-2 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-blue-600/10"
          >
            {loading ? 'Signing in...' : 'Sign In'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500 mt-6">
          Don't have an account?{' '}
          <Link to="/register" className="text-blue-400 hover:text-blue-300 font-semibold transition-colors">
            Register Customer Profile
          </Link>
        </p>

        {/* Quick Access — Sandbox Accounts */}
        <div className="mt-8 pt-6 border-t border-slate-900/60">
          <div className="text-center mb-4">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Quick Access
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Explore the platform instantly with a sandbox account
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              onClick={() => handleDemoLogin('admin@insurance.com')}
              className="flex flex-col items-center gap-1.5 text-rose-300 bg-rose-500/5 hover:bg-rose-500/10 border border-rose-500/15 hover:border-rose-500/30 px-4 py-3.5 rounded-2xl cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-5 h-5" />
              <span className="text-xs font-bold">Administrator</span>
              <span className="text-[10px] text-rose-300/60">Full system access</span>
            </button>
            <button
              onClick={() => handleDemoLogin('agent@insurance.com')}
              className="flex flex-col items-center gap-1.5 text-indigo-300 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/15 hover:border-indigo-500/30 px-4 py-3.5 rounded-2xl cursor-pointer transition-colors"
            >
              <UserCog className="w-5 h-5" />
              <span className="text-xs font-bold">Insurance Agent</span>
              <span className="text-[10px] text-indigo-300/60">Policy &amp; claims desk</span>
            </button>
            <button
              onClick={() => handleDemoLogin('customer@insurance.com')}
              className="flex flex-col items-center gap-1.5 text-emerald-300 bg-emerald-500/5 hover:bg-emerald-500/10 border border-emerald-500/15 hover:border-emerald-500/30 px-4 py-3.5 rounded-2xl cursor-pointer transition-colors"
            >
              <User className="w-5 h-5" />
              <span className="text-xs font-bold">Customer</span>
              <span className="text-[10px] text-emerald-300/60">Policyholder view</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}