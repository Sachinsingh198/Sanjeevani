import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { checkUsernameAvailability, sendOtp, verifyOtp } from '../api/authClient';
import {
  User, Users, Phone, Lock, Eye, EyeOff, MapPin, ArrowRight, ArrowLeft,
  Sparkles, Mail, AtSign, CheckCircle2, AlertCircle, Loader2,
  ShieldCheck, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MountainRidge from '../components/MountainRidge';
import Button from '../design-system/primitives/Button';
import Input from '../design-system/primitives/Input';
import OTPInput from '../design-system/primitives/OTPInput';
import SuccessCheckmark from '../components/SuccessCheckmark';

export default function Register() {
  const { register } = useAuth();
  const { l } = useLanguage();
  const navigate = useNavigate();

  // Wizard Step: 1 = Role & Identity, 2 = Contact & Verification, 3 = Account & Password
  const [currentStep, setCurrentStep] = useState(1);

  // Form Fields
  const [role, setRole] = useState('patient'); // 'patient' | 'asha'
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // OTP Verification state
  const [showOtpBox, setShowOtpBox] = useState(false);
  const [otpTarget, setOtpTarget] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');

  // Username validation state
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const debounceTimerRef = useRef(null);

  const isPhoneValid = /^[6-9]\d{9}$/.test(phone.trim());
  const isEmailValid = !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  // Password strength calculation (0 to 4 bars)
  const calculatePasswordStrength = (pass) => {
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 8) score += 1;
    if (/\d/.test(pass)) score += 1;
    if (/[!@#$%^&*(),.?":{}|<>A-Z]/.test(pass)) score += 1;
    return score;
  };
  const passwordScore = calculatePasswordStrength(password);

  // Debounced username availability check
  useEffect(() => {
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || cleanUser.length < 3) {
      setUsernameAvailable(null);
      setSuggestions([]);
      return;
    }

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(async () => {
      setUsernameChecking(true);
      try {
        const res = await checkUsernameAvailability(cleanUser, name.trim());
        setUsernameAvailable(res.available);
        setSuggestions(res.suggestions || []);
      } catch (err) {
        console.error('Failed to check username:', err);
      } finally {
        setUsernameChecking(false);
      }
    }, 350);

    return () => clearTimeout(debounceTimerRef.current);
  }, [username, name]);

  const handlePhoneChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setPhone(digitsOnly);
  };

  const handleUsernameChange = (e) => {
    const sanitized = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    setUsername(sanitized);
  };

  const handleSelectSuggestion = (sugg) => {
    setUsername(sugg);
    setUsernameAvailable(true);
    setSuggestions([]);
    toast.success(l(`उपयोगकर्ता नाम '${sugg}' चुना गया!`, `Username '${sugg}' selected!`, `Username '${sugg}' chuna gaya!`));
  };

  const handleAutoSuggestUsername = async () => {
    const baseName = name.trim() || 'mitra';
    setUsernameChecking(true);
    try {
      const res = await checkUsernameAvailability(baseName, name.trim());
      if (res.suggestions && res.suggestions.length > 0) {
        setSuggestions(res.suggestions);
        toast.success(l('सुझाव तैयार हैं!', 'Username suggestions ready!', 'Suggestions taiyar hain!'));
      }
    } catch {
      toast.error(l('सुझाव प्राप्त नहीं हो सके', 'Could not fetch suggestions', 'Suggestions prapt nahi ho sake'));
    } finally {
      setUsernameChecking(false);
    }
  };

  const handleTriggerOtp = async () => {
    if (!isPhoneValid) {
      toast.error(l('कृपया मान्य 10-अंकों का मोबाइल नंबर दर्ज करें।', 'Please enter a valid 10-digit mobile number.', 'Kripya 10-digit mobile number darj karein.'));
      return;
    }
    setSendingOtp(true);
    setDevOtpHint('');
    try {
      const res = await sendOtp(phone.trim(), 'register');
      toast.success(res.message || l('OTP भेज दिया गया है!', 'OTP sent successfully!', 'OTP bhej diya gaya hai!'));
      setOtpTarget(phone.trim());
      setShowOtpBox(true);
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setOtpCode(res.dev_otp);
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('OTP भेजने में त्रुटि हुई।', 'Failed to send OTP.', 'OTP bhejne mein truti hui.'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      toast.error(l('कृपया 6-अंकों का OTP कोड दर्ज करें।', 'Please enter 6-digit OTP code.', 'Kripya 6-digit OTP code darj karein.'));
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await verifyOtp(otpTarget, otpCode.trim(), 'register');
      toast.success(res.message || l('मोबाइल नंबर सत्यापित हुआ!', 'Mobile number verified!', 'Mobile number verify ho gaya!'));
      setPhoneVerified(true);
      setShowOtpBox(false);
      setOtpCode('');
      setDevOtpHint('');
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('गलत या समाप्त OTP कोड।', 'Invalid or expired OTP code.', 'Galat OTP code.'));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleNextStep = (e) => {
    e.preventDefault();
    if (currentStep === 1) {
      if (!name.trim()) {
        toast.error(l('कृपया अपना नाम दर्ज करें।', 'Please enter your name.', 'Apna naam darj karein.'));
        return;
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      if (!isPhoneValid) {
        toast.error(l('कृपया मान्य 10-अंकों का मोबाइल नंबर दर्ज करें।', 'Please enter a valid 10-digit mobile number.', '10-digit mobile number darj karein.'));
        return;
      }
      if (email && !isEmailValid) {
        toast.error(l('कृपया सही ईमेल दर्ज करें।', 'Please enter a valid email address.', 'Sahi email darj karein.'));
        return;
      }
      setCurrentStep(3);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error(l('कृपया अपना पूरा नाम दर्ज करें।', 'Please enter your full name.', 'Apna pura naam darj karein.'));
      return;
    }
    if (!isPhoneValid) {
      toast.error(l('कृपया मान्य 10-अंकों का मोबाइल नंबर दर्ज करें।', 'Please enter a valid 10-digit mobile number.', '10-digit mobile number darj karein.'));
      return;
    }
    if (username.trim() && usernameAvailable === false) {
      toast.error(l('यह उपयोगकर्ता नाम पहले से लिया जा चुका है।', 'This username is already taken.', 'Yeh username pehle se taken hai.'));
      return;
    }
    if (!password.trim() || password.length < 6) {
      toast.error(l('पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'Password must be at least 6 characters.', 'Password kam se kam 6 akshar ka ho.'));
      return;
    }

    setLoading(true);
    try {
      const user = await register({
        name: name.trim(),
        phone: phone.trim(),
        password,
        role: role,
        username: username.trim() || undefined,
        email: email.trim() || undefined,
        village: village.trim(),
      });
      toast.success(l(`स्वागत है, ${user.name}! संजीवनी खाता तैयार है। 🙏`, `Welcome, ${user.name}! Account created successfully. 🙏`, `Swagat hai, ${user.name}! Sanjeevani account taiyar hai. 🙏`));
      navigate(user.role === 'asha' ? '/asha' : '/mitra', { replace: true });
    } catch (err) {
      const msg = err?.response?.data?.detail || l('पंजीकरण विफल रहा। कृपया पुनः प्रयास करें।', 'Registration failed. Please try again.', 'Registration vifal raha.');
      toast.error(typeof msg === 'string' ? msg : l('पंजीकरण में त्रुटि हुई।', 'Error during registration', 'Registration error'));
    } finally {
      setLoading(false);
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
        <div className="clean-card rounded-3xl p-6 sm:p-8 shadow-elevated border border-border-subtle bg-surface space-y-5">

          {/* Brand Header */}
          <div className="text-center">
            <div className="inline-block mb-2">
              <SanjeevaniOrb state="idle" size={48} />
            </div>
            <h1 className="font-serif text-2xl font-bold text-primary tracking-tight">
              {l('नया खाता बनाएं', 'Create Sanjeevani Account', 'Naya Sanjeevani Account Banayein')}
            </h1>
            <p className="text-xs text-muted mt-1 font-medium">
              {l('सुरक्षित डिजिटल ग्रामीण स्वास्थ्य सेवा से जुड़ें', 'Join the confidential Himalayan digital health network', 'Himalayan digital health network se judein')}
            </p>
          </div>

          {/* 3-Step Progress Indicator */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-muted px-1">
              <span className={currentStep >= 1 ? 'text-forest font-bold' : ''}>1. {l('भूमिका व नाम', 'Role & Name', 'Role & Name')}</span>
              <span className={currentStep >= 2 ? 'text-forest font-bold' : ''}>2. {l('संपर्क', 'Contact', 'Contact')}</span>
              <span className={currentStep >= 3 ? 'text-forest font-bold' : ''}>3. {l('खाता सुरक्षा', 'Security', 'Security')}</span>
            </div>
            <div className="w-full bg-surface-secondary h-2 rounded-full overflow-hidden border border-border-subtle">
              <motion.div
                className="bg-forest h-full rounded-full"
                initial={false}
                animate={{ width: `${(currentStep / 3) * 100}%` }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          </div>

          {/* Step 1: Role Selection & Identity */}
          {currentStep === 1 && (
            <form onSubmit={handleNextStep} className="space-y-4">
              {/* Role Choice Pills */}
              <div className="grid grid-cols-2 gap-2 bg-surface-secondary/70 p-1.5 rounded-2xl border border-border-subtle">
                <button
                  type="button"
                  onClick={() => setRole('patient')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[48px] ${
                    role === 'patient'
                      ? 'bg-forest text-white shadow-xs'
                      : 'text-muted hover:text-primary'
                  }`}
                  aria-pressed={role === 'patient'}
                >
                  <User className="w-4 h-4" />
                  <span>{l('नागरिक (Mitra)', 'Citizen (Mitra)', 'Citizen (Mitra)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('asha')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[48px] ${
                    role === 'asha'
                      ? 'bg-gold-warm text-white shadow-xs'
                      : 'text-muted hover:text-primary'
                  }`}
                  aria-pressed={role === 'asha'}
                >
                  <Users className="w-4 h-4" />
                  <span>{l('आशा कार्यकर्ता', 'ASHA Worker', 'ASHA Didi')}</span>
                </button>
              </div>

              {/* Full Name */}
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-primary mb-1">
                  {l('पूरा नाम (Full Name) *', 'Full Name *', 'Pura naam *')}
                </label>
                <Input
                  id="reg-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={l('जैसे: सचिन सिंह', 'e.g. Sachin Singh', 'Jaise Sachin Singh')}
                  autoFocus
                  required
                />
              </div>

              {/* Village / Town */}
              <div>
                <label htmlFor="reg-village" className="block text-xs font-semibold text-primary mb-1">
                  {l('गाँव या कस्बा (Village / Town)', 'Village / Town', 'Gaon ya kasba')}
                </label>
                <Input
                  id="reg-village"
                  name="village"
                  type="text"
                  autoComplete="address-level2"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder={l('जैसे: मंडल, चमोली', 'e.g. Mandal, Chamoli', 'Jaise Mandal, Chamoli')}
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={!name.trim()}
                className="w-full mt-3"
              >
                <span>{l('अगला चरण: संपर्क जानकारी', 'Next: Contact Info', 'Aage: Contact jaankari')}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          )}

          {/* Step 2: Contact & Phone Verification */}
          {currentStep === 2 && (
            <form onSubmit={handleNextStep} className="space-y-4">
              {/* Mobile Number */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="reg-phone" className="block text-xs font-semibold text-primary">
                    {l('मोबाइल नंबर (10 अंक) *', 'Mobile Number (10 digits) *', 'Mobile number (10 digits) *')}
                  </label>
                  <div className="flex items-center gap-2">
                    {phoneVerified ? (
                      <span className="text-xs font-bold text-success bg-success/15 px-2.5 py-0.5 rounded-md flex items-center gap-1.5 shadow-2xs">
                        <SuccessCheckmark size={16} strokeWidth={3.5} />
                        <span>Verified ✓</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!isPhoneValid || sendingOtp}
                        onClick={handleTriggerOtp}
                        className="text-xs font-semibold text-forest hover:underline disabled:opacity-40 flex items-center gap-1 cursor-pointer min-h-[32px] px-1"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>OTP Verify</span>
                      </button>
                    )}
                    <span className={`text-xs font-mono font-medium ${isPhoneValid ? 'text-success' : 'text-muted'}`}>
                      {phone.length}/10
                    </span>
                  </div>
                </div>
                <Input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={handlePhoneChange}
                  placeholder="9876543210"
                  autoFocus
                  required
                />
              </div>

              {/* Email (Optional) */}
              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-primary mb-1">
                  {l('ईमेल (वैकल्पिक)', 'Email Address (Optional)', 'Email (optional)')}
                </label>
                <Input
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. name@gmail.com"
                />
              </div>

              {/* Interactive OTP Verification Box */}
              {showOtpBox && (
                <div className="bg-forest-subtle border border-forest/20 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-forest flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-forest" />
                      Mobile OTP Verification
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowOtpBox(false)}
                      className="text-xs text-muted hover:text-primary p-1 cursor-pointer min-h-[32px] min-w-[32px] flex items-center justify-center"
                    >
                      ✕
                    </button>
                  </div>

                  <p className="text-xs text-forest">
                    {l('OTP भेजा गया:', 'OTP sent to:', 'OTP bheja gaya:')} <strong>+91 {otpTarget}</strong>
                  </p>

                  {(import.meta.env.DEV || window.location.hostname === 'localhost' || window.location.search.includes('demo=true')) && devOtpHint && (
                    <div className="flex items-center justify-between bg-gold-subtle border border-gold-warm/20 rounded-lg px-2.5 py-1 text-xs text-gold-warm">
                      <span>Dev OTP: <strong className="font-mono tracking-widest">{devOtpHint}</strong></span>
                      <button
                        type="button"
                        onClick={() => setOtpCode(devOtpHint)}
                        className="text-xs font-bold text-gold-warm underline cursor-pointer min-h-[32px] px-2 flex items-center"
                      >
                        Auto-fill
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <OTPInput
                      length={6}
                      value={otpCode}
                      onChange={setOtpCode}
                    />
                    <div className="flex items-center justify-between pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={verifyingOtp || otpCode.length !== 6}
                        onClick={handleVerifyOtp}
                        loading={verifyingOtp}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{l('सत्यापित करें', 'Verify', 'Verify karein')}</span>
                      </Button>
                      <button
                        type="button"
                        disabled={sendingOtp}
                        onClick={handleTriggerOtp}
                        className="text-xs text-forest hover:underline px-2 cursor-pointer flex items-center gap-1 min-h-[36px]"
                      >
                        <RefreshCw className={`w-3 h-3 ${sendingOtp ? 'animate-spin' : ''}`} />
                        <span>{l('पुनः भेजें', 'Resend', 'Dobara bhejein')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(1)}
                  className="flex-1"
                >
                  {l('पीछे', 'Back', 'Peeche')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!isPhoneValid}
                  className="flex-1"
                >
                  <span>{l('अगला: सुरक्षा', 'Next: Password', 'Aage: Password')}</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </form>
          )}

          {/* Step 3: Account Credentials & Password */}
          {currentStep === 3 && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Username Field with Auto-Suggestion */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="reg-username" className="block text-xs font-semibold text-primary">
                    {l('उपयोगकर्ता नाम (Username) *', 'Username *', 'Username *')}
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoSuggestUsername}
                    disabled={usernameChecking}
                    className="inline-flex items-center gap-1 text-xs text-forest hover:underline font-semibold cursor-pointer min-h-[32px] px-1"
                  >
                    <Sparkles className="w-3 h-3 text-gold-warm" />
                    <span>Auto-Suggest</span>
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="reg-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    value={username}
                    onChange={handleUsernameChange}
                    placeholder="e.g. sachin_singh"
                    autoFocus
                    required
                  />
                  
                  <div className="absolute right-3.5 top-3.5 flex items-center pointer-events-none">
                    {usernameChecking && <Loader2 className="w-4 h-4 text-forest animate-spin" />}
                    {!usernameChecking && usernameAvailable === true && (
                      <CheckCircle2 className="w-4 h-4 text-success" title="Username available" />
                    )}
                    {!usernameChecking && usernameAvailable === false && (
                      <AlertCircle className="w-4 h-4 text-emergency" title="Username taken" />
                    )}
                  </div>
                </div>

                {/* Suggestions Pills */}
                {usernameAvailable === false && suggestions.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    <p className="text-xs text-emergency font-medium">
                      {l('सुझाए गए उपयोगकर्ता नाम:', 'Suggested available usernames:', 'Suggested usernames:')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((sugg) => (
                        <button
                          key={sugg}
                          type="button"
                          onClick={() => handleSelectSuggestion(sugg)}
                          className="text-xs font-medium bg-forest-subtle text-forest border border-forest/30 hover:bg-forest hover:text-white px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer min-h-[32px]"
                        >
                          <span>@{sugg}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Password */}
              <div>
                <label htmlFor="reg-pass" className="block text-xs font-semibold text-primary mb-1">
                  {l('पासवर्ड (कम से कम 6 अक्षर) *', 'Password (min 6 characters) *', 'Password (min 6 akshar) *')}
                </label>
                <div className="relative">
                  <Input
                    id="reg-pass"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={l('नया सुरक्षित पासवर्ड बनाएं', 'Create secure password', 'Naya password banayein')}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3.5 text-muted hover:text-primary p-1.5 cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                    aria-label={showPassword ? l('पासवर्ड छिपाएं', 'Hide password') : l('पासवर्ड दिखाएं', 'Show password')}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* 4-Bar Password Strength Meter */}
                {password.length > 0 && (
                  <div className="space-y-1.5 mt-2">
                    <div className="grid grid-cols-4 gap-1.5">
                      <div className={`h-1.5 rounded-full transition-colors ${passwordScore >= 1 ? (passwordScore === 1 ? 'bg-emergency' : passwordScore === 2 ? 'bg-warning' : 'bg-success') : 'bg-surface-secondary'}`} />
                      <div className={`h-1.5 rounded-full transition-colors ${passwordScore >= 2 ? (passwordScore === 2 ? 'bg-warning' : 'bg-success') : 'bg-surface-secondary'}`} />
                      <div className={`h-1.5 rounded-full transition-colors ${passwordScore >= 3 ? 'bg-success' : 'bg-surface-secondary'}`} />
                      <div className={`h-1.5 rounded-full transition-colors ${passwordScore >= 4 ? 'bg-success' : 'bg-surface-secondary'}`} />
                    </div>
                    <p className="text-[11px] text-muted flex items-center justify-between">
                      <span>
                        {passwordScore <= 1
                          ? l('कमजोर पासवर्ड', 'Weak Password', 'Kamzor password')
                          : passwordScore === 2
                          ? l('सामान्य पासवर्ड', 'Fair Password', 'Samanya password')
                          : passwordScore === 3
                          ? l('अच्छा पासवर्ड', 'Good Password', 'Achha password')
                          : l('मजबूत पासवर्ड ✓', 'Strong Password ✓', 'Majboot password ✓')}
                      </span>
                      <span>{l('अंक व विशेष अक्षर जोड़ें', 'Add numbers & symbols', 'Numbers & symbols jodein')}</span>
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(2)}
                  className="flex-1"
                >
                  {l('पीछे', 'Back', 'Peeche')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  disabled={!password.trim() || password.length < 6 || usernameAvailable === false}
                  className="flex-1"
                >
                  <span>{l('खाता बनाएं', 'Register', 'Account banayein')}</span>
                  <CheckCircle2 className="w-4 h-4" />
                </Button>
              </div>
            </form>
          )}

          <p className="text-center text-xs text-muted pt-3 border-t border-border-subtle">
            {l('पहले से खाता है?', 'Already have an account?', 'Pehle se account hai?')}{' '}
            <Link to="/login" className="text-forest dark:text-emerald-400 font-bold hover:underline focus-visible:ring-2 focus-visible:ring-forest rounded-md px-1 inline-block min-h-[36px] leading-[36px]">
              {l('प्रवेश करें', 'Sign In', 'Sign in karein')}
            </Link>
          </p>

        </div>
      </div>
    </div>
  );
}
