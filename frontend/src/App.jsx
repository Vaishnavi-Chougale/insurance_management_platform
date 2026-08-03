import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import ChatWidget from './components/ChatWidget';

// Pages
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Policies from './pages/Policies';
import Claims from './pages/Claims';
import Premiums from './pages/Premiums';
import Customers from './pages/Customers';
import DocumentVault from './pages/DocumentVault';

// Route Guard to verify user login
const RequireAuth = ({ children }) => {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
        <span className="text-xs uppercase tracking-widest font-semibold animate-pulse">Syncing user credentials...</span>
      </div>
    );
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

// Route Guard specifically for Admin/Agent roles
const RequireRole = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

// Master layout wrapper
const Layout = () => {
  return (
    <div className="h-screen flex flex-col bg-gradient-premium overflow-hidden">
      <Navbar />
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <main className="flex-1 flex flex-col overflow-hidden relative">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/policies" element={<Policies />} />
            <Route path="/claims" element={<Claims />} />
            <Route path="/premiums" element={<Premiums />} />
            <Route path="/vault" element={<DocumentVault />} />
            <Route 
              path="/customers" 
              element={
                <RequireRole allowedRoles={['ADMIN']}>
                  <Customers />
                </RequireRole>
              } 
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          {/* Claims floating chatbot assistant */}
          <ChatWidget />
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route 
            path="/*" 
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            } 
          />
        </Routes>
      </Router>
    </AuthProvider>
  );
}