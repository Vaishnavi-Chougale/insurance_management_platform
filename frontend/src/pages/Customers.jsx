import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Users2, Search, User, ShieldAlert, Phone, MapPin, Mail } from 'lucide-react';

export default function Customers() {
  const { token } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCustomers();
  }, [search]);

  const fetchCustomers = async () => {
    try {
      const url = search ? `/api/customers?search=${search}` : '/api/customers';
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCustomers(data);
      }
    } catch (err) {
      console.error('Failed to load customer list', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading && customers.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-950 text-slate-400">
        <span className="text-xs font-semibold uppercase tracking-wider animate-pulse">Syncing customer directories...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 font-outfit">
            Customer Directory
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Search profile credentials, monitor policy links, and trace historical claims.
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone..."
            className="w-full glass-input text-xs pl-10 pr-4 py-2.5 rounded-xl outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Grid of Customer Profile Cards */}
      {customers.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-slate-500 flex flex-col items-center justify-center">
          <Users2 className="w-12 h-12 mb-3 text-slate-600" />
          <p className="text-sm font-semibold">No customers match search parameters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {customers.map((c) => (
            <div key={c.id} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 font-bold">
                    {c.name ? c.name.charAt(0) : 'U'}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-100 font-outfit">{c.name}</h3>
                    <span className="text-[10px] px-2 py-0.5 mt-0.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-full font-bold uppercase tracking-wider">
                      Client ID: {c.id.substring(0, 8)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 mt-6 text-[10px] text-slate-400 font-medium border-t border-slate-900 pt-4">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    <span className="truncate">{c.user?.email}</span>
                  </div>
                  {c.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-500" />
                      <span>{c.phone}</span>
                    </div>
                  )}
                  {c.address && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      <span className="truncate">{c.address}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Mini Stats Footer */}
              <div className="grid grid-cols-2 gap-4 mt-2 bg-slate-950/40 border border-slate-900 p-3 rounded-xl text-center">
                <div>
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Policies</span>
                  <div className="text-sm font-bold text-slate-200 mt-0.5">
                    {c.policies ? c.policies.length : 0}
                  </div>
                </div>
                <div>
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Claims Filed</span>
                  <div className="text-sm font-bold text-slate-200 mt-0.5">
                    {c.claims ? c.claims.length : 0}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}