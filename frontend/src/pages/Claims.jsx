import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../utils/format';
import { 
  FileCheck2, 
  Upload, 
  Sparkles, 
  ShieldAlert, 
  Eye, 
  X, 
  Check, 
  AlertTriangle,
  FileText
} from 'lucide-react';

export default function Claims() {
  const { user, token } = useAuth();
  const [claims, setClaims] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [policiesError, setPoliciesError] = useState('');

  // Customer submit states
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [description, setDescription] = useState('');
  const [amountRequested, setAmountRequested] = useState('');
  const [incidentDate, setIncidentDate] = useState('');
  const [file, setFile] = useState(null);
  
  // OCR Temp Prefill states
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrPrefillData, setOcrPrefillData] = useState(null);
  const [tempFilePath, setTempFilePath] = useState('');

  // UI States
  const [activeClaim, setActiveClaim] = useState(null);
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    fetchClaims();
    if (user && user.role === 'CUSTOMER' && token) {
      fetchPolicies();
    }
  }, [user, token]);

  const fetchClaims = async () => {
    try {
      const res = await fetch('/api/claims', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setClaims(data);
      }
    } catch (err) {
      console.error('Failed to load claims', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPolicies = async () => {
    setPoliciesLoading(true);
    setPoliciesError('');
    try {
      const res = await fetch('/api/policies?claimable=true', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setPolicies(data);
        if (data.length > 0) {
          setSelectedPolicyId(data[0].id);
        } else {
          setSelectedPolicyId('');
        }
      } else {
        setPolicies([]);
        setSelectedPolicyId('');
        setPoliciesError(data.error || 'Failed to load eligible policies.');
      }
    } catch (err) {
      console.error('Failed to load customer active policies', err);
      setPolicies([]);
      setSelectedPolicyId('');
      setPoliciesError('Unable to load policies. Please try again.');
    } finally {
      setPoliciesLoading(false);
    }
  };

  // OCR Prefill triggers as soon as the customer drops a document
  const handleFileChange = async (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setOcrLoading(true);
    setSubmitError('');

    const formData = new FormData();
    formData.append('document', selectedFile);

    try {
      const res = await fetch('/api/claims/ocr-prefill', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });

      const data = await res.json();
      if (res.ok) {
        setOcrPrefillData(data.extractedData);
        setTempFilePath(data.tempFilePath);
        
        // Auto-populate form based on AI OCR extractions
        if (data.extractedData.amount) {
          setAmountRequested(data.extractedData.amount);
        }
        if (data.extractedData.date) {
          // Convert standard date formats into YYYY-MM-DD for html input field
          try {
            const parsedDate = new Date(data.extractedData.date).toISOString().split('T')[0];
            setIncidentDate(parsedDate);
          } catch (e) {
            setIncidentDate(data.extractedData.date);
          }
        }
      } else {
        setSubmitError(data.error || 'OCR could not parse document. Manual inputs active.');
      }
    } catch (err) {
      console.error('OCR service connection error', err);
      setSubmitError('OCR service timeout. Manual inputs active.');
    } finally {
      setOcrLoading(false);
    }
  };

  // Final submit claim
  const handleSubmitClaim = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');

    if (!selectedPolicyId || !amountRequested || !incidentDate) {
      setSubmitError('Please fill out all required fields.');
      return;
    }

    const formData = new FormData();
    formData.append('policyId', selectedPolicyId);
    formData.append('description', description);
    formData.append('amountRequested', amountRequested);
    formData.append('incidentDate', incidentDate);
    
    if (tempFilePath) {
      formData.append('tempFilePath', tempFilePath);
      formData.append('ocrDataString', JSON.stringify(ocrPrefillData));
    } else if (file) {
      formData.append('document', file);
    }

    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });

      const data = await res.json();
      if (res.ok) {
        setSubmitSuccess(`Claim successfully filed with AI Risk Score: ${data.claim.riskScore}/100.`);
        // Reset states
        setDescription('');
        setAmountRequested('');
        setIncidentDate('');
        setFile(null);
        setOcrPrefillData(null);
        setTempFilePath('');
        fetchClaims();
      } else {
        setSubmitError(data.error || 'Claim submission failed.');
      }
    } catch (err) {
      console.error('Claim submit error', err);
      setSubmitError('Network error. Failed to file claim.');
    }
  };

  const handleDecision = async (id, status) => {
    try {
      const res = await fetch(`/api/claims/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status })
      });

      if (res.ok) {
        setActiveClaim(null);
        fetchClaims();
      }
    } catch (err) {
      console.error('Status update failure', err);
    }
  };

  const getRiskColor = (badge) => {
    if (badge === 'High') return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
    if (badge === 'Medium') return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
  };

  const getRiskLabel = (badge) => badge;

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-950 text-slate-400">
        <span className="text-xs font-semibold uppercase tracking-wider animate-pulse">Syncing claims queue...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100">
      
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 font-outfit">
          Claims Operations Center
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Monitor risk score thresholds, evaluate OCR document matches, and process payouts.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        
        {/* Left Columns (Submission form or claims listing queue) */}
        <div className="xl:col-span-2 flex flex-col gap-8">
          
          {user.role === 'CUSTOMER' && (
            <div className="glass-card rounded-2xl p-6 relative overflow-hidden">
              <div className="absolute right-0 top-0 w-36 h-36 bg-blue-600/5 rounded-full blur-2xl"></div>
              
              <h2 className="text-lg font-bold text-slate-100 font-outfit mb-1 flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-blue-400" />
                Submit New Incident Claim
              </h2>
              <p className="text-xs text-slate-400 mb-6">Upload receipts or repair estimates to trigger OCR auto-prefill.</p>

              {policiesError && (
                <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-2xl flex items-center gap-3 text-xs leading-relaxed">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
                  <span>{policiesError}</span>
                </div>
              )}

              {!policiesLoading && !policiesError && policies.length === 0 && (
                <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded-2xl text-xs leading-relaxed">
                  <p className="font-semibold mb-1">You have no active policies eligible for claims.</p>
                  <p className="text-amber-200/80">
                    Lapsed or cancelled policies cannot be used to file new claims. Visit the{' '}
                    <Link to="/policies" className="text-blue-400 hover:text-blue-300 underline">
                      Policies page
                    </Link>{' '}
                    to renew or contact your agent.
                  </p>
                </div>
              )}

              {submitError && (
                <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-2xl flex items-center gap-3 text-xs leading-relaxed">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
                  <span>{submitError}</span>
                </div>
              )}

              {submitSuccess && (
                <div className="mb-6 p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-2xl flex items-center gap-3 text-xs leading-relaxed">
                  <Check className="w-5 h-5 flex-shrink-0 text-emerald-400" />
                  <span>{submitSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSubmitClaim} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select Policy</label>
                    <select
                      value={selectedPolicyId}
                      onChange={(e) => setSelectedPolicyId(e.target.value)}
                      disabled={policiesLoading || policies.length === 0}
                      className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500 bg-slate-900 text-slate-200 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {policiesLoading ? (
                        <option value="" className="bg-slate-950">Loading policies...</option>
                      ) : policies.length === 0 ? (
                        <option value="" className="bg-slate-950">No eligible policies</option>
                      ) : (
                        policies.map(p => (
                          <option key={p.id} value={p.id} className="bg-slate-950">
                            {p.type} Insurance ({p.policyNumber})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Supporting Document (PDF/Image)
                    </label>
                    <div className="relative">
                      <input
                        type="file"
                        onChange={handleFileChange}
                        className="hidden"
                        id="document-upload"
                        accept="image/*,application/pdf"
                      />
                      <label
                        htmlFor="document-upload"
                        className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500 flex items-center justify-between cursor-pointer hover:bg-slate-800/40 text-slate-400 hover:text-slate-200"
                      >
                        <span className="truncate">{file ? file.name : 'Select file...'}</span>
                        <Upload className="w-4 h-4 text-blue-400 flex-shrink-0" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* OCR Prefill Notification Banner */}
                {ocrLoading && (
                  <div className="p-3 bg-blue-500/10 border border-blue-500/20 text-blue-300 rounded-xl flex items-center gap-3 text-xs leading-relaxed animate-pulse">
                    <Sparkles className="w-5 h-5 text-blue-400 flex-shrink-0" />
                    <span>Analyzing document text with local OCR engine. Populating fields...</span>
                  </div>
                )}

                {ocrPrefillData && (
                  <div className="p-4 bg-purple-500/10 border border-purple-500/20 text-purple-300 rounded-xl text-xs flex flex-col gap-2">
                    <div className="flex items-center gap-2 font-bold font-outfit uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-purple-400 fill-purple-400/20" />
                      AI OCR Extracted Prefill Fields
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-1 font-mono text-[10px]">
                      <div>Name: <span className="text-slate-100 font-bold">{ocrPrefillData.name || 'N/A'}</span></div>
                      <div>Amount: <span className="text-slate-100 font-bold">{ocrPrefillData.amount ? formatCurrency(ocrPrefillData.amount) : 'N/A'}</span></div>
                      <div>Date: <span className="text-slate-100 font-bold">{ocrPrefillData.date || 'N/A'}</span></div>
                      <div>Policy: <span className="text-slate-100 font-bold">{ocrPrefillData.policyNumber || 'N/A'}</span></div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Claim Amount Requested (₹)</label>
                    <input
                      type="number"
                      required
                      value={amountRequested}
                      onChange={(e) => setAmountRequested(e.target.value)}
                      placeholder="0.00"
                      className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Incident Date</label>
                    <input
                      type="date"
                      required
                      value={incidentDate}
                      onChange={(e) => setIncidentDate(e.target.value)}
                      className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Incident Description</label>
                  <textarea
                    rows="3"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide details about the incident..."
                    className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500"
                  ></textarea>
                </div>

                <button
                  type="submit"
                  disabled={ocrLoading || policiesLoading || policies.length === 0 || !selectedPolicyId}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold py-3 rounded-xl mt-2 cursor-pointer transition-all shadow-lg"
                >
                  File AI Risk Checked Claim
                </button>
              </form>
            </div>
          )}

          {/* Claims Queue Listing */}
          <div className="glass-card rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-100 font-outfit mb-6">
              {user.role === 'CUSTOMER' ? 'My Claim Submissions' : 'Claims Queue (AI Risk Evaluated)'}
            </h3>

            {claims.length === 0 ? (
              <div className="p-12 text-center text-slate-500 flex flex-col items-center">
                <FileCheck2 className="w-12 h-12 mb-3 text-slate-600" />
                <p className="text-xs font-semibold">No claims registered on database.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {claims.map((c) => (
                  <div 
                    key={c.id} 
                    className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-blue-400 uppercase">{c.claimNumber}</span>
                        <span className={`text-[9px] px-2 py-0.5 border rounded-full font-bold uppercase tracking-wider ${getRiskColor(c.riskBadge)}`}>
                          AI Risk: {c.riskBadge} ({c.riskScore}/10)
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-slate-200 mt-2">{c.description || 'No description'}</h4>
                      <p className="text-[10px] text-slate-400 mt-1">
                        Amount: <span className="font-semibold text-slate-300">{formatCurrency(c.amountRequested)}</span> • 
                        Incident Date: <span className="font-semibold text-slate-300">{new Date(c.incidentDate).toLocaleDateString()}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className={`text-[10px] px-2.5 py-0.5 border rounded-full font-bold uppercase tracking-wider ${
                        c.status === 'Approved' 
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : c.status === 'Rejected'
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      }`}>
                        {c.status}
                      </span>
                      
                      <button
                        onClick={() => setActiveClaim(c)}
                        className="p-2 bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-slate-100 rounded-lg cursor-pointer hover:bg-slate-800 transition-colors"
                        title="View Full Risk Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Right Details Column (Active Claim detail view with AI Explanations) */}
        <div className="xl:col-span-1">
          {activeClaim ? (
            <div className="glass-card rounded-2xl p-6 border-blue-500/20 glow-blue animate-in fade-in zoom-in-95 duration-200 flex flex-col gap-6 sticky top-28">
              <div className="flex justify-between items-start">
                <div>
                  <span className="font-mono text-xs font-bold text-blue-400 uppercase">{activeClaim.claimNumber}</span>
                  <h3 className="text-lg font-bold text-slate-100 font-outfit mt-0.5">Claim Details</h3>
                </div>
                <button 
                  onClick={() => setActiveClaim(null)}
                  className="p-1 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Explainable Risk Scoring Badge Section */}
              <div className={`p-4 border rounded-2xl flex flex-col gap-2 ${getRiskColor(activeClaim.riskBadge)}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider font-outfit">AI Fraud Assessment</span>
                  <span className="text-xs font-bold font-mono">{activeClaim.riskScore}/10</span>
                </div>
                <div className="text-2xl font-black font-outfit tracking-tight uppercase">
                  {activeClaim.riskBadge} Risk
                </div>
                <div className="text-[10px] leading-relaxed border-t border-white/5 pt-2 mt-1">
                  Contributing Factors:
                  <ul className="list-disc list-inside mt-1.5 flex flex-col gap-1 text-[9px] font-mono leading-relaxed">
                    {activeClaim.riskFactors && activeClaim.riskFactors.map((factor, index) => (
                      <li key={index} className="text-slate-300">{factor}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* OCR Discrepancies Comparison */}
              {activeClaim.ocrExtractedData && Object.keys(activeClaim.ocrExtractedData).length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-900 flex flex-col gap-3">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-purple-400 fill-purple-400/20" />
                    OCR Auto-Extraction Verifier
                  </div>
                  
                  <div className="flex flex-col gap-2 text-[10px] font-mono leading-relaxed">
                    <div className="flex justify-between border-b border-slate-900 pb-1.5">
                      <span className="text-slate-500">Claim Form Name</span>
                      <span className="text-slate-300">{activeClaim.customer?.name || 'Customer'}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-900 pb-1.5">
                      <span className="text-slate-500">OCR Doc Name</span>
                      <span className={`font-semibold ${
                        activeClaim.ocrExtractedData.name && 
                        activeClaim.customer?.name && 
                        !activeClaim.ocrExtractedData.name.toLowerCase().includes(activeClaim.customer.name.toLowerCase())
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}>
                        {activeClaim.ocrExtractedData.name || 'N/A'}
                      </span>
                    </div>
                    
                    <div className="flex justify-between border-b border-slate-900 pb-1.5">
                      <span className="text-slate-500">Form Amount</span>
                      <span className="text-slate-300">{formatCurrency(activeClaim.amountRequested)}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-900 pb-1.5">
                      <span className="text-slate-500">OCR Doc Amount</span>
                      <span className={`font-semibold ${
                        activeClaim.ocrExtractedData.amount && 
                        Math.abs(parseFloat(activeClaim.ocrExtractedData.amount) - activeClaim.amountRequested) > 1
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}>
                        {activeClaim.ocrExtractedData.amount ? formatCurrency(parseFloat(activeClaim.ocrExtractedData.amount)) : 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Document Download Link */}
              {activeClaim.documents && activeClaim.documents.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Supporting File</span>
                  <a
                    href={`/${activeClaim.documents[0].filePath}`}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl text-xs flex items-center justify-between text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
                  >
                    <span className="truncate">{activeClaim.documents[0].fileName}</span>
                    <FileText className="w-4 h-4" />
                  </a>
                </div>
              )}

              {/* Agent Actions */}
              {user.role !== 'CUSTOMER' && activeClaim.status === 'Pending' && (
                <div className="flex gap-2.5 mt-2">
                  <button
                    onClick={() => handleDecision(activeClaim.id, 'Approved')}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-3 rounded-xl transition-all cursor-pointer shadow-lg flex items-center justify-center gap-1.5"
                  >
                    Approve Claim
                  </button>
                  <button
                    onClick={() => handleDecision(activeClaim.id, 'Rejected')}
                    className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs py-3 rounded-xl transition-all cursor-pointer shadow-lg flex items-center justify-center gap-1.5"
                  >
                    Reject Claim
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden xl:flex glass-card rounded-2xl p-6 text-center text-slate-500 h-[200px] flex-col items-center justify-center border-dashed border-2 border-slate-800">
              <ShieldAlert className="w-10 h-10 mb-2 text-slate-400" />
              <p className="text-xs">Click a claim's eye icon to view explainable AI risk factors, OCR discrepancies, and decisions.</p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
}