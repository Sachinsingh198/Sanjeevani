import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Stethoscope, Eye, Users, Leaf, MapPin, ArrowRight, HeartPulse, PhoneCall } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import PageHeader from '../design-system/primitives/PageHeader';
import DisclaimerBanner from '../design-system/primitives/DisclaimerBanner';

export default function About() {
  const { l, toEnglishDigits } = useLanguage();

  const pillars = [
    {
      icon: ShieldCheck,
      title: l('सुरक्षा नियम सर्वप्रथम', 'Rule-Based Safety Guardrails'),
      desc: l(
        'गंभीर चेतावनी लक्षणों (जैसे सीने में दर्द या सांस कष्ट) में घरेलू नुस्खे तुरंत रोके जाते हैं और 108 सहायता व अस्पताल जाने की सलाह दी जाती है। यह ऐप स्वचालित एम्बुलेंस बुक नहीं करता — कॉल विकल्प दिखाता है।',
        'Red-flag warning signs immediately block home-care suggestions and surface 108 dialing & clinic guidance. Sanjeevani helps initiate your call rather than dispatching ambulances automatically.'
      ),
    },
    {
      icon: Stethoscope,
      title: l('आवाज़-प्रथम एवं सरल भाषा', 'Voice-First & Multilingual'),
      desc: l(
        'ग्रामीण व बुजुर्ग नागरिकों के लिए हिंदी, गढ़वाली, हिंग्लिश और अंग्रेजी में सरल ऑडियो मार्गदर्शन, आसान सरल मोड (Easy Mode) व बड़े स्पर्श बटन।',
        'Natural speech workflows in Hindi, English, and Hinglish tailored for elderly users, Easy Mode viewing, and low-literacy households.'
      ),
    },
    {
      icon: Eye,
      title: l('प्रारंभिक कैमरा जांच (गैर-निदान)', 'Preliminary Optical Checks'),
      desc: l(
        'कंजाक्तिवा, स्क्लेरा, मुख और त्वचा की प्रारंभिक तस्वीर जांच और रेफरल सारांश। सभी परिणाम प्रारंभिक हैं — पुष्टिकरण हेतु चिकित्सक व लैब जांच आवश्यक है।',
        'Preliminary color/contrast checks for eye, oral, and skin cues. Not a clinical laboratory test — always confirm findings with a healthcare provider.'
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
