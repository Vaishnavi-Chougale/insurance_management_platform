import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { FolderOpen, Upload, Download, FileText, CheckCircle, ShieldAlert, FileCode } from 'lucide-react';

export default function DocumentVault() {
  const { user, token } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);

  // Upload states
  const [file, setFile] = useState(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [documentType, setDocumentType] = useState('Identity Proof');
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchDocuments();
    if (user && user.role !== 'CUSTOMER') {
      fetchCustomers();
      fetchPolicies();
    }
  }, [user]);

  const fetchDocuments = async () => {
    try {
      const res = await fetch('/api/documents', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDocuments(data);
      }
    } catch (err) {
      console.error('Failed to load documents', err);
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
      console.error('Failed to load customers', err);
    }
  };

  const fetchPolicies = async () => {
    try {
      const res = await fetch('/api/policies', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setPolicies(data);
      }
    } catch (err) {
      console.error('Failed to load policies', err);
    }
  };

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
    setUploadError('');
    setUploadSuccess('');
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setUploadError('Please select a file to upload.');
      return;
    }

    setUploading(true);
    setUploadError('');
    setUploadSuccess('');

    const formData = new FormData();
    formData.append('document', file);
    formData.append('fileType', documentType);
    
    if (user.role !== 'CUSTOMER') {
      formData.append('customerId', selectedCustomerId);
      if (selectedPolicyId) formData.append('policyId', selectedPolicyId);
    }

    try {
      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      const data = await res.json();
      if (res.ok) {
        setUploadSuccess('Document successfully uploaded to Insurance Management Secure Vault.');
        setFile(null);
        // Reset file input element
        const fileInput = document.getElementById('vault-file-upload');
        if (fileInput) fileInput.value = '';
        fetchDocuments();
      } else {
        setUploadError(data.error || 'Upload failed.');
      }
    } catch (err) {
      console.error('Upload document failure', err);
      setUploadError('Network connection issue. Failed to upload file.');
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-950 text-slate-400">
        <span className="text-xs font-semibold uppercase tracking-wider animate-pulse">Syncing secure vault...</span>
      </div>
    );
  }

  // Filter policies based on selected customer for Admin/Agent upload dropdown
  const filteredPolicies = policies.filter(p => p.customerId === selectedCustomerId);

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-100 font-outfit">
          Secure Document Vault
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Store identity verifications, policy agreements, and legal claim files safely.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Document Upload panel */}
        <div className="xl:col-span-1">
          <div className="glass-card rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-100 font-outfit mb-1 flex items-center gap-2">
              <Upload className="w-4 h-4 text-blue-400" />
              Upload Document
            </h3>
            <p className="text-[11px] text-slate-400 mb-6">Attach a file to register inside compliance archive.</p>

            {uploadError && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-xl flex items-center gap-2 text-xs">
                <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            {uploadSuccess && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-xl flex items-center gap-2 text-xs">
                <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>{uploadSuccess}</span>
              </div>
            )}

            <form onSubmit={handleUpload} className="flex flex-col gap-4">
              {user.role !== 'CUSTOMER' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Target Customer</label>
                    <select
                      required
                      value={selectedCustomerId}
                      onChange={(e) => {
                        setSelectedCustomerId(e.target.value);
                        setSelectedPolicyId('');
                      }}
                      className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500 bg-slate-900 text-slate-100 animate-none"
                    >
                      {customers.map(c => (
                        <option key={c.id} value={c.id} className="bg-slate-950">
                          {c.name} ({c.user?.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Link to Policy (Optional)</label>
                    <select
                      value={selectedPolicyId}
                      onChange={(e) => setSelectedPolicyId(e.target.value)}
                      className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500 bg-slate-900 text-slate-100"
                    >
                      <option value="" className="bg-slate-950">General Document (No policy link)</option>
                      {filteredPolicies.map(p => (
                        <option key={p.id} value={p.id} className="bg-slate-950">
                          {p.type} Insurance ({p.policyNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Document Category</label>
                <select
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  className="w-full glass-input text-xs px-3.5 py-3 rounded-xl outline-none focus:border-blue-500 bg-slate-900 text-slate-100"
                >
                  <option value="Identity Proof" className="bg-slate-950">Identity Proof (Passport/DL/Aadhaar)</option>
                  <option value="Policy Agreement" className="bg-slate-950">Policy Agreement Terms</option>
                  <option value="Medical Report" className="bg-slate-950">Medical Invoice / Health Record</option>
                  <option value="Repair Invoice" className="bg-slate-950">Repair Estimations / Receipts</option>
                  <option value="Other Attachment" className="bg-slate-950">Other Supporting Attachment</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">File Attachment</label>
                <input
                  type="file"
                  required
                  id="vault-file-upload"
                  onChange={handleFileChange}
                  accept="image/*,application/pdf"
                  className="w-full glass-input text-xs px-3.5 py-2.5 rounded-xl outline-none focus:border-blue-500 text-slate-300"
                />
              </div>

              <button
                type="submit"
                disabled={uploading}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-xl mt-4 cursor-pointer transition-all shadow-lg flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                {uploading ? 'Archiving file...' : 'Upload File to Vault'}
              </button>
            </form>
          </div>
        </div>

        {/* Documents Listing panel */}
        <div className="xl:col-span-2">
          <div className="glass-card rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-100 font-outfit mb-6 flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-blue-400" />
              Vault Archive
            </h3>

            {documents.length === 0 ? (
              <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
                <FileText className="w-12 h-12 mb-3 text-slate-600" />
                <p className="text-xs font-semibold">Vault is empty.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {documents.map((doc) => (
                  <div key={doc.id} className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-xl flex-shrink-0 mt-0.5">
                        <FileCode className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-200 truncate max-w-[200px] sm:max-w-[300px]">
                          {doc.fileName}
                        </h4>
                        <span className="text-[9px] px-2 py-0.5 mt-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-full font-bold uppercase tracking-wider inline-block">
                          {doc.fileType}
                        </span>
                        
                        <p className="text-[10px] text-slate-400 mt-1">
                          Uploaded: <span className="font-semibold text-slate-300">{new Date(doc.uploadedAt).toLocaleDateString()}</span>
                          {user.role !== 'CUSTOMER' && (
                            <> • Client: <span className="font-semibold text-slate-300">{doc.customer?.name || 'Unknown'}</span></>
                          )}
                          {doc.policy && (
                            <> • Linked Policy: <span className="font-mono font-semibold text-blue-400">{doc.policy.policyNumber}</span></>
                          )}
                          {doc.claim && (
                            <> • Linked Claim: <span className="font-mono font-semibold text-amber-400">{doc.claim.claimNumber}</span></>
                          )}
                        </p>
                      </div>
                    </div>

                    <a
                      href={`/${doc.filePath}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-blue-400 border border-blue-500/20 hover:bg-blue-500/10 px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 self-start sm:self-auto shadow-sm"
                    >
                      <Download className="w-4 h-4" />
                      Download
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}