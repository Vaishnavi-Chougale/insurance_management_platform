import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { PlusCircle, FileText, CheckCircle, AlertCircle, X, ShieldAlert, Sparkles } from 'lucide-react';
import { formatCurrency } from '../utils/format';

export default function Policies() {
  const { user, token } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  // Form states
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [type, setType] = useState('Health');
  const [coverageLimit, setCoverageLimit] = useState('');
  const [premiumAmount, setPremiumAmount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [durationMonths, setDurationMonths] = useState('12');
  const [formError, setFormError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  useEffect(() => {
    fetchPolicies();
    if (user && user.role !== 'CUSTOMER') {
      fetchCustomers();
    }
  }, [user]);

  const fetchPolicies = async () => {
    try {
      const res = await fetch('/api/policies', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.ok ? await res.json() : [];
        setPolicies(data);
      }
    } catch (err) {
      console.error('Failed to load policies', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await fetch('/api/customers', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCustomers(data);
        if (data.length > 0) setSelectedCustomerId(data[0].id);
      }
    } catch (err) {
      console.error('Failed to load customers list', err);
    }
  };

  const handleCreatePolicy = async (e) => {
    e.preventDefault();
    setFormError('');
    setActionSuccess('');

    if (!selectedCustomerId || !coverageLimit || !premiumAmount) {
      setFormError('Please fill out all required fields.');
      return;
    }

    try {
      const res = await fetch('/api/policies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          customerId: selectedCustomerId,
          type,
          coverageLimit: parseFloat(coverageLimit),
          premiumAmount: parseFloat(premiumAmount),
          startDate: startDate || undefined,
          durationMonths: parseInt(durationMonths)
        })
      });

      const data = await res.json();
      if (res.ok) {
        setActionSuccess('Insurance policy successfully created and initial invoices generated!');
        setIsOpen(false);
        // Reset form
        setCoverageLimit('');
        setPremiumAmount('');
        setStartDate('');
        fetchPolicies();
      } else {
        setFormError(data.error || 'Failed to create policy.');
      }
    } catch (err) {
      console.error('Create policy failure', err);
      setFormError('Network failure. Please verify backend connection.');
    }
  };

  const handleRenew = async (id) => {
    setActionSuccess('');
    try {
      const res = await fetch(`/api/policies/${id}/renew`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setActionSuccess('Policy successfully renewed for an additional year!');
        fetchPolicies();
      }
    } catch (err) {
      console.error('Renew policy failure', err);
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm('Are you absolutely sure you want to cancel this policy? All future billings will be removed immediately.')) return;
    
    setActionSuccess('');
    try {
      const res = await fetch(`/api/policies/${id}/cancel`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setActionSuccess('Policy status set to CANCELLED.');
        fetchPolicies();
      }
    } catch (err) {
      console.error('Cancel policy failure', err);
    }
  };

  const handleDownloadPDF = async (id, policyNumber) => {
    try {
      const res = await fetch(`/api/policies/${id}/pdf`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const blob = await res.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `Policy_${policyNumber}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(blobUrl);
      } else {
        alert('Failed to download certificate');
      }
    } catch (err) {
      console.error('PDF error:', err);
      alert('Error fetching certificate PDF');
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-950 text-slate-400">
        <span className="text-xs font-semibold uppercase tracking-wider animate-pulse">Syncing policy directories...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100">
      
      {/* Header */}
      <div className="flex items-center justify-between gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 font-outfit">
            Policy Registry
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Manage coverages, generate premium structures, and handle renewal cycles.
          </p>
        </div>

        {user && user.role !== 'CUSTOMER' && (
          <button
            onClick={() => setIsOpen(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs px-4 py-2.5 rounded-xl cursor-pointer transition-all duration-200 flex items-center gap-2 shadow-lg shadow-blue-600/10"
          >
            <PlusCircle className="w-4 h-4" />
            Issue Policy
          </button>
        )}
      </div>

      {actionSuccess && (
        <div className="mb-6 p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-2xl flex items-center gap-3 text-xs leading-relaxed animate-in fade-in duration-300">
          <CheckCircle className="w-5 h-5 flex-shrink-0 text-emerald-400" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Policies Queue Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {policies.length === 0 ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center">
            <FileText className="w-12 h-12 mb-3 text-slate-600" />
            <p className="text-sm font-semibold">No policies found in database.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/40 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="px-6 py-4">Policy Number</th>
                  {user.role !== 'CUSTOMER' && <th className="px-6 py-4">Customer Name</th>}
                  <th className="px-6 py-4">Type</th>
                  <th className="px-6 py-4">Coverage Limit</th>
                  <th className="px-6 py-4">Monthly Premium</th>
                  <th className="px-6 py-4">Valid Period</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {policies.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/25 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-blue-400 uppercase">{p.policyNumber}</td>
                    {user.role !== 'CUSTOMER' && (
                      <td className="px-6 py-4 font-semibold text-slate-200">
                        {p.customer?.name || 'Unknown'}
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 bg-slate-800 text-slate-300 rounded-lg font-semibold border border-slate-700/50">
                        {p.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-300">{formatCurrency(p.coverageLimit)}</td>
                    <td className="px-6 py-4 font-semibold text-slate-300">{formatCurrency(p.premiumAmount)}</td>
                    <td className="px-6 py-4 text-slate-400">
                      {new Date(p.startDate).toLocaleDateString()} - {new Date(p.endDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        p.status === 'Active' 
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                          : p.status === 'Lapsed'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleDownloadPDF(p.id, p.policyNumber)}
                          className="bg-sky-600 hover:bg-sky-500 text-white font-semibold px-3 py-1.5 rounded-xl cursor-pointer transition-all duration-200"
                        >
                          Certificate
                        </button>
                        {p.status === 'Active' ? (
                          <>
                            <button
                              onClick={() => handleRenew(p.id)}
                              className="bg-blue-600/10 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/20 hover:border-blue-500 px-3 py-1.5 rounded-xl cursor-pointer transition-all duration-200"
                            >
                              Renew
                            </button>
                            <button
                              onClick={() => handleCancel(p.id)}
                              className="bg-rose-500/10 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/20 hover:border-rose-500 px-3 py-1.5 rounded-xl cursor-pointer transition-all duration-200"
                            >
                              Cancel
                            </button>
                          </>
                        ) : p.status === 'Lapsed' ? (
                          <button
                            onClick={() => handleRenew(p.id)}
                            className="bg-emerald-600/10 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-500/20 hover:border-emerald-500 px-3 py-1.5 rounded-xl cursor-pointer transition-all duration-200"
                          >
                            Reactivate (Pay Premium)
                          </button>
                        ) : (
                          <span className="text-slate-500 italic">No actions available</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Policy Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md glass-card rounded-3xl p-6 relative flex flex-col max-h-[90vh] overflow-y-auto">
            <button 
              onClick={() => setIsOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-100 font-outfit mb-1 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-400" />
              Issue New Policy
            </h3>
            <p className="text-xs text-slate-400 mb-6">Link coverages and generate premium schedules for clients.</p>

            {formError && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-xl flex items-center gap-2.5 text-xs">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreatePolicy} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Associate Customer</label>
                <select
                  required
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500 bg-slate-900 text-slate-100"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id} className="bg-slate-950">
                      {c.name} ({c.user?.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Policy Type</label>
                <select
                  required
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500 bg-slate-900 text-slate-100"
                >
                  <option value="Health" className="bg-slate-950">Health Insurance</option>
                  <option value="Auto" className="bg-slate-950">Auto Insurance</option>
                  <option value="Home" className="bg-slate-950">Home Insurance</option>
                  <option value="Life" className="bg-slate-950">Life Insurance</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Coverage Limit (₹)</label>
                  <input
                    type="number"
                    required
                    value={coverageLimit}
                    onChange={(e) => setCoverageLimit(e.target.value)}
                    placeholder="50000"
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Monthly Premium (₹)</label>
                  <input
                    type="number"
                    required
                    value={premiumAmount}
                    onChange={(e) => setPremiumAmount(e.target.value)}
                    placeholder="150"
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Duration (Months)</label>
                  <input
                    type="number"
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(e.target.value)}
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-xl mt-4 cursor-pointer transition-all shadow-lg"
              >
                Create Policy
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}