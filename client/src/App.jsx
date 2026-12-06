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
import caipsdIcon from './assets/caipsd-icon.png';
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

  // Check existing session on page load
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
    // Silently keep intern & admin dashboards synced with latest updates every 15s
    const interval = setInterval(async () => {
      try {
        const fresh = await api.getState();
        setState(fresh);
      } catch {
        // Ignore transient poll errors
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
    notify('Logged out.');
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
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthSuccess={(u) => setUser(u)} />;
  }

  if (loadingData || !state || !meta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src={caipsdIcon}
              alt="CAIPSD"
              className="h-9 w-auto object-contain select-none"
            />
            <div className="leading-tight">
              <div className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                CAIPSD <span className="text-indigo-600">InternSync AI</span>
              </div>
              <div className="text-[10px] font-medium text-slate-400 hidden sm:block">
                Centre of AI &amp; Professional Skills Development
              </div>
            </div>
          </div>

          {/* Logged-in Role Badge + Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700">
              {user.role === 'admin' ? (
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              ) : (
                <User className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span className="hidden sm:inline">{user.name}</span>
              <span className="text-[11px] px-1.5 py-0.2 rounded-md bg-white text-indigo-700 border border-slate-200 uppercase">
                {user.role === 'admin' ? 'Admin' : 'Intern'}
              </span>
            </div>

            {user.role === 'admin' && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                title="Reset sample data"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full px-4 sm:px-6 py-6 sm:py-8 flex-1">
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

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
              toast.type === 'error'
                ? 'bg-rose-900 text-white'
                : 'bg-slate-900 text-white'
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
