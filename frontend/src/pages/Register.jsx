import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { checkUsernameAvailability, sendOtp, verifyOtp, fetchOtpCapabilities } from '../api/authClient';
import { getOtpChannelLabel } from '../lib/otpHelpers';
import {
  User, Phone, Mail, MapPin, Lock, Eye, EyeOff, ArrowRight, ArrowLeft,
  ShieldCheck, UserCheck, Heart, Sparkles, Check, X, Wand2, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '../design-system/primitives/Button';
import Input from '../design-system/primitives/Input';
import OTPInput from '../design-system/primitives/OTPInput';
import CaptchaWidget from '../components/CaptchaWidget';
import GoogleSignInButton from '../components/GoogleSignInButton';
import GuestAccessNotice from '../components/GuestAccessNotice';
import { pageTransition } from '../design-system/motion';

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { l, toEnglishDigits } = useLanguage();
  const { reducedMotion } = useTheme();

  const [currentStep, setCurrentStep] = useState(1); // 1: Role & Name, 2: Contact & Free OTP, 3: Account Security
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const registerSchema = useMemo(
    () =>
      z
        .object({
          name: z
            .string()
            .trim()
            .min(2, l('कृपया अपना पूरा नाम दर्ज करें (कम से कम 2 अक्षर)।', 'Please enter your full name (at least 2 characters).')),
          phone: z
            .string()
            .trim()
            .regex(/^[6-9]\d{9}$/, l('कृपया मान्य 10-अंकीय मोबाइल नंबर दर्ज करें (6-9 से शुरू)।', 'Enter a valid 10-digit Indian mobile number starting with 6-9.')),
          email: z
            .string()
            .trim()
            .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), l('कृपया सही ईमेल पता दर्ज करें।', 'Invalid email format')),
          village: z.string().trim().optional(),
          username: z.string().trim().optional(),
          password: z
            .string()
            .min(6, l('पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'Password must be at least 6 characters.')),
          confirmPassword: z.string().optional(),
        })
        .refine((vals) => !vals.confirmPassword || vals.password === vals.confirmPassword, {
          message: l('दोनों पासवर्ड मेल नहीं खा रहे हैं।', 'Passwords do not match.'),
          path: ['confirmPassword'],
        }),
    [l]
  );

  const {
    register: registerField,
    handleSubmit: handleRhfSubmit,
    watch,
    setValue,
    trigger,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      village: 'Gopeshwar, Chamoli',
      username: '',
      password: '',
      confirmPassword: '',
    },
  });

  const name = watch('name') || '';
  const phone = watch('phone') || '';
  const email = watch('email') || '';
  const village = watch('village') || '';
  const username = watch('username') || '';
  const password = watch('password') || '';
  const confirmPassword = watch('confirmPassword') || '';

  // Username availability
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const debounceTimerRef = useRef(null);

  // Free OTP verification (supports Email via Gmail SMTP or Mobile via ntfy/Telegram/Dev)
  const [otpChannelMode, setOtpChannelMode] = useState('email'); // 'email' | 'sms'
  const [showOtpBox, setShowOtpBox] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpTarget, setOtpTarget] = useState('');
  const [verifiedContact, setVerifiedContact] = useState(''); // stores verified email or phone
  const [otpDeliveryMeta, setOtpDeliveryMeta] = useState(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpCaps, setOtpCaps] = useState(null);
  const [captchaState, setCaptchaState] = useState({ captchaId: '', captchaAnswer: '' });
  const [captchaError, setCaptchaError] = useState('');
  const [captchaRefresh, setCaptchaRefresh] = useState(0);

  const isPhoneValid = /^[6-9]\d{9}$/.test(phone.trim());
  const isEmailPresent = Boolean(email.trim());
  const isEmailFormatValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isEmailValidOrEmpty = !isEmailPresent || isEmailFormatValid;

  useEffect(() => {
    fetchOtpCapabilities()
      .then((caps) => setOtpCaps(caps))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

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
    setValue('phone', digitsOnly, { shouldValidate: true, shouldTouch: true });
    if (verifiedContact === phone.trim()) setVerifiedContact('');
  };

  const handleEmailChange = (e) => {
    const nextEmail = e.target.value;
    setValue('email', nextEmail, { shouldValidate: true, shouldTouch: true });
    if (verifiedContact === email.trim().toLowerCase()) setVerifiedContact('');
  };

  const handleUsernameChange = (e) => {
    const sanitized = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    setValue('username', sanitized, { shouldValidate: true });
  };

  const handleSelectSuggestion = (sugg) => {
    setValue('username', sugg, { shouldValidate: true });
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

  const handleTriggerOtp = async (modeOverride = null) => {
    const activeMode = modeOverride || otpChannelMode;
    setOtpChannelMode(activeMode);

    let targetToSend = '';
    if (activeMode === 'email') {
      if (!isEmailPresent || !isEmailFormatValid) {
        toast.error(l('ईमेल OTP के लिए कृपया अपना मान्य Gmail / Email पता लिखें।', 'Please enter a valid Email/Gmail address for free Email OTP.'));
        return;
      }
      targetToSend = email.trim().toLowerCase();
    } else {
      if (!isPhoneValid) {
        toast.error(l('कृपया 6-9 से शुरू होने वाला मान्य 10-अंकीय मोबाइल नंबर लिखें।', 'Please enter a valid 10-digit Indian mobile number starting with 6-9.'));
        return;
      }
      targetToSend = phone.trim();
    }

    setSendingOtp(true);
    setDevOtpHint('');
    try {
      const res = await sendOtp(targetToSend, 'register');
      toast.success(res.message || l('OTP भेज दिया गया है!', 'OTP sent successfully!'));
      setOtpTarget(targetToSend);
      setOtpDeliveryMeta({
        channel: res.delivery_channel,
        maskedTarget: res.masked_target || targetToSend,
      });
      setShowOtpBox(true);
      setResendCooldown(30);
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setOtpCode(res.dev_otp);
      } else {
        setOtpCode('');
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
      toast.success(res.message || l('संपर्क सफलतापूर्वक सत्यापित हुआ!', 'Contact verified successfully!'));
      setVerifiedContact(otpTarget);
      setShowOtpBox(false);
      setOtpCode('');
      setDevOtpHint('');
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('गलत या समाप्त OTP कोड।', 'Invalid or expired OTP code.'));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleNextStep = async (e) => {
    e.preventDefault();
    if (currentStep === 1) {
      const ok = await trigger(['name']);
      if (!ok) {
        toast.error(l('कृपया अपना पूरा नाम दर्ज करें (कम से कम 2 अक्षर)।', 'Please enter your full name (at least 2 characters).'));
        return;
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      const ok = await trigger(['phone', 'email']);
      if (!ok) {
        toast.error(l('कृपया सही मोबाइल नंबर व ईमेल जांचें।', 'Please check your mobile number and email format.'));
        return;
      }
      setCurrentStep(3);
    }
  };

  const onValidSubmit = async (values) => {
    if (values.username?.trim() && usernameAvailable === false) {
      toast.error(l('यह उपयोगकर्ता नाम पहले से उपयोग में है।', 'This username is already taken.'));
      return;
    }
    if (!captchaState.captchaAnswer?.trim()) {
      const msg = l('कृपया CAPTCHA गणित प्रश्न का उत्तर दर्ज करें।', 'Please solve the CAPTCHA security check.');
      setCaptchaError(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    try {
      const user = await register({
        name: values.name.trim(),
        phone: values.phone.trim(),
        password: values.password,
        role: 'patient',
        username: values.username?.trim() || undefined,
        email: values.email?.trim().toLowerCase() || undefined,
        village: (values.village || '').trim(),
        captcha_id: captchaState.captchaId,
        captcha_answer: captchaState.captchaAnswer,
      });
      toast.success(l(`स्वागत है, ${user.name}! आपका संजीवनी खाता तैयार है।`, `Welcome, ${user.name}! Your account is ready.`));
      navigate(user.role === 'asha' ? '/asha' : '/mitra', { replace: true });
    } catch (err) {
      setCaptchaRefresh((n) => n + 1);
      const msg = err?.response?.data?.detail || l('पंजीकरण विफल रहा। कृपया पुनः प्रयास करें।', 'Registration failed. Please try again.');
      toast.error(typeof msg === 'string' ? msg : l('पंजीकरण में त्रुटि हुई।', 'Error during registration'));
    } finally {
      setLoading(false);
    }
  };

  const progressPct = currentStep === 1 ? 33 : currentStep === 2 ? 66 : 100;
  const isContactVerified = Boolean(verifiedContact);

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
                2. {l('संपर्क व OTP', 'Contact & OTP')}
              </span>
              <span className={`text-right ${currentStep >= 3 ? 'text-forest dark:text-sage font-bold' : 'text-muted'}`}>
                3. {l('पासवर्ड सुरक्षा', 'Security')}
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
            <GoogleSignInButton mode="signup" />

            <div className="relative flex items-center justify-center">
              <div className="border-t border-border-subtle w-full" />
              <span className="bg-surface px-3 text-xs font-bold uppercase tracking-wider text-muted whitespace-nowrap">
                {l('अथवा विवरण भरें', 'OR SIGN UP MANUALLY')}
              </span>
              <div className="border-t border-border-subtle w-full" />
            </div>
            <div className="space-y-2">
              <label className="text-xs sm:text-sm font-semibold text-primary block">
                {l('खाता प्रकार (Account Type)', 'Account Portal Type')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl border border-forest bg-sage-wash ring-2 ring-forest/20 flex items-start gap-3 min-h-[76px]">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-forest text-white">
                    <Heart className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-primary">
                      {l('नागरिक / परिवार (Mitra)', 'Citizen / Family (Mitra)')}
                    </p>
                    <p className="text-xs text-secondary mt-0.5">
                      {l('स्वयं पंजीकरण उपलब्ध • निःशुल्क OTP व परामर्श', 'Instant self-signup • Free OTP login & care')}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-border-subtle bg-surface-secondary/60 flex items-start gap-3 min-h-[76px]">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-surface text-muted border border-border-subtle">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-primary">
                      {l('आशा / प्रशासन पोर्टल', 'ASHA / CMO Portal')}
                    </p>
                    <p className="text-xs text-secondary mt-0.5">
                      {l('प्रशासक द्वारा प्रदत्त •', 'Admin-provisioned •')}{' '}
                      <Link to="/login" className="text-forest dark:text-sage font-bold hover:underline">
                        {l('साइन इन करें', 'Sign In')}
                      </Link>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <Input
              label={l('पूरा नाम (Full Name)', 'Full Name')}
              placeholder={l('उदा. कमला देवी या रमेश रावत', 'e.g. Kamla Devi or Ramesh Rawat')}
              leftIcon={User}
              error={errors.name?.message || ''}
              required
              {...registerField('name')}
            />

            <Button type="submit" variant="primary" size="lg" rightIcon={ArrowRight} className="w-full">
              {l('आगे बढ़ें (Next Step)', 'Continue to Contact & OTP')}
            </Button>
          </form>
        )}

        {/* ── STEP 2: CONTACT, LOCATION & FREE OTP ── */}
        {currentStep === 2 && (
          <form onSubmit={handleNextStep} className="space-y-4">
            <Input
              label={l('10-अंकीय मोबाइल नंबर', '10-Digit Mobile Number')}
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={handlePhoneChange}
              placeholder="9876543210"
              leftIcon={Phone}
              error={phone && !isPhoneValid ? l('6-9 से शुरू होने वाला 10 अंकों का नंबर लिखें', 'Enter a valid 10-digit Indian mobile number') : ''}
              required
            />

            <Input
              label={l('ईमेल / Gmail पता (निःशुल्क OTP लॉगिन व रिकवरी हेतु अनुशंसित)', 'Email / Gmail (Recommended for Free OTP Login & Reset)')}
              type="email"
              value={email}
              onChange={handleEmailChange}
              placeholder="name@gmail.com"
              leftIcon={Mail}
              error={email && !isEmailFormatValid ? l('सही ईमेल प्रारूप लिखें', 'Invalid email format') : ''}
            />

            {/* Free OTP Verification Controls */}
            <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-forest dark:text-sage" />
                  {l('निःशुल्क OTP सत्यापन (वैकल्पिक)', 'Free Contact OTP Verification')}
                </span>
                {isContactVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-tier-green-text bg-tier-green-bg px-2.5 py-1 rounded-full border border-tier-green-border">
                    <Check className="w-3.5 h-3.5" />
                    <span>{l('सत्यापित:', 'Verified:')} {verifiedContact}</span>
                  </span>
                )}
              </div>

              {!isContactVerified && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!isEmailPresent || !isEmailFormatValid || sendingOtp || (resendCooldown > 0 && otpChannelMode === 'email')}
                    onClick={() => handleTriggerOtp('email')}
                    leftIcon={Mail}
                  >
                    {sendingOtp && otpChannelMode === 'email'
                      ? l('ईमेल OTP भेजा जा रहा है...', 'Sending Email OTP...')
                      : l('Gmail/Email पर निःशुल्क OTP पाएं', 'Verify Email via Free OTP')}
                  </Button>

                  {(otpCaps?.mobile_push_ready || otpCaps?.channels?.dev_sandbox) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!isPhoneValid || sendingOtp || (resendCooldown > 0 && otpChannelMode === 'sms')}
                      onClick={() => handleTriggerOtp('sms')}
                      leftIcon={Phone}
                    >
                      {sendingOtp && otpChannelMode === 'sms'
                        ? l('भेजा जा रहा है...', 'Sending...')
                        : l('मोबाइल पुश OTP भेजें', 'Verify Phone OTP')}
                    </Button>
                  )}
                </div>
              )}

              {showOtpBox && !isContactVerified && (
                <div className="p-4 rounded-2xl bg-sage-wash border border-forest/20 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-primary">
                      {l('6-अंकीय OTP दर्ज करें', 'Enter 6-Digit Verification OTP')}
                    </span>
                    {otpDeliveryMeta && (
                      <span className="text-secondary">
                        {getOtpChannelLabel(otpDeliveryMeta.channel, l)}
                      </span>
                    )}
                  </div>

                  {devOtpHint && (
                    <div className="p-2 rounded-lg bg-tier-green-bg border border-tier-green-border text-tier-green-text text-xs font-mono font-bold text-center">
                      Dev OTP: {devOtpHint}
                    </div>
                  )}

                  <OTPInput value={otpCode} onChange={setOtpCode} length={6} />

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || sendingOtp}
                      onClick={() => handleTriggerOtp(otpChannelMode)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-forest dark:text-sage hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {resendCooldown > 0
                        ? l(`${resendCooldown}s में पुनः भेजें`, `Resend in ${resendCooldown}s`)
                        : l('पुनः भेजें', 'Resend OTP')}
                    </button>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={verifyingOtp}
                      onClick={handleVerifyOtp}
                    >
                      {l('OTP सत्यापित करें', 'Verify OTP')}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <Input
              label={l('गांव / ब्लॉक व जिला', 'Village / Town & District')}
              placeholder="Gopeshwar, Chamoli"
              leftIcon={MapPin}
              {...registerField('village')}
            />

            <div className="flex items-center gap-3 pt-2">
              <Button type="button" variant="secondary" leftIcon={ArrowLeft} onClick={() => setCurrentStep(1)} className="min-h-[48px]">
                {l('पीछे', 'Back')}
              </Button>
              <Button type="submit" variant="primary" size="lg" rightIcon={ArrowRight} className="flex-1">
                {l('पासवर्ड व सुरक्षा पर जाएं', 'Continue to Security')}
              </Button>
            </div>
          </form>
        )}

        {/* ── STEP 3: USERNAME & PASSWORD ── */}
        {currentStep === 3 && (
          <form onSubmit={handleRhfSubmit(onValidSubmit)} className="space-y-4" noValidate>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="reg-username" className="text-xs sm:text-sm font-semibold text-primary">
                  {l('उपयोगकर्ता नाम (Username - वैकल्पिक)', 'Username (Optional)')}
                </label>
                <button
                  type="button"
                  onClick={handleAutoSuggestUsername}
                  className="min-h-[44px] text-xs font-bold bg-sage-wash text-forest dark:text-sage border border-forest/20 hover:opacity-90 px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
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
                  label={l('पासवर्ड सेट करें (कम से कम 6 अक्षर)', 'Set Password (min 6 characters)')}
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  leftIcon={Lock}
                  error={errors.password?.message || ''}
                  className="pr-12"
                  required
                  {...registerField('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute right-1 top-[32px] min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-muted hover:text-primary cursor-pointer"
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

            <Input
              label={l('पासवर्ड की पुष्टि करें', 'Confirm Password')}
              type={showPass ? 'text' : 'password'}
              placeholder="••••••••"
              leftIcon={Lock}
              error={errors.confirmPassword?.message || (confirmPassword && password !== confirmPassword ? l('पासवर्ड मेल नहीं खा रहे', 'Passwords do not match') : '')}
              required
              {...registerField('confirmPassword')}
            />

            <CaptchaWidget
              inputId="register-captcha-input"
              value={captchaState}
              onChange={(val) => {
                setCaptchaState(val);
                setCaptchaError('');
              }}
              refreshTrigger={captchaRefresh}
              error={captchaError}
            />

            <div className="flex items-center gap-3 pt-2">
              <Button type="button" variant="secondary" leftIcon={ArrowLeft} onClick={() => setCurrentStep(2)} className="min-h-[48px]">
                {l('पीछे', 'Back')}
              </Button>
              <Button type="submit" variant="primary" size="lg" isLoading={loading} rightIcon={ShieldCheck} className="flex-1">
                {l('खाता बनाएं (Create Account)', 'Complete Registration')}
              </Button>
            </div>
          </form>
        )}

        <GuestAccessNotice compact />

        <div className="pt-4 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm text-secondary">
          <span>
            {l('पहले से खाता है?', 'Already registered?')}{' '}
            <Link to="/login" className="min-h-[44px] inline-flex items-center font-bold text-forest dark:text-sage hover:underline">
              {l('लॉगिन करें', 'Sign In')}
            </Link>
          </span>
          <Link to="/mitra/chat" className="min-h-[44px] inline-flex items-center text-xs font-semibold text-muted hover:text-primary underline">
            {l('बिना लॉगिन अतिथि परामर्श देखें', 'Continue as Guest')}
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
