import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  Users,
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
        setSuccessMsg('Registration successful! Please sign in with your email and password.');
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
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Top Institutional Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#0a1f3d] via-[#0284c7] to-[#0891b2]" />

      {/* Main Split Portal Container */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <div className="w-full max-w-5xl bg-white rounded-2xl shadow-xl shadow-slate-900/10 border border-slate-200/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT PANEL: University / Institutional Branding */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#071a34] via-[#0b274d] to-[#0a365c] text-white p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden">
            {/* Subtle decorative radial highlights */}
            <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sky-400/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-cyan-400/10 blur-2xl" />

            <div className="relative z-10 space-y-6">
              {/* Official CAIPSD Logo Badge */}
              <div className="inline-block bg-white rounded-xl px-4 py-3 shadow-md">
                <img
                  src={caipsdLogo}
                  alt="CAIPSD — Centre of AI & Professional Skills Development"
                  className="h-12 sm:h-14 w-auto object-contain select-none"
                />
              </div>

              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-sky-300">
                  <GraduationCap className="w-3.5 h-3.5" />
                  Official Academic Portal
                </div>
                <h1 className="text-2xl sm:text-[26px] font-bold leading-snug tracking-tight text-white">
                  Internship &amp; Task Management System
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Centre of AI &amp; Professional Skills Development — The Islamia University of
                  Bahawalpur. Unified portal for intern scheduling and automated AI task allocation.
                </p>
              </div>

              {/* Portal Highlights */}
              <div className="space-y-3 pt-2">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <CalendarCheck className="w-4 h-4 text-sky-300" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Weekly Availability Portal</div>
                    <div className="text-[11px] text-slate-300/90 leading-relaxed">
                      Interns mark and update available weekly slots with instant auto-save.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-4 h-4 text-sky-300" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Department &amp; Lead Oversight</div>
                    <div className="text-[11px] text-slate-300/90 leading-relaxed">
                      Section leads monitor real-time availability and schedule project tasks.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-4 h-4 text-sky-300" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">AI-Powered Task Allocation</div>
                    <div className="text-[11px] text-slate-300/90 leading-relaxed">
                      Conflict-free automatic assignment matching skills and fair workloads.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Institutional Footer */}
            <div className="relative z-10 mt-8 pt-4 border-t border-white/15 text-[11px] text-slate-300/80 space-y-0.5">
              <div className="font-medium text-slate-200">
                CAIPSD • The Islamia University of Bahawalpur
              </div>
              <div>Authorized Staff &amp; Registered Interns Only</div>
            </div>
          </div>

          {/* RIGHT PANEL: Clean University Sign-In / Registration Form */}
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center bg-white">
            <div className="w-full max-w-md mx-auto space-y-6">
              {/* Security Status Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0284c7]">
                    {isAdmin ? 'Faculty / Lead Access' : 'Intern Self-Service'}
                  </div>
                  <h2 className="text-xl font-bold text-[#0a1f3d] mt-0.5">
                    {isAdmin
                      ? 'Admin / Lead Sign In'
                      : isRegister
                      ? 'Intern Account Registration'
                      : 'Intern Portal Sign In'}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700 shrink-0">
                  <Lock className="w-3 h-3" />
                  Secure
                </span>
              </div>

              {/* Institutional Role Switcher */}
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => switchMode('intern-login')}
                  className={`py-2.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                    !isAdmin
                      ? 'bg-[#0b274d] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <User className="w-4 h-4" />
                  Intern Portal
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('admin-login')}
                  className={`py-2.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                    isAdmin
                      ? 'bg-[#0b274d] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin / Lead
                </button>
              </div>

              {/* Success Alert */}
              {successMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Error Alert */}
              {error && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2.5">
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Register Intern Account →
                    </button>
                  )}
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {isRegister && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300/90 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-[#0284c7] transition"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Address <span className="text-rose-500">*</span>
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
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300/90 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-[#0284c7] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password <span className="text-rose-500">*</span>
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
                      placeholder={
                        isRegister ? 'Min 8 characters (letters + number/symbol)' : 'Enter your password'
                      }
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300/90 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-[#0284c7] transition"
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Primary Skills <span className="text-slate-400 font-normal">(Optional)</span>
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
                                ? 'bg-[#0284c7] text-white border-[#0284c7]'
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
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#0b274d] to-[#0284c7] hover:from-[#0a1f3d] hover:to-[#0369a1] text-white font-semibold text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
                >
                  {loading
                    ? 'Verifying credentials...'
                    : isAdmin
                    ? 'Sign In to Admin Portal'
                    : isRegister
                    ? 'Complete Registration'
                    : 'Sign In to Intern Portal'}
                </button>
              </form>

              {/* Register / Login Toggle for Interns */}
              {!isAdmin && (
                <div className="pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
                  {isRegister ? (
                    <>
                      Already registered with CAIPSD?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('intern-login')}
                        className="font-semibold text-[#0284c7] hover:text-[#0b274d] cursor-pointer"
                      >
                        Sign In here
                      </button>
                    </>
                  ) : (
                    <>
                      New intern without an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('intern-register')}
                        className="font-semibold text-[#0284c7] hover:text-[#0b274d] cursor-pointer"
                      >
                        Register New Account
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Subtle Institutional Support Notice */}
              <div className="text-center text-[11px] text-slate-400 pt-1">
                Need access assistance? Contact your CAIPSD section coordinator.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
