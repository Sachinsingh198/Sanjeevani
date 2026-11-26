import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { sendOtp, resetPasswordWithOtp } from '../api/authClient';
import {
  Phone, Lock, Eye, EyeOff, ArrowRight, ShieldCheck,
  UserCheck, HeartPulse, Sparkles, KeyRound, Volume2, ChevronDown, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { speakCue } from '../lib/audioSynthesizer';
import Button from '../design-system/primitives/Button';
import Input from '../design-system/primitives/Input';
import OTPInput from '../design-system/primitives/OTPInput';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import { pageTransition } from '../design-system/motion';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { l, isHindi } = useLanguage();
  const { reducedMotion } = useTheme();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const [phoneError, setPhoneError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [demoExpanded, setDemoExpanded] = useState(false);

  // Forgot Password OTP Modal
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetTarget, setResetTarget] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPass, setNewPass] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    let hasErr = false;
    setPhoneError('');
    setPasswordError('');

    if (!phone.trim()) {
      setPhoneError(l('कृपया उपयोगकर्ता नाम, ईमेल या मोबाइल नंबर दर्ज करें।', 'Please enter username, email or mobile number.'));
      hasErr = true;
    }
    if (!password.trim()) {
      setPasswordError(l('कृपया अपना पासवर्ड दर्ज करें।', 'Please enter your password.'));
      hasErr = true;
    }

    if (hasErr) {
      toast.error(l('कृपया सभी आवश्यक जानकारी भरें।', 'Please complete all required fields.'));
      return;
    }

    setLoading(true);
    try {
      const user = await login(phone.trim(), password);
      toast.success(l(`नमस्ते, ${user.name}!`, `Welcome back, ${user.name}!`));

      if (user.role === 'admin') navigate('/admin', { replace: true });
      else if (user.role === 'asha') navigate('/asha', { replace: true });
      else navigate('/mitra', { replace: true });
    } catch (err) {
      const msg = !err?.response
        ? l(
            'सर्वर से संपर्क नहीं हो सका। कृपया जांचें कि बैकएंड सक्रिय है।',
            'Cannot reach server. Please ensure the backend service is running.'
          )
        : err?.response?.data?.detail || l('लॉगिन विफल। कृपया विवरण जांचें।', 'Login failed. Please verify credentials.');
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (role) => {
    setPhoneError('');
    setPasswordError('');
    setPhone(role);
    setPassword('sanjeevani2026');
    toast.success(
      role === 'admin'
        ? l('Admin डेमो क्रेडेंशियल्स भरे गए', 'Filled Admin demo credentials')
        : role === 'asha'
        ? l('ASHA डेमो क्रेडेंशियल्स भरे गए', 'Filled ASHA demo credentials')
        : l('Mitra डेमो क्रेडेंशियल्स भरे गए', 'Filled Citizen demo credentials')
    );
  };

  const handleSendResetOtp = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!resetTarget.trim()) {
      toast.error(l('पंजीकृत नंबर, ईमेल या उपयोगकर्ता नाम लिखें।', 'Enter your registered phone, email, or username.'));
      return;
    }
    setSendingOtp(true);
    setDevOtpHint('');
    try {
      const res = await sendOtp(resetTarget.trim(), 'reset_password');
      toast.success(res.message || l('OTP भेज दिया गया है!', 'OTP sent successfully!'));
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setResetOtp(res.dev_otp);
      }
      setResetStep(2);
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('OTP भेजने में त्रुटि हुई।', 'Failed to send OTP. Please verify account details.'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetTarget.trim() || !resetOtp.trim() || !newPass.trim()) {
      toast.error(l('कृपया OTP और नया पासवर्ड दोनों भरें।', 'Please enter OTP and your new password.'));
      return;
    }
    if (newPass.trim().length < 6) {
      toast.error(l('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'New password must be at least 6 characters.'));
      return;
    }
    setResetting(true);
    try {
      const res = await resetPasswordWithOtp(resetTarget.trim(), resetOtp.trim(), newPass.trim());
      toast.success(res.message || l('पासवर्ड सफलतापूर्वक बदला गया!', 'Password successfully reset!'));
      setPhone(resetTarget.trim());
      setPassword(newPass.trim());
      setShowResetModal(false);
      setResetStep(1);
      setResetTarget('');
      setResetOtp('');
      setNewPass('');
      setDevOtpHint('');
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('पासवर्ड रीसेट नहीं हो सका। OTP जांचें।', 'Could not reset password. Please check your OTP.'));
    } finally {
      setResetting(false);
    }
  };

  const handleExplainField = (fieldName) => {
    if (fieldName === 'phone') {
      speakCue(
        l(
          'अपना पंजीकृत उपयोगकर्ता नाम, ईमेल या 10 अंकों का मोबाइल नंबर यहां लिखें।',
          'Enter your registered username, email, or 10-digit mobile number here.'
        ),
        isHindi ? 'hi-IN' : 'en-US'
      );
    } else {
      speakCue(
        l('अपना सुरक्षित पासवर्ड यहां दर्ज करें।', 'Enter your account password here.'),
        isHindi ? 'hi-IN' : 'en-US'
      );
    }
  };

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-mist bg-topo-pattern text-primary flex items-center justify-center px-4 py-8 sm:py-12">
      <motion.div
        variants={pageTransition}
        initial={reducedMotion ? false : 'initial'}
        animate="animate"
        className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* ── Left Context Sanctuary Panel (Desktop) ── */}
        <aside className="hidden lg:flex lg:col-span-5 bg-forest-deep text-[#EEF3F0] rounded-3xl p-8 flex-col justify-between shadow-card border border-white/10">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-[#A7E8C7]">
              <ShieldCheck className="w-4 h-4" />
              <span>{l('सुरक्षित स्वास्थ्य खाता', 'Protected Health Access')}</span>
            </div>

            <h1 className="font-serif font-bold text-3xl text-white leading-tight">
              {l('संजीवनी 2.0 में आपका स्वागत है', 'Welcome back to Sanjeevani Sanctuary')}
            </h1>

            <p className="text-sm text-[#C8D7D1] leading-relaxed">
              {l(
                'अपने परिवार की परामर्श हिस्ट्री, नेत्र/त्वचा जांच रिपोर्ट और आशा फील्ड वर्कस्पेस तक सुरक्षित पहुंच पाएं।',
                'Sign in to access saved consultations, shared household profiles, screening reports, and ASHA/CMO portals.'
              )}
            </p>
          </div>

          <div className="space-y-3 pt-8 border-t border-white/10 text-xs text-[#D5E6DE]">
            {[
              l('नागरिक / मित्र: परामर्श, स्क्रीनिंग, वेलनेस और साथी', 'Citizen / Mitra: Consultations, screening & wellness'),
              l('आशा दीदी: ऑफलाइन गांव रजिस्टर व 108 SOS रेफरल', 'ASHA Worker: Offline village intake & 108 referral'),
              l('जिला प्रशासक: ब्लॉक निगरानी व स्वास्थ्य चेतावनी', 'CMO Admin: Block readiness & outbreak broadcasts'),
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* ── Right Login Form Card ── */}
        <div className="lg:col-span-7 clean-card p-6 sm:p-8 lg:p-10 shadow-elevated space-y-6">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
              {l('प्रवेश पोर्टल • Sign In', 'Account Portal')}
            </span>
            <h2 className="font-serif font-bold text-2xl sm:text-3xl text-primary">
              {l('अपने खाते में लॉगिन करें', 'Sign in to your account')}
            </h2>
            <p className="text-xs sm:text-sm text-secondary">
              {l(
                'मोबाइल नंबर, ईमेल या उपयोगकर्ता नाम से तुरंत प्रवेश करें।',
                'Enter your registered phone number, email address, or username.'
              )}
            </p>
          </div>

          {/* Demo Accounts Accordion (Dev Quick Login) */}
          <div className="rounded-2xl border border-border-subtle bg-surface-secondary/65 overflow-hidden">
            <button
              type="button"
              onClick={() => setDemoExpanded((prev) => !prev)}
              className="w-full flex items-center justify-between px-4 py-3 text-xs font-bold text-primary hover:bg-surface-secondary cursor-pointer min-h-[46px]"
              aria-expanded={demoExpanded}
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-terracotta" />
                <span>{l('डेमो खातों से तुरंत परीक्षण करें (Dev Quick Login)', 'Quick Demo Accounts (Test Roles)')}</span>
              </span>
              <ChevronDown className={`w-4 h-4 text-muted transition-transform duration-200 ${demoExpanded ? 'rotate-180' : ''}`} />
            </button>

            {demoExpanded && (
              <div className="px-4 pb-4 pt-2 border-t border-border-subtle grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleQuickFill('patient')}
                  className="clean-card p-3 flex flex-col items-center gap-1.5 text-xs font-bold hover:border-forest cursor-pointer min-h-[56px]"
                >
                  <HeartPulse className="w-4 h-4 text-forest dark:text-sage" />
                  <span>{l('नागरिक', 'Mitra')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('asha')}
                  className="clean-card p-3 flex flex-col items-center gap-1.5 text-xs font-bold hover:border-forest cursor-pointer min-h-[56px]"
                >
                  <UserCheck className="w-4 h-4 text-terracotta" />
                  <span>ASHA</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('admin')}
                  className="clean-card p-3 flex flex-col items-center gap-1.5 text-xs font-bold hover:border-forest cursor-pointer min-h-[56px]"
                >
                  <ShieldCheck className="w-4 h-4 text-info" />
                  <span>Admin</span>
                </button>
              </div>
            )}
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-identifier" className="text-xs sm:text-sm font-semibold text-primary">
                  {l('फ़ोन नंबर / ईमेल / उपयोगकर्ता नाम', 'Phone / Email / Username')}
                </label>
                <button
                  type="button"
                  onClick={() => handleExplainField('phone')}
                  className="text-xs font-semibold text-forest dark:text-sage inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-sage-wash cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{l('सुनें', 'Hear hint')}</span>
                </button>
              </div>
              <Input
                id="login-identifier"
                type="text"
                inputMode="text"
                autoComplete="username"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setPhoneError('');
                }}
                placeholder={l('उदा. 9876543210 या patient', 'e.g. 9876543210 or patient')}
                leftIcon={Phone}
                error={phoneError}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-xs sm:text-sm font-semibold text-primary">
                  {l('पासवर्ड (Password)', 'Password')}
                </label>
                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className="text-xs font-semibold text-terracotta hover:underline cursor-pointer"
                >
                  {l('पासवर्ड भूल गए?', 'Forgot Password?')}
                </button>
              </div>

              <div className="relative">
                <Input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordError('');
                  }}
                  placeholder="••••••••"
                  leftIcon={Lock}
                  error={passwordError}
                  className="pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute right-2 top-1.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-muted hover:text-primary hover:bg-surface-secondary cursor-pointer"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={loading}
              rightIcon={ArrowRight}
              className="w-full"
            >
              {l('लॉगिन करें (Sign In)', 'Sign In')}
            </Button>
          </form>

          <div className="pt-4 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="text-secondary">
              {l('संजीवनी पर नए हैं?', 'New to Sanjeevani?')}{' '}
              <Link to="/register" className="font-bold text-forest dark:text-sage hover:underline">
                {l('नया खाता बनाएं', 'Create Account')}
              </Link>
            </span>

            <Link to="/mitra/chat" className="text-xs font-semibold text-muted hover:text-primary underline">
              {l('बिना लॉगिन अतिथि परामर्श देखें', 'Continue as Guest')}
            </Link>
          </div>
        </div>
      </motion.div>

      {/* ── Forgot Password OTP Dialog ── */}
      <Dialog open={showResetModal} onOpenChange={setShowResetModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center mb-2">
              <KeyRound className="w-5 h-5" />
            </div>
            <DialogTitle>{l('पासवर्ड रीसेट (OTP द्वारा)', 'Reset Password via OTP')}</DialogTitle>
            <DialogDescription>
              {resetStep === 1
                ? l('अपना पंजीकृत फ़ोन नंबर, ईमेल या उपयोगकर्ता नाम दर्ज करें।', 'Enter your registered phone, email, or username to receive an OTP.')
                : l('प्राप्त 6-अंकीय OTP और अपना नया पासवर्ड दर्ज करें।', 'Enter the 6-digit verification code and set a new password.')}
            </DialogDescription>
          </DialogHeader>

          {resetStep === 1 ? (
            <form onSubmit={handleSendResetOtp} className="space-y-4">
              <Input
                label={l('पंजीकृत पहचान (फ़ोन / ईमेल)', 'Registered Phone / Email / Username')}
                value={resetTarget}
                onChange={(e) => setResetTarget(e.target.value)}
                placeholder="9876543210"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setShowResetModal(false)}>
                  {l('रद्द करें', 'Cancel')}
                </Button>
                <Button type="submit" variant="primary" isLoading={sendingOtp}>
                  {l('OTP भेजें', 'Send OTP')}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              {devOtpHint && (
                <div className="p-2.5 rounded-xl bg-tier-green-bg border border-tier-green-border text-tier-green-text text-xs font-semibold text-center">
                  Dev OTP: <span className="font-mono font-bold">{devOtpHint}</span>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-primary block text-center">
                  {l('6-अंकीय OTP कोड', '6-Digit OTP')}
                </label>
                <OTPInput value={resetOtp} onChange={setResetOtp} length={6} />
              </div>
              <Input
                label={l('नया पासवर्ड (न्यूनतम 6 अक्षर)', 'New Password (min 6 chars)')}
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="••••••••"
              />
              <div className="flex justify-between gap-2">
                <Button type="button" variant="ghost" onClick={() => setResetStep(1)}>
                  {l('पीछे', 'Back')}
                </Button>
                <Button type="submit" variant="primary" isLoading={resetting}>
                  {l('पासवर्ड बदलें', 'Update Password')}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
