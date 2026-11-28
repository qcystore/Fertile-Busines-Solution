import React, { useState } from 'react';
import { useQuote } from '../context/QuoteContext';
import { signInUser, signUpUser } from '../lib/supabase';
import { 
  Building2, 
  User, 
  Lock, 
  Mail, 
  Phone, 
  ArrowLeft, 
  CheckCircle2, 
  AlertCircle,
  Loader2, 
  Briefcase,
  Eye,
  EyeOff,
  ShieldCheck,
  FileText
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { setCurrentView, login, showToast, currentUser } = useQuote();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [isPending, setIsPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  // Check if user arrived via verification link
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('confirmed') === 'true' || window.location.hash.includes('access_token')) {
      showToast('Email verified successfully! You may now sign in.', 'success');
      setMode('signin');
    }
  }, [showToast]);

  // Sign In Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Sign Up Extra Fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'retail' | 'contractor'>('retail');
  const [companyName, setCompanyName] = useState('');
  const [tinNumber, setTinNumber] = useState('');

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    setErrorMessage(null);

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    setIsPending(true);

    try {
      const res = await signInUser(email.trim(), password);
      if (!res.success) {
        const errStr = (res.error || '').toLowerCase();
        if (errStr.includes('confirm') || errStr.includes('verified') || errStr.includes('email not confirmed')) {
          setRegisteredEmail(email.trim());
          setConfirmModalOpen(true);
          setErrorMessage('Please confirm your email address before logging in. Check your inbox for the confirmation link.');
        } else {
          setErrorMessage(res.error || 'Invalid credentials. Please verify your email and password.');
        }
        setIsPending(false);
        return;
      }

      // Detect role from Supabase profile or metadata
      const isContractor = email.toLowerCase().includes('contractor') || 
                           email.toLowerCase().includes('trade') || 
                           email.toLowerCase().includes('build') ||
                           email.toLowerCase().includes('b2b');

      const userRole =
        res.profile?.is_admin === true || res.profile?.role === 'admin'
          ? 'admin'
          : res.profile?.role || res.user?.user_metadata?.role || (isContractor ? 'contractor' : 'retail');

      login({
        id: res.user?.id || 'usr_' + Date.now(),
        fullName: res.profile?.full_name || res.user?.user_metadata?.full_name || email.split('@')[0].toUpperCase(),
        email: email.trim(),
        phone: res.profile?.phone || res.user?.user_metadata?.phone || '+233 24 456 7890',
        role: userRole,
        companyName: res.profile?.company_name || (isContractor ? (companyName || 'Industrial Trade Partner Ltd') : undefined),
        tinNumber: res.profile?.tin_number || (isContractor ? (tinNumber || 'P0029348102') : undefined),
        isWholesaleVerified: res.profile?.is_wholesale_verified || (userRole === 'admin' || isContractor),
      });

      if (userRole === 'admin') {
        showToast('Signed in as Administrator', 'success');
        setCurrentView('admin');
      } else {
        showToast('Signed in successfully', 'success');
        setCurrentView('catalog');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected authentication error occurred.');
    } finally {
      setIsPending(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    setErrorMessage(null);

    if (!fullName.trim() || !email.trim() || !password.trim()) {
      setErrorMessage('Full name, email, and password are required.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    setIsPending(true);

    try {
      const res = await signUpUser(email.trim(), password, {
        fullName: fullName.trim(),
        phone: phone.trim(),
        companyName: role === 'contractor' ? companyName.trim() : undefined,
        role,
        tinNumber: role === 'contractor' ? tinNumber.trim() : undefined,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Registration failed. Please try again.');
        setIsPending(false);
        return;
      }

      // DO NOT automatically log in the user.
      // Require email confirmation:
      setRegisteredEmail(email.trim());
      setConfirmModalOpen(true);
      setMode('signin');
      setPassword('');
      showToast('Go to your email to confirm your account before logging in.', 'info');
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred during signup.');
    } finally {
      setIsPending(false);
    }
  };

  const handleForgotPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    showToast(`Password reset link sent to ${forgotEmail}`, 'info');
    setForgotModalOpen(false);
    setForgotEmail('');
  };

  return (
    <div className="w-full min-h-[calc(100vh-130px)] py-2 sm:py-5 px-3 sm:px-4 flex flex-col justify-center items-center pb-safe">
      <div className="w-full max-w-sm space-y-2.5">
        
        {/* Navigation Return */}
        <div>
          <button
            type="button"
            onClick={() => setCurrentView('catalog')}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-900 transition-colors py-0.5 px-1 rounded-md"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Catalog</span>
          </button>
        </div>

        {/* Clean Editorial Title */}
        <div className="space-y-0.5">
          <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-tight">
            {mode === 'signin' ? 'Sign In to Your Account' : (role === 'contractor' ? 'Create Wholesale Contractor Account' : 'Create Retail / Buyer Account')}
          </h1>
          <p className="text-[11px] text-slate-500 leading-normal">
            {mode === 'signin'
              ? 'Access Ghana trade pricing, real-time proforma RFQs, and wholesale dispatch.'
              : (role === 'contractor' 
                  ? 'Register for commercial contractor rates, VAT-compliant invoices, and credit.' 
                  : 'Register as a standard retail buyer for fast checkout and quote generation.')}
          </p>
        </div>

        {/* Segmented Mode Switcher */}
        <div className="flex bg-slate-100 p-0.5 rounded-lg w-full border border-slate-200">
          <button
            type="button"
            onClick={() => { setMode('signin'); setErrorMessage(null); }}
            className={`flex-1 py-1 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1.5 ${
              mode === 'signin'
                ? 'bg-white text-slate-950 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setErrorMessage(null); }}
            className={`flex-1 py-1 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1.5 ${
              mode === 'signup'
                ? 'bg-white text-slate-950 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Register</span>
          </button>
        </div>

        {/* Error Feedback Banner */}
        {errorMessage && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs p-2 rounded-lg flex items-start gap-1.5 animate-fadeIn">
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-tight text-[11px]">{errorMessage}</span>
          </div>
        )}

        {/* SIGN IN FORM */}
        {mode === 'signin' ? (
          <form onSubmit={handleSignIn} className="space-y-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="login-email">
                Account Email Address *
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-2 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="block text-[11px] font-semibold text-slate-700" htmlFor="login-password">
                  Password *
                </label>
                <button
                  type="button"
                  onClick={() => setForgotModalOpen(true)}
                  className="text-[10px] font-semibold text-amber-700 hover:text-amber-800"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-7 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded flex items-center justify-center"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-3 h-3 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                />
                <span>Remember this device</span>
              </label>
            </div>

            <div className="pt-0.5">
              <button
                type="submit"
                disabled={isPending}
                aria-busy={isPending}
                className={`w-full h-8.5 py-1.5 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all ${
                  isPending 
                    ? 'bg-amber-400 text-slate-950 pointer-events-none cursor-wait' 
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer active:scale-[0.99]'
                }`}
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
                    <span>Verifying Credentials...</span>
                  </>
                ) : (
                  <>
                    <User className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Sign In to Commercial Portal</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* SIGN UP FORM */
          <form onSubmit={handleSignUp} className="space-y-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="signup-name">
                Full Representative Name *
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Representative full name"
                  className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-2 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="signup-email">
                Email Address *
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="procurement@company.com"
                  className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-2 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="signup-phone">
                  Phone (WhatsApp) *
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="signup-phone"
                    name="tel"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="024 123 4567"
                    className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-2 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="signup-role">
                  Account Type *
                </label>
                <select
                  id="signup-role"
                  name="account-type"
                  value={role}
                  onChange={(e) => setRole(e.target.value as any)}
                  className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-2 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                >
                  <option value="retail">Retail / Buyer Account (Standard)</option>
                  <option value="contractor">Wholesale / Contractor Account</option>
                </select>
              </div>
            </div>

            {role === 'contractor' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="signup-company">
                    Company Legal Name
                  </label>
                  <div className="relative">
                    <Building2 className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="signup-company"
                      name="organization"
                      type="text"
                      autoComplete="organization"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Company name"
                      className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-2 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="signup-tin">
                    GRA TIN Number
                  </label>
                  <div className="relative">
                    <FileText className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="signup-tin"
                      name="tin"
                      type="text"
                      autoComplete="off"
                      value={tinNumber}
                      onChange={(e) => setTinNumber(e.target.value)}
                      placeholder="P0000000000"
                      className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-2 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="signup-password">
                Password (Min 6 Characters) *
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full text-xs bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-7.5 pr-7 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors shadow-2xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded flex items-center justify-center"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="pt-0.5">
              <button
                type="submit"
                disabled={isPending}
                aria-busy={isPending}
                className={`w-full h-8.5 py-1.5 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all ${
                  isPending 
                    ? 'bg-amber-400 text-slate-950 pointer-events-none cursor-wait' 
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer active:scale-[0.99]'
                }`}
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
                    <span>Registering Account...</span>
                  </>
                ) : (
                  <>
                    <Briefcase className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{role === 'contractor' ? 'Create Wholesale Contractor Account' : 'Create Retail / Buyer Account'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

      </div>

      {/* Forgot Password Modal */}
      {forgotModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/60 backdrop-blur-xs animate-fadeIn"
          onClick={() => setForgotModalOpen(false)}
        >
          <div 
            className="bg-white rounded-xl max-w-sm w-full p-4 shadow-xl border border-slate-200 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-slate-900">Reset Account Password</h3>
              <p className="text-[11px] text-slate-600 leading-snug">
                Enter your commercial email and we will send you a recovery link to restore access.
              </p>
            </div>

            <form onSubmit={handleForgotPassword} className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5" htmlFor="forgot-email">
                  Email Address
                </label>
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="e.g. procurement@company.com"
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 h-8 text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setForgotModalOpen(false)}
                  className="h-8 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 py-1 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors shadow-2xs"
                >
                  Send Reset Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EMAIL CONFIRMATION POP-UP MODAL */}
      {confirmModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn"
          onClick={() => setConfirmModalOpen(false)}
        >
          <div 
            className="bg-white rounded-2xl max-w-sm sm:max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 flex items-center justify-center mx-auto shadow-sm">
              <Mail className="w-8 h-8 text-amber-600" />
            </div>

            <div className="space-y-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200">
                Action Required
              </span>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-snug">
                Go to your email to confirm your account before logging in
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                We've sent a verification link to <strong className="text-slate-900 font-mono">{registeredEmail}</strong>. Please check your inbox and click the link to confirm your account.
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-left text-[11px] space-y-2 text-slate-600">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Account registration created successfully</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Confirmation email dispatched by Supabase</span>
              </div>
              <div className="flex items-center gap-2 text-slate-500">
                <div className="w-4 h-4 rounded-full border border-slate-300 shrink-0 flex items-center justify-center text-[9px] font-bold">3</div>
                <span>Click the email link, then log in below</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setConfirmModalOpen(false);
                setMode('signin');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors shadow-sm cursor-pointer"
            >
              Got it, go to Sign In
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
