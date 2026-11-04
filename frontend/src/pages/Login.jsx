import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { sendOtp, resetPasswordWithOtp } from '../api/authClient';
import {
  HeartPulse, Leaf, Eye, EyeOff, Shield, Users, User, KeyRound,
  ArrowRight, Volume2, ArrowLeft, Mail, Phone, RefreshCw, CheckCircle2,
  ShieldCheck, AlertCircle, Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MountainRidge from '../components/MountainRidge';
import { speakCue } from '../lib/audioSynthesizer';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Forgot / Reset password state (2-Step OTP flow)
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState(1); // 1: target input, 2: OTP & new pass
  const [resetTarget, setResetTarget] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPass, setNewPass] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [otpTargetType, setOtpTargetType] = useState('contact');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!phone.trim() || !password.trim()) return;

    setLoading(true);
    try {
      const user = await login(phone.trim(), password);
      toast.success(`Namaste, ${user.name}! 🙏`);

      if (user.role === 'admin') navigate('/admin', { replace: true });
      else if (user.role === 'asha') navigate('/asha', { replace: true });
      else navigate('/mitra', { replace: true });
    } catch (err) {
      const msg = !err?.response
        ? 'Cannot connect to backend server. Please ensure the backend is running on port 8000.'
        : err?.response?.data?.detail || 'Login failed. Please verify your phone/username and password.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (role) => {
    if (role === 'admin') {
      setPhone('admin');
      setPassword('sanjeevani2026');
      toast.success('Filled Admin demo credentials');
    } else if (role === 'asha') {
      setPhone('asha');
      setPassword('sanjeevani2026');
      toast.success('Filled ASHA Worker demo credentials');
    } else if (role === 'patient') {
      setPhone('patient');
      setPassword('sanjeevani2026');
      toast.success('Filled User (Mitra) demo credentials');
    }
  };

  const handleSendResetOtp = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!resetTarget.trim()) {
      toast.error('Kripya apna registered Mobile Number, Gmail, ya Username darz karein.');
      return;
    }
    setSendingOtp(true);
    setDevOtpHint('');
    try {
      const res = await sendOtp(resetTarget.trim(), 'reset_password');
      toast.success(res.message || 'OTP bhej diya gaya hai!');
      setOtpTargetType(res.target_type === 'email' ? 'Gmail' : 'Mobile (SMS)');
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setResetOtp(res.dev_otp);
      }
      setResetStep(2);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'OTP bhejne me truti aayi. Kripya details check karein.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetTarget.trim() || !resetOtp.trim() || !newPass.trim()) {
      toast.error('Kripya sabhi fields (OTP aur Naya Password) bharein.');
      return;
    }
    if (newPass.trim().length < 6) {
      toast.error('Naya password kam se kam 6 aksharon ka hona chahiye.');
      return;
    }
    setResetting(true);
    try {
      const res = await resetPasswordWithOtp(resetTarget.trim(), resetOtp.trim(), newPass.trim());
      toast.success(res.message || 'Password successfully reset! You can now log in.');
      setPhone(resetTarget.trim());
      setPassword(newPass.trim());
      setShowResetModal(false);
      setResetStep(1);
      setResetTarget('');
      setResetOtp('');
      setNewPass('');
      setDevOtpHint('');
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Password reset nahi ho saka. Kripya OTP janch lein.');
    } finally {
      setResetting(false);
    }
  };


  const handleExplainField = (fieldName) => {
    if (fieldName === 'phone') {
      speakCue('Apna registered username, Gmail ya 10 digit mobile number yahan likhein.', 'hi-IN');
    } else if (fieldName === 'password') {
      speakCue('Apna surakshit password yahan darz karein.', 'hi-IN');
    }
  };

  return (
    <div className="min-h-[calc(100dvh-4.5rem)] bg-mist text-primary flex items-center justify-center px-4 py-8 relative transition-colors duration-300">

      <div className="w-full max-w-md relative z-10 space-y-4">

        {/* Back Link */}
        <div className="text-left px-1">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-muted hover:text-primary transition-all px-3 py-1.5 rounded-full hover:bg-surface"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home Par Wapas</span>
          </Link>
        </div>

        {/* Main Clean Card Window */}
        <div className="clean-card p-6 sm:p-8 shadow-card space-y-5">

          {/* Brand Header */}
          <div className="text-center">
            <div className="inline-block mb-2">
              <SanjeevaniOrb state="idle" size={48} />
            </div>
            <h1 className="font-serif text-2xl font-bold text-primary tracking-tight">
              Sanjeevani Login
            </h1>
            <p className="text-xs text-muted mt-1">
              Apne surakshit parivar khate mein pravesh karein
            </p>
          </div>

          {/* Demo Credentials Box */}
          <div className="bg-surface-secondary rounded-xl p-3 space-y-2 border border-border-subtle">
            <div className="flex items-center justify-between px-1">
              <p className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
                <KeyRound className="w-3 h-3 text-sage" />
                Quick Demo Fill
              </p>
              <button
                type="button"
                onClick={() => handleQuickFill('admin')}
                className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sage/10 text-sage hover:bg-sage/20 transition-all cursor-pointer"
              >
                Admin Fill
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleQuickFill('patient')}
                className="flex flex-col items-center justify-center py-2 px-1 rounded-lg bg-surface hover:border-sage/40 border border-border-subtle text-primary transition-all cursor-pointer min-h-[48px]"
              >
                <User className="w-4 h-4 text-sage mb-0.5" />
                <span className="text-[11px] font-bold leading-tight">Mitra</span>
                <span className="text-[9px] text-muted">patient</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickFill('asha')}
                className="flex flex-col items-center justify-center py-2 px-1 rounded-lg bg-surface hover:border-sage/40 border border-border-subtle text-primary transition-all cursor-pointer min-h-[48px]"
              >
                <Users className="w-4 h-4 text-sage mb-0.5" />
                <span className="text-[11px] font-bold leading-tight">ASHA</span>
                <span className="text-[9px] text-muted">asha</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickFill('admin')}
                className="flex flex-col items-center justify-center py-2 px-1 rounded-lg bg-surface hover:border-sage/40 border border-border-subtle text-primary transition-all cursor-pointer min-h-[48px]"
              >
                <Shield className="w-4 h-4 text-sage mb-0.5" />
                <span className="text-[11px] font-bold leading-tight">Admin</span>
                <span className="text-[9px] text-muted">admin</span>
              </button>
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-primary">
                  Username, Gmail, ya Mobile Number
                </label>
                <button
                  type="button"
                  onClick={() => handleExplainField('phone')}
                  className="inline-flex items-center gap-1 text-[11px] text-sage hover:underline cursor-pointer"
                  title="Aawaz mein sunein"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>सुनें</span>
                </button>
              </div>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. sachin_singh, name@gmail.com, ya 9876543210"
                className="w-full bg-surface text-primary border border-border-subtle rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                autoFocus
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <label className="block text-xs font-semibold text-primary">Password</label>
                  <button
                    type="button"
                    onClick={() => handleExplainField('password')}
                    className="inline-flex items-center gap-1 text-[11px] text-sage hover:underline cursor-pointer"
                    title="Aawaz mein sunein"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>सुनें</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className="text-[11px] text-sage font-medium hover:underline cursor-pointer"
                >
                  Password bhool gaye?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password darz karein"
                  className="w-full bg-surface text-primary border border-border-subtle rounded-xl px-4 py-3 text-sm pr-11 focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-primary transition-colors cursor-pointer p-1"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !phone.trim() || !password.trim()}
              className="btn-primary w-full min-h-[48px] py-3.5 text-sm flex items-center justify-center gap-2 cursor-pointer mt-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sign in ho raha hai...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <p className="text-center text-xs text-muted pt-2">
            Sanjeevani par naye hain?{' '}
            <Link to="/register" className="text-sage font-bold hover:underline">
              Naya khata banayein (Register)
            </Link>
          </p>
        </div>

        {/* Password Reset Modal (2-Step OTP Authentication) */}
        {showResetModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
            <div className="clean-card w-full max-w-md p-6 sm:p-7 shadow-2xl border border-border-subtle space-y-4">

              <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                <div className="flex items-center gap-2 text-primary">
                  <div className="p-2 rounded-xl bg-sage/10 text-sage">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-base sm:text-lg">Reset Password with OTP</h3>
                    <p className="text-[11px] text-muted">Surakshit Password Punarsthapana</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-secondary text-muted">
                  Kadam {resetStep}/2
                </span>
              </div>

              {resetStep === 1 ? (
                /* Step 1: Enter Username / Gmail / Mobile */
                <form onSubmit={handleSendResetOtp} className="space-y-4">
                  <p className="text-xs text-muted leading-relaxed">
                    Apna registered Username, Gmail ya 10-digit Mobile Number darz karein. Hum turant aapko ek surakshit 6-digit OTP code bhejenge.
                  </p>

                  <div className="relative">
                    <input
                      type="text"
                      value={resetTarget}
                      onChange={(e) => setResetTarget(e.target.value)}
                      placeholder="e.g. sachin.singh@gmail.com ya 9876543210"
                      required
                      autoFocus
                      className="w-full bg-surface border border-border-subtle rounded-xl pl-10 pr-3.5 py-3 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                    />
                    <Mail className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={sendingOtp || !resetTarget.trim()}
                      className="btn-primary flex-1 min-h-[48px] text-xs font-bold py-3 rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {sendingOtp ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>OTP Bheja Ja Raha Hai...</span>
                        </>
                      ) : (
                        <>
                          <span>OTP Bhejein</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetModal(false);
                        setResetTarget('');
                      }}
                      className="btn-secondary min-h-[48px] px-4 py-3 text-xs cursor-pointer"
                    >
                      Radd (Cancel)
                    </button>
                  </div>
                </form>
              ) : (
                /* Step 2: Enter OTP & New Password */
                <form onSubmit={handleResetSubmit} className="space-y-4">
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="space-y-1">
                      <p className="font-semibold">OTP safalta se bhej diya gaya hai!</p>
                      <p className="text-[11px] opacity-90">
                        {otpTargetType} ({resetTarget}) par bheja gaya 6-digit code darz karein (10 minute tak vaidh).
                      </p>
                    </div>
                  </div>

                  {devOtpHint && (
                    <div className="bg-warning/10 border border-warning/20 rounded-xl p-2.5 text-xs text-warning flex items-center justify-between">
                      <span className="text-[11px] font-medium">Dev Mode OTP: <strong className="tracking-widest font-mono text-sm">{devOtpHint}</strong></span>
                      <button
                        type="button"
                        onClick={() => setResetOtp(devOtpHint)}
                        className="text-[10px] bg-warning/20 text-warning px-2 py-0.5 rounded-lg font-bold hover:bg-warning/30 transition-colors"
                      >
                        Auto-fill
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-primary mb-1">
                      6-Digit OTP Code *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      required
                      autoFocus
                      className="w-full bg-surface border border-border-subtle rounded-xl px-4 py-3 text-base text-center font-mono tracking-widest text-primary focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-primary mb-1">
                      Naya Password (Kam se kam 6 akshar) *
                    </label>
                    <input
                      type="password"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      placeholder="Naya surakshit password"
                      required
                      minLength={6}
                      className="w-full bg-surface border border-border-subtle rounded-xl px-4 py-3 text-xs sm:text-sm text-primary focus:outline-none focus:ring-2 focus:ring-sage min-h-[48px]"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted pt-1">
                    <button
                      type="button"
                      onClick={() => setResetStep(1)}
                      className="hover:underline flex items-center gap-1 cursor-pointer text-muted hover:text-primary"
                    >
                      <ArrowLeft className="w-3 h-3" /> Contact Badlein
                    </button>
                    <button
                      type="button"
                      disabled={sendingOtp}
                      onClick={handleSendResetOtp}
                      className="hover:underline text-sage font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${sendingOtp ? 'animate-spin' : ''}`} />
                      OTP Dobara Bhejein
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={resetting || resetOtp.length !== 6 || newPass.length < 6}
                      className="btn-primary flex-1 min-h-[48px] text-xs font-bold py-3 rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {resetting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Password Badla Ja Raha Hai...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>Naya Password Set Karein</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetModal(false);
                        setResetStep(1);
                        setResetTarget('');
                        setResetOtp('');
                        setNewPass('');
                      }}
                      className="btn-secondary min-h-[48px] px-4 py-3 text-xs font-semibold cursor-pointer"
                    >
                      Radd
                    </button>
                  </div>
                </form>
              )}

            </div>
          </div>
        )}
      </div>
    </div>
  );
}
