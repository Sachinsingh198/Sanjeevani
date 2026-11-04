import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Mic, Eye, Heart, ShieldCheck, PhoneCall, Feather, Leaf,
  LogIn, ArrowRight, Wind, Activity, HeartHandshake, Sparkles, MessageSquare, Compass,
  HelpCircle, CheckCircle2, Shield, Languages, Stethoscope, Users
} from 'lucide-react';
import LiveVoiceRoom from '../components/LiveVoiceRoom';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MountainRidge from '../components/MountainRidge';
import OnboardingModal from '../components/OnboardingModal';

export default function Home() {
  const { isAuthenticated, user } = useAuth();
  const { l, isHindi } = useLanguage();
  const navigate = useNavigate();
  const [showLiveRoom, setShowLiveRoom] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      return !localStorage.getItem('sanjeevani_onboarding_completed');
    } catch {
      return false;
    }
  });

  const dashboardPath = user?.role === 'admin' ? '/admin' : user?.role === 'asha' ? '/asha' : '/mitra';

  const scrollToExplore = () => {
    const el = document.getElementById('explore');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-mist text-primary transition-colors duration-200 selection:bg-sage-light selection:text-sage relative overflow-hidden pb-16 safe-bottom-nav">

      {/* Live Continuous Voice Modal */}
      {showLiveRoom && <LiveVoiceRoom onClose={() => setShowLiveRoom(false)} />}

      {/* Subtle Himalayan Landscape Silhouette */}
      <div className="absolute top-16 left-0 right-0 pointer-events-none opacity-20 dark:opacity-10 z-0">
        <MountainRidge tone="pine" className="w-full h-48 object-cover" />
      </div>

      {/* ── 1. Hero Section ────────────────────────────────────────── */}
      <section className="relative px-4 sm:px-6 lg:px-8 pt-10 pb-16 md:pt-16 md:pb-24 z-10">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">

            {/* Left Column (7 cols) */}
            <div className="lg:col-span-7 text-center lg:text-left space-y-6">
              
              {/* Institutional Badge */}
              <div className="inline-flex items-center gap-2 bg-surface border border-border-subtle px-3.5 py-1.5 rounded-full text-xs font-semibold text-sage shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-sage" />
                <Leaf className="w-3.5 h-3.5 text-gold-warm" />
                <span>{l('उत्तराखंड स्वास्थ्य एवं आयुष पहल • प्रौद्योगिकी संस्थान, गोपेश्वर', 'Uttarakhand Health & AYUSH Initiative • IT Gopeshwar')}</span>
              </div>

              {/* Main Headline */}
              <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-primary leading-[1.15]">
                {l('आपका स्वास्थ्य सम्मान का पात्र है।', 'Your health deserves attention.')}{' '}
                <span className="text-sage block mt-1">
                  {l('हम सुनने के लिए यहाँ हैं।', "We're here to listen.")}
                </span>
              </h1>

              {/* Supporting Text */}
              <p className="text-base sm:text-lg text-muted max-w-xl mx-auto lg:mx-0 leading-relaxed font-sans">
                {l(
                  'हिंदी, गढ़वाली और अंग्रेज़ी में सुगम स्वास्थ्य मार्गदर्शन। स्वाभाविक रूप से बोलें, अपनी सेहत को समझें और सही अगला कदम उठाएं।',
                  'Accessible healthcare guidance in Hindi, Garhwali and English. Speak naturally, understand your health and find the right next step.'
                )}
              </p>

              {/* Action Buttons */}
              <div className="flex flex-wrap justify-center lg:justify-start items-center gap-3.5 pt-2">
                <Link
                  to={isAuthenticated ? "/mitra/chat" : "/login"}
                  className="btn-primary text-sm sm:text-base px-6 py-3.5 rounded-xl shadow-xs"
                >
                  <Stethoscope className="w-4 h-4" />
                  <span>{l('परामर्श शुरू करें', 'Start a consultation')}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <button
                  type="button"
                  onClick={scrollToExplore}
                  className="btn-secondary text-sm sm:text-base px-5 py-3.5 rounded-xl"
                >
                  <span>{l('संजीवनी को जानें', 'Explore Sanjeevani')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLiveRoom(true)}
                  className="inline-flex items-center gap-2 bg-surface-secondary hover:bg-surface border border-border-subtle text-primary font-semibold text-sm px-4 py-3.5 rounded-xl transition-all min-h-[48px]"
                  title={l('लाइव आवाज़ में बात करें', 'Talk Live in Voice')}
                >
                  <div className="flex items-center gap-0.5">
                    <span className="w-1 h-3 bg-sage rounded-full animate-pulse" />
                    <span className="w-1 h-4 bg-gold-warm rounded-full animate-pulse delay-75" />
                    <span className="w-1 h-2.5 bg-sage rounded-full animate-pulse delay-150" />
                  </div>
                  <span className="text-xs sm:text-sm">{l('🎙️ बोलकर बात करें', '🎙️ Speak to Sanjeevani')}</span>
                </button>
              </div>

              {/* Trust Metric Strip */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-border-subtle text-left max-w-lg mx-auto lg:mx-0">
                <div className="space-y-0.5">
                  <p className="font-serif font-bold text-lg sm:text-xl text-primary">3-Tier MTS</p>
                  <p className="text-xs text-muted leading-tight">{l('नैदानिक ट्रायज नियम', 'Clinical Triage Rules')}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-serif font-bold text-lg sm:text-xl text-primary">AYUSH-Ready</p>
                  <p className="text-xs text-muted leading-tight">{l('सत्यापित प्राकृतिक नुस्खे', 'Verified Home Remedies')}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-serif font-bold text-lg sm:text-xl text-primary">Edge Vision</p>
                  <p className="text-xs text-muted leading-tight">{l('नेत्र एनीमिया जांच', 'Ocular Screening')}</p>
                </div>
              </div>
            </div>

            {/* Right Column (5 cols) — Clean Interactive Triage Preview */}
            <div className="lg:col-span-5">
              <div className="bg-surface rounded-2xl p-6 sm:p-7 border border-border-subtle shadow-card space-y-4">
                
                {/* Header */}
                <div className="flex items-center justify-between pb-3.5 border-b border-border-subtle">
                  <div className="flex items-center gap-3">
                    <SanjeevaniOrb state="idle" size={30} />
                    <div>
                      <h3 className="font-serif text-sm font-bold text-primary">Dr. Sanjeevani</h3>
                      <p className="text-[11px] text-muted">AI Clinical Assistant</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold bg-sage-light text-sage px-2.5 py-0.5 rounded-full border border-sage/20 uppercase">
                    {l('सक्रिय', 'Active')}
                  </span>
                </div>

                {/* Multilingual Speech Bubble */}
                <div className="p-3.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted block">
                    {l('पहाड़ी बोली व भाषा समझ (Multilingual Intake):', 'Multilingual Speech Understanding:')}
                  </span>
                  <div className="font-sans text-xs text-primary font-medium leading-relaxed">
                    "{l('मुंड पीड़ अर छाती मा जकड़न महसूस ह्वेणी च।', 'I have a headache and feel chest congestion.')}"
                  </div>
                  <div className="text-[11px] text-sage font-semibold flex items-center gap-1 pt-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{l('गढ़वाली व हिंदी बोली का स्वतः रूपांतरण', 'Auto-normalized to clinical symptom assessment')}</span>
                  </div>
                </div>

                {/* 3 Safety Tiers Status Rows */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary border border-border-subtle text-primary">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-color-success" />
                      <span className="font-bold">{l('हरा स्तर (Green Tier)', 'Green Tier')}</span>
                    </div>
                    <span className="text-xs text-muted">{l('सत्यापित आयुष घरेलू देखभाल', 'Home AYUSH Care')}</span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary border border-border-subtle text-primary">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-color-warning" />
                      <span className="font-bold">{l('पीला स्तर (Yellow Tier)', 'Yellow Tier')}</span>
                    </div>
                    <span className="text-xs text-muted">{l('पीएचसी / टेलीकंसल्ट 104', 'PHC Teleconsult 104')}</span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-soft/30 text-rose-soft">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-soft animate-ping" />
                      <span className="font-bold">{l('लाल स्तर (Red Tier)', 'Red Tier')}</span>
                    </div>
                    <span className="text-xs font-bold">{l('1-टैप 108 एम्बुलेंस एसओएस', '1-Tap 108 Ambulance SOS')}</span>
                  </div>
                </div>

                {/* Direct Action */}
                <div className="pt-2 border-t border-border-subtle flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowLiveRoom(true)}
                    className="flex-1 btn-primary text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{l('लाइव आवाज़', 'Live Voice')}</span>
                  </button>
                  <Link
                    to={isAuthenticated ? "/mitra/chat" : "/login"}
                    className="flex-1 btn-secondary text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-sage" />
                    <span>{l('चैट ट्रायज', 'Triage Chat')}</span>
                  </Link>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── 2. Six Healthcare Pillars (Modular & Minimalist) ───────── */}
      <section id="explore" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 relative z-10 border-t border-border-subtle">
        <div className="text-center mb-12">
          <span className="text-xs font-bold uppercase tracking-wider text-sage bg-sage-light px-3 py-1 rounded-full border border-sage/20">
            {l('संजीवनी सेवाएं', 'Sanjeevani Services')}
          </span>
          <h2 className="font-serif text-2xl sm:text-4xl font-bold text-primary tracking-tight mt-3">
            {l('ग्रामीण व सुदूर क्षेत्रों के लिए समग्र स्वास्थ्य सेवाएं', 'Comprehensive Healthcare Designed for Rural Communities')}
          </h2>
          <p className="text-sm text-muted mt-2 max-w-xl mx-auto">
            {l('चिकित्सीय ट्रायज, आयुष नुस्खे, दृष्टि जांच और आत्मिक संबल — सब एक सरल इंटरफेस में।', 'Clinical triage, AYUSH home remedies, vision screening, and companion support.')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

          {/* 1. Voice-First Healthcare Assistance */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-sage">
                <Mic className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('आवाज़-प्रथम स्वास्थ्य सहायता', 'Voice-First Healthcare Assistance')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'बिना किसी जटिल टाइपिंग के स्वाभाविक रूप से बोलें। डॉ. संजीवनी आपकी बात को सुनकर शांत, स्पष्ट आवाज़ में उत्तर देती है।',
                  'Speak naturally without complex typing. Dr. Sanjeevani listens and responds in clear, calming neural speech.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setShowLiveRoom(true)}
                className="text-xs font-bold text-sage hover:underline flex items-center gap-1"
              >
                <span>{l('लाइव आवाज़ चलाएं', 'Try live voice')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 2. Multilingual Consultations */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-sage">
                <Languages className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('बहुभाषी चिकित्सीय परामर्श', 'Multilingual Consultations')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'हिंदी, गढ़वाली, कुमाऊंनी और अंग्रेज़ी में पूर्ण संवाद। क्षेत्रीय बोलियों के स्थानीय शब्दों को सही चिकित्सीय अर्थ में समझता है।',
                  'Full support for Hindi, Garhwali, Kumaoni, and English with regional dialect normalization.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/chat" : "/login"}
                className="text-xs font-bold text-sage hover:underline flex items-center gap-1"
              >
                <span>{l('परामर्श शुरू करें', 'Start consultation')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* 3. Preliminary Health Screening */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-sage">
                <Eye className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('प्राथमिक स्वास्थ्य स्क्रीनिंग', 'Preliminary Health Screening')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'स्मार्टफोन कैमरे से आंख की पलक व स्क्लेरा द्वारा गैर-आक्रामक एनीमिया व पीलिया की प्राथमिक जांच।',
                  'Non-invasive preliminary screening for conjunctival pallor (anemia) and scleral icterus (jaundice).'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/screen" : "/login"}
                className="text-xs font-bold text-sage hover:underline flex items-center gap-1"
              >
                <span>{l('स्क्रीनिंग जांच करें', 'Start screening')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* 4. Sanjeevani Saathi */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-sage">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('संजीवनी साथी (बुजुर्ग संबल)', 'Sanjeevani Saathi')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'पहाड़ों में अकेले रह रहे बुजुर्गों के लिए एक स्नेही साथी। लोक-कहानियां, मन की बातें साझा करना और मानसिक स्वास्थ्य हेल्पलाइन।',
                  'Warm companionship for rural elders, Pahadi folk stories with audio narration, and Tele-MANAS support.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/saathi" : "/login"}
                className="text-xs font-bold text-sage hover:underline flex items-center gap-1"
              >
                <span>{l('साथी से बात करें', 'Talk to Saathi')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* 5. Yoga & Meditation */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-sage">
                <Wind className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('आरोग्य स्टूडियो (योग व ध्यान)', 'Yoga & Meditation Studio')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'अनुलोम-विलोम व भ्रामरी प्राणायाम पेसर, तिब्बती सिंगिंग बाउल ध्वनि और कैमरा-आधारित योगासन मुद्रा मार्गदर्शन।',
                  'Calming Vedic breathwork, Tibetan singing bowl acoustics, and AI posture tracking.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/wellness" : "/login"}
                className="text-xs font-bold text-sage hover:underline flex items-center gap-1"
              >
                <span>{l('स्टूडियो खोलें', 'Open studio')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* 6. Community Healthcare Support */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-sage">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('आशा कार्यकर्ता व सामुदायिक समन्वय', 'Community Healthcare Support')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'आशा कार्यकर्ताओं के लिए ऑफलाइन-प्रथम फील्ड डैशबोर्ड, फॉलो-अप ट्रैकिंग, और प्राथमिक स्वास्थ्य केंद्र (PHC) समन्वय।',
                  'Offline-first field dashboard for ASHA workers with follow-up queues and PHC coordination.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? (user?.role === 'asha' ? '/asha' : '/about') : '/login'}
                className="text-xs font-bold text-sage hover:underline flex items-center gap-1"
              >
                <span>{l('आशा पोर्टल देखें', 'View ASHA portal')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* ── 3. Trust, Safety & Ethics Section ─────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 relative z-10">
        <div className="bg-surface rounded-2xl p-6 sm:p-10 border border-border-subtle shadow-card">
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-sage-light text-sage mx-auto flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-primary">
              {l('सुरक्षित एवं उत्तरदायी स्वास्थ्य एआई', 'Trust, Safety & Clinical Responsibility')}
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              {l(
                'संजीवनी एक प्रारंभिक स्वास्थ्य मार्गदर्शन एवं ट्रायज प्रणाली है, जो किसी प्रमाणित चिकित्सक के निदान या आपातकालीन अस्पताल सेवा का विकल्प नहीं है। गंभीर लक्षणों या आपातकाल की स्थिति में तुरंत 108 डायल करें या निकटतम पीएचसी से संपर्क करें।',
                'Sanjeevani provides preliminary health guidance and symptom triage. It is not a replacement for professional clinical diagnosis or emergency hospital care. In case of acute or life-threatening symptoms, immediately dial 108 or visit the nearest Primary Health Centre.'
              )}
            </p>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-muted">
              <span className="flex items-center gap-1.5 text-sage">
                <CheckCircle2 className="w-4 h-4" />
                {l('आयुष मंत्रालय गाइडलाइन्स संगत', 'Ministry of AYUSH Aligned')}
              </span>
              <span className="flex items-center gap-1.5 text-sage">
                <CheckCircle2 className="w-4 h-4" />
                {l('ABDM / FHIR स्वास्थ्य रिकॉर्ड मानक', 'ABDM / FHIR Ready')}
              </span>
              <span className="flex items-center gap-1.5 text-rose-soft">
                <PhoneCall className="w-4 h-4" />
                {l('108 एम्बुलेंस आपातकालीन समन्वय', '108 Ambulance Dispatch Integrated')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border-subtle bg-surface py-8 px-4 text-xs text-muted">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-sage" />
            <span>Project Sanjeevani 2.0 • Institute of Technology, Gopeshwar • Chamoli, Uttarakhand</span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="tel:108"
              className="inline-flex items-center gap-1.5 font-bold text-rose-soft hover:underline"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{l('आपातकाल: 108', 'Emergency: Dial 108')}</span>
            </a>
            <span className="opacity-30">|</span>
            <a
              href="tel:104"
              className="hover:underline text-muted hover:text-primary"
            >
              {l('स्वास्थ्य हेल्पलाइन: 104', 'Health Helpline: 104')}
            </a>
            <span className="opacity-30">|</span>
            <Link to="/about" className="hover:underline text-muted hover:text-primary">
              {l('परियोजना परिचय', 'About')}
            </Link>
          </div>
        </div>
      </footer>

      {/* First-Time User Onboarding Guide */}
      <OnboardingModal
        isOpen={showOnboarding}
        onClose={() => setShowOnboarding(false)}
        onStartChat={() => navigate(isAuthenticated ? '/mitra/chat' : '/login')}
      />

    </div>
  );
}
