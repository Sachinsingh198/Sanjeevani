import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Mic, Eye, ShieldCheck, PhoneCall, Leaf,
  ArrowRight, Wind, Activity, HeartHandshake, Sparkles, MessageSquare,
  CheckCircle2, Languages, Stethoscope, Users
} from 'lucide-react';
import LiveVoiceRoom from '../components/LiveVoiceRoom';
import SanjeevaniOrb from '../components/SanjeevaniOrb';
import MountainRidge from '../components/MountainRidge';
import OnboardingModal from '../components/OnboardingModal';
import Button from '../design-system/primitives/Button';
import { Card } from '../design-system/primitives/Card';
import Badge from '../design-system/primitives/Badge';
import TierBadge from '../design-system/primitives/TierBadge';

export default function Home() {
  const { isAuthenticated, user } = useAuth();
  const { l } = useLanguage();
  const navigate = useNavigate();
  const [showLiveRoom, setShowLiveRoom] = useState(false);
  const [simulatedTriage, setSimulatedTriage] = useState('green'); // 'green' | 'yellow' | 'red'
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      return !localStorage.getItem('sanjeevani_onboarding_completed') && !localStorage.getItem('sanjeevani_onboarding_done');
    } catch {
      return false;
    }
  });

  const handleCloseOnboarding = () => {
    try {
      localStorage.setItem('sanjeevani_onboarding_completed', 'true');
      localStorage.setItem('sanjeevani_onboarding_done', 'true');
    } catch {}
    setShowOnboarding(false);
  };

  const triageData = {
    green: {
      tier: 'green',
      icon: '🌿',
      name: l('बुखार व थकान', 'Mild Fever & Fatigue', 'Bukhar aur thakan'),
      title: l('सुरक्षित घरेलू देखभाल (CCRAS Formularies)', 'Safe Home AYUSH Care', 'Surakshit gharelu dekhbhal'),
      description: l(
        'तुलसी-अदरक काढ़ा, हल्का गुनगुना जल और पर्याप्त विश्राम लें। नेटवर्क-एक्स सुरक्षा ग्राफ द्वारा सत्यापित हर्बल नुस्खे।',
        'Ayurvedic tulsi-ginger decoction and adequate hydration. Safe home remedy via NetworkX safety graph.',
        'Tulsi-adrak kadha, halka gunguna paani aur aaram karein. Verified AYUSH home care.'
      ),
      mtsCode: 'MTS: 3 (Routine)',
      ctaText: l('चैट परामर्श खोलें', 'Open Chat Consultation', 'Chat consult kholein'),
      ctaLink: isAuthenticated ? '/mitra/chat' : '/login',
    },
    yellow: {
      tier: 'yellow',
      icon: '⚠️',
      name: l('सांस फूलना व खांसी', 'Dyspnea & Cough', 'Saans phoolna aur khansi'),
      title: l('पीएचसी डॉक्टर / 104 टेलीकंसल्ट आवश्यक', 'PHC Review Required within 4h', 'PHC doctor ya 104 consult zaroori'),
      description: l(
        'सांस फूलना या लगातार बुखार होने पर स्थानीय आशा कार्यकर्ता या नजदीकी प्राथमिक स्वास्थ्य केंद्र (PHC) से 4 घंटे में संपर्क करें।',
        'Persistent fever and dyspnea warrant review at your nearest Primary Health Centre or teleconsultation within 4 hours.',
        'Saans phoolne par nazdeeki PHC ya ASHA didi se 4 ghante mein sampark karein.'
      ),
      mtsCode: 'MTS: 2 (Priority)',
      ctaText: l('डॉक्टर से बात करें', 'Consult Doctor', 'Doctor se baat karein'),
      ctaLink: isAuthenticated ? '/mitra/chat' : '/login',
    },
    red: {
      tier: 'red',
      icon: '🚨',
      name: l('सीने में तेज दर्द', 'Acute Chest Pain', 'Seene mein tez dard'),
      title: l('आपातकालीन रेड अलर्ट (Immediate Hospital Transfer)', 'Emergency Red Alert: Immediate Evaluation', 'Emergency Red Alert: Turant aspatal jayein'),
      description: l(
        'सीने में दर्द व सांस में भारीपन गंभीर कार्डियक लक्षण हो सकता है। मरीज को शांत लिटाएं और बिना देरी 108 एम्बुलेंस बुलाएं।',
        'Acute chest pain requires immediate clinical assessment. Lay patient flat and call 108 emergency ambulance now.',
        'Seene mein tez dard gambhir ho sakta hai. Mareez ko letayein aur turant 108 ambulance bulayein.'
      ),
      mtsCode: 'MTS: 1 (Immediate)',
      ctaText: l('108 एम्बुलेंस कॉल करें', 'Call 108 Ambulance', '108 Ambulance call karein'),
      ctaLink: 'tel:108',
    }
  };

  const activeTriage = triageData[simulatedTriage];

  return (
    <div className="min-h-screen bg-mist text-primary transition-colors duration-200 selection:bg-sage-subtle selection:text-forest relative overflow-hidden pb-16 safe-bottom-nav">

      {/* Live Continuous Voice Modal */}
      {showLiveRoom && <LiveVoiceRoom onClose={() => setShowLiveRoom(false)} />}

      {/* Himalayan Landscape Silhouette with 2-layer parallax */}
      <div className="absolute top-10 left-0 right-0 pointer-events-none opacity-20 dark:opacity-10 z-0">
        <MountainRidge tone="pine" className="w-full h-56 object-cover" />
      </div>

      {/* ── 1. Hero Section ────────────────────────────────────────── */}
      <section className="relative px-4 sm:px-6 lg:px-8 pt-8 pb-14 md:pt-16 md:pb-20 z-10">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">

            {/* Left Column (7 cols) */}
            <div className="lg:col-span-7 text-center lg:text-left space-y-6">
              
              {/* Institutional Badge */}
              <div className="inline-flex items-center gap-2 bg-surface/90 backdrop-blur-md border border-border-subtle px-4 py-1.5 rounded-full text-xs font-semibold text-forest shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-forest animate-pulse" />
                <Leaf className="w-3.5 h-3.5 text-gold-warm" />
                <span>{l('उत्तराखंड स्वास्थ्य एवं आयुष पहल • प्रौद्योगिकी संस्थान, गोपेश्वर', 'Uttarakhand Health & AYUSH Initiative • IT Gopeshwar', 'Uttarakhand Health & AYUSH • IT Gopeshwar')}</span>
              </div>

              {/* Main Headline */}
              <div className="space-y-3">
                <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-primary leading-[1.14]">
                  {l('आपका स्वास्थ्य। हमारा संबल। सदैव।', 'Your Health. Our Care. Always.', 'Aapka swasthya. Hamara sambal.')}
                </h1>
                <p className="text-forest font-medium text-lg sm:text-2xl font-sans">
                  {l('सुनती है, समझती है, संबल देती है।', 'Healthcare that listens, understands, and cares.', 'Sunti hai, samajhti hai, sambal deti hai.')}
                </p>
              </div>

              {/* Supporting Text */}
              <p className="text-base sm:text-lg text-muted max-w-xl mx-auto lg:mx-0 leading-relaxed font-sans">
                {l(
                  'हिंदी, गढ़वाली, कुमाऊँनी और अंग्रेज़ी में सहज, सुरक्षित स्वास्थ्य ट्रायज। स्वाभाविक बोलकर अपनी सेहत समझें और सही अगला कदम उठाएं।',
                  'Accessible clinical triage in Hindi, Garhwali, Kumaoni and English. Speak naturally, understand your symptoms, and take the right next step.',
                  'Hindi, Garhwali, Kumaoni aur English mein aasan swasthya triage. Bolkar apni sehat samjhein.'
                )}
              </p>

              {/* Action Buttons: Voice consultation first */}
              <div className="flex flex-wrap justify-center lg:justify-start items-center gap-4 pt-2">
                <Button
                  variant="voice-hero"
                  size="lg"
                  onClick={() => setShowLiveRoom(true)}
                  className="shadow-md"
                >
                  <Mic className="w-5 h-5 animate-pulse" />
                  <span>{l('बोलकर परामर्श शुरू करें', 'Start Voice Consultation', 'Bolkar consult shuru karein')}</span>
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => navigate(isAuthenticated ? '/mitra/chat' : '/login')}
                  className="shadow-2xs"
                >
                  <MessageSquare className="w-4 h-4 text-forest" />
                  <span>{l('चैट परामर्श', 'Start Chat', 'Chat consult')}</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>

              {/* Quick Service Discovery (4 Primary Care Pillars) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
                <Link
                  to={isAuthenticated ? "/mitra/chat" : "/login"}
                  className="clean-card-interactive p-4 text-center flex flex-col items-center justify-between gap-2.5 group min-h-[116px] border border-border-subtle hover:border-forest bg-surface transition-all shadow-xs rounded-2xl"
                >
                  <div className="w-11 h-11 rounded-2xl bg-forest-subtle text-forest flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-primary">{l('स्वास्थ्य सलाह', 'Doctor Consult', 'Doctor Salah')}</p>
                    <p className="text-xs text-muted font-medium">{l('AI ट्रायज व पर्चा', 'AI Triage & Rx', 'AI Triage & Parcha')}</p>
                  </div>
                </Link>

                <Link
                  to={isAuthenticated ? "/mitra/screen" : "/login"}
                  className="clean-card-interactive p-4 text-center flex flex-col items-center justify-between gap-2.5 group min-h-[116px] border border-border-subtle hover:border-info bg-surface transition-all shadow-xs rounded-2xl"
                >
                  <div className="w-11 h-11 rounded-2xl bg-info/10 text-info flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
                    <Eye className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-primary">{l('नेत्र व त्वचा जांच', 'Vision Screening', 'Netra jaanch')}</p>
                    <p className="text-xs text-muted font-medium">{l('एनीमिया व पीलिया', 'Anemia & Sclera', 'Anemia & Peeliya')}</p>
                  </div>
                </Link>

                <Link
                  to={isAuthenticated ? "/mitra/wellness" : "/login"}
                  className="clean-card-interactive p-4 text-center flex flex-col items-center justify-between gap-2.5 group min-h-[116px] border border-border-subtle hover:border-gold-warm bg-surface transition-all shadow-xs rounded-2xl"
                >
                  <div className="w-11 h-11 rounded-2xl bg-gold-subtle text-gold-warm flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-primary">{l('आरोग्य स्टूडियो', 'Wellness Studio', 'Arogya Studio')}</p>
                    <p className="text-xs text-muted font-medium">{l('योग व प्राणायाम', 'Yoga & breath', 'Yoga & Pranayama')}</p>
                  </div>
                </Link>

                <Link
                  to={isAuthenticated ? "/mitra/saathi" : "/login"}
                  className="clean-card-interactive p-4 text-center flex flex-col items-center justify-between gap-2.5 group min-h-[116px] border border-border-subtle hover:border-forest bg-surface transition-all shadow-xs rounded-2xl"
                >
                  <div className="w-11 h-11 rounded-2xl bg-forest-subtle text-forest flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
                    <HeartHandshake className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-primary">{l('संजीवनी साथी', 'Saathi Companion', 'Sanjeevani Saathi')}</p>
                    <p className="text-xs text-muted font-medium">{l('14416 व कहानियां', '14416 & Stories', '14416 & Kahaniyaan')}</p>
                  </div>
                </Link>
              </div>

              {/* Trust Metric Strip */}
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border-subtle text-left max-w-lg mx-auto lg:mx-0">
                <div className="space-y-0.5">
                  <p className="font-serif font-bold text-lg sm:text-xl text-primary">3-Tier MTS</p>
                  <p className="text-xs text-muted leading-tight">{l('नैदानिक ट्रायज नियम', 'Clinical Triage Rules', 'Clinical triage niyam')}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-serif font-bold text-lg sm:text-xl text-primary">AYUSH-Ready</p>
                  <p className="text-xs text-muted leading-tight">{l('सत्यापित प्राकृतिक नुस्खे', 'Verified Home Remedies', 'Satyapit nuskhe')}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-serif font-bold text-lg sm:text-xl text-primary">Edge Vision</p>
                  <p className="text-xs text-muted leading-tight">{l('नेत्र एनीमिया जांच', 'Ocular Screening', 'Netra screening')}</p>
                </div>
              </div>
            </div>

            {/* Right Column (5 cols) — Interactive Clinical Triage Simulator Card */}
            <div className="lg:col-span-5">
              <Card className="p-6 sm:p-7 border border-border-subtle shadow-elevated space-y-4 relative overflow-hidden transition-all duration-300">
                {/* Top accent indicator */}
                <div
                  className={`absolute top-0 left-0 right-0 h-1.5 transition-colors duration-300 ${
                    simulatedTriage === 'red'
                      ? 'bg-emergency'
                      : simulatedTriage === 'yellow'
                      ? 'bg-warning'
                      : 'bg-forest'
                  }`}
                />

                {/* Header */}
                <div className="flex items-center justify-between pb-3.5 border-b border-border-subtle">
                  <div className="flex items-center gap-3">
                    <SanjeevaniOrb
                      state={simulatedTriage === 'red' ? 'emergency' : simulatedTriage === 'yellow' ? 'thinking' : 'idle'}
                      size={44}
                    />
                    <div>
                      <h2 className="font-serif text-base font-bold text-primary flex items-center gap-1.5">
                        <span>Dr. Sanjeevani</span>
                        <Badge variant="sage" size="sm">AI Doctor</Badge>
                      </h2>
                      <p className="text-xs text-muted">MTS Clinical Triage Simulator</p>
                    </div>
                  </div>
                  <TierBadge tier={activeTriage.tier} size="md" />
                </div>

                {/* Interactive Symptom Selector */}
                <div>
                  <label className="text-xs font-bold text-muted uppercase tracking-wider block mb-2">
                    {l('लक्षण चुनकर एआई ट्राइएज परखें (Tap to Simulate):', 'Tap a Symptom to Test Live Triage:', 'Lakshan chun kar test karein:')}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setSimulatedTriage('green')}
                      className={`min-h-[48px] p-2.5 rounded-xl text-left border text-xs font-bold transition-all cursor-pointer ${
                        simulatedTriage === 'green'
                          ? 'bg-success/15 border-success text-success ring-2 ring-success/20 shadow-xs'
                          : 'bg-surface-secondary border-border-subtle text-muted hover:text-primary'
                      }`}
                      aria-pressed={simulatedTriage === 'green'}
                    >
                      <span className="block text-sm mb-0.5">🌿</span>
                      <span className="leading-tight block">बुखार व थकान</span>
                      <span className="text-xs font-normal opacity-80">Green Tier</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSimulatedTriage('yellow')}
                      className={`min-h-[48px] p-2.5 rounded-xl text-left border text-xs font-bold transition-all cursor-pointer ${
                        simulatedTriage === 'yellow'
                          ? 'bg-warning/15 border-warning text-warning ring-2 ring-warning/20 shadow-xs'
                          : 'bg-surface-secondary border-border-subtle text-muted hover:text-primary'
                      }`}
                      aria-pressed={simulatedTriage === 'yellow'}
                    >
                      <span className="block text-sm mb-0.5">⚠️</span>
                      <span className="leading-tight block">सांस फूलना</span>
                      <span className="text-xs font-normal opacity-80">Yellow Tier</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSimulatedTriage('red')}
                      className={`min-h-[48px] p-2.5 rounded-xl text-left border text-xs font-bold transition-all cursor-pointer ${
                        simulatedTriage === 'red'
                          ? 'bg-emergency/15 border-emergency text-emergency ring-2 ring-emergency/20 shadow-xs'
                          : 'bg-surface-secondary border-border-subtle text-muted hover:text-primary'
                      }`}
                      aria-pressed={simulatedTriage === 'red'}
                    >
                      <span className="block text-sm mb-0.5">🚨</span>
                      <span className="leading-tight block">सीने में दर्द</span>
                      <span className="text-xs font-normal opacity-80">Red Tier</span>
                    </button>
                  </div>
                </div>

                {/* Dynamic Clinical Assessment Card */}
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-2 transition-all ${
                    simulatedTriage === 'red'
                      ? 'bg-emergency/10 border-emergency/30 text-emergency'
                      : simulatedTriage === 'yellow'
                      ? 'bg-warning/10 border-warning/30 text-warning'
                      : 'bg-success/10 border-success/30 text-success'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5 uppercase tracking-wide text-xs">
                      {simulatedTriage === 'red' ? (
                        <><Activity className="w-4 h-4 text-emergency animate-pulse" /> {activeTriage.title}</>
                      ) : simulatedTriage === 'yellow' ? (
                        <><Activity className="w-4 h-4 text-warning" /> {activeTriage.title}</>
                      ) : (
                        <><CheckCircle2 className="w-4 h-4 text-success" /> {activeTriage.title}</>
                      )}
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-surface border border-border-subtle text-primary">
                      {activeTriage.mtsCode}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed font-medium text-primary">
                    {activeTriage.description}
                  </p>
                </div>

                {/* Action Button: Emergency takes highest priority */}
                <div className="pt-2 border-t border-border-subtle flex gap-2.5">
                  {simulatedTriage === 'red' ? (
                    <a
                      href="tel:108"
                      className="btn-emergency flex-1 min-h-[48px] py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-sm"
                    >
                      <PhoneCall className="w-4 h-4 animate-bounce" />
                      <span>{l('108 एम्बुलेंस कॉल करें', 'Call 108 Ambulance', '108 Ambulance call karein')}</span>
                    </a>
                  ) : (
                    <Button
                      variant="primary"
                      onClick={() => setShowLiveRoom(true)}
                      className="flex-1 min-h-[48px] text-xs py-2.5"
                    >
                      <Mic className="w-4 h-4" />
                      <span>{l('लाइव आवाज़ में पूछें', 'Speak in Live Voice', 'Live aawaz mein poochein')}</span>
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => navigate(isAuthenticated ? '/mitra/chat' : '/login')}
                    className="flex-1 min-h-[48px] text-xs py-2.5"
                  >
                    <MessageSquare className="w-4 h-4 text-forest" />
                    <span>{l('चैट परामर्श खोलें', 'Open Chat', 'Chat kholein')}</span>
                  </Button>
                </div>
              </Card>
            </div>

          </div>
        </div>
      </section>

      {/* ── 2. How Sanjeevani Works (3-Step Himalayan Care Pathway) ── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 relative z-10">
        <Card className="p-6 sm:p-10 border border-border-subtle shadow-card space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <Badge variant="sage" size="md">
              {l('उपयोग कैसे करें', 'How Sanjeevani Works', 'Kaise use karein')}
            </Badge>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-primary">
              {l('सरल, सुरक्षित और त्वरित स्वास्थ्य संबल', 'Three Steps to Immediate Care', '3 Aasan steps mein swasthya seva')}
            </h2>
            <p className="text-xs sm:text-sm text-muted">
              {l('बिना किसी लंबी कतार या कठिन टाइपिंग के सीधे अपनी बोली में परामर्श लें।', 'Consult in your native tongue without queues, technical complexity, or long waits.', 'Bina lambi line ya typing ke seedhe bolkar consult karein.')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Step 1 */}
            <div className="p-5 rounded-2xl bg-surface-secondary/70 border border-border-subtle flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="w-8 h-8 rounded-full bg-forest text-white text-xs font-bold flex items-center justify-center">1</span>
                <Mic className="w-5 h-5 text-forest" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-primary mb-1">
                  {l('स्वाभाविक रूप से बोलें', 'Speak in Natural Voice', 'Swabhavik roop se bolein')}
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  {l('माइक दबाएं और हिंदी, गढ़वाली या अंग्रेज़ी में अपने लक्षण बताएं। संजीवनी आपकी बोली समझती है।', 'Tap the microphone and describe what hurts in Hindi, Garhwali, or English. Neural AI understands local dialects.', 'Mic dabayein aur apni boli mein lakshan batayein.')}
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="p-5 rounded-2xl bg-surface-secondary/70 border border-border-subtle flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="w-8 h-8 rounded-full bg-gold-warm text-white text-xs font-bold flex items-center justify-center">2</span>
                <Sparkles className="w-5 h-5 text-gold-warm" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-primary mb-1">
                  {l('तुरंत चिकित्सीय व आयुष ट्राइएज', 'Instant Clinical & AYUSH Triage', 'Turant clinical & AYUSH triage')}
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  {l('मैनचेस्टर ट्राइएज प्रणाली द्वारा खतरे का स्तर जांचा जाता है और सुरक्षित घरेलू नुस्खे बताए जाते हैं।', 'Validated against Manchester Triage Protocols (MTS) and CCRAS herbal formulas to ensure complete patient safety.', 'MTS protocol aur CCRAS dwara surakshit upchaar.')}
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div className="p-5 rounded-2xl bg-surface-secondary/70 border border-border-subtle flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="w-8 h-8 rounded-full bg-forest text-white text-xs font-bold flex items-center justify-center">3</span>
                <ShieldCheck className="w-5 h-5 text-forest" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-primary mb-1">
                  {l('दवा पर्चा व आपातकालीन मदद', 'Digital Rx & 108 Dispatch', 'Dawa parcha & 108 dispatch')}
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  {l('जन औषधि केंद्र खोजें, रिपोर्ट डाउनलोड करें और आवश्यकता पड़ने पर तुरंत 108 एम्बुलेंस को अलर्ट करें।', 'Locate nearest Jan Aushadhi Kendra, generate an encrypted prescription PDF, or dispatch 108 emergency help.', 'Jan Aushadhi Kendra khojein aur turant 108 ambulance call karein.')}
                </p>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* ── 3. Six Healthcare Pillars ─────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 relative z-10 border-t border-border-subtle">
        <div className="text-center mb-12">
          <Badge variant="sage" size="md">
            {l('संजीवनी सेवाएं', 'Sanjeevani Services', 'Sanjeevani Sevaayein')}
          </Badge>
          <h2 className="font-serif text-2xl sm:text-4xl font-bold text-primary tracking-tight mt-3">
            {l('ग्रामीण व सुदूर क्षेत्रों के लिए समग्र स्वास्थ्य सेवाएं', 'Comprehensive Healthcare Designed for Rural Communities', 'Gramin kshetron ke liye samagra swasthya sevaayein')}
          </h2>
          <p className="text-sm text-muted mt-2 max-w-xl mx-auto">
            {l('चिकित्सीय ट्रायज, आयुष नुस्खे, दृष्टि जांच और आत्मिक संबल — सब एक सरल इंटरफेस में।', 'Clinical triage, AYUSH home remedies, vision screening, and companion support.', 'Clinical triage, AYUSH nuskhe, vision jaanch aur saathi.')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

          {/* 1. Voice-First Healthcare Assistance */}
          <Card className="p-6 flex flex-col justify-between hover:shadow-card transition-shadow">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest">
                <Mic className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('आवाज़-प्रथम स्वास्थ्य सहायता', 'Voice-First Healthcare Assistance', 'Aawaz-first swasthya sahayata')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'बिना किसी जटिल टाइपिंग के स्वाभाविक रूप से बोलें। डॉ. संजीवनी आपकी बात को सुनकर शांत, स्पष्ट आवाज़ में उत्तर देती है।',
                  'Speak naturally without complex typing. Dr. Sanjeevani listens and responds in clear, calming neural speech.',
                  'Bina typing ke aawaz mein bolein. Dr. Sanjeevani aawaz mein jawab deti hai.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setShowLiveRoom(true)}
                className="min-h-[48px] text-xs font-bold text-forest hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{l('लाइव आवाज़ चलाएं', 'Try live voice', 'Live aawaz chalayein')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </Card>

          {/* 2. Multilingual Consultations */}
          <Card className="p-6 flex flex-col justify-between hover:shadow-card transition-shadow">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest">
                <Languages className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('बहुभाषी चिकित्सीय परामर्श', 'Multilingual Consultations', 'Bahubhashi consult')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'हिंदी, गढ़वाली, कुमाऊंनी और अंग्रेज़ी में पूर्ण संवाद। क्षेत्रीय बोलियों के स्थानीय शब्दों को सही चिकित्सीय अर्थ में समझता है।',
                  'Full support for Hindi, Garhwali, Kumaoni, and English with regional dialect normalization.',
                  'Hindi, Garhwali, Kumaoni aur English mein purn samvaad.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/chat" : "/login"}
                className="min-h-[48px] text-xs font-bold text-forest hover:underline flex items-center gap-1"
              >
                <span>{l('परामर्श शुरू करें', 'Start consultation', 'Consult shuru karein')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

          {/* 3. Preliminary Health Screening */}
          <Card className="p-6 flex flex-col justify-between hover:shadow-card transition-shadow">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest">
                <Eye className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('प्राथमिक स्वास्थ्य स्क्रीनिंग', 'Preliminary Health Screening', 'Health screening')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'स्मार्टफोन कैमरे से आंख की पलक व स्क्लेरा द्वारा गैर-आक्रामक एनीमिया व पीलिया की प्राथमिक जांच।',
                  'Non-invasive preliminary screening for conjunctival pallor (anemia) and scleral icterus (jaundice).',
                  'Aankhon ki screening se anemia aur peeliya ki jaanch.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/screen" : "/login"}
                className="min-h-[48px] text-xs font-bold text-forest hover:underline flex items-center gap-1"
              >
                <span>{l('स्क्रीनिंग जांच करें', 'Start screening', 'Screening shuru karein')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

          {/* 4. Sanjeevani Saathi */}
          <Card className="p-6 flex flex-col justify-between hover:shadow-card transition-shadow">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('संजीवनी साथी (बुजुर्ग संबल)', 'Sanjeevani Saathi', 'Sanjeevani Saathi (Elder Companion)')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'पहाड़ों में अकेले रह रहे बुजुर्गों के लिए एक स्नेही साथी। लोक-कहानियां, मन की बातें साझा करना और मानसिक स्वास्थ्य हेल्पलाइन।',
                  'Warm companionship for rural elders, Pahadi folk stories with audio narration, and Tele-MANAS support.',
                  'Buzurgon ke liye sneh-poorna saathi, kahaniyaan aur Tele-MANAS support.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/saathi" : "/login"}
                className="min-h-[48px] text-xs font-bold text-forest hover:underline flex items-center gap-1"
              >
                <span>{l('साथी से बात करें', 'Talk to Saathi', 'Saathi se baat karein')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

          {/* 5. Yoga & Meditation */}
          <Card className="p-6 flex flex-col justify-between hover:shadow-card transition-shadow">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest">
                <Wind className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('आरोग्य स्टूडियो (योग व ध्यान)', 'Yoga & Meditation Studio', 'Arogya Studio (Yoga & Dhyan)')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'अनुलोम-विलोम व भ्रामरी प्राणायाम पेसर, तिब्बती सिंगिंग बाउल ध्वनि और कैमरा-आधारित योगासन मुद्रा मार्गदर्शन।',
                  'Calming Vedic breathwork, Tibetan singing bowl acoustics, and AI posture tracking.',
                  'Anulom vilom pranayama pacer aur yoga mudra guidance.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? "/mitra/wellness" : "/login"}
                className="min-h-[48px] text-xs font-bold text-forest hover:underline flex items-center gap-1"
              >
                <span>{l('स्टूडियो खोलें', 'Open studio', 'Studio kholein')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

          {/* 6. Community Healthcare Support */}
          <Card className="p-6 flex flex-col justify-between hover:shadow-card transition-shadow">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center text-forest">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-primary">
                {l('आशा कार्यकर्ता व सामुदायिक समन्वय', 'Community Healthcare Support', 'ASHA karyakarta support')}
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed">
                {l(
                  'आशा कार्यकर्ताओं के लिए ऑफलाइन-प्रथम फील्ड डैशबोर्ड, फॉलो-अप ट्रैकिंग, और प्राथमिक स्वास्थ्य केंद्र (PHC) समन्वय।',
                  'Offline-first field dashboard for ASHA workers with follow-up queues and PHC coordination.',
                  'ASHA karyakartao ke liye offline field dashboard aur follow-up tracking.'
                )}
              </p>
            </div>
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Link
                to={isAuthenticated ? (user?.role === 'asha' ? '/asha' : '/about') : '/login'}
                className="min-h-[48px] text-xs font-bold text-forest hover:underline flex items-center gap-1"
              >
                <span>{l('आशा पोर्टल देखें', 'View ASHA portal', 'ASHA portal dekhein')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

        </div>
      </section>

      {/* ── 4. Trust, Safety & Ethics Section ─────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 relative z-10">
        <Card className="p-6 sm:p-10 border border-border-subtle shadow-card">
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-forest-subtle text-forest mx-auto flex items-center justify-center shadow-2xs">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-primary">
              {l('सुरक्षित एवं उत्तरदायी स्वास्थ्य एआई', 'Trust, Safety & Clinical Responsibility', 'Surakshit aur uttar-dayi swasthya AI')}
            </h2>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              {l(
                'संजीवनी एक प्रारंभिक स्वास्थ्य मार्गदर्शन एवं ट्रायज प्रणाली है, जो किसी प्रमाणित चिकित्सक के निदान या आपातकालीन अस्पताल सेवा का विकल्प नहीं है। गंभीर लक्षणों या आपातकाल की स्थिति में तुरंत 108 डायल करें या निकटतम पीएचसी से संपर्क करें।',
                'Sanjeevani provides preliminary health guidance and symptom triage. It is not a replacement for professional clinical diagnosis or emergency hospital care. In case of acute or life-threatening symptoms, immediately dial 108 or visit the nearest Primary Health Centre.',
                'Sanjeevani prathmik margdarshan deti hai. Gambhir sthiti mein turant 108 dial karein ya PHC jayein.'
              )}
            </p>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-muted">
              <span className="flex items-center gap-1.5 text-forest">
                <CheckCircle2 className="w-4 h-4" />
                {l('आयुष मंत्रालय गाइडलाइन्स संगत', 'Ministry of AYUSH Aligned', 'Ministry of AYUSH aligned')}
              </span>
              <span className="flex items-center gap-1.5 text-forest">
                <CheckCircle2 className="w-4 h-4" />
                {l('ABDM / FHIR स्वास्थ्य रिकॉर्ड मानक', 'ABDM / FHIR Ready', 'ABDM / FHIR ready')}
              </span>
              <span className="flex items-center gap-1.5 text-emergency">
                <PhoneCall className="w-4 h-4" />
                {l('108 एम्बुलेंस आपातकालीन समन्वय', '108 Ambulance Dispatch Integrated', '108 Ambulance integrated')}
              </span>
            </div>
          </div>
        </Card>
      </section>

      {/* First-Time User Onboarding Guide */}
      <OnboardingModal
        isOpen={showOnboarding}
        onClose={handleCloseOnboarding}
        onStartChat={() => navigate(isAuthenticated ? '/mitra/chat' : '/login')}
      />

    </div>
  );
}
