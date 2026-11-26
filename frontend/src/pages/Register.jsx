import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { checkUsernameAvailability, sendOtp, verifyOtp } from '../api/authClient';
import {
  User, Phone, Mail, MapPin, Lock, Eye, EyeOff, ArrowRight, ArrowLeft,
  ShieldCheck, UserCheck, Heart, Sparkles, Check, X, Wand2
} from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '../design-system/primitives/Button';
import Input from '../design-system/primitives/Input';
import OTPInput from '../design-system/primitives/OTPInput';
import { pageTransition } from '../design-system/motion';

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { l, toEnglishDigits } = useLanguage();
  const { reducedMotion } = useTheme();

  const [currentStep, setCurrentStep] = useState(1); // 1: Role & Name, 2: Contact & OTP, 3: Account Security
  const [name, setName] = useState('');
  const [role, setRole] = useState('patient');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [village, setVillage] = useState('Gopeshwar, Chamoli');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  // Username availability
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const debounceTimerRef = useRef(null);

  // Phone OTP verification (optional / enhanced trust)
  const [showOtpBox, setShowOtpBox] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpTarget, setOtpTarget] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');

  const isPhoneValid = /^\d{10}$/.test(phone.trim());
  const isEmailValid = !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const calculatePasswordStrength = (pass) => {
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 8) score += 1;
    if (/\d/.test(pass)) score += 1;
    if (/[!@#$%^&*(),.?":{}|<>A-Z]/.test(pass)) score += 1;
    return score;
  };
  const passwordScore = calculatePasswordStrength(password);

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
    setPhoneVerified(false);
  };

  const handleUsernameChange = (e) => {
    const sanitized = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    setUsername(sanitized);
  };

  const handleSelectSuggestion = (sugg) => {
    setUsername(sugg);
    setUsernameAvailable(true);
    setSuggestions([]);
    toast.success(l(`उपयोगकर्ता नाम '${sugg}' चुना गया`, `Selected username '${sugg}'`));
  };

  const handleAutoSuggestUsername = async () => {
    const baseName = name.trim() || 'mitra';
    setUsernameChecking(true);
    try {
      const res = await checkUsernameAvailability(baseName, name.trim());
      if (res.suggestions && res.suggestions.length > 0) {
        setSuggestions(res.suggestions);
      }
    } catch {
      toast.error(l('सुझाव प्राप्त नहीं हो सके', 'Could not fetch suggestions'));
    } finally {
      setUsernameChecking(false);
    }
  };

  const handleTriggerOtp = async () => {
    if (!isPhoneValid) {
      toast.error(l('कृपया मान्य 10-अंकीय मोबाइल नंबर दर्ज करें।', 'Please enter a valid 10-digit mobile number.'));
      return;
    }
    setSendingOtp(true);
    setDevOtpHint('');
    try {
      const res = await sendOtp(phone.trim(), 'register');
      toast.success(res.message || l('OTP भेज दिया गया है!', 'OTP sent successfully!'));
      setOtpTarget(phone.trim());
      setShowOtpBox(true);
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setOtpCode(res.dev_otp);
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('OTP भेजने में त्रुटि हुई।', 'Failed to send OTP.'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      toast.error(l('कृपया 6-अंकीय OTP दर्ज करें।', 'Please enter 6-digit OTP code.'));
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await verifyOtp(otpTarget, otpCode.trim(), 'register');
      toast.success(res.message || l('मोबाइल नंबर सत्यापित हुआ!', 'Mobile number verified!'));
      setPhoneVerified(true);
      setShowOtpBox(false);
      setOtpCode('');
      setDevOtpHint('');
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('गलत या समाप्त OTP कोड।', 'Invalid or expired OTP code.'));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleNextStep = (e) => {
    e.preventDefault();
    if (currentStep === 1) {
      if (!name.trim()) {
        toast.error(l('कृपया अपना पूरा नाम दर्ज करें।', 'Please enter your full name.'));
        return;
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      if (!isPhoneValid) {
        toast.error(l('कृपया मान्य 10-अंकीय मोबाइल नंबर दर्ज करें।', 'Please enter a valid 10-digit mobile number.'));
        return;
      }
      if (!isEmailValid) {
        toast.error(l('कृपया सही ईमेल पता दर्ज करें।', 'Please enter a valid email address.'));
        return;
      }
      setCurrentStep(3);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error(l('कृपया अपना पूरा नाम दर्ज करें।', 'Please enter your full name.'));
      return;
    }
    if (!isPhoneValid) {
      toast.error(l('कृपया मान्य 10-अंकीय मोबाइल नंबर दर्ज करें।', 'Please enter a valid 10-digit mobile number.'));
      return;
    }
    if (username.trim() && usernameAvailable === false) {
      toast.error(l('यह उपयोगकर्ता नाम पहले से उपयोग में है।', 'This username is already taken.'));
      return;
    }
    if (!password.trim() || password.length < 6) {
      toast.error(l('पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'Password must be at least 6 characters.'));
      return;
    }

    setLoading(true);
    try {
      const user = await register({
        name: name.trim(),
        phone: phone.trim(),
        password,
        role,
        username: username.trim() || undefined,
        email: email.trim() || undefined,
        village: village.trim(),
      });
      toast.success(l(`स्वागत है, ${user.name}! आपका संजीवनी खाता तैयार है।`, `Welcome, ${user.name}! Your account is ready.`));
      navigate(user.role === 'asha' ? '/asha' : '/mitra', { replace: true });
    } catch (err) {
      const msg = err?.response?.data?.detail || l('पंजीकरण विफल रहा। कृपया पुनः प्रयास करें।', 'Registration failed. Please try again.');
      toast.error(typeof msg === 'string' ? msg : l('पंजीकरण में त्रुटि हुई।', 'Error during registration'));
    } finally {
      setLoading(false);
    }
  };

  const progressPct = currentStep === 1 ? 33 : currentStep === 2 ? 66 : 100;

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-mist bg-topo-pattern text-primary flex items-center justify-center px-4 py-8 sm:py-12">
      <motion.div
        variants={pageTransition}
        initial={reducedMotion ? false : 'initial'}
        animate="animate"
        className="w-full max-w-xl clean-card p-6 sm:p-8 lg:p-10 shadow-elevated space-y-6"
      >
        {/* Header & Step Progress */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{l('नया संजीवनी खाता', 'New Sanjeevani Account')}</span>
            </span>
            <span className="text-xs font-mono font-bold text-muted">
              {l(`चरण ${toEnglishDigits(currentStep)} / 3`, `Step ${currentStep} / 3`)}
            </span>
          </div>

          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-primary">
            {l('पंजीकरण करें (Create Account)', 'Create Your Care Account')}
          </h1>

          {/* Stepper Bar */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-3 text-xs font-semibold">
              <span className={currentStep >= 1 ? 'text-forest dark:text-sage font-bold' : 'text-muted'}>
                1. {l('भूमिका व नाम', 'Role & Name')}
              </span>
              <span className={`text-center ${currentStep >= 2 ? 'text-forest dark:text-sage font-bold' : 'text-muted'}`}>
                2. {l('संपर्क विवरण', 'Contact')}
              </span>
              <span className={`text-right ${currentStep >= 3 ? 'text-forest dark:text-sage font-bold' : 'text-muted'}`}>
                3. {l('खाता सुरक्षा', 'Security')}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-secondary overflow-hidden border border-border-subtle">
              <div
                className="h-full bg-forest rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* ── STEP 1: ROLE & NAME ── */}
        {currentStep === 1 && (
          <form onSubmit={handleNextStep} className="space-y-5">
            <div className="space-y-2">
              <label className="text-xs sm:text-sm font-semibold text-primary block">
                {l('आपकी भूमिका चुनें', 'Select Your Portal Role')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'patient',
                    title: l('नागरिक / परिवार (Mitra)', 'Citizen / Family'),
                    desc: l('परामर्श, स्क्रीनिंग व वेलनेस', 'Consult, screen & track family care'),
                    icon: Heart,
                  },
                  {
                    id: 'asha',
                    title: l('आशा कार्यकर्ता (ASHA)', 'ASHA Field Worker'),
                    desc: l('ग्रामीण सर्वे व ऑफलाइन सिंक', 'Village registry & offline sync'),
                    icon: UserCheck,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 min-h-[76px] ${
                        active
                          ? 'border-forest bg-sage-wash ring-2 ring-forest/20'
                          : 'border-border-subtle bg-surface hover:border-border-strong'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${active ? 'bg-forest text-white' : 'bg-surface-secondary text-muted'}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-primary">{opt.title}</p>
                        <p className="text-xs text-secondary mt-0.5">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <Input
              label={l('पूरा नाम (Full Name)', 'Full Name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={l('उदा. कमला देवी या रमेश रावत', 'e.g. Kamla Devi or Ramesh Rawat')}
              leftIcon={User}
              required
            />

            <Button type="submit" variant="primary" size="lg" rightIcon={ArrowRight} className="w-full">
              {l('आगे बढ़ें (Next Step)', 'Continue to Contact Details')}
            </Button>
          </form>
        )}

        {/* ── STEP 2: CONTACT, LOCATION & OTP ── */}
        {currentStep === 2 && (
          <form onSubmit={handleNextStep} className="space-y-4">
            <div className="space-y-2">
              <Input
                label={l('10-अंकीय मोबाइल नंबर', '10-Digit Mobile Number')}
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={handlePhoneChange}
                placeholder="9876543210"
                leftIcon={Phone}
                required
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                {phoneVerified ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-tier-green-text bg-tier-green-bg px-3 py-1 rounded-full border border-tier-green-border">
                    <Check className="w-3.5 h-3.5" />
                    <span>{l('मोबाइल नंबर सत्यापित', 'Phone Verified')}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleTriggerOtp}
                    disabled={!isPhoneValid || sendingOtp}
                    className="text-xs font-bold text-forest dark:text-sage hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {sendingOtp ? l('OTP भेजा जा रहा है...', 'Sending OTP...') : l('OTP से नंबर सत्यापित करें (वैकल्पिक)', 'Verify Number via OTP (Optional)')}
                  </button>
                )}
              </div>

              {showOtpBox && !phoneVerified && (
                <div className="p-4 rounded-2xl bg-sage-wash border border-forest/20 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-primary">
                    <span>{l('6-अंकीय OTP दर्ज करें', 'Enter 6-Digit Verification OTP')}</span>
                    {devOtpHint && <span className="font-mono text-forest dark:text-sage">Dev OTP: {devOtpHint}</span>}
                  </div>
                  <OTPInput value={otpCode} onChange={setOtpCode} length={6} />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={verifyingOtp}
                    onClick={handleVerifyOtp}
                    className="w-full"
                  >
                    {l('OTP सत्यापित करें', 'Verify OTP')}
                  </Button>
                </div>
              )}
            </div>

            <Input
              label={l('ईमेल (वैकल्पिक)', 'Email Address (Optional)')}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              leftIcon={Mail}
              error={email && !isEmailValid ? l('सही ईमेल प्रारूप लिखें', 'Invalid email format') : ''}
            />

            <Input
              label={l('गांव / ब्लॉक व जिला', 'Village / Town & District')}
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder="Gopeshwar, Chamoli"
              leftIcon={MapPin}
            />

            <div className="flex items-center gap-3 pt-2">
              <Button type="button" variant="secondary" leftIcon={ArrowLeft} onClick={() => setCurrentStep(1)} className="min-h-[48px]">
                {l('पीछे', 'Back')}
              </Button>
              <Button type="submit" variant="primary" size="lg" rightIcon={ArrowRight} className="flex-1">
                {l('खाता सुरक्षा पर जाएं', 'Continue to Security')}
              </Button>
            </div>
          </form>
        )}

        {/* ── STEP 3: USERNAME & PASSWORD ── */}
        {currentStep === 3 && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="reg-username" className="text-xs sm:text-sm font-semibold text-primary">
                  {l('उपयोगकर्ता नाम (Username - वैकल्पिक)', 'Username (Optional)')}
                </label>
                <button
                  type="button"
                  onClick={handleAutoSuggestUsername}
                  className="text-xs font-bold bg-sage-wash text-forest dark:text-sage border border-forest/20 hover:opacity-90 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer min-h-[32px]"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>{l('सुझाव देखें', 'Suggest')}</span>
                </button>
              </div>

              <Input
                id="reg-username"
                value={username}
                onChange={handleUsernameChange}
                placeholder="kamla_chamoli"
                leftIcon={User}
              />

              {username.length >= 3 && (
                <p className={`text-xs font-semibold flex items-center gap-1 ${usernameAvailable === false ? 'text-tier-red-text' : 'text-tier-green-text'}`}>
                  {usernameChecking ? (
                    l('उपलब्धता जांची जा रही है...', 'Checking availability...')
                  ) : usernameAvailable === false ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>{l('यह नाम पहले से लिया गया है', 'Username already taken')}</span>
                    </>
                  ) : usernameAvailable === true ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{l('उपलब्ध है', 'Available')}</span>
                    </>
                  ) : null}
                </p>
              )}

              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      className="text-xs font-mono px-2.5 py-1 rounded-lg bg-surface-secondary border border-border-subtle hover:border-forest cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="relative">
                <Input
                  label={l('पासवर्ड (कम से कम 6 अक्षर)', 'Password (min 6 characters)')}
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  leftIcon={Lock}
                  className="pr-12"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute right-2 top-[34px] min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-muted hover:text-primary cursor-pointer"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Password Strength Meter */}
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={`h-1.5 rounded-full transition-colors ${
                      passwordScore >= level
                        ? passwordScore === 1
                          ? 'bg-[#B42824]'
                          : passwordScore === 2
                          ? 'bg-[#C97A24]'
                          : 'bg-[#1E6B47]'
                        : 'bg-surface-secondary'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Button type="button" variant="secondary" leftIcon={ArrowLeft} onClick={() => setCurrentStep(2)} className="min-h-[48px]">
                {l('पीछे', 'Back')}
              </Button>
              <Button type="submit" variant="primary" size="lg" isLoading={loading} rightIcon={ShieldCheck} className="flex-1">
                {l('पंजीकरण पूर्ण करें', 'Complete Registration')}
              </Button>
            </div>
          </form>
        )}

        <div className="pt-4 border-t border-border-subtle text-center text-xs sm:text-sm text-secondary">
          {l('पहले से खाता है?', 'Already registered?')}{' '}
          <Link to="/login" className="font-bold text-forest dark:text-sage hover:underline">
            {l('लॉगिन करें', 'Sign In')}
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
