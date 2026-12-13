import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Mic, MessageSquare, Eye, Sparkles, HeartHandshake, ShieldCheck,
  PhoneCall, ArrowRight, WifiOff, Users, Stethoscope, Activity,
  CheckCircle2, AlertTriangle, AlertCircle, Film, Wind
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useEmergency } from '../context/EmergencyContext';
import PageVoiceGuide from '../components/PageVoiceGuide';
import VideoGuidePlayer from '../components/VideoGuidePlayer';
import { HimalayanHeroIllustration } from '../components/visuals/HimalayanVisuals';
import { slideUp, staggerContainer, staggerItem, VIEWPORT_ONCE } from '../design-system/motion';

/**
 * Home — Editorial Himalayan Healthcare Landing Experience.
 * Clear information hierarchy: Immediate consultation & voice entry,
 * visual triage explanation, core platform modules, and offline/emergency readiness.
 */
export default function Home() {
  const { isAuthenticated, isAdmin, isAsha } = useAuth();
  const { l, toEnglishDigits } = useLanguage();
  const { reducedMotion } = useTheme();
  const { openEmergencyModal } = useEmergency();
  const [activeTriageTier, setActiveTriageTier] = useState('green');
  const [heroMediaMode, setHeroMediaMode] = useState('video');
  const [activeGuideId, setActiveGuideId] = useState('overview');

  const VIDEO_GUIDES = [
    {
      id: 'overview',
      icon: Film,
      duration: '12s',
      tabLabel: l('मंच परिचय', 'Platform Overview'),
      badge: l('पूर्ण परिचय • 12s', 'Platform Tour • 12s'),
      title: l('संजीवनी 2.0 कैसे काम करती है', 'How Sanjeevani 2.0 Guides You End-to-End'),
      subtitle: l(
        'आवाज़ से लक्षण जांच, आयुर्-विज़न स्क्रीनिंग, सुरक्षा ट्राइएज और 4-2-4-2 श्वास साधना की त्वरित झलक।',
        'A 12-second tour from voice-first symptom triage to Ayur-Vision screening and guided breathwork.'
      ),
      src: '/videos/sanjeevani-overview.mp4',
      poster: '/videos/sanjeevani-overview-poster.jpg',
      route: '/voice',
      ctaLabel: l('लाइव वॉयस शुरू करें', 'Start Live Voice Consult'),
      highlights: [
        l('हिंदी, गढ़वाली और अंग्रेजी में बिना टाइप किए परामर्श', 'Speak naturally in Hindi, Garhwali, or English with zero typing'),
        l('RED / AMBER / GREEN क्लिनिकल ट्राइएज सुरक्षा कार्ड', 'Clear RED / AMBER / GREEN triage guidance built with safety first'),
        l('कम नेटवर्क और ऑफलाइन-प्रथम ग्रामीण उपयोग के लिए अनुकूलित', 'Lightweight offline-ready architecture tailored for Himalayan hills'),
      ],
    },
    {
      id: 'voice',
      icon: Mic,
      duration: '9s',
      tabLabel: l('वॉयस परामर्श गाइड', 'Voice Consultation'),
      badge: l('कैसे बोलें • 9s', 'Voice Guide • 9s'),
      title: l('माइक दबाकर 3 आसान चरणों में सलाह पाएं', 'Tap Mic & Get Guided Triage in 3 Simple Steps'),
      subtitle: l(
        'डॉ. संजीवनी को अपनी भाषा में लक्षण बताएं और तुरंत सुरक्षित घरेलू उपाय व रेफरल सार प्राप्त करें।',
        'Describe how you feel naturally, answer quick follow-ups, and receive tailored home care or referral alerts.'
      ),
      src: '/videos/voice-consult-guide.mp4',
      poster: '/videos/voice-consult-guide-poster.jpg',
      route: '/consult',
      ctaLabel: l('चैट व वॉयस परामर्श खोलें', 'Open Chat & Voice Consult'),
      highlights: [
        l('1. माइक बटन दबाएं और सामान्य बोलचाल में लक्षण कहें', '1. Tap the mic and describe symptoms in everyday words'),
        l('2. छोटे फॉलो-अप सवालों का आसान जवाब दें', '2. Answer quick safety follow-ups by voice or touch'),
        l('3. तुलसी-अदरक काढ़ा, हाइड्रेशन और रेफरल अलर्ट पाएं', '3. Receive grounded Ayush home care and urgent care alerts'),
      ],
    },
    {
      id: 'screening',
      icon: Eye,
      duration: '9s',
      tabLabel: l('स्क्रीनिंग कैमरा गाइड', 'Camera Screening'),
      badge: l('सही फोटो विधि • 9s', 'Capture How-To • 9s'),
      title: l('सटीक एनीमिया, पीलिया व त्वचा जांच के लिए फोटो गाइड', 'Clean Daylight Framing for Accurate Visual Screening'),
      subtitle: l(
        'बिना चकाचौंध वाली प्राकृतिक रोशनी में अंडाकार गाइड के भीतर लक्ष्य रखकर 3 सेकंड में सुरक्षित जांच करें।',
        'Align eyelids, eyes, or skin inside the oval frame under even daylight — all processed locally for privacy.'
      ),
      src: '/videos/screening-capture-guide.mp4',
      poster: '/videos/screening-capture-guide-poster.jpg',
      route: '/screening',
      ctaLabel: l('विज़न स्क्रीनिंग आज़माएं', 'Try Vision Screening'),
      highlights: [
        l('1. सीधी धूप से बचकर शांत प्राकृतिक रोशनी चुनें', '1. Choose soft natural daylight without harsh glare'),
        l('2. कैमरे को अंडाकार फ्रेम के भीतर 3 सेकंड स्थिर रखें', '2. Center inside the oval guide and hold steady for 3 seconds'),
        l('3. पूरी तरह डिवाइस/सत्र में सुरक्षित विज़न ट्राइएज देखें', '3. Review instant color-coded risk screening and ASHA tips'),
      ],
    },
    {
      id: 'wellness',
      icon: Wind,
      duration: '12s',
      tabLabel: l('प्राणायाम व कल्याण गाइड', 'Pranayama & Wellness'),
      badge: l('4-2-4-2 श्वास चक्र • 12s', 'Breath Guide • 12s'),
      title: l('वैदिक 4-2-4-2 प्राणायाम और योग AI अभ्यास', 'Follow the Luminous 4-2-4-2 Breath Ring & Yoga AI'),
      subtitle: l(
        '4 सेकंड श्वास लें, 2 सेकंड रोकें, 4 सेकंड छोड़ें और 2 सेकंड विश्राम करें — दैनिक तनाव और सांस की फिटनेस के लिए।',
        'Inhale 4s, hold 2s, exhale 4s, rest 2s alongside real-time MediaPipe posture guidance in Wellness Studio.'
      ),
      src: '/videos/wellness-pranayama-guide.mp4',
      poster: '/videos/wellness-pranayama-guide-poster.jpg',
      route: '/wellness',
      ctaLabel: l('वेलनेस स्टूडियो खोलें', 'Launch Wellness Studio'),
      highlights: [
        l('दृश्य श्वास रिंग के साथ बिना हेडफ़ोन भी लय में अभ्यास', 'Visual breath ring makes guided pranayama effortless anywhere'),
        l('ऑन-डिवाइस MediaPipe कैमरा से योगासन मुद्रा सुधार', 'On-device MediaPipe posture tracking for safe solo yoga'),
        l('जल पिएं, जड़ी-बूटी ज्ञान और दैनिक कल्याण रिमाइंडर', 'Hydration, Himalayan herb lore, and mindful schedule reminders'),
      ],
    },
  ];

  const activeGuide = VIDEO_GUIDES.find((g) => g.id === activeGuideId) || VIDEO_GUIDES[0];

  const portalRoute = isAdmin ? '/admin' : isAsha ? '/asha' : '/mitra';

  const triagePreview = {
    red: {
      badge: l('Red — तत्काल आपातकाल', 'Red — Immediate Emergency'),
      title: l('सीने में दर्द, सांस फूलना या तेज़ रक्तस्राव', 'Chest pain, acute breathlessness or severe bleeding'),
      action: l('संजीवनी तुरंत घरेलू नुस्खे रोककर 108 एम्बुलेंस व नजदीकी CHC रेफरल सक्रिय करती है।', 'Clinical safety rules block home remedies immediately and trigger 108 ambulance dispatch & nearest CHC guidance.'),
      cardClass: 'bg-tier-red-bg border-tier-red-border text-tier-red-text',
      icon: AlertCircle,
    },
    yellow: {
      badge: l('Yellow — प्राथमिकता जांच (24 घंटे)', 'Yellow — Priority Clinic Review (24h)'),
      title: l('3 दिन से अधिक बुखार, कान दर्द या त्वचा संक्रमण', 'Persistent fever >3 days, moderate infection or ear pain'),
      action: l('पीएचसी डॉक्टर या आशा कार्यकर्ता से 24 घंटे में जांच की सलाह और सुरक्षित देखभाल निर्देश।', 'Recommends primary health centre examination within 24 hours alongside supportive precautions and QR referral.'),
      cardClass: 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text',
      icon: AlertTriangle,
    },
    green: {
      badge: l('Green — सुरक्षित घरेलू देखभाल', 'Green — Routine Home & AYUSH Care'),
      title: l('सामान्य मौसमी ज़ुकाम, हल्की खांसी या थकान', 'Seasonal mild cold, dry cough or mild digestive fatigue'),
      action: l('CCRAS-सत्यापित काढ़ा व पथ्य-अपथ्य विधि, आवाज़ में निर्देश, और 24 घंटे का रिकवरी फॉलो-अप।', 'Provides CCRAS-grounded herbal remedy steps, diet do’s/don’ts, audio guidance, and 24-hour follow-up tracking.'),
      cardClass: 'bg-tier-green-bg border-tier-green-border text-tier-green-text',
      icon: CheckCircle2,
    },
  };

  const capabilities = [
    {
      title: l('डॉ. संजीवनी AI परामर्श', 'Dr. Sanjeevani Consultation'),
      desc: l('हिंदी, गढ़वाली और अंग्रेजी में लक्षण बताएं। तीन-स्तरीय ट्राइएज सुरक्षा और पर्चा डाउनलोड।', 'Conversational symptom intake in Hindi & English with MTS risk triage and printable PHC summary.'),
      to: '/mitra/chat',
      cta: l('परामर्श शुरू करें', 'Start Chat'),
      icon: MessageSquare,
      accent: 'bg-sage-wash text-forest dark:text-sage',
    },
    {
      title: l('लाइव आवाज़ कंसल्टेशन', 'Voice-First Care'),
      desc: l('लिखने की ज़रूरत नहीं — बड़े माइक बटन से सीधे बोलें और सरल आवाज़ में जवाब सुनें।', 'Designed for elders & low-literacy care: speak naturally and hear warm clinical guidance aloud.'),
      to: '/mitra/chat?voice=true',
      cta: l('बोलकर बात करें', 'Open Voice Room'),
      icon: Mic,
      accent: 'bg-terracotta/15 text-terracotta',
    },
    {
      title: l('आयुर्-विज़न प्राथमिक जांच', 'Ayur-Vision Screening'),
      desc: l('फ़ोन कैमरे से एनीमिया, पीलिया, मुख और त्वचा की गैर-आक्रामक जोखिम जांच व FHIR रिपोर्ट।', 'Camera-assisted conjunctiva, sclera, oral, and skin risk screening with downloadable ABDM report.'),
      to: '/mitra/screen',
      cta: l('जांच शुरू करें', 'Run Screening'),
      icon: Eye,
      accent: 'bg-info-bg text-info-text',
    },
    {
      title: l('आयोग्य वेलनेस व प्राणायाम', 'Wellness & Yoga Studio'),
      desc: l('हिमालयी प्राणायाम, दोष पहचान, मर्म बिंदु और मीडियापाइप AI योगासन सुधार।', 'Guided breathing mandala, Dosha balance, Marma points, and real-time posture coaching.'),
      to: '/mitra/wellness',
      cta: l('अभ्यास खोलें', 'Open Studio'),
      icon: Sparkles,
      accent: 'bg-tier-green-bg text-tier-green-text',
    },
    {
      title: l('संजीवनी साथी (मनो-सहायता)', 'Sanjeevani Saathi Companion'),
      desc: l('बुजुर्गों और अकेलेपन से जूझते लोगों के लिए संवेदनशील संवाद, लोक कथाएं और 14416 सहायता।', 'Warm emotional check-ins, Himalayan folk audio stories, and direct 14416 Tele-MANAS access.'),
      to: '/mitra/saathi',
      cta: l('साथी से जुड़ें', 'Talk to Saathi'),
      icon: HeartHandshake,
      accent: 'bg-tier-yellow-bg text-tier-yellow-text',
    },
    {
      title: l('आशा दीदी और ऑफलाइन सिंक', 'ASHA Field & Offline Mode'),
      desc: l('पहाड़ी गांवों में बिना नेटवर्क के भी मरीज पंजीकरण, जांच और स्वचालित बैकग्राउंड सिंक।', 'Zero-connectivity patient intake, encounter triage queue, and automatic background synchronization.'),
      to: isAsha ? '/asha' : '/login',
      cta: isAsha ? l('फील्ड पोर्टल', 'Open Field Portal') : l('आशा लॉगिन', 'ASHA Login'),
      icon: WifiOff,
      accent: 'bg-sage-wash text-forest dark:text-sage',
    },
  ];

  const activeTier = triagePreview[activeTriageTier];
  const TierIcon = activeTier.icon;

  return (
    <div className="min-h-screen bg-mist bg-topo-pattern text-primary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-12 sm:space-y-16">
        {/* Top Audio Overview Strip */}
        <PageVoiceGuide pageKey="home" />

        {/* ── HERO SECTION ── */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div
            variants={slideUp}
            initial={reducedMotion ? false : 'hidden'}
            animate="visible"
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sage-wash border border-forest/15 text-xs font-bold text-forest dark:text-sage">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{l('उत्तराखंड ग्रामीण व पहाड़ी समुदायों के लिए निर्मित', 'Clinical AI Decision Support for Himalayan Communities')}</span>
            </div>

            <h1 className="font-serif font-bold text-3xl sm:text-5xl text-primary leading-[1.12] tracking-tight">
              {l(
                'हर पहाड़ी घर तक सुरक्षित, आवाज़-आधारित स्वास्थ्य मार्गदर्शन।',
                'Calm, voice-first healthcare guidance built for every mountain home.'
              )}
            </h1>

            <p className="text-base sm:text-lg text-secondary leading-relaxed max-w-2xl">
              {l(
                'संजीवनी 2.0 लक्षणों की प्राथमिक जांच (Triage), CCRAS आयुष घरेलू देखभाल, नेत्र व त्वचा विज़न स्क्रीनिंग और आपातकालीन 108 रेफरल को सरल हिंदी व गढ़वाली आवाज़ में सुलभ बनाती है।',
                'From immediate symptom triage and CCRAS-grounded home remedies to camera-assisted anemia screening and ASHA offline coordination — accessible by voice, even on slow mountain networks.'
              )}
            </p>

            {/* Primary Dual CTAs */}
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
              <Link
                to="/mitra/chat"
                className="btn-primary min-h-[52px] px-6 py-3.5 rounded-2xl text-sm sm:text-base inline-flex items-center justify-center gap-2.5 shadow-card"
              >
                <Stethoscope className="w-5 h-5 shrink-0" />
                <span>{l('डॉ. संजीवनी से परामर्श लें', 'Consult Dr. Sanjeevani')}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>

              <Link
                to="/mitra/chat?voice=true"
                className="btn-accent min-h-[52px] px-6 py-3.5 rounded-2xl text-sm sm:text-base inline-flex items-center justify-center gap-2.5 shadow-card"
              >
                <Mic className="w-5 h-5 shrink-0" />
                <span>{l('बोलकर जांच शुरू करें', 'Start Voice Consultation')}</span>
              </Link>

              {isAuthenticated && (
                <Link
                  to={portalRoute}
                  className="btn-secondary min-h-[52px] px-5 py-3.5 rounded-2xl text-sm inline-flex items-center justify-center gap-2"
                >
                  <Activity className="w-4 h-4 text-forest dark:text-sage" />
                  <span>{l('मेरा डैशबोर्ड', 'Go to Workspace')}</span>
                </Link>
              )}
            </div>

            {/* Trust Grounding Chips (Honest capabilities, no fake metrics) */}
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-semibold text-secondary">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-border-subtle">
                <CheckCircle2 className="w-3.5 h-3.5 text-forest dark:text-sage" />
                {l('MTS क्लिनिकल सुरक्षा नियम', 'Deterministic MTS Safety Rules')}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-border-subtle">
                <WifiOff className="w-3.5 h-3.5 text-terracotta" />
                {l('ऑफ़लाइन ट्राइएज व सिंक सक्षम', 'Offline Triage & Auto-Sync')}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-border-subtle">
                <Users className="w-3.5 h-3.5 text-info" />
                {l('परिवार प्रोफ़ाइल साझाकरण', 'Shared Family Care Profiles')}
              </span>
            </div>
          </motion.div>

          {/* Editorial Video Preview / Landscape + Quick Clinical Action Card */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                  <Film className="w-3.5 h-3.5 text-terracotta" />
                  <span>{heroMediaMode === 'video' ? l('तुरंत डेमो देखें', 'Quick Platform Preview') : l('हिमालयी क्लिनिक दृश्य', 'Himalayan Clinic View')}</span>
                </span>
                <div className="inline-flex items-center rounded-xl bg-surface-subtle p-1 border border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setHeroMediaMode('video')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      heroMediaMode === 'video'
                        ? 'bg-forest text-white shadow-xs'
                        : 'text-secondary hover:text-primary'
                    }`}
                  >
                    {l('वीडियो डेमो', 'Demo Video')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroMediaMode('illustration')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      heroMediaMode === 'illustration'
                        ? 'bg-forest text-white shadow-xs'
                        : 'text-secondary hover:text-primary'
                    }`}
                  >
                    {l('चित्र', 'Artwork')}
                  </button>
                </div>
              </div>

              {heroMediaMode === 'video' ? (
                <VideoGuidePlayer
                  src="/videos/sanjeevani-overview.mp4"
                  poster="/videos/sanjeevani-overview-poster.jpg"
                  badge={l('12s झलक • Sanjeevani 2.0', '12s Tour • Sanjeevani 2.0')}
                  title={l('संजीवनी 2.0 परिचय डेमो', 'Sanjeevani 2.0 Overview Video')}
                  autoPlay
                  loop
                  muted
                  showControlsBar
                />
              ) : (
                <HimalayanHeroIllustration reducedMotion={reducedMotion} />
              )}
            </div>

            {/* Direct Emergency Strip */}
            <div className="clean-card p-4 flex items-center justify-between gap-3 border-l-4 border-l-[#B42824]">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-tier-red-text">
                  {l('आपातकाल में तुरंत संपर्क करें', '24x7 Uttarakhand Emergency')}
                </p>
                <p className="text-sm font-semibold text-primary truncate">
                  {l('सीने में दर्द, सांस कष्ट या दुर्घटना हेतु', 'Free Ambulance • Health Advice • Mental Care')}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEmergencyModal({ source: 'home_banner', reason: 'Emergency Helpline Call' })}
                  className="btn-emergency px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>{toEnglishDigits('108')}</span>
                </button>
                <a
                  href="tel:104"
                  className="btn-secondary px-3 py-2.5 rounded-xl text-xs font-bold min-h-[44px] inline-flex items-center"
                >
                  {toEnglishDigits('104')}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ── INTERACTIVE VIDEO SHOWCASE & USAGE WALKTHROUGHS ── */}
        <section id="video-walkthroughs" className="clean-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
                <Film className="w-3.5 h-3.5" />
                <span>{l('वीडियो द्वारा सरल उपयोग गाइड', 'Interactive Video Walkthroughs')}</span>
              </span>
              <h2 className="font-serif font-bold text-2xl sm:text-3xl text-primary">
                {l('संजीवनी को कार्य करते हुए देखें', 'See Sanjeevani in Action')}
              </h2>
              <p className="text-sm text-secondary max-w-2xl">
                {l(
                  'प्रत्येक मुख्य सुविधा के छोटे, कम-डेटा वीडियो गाइड — ताकि पहली बार आने वाले मरीज़ और आशा दीदी बिना किसी झिझक के हर उपकरण उपयोग कर सकें।',
                  'Short, low-bandwidth walkthrough videos for every core workflow so first-time patients, families, and ASHA workers can start within seconds.'
                )}
              </p>
            </div>
          </div>

          {/* 4-Tab Selector */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {VIDEO_GUIDES.map((guide) => {
              const GuideIcon = guide.icon;
              const isSelected = activeGuide.id === guide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  onClick={() => setActiveGuideId(guide.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 min-h-[56px] ${
                    isSelected
                      ? 'bg-forest text-white border-forest shadow-sm'
                      : 'bg-surface border-border-subtle text-primary hover:bg-surface-subtle'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isSelected ? 'bg-white/15 text-white' : 'bg-sage-wash text-forest dark:text-sage'
                  }`}>
                    <GuideIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold truncate">{guide.tabLabel}</p>
                    <p className={`text-[11px] font-medium ${isSelected ? 'text-white/80' : 'text-muted'}`}>
                      {guide.duration} {l('वीडियो गाइड', 'guide')}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Video Stage + Usage Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7">
              <VideoGuidePlayer
                key={activeGuide.id}
                src={activeGuide.src}
                poster={activeGuide.poster}
                badge={activeGuide.badge}
                title={activeGuide.title}
                subtitle={activeGuide.subtitle}
                autoPlay
                loop
                muted
                showControlsBar
              />
            </div>

            <div className="lg:col-span-5 space-y-5 p-5 rounded-2xl bg-surface-subtle border border-border-subtle">
              <div className="space-y-1.5">
                <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-terracotta">
                  {activeGuide.badge}
                </span>
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-primary leading-snug">
                  {activeGuide.title}
                </h3>
                <p className="text-sm text-secondary leading-relaxed">
                  {activeGuide.subtitle}
                </p>
              </div>

              <ul className="space-y-2.5">
                {activeGuide.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-primary">
                    <CheckCircle2 className="w-4 h-4 text-forest dark:text-sage shrink-0 mt-0.5" />
                    <span className="leading-snug">{item}</span>
                  </li>
                ))}
              </ul>

              <Link
                to={activeGuide.route}
                className="btn-primary w-full px-5 py-3.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 min-h-[48px] shadow-sm"
              >
                <span>{activeGuide.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* ── INTERACTIVE TRIAGE SAFETY EXPLAINER ── */}
        <section className="clean-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-terracotta">
                {l('सुरक्षा-प्रथम क्लिनिकल डिज़ाइन', 'Safety-First Triage Architecture')}
              </span>
              <h2 className="font-serif font-bold text-2xl sm:text-3xl text-primary">
                {l('लक्षण की गंभीरता के अनुसार सही सलाह', 'Every symptom is sorted before guidance begins')}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Triage tiers preview">
              {[
                { id: 'red', label: 'Red (SOS)' },
                { id: 'yellow', label: 'Yellow (PHC)' },
                { id: 'green', label: 'Green (Care)' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTriageTier === t.id}
                  onClick={() => setActiveTriageTier(t.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border min-h-[42px] cursor-pointer transition-colors ${activeTriageTier === t.id
                    ? 'bg-forest text-white border-forest'
                    : 'bg-surface-secondary text-secondary border-border-subtle hover:text-primary'
                    }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`p-5 sm:p-6 rounded-2xl border transition-all ${activeTier.cardClass}`}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-surface flex items-center justify-center shrink-0 border border-current/20">
                <TierIcon className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <span className="text-xs font-extrabold uppercase tracking-wider">{activeTier.badge}</span>
                <h3 className="font-serif font-bold text-lg sm:text-xl text-primary">{activeTier.title}</h3>
                <p className="text-sm text-primary/90 leading-relaxed">{activeTier.action}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── SIX CARE PILLARS GRID ── */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
                {l('संपूर्ण स्वास्थ्य सेवाएं', 'Integrated Care Ecosystem')}
              </span>
              <h2 className="font-serif font-bold text-2xl sm:text-3xl text-primary mt-1">
                {l('संजीवनी के प्रमुख स्वास्थ्य उपकरण', 'Six essential tools designed for everyday rural care')}
              </h2>
            </div>
            <Link to="/about" className="text-sm font-bold text-forest dark:text-sage hover:underline inline-flex items-center gap-1">
              <span>{l('क्लिनिकल सुरक्षा पढ़ें', 'Read clinical safety model')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <motion.div
            variants={staggerContainer}
            initial={reducedMotion ? false : 'hidden'}
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {capabilities.map((cap) => {
              const Icon = cap.icon;
              return (
                <motion.div
                  key={cap.title}
                  variants={staggerItem}
                  className="clean-card p-6 flex flex-col justify-between gap-5 hover:border-border-strong transition-all"
                >
                  <div className="space-y-3">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${cap.accent}`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="font-serif font-bold text-xl text-primary">{cap.title}</h3>
                    <p className="text-sm text-secondary leading-relaxed">{cap.desc}</p>
                  </div>

                  <Link
                    to={cap.to}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-forest dark:text-sage hover:underline pt-2 border-t border-border-subtle"
                  >
                    <span>{cap.cta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </motion.div>
              );
            })}
          </motion.div>
        </section>
      </div>
    </div>
  );
}
