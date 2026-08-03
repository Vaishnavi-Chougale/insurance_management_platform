import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { CreditCard, CheckCircle, AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import { formatCurrency } from '../utils/format';

export default function Premiums() {
  const { user, token } = useAuth();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionSuccess, setActionSuccess] = useState('');

  useEffect(() => {
    fetchPayments();
  }, [user]);

  const fetchPayments = async () => {
    try {
      const res = await fetch('/api/premiums', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setPayments(data);
      }
    } catch (err) {
      console.error('Failed to fetch premium payments', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePay = async (id) => {
    setActionSuccess('');
    try {
      const res = await fetch(`/api/premiums/${id}/pay`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();

      if (res.ok) {
        setActionSuccess('Premium payment processed successfully! Next month invoice has been scheduled.');
        fetchPayments();
      } else {
        alert(data.error || 'Payment failed.');
      }
    } catch (err) {
      console.error('Failed to pay premium', err);
    }
  };

  const handleDownloadPDF = async (id) => {
    try {
      const res = await fetch(`/api/premiums/${id}/receipt`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const blob = await res.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `Receipt_${id.substring(0, 8)}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(blobUrl);
      } else {
        alert('Failed to download receipt');
      }
    } catch (err) {
      console.error('PDF error:', err);
      alert('Error fetching receipt PDF');
    }
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case 'Paid': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'Overdue': return 'bg-rose-500/10 text-rose-400 border-rose-500/20 pulse-green pulse-g';
      default: return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-950 text-slate-400">
        <span className="text-xs font-semibold uppercase tracking-wider animate-pulse">Syncing premium ledgers...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100">
      
      {/* Header */}
      <div className="flex items-center justify-between gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 font-outfit">
            Premiums & Billing
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Review ledger statements, pay balances, and track payment schedules.
          </p>
        </div>
      </div>

      {actionSuccess && (
        <div className="mb-6 p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-2xl flex items-center gap-3 text-xs leading-relaxed animate-in fade-in duration-300">
          <CheckCircle className="w-5 h-5 flex-shrink-0 text-emerald-400" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Premiums List */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {payments.length === 0 ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center">
            <CreditCard className="w-12 h-12 mb-3 text-slate-600" />
            <p className="text-sm font-semibold">No payment invoices registered.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/40 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="px-6 py-4">Policy Number</th>
                  {user.role !== 'CUSTOMER' && <th className="px-6 py-4">Customer</th>}
                  <th className="px-6 py-4">Amount</th>
                  <th className="px-6 py-4">Due Date</th>
                  <th className="px-6 py-4">Payment Date</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-900/25 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-blue-400 uppercase">
                      {pay.policy?.policyNumber}
                    </td>
                    {user.role !== 'CUSTOMER' && (
                      <td className="px-6 py-4 font-semibold text-slate-200">
                        {pay.policy?.customer?.name || 'Unknown'}
                      </td>
                    )}
                    <td className="px-6 py-4 font-semibold text-slate-300">
                      {formatCurrency(pay.amountPaid > 0 ? pay.amountPaid : pay.policy?.premiumAmount)}
                    </td>
                    <td className="px-6 py-4 text-slate-400">
                      {new Date(pay.dueDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-slate-400">
                      {pay.paymentDate ? new Date(pay.paymentDate).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold uppercase tracking-wider ${getStatusStyle(pay.status)}`}>
                        {pay.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {pay.status !== 'Paid' ? (
                        user.role === 'CUSTOMER' ? (
                          <button
                            onClick={() => handlePay(pay.id)}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[10px] px-3.5 py-1.5 rounded-xl cursor-pointer transition-all duration-200 shadow-md shadow-blue-600/10"
                          >
                            Pay Invoice
                          </button>
                        ) : (
                          <span className="text-slate-500 italic">Pending</span>
                        )
                      ) : (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleDownloadPDF(pay.id)}
                            className="bg-sky-600 hover:bg-sky-500 text-white font-semibold text-[10px] px-3.5 py-1.5 rounded-xl cursor-pointer transition-all duration-200"
                          >
                            Receipt
                          </button>
                          <span className="text-slate-500 flex items-center gap-1 font-semibold">
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                            Settled
                          </span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}