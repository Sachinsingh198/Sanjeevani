import React, { useState, useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { sendOtp, resetPasswordWithOtp, fetchOtpCapabilities } from '../api/authClient';
import { getOtpChannelLabel, buildActiveFreeChannelsList } from '../lib/otpHelpers';
import {
  Phone, Lock, Eye, EyeOff, ArrowRight, ShieldCheck, MailCheck,
  UserCheck, HeartPulse, Sparkles, KeyRound, Volume2, ChevronDown, CheckCircle2, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { speakCue } from '../lib/audioSynthesizer';
import Button from '../design-system/primitives/Button';
import Input from '../design-system/primitives/Input';
import OTPInput from '../design-system/primitives/OTPInput';
import CaptchaWidget from '../components/CaptchaWidget';
import GoogleSignInButton from '../components/GoogleSignInButton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import Valley from '../components/visuals/Valley';

export default function Login({ doctor = false }) {
  const navigate = useNavigate();
  const destination = useLocation().state?.careTool;
  const privateVisit = /^\/doctor#(?:pass=|document=[0-9a-f-]{36}\.)[a-zA-Z0-9_-]{43}$/.test(destination);
  const requested = doctor && !privateVisit ? '/doctor' : destination;
  const careTool = privateVisit ? requested : ['/journey','/doctor','/field-inbox','/journey?tab=book','/access','/care/passport','/care/camps','/care/cabinet','/care/recovery','/care/family','/care/women','/care/summary','/care/body', '/care/history', '/care/memory', '/care/community', '/care/garden', '/care/visit', '/care/reports', '/care/settings', '/profile', '/mitra/chat', '/mitra/chat?voice=true', '/mitra/screen', '/mitra/wellness', '/mitra/saathi'].includes(requested) ? requested : null;
  const { login, loginWithOtp, isAuthenticated } = useAuth();
  const { l, isHindi } = useLanguage();

  // Mode switch: 'password' | 'otp'
  const [authMode, setAuthMode] = useState('password');

  // Password Login state
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [demoExpanded, setDemoExpanded] = useState(false);

  // Passwordless OTP Login state
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpIdentifierError, setOtpIdentifierError] = useState('');
  const [otpLoginStep, setOtpLoginStep] = useState(1); // 1: enter identifier, 2: verify 6-digit OTP
  const [loginOtpCode, setLoginOtpCode] = useState('');
  const [loginDevOtpHint, setLoginDevOtpHint] = useState('');
  const [loginDeliveryMeta, setLoginDeliveryMeta] = useState(null);
  const [sendingLoginOtp, setSendingLoginOtp] = useState(false);
  const [verifyingLoginOtp, setVerifyingLoginOtp] = useState(false);
  const [loginResendTimer, setLoginResendTimer] = useState(0);

  // Active free OTP capabilities
  const [otpCaps, setOtpCaps] = useState(null);

  // CAPTCHA state (required on Password Login and OTP Login)
  const [authenticator, setAuthenticator] = useState('');
  const [captchaState, setCaptchaState] = useState({ captchaId: '', captchaAnswer: '' });
  const [captchaError, setCaptchaError] = useState('');
  const [captchaRefresh, setCaptchaRefresh] = useState(0);

  // Forgot Password OTP Modal
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetTarget, setResetTarget] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [resetDeliveryMeta, setResetDeliveryMeta] = useState(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetResendTimer, setResetResendTimer] = useState(0);

  useEffect(() => {
    fetchOtpCapabilities()
      .then((caps) => setOtpCaps(caps))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (loginResendTimer <= 0) return;
    const t = setTimeout(() => setLoginResendTimer((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [loginResendTimer]);

  useEffect(() => {
    if (resetResendTimer <= 0) return;
    const t = setTimeout(() => setResetResendTimer((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resetResendTimer]);

  const navigateByRole = (user) => {
    if (careTool) navigate(careTool, { replace: true });
    else if (user.role === 'admin') navigate('/admin', { replace: true });
    else if (user.role === 'asha') navigate('/asha', { replace: true });
    else navigate('/mitra', { replace: true });
  };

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
    if (!captchaState.captchaAnswer?.trim()) {
      setCaptchaError(l('कृपया CAPTCHA गणित प्रश्न का उत्तर दर्ज करें।', 'Please solve the CAPTCHA security check.'));
      hasErr = true;
    }

    if (hasErr) {
      toast.error(l('कृपया सभी आवश्यक जानकारी भरें।', 'Please complete all required fields.'));
      return;
    }

    setLoading(true);
    try {
      const user = await login(phone.trim(), password, { ...captchaState, authenticator });
      toast.success(l(`नमस्ते, ${user.name}!`, `Welcome back, ${user.name}!`));
      navigateByRole(user);
    } catch (err) {
      setCaptchaRefresh((n) => n + 1);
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

  const handleSendLoginOtp = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setOtpIdentifierError('');
    const target = otpIdentifier.trim();
    if (!target) {
      const errMsg = l('कृपया अपना पंजीकृत ईमेल, मोबाइल नंबर या उपयोगकर्ता नाम लिखें।', 'Please enter your registered email, phone, or username.');
      setOtpIdentifierError(errMsg);
      toast.error(errMsg);
      return;
    }

    setSendingLoginOtp(true);
    setLoginDevOtpHint('');
    try {
      const res = await sendOtp(target, 'login');
      toast.success(res.message || l('लॉगिन OTP भेज दिया गया है!', 'Login OTP sent successfully!'));
      setLoginDeliveryMeta({
        channel: res.delivery_channel,
        maskedTarget: res.masked_target || target,
        targetType: res.target_type,
      });
      if (res.dev_otp) {
        setLoginDevOtpHint(res.dev_otp);
        setLoginOtpCode(res.dev_otp);
      } else {
        setLoginOtpCode('');
      }
      setOtpLoginStep(2);
      setLoginResendTimer(30);
    } catch (err) {
      const detail = err?.response?.data?.detail || l('OTP भेजने में त्रुटि हुई। कृपया खाता विवरण जांचें।', 'Failed to send login OTP.');
      setOtpIdentifierError(detail);
      toast.error(detail);
    } finally {
      setSendingLoginOtp(false);
    }
  };

  const handleVerifyLoginOtp = async (e) => {
    e.preventDefault();
    if (!otpIdentifier.trim() || loginOtpCode.trim().length !== 6) {
      toast.error(l('कृपया 6-अंकीय OTP कोड दर्ज करें।', 'Please enter the 6-digit OTP code.'));
      return;
    }
    if (!captchaState.captchaAnswer?.trim()) {
      const msg = l('कृपया CAPTCHA गणित प्रश्न का उत्तर दर्ज करें।', 'Please solve the CAPTCHA security check.');
      setCaptchaError(msg);
      toast.error(msg);
      return;
    }
    setVerifyingLoginOtp(true);
    try {
      const user = await loginWithOtp(otpIdentifier.trim(), loginOtpCode.trim(), { ...captchaState, authenticator });
      toast.success(l(`नमस्ते, ${user.name}! OTP से सुरक्षित लॉगिन सफल।`, `Welcome, ${user.name}! Signed in securely with OTP.`));
      navigateByRole(user);
    } catch (err) {
      setCaptchaRefresh((n) => n + 1);
      toast.error(err?.response?.data?.detail || l('गलत या समाप्त OTP। कृपया पुनः प्रयास करें।', 'Invalid or expired OTP code.'));
    } finally {
      setVerifyingLoginOtp(false);
    }
  };

  const handleQuickFill = (role) => {
    setAuthMode('password');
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
      setResetDeliveryMeta({
        channel: res.delivery_channel,
        maskedTarget: res.masked_target || resetTarget.trim(),
      });
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setResetOtp(res.dev_otp);
      }
      setResetStep(2);
      setResetResendTimer(30);
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('OTP भेजने में त्रुटि हुई।', 'Failed to send OTP. Please verify account details.'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetTarget.trim() || resetOtp.trim().length !== 6 || !newPass.trim()) {
      toast.error(l('कृपया 6-अंकीय OTP और नया पासवर्ड दोनों भरें।', 'Please enter the 6-digit OTP and your new password.'));
      return;
    }
    if (newPass.trim().length < 6) {
      toast.error(l('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'New password must be at least 6 characters.'));
      return;
    }
    if (confirmNewPass && newPass.trim() !== confirmNewPass.trim()) {
      toast.error(l('दोनों पासवर्ड मेल नहीं खा रहे हैं।', 'Passwords do not match.'));
      return;
    }
    setResetting(true);
    try {
      const res = await resetPasswordWithOtp(resetTarget.trim(), resetOtp.trim(), newPass.trim());
      toast.success(res.message || l('पासवर्ड सफलतापूर्वक बदला गया!', 'Password successfully reset!'));
      setAuthMode('password');
      setPhone(resetTarget.trim());
      setPassword(newPass.trim());
      setShowResetModal(false);
      setResetStep(1);
      setResetTarget('');
      setResetOtp('');
      setNewPass('');
      setConfirmNewPass('');
      setDevOtpHint('');
      setResetDeliveryMeta(null);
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

  const activeFreeChannels = buildActiveFreeChannelsList(otpCaps, l);
  if (doctor && isAuthenticated) return <Navigate to={careTool} replace />;

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-mist bg-topo-pattern text-primary flex items-center justify-center px-4 py-8 sm:py-12">
      <div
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
              {doctor ? l('चिकित्सक कक्ष', 'Doctor workspace') : l('संजीवनी 2.0 में आपका स्वागत है', 'Welcome back to Sanjeevani')}
            </h1>

            <p className="text-sm text-[#C8D7D1] leading-relaxed">
              {doctor ? l('मुलाकातों के समय तय करें, अनुरोध देखें और परामर्श दें।', 'Set your availability, review visit requests and meet patients online.') : l(
                'अपने परिवार की परामर्श हिस्ट्री, नेत्र/त्वचा जांच रिपोर्ट और आशा फील्ड वर्कस्पेस तक सुरक्षित पहुंच पाएं। अब पासवर्ड या निःशुल्क OTP दोनों से तुरंत प्रवेश करें।',
                'Access your consultations, screening reports and care tools with a password or a one-time code.'
              )}
            </p>
          </div>

          <div className="login-landscape"><Valley still /></div>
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
        <div className="lg:col-span-7 min-w-0 auth-card clean-card p-6 sm:p-8 lg:p-10 shadow-elevated space-y-6">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
              {l('प्रवेश पोर्टल • Sign In', 'Account Portal')}
            </span>
            <h2 className="font-serif font-bold text-2xl sm:text-3xl text-primary">
              {doctor ? l('डॉक्टर लॉगिन', 'Doctor login') : l('अपने खाते में लॉगिन करें', 'Sign in to your account')}
            </h2>
            <p className="text-xs sm:text-sm text-secondary">
              {doctor ? l('पंजीकरण हेतु या आवेदन की स्थिति देखने के लिए अपने संजीवनी खाते से लॉगिन करें।', 'Use your Sanjeevani account to apply, check your status or open your workspace.') : l(
                'पासवर्ड या निःशुल्क 6-अंकीय OTP से तुरंत प्रवेश करें।',
                'Sign in with your password or request a instant free 6-digit OTP.'
              )}
            </p>
          </div>

          {/* Sign-In Mode Switcher: Password | OTP */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-bold text-forest dark:text-sage">
            {doctor ? <>
              <Link to="/doctor/register">{l('डॉक्टर पंजीकरण', 'Register as a doctor')} →</Link>
              <Link to="/login">{l('सामान्य लॉगिन', 'Standard sign in')}</Link>
            </> : <Link to="/doctor/login">{l('डॉक्टर लॉगिन', 'Doctor login')} →</Link>}
          </div>
          <div
            role="tablist"
            aria-label={l('लॉगिन विकल्प चुनें', 'Choose sign in method')}
            className="auth-switch grid grid-cols-2 p-1 rounded-2xl bg-surface-secondary border border-border-subtle gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'password'}
              onClick={() => {
                setAuthMode('password');
                setCaptchaError('');
                setCaptchaRefresh((n) => n + 1);
              }}
              className={`relative z-10 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                authMode === 'password'
                  ? 'text-primary'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {authMode === 'password' && <motion.span layoutId="sign-method" className="method-pill" />}
              <Lock className="w-4 h-4 text-forest dark:text-sage" />
              <span>{l('पासवर्ड से लॉगिन', 'Password Sign In')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'otp'}
              onClick={() => {
                setAuthMode('otp');
                setCaptchaError('');
                setCaptchaRefresh((n) => n + 1);
              }}
              className={`relative z-10 min-h-[48px] rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                authMode === 'otp'
                  ? 'text-primary'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {authMode === 'otp' && <motion.span layoutId="sign-method" className="method-pill" />}
              <MailCheck className="w-4 h-4 text-terracotta" />
              <span>{l('OTP से लॉगिन (निःशुल्क)', 'OTP Sign In (Free)')}</span>
            </button>
          </div>

          {/* Demo Accounts Accordion (Dev Quick Login) */}
          {import.meta.env.DEV && !doctor && <div className="rounded-2xl border border-border-subtle bg-surface-secondary/65 overflow-hidden">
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
          </div>}

          {/* Mode 1: Password Login Form */}
          {authMode === 'password' ? (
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
                  placeholder="9876543210"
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
                    onClick={() => {
                      setResetTarget(phone.trim());
                      setResetStep(1);
                      setShowResetModal(true);
                    }}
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

              <details><summary className="cursor-pointer text-sm font-bold">{l('ऑथेंटिकेटर कोड', 'Using two-step sign-in?')}</summary>
                <input aria-label="Authenticator code" placeholder="6-digit authenticator code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={authenticator} onChange={e=>setAuthenticator(e.target.value)} className="w-full rounded-xl p-3 border"/>
              </details>
              <CaptchaWidget
                inputId="login-captcha-input"
                value={captchaState}
                onChange={(val) => {
                  setCaptchaState(val);
                  setCaptchaError('');
                }}
                refreshTrigger={captchaRefresh}
                error={captchaError}
              />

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
          ) : (
            /* Mode 2: Passwordless Free OTP Login Form */
            <div className="space-y-4">
              {activeFreeChannels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-secondary bg-surface-secondary/75 px-3 py-2 rounded-xl border border-border-subtle">
                  <ShieldCheck className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
                  <span>{l('सक्रिय निःशुल्क OTP चैनल:', 'Active free OTP channels:')}</span>
                  <span className="text-primary font-bold">{activeFreeChannels.join(' • ')}</span>
                </div>
              )}

              {otpLoginStep === 1 ? (
                <form onSubmit={handleSendLoginOtp} className="space-y-4" noValidate>
                  <Input
                    id="login-otp-identifier"
                    label={l('ईमेल, मोबाइल नंबर या उपयोगकर्ता नाम', 'Email, Mobile Number, or Username')}
                    type="text"
                    value={otpIdentifier}
                    onChange={(e) => {
                      setOtpIdentifier(e.target.value);
                      setOtpIdentifierError('');
                    }}
                    placeholder="name@example.com"
                    leftIcon={MailCheck}
                    error={otpIdentifierError}
                  />
                  <p className="text-xs text-muted">
                    {l(
                      'यदि आपके खाते में ईमेल जुड़ा है तो मोबाइल नंबर डालने पर भी OTP निःशुल्क Gmail पर भेजा जाएगा।',
                      'If an email is linked to your account, entering phone or username will route OTP safely to your Gmail for free.'
                    )}
                  </p>
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    isLoading={sendingLoginOtp}
                    rightIcon={ArrowRight}
                    className="w-full"
                  >
                    {l('लॉगिन OTP भेजें (Send OTP)', 'Send Login OTP')}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleVerifyLoginOtp} className="space-y-4" noValidate>
                  {loginDeliveryMeta && (
                    <div className="p-3 rounded-xl bg-sage-wash border border-forest/20 text-xs space-y-1">
                      <p className="font-bold text-primary">
                        {l('OTP भेजा गया:', 'OTP dispatched to')}{' '}
                        <span className="font-mono">{loginDeliveryMeta.maskedTarget}</span>
                      </p>
                      <p className="text-secondary">
                        {l('माध्यम:', 'Channel:')} {getOtpChannelLabel(loginDeliveryMeta.channel, l)}
                      </p>
                    </div>
                  )}

                  {loginDevOtpHint && (
                    <div className="p-2.5 rounded-xl bg-tier-green-bg border border-tier-green-border text-tier-green-text text-xs font-semibold text-center">
                      Dev Sandbox OTP: <span className="font-mono font-bold">{loginDevOtpHint}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-primary block text-center">
                      {l('प्राप्त 6-अंकीय लॉगिन OTP दर्ज करें', 'Enter 6-Digit Login OTP')}
                    </label>
                    <OTPInput value={loginOtpCode} onChange={setLoginOtpCode} length={6} autoFocus />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpLoginStep(1);
                        setLoginOtpCode('');
                        setLoginDevOtpHint('');
                      }}
                      className="font-semibold text-secondary hover:text-primary cursor-pointer"
                    >
                      {l('पहचान बदलें', 'Change account')}
                    </button>
                    <button
                      type="button"
                      disabled={loginResendTimer > 0 || sendingLoginOtp}
                      onClick={handleSendLoginOtp}
                      className="inline-flex items-center gap-1 font-bold text-forest dark:text-sage hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {loginResendTimer > 0
                        ? l(`${loginResendTimer}s में पुनः भेजें`, `Resend in ${loginResendTimer}s`)
                        : l('नया OTP भेजें', 'Resend OTP')}
                    </button>
                  </div>

                  <details><summary>{l('ऑथेंटिकेटर कोड','Using two-step sign-in?')}</summary>
                    <input aria-label="Authenticator code" inputMode="numeric" maxLength={6} value={authenticator} onChange={e=>setAuthenticator(e.target.value)} className="w-full rounded-xl p-3 border"/>
                  </details>
                  <CaptchaWidget
                    inputId="otp-login-captcha-input"
                    value={captchaState}
                    onChange={(val) => {
                      setCaptchaState(val);
                      setCaptchaError('');
                    }}
                    refreshTrigger={captchaRefresh}
                    error={captchaError}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    isLoading={verifyingLoginOtp}
                    rightIcon={ArrowRight}
                    className="w-full"
                  >
                    {l('OTP सत्यापित कर लॉगिन करें', 'Verify OTP & Sign In')}
                  </Button>
                </form>
              )}
            </div>
          )}

          <div className="space-y-4">
            <div className="relative flex items-center justify-center">
              <div className="border-t border-border-subtle w-full" />
              <span className="bg-surface px-3 text-[11px] font-bold uppercase tracking-wider text-muted whitespace-nowrap">
                {l('अथवा तुरंत प्रवेश करें', 'OR CONTINUE WITH')}
              </span>
              <div className="border-t border-border-subtle w-full" />
            </div>

            <GoogleSignInButton authenticator={authenticator} mode="login" careTool={careTool} />
          </div>

          <div className="pt-4 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="text-secondary">
              {l('संजीवनी पर नए हैं?', 'New to Sanjeevani?')}{' '}
              <Link to={doctor ? '/doctor/register' : '/register'} className="font-bold text-forest dark:text-sage hover:underline">
                {l('नया खाता बनाएं', 'Create Account')}
              </Link>
            </span>

            <Link to="/#video-walkthroughs" className="text-xs font-semibold text-muted hover:text-primary underline">
              {l('बिना लॉगिन वीडियो गाइड देखें', 'Watch guides without signing in')}
            </Link>
          </div>
        </div>
      </div>

      {/* ── Forgot Password / Set New Password OTP Dialog ── */}
      <Dialog open={showResetModal} onOpenChange={setShowResetModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="w-10 h-10 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center mb-2">
              <KeyRound className="w-5 h-5" />
            </div>
            <DialogTitle>{l('पासवर्ड रीसेट / नया पासवर्ड सेट करें', 'Reset / Set New Password via OTP')}</DialogTitle>
            <DialogDescription>
              {resetStep === 1
                ? l('अपना पंजीकृत फ़ोन नंबर, ईमेल या उपयोगकर्ता नाम दर्ज करें।', 'Enter your registered email, phone, or username to receive a free OTP.')
                : l('प्राप्त 6-अंकीय OTP और अपना नया पासवर्ड दर्ज करें।', 'Enter the 6-digit verification code and set a new password.')}
            </DialogDescription>
          </DialogHeader>

          {resetStep === 1 ? (
            <form onSubmit={handleSendResetOtp} className="space-y-4">
              <Input
                label={l('पंजीकृत पहचान (ईमेल / फ़ोन / उपयोगकर्ता नाम)', 'Registered Email / Phone / Username')}
                value={resetTarget}
                onChange={(e) => setResetTarget(e.target.value)}
                placeholder="name@gmail.com or 9876543210"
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
              {resetDeliveryMeta && (
                <div className="p-2.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-secondary text-center">
                  {l('OTP भेजा गया:', 'Sent to')}{' '}
                  <span className="font-mono font-bold text-primary">{resetDeliveryMeta.maskedTarget}</span>{' '}
                  ({getOtpChannelLabel(resetDeliveryMeta.channel, l)})
                </div>
              )}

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

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={resetResendTimer > 0 || sendingOtp}
                  onClick={handleSendResetOtp}
                  className="text-xs font-bold text-forest dark:text-sage hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {resetResendTimer > 0
                    ? l(`${resetResendTimer}s में पुनः भेजें`, `Resend OTP in ${resetResendTimer}s`)
                    : l('नया OTP भेजें', 'Resend OTP')}
                </button>
              </div>

              <div className="relative">
                <Input
                  label={l('नया पासवर्ड (न्यूनतम 6 अक्षर)', 'New Password (min 6 chars)')}
                  type={showNewPass ? 'text' : 'password'}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="••••••••"
                  className="pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((p) => !p)}
                  className="absolute right-2 top-[34px] min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-muted hover:text-primary cursor-pointer"
                  aria-label={showNewPass ? 'Hide new password' : 'Show new password'}
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <Input
                label={l('नए पासवर्ड की पुष्टि करें', 'Confirm New Password')}
                type={showNewPass ? 'text' : 'password'}
                value={confirmNewPass}
                onChange={(e) => setConfirmNewPass(e.target.value)}
                placeholder="••••••••"
                error={confirmNewPass && newPass !== confirmNewPass ? l('पासवर्ड मेल नहीं खा रहे', 'Passwords do not match') : ''}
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
