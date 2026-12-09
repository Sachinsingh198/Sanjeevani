import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Mic, MessageSquare, Eye, Sparkles, HeartHandshake, ShieldCheck,
  PhoneCall, ArrowRight, WifiOff, Activity, CheckCircle2, AlertTriangle, AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useEmergency } from '../context/EmergencyContext';
import PageVoiceGuide from '../components/PageVoiceGuide';
import GuestAccessNotice from '../components/GuestAccessNotice';
import { HimalayanHeroIllustration } from '../components/visuals/HimalayanVisuals';
import { slideUp, staggerContainer, staggerItem, VIEWPORT_ONCE } from '../design-system/motion';

/**
 * Home — Calm, trustworthy Himalayan Care landing experience.
 * Above-the-fold priority: single dominant Voice-First consultation action + clear Text alternative,
 * honest clinical scope & emergency dialing info, and a focused 4-card secondary grid.
 */
export default function Home() {
  const { isAuthenticated, isAdmin, isAsha } = useAuth();
  const { l, toEnglishDigits } = useLanguage();
  const { reducedMotion, easyMode } = useTheme();
  const { openEmergencyModal } = useEmergency();
  const [activeTriageTier, setActiveTriageTier] = useState('red');

  const portalRoute = isAdmin ? '/admin' : isAsha ? '/asha' : '/mitra';

  const triagePreview = {
    red: {
      badge: l('Red — तत्काल आपातकालीन मदद', 'Red — Emergency Warning Signs'),
      title: l('सीने में दर्द, सांस फूलना, बेहोशी या तेज़ रक्तस्राव', 'Chest pain, difficulty breathing, fainting or severe bleeding'),
      action: l(
        'सुरक्षा नियम घरेलू नुस्खे तुरंत रोक देते हैं और आपसे तुरंत 108 पर कॉल करने व नज़दीकी अस्पताल जाने का आग्रह करते हैं।',
        'Safety rules block home-care suggestions immediately and prompt you to call 108 and seek emergency hospital care right away.'
      ),
      cardClass: 'bg-tier-red-bg border-tier-red-border text-tier-red-text',
      icon: AlertCircle,
    },
    yellow: {
      badge: l('Yellow — डॉक्टर से जांच (24 घंटे के भीतर)', 'Yellow — Visit Clinic Within 24h'),
      title: l('3 दिन से अधिक बुखार, कान में दर्द या बढ़ता संक्रमण', 'Fever over 3 days, ear pain or worsening infection'),
      action: l(
        'नज़दीकी PHC डॉक्टर या आशा कार्यकर्ता से 24 घंटे में प्रत्यक्ष जांच की सलाह और साथ में सुरक्षित देखभाल निर्देश।',
        'Advises in-person clinician or ASHA evaluation within 24 hours alongside cautious supportive precautions and a printable summary.'
      ),
      cardClass: 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text',
      icon: AlertTriangle,
    },
    green: {
      badge: l('Green — सामान्य शुरुआती देखभाल', 'Green — Routine Supportive Care'),
      title: l('हल्का मौसमी ज़ुकाम, साधारण खांसी या हल्की थकान', 'Mild seasonal cold, mild cough or everyday digestive discomfort'),
      action: l(
        'आसान भाषा में सुरक्षित पारंपरिक देखभाल, खान-पान निर्देश और यदि 48 घंटे में आराम न मिले तो क्लिनिक जाने की याद दिलाई जाती है।',
        'Shares plain-language traditional home care steps, diet precautions, and clear advice to see a doctor if symptoms worsen or persist.'
      ),
      cardClass: 'bg-tier-green-bg border-tier-green-border text-tier-green-text',
      icon: CheckCircle2,
    },
  };

  const secondaryFeatures = [
    {
      title: l('प्रारंभिक कैमरा जांच (Screening)', 'Preliminary Health Checks'),
      desc: l(
        'आंख या त्वचा की फोटो से प्रारंभिक संकेत समझें। यह लैब टेस्ट का विकल्प नहीं — पुष्टि के लिए PHC पर जांच कराएं।',
        'Guided photo checks for early anemia, jaundice, oral, or skin warning cues. Preliminary only — always confirm with a clinician.'
      ),
      to: '/mitra/screen',
      cta: l('जांच शुरू करें', 'Start Check'),
      icon: Eye,
      accent: 'bg-info-bg text-info-text',
    },
    {
      title: l('आरोग्य, योग व श्वास अभ्यास', 'Breathing & Wellness'),
      desc: l(
        'दैनिक श्वास अभ्यास, हल्के योगासन मार्गदर्शन और विश्राम। यह तंदुरुस्ती के लिए है, चिकित्सा उपचार के लिए नहीं।',
        'Calm guided breathing, posture cues, and daily wellbeing habits. Designed for everyday relaxation, not medical therapy.'
      ),
      to: '/mitra/wellness',
      cta: l('आरोग्य खोलें', 'Open Wellness'),
      icon: Sparkles,
      accent: 'bg-tier-green-bg text-tier-green-text',
    },
    {
      title: l('संजीवनी साथी (मन की बात)', 'Emotional Support Companion'),
      desc: l(
        'तनाव या अकेलेपन में शांत संवाद, सुकून भरी कहानियाँ और 14416 टेली-मानस हेल्पलाइन। यह चिकित्सा सलाह नहीं देता।',
        'Supportive everyday conversation, calming stories, and direct 14416 Tele-MANAS access. Non-clinical support companion.'
      ),
      to: '/mitra/saathi',
      cta: l('साथी से जुड़ें', 'Open Companion'),
      icon: HeartHandshake,
      accent: 'bg-tier-yellow-bg text-tier-yellow-text',
    },
    {
      title: isAsha
        ? l('आशा कार्यकर्ता पोर्टल', 'ASHA Worker Registry')
        : isAuthenticated
        ? l('मेरा स्वास्थ्य व परिवार रिकॉर्ड', 'My Health & Family Hub')
        : l('आशा व परिवार खाता (लॉगिन)', 'ASHA & Saved Family Portal'),
      desc: l(
        'बिना नेटवर्क के मरीज विवरण सहेजें, इंटरनेट आने पर सिंक करें और परिवार के सदस्यों के पर्चों को सुरक्षित रखें।',
        'Save offline field visits, manage family care profiles, and sync consultation summaries once connected.'
      ),
      to: isAuthenticated ? portalRoute : '/login',
      cta: isAuthenticated ? l('पोर्टल खोलें', 'Open Portal') : l('साइन इन करें', 'Sign In'),
      icon: WifiOff,
      accent: 'bg-sage-wash text-forest dark:text-sage',
    },
  ];

  const activeTier = triagePreview[activeTriageTier];
  const TierIcon = activeTier.icon;

  return (
    <div className="min-h-screen bg-mist bg-topo-pattern text-primary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-14 space-y-10 sm:space-y-14">
        {/* ── HERO SECTION: One Dominant Action First ── */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
          <motion.div
            variants={slideUp}
            initial={reducedMotion ? false : 'hidden'}
            animate="visible"
            className="lg:col-span-7 space-y-5"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sage-wash border border-forest/15 text-xs font-bold text-forest dark:text-sage">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{l('उत्तराखंड व पहाड़ी घरों के लिए सरल स्वास्थ्य सहायता', 'Supportive Healthcare Guidance for Mountain Homes')}</span>
            </div>

            <h1 className="font-serif font-bold text-3xl sm:text-5xl text-primary leading-[1.15] tracking-tight">
              {l(
                'बोलकर या लिखकर सरल भाषा में स्वास्थ्य सलाह पाएं।',
                'Calm, voice-first health guidance in plain language.'
              )}
            </h1>

            <p className="text-base sm:text-lg text-secondary leading-relaxed max-w-2xl">
              {l(
                'अपने लक्षण बताएं, शुरुआती देखभाल समझें और डॉक्टर या 108 सहायता कब लेनी है यह जानें। बिना खाता बनाए तुरंत शुरू कर सकते हैं।',
                'Describe how you feel by voice or text, review practical next steps, and know when to contact a clinic or 108 emergency services — no account needed to start.'
              )}
            </p>

            {/* Primary Action (Voice-First) + Equally Clear Text Alternative */}
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
              <Link
                to="/mitra/chat?voice=true"
                data-testid="home-primary-voice-cta"
                className="btn-accent min-h-[56px] px-6 py-3.5 rounded-2xl text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-card"
              >
                <Mic className="w-5 h-5 shrink-0" />
                <span>{l('बोलकर परामर्श शुरू करें', 'Start by Speaking (Voice Care)')}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>

              <Link
                to="/mitra/chat"
                data-testid="home-text-consult-cta"
                className="btn-secondary min-h-[56px] px-6 py-3.5 rounded-2xl text-base font-bold inline-flex items-center justify-center gap-2.5 border-2 border-forest/25"
              >
                <MessageSquare className="w-5 h-5 shrink-0 text-forest dark:text-sage" />
                <span>{l('लिखकर लक्षण बताएं', 'Type Symptoms Instead')}</span>
              </Link>

              {isAuthenticated && (
                <Link
                  to={portalRoute}
                  className="btn-ghost min-h-[48px] px-4 py-2.5 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 text-forest dark:text-sage"
                >
                  <Activity className="w-4 h-4" />
                  <span>{l('मेरा डैशबोर्ड', 'My Workspace')}</span>
                </Link>
              )}
            </div>

            {/* Audio overview + guest reassurance row (compact so CTA stays above fold on 320px/360px) */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <PageVoiceGuide pageKey="home" compact />
              <span className="text-xs font-medium text-secondary">
                {l(
                  'यह AI स्वास्थ्य सहायक है, डॉक्टर नहीं — आपातकाल में तुरंत 108 डायल करें।',
                  'AI guidance tool, not a doctor — dial 108 for emergencies.'
                )}
              </span>
            </div>
          </motion.div>

          {/* Editorial Landscape + Direct Emergency Help Card */}
          <div className="lg:col-span-5 space-y-4">
            {!easyMode && <HimalayanHeroIllustration reducedMotion={reducedMotion} />}

            <div className="clean-card p-4 flex flex-col xs:flex-row sm:items-center justify-between gap-3 border-l-4 border-l-tier-red-accent">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-wider text-tier-red-text">
                  {l('आपातकालीन सहायता (24x7)', '24x7 Emergency Helplines')}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-primary">
                  {l(
                    'सीने में दर्द, सांस कष्ट या दुर्घटना में तुरंत 108 पर कॉल करें।',
                    'For chest pain, severe breathing trouble or injury, call 108 immediately.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEmergencyModal({ source: 'home_banner', reason: 'Emergency Helpline Call' })}
                  className="btn-emergency px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 min-h-[48px] cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4 shrink-0" />
                  <span>{toEnglishDigits('108')}</span>
                </button>
                <a
                  href="tel:104"
                  className="btn-secondary px-3.5 py-2.5 rounded-xl text-xs font-bold min-h-[48px] inline-flex items-center"
                >
                  {toEnglishDigits('104')}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Clear Guest Access & Account Clarification */}
        <GuestAccessNotice />

        {/* ── SIMPLE 4-CARD SECONDARY FEATURES GRID ── */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
                {l('अन्य उपयोगी सेवाएं', 'Other Care Services')}
              </span>
              <h2 className="font-serif font-bold text-2xl sm:text-3xl text-primary mt-1">
                {l('अपनी आवश्यकता के अनुसार चुनें', 'Choose what you need right now')}
              </h2>
            </div>
            <Link to="/about" className="min-h-[44px] px-2 inline-flex items-center gap-1 text-sm font-bold text-forest dark:text-sage hover:underline">
              <span>{l('सुरक्षा व सीमाएं जानें', 'Safety & clinical scope')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <motion.div
            variants={staggerContainer}
            initial={reducedMotion ? false : 'hidden'}
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5"
          >
            {secondaryFeatures.map((cap) => {
              const Icon = cap.icon;
              return (
                <motion.div
                  key={cap.title}
                  variants={staggerItem}
                  className="clean-card p-5 flex flex-col justify-between gap-4 hover:border-border-strong transition-all"
                >
                  <div className="space-y-2.5">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${cap.accent}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-serif font-bold text-lg text-primary">{cap.title}</h3>
                    <p className="text-xs sm:text-sm text-secondary leading-relaxed">{cap.desc}</p>
                  </div>

                  <Link
                    to={cap.to}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-bold text-forest dark:text-sage hover:underline pt-2 border-t border-border-subtle"
                  >
                    <span>{cap.cta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </motion.div>
              );
            })}
          </motion.div>
        </section>

        {/* ── PLAIN-LANGUAGE SAFETY TRIAGE EXPLAINER ── */}
        {!easyMode && (
          <section className="clean-card p-5 sm:p-7 space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-terracotta">
                  {l('सुरक्षा प्राथमिकता नियम', 'Safety-First Sorting')}
                </span>
                <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary">
                  {l('लक्षण की गंभीरता के अनुसार स्पष्ट अगला कदम', 'Clear next steps based on symptom urgency')}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label={l('गंभीरता स्तर देखें', 'Urgency levels')}>
                {[
                  { id: 'red', label: l('आपातकाल (Red)', 'Urgent (Red)') },
                  { id: 'yellow', label: l('क्लिनिक सलाह (Yellow)', 'Clinic (Yellow)') },
                  { id: 'green', label: l('घरेलू देखभाल (Green)', 'Home Care (Green)') },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTriageTier === t.id}
                    onClick={() => setActiveTriageTier(t.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border min-h-[44px] cursor-pointer transition-colors ${
                      activeTriageTier === t.id
                        ? 'bg-forest text-white border-forest'
                        : 'bg-surface-secondary text-secondary border-border-subtle hover:text-primary'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={`p-4 sm:p-5 rounded-2xl border transition-all ${activeTier.cardClass}`}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-surface flex items-center justify-center shrink-0 border border-current/20">
                  <TierIcon className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-extrabold uppercase tracking-wider">{activeTier.badge}</span>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-primary">{activeTier.title}</h3>
                  <p className="text-xs sm:text-sm text-primary/90 leading-relaxed">{activeTier.action}</p>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
