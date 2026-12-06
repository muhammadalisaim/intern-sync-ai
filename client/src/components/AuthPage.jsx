import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { api, setStoredToken } from '../api';
import caipsdLogo from '../assets/caipsd-logo.png';

const QUICK_SKILLS = [
  'React',
  'JavaScript',
  'Node.js',
  'Python',
  'SQL',
  'UI/UX Design',
  'Figma',
  'QA Testing',
  'Data Analysis',
  'Content Writing',
  'Marketing',
];

export default function AuthPage({ onAuthSuccess }) {
  // 'intern-login' | 'intern-register' | 'admin-login'
  const [mode, setMode] = useState('intern-login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [skills, setSkills] = useState([]);
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [offerRegister, setOfferRegister] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setSuccessMsg('');
    setOfferRegister(false);
    setPassword('');
    if (nextMode === 'admin-login') {
      setEmail('');
    }
  };

  const toggleSkill = (skill) => {
    setSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setOfferRegister(false);
    setLoading(true);

    try {
      if (mode === 'intern-register') {
        const res = await api.register({
          name: name.trim(),
          email: email.trim(),
          password,
          skills,
        });
        setMode('intern-login');
        setEmail(res.email || email.trim());
        setPassword('');
        setName('');
        setSkills([]);
        setSuccessMsg('Registration successful! Now log in with your email and password.');
        return;
      }

      const role = mode === 'admin-login' ? 'admin' : 'intern';
      const res = await api.login({
        email: email.trim(),
        password,
        role,
      });

      setStoredToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
      if (err.data?.needsRegister) {
        setOfferRegister(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const isAdmin = mode === 'admin-login';
  const isRegister = mode === 'intern-register';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        {/* Brand */}
        <div className="text-center space-y-3">
          <img
            src={caipsdLogo}
            alt="CAIPSD — Centre of AI & Professional Skills Development"
            className="h-16 sm:h-20 w-auto max-w-full mx-auto object-contain select-none"
          />
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              InternSync <span className="text-indigo-600">AI</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Intern Availability &amp; Automatic AI Task Assignment
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 bg-slate-100/80 p-1.5 gap-1.5 border-b border-slate-200/70">
            <button
              type="button"
              onClick={() => switchMode('intern-login')}
              className={`py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                !isAdmin
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-4 h-4" />
              Intern
            </button>
            <button
              type="button"
              onClick={() => switchMode('admin-login')}
              className={`py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                isAdmin
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Admin / Lead
            </button>
          </div>

          <div className="p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {isAdmin
                  ? 'Admin / Lead Login'
                  : isRegister
                  ? 'Create Intern Account'
                  : 'Intern Login'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdmin
                  ? 'Sign in to view intern availability, add tasks, and run AI auto-assign.'
                  : isRegister
                  ? 'Register first to create your account, then sign in.'
                  : 'Sign in to update your availability and view assigned tasks.'}
              </p>
            </div>

            {/* Success Alert */}
            {successMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Error Alert */}
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {offerRegister && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('intern-register');
                      setError('');
                      setOfferRegister(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Register Account Now →
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Ali Hassan"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    minLength={isRegister ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isRegister ? 'Min 8 chars (letters + number/symbol)' : 'Enter password'}
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isRegister && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Your Skills (optional — helps AI match tasks)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_SKILLS.map((skill) => {
                      const active = skills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                {loading
                  ? 'Please wait...'
                  : isAdmin
                  ? 'Sign In as Admin'
                  : isRegister
                  ? 'Create Account'
                  : 'Sign In as Intern'}
              </button>
            </form>

            {/* Intern Login <-> Register Switcher */}
            {!isAdmin && (
              <div className="pt-3 border-t border-slate-100 text-center text-xs text-slate-600">
                {isRegister ? (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('intern-login')}
                      className="font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      Sign In
                    </button>
                  </>
                ) : (
                  <>
                    Don&apos;t have an account yet?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('intern-register')}
                      className="font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      Register as Intern
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
