import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { sendOtp, resetPasswordWithOtp } from '../api/authClient';
import {
  Eye, EyeOff, Shield, Users, User, KeyRound,
  ArrowRight, Volume2, ArrowLeft,
  ShieldCheck, AlertCircle, CheckCircle2, ChevronDown
} from 'lucide-react';
import toast from 'react-hot-toast';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MountainRidge from '../components/MountainRidge';
import { speakCue } from '../lib/audioSynthesizer';
import Button from '../design-system/primitives/Button';
import Input from '../design-system/primitives/Input';
import OTPInput from '../design-system/primitives/OTPInput';
import SuccessCheckmark from '../components/SuccessCheckmark';
import Dialog, {
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '../design-system/primitives/Dialog';

export default function Login() {
  const { login } = useAuth();
  const { l, isHindi } = useLanguage();
  const navigate = useNavigate();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Demo credentials disclosure state
  const isDevEnvironment = typeof window !== 'undefined' && (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.search.includes('demo=true') ||
    import.meta.env.DEV
  );
  const [showDemoCredentials, setShowDemoCredentials] = useState(isDevEnvironment);

  // Forgot / Reset password state (2-Step OTP flow)
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState(1); // 1: target input, 2: OTP & new pass
  const [resetTarget, setResetTarget] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPass, setNewPass] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');

  const validateForm = () => {
    let isValid = true;
    if (!phone.trim()) {
      setPhoneError(l('कृपया उपयोगकर्ता नाम, ईमेल या मोबाइल नंबर दर्ज करें।', 'Please enter your username, email or phone number.', 'Username, email ya phone number darj karein.'));
      isValid = false;
    } else {
      setPhoneError('');
    }

    if (!password.trim()) {
      setPasswordError(l('कृपया अपना पासवर्ड दर्ज करें।', 'Please enter your password.', 'Kripya apna password darj karein.'));
      isValid = false;
    } else {
      setPasswordError('');
    }
    return isValid;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    try {
      const user = await login(phone.trim(), password);
      toast.success(l(`नमस्ते, ${user.name}! 🙏`, `Welcome, ${user.name}! 🙏`, `Namaste, ${user.name}! 🙏`));

      if (user.role === 'admin') navigate('/admin', { replace: true });
      else if (user.role === 'asha') navigate('/asha', { replace: true });
      else navigate('/mitra', { replace: true });
    } catch (err) {
      const msg = !err?.response
        ? l(
          'सर्वर से संपर्क नहीं हो सका। कृपया जांचें कि बैकएंड सक्रिय है।',
          'Cannot connect to backend server. Please ensure the backend is running.',
          'Server se sampark nahi ho saka. Backend running hai ya nahi check karein.'
        )
        : err?.response?.data?.detail || l('लॉग इन विफल। कृपया क्रेडेंशियल्स जांचें।', 'Login failed. Please verify credentials.', 'Login vifal. Credentials check karein.');
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (role) => {
    setPhoneError('');
    setPasswordError('');
    if (role === 'admin') {
      setPhone('admin');
      setPassword('sanjeevani2026');
      toast.success(l('Admin डेमो क्रेडेंशियल्स भरे गए', 'Filled Admin demo credentials', 'Admin demo credentials bhare gaye'));
    } else if (role === 'asha') {
      setPhone('asha');
      setPassword('sanjeevani2026');
      toast.success(l('ASHA कार्यकर्ता डेमो क्रेडेंशियल्स भरे गए', 'Filled ASHA Worker demo credentials', 'ASHA demo credentials bhare gaye'));
    } else if (role === 'patient') {
      setPhone('patient');
      setPassword('sanjeevani2026');
      toast.success(l('Mitra (नागरिक) डेमो क्रेडेंशियल्स भरे गए', 'Filled Citizen (Mitra) demo credentials', 'Mitra demo credentials bhare gaye'));
    }
  };

  const handleSendResetOtp = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!resetTarget.trim()) {
      toast.error(l('कृपया पंजीकृत मोबाइल नंबर, ईमेल या उपयोगकर्ता नाम दर्ज करें।', 'Please enter your registered Phone, Email, or Username.', 'Registered phone ya email darj karein.'));
      return;
    }
    setSendingOtp(true);
    setDevOtpHint('');
    try {
      const res = await sendOtp(resetTarget.trim(), 'reset_password');
      toast.success(res.message || l('OTP भेज दिया गया है!', 'OTP sent successfully!', 'OTP bhej diya gaya hai!'));
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setResetOtp(res.dev_otp);
      }
      setResetStep(2);
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('OTP भेजने में त्रुटि हुई।', 'Failed to send OTP. Please check details.', 'OTP bhejne mein truti hui.'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetTarget.trim() || !resetOtp.trim() || !newPass.trim()) {
      toast.error(l('कृपया सभी विवरण (OTP और नया पासवर्ड) भरें।', 'Please fill all fields (OTP and new password).', 'Kripya sabhi vivaran bharein.'));
      return;
    }
    if (newPass.trim().length < 6) {
      toast.error(l('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'New password must be at least 6 characters.', 'Naya password kam se kam 6 akshar ka ho.'));
      return;
    }
    setResetting(true);
    try {
      const res = await resetPasswordWithOtp(resetTarget.trim(), resetOtp.trim(), newPass.trim());
      toast.success(res.message || l('पासवर्ड सफलतापूर्वक बदला गया!', 'Password successfully reset! You can now log in.', 'Password badal diya gaya!'));
      setPhone(resetTarget.trim());
      setPassword(newPass.trim());
      setShowResetModal(false);
      setResetStep(1);
      setResetTarget('');
      setResetOtp('');
      setNewPass('');
      setDevOtpHint('');
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('पासवर्ड नहीं बदला जा सका। कृपया OTP जांचें।', 'Could not reset password. Please check OTP.', 'Password nahi badla ja saka.'));
    } finally {
      setResetting(false);
    }
  };

  const handleExplainField = (fieldName) => {
    if (fieldName === 'phone') {
      speakCue(
        l(
          'अपना पंजीकृत उपयोगकर्ता नाम, ईमेल या 10 अंकों का मोबाइल नंबर यहां लिखें।',
          'Enter your registered username, email or 10 digit mobile number here.',
          'Apna username, email ya mobile number yahan likhein.'
        ),
        isHindi ? 'hi-IN' : 'en-US'
      );
    } else if (fieldName === 'password') {
      speakCue(
        l('अपना सुरक्षित पासवर्ड यहां दर्ज करें।', 'Enter your secure account password here.', 'Apna surakshit password yahan darj karein.'),
        isHindi ? 'hi-IN' : 'en-US'
      );
    }
  };

  return (
    <div className="min-h-[calc(100dvh-4.5rem)] bg-mist text-primary flex items-center justify-center px-4 py-8 relative transition-colors duration-300">

      {/* Background silhouette */}
      <div className="absolute top-8 left-0 right-0 pointer-events-none opacity-20 dark:opacity-10 z-0">
        <MountainRidge tone="pine" className="w-full h-44 object-cover" />
      </div>

      <div className="w-full max-w-md relative z-10 space-y-4">

        {/* Back Link */}
        <div className="text-left px-1">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-muted hover:text-primary transition-all px-3 py-1.5 rounded-full hover:bg-surface focus-visible:ring-2 focus-visible:ring-forest min-h-[48px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{l('मुख्य पृष्ठ पर वापस', 'Back to Home', 'Home par wapas')}</span>
          </Link>
        </div>

        {/* Main Card Window */}
        <div className="clean-card rounded-3xl p-6 sm:p-8 shadow-elevated border border-border-subtle bg-surface space-y-6">

          {/* Brand Header */}
          <div className="text-center">
            <div className="inline-block mb-3">
              <SanjeevaniOrb state="idle" size={54} />
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-primary tracking-tight">
              {l('संजीवनी प्रवेश', 'Sign In to Sanjeevani', 'Sanjeevani Sign In')}
            </h1>
            <p className="text-xs text-muted mt-1 font-medium">
              {l(
                'सुरक्षित स्वास्थ्य व परिवार खाते में प्रवेश करें',
                'Access your confidential medical profile and consultation records',
                'Surakshit health profile aur consultation records mein pravesh karein'
              )}
            </p>
          </div>

          {/* Optional Demo Credentials Disclosure (Dev & Localhost Only) */}
          {isDevEnvironment && (
            <div className="rounded-2xl border border-border-subtle bg-surface-secondary/70 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDemoCredentials(!showDemoCredentials)}
                className="w-full flex items-center justify-between p-3.5 text-xs font-bold text-muted hover:text-primary transition-colors cursor-pointer min-h-[48px]"
                aria-expanded={showDemoCredentials}
              >
                <span className="flex items-center gap-2 text-forest dark:text-emerald-400">
                  <KeyRound className="w-4 h-4" />
                  <span>{l('1-क्लिक टेस्ट क्रेडेंशियल्स', '1-Click Quick Demo', '1-Click Quick Demo')}</span>
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showDemoCredentials ? 'rotate-180' : ''}`} />
              </button>

              {showDemoCredentials && (
                <div className="p-3.5 pt-0 space-y-2 border-t border-border-subtle/50">
                  <div className="flex items-center justify-between text-xs text-muted font-mono">
                    <span>Pass: sanjeevani2026</span>
                    <span className="text-forest dark:text-emerald-400 text-[11px] font-sans font-semibold">{l('डेमो के लिए क्लिक करें', 'Click to auto-fill')}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('patient')}
                      className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-forest-subtle hover:bg-forest-light/60 border border-forest/30 text-forest dark:text-emerald-300 transition-all cursor-pointer min-h-[48px] active:scale-95 shadow-2xs"
                    >
                      <User className="w-3.5 h-3.5 mb-0.5 text-forest" />
                      <span className="text-xs font-bold leading-tight">Mitra</span>
                      <span className="text-[10px] font-mono font-semibold text-secondary">patient</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickFill('asha')}
                      className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-gold-subtle hover:bg-gold-light/60 border border-gold-warm/30 text-gold-warm transition-all cursor-pointer min-h-[48px] active:scale-95 shadow-2xs"
                    >
                      <Users className="w-3.5 h-3.5 mb-0.5 text-gold-warm" />
                      <span className="text-xs font-bold leading-tight">ASHA</span>
                      <span className="text-[10px] font-mono font-semibold text-secondary">asha</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickFill('admin')}
                      className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-surface hover:bg-surface-secondary border border-border-strong text-primary transition-all cursor-pointer min-h-[48px] active:scale-95 shadow-2xs"
                    >
                      <Shield className="w-3.5 h-3.5 mb-0.5 text-forest" />
                      <span className="text-xs font-bold leading-tight">Admin</span>
                      <span className="text-[10px] font-mono font-semibold text-secondary">admin</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-identifier" className="block text-xs font-semibold text-primary">
                  {l('उपयोगकर्ता नाम, ईमेल या मोबाइल नंबर', 'Username, Email, or Mobile Number', 'Username, email ya mobile number')}
                </label>
                <button
                  type="button"
                  onClick={() => handleExplainField('phone')}
                  className="inline-flex items-center gap-1 text-xs text-forest dark:text-emerald-400 hover:underline cursor-pointer min-h-[32px] px-1"
                  title={l('आवाज़ में सुनें', 'Listen to explanation', 'Aawaz mein sunein')}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{l('सुनें', 'Listen', 'Sunein')}</span>
                </button>
              </div>
              <Input
                id="login-identifier"
                name="username"
                type="text"
                autoComplete="username"
                inputMode="text"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneError) setPhoneError('');
                }}
                error={phoneError}
                placeholder={l('जैसे sachin_singh, name@gmail.com, या 9876543210', 'e.g. username, name@gmail.com, or 9876543210', 'Jaise username ya mobile number')}
                autoFocus
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <label htmlFor="login-password" className="block text-xs font-semibold text-primary">
                    {l('पासवर्ड', 'Password', 'Password')}
                  </label>
                  <button
                    type="button"
                    onClick={() => handleExplainField('password')}
                    className="inline-flex items-center gap-1 text-xs text-forest dark:text-emerald-400 hover:underline cursor-pointer min-h-[32px] px-1"
                    title={l('आवाज़ में सुनें', 'Listen to explanation', 'Aawaz mein sunein')}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{l('सुनें', 'Listen', 'Sunein')}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className="text-xs text-forest dark:text-emerald-400 font-semibold hover:underline cursor-pointer min-h-[32px] px-1"
                >
                  {l('पासवर्ड भूल गए?', 'Forgot password?', 'Password bhool gaye?')}
                </button>
              </div>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  error={passwordError}
                  placeholder={l('पासवर्ड दर्ज करें', 'Enter your password', 'Password darj karein')}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-muted hover:text-primary transition-colors cursor-pointer p-1.5 rounded-lg min-h-[36px] min-w-[36px] flex items-center justify-center"
                  aria-label={showPassword ? l('पासवर्ड छिपाएं', 'Hide password') : l('पासवर्ड दिखाएं', 'Show password')}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              className="w-full mt-2"
            >
              <span>{l('प्रवेश करें', 'Sign In', 'Sign In karein')}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          <p className="text-center text-xs text-muted pt-2">
            {l('संजीवनी पर नए हैं?', 'New to Sanjeevani?', 'Naye user hain?')}{' '}
            <Link to="/register" className="text-forest dark:text-emerald-400 font-bold hover:underline focus-visible:ring-2 focus-visible:ring-forest rounded-md px-1 inline-block min-h-[36px] leading-[36px]">
              {l('नया खाता बनाएं', 'Create an account', 'Naya account banayein')}
            </Link>
          </p>
        </div>

        {/* Accessible Radix UI Dialog for Password Reset */}
        <Dialog open={showResetModal} onOpenChange={setShowResetModal}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-2.5 text-primary mb-1">
                <div className="p-2 rounded-xl bg-forest-subtle text-forest">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle>
                    {l('ओटीपी द्वारा पासवर्ड बदलें', 'Reset Password with OTP', 'OTP dwara password badlein')}
                  </DialogTitle>
                  <DialogDescription>
                    {l('सुरक्षित पासवर्ड पुनर्स्थापना', 'Secure credential verification', 'Surakshit password reset')}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {resetStep === 1 ? (
              <form onSubmit={handleSendResetOtp} className="space-y-4 pt-2">
                <p className="text-xs text-muted leading-relaxed">
                  {l(
                    'अपना पंजीकृत मोबाइल नंबर, ईमेल पता या उपयोगकर्ता नाम दर्ज करें। हम आपको 6-अंकों का सत्यापन कोड भेजेंगे।',
                    'Enter your registered Phone Number, Email, or Username. We will send you a 6-digit verification code.',
                    'Apna registered phone, email ya username darj karein. Hum 6-digit OTP bhejenge.'
                  )}
                </p>
                <div>
                  <label htmlFor="reset-target" className="block text-xs font-semibold text-primary mb-1">
                    {l('पंजीकृत संपर्क विवरण', 'Registered Contact Identifier', 'Registered contact')}
                  </label>
                  <Input
                    id="reset-target"
                    name="resetTarget"
                    type="text"
                    autoComplete="username"
                    value={resetTarget}
                    onChange={(e) => setResetTarget(e.target.value)}
                    placeholder={l('जैसे 9876543210, name@gmail.com, या username', 'e.g. 9876543210, name@gmail.com, or username')}
                    autoFocus
                    required
                  />
                </div>
                <DialogFooter className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={sendingOtp}
                    disabled={!resetTarget.trim()}
                    className="w-full"
                  >
                    <span>{l('OTP कोड भेजें', 'Send Verification Code', 'OTP bhejein')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </DialogFooter>
              </form>
            ) : (
              <form onSubmit={handleResetSubmit} className="space-y-4 pt-2">
                <div className="p-3 rounded-xl bg-forest-subtle border border-forest/20 text-xs text-forest space-y-1">
                  <p className="font-semibold">{l('सत्यापन कोड भेजा गया:', 'Verification Code Sent to:', 'OTP bheja gaya:')} <strong>{resetTarget}</strong></p>
                  <p className="text-xs opacity-80">{l('कृपया 6-अंकों का OTP कोड और नया पासवर्ड दर्ज करें।', 'Enter the 6-digit OTP code along with your new password.', '6-digit OTP aur naya password darj karein.')}</p>
                </div>

                {isDevEnvironment && devOtpHint && (
                  <div className="flex items-center justify-between p-2 rounded-xl bg-gold-subtle border border-gold-warm/20 text-xs text-gold-warm">
                    <span>Dev OTP: <strong className="font-mono tracking-widest">{devOtpHint}</strong></span>
                    <button
                      type="button"
                      onClick={() => setResetOtp(devOtpHint)}
                      className="font-bold underline text-gold-warm cursor-pointer min-h-[36px] px-2 flex items-center"
                    >
                      Auto-Fill
                    </button>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-center gap-1.5 mb-1.5">
                    <label htmlFor="reset-otp" className="block text-xs font-semibold text-primary">
                      {l('6-अंकों का OTP कोड', '6-Digit Verification Code', '6-digit OTP code')}
                    </label>
                    {resetOtp.length === 6 && (
                      <SuccessCheckmark size={18} strokeWidth={3} />
                    )}
                  </div>
                  <OTPInput
                    length={6}
                    value={resetOtp}
                    onChange={setResetOtp}
                  />
                </div>

                <div>
                  <label htmlFor="reset-new-pass" className="block text-xs font-semibold text-primary mb-1">
                    {l('नया सुरक्षित पासवर्ड (कम से कम 6 अक्षर)', 'New Password (min 6 characters)', 'Naya password (min 6 akshar)')}
                  </label>
                  <Input
                    id="reset-new-pass"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder={l('नया पासवर्ड दर्ज करें', 'Enter new password', 'Naya password darj karein')}
                    required
                  />
                </div>

                <DialogFooter className="flex-row gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setResetStep(1)}
                    className="flex-1"
                  >
                    {l('पीछे जाएं', 'Back', 'Peeche')}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={resetting}
                    disabled={!resetOtp.trim() || newPass.length < 6}
                    className="flex-1"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{l('पासवर्ड बदलें', 'Save Password', 'Password badlein')}</span>
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>

      </div>
    </div>
  );
}
