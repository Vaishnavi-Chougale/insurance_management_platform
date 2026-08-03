import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  LayoutDashboard, 
  FileText, 
  FileCheck2, 
  CreditCard, 
  Users2,
  HelpCircle,
  FolderOpen
} from 'lucide-react';

export default function Sidebar() {
  const { user } = useAuth();
  
  const links = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'AGENT', 'CUSTOMER'] },
    { to: '/policies', label: 'Policies', icon: FileText, roles: ['ADMIN', 'AGENT', 'CUSTOMER'] },
    { to: '/claims', label: 'Claims Operations', icon: FileCheck2, roles: ['ADMIN', 'AGENT', 'CUSTOMER'] },
    { to: '/premiums', label: 'Premiums & Billing', icon: CreditCard, roles: ['ADMIN', 'AGENT', 'CUSTOMER'] },
    { to: '/vault', label: 'Document Vault', icon: FolderOpen, roles: ['ADMIN', 'AGENT', 'CUSTOMER'] },
    { to: '/customers', label: 'Customer Directory', icon: Users2, roles: ['ADMIN'] },
  ];

  const allowedLinks = links.filter(link => user && link.roles.includes(user.role));

  return (
    <aside className="w-64 glass-panel border-r border-slate-800 flex flex-col justify-between py-6">
      <div className="flex flex-col gap-1 px-4">
        {allowedLinks.map((link) => {
          const Icon = link.icon;
          return (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => 
                `flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-semibold transition-all duration-250 cursor-pointer ${
                  isActive 
                    ? 'bg-blue-600/10 text-blue-400 border-blue-500/20 glow-blue' 
                    : 'text-slate-400 border-transparent hover:bg-slate-800/40 hover:text-slate-200'
                }`
              }
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <span>{link.label}</span>
            </NavLink>
          );
        })}
      </div>

      <div className="px-6 py-4 mt-auto">
        <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 text-center relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-20 h-20 rounded-full bg-blue-600/5 blur-xl"></div>
          <HelpCircle className="w-8 h-8 text-blue-400 mx-auto mb-2" />
          <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-outfit">AI Powered Assistance</h4>
          <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
            Claims OCR & explaining fraud indicators are enabled.
          </p>
        </div>
      </div>
    </aside>
  );
}