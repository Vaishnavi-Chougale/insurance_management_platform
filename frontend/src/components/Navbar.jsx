import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { Shield, LogOut, User as UserIcon, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Navbar() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!user || !token) return;

    const fetchUnreadCount = async () => {
      try {
        const res = await fetch('/api/notifications/unread-count', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setUnreadCount(data.count);
        }
      } catch (err) {
        console.error('Unread notification count fetch error:', err);
      }
    };

    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60000); // poll every 60s
    return () => clearInterval(interval);
  }, [user, token]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleDropdown = async () => {
    const opening = !showDropdown;
    setShowDropdown(opening);
    if (opening) {
      try {
        const res = await fetch('/api/notifications', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          setNotifications(await res.json());
        }
      } catch (err) {
        console.error('Notifications fetch error:', err);
      }
    }
  };

  const markAllRead = async () => {
    try {
      await fetch('/api/notifications/read-all', {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setUnreadCount(0);
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (err) {
      console.error('Mark all notifications read error:', err);
    }
  };

  const notificationIcon = (type) => {
    if (type === 'PolicyLapsed') return '🔴';
    if (type === 'PremiumOverdue') return '🟠';
    return '🔵';
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'ADMIN': return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
      case 'AGENT': return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30';
      default: return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
    }
  };

  return (
    <nav className="glass-panel sticky top-0 z-40 flex items-center justify-between px-6 py-4 border-b border-slate-800">
      <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/')}>
        <div className="p-2 bg-gradient-to-tr from-blue-600 to-purple-600 rounded-xl shadow-lg shadow-blue-500/20">
          <Shield className="w-6 h-6 text-white" />
        </div>
        <div>
          <span className="font-extrabold text-xl tracking-tight text-slate-100 font-outfit">
            Insurance Management
          </span>
        </div>
      </div>

      {user && (
        <div className="flex items-center gap-4">
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={toggleDropdown}
              className="relative p-2.5 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-blue-950/20 hover:text-blue-400 hover:border-blue-900/50 text-slate-400 transition-all duration-200 cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center border-2 border-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showDropdown && (
              <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto glass-card rounded-2xl shadow-2xl z-50">
                <div className="flex items-center justify-between p-4 border-b border-slate-800">
                  <h4 className="text-sm font-bold text-slate-100 font-outfit">Notifications</h4>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-[10px] font-semibold text-blue-500 hover:text-blue-400 cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400 p-4">No notifications yet.</p>
                ) : (
                  <div className="flex flex-col divide-y divide-slate-800">
                    {notifications.map(n => (
                      <div key={n.id} className={`p-3.5 text-xs ${n.isRead ? 'text-slate-400' : 'text-slate-100 bg-blue-500/5'}`}>
                        <span className="mr-1.5">{notificationIcon(n.type)}</span>
                        {n.message}
                        <div className="text-[10px] text-slate-500 mt-1">
                          {new Date(n.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="hidden sm:flex flex-col items-end">
            <span className="text-sm font-semibold text-slate-100">{user.customer?.name || user.email}</span>
            <span className={`text-[10px] px-2 py-0.5 mt-0.5 border rounded-full font-bold uppercase tracking-wider ${getRoleColor(user.role)}`}>
              {user.role}
            </span>
          </div>
          
          <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
            <UserIcon className="w-5 h-5" />
          </div>

          <button 
            onClick={handleLogout}
            className="p-2.5 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-rose-950/20 hover:text-rose-400 hover:border-rose-900/50 text-slate-400 transition-all duration-200 cursor-pointer"
            title="Log Out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      )}
    </nav>
  );
}