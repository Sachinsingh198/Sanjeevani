import Liquid from '../components/visuals/Liquid';
import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Stethoscope, Eye, Users, Leaf, MapPin, ArrowRight, HeartPulse, PhoneCall } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import PageHeader from '../design-system/primitives/PageHeader';
import DisclaimerBanner from '../design-system/primitives/DisclaimerBanner';
import VideoGuidePlayer from '../components/VideoGuidePlayer';

export default function About() {
  const { l, toEnglishDigits } = useLanguage();

  const pillars = [
    {
      icon: ShieldCheck,
      title: l('क्लिनिकल सुरक्षा सर्वप्रथम', 'Deterministic Clinical Guardrails'),
      desc: l(
        'मैनचेस्टर ट्राइएज सिस्टम (MTS) के नियमों से लाल श्रेणी के लक्षणों में घरेलू नुस्खे स्वतः अवरुद्ध होकर 108 रेफरल सक्रिय होता है।',
        'Manchester Triage System (MTS) rules evaluate red-flag symptoms deterministically, preventing unsafe self-care and escalating immediately to 108/PHC.'
      ),
    },
    {
      icon: Stethoscope,
      title: l('आवाज़-प्रथम एवं बहुभाषी', 'Voice-First & Regional Access'),
      desc: l(
        'ग्रामीण व बुजुर्ग नागरिकों के लिए हिंदी, गढ़वाली, हिंग्लिश और अंग्रेजी में सहज ऑडियो परामर्श व बड़े स्पर्श बटन।',
        'Natural speech workflows in Hindi, English, and Hinglish tailored for elderly users, low-literacy households, and ASHA field workers.'
      ),
    },
    {
      icon: Eye,
      title: l('गैर-आक्रामक विज़न स्क्रीनिंग', 'Non-Invasive Edge Vision'),
      desc: l(
        'कंजाक्तिवा (एनीमिया), स्क्लेरा (पीलिया), मुख और त्वचा की प्रारंभिक रंग व बनावट जांच तथा ABDM FHIR रिपोर्ट निर्यात।',
        'Client/edge optical biomarker checks for pallor, icterus, oral lessons, and skin rashes with structured ABDM DiagnosticReport JSON export.'
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-mist text-primary py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <PageHeader
          backTo="/"
          eyebrow={l('संजीवनी 2.0 • वास्तुकला व सुरक्षा', 'Platform Overview & Safety')}
          title={l('पहाड़ी समुदायों के लिए संवेदनशील और सुरक्षित डिजिटल स्वास्थ्य सेवा', 'Humane digital health triage built for mountain communities')}
          subtitle={l(
            'संजीवनी 2.0 दूरदराज़ ग्रामीण परिवारों, बुजुर्गों, आशा दीदियों और जिला स्वास्थ्य प्रशासकों को एक सुरक्षित, ऑफलाइन-तैयार मंच पर जोड़ती है।',
            'Sanjeevani 2.0 connects rural citizens, ASHA field workers, and district health administrators on a single resilient, offline-capable platform.'
          )}
        />

        <DisclaimerBanner variant="clinical" title={l('चिकित्सीय पारदर्शिता सूचना', 'Clinical Scope & AI Transparency')}>
          {l(
            'संजीवनी AI प्रारंभिक लक्षण ट्राइएज, आयुष घरेलू देखभाल मार्गदर्शन और रेफरल सहायता प्रदान करती है। यह किसी प्रमाणित एमबीबीएस/आयुष चिकित्सक के प्रत्यक्ष निदान का विकल्प नहीं है।',
            'Sanjeevani provides supportive clinical triage, grounded wellness guidance, and referral summaries. It does not replace in-person diagnosis by a licensed clinician.'
          )}
        </DisclaimerBanner>

        {/* Platform Overview Walkthrough Video */}
        <section className="flow-panel lagoon clean-card p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <Liquid />
          <div className="lg:col-span-7">
            <VideoGuidePlayer
              src="/videos/sanjeevani-overview.mp4"
              poster="/videos/sanjeevani-overview-poster.jpg"
              badge={l('12s मंच परिचय', '12s Platform Overview')}
              title={l('संजीवनी 2.0 परिचय वीडियो', 'Sanjeevani 2.0 Platform Walkthrough')}
              subtitle={l(
                'वॉयस परामर्श, आयुर्-विज़न स्क्रीनिंग, ट्राइएज सुरक्षा और प्राणायाम साधना की संक्षिप्त दृश्य झलक।',
                'Visual walkthrough of voice-first triage, Ayur-Vision screening, emergency readiness, and guided breathwork.'
              )}
              loop
              muted
              showControlsBar
            />
          </div>
          <div className="lg:col-span-5 space-y-3">
            <span className="inline-block text-xs font-bold uppercase tracking-wider text-forest dark:text-sage">
              {l('त्वरित वीडियो परिचय', 'Quick Video Tour')}
            </span>
            <h2 className="font-serif font-bold text-2xl text-primary leading-snug">
              {l('पहली बार उपयोग करने वाले परिवारों और आशा दीदियों के लिए', 'Built to demonstrate every step visually')}
            </h2>
            <p className="text-sm text-secondary leading-relaxed">
              {l(
                'कम इंटरनेट वाले ग्रामीण क्षेत्रों के लिए हल्के 12-सेकंड के डेमो वीडियो, ताकि बिना लंबी टेक्स्ट गाइड पढ़े ही संजीवनी के हर मुख्य मॉड्यूल को तुरंत समझा जा सके।',
                'Lightweight 12-second video walkthroughs ensure rural families, elders, and ASHA workers can see exactly how voice triage, camera screening, and breathing exercises work before trying them.'
              )}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                to="/voice"
                className="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 min-h-[44px]"
              >
                <span>{l('लाइव वॉयस आज़माएं', 'Try Live Voice')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/screening"
                className="btn-secondary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 min-h-[44px]"
              >
                <span>{l('विज़न स्क्रीनिंग देखें', 'Open Screening')}</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Core Architecture Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="clean-card p-6 space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-serif font-bold text-lg text-primary">{item.title}</h2>
                <p className="text-sm text-secondary leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Regional Grounding & Roles */}
        <section className="clean-card p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-terracotta">
              <MapPin className="w-4 h-4" />
              <span>{l('गोपेश्वर, चमोली एवं उत्तराखंड संदर्भ', 'Chamoli & Garhwal Regional Grounding')}</span>
            </div>
            <h2 className="font-serif font-bold text-2xl text-primary">
              {l('हर भूमिका के लिए केंद्रित कार्यक्षेत्र', 'Dedicated tools for citizens, ASHAs, and administrators')}
            </h2>
            <p className="text-sm text-secondary leading-relaxed">
              {l(
                'पहाड़ी रास्तों और अस्थिर नेटवर्क को ध्यान में रखते हुए प्रत्येक पोर्टल 48px बड़े बटन, धूप (High-Contrast) मोड, और बिना इंटरनेट ऑफलाइन कतार के साथ बनाया गया है।',
                'Engineered around mountain terrain and intermittent connectivity: 48px clinical touch targets, Sunlight high-contrast mode, and automatic offline queue sync.'
              )}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/mitra/chat" className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2 min-h-[44px]">
                <HeartPulse className="w-4 h-4" />
                <span>{l('परामर्श शुरू करें', 'Start Consultation')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/design-system" className="btn-secondary px-4 py-2.5 rounded-xl text-sm inline-flex items-center gap-2 min-h-[44px]">
                <Leaf className="w-4 h-4 text-forest dark:text-sage" />
                <span>{l('डिज़ाइन सिस्टम देखें', 'View Design System')}</span>
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            {[
              { role: l('नागरिक / मित्र पोर्टल', 'Citizen / Mitra Workspace'), detail: l('वॉइस व चैट परामर्श, परिवार प्रोफ़ाइल, जन औषधि बचत और योग स्टूडियो।', 'Voice/text consultations, shared family records, Jan Aushadhi savings, & wellness.'), icon: Users },
              { role: l('आशा फील्ड पोर्टल', 'ASHA Field Worker Portal'), detail: l('गांवों का मरीज रजिस्टर, ऑफलाइन ट्राइएज सिंक और 24h फॉलो-अप अलर्ट।', 'Offline village registry, 108 GPS escalation, & 24-hour follow-up closure.'), icon: ShieldCheck },
              { role: l('आपातकालीन हेल्पलाइन', '24x7 Helplines'), detail: `${toEnglishDigits('108')} Ambulance • ${toEnglishDigits('104')} State Health • ${toEnglishDigits('14416')} Tele-MANAS`, icon: PhoneCall },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <div key={row.role} className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-surface text-forest dark:text-sage flex items-center justify-center shrink-0 border border-border-subtle">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-primary">{row.role}</h3>
                    <p className="text-xs text-secondary mt-0.5 leading-relaxed">{row.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
