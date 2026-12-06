import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  RotateCcw,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import caipsdLogo from './assets/caipsd-logo.png';
import AuthPage from './components/AuthPage';
import SimpleInternView from './components/SimpleInternView';
import SimpleLeadView from './components/SimpleLeadView';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [meta, setMeta] = useState(null);
  const [state, setState] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadWorkspace = useCallback(async () => {
    setLoadingData(true);
    try {
      const [metaData, stateData] = await Promise.all([api.getMeta(), api.getState()]);
      setMeta(metaData);
      setState(stateData);
    } catch (err) {
      if (err.status === 401) {
        setStoredToken('');
        setUser(null);
      } else {
        notify(err.message || 'Failed to load data.', 'error');
      }
    } finally {
      setLoadingData(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      const token = getStoredToken();
      if (!token) {
        if (active) setAuthChecked(true);
        return;
      }
      try {
        const res = await api.getMe();
        if (active) setUser(res.user);
      } catch {
        setStoredToken('');
      } finally {
        if (active) setAuthChecked(true);
      }
    }
    checkSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setState(null);
      return;
    }
    loadWorkspace();
    const interval = setInterval(async () => {
      try {
        const fresh = await api.getState();
        setState(fresh);
      } catch {
        // Ignore transient background refresh errors
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [user, loadWorkspace]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken('');
    setUser(null);
    setState(null);
    notify('Signed out safely.');
  };

  const handleResetDemo = async () => {
    if (!window.confirm('Reset sample interns, sections, and tasks back to defaults?')) return;
    try {
      const res = await api.resetDemo();
      setState(res.state);
      notify('Sample data restored.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="w-9 h-9 border-4 border-sky-200 border-t-[#0b274d] rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthSuccess={(u) => setUser(u)} />;
  }

  if (loadingData || !state || !meta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center space-y-2.5">
          <div className="w-9 h-9 border-4 border-sky-200 border-t-[#0b274d] rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Loading CAIPSD Portal...</p>
        </div>
      </div>
    );
  }

  const initials = (user.name || 'U')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-100/80 flex flex-col">
      {/* Top Institutional Accent Bar (Matches Login Portal) */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#0a1f3d] via-[#0284c7] to-[#0891b2]" />

      {/* Professional Institutional Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-4">
          {/* Left: Official CAIPSD Logo + Portal Context */}
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={caipsdLogo}
              alt="CAIPSD — Centre of AI & Professional Skills Development"
              className="h-10 sm:h-11 w-auto object-contain select-none shrink-0"
            />
            <span className="hidden md:inline-block h-7 w-px bg-slate-200 shrink-0" />
            <div className="hidden md:block min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-[#0284c7] leading-none">
                {user.role === 'admin' ? 'Admin & Lead Console' : 'Intern Portal'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">
                Internship Availability &amp; AI Task Management
              </div>
            </div>
          </div>

          {/* Right: User Identity + Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-slate-100/90 border border-slate-200/80">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-bold shrink-0 ${
                  user.role === 'admin' ? 'bg-[#0b274d]' : 'bg-[#0284c7]'
                }`}
              >
                {initials}
              </div>
              <div className="hidden sm:block leading-tight">
                <div className="text-xs font-semibold text-slate-800 max-w-[140px] truncate">
                  {user.name}
                </div>
                <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#0284c7]">
                  {user.role === 'admin' ? (
                    <ShieldCheck className="w-3 h-3" />
                  ) : (
                    <User className="w-3 h-3" />
                  )}
                  {user.role === 'admin' ? 'Admin' : 'Intern'}
                </div>
              </div>
            </div>

            {user.role === 'admin' && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 transition cursor-pointer"
                title="Reset sample data"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1">
        {user.role === 'admin' ? (
          <SimpleLeadView
            state={state}
            meta={meta}
            onStateChange={setState}
            notify={notify}
          />
        ) : (
          <SimpleInternView
            state={state}
            meta={meta}
            onStateChange={setState}
            notify={notify}
          />
        )}
      </main>

      {/* Subtle Institutional Footer */}
      <footer className="border-t border-slate-200/80 bg-white/70 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="font-medium text-slate-600">
            CAIPSD — Centre of AI &amp; Professional Skills Development
          </span>
          <span>The Islamia University of Bahawalpur • Internship Management Portal</span>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs sm:text-sm font-medium ${
              toast.type === 'error'
                ? 'bg-rose-950 text-rose-50 border-rose-800'
                : 'bg-[#0b274d] text-white border-sky-900'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
