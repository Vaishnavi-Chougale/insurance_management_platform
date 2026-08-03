import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { formatCurrency } from '../utils/format';
import { 
  FileText, 
  FileCheck2, 
  AlertTriangle, 
  TrendingUp, 
  Users, 
  ShieldAlert, 
  PlusCircle, 
  Sparkles,
  CreditCard,
  CheckCircle2,
  Bot
} from 'lucide-react';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
);

export default function Dashboard() {
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const [metrics, setMetrics] = useState({
    activePolicies: 0,
    totalPremiums: 0,
    flaggedClaims: 0,
    totalCustomers: 0
  });

  const [duePremiums, setDuePremiums] = useState([]);
  const [myPolicies, setMyPolicies] = useState([]);
  const [loading, setLoading] = useState(true);

  // Chart data state
  const [chartData, setChartData] = useState({
    policies: { labels: [], datasets: [] },
    premiums: { labels: [], datasets: [] }
  });

  // Profile Edit states
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileError, setProfileError] = useState('');
  const [updatingProfile, setUpdatingProfile] = useState(false);

  useEffect(() => {
    if (user && user.customer) {
      setProfileName(user.customer.name || '');
      setProfilePhone(user.customer.phone || '');
      setProfileAddress(user.customer.address || '');
    }
  }, [user]);

  // PDF Download Helper
  const handleDownloadPDF = async (url, filename) => {
    try {
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const blob = await res.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(blobUrl);
      } else {
        alert('Failed to generate PDF document');
      }
    } catch (err) {
      console.error('PDF download error:', err);
      alert('Error downloading PDF');
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileSuccess('');
    setProfileError('');
    setUpdatingProfile(true);

    try {
      const res = await fetch(`/api/customers/${user.customer.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: profileName,
          phone: profilePhone,
          address: profileAddress
        })
      });

      const data = await res.json();
      if (res.ok) {
        setProfileSuccess('Profile details successfully updated!');
      } else {
        setProfileError(data.error || 'Failed to update profile.');
      }
    } catch (err) {
      console.error('Update profile error:', err);
      setProfileError('Failed to update profile details.');
    } finally {
      setUpdatingProfile(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [user]);

  const fetchDashboardData = async () => {
    if (!user) return;
    setLoading(true);

    try {
      // 1. Fetch policies
      const policiesRes = await fetch('/api/policies', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const policies = await policiesRes.json();

      // 2. Fetch claims
      const claimsRes = await fetch('/api/claims', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const claims = await claimsRes.json();

      // 3. Fetch due/overdue premiums
      const dueRes = await fetch('/api/premiums/due', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const due = await dueRes.json();
      setDuePremiums(due);

      if (user.role === 'CUSTOMER') {
        const activeCount = policies.filter(p => p.status === 'Active').length;
        const totalPaid = policies.flatMap(p => p.payments || [])
          .filter(pay => pay.status === 'Paid')
          .reduce((sum, pay) => sum + pay.amountPaid, 0);

        setMyPolicies(policies);

        setMetrics({
          activePolicies: activeCount,
          totalPremiums: totalPaid,
          flaggedClaims: claims.filter(c => c.status === 'Pending').length,
          totalCustomers: 0 // Not relevant for single customer
        });
      } else {
        // Admin/Agent aggregate views
        const customersRes = await fetch('/api/customers', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const customers = await customersRes.json();

        const activeCount = policies.filter(p => p.status === 'Active').length;
        const totalCollected = policies.flatMap(p => p.payments || [])
          .filter(pay => pay.status === 'Paid')
          .reduce((sum, pay) => sum + pay.amountPaid, 0);
        
        // Fraud Flag Rate: Claims with risk score >= 50
        const highRiskClaims = claims.filter(c => c.riskScore >= 35).length;

        setMetrics({
          activePolicies: activeCount,
          totalPremiums: totalCollected,
          flaggedClaims: highRiskClaims,
          totalCustomers: customers.length
        });

        // Parse policy types count for Doughnut Chart
        const policyTypes = {};
        policies.forEach(p => {
          policyTypes[p.type] = (policyTypes[p.type] || 0) + 1;
        });

        // Fetch real last-6-months premium collection totals for the bar chart
        let monthlyLabels = [];
        let monthlyData = [];
        try {
          const monthlyRes = await fetch('/api/reports/monthly-premiums', {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (monthlyRes.ok) {
            const monthly = await monthlyRes.json();
            monthlyLabels = monthly.labels;
            monthlyData = monthly.data;
          }
        } catch (monthlyErr) {
          console.error('Monthly premiums fetch error:', monthlyErr);
        }

        setChartData({
          policies: {
            labels: Object.keys(policyTypes),
            datasets: [{
              label: 'Policies Distribution',
              data: Object.values(policyTypes),
              backgroundColor: [
                'rgba(59, 130, 246, 0.6)',   // Blue
                'rgba(168, 85, 247, 0.6)',   // Purple
                'rgba(244, 63, 94, 0.6)',    // Red
                'rgba(16, 185, 129, 0.6)'    // Emerald
              ],
              borderColor: [
                '#3b82f6',
                '#a855f7',
                '#f43f5e',
                '#10b981'
              ],
              borderWidth: 1,
            }]
          },
          premiums: {
            labels: monthlyLabels,
            datasets: [{
              label: 'Monthly Premium Collection (₹)',
              data: monthlyData,
              backgroundColor: 'rgba(59, 130, 246, 0.4)',
              borderColor: '#3b82f6',
              borderWidth: 2,
              borderRadius: 8
            }]
          }
        });
      }

    } catch (error) {
      console.error('Error loading dashboard data', error);
    } finally {
      setLoading(false);
    }
  };

  const getRiskLabel = (score) => {
    if (score >= 70) return 'High';
    if (score >= 35) return 'Medium';
    return 'Low';
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-950 text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <span className="flex gap-1.5">
            <span className="w-2 h-2 bg-blue-500 rounded-full animate-ping"></span>
            <span className="w-2 h-2 bg-blue-500 rounded-full animate-ping [animation-delay:0.2s]"></span>
            <span className="w-2 h-2 bg-blue-500 rounded-full animate-ping [animation-delay:0.4s]"></span>
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider">Syncing analytics databases...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100">
      
      {/* Upper Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 font-outfit">
            Operational Dashboard
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {user.role === 'CUSTOMER' 
              ? `Welcome back, ${user.customer?.name || user.email}. View your active coverage profiles.`
              : `Insurance Management Operational Console • Active Role: ${user.role}`
            }
          </p>
        </div>

        {user.role === 'CUSTOMER' ? (
          <div className="flex gap-3">
            <button 
              onClick={() => navigate('/claims')}
              className="bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs px-4 py-2.5 rounded-xl cursor-pointer transition-all duration-200 flex items-center gap-2 shadow-lg shadow-blue-600/10"
            >
              <PlusCircle className="w-4 h-4" />
              File New Claim
            </button>
            <button 
              onClick={() => navigate('/premiums')}
              className="bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200 font-semibold text-xs px-4 py-2.5 rounded-xl cursor-pointer transition-all duration-200 flex items-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              Pay Premium
            </button>
          </div>
        ) : (
          <div className="flex gap-3">
            <button 
              onClick={() => handleDownloadPDF('/api/reports/business-pdf', 'Insurance_Management_Business_Report.pdf')}
              className="bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs px-4 py-2.5 rounded-xl cursor-pointer transition-all duration-200 flex items-center gap-2 shadow-lg shadow-blue-600/10"
            >
              <FileText className="w-4 h-4" />
              Export Business Report (PDF)
            </button>
          </div>
        )}
      </div>

      {/* Due Payments Notification Banner */}
      {duePremiums.length > 0 && (
        <div className="mb-8 p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <div>
              <h4 className="text-xs font-bold text-amber-200 uppercase tracking-wider font-outfit">
                Outstanding Premium Warning
              </h4>
              <p className="text-xs text-amber-300/80 mt-0.5">
                {user.role === 'CUSTOMER'
                  ? `You have ${duePremiums.length} pending or overdue premium payment(s). Pay now to prevent lapses.`
                  : `There are ${duePremiums.length} policies currently overdue or pending payment.`
                }
              </p>
            </div>
          </div>
          <button 
            onClick={() => navigate('/premiums')}
            className="text-[11px] font-bold text-amber-400 border border-amber-500/20 hover:bg-amber-500/10 px-3.5 py-2 rounded-xl transition-all cursor-pointer self-start sm:self-auto"
          >
            Review Billings
          </button>
        </div>
      )}

      {/* Analytics Card Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        
        {/* Metric 1 */}
        <div className="glass-card rounded-2xl p-6 relative overflow-hidden flex items-center gap-4">
          <div className="p-3 bg-blue-600/10 text-blue-400 border border-blue-500/15 rounded-xl">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {user.role === 'CUSTOMER' ? 'Active Coverage' : user.role === 'AGENT' ? 'My Active Policies' : 'Active Policies'}
            </span>
            <h3 className="text-2xl font-bold mt-1 text-slate-100 font-outfit">
              {metrics.activePolicies}
            </h3>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="glass-card rounded-2xl p-6 relative overflow-hidden flex items-center gap-4">
          <div className="p-3 bg-emerald-600/10 text-emerald-400 border border-emerald-500/15 rounded-xl">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {user.role === 'CUSTOMER' ? 'Total Invested' : user.role === 'AGENT' ? 'My Premiums Settled' : 'Premiums Settled'}
            </span>
            <h3 className="text-2xl font-bold mt-1 text-slate-100 font-outfit">
              {formatCurrency(metrics.totalPremiums)}
            </h3>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="glass-card rounded-2xl p-6 relative overflow-hidden flex items-center gap-4">
          <div className="p-3 bg-rose-600/10 text-rose-400 border border-rose-500/15 rounded-xl">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {user.role === 'CUSTOMER' ? 'Open Claims' : user.role === 'AGENT' ? 'My AI Fraud Flags' : 'AI Fraud Flags'}
            </span>
            <h3 className="text-2xl font-bold mt-1 text-slate-100 font-outfit">
              {metrics.flaggedClaims}
            </h3>
          </div>
        </div>

        {/* Metric 4 */}
        <div className="glass-card rounded-2xl p-6 relative overflow-hidden flex items-center gap-4">
          <div className="p-3 bg-purple-600/10 text-purple-400 border border-purple-500/15 rounded-xl">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {user.role === 'CUSTOMER' ? 'AI Score Index' : user.role === 'AGENT' ? 'My Clients' : 'Active Customers'}
            </span>
            <h3 className="text-2xl font-bold mt-1 text-slate-100 font-outfit">
              {user.role === 'CUSTOMER' ? 'A+' : metrics.totalCustomers}
            </h3>
          </div>
        </div>

      </div>

      {/* Main Content Area */}
      {user.role !== 'CUSTOMER' ? (
        // Admin / Agent Analytics Charts
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Doughnut Chart */}
          <div className="glass-card rounded-2xl p-6 lg:col-span-1 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-100 font-outfit mb-1">
                Coverage Portfolio Split
              </h3>
              <p className="text-[11px] text-slate-400 mb-6">Distribution by insurance package type</p>
            </div>
            <div className="h-[220px] flex items-center justify-center">
              {chartData.policies.labels.length > 0 ? (
                <Doughnut 
                  data={chartData.policies} 
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'bottom',
                        labels: { color: '#94a3b8', font: { size: 10 } }
                      }
                    }
                  }}
                />
              ) : (
                <span className="text-xs text-slate-500">No policy distribution details available</span>
              )}
            </div>
          </div>

          {/* Bar Chart */}
          <div className="glass-card rounded-2xl p-6 lg:col-span-2">
            <h3 className="text-sm font-bold text-slate-100 font-outfit mb-1">
              Premium Collections Trend
            </h3>
            <p className="text-[11px] text-slate-400 mb-6">Monthly historical premiums collected vs current cycle</p>
            <div className="h-[230px]">
              <Bar 
                data={chartData.premiums}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
                    y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } }
                  },
                  plugins: {
                    legend: { display: false }
                  }
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        // Customer Specific Quick Portal View
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Column 1: Active Insurance Packages & AI Info */}
          <div className="lg:col-span-2 flex flex-col gap-8">
            <div className="glass-card rounded-2xl p-6">
              <h3 className="text-sm font-bold text-slate-100 font-outfit mb-4">
                Active Insurance Packages
              </h3>
              <div className="flex flex-col gap-4">
                {myPolicies.length > 0 ? (
                  myPolicies.map((p) => (
                    <div key={p.id} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-blue-400 font-bold uppercase">{p.policyNumber}</span>
                        <h4 className="text-xs font-semibold text-slate-200 mt-0.5">{p.type} Insurance Plan</h4>
                        <p className="text-[10px] text-slate-400 mt-1">
                          Limit: {formatCurrency(p.coverageLimit)} • Monthly: {formatCurrency(p.premiumAmount)}
                        </p>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase border ${
                        p.status === 'Active'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : p.status === 'Lapsed'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                      }`}>
                        {p.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">No insurance packages found on your account yet.</p>
                )}
              </div>
            </div>

            {/* AI Features Highlight */}
            <div className="glass-card rounded-2xl p-6 bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950/20 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute right-0 top-0 w-36 h-36 bg-blue-600/5 rounded-full blur-2xl"></div>
              <div>
                <div className="flex items-center gap-2 text-blue-400 font-semibold mb-2">
                  <Sparkles className="w-5 h-5 fill-blue-500/20" />
                  <span className="text-xs font-bold uppercase tracking-wider font-outfit">AI Claims Assistant</span>
                </div>
                <h3 className="text-lg font-bold text-slate-100 font-outfit leading-snug">
                  Accelerate claim reviews with on-device intelligence
                </h3>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  Our embedded AI extracts details from medical receipts or repair invoices using local OCR, checking details instantly to populate fields and speed up Agent decision approvals.
                </p>
              </div>

              <div className="mt-6 flex items-center gap-3 bg-slate-950/60 border border-slate-900 p-4 rounded-2xl">
                <Bot className="w-8 h-8 text-blue-400 flex-shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-slate-200 font-outfit">Claims RAG Chatbot Active</h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Click the floating chat widget on the bottom right to check claims or premiums offline.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: Personal Profile View & Edit */}
          <div className="lg:col-span-1">
            <div className="glass-card rounded-2xl p-6 flex flex-col gap-6">
              <div>
                <h3 className="text-sm font-bold text-slate-100 font-outfit mb-1">
                  My Profile Information
                </h3>
                <p className="text-[11px] text-slate-400">View or update your registered contact details.</p>
              </div>

              {profileSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-xl text-[11px]">
                  {profileSuccess}
                </div>
              )}

              {profileError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-xl text-[11px]">
                  {profileError}
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Phone Number</label>
                  <input
                    type="text"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Residential Address</label>
                  <textarea
                    rows="3"
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  ></textarea>
                </div>

                <button
                  type="submit"
                  disabled={updatingProfile}
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-xl mt-2 cursor-pointer transition-all shadow-lg flex items-center justify-center gap-2"
                >
                  {updatingProfile ? 'Saving...' : 'Save Profile Details'}
                </button>
              </form>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}