import Atmosphere from '../sanctuary/Atmosphere'
import '../sanctuary/landscape.css'
const Demo = React.lazy(() => import('../clinic/Demo'))
const Village=React.lazy(()=>import('../clinic/Village'))
const GuidedTour = React.lazy(() => import('../sanctuary/GuidedTour'))
import { careRoutes } from '../journey/care';
import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Mic, Eye, MountainSnow, Stethoscope,
  PhoneCall, ArrowRight, CirclePlay, Activity,
  CheckCircle2, AlertTriangle, AlertCircle, Film, Wind
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import PageVoiceGuide from '../components/PageVoiceGuide';
import VideoGuidePlayer from '../components/VideoGuidePlayer';
import ServiceCard from '../components/ServiceCard';
import GlassLens from '../design-system/primitives/GlassLens';
import Valley from '../components/visuals/Valley';
import './home.css';
import { staggerContainer, staggerItem, VIEWPORT_ONCE } from '../design-system/motion';

/**
 * Home — Editorial Himalayan Healthcare Landing Experience.
 * Clear information hierarchy: Immediate consultation & voice entry,
 * visual triage explanation, core platform modules, and offline/emergency readiness.
 */
export default function Home() {
  const { isAuthenticated, isAdmin, isAsha } = useAuth();
  const { l } = useLanguage();
  const { reducedMotion, highContrast, saveData } = useTheme();
  const [demo,setDemo]=useState(false)
  const [tour, setTour] = useState(false);
  const [activeTriageTier, setActiveTriageTier] = useState('green');
  const [allowVideo,setAllowVideo] = useState(false);
  const [activeGuideId, setActiveGuideId] = useState('overview');

  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#video-walkthroughs') {
      document.getElementById('video-walkthroughs')?.scrollIntoView();
    }
  }, [hash]);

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
      route: careRoutes.voice,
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
      route: careRoutes.chat,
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
      title: l('फ़ोटो मापने की तैयारी','Prepare a photo for measurement'),
      subtitle: l('आपकी अनुमति से तस्वीर माप के लिए सर्वर पर भेजी जाती है।','With your permission, the photo is uploaded to the server for measurement.'),
      src: '/videos/screening-capture-guide.mp4',
      poster: '/videos/screening-capture-guide-poster.jpg',
      route: careRoutes.screening,
      ctaLabel: l('विज़न स्क्रीनिंग आज़माएं', 'Try Vision Screening'),
      highlights: [
        l('1. सीधी धूप से बचकर शांत प्राकृतिक रोशनी चुनें', '1. Choose soft natural daylight without harsh glare'),
        l('2. कैमरे को अंडाकार फ्रेम के भीतर 3 सेकंड स्थिर रखें', '2. Center inside the oval guide and hold steady for 3 seconds'),
        l('3. डॉक्टर से माप पर चर्चा करें', '3. Discuss the measurement with a clinician'),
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
      route: careRoutes.wellness,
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
      action: l('आपात संपर्क खोलें और कॉल करें। एम्बुलेंस अपने आप नहीं भेजी जाती।', 'Open emergency contacts to make a call. An alert does not confirm ambulance dispatch.'),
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
      title: l('लक्षणों की जांच', 'Symptom check'),
      desc: l('चैट में लक्षण बताएं और अगले कदम जानें।', 'Chat about symptoms and next steps.'),
      to: careRoutes.chat,
      preview: 'chat',
    },
    {
      title: l('आवाज़ से परामर्श', 'Voice consultation'),
      desc: l('अपनी भाषा में बोलें और जवाब सुनें।', 'Speak and listen in your language.'),
      to: careRoutes.voice,
      preview: 'voice',
    },
    {
      title: l('कैमरे से जांच', 'Camera screening'),
      desc: l('डॉक्टर से चर्चा के लिए तस्वीर का माप लें।', 'Measure a photo for your clinician.'),
      to: careRoutes.screening,
      preview: 'scan',
    },
    {
      title: l('योग और प्राणायाम', 'Wellness studio'),
      desc: l('योग और सांस के व्यायाम करें।', 'Practice yoga and guided breathing.'),
      to: careRoutes.wellness,
      preview: 'breathe',
    },
    {
      title: l('संजीवनी साथी', 'Sanjeevani Saathi'),
      desc: l('मन की बात करें या लोककथा सुनें।', 'Talk things through or hear a folk tale.'),
      to: '/mitra/saathi',
      preview: 'story',
    },
    {
      title: l('आशा कार्यक्षेत्र', 'ASHA workspace'),
      desc: l('ऑफ़लाइन भी मरीजों का विवरण दर्ज करें।', 'Record patient visits even offline.'),
      to: isAsha ? '/asha' : '/login',
      preview: 'visits',
    },
  ];

  const activeTier = triagePreview[activeTriageTier];
  const TierIcon = activeTier.icon;

  return (
    <div className="home-page">
      {demo && <React.Suspense fallback={<p role="status">…</p>}><Demo close={()=>setDemo(false)}/></React.Suspense>}
      {tour && <React.Suspense fallback={<p role="status">{l('खुल रहा है…','Opening tour…')}</p>}><GuidedTour close={()=>setTour(false)}/></React.Suspense>}
      <section className="horizon">
        <Atmosphere still={reducedMotion || highContrast || saveData}>
          <Valley still={reducedMotion || highContrast || saveData}/>
        </Atmosphere>
        <div className="home-width">
          <div className="intro">
            <div className="region"><MountainSnow size={21}/>{l('हिमालयी समुदायों के लिए', 'For Himalayan communities')}</div>
            <h1><span>{l('आपकी सेहत,', 'Your health,')}</span><br/><em>{l('आपकी भाषा में।', 'in your language.')}</em></h1>
            <p>{l('हिंदी, गढ़वाली या अंग्रेज़ी में अपने लक्षण बताएं। संजीवनी से जानें कि आगे क्या करना है और कब डॉक्टर से मिलना है।', 'Tell Sanjeevani how you feel in Hindi, Garhwali or English. Get guidance on your next step and when to see a doctor.')}</p>
            <div className="hero-actions" onPointerMove={e=>{
              const a=e.target.closest('a')
              if(!a || reducedMotion || highContrast || saveData || e.pointerType!=='mouse') return
              const rect=a.getBoundingClientRect()
              a.style.setProperty('--mag-x',(e.clientX-rect.left-rect.width/2)*.046+'px')
              a.style.setProperty('--mag-y',(e.clientY-rect.top-rect.height/2)*.12+'px')
            }}>
              <Link to={careRoutes.voice} className="btn-primary"><Mic size={21}/>{l('बोलकर सलाह लें', 'Start voice consult')}<ArrowRight size={18}/></Link>
              <Link to={careRoutes.chat} className="btn-secondary"><GlassLens/>{l('चैट करें', 'Start chat')}</Link>
              <Link to="/try" className="btn-secondary"><CirclePlay size={20}/>{l('संजीवनी आज़माएँ', 'Try Sanjeevani')}</Link>
            </div>
            <div className="quick-help">
              {!isAuthenticated && <Link to="/care/guest">{l('बिना लॉगिन मदद','Try as guest')}</Link>}
              <Link to="/care/nearby">{l('पास की सेवाएँ', 'Nearby care')}</Link>
              <Link to="/care/search">{l('सेवा खोजें','Find care')}</Link>
            </div>
            <div className="quick-help">
              <button className="sj-tour-link" onClick={()=>setTour(true)}><CirclePlay size={19}/>{l('६० सेकंड की सैर','Take a 60s tour')}</button>
              <button className="sj-tour-link" onClick={()=>setDemo(true)}><Film size={18}/>{l('संजीवनी की झलक','See Sanjeevani in action')}</button>
              <a href="#video-walkthroughs"><CirclePlay size={20}/>{l('कैसे इस्तेमाल करें', 'How it works')}</a>
              <Link to={isAuthenticated ? '/doctor' : '/doctor/login'}><Stethoscope size={18}/>{isAuthenticated ? l('चिकित्सक कक्ष','Doctor workspace') : l('डॉक्टर लॉगिन','Doctor login')}</Link>
              {isAuthenticated && <Link to={portalRoute}><Activity size={18}/>{l('मेरा डैशबोर्ड', 'My workspace')}</Link>}
              <a href="tel:104"><PhoneCall size={16}/>{l('हेल्पलाइन', 'Helpline')} 104</a>
            </div>
          </div>
        </div>
      </section>
      <div className="home-width pb-16 space-y-12">
        {/* ── SIX CARE PILLARS GRID ── */}
        <section className="services space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-serif font-bold text-2xl sm:text-3xl text-primary mt-1">
                {l('आज आपको क्या चाहिए?', 'How can we help today?')}
              </h2>
            </div>
            <Link to="/about" className="text-sm font-bold text-forest dark:text-sage hover:underline inline-flex items-center gap-1">
              <span>{l('परिचय और सुरक्षा', 'About & safety')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <motion.div
            variants={staggerContainer}
            initial={reducedMotion ? false : 'hidden'}
            whileInView="visible"
            viewport={{ ...VIEWPORT_ONCE, amount: 0.03 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {capabilities.map((cap) => {
              return (
                <motion.div
                  key={cap.title}
                  variants={staggerItem}
                  className="flex"
                >
                  <ServiceCard {...cap}/>
                </motion.div>
              );
            })}
          </motion.div>
        </section>
        <PageVoiceGuide pageKey="home" />

        {/* ── INTERACTIVE VIDEO SHOWCASE & USAGE WALKTHROUGHS ── */}
        <React.Suspense fallback={null}><Village preview/></React.Suspense>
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
                  aria-pressed={isSelected}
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
                    <p className="text-xs sm:text-sm font-bold break-words">{guide.tabLabel}</p>
                    <p className={`text-[11px] font-medium ${isSelected ? 'text-white/80' : 'text-muted'}`}>
                      {guide.duration} {l('वीडियो गाइड', 'guide')}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Video Stage + Usage Breakdown */}
          <div key={activeGuide.id} className="stage grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7">
              {saveData && !allowVideo ? (
                <button className="btn-secondary p-3" onClick={() => setAllowVideo(true)}>
                  <Film size={18}/> {l('वीडियो लोड करें', 'Load video')} · {activeGuide.duration}
                </button>
              ) : <VideoGuidePlayer
                key={activeGuide.id}
                src={activeGuide.src}
                poster={activeGuide.poster}
                badge={activeGuide.badge}
                title={activeGuide.title}
                subtitle={activeGuide.subtitle}
                loop
                muted
                showControlsBar
              />}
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
                { id: 'red', label: l('लाल (SOS)', 'Red (SOS)') },
                { id: 'yellow', label: l('पीला (PHC)', 'Yellow (PHC)') },
                { id: 'green', label: l('हरा (देखभाल)', 'Green (Care)') },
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

          <div key={activeTriageTier} className={`p-5 sm:p-6 rounded-2xl border transition-all ${activeTier.cardClass}`}>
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
      </div>
    </div>
  );
}
