import React from 'react';
import { Link } from 'react-router-dom';
import { PhoneCall, ShieldCheck, HeartPulse, ArrowUpRight, Stethoscope } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useEmergency } from '../context/EmergencyContext';

/**
 * Footer — Grounded Himalayan Healthcare Sanctuary Footer.
 * Replaces the previous purple/lime Namaste template footer with an editorial
 * pine-and-ivory footer prioritizing emergency helplines, clinical clarity, and safe navigation.
 */
export default function Footer({ compact = false }) {
  const { l, toEnglishDigits } = useLanguage();
  const { openEmergencyModal } = useEmergency();

  if (compact) {
    return (
      <footer
        aria-label="Site footer"
        className="bg-forest-deep text-[#EEF3F0] border-t border-white/10 mt-auto pb-20 md:pb-0"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#9AB0A7]">
          <p className="text-center sm:text-left">
            © {toEnglishDigits('2026')} Sanjeevani 2.0 • {l('चमोली व उत्तराखंड समुदाय स्वास्थ्य पहल', 'Chamoli & Uttarakhand Digital Health Initiative', 'Uttarakhand Digital Health')}
          </p>
          <p className="text-center sm:text-right">
            {l('हिमालयी प्राथमिक देखभाल एवं सामुदायिक कल्याण हेतु निर्मित', 'Crafted for accessible rural clinical triage & community wellness', 'Accessible rural care & wellness')}
          </p>
        </div>
      </footer>
    );
  }

  return (
    <footer
      aria-label="Site footer and emergency helplines"
      className="bg-forest-deep text-[#EEF3F0] border-t border-white/10 mt-auto pb-24 md:pb-8"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
          {/* Brand & Clinical Mission (5 cols) */}
          <div className="md:col-span-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                <HeartPulse className="w-5 h-5 text-[#9EE4C2]" />
              </div>
              <div>
                <span className="font-serif font-bold text-lg tracking-tight text-white">
                  संजीवनी 2.0 • Sanjeevani
                </span>
                <p className="text-xs text-[#B5C7C0]">
                  {l('हिमालयी डिजिटल स्वास्थ्य एवं आयुष साथी', 'Himalayan Community Health & Clinical Triage', 'Himalayan Digital Health & Triage')}
                </p>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-[#C8D7D1] leading-relaxed max-w-md">
              {l(
                'उत्तराखंड के ग्रामीण परिवारों, बुजुर्गों और आशा कार्यकर्ताओं के लिए सरल, आवाज़-आधारित और ऑफलाइन-सक्षम स्वास्थ्य मार्गदर्शन।',
                'Voice-first, culturally grounded clinical triage, non-invasive screening, and ASHA care coordination for Himalayan communities across Uttarakhand.',
                'Uttarakhand ke parivaron aur ASHA workers ke liye voice-first swasthya margdarshan.'
              )}
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/8 border border-white/15 text-xs text-[#D5E6DE]">
              <ShieldCheck className="w-4 h-4 text-[#86EFAC] shrink-0" />
              <span>
                {l(
                  'सहायक परामर्श प्रणाली — आपातकाल में तुरंत 108 डायल करें',
                  'Clinical decision support only — always dial 108 in emergencies',
                  'Sahayak margdarshan — emergency mein 108 dial karein'
                )}
              </span>
            </div>
          </div>

          {/* Emergency & Care Helplines (4 cols) */}
          <div className="md:col-span-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#9AB0A7]">
              {l('24x7 आपातकालीन व स्वास्थ्य हेल्पलाइन', '24x7 Emergency & Health Helplines', 'Emergency Helplines')}
            </h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => openEmergencyModal({ source: 'footer_sos', reason: 'Emergency Helpline Call' })}
                className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-xl bg-[#B42824]/25 border border-[#F2B8B5]/35 hover:bg-[#B42824]/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <PhoneCall className="w-4 h-4 text-[#FCA5A5] shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-white">{toEnglishDigits('108')} — {l('आपातकालीन एम्बुलेंस', 'Free Ambulance', 'Emergency Ambulance')}</p>
                    <p className="text-xs text-[#FCD5D3]">{l('सुरक्षित डेमो कॉल + परिवार संपर्क', 'Safe Demo Routing + Family Contacts', 'Emergency madad')}</p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#FCA5A5] shrink-0" />
              </button>

              <a
                href="tel:104"
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/6 border border-white/12 hover:bg-white/12 transition-colors text-xs sm:text-sm"
              >
                <span className="flex items-center gap-2 font-semibold text-[#EEF3F0]">
                  <Stethoscope className="w-4 h-4 text-[#86EFAC]" />
                  <span>{toEnglishDigits('104')} — {l('राज्य स्वास्थ्य परामर्श', 'Uttarakhand Health Helpline', 'Health Advice')}</span>
                </span>
                <span className="text-xs font-mono text-[#B5C7C0]">24x7</span>
              </a>

              <a
                href="tel:14416"
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/6 border border-white/12 hover:bg-white/12 transition-colors text-xs sm:text-sm"
              >
                <span className="flex items-center gap-2 font-semibold text-[#EEF3F0]">
                  <PhoneCall className="w-4 h-4 text-[#E59B78]" />
                  <span>{toEnglishDigits('14416')} — Tele-MANAS ({l('मानसिक सहायता', 'Mental Health', 'Mental Support')})</span>
                </span>
                <span className="text-xs font-mono text-[#B5C7C0]">Free</span>
              </a>
            </div>
          </div>

          {/* Navigation Links (3 cols) */}
          <div className="md:col-span-3 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#9AB0A7]">
              {l('त्वरित लिंक', 'Platform Access', 'Quick Links')}
            </h2>
            <nav aria-label="Footer navigation" className="grid grid-cols-2 md:grid-cols-1 gap-2 text-xs sm:text-sm">
              <Link to="/mitra/chat" className="text-[#D5E6DE] hover:text-white transition-colors py-1">
                {l('डॉ. संजीवनी परामर्श', 'Dr. Sanjeevani Consult', 'Doctor Consult')}
              </Link>
              <Link to="/mitra/screen" className="text-[#D5E6DE] hover:text-white transition-colors py-1">
                {l('आयुर्-विज़न जांच', 'Ayur-Vision Screening', 'Health Screening')}
              </Link>
              <Link to="/mitra/wellness" className="text-[#D5E6DE] hover:text-white transition-colors py-1">
                {l('योग व प्राणायाम स्टूडियो', 'Wellness & Yoga Studio', 'Wellness Studio')}
              </Link>
              <Link to="/mitra/saathi" className="text-[#D5E6DE] hover:text-white transition-colors py-1">
                {l('संजीवनी साथी', 'Sanjeevani Saathi', 'Saathi Companion')}
              </Link>
              <Link to="/about" className="text-[#D5E6DE] hover:text-white transition-colors py-1">
                {l('संजीवनी के बारे में व सुरक्षा', 'About & Clinical Safety', 'About & Safety')}
              </Link>
            </nav>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#9AB0A7]">
          <p>
            © {toEnglishDigits('2026')} Sanjeevani 2.0 • {l('चमोली व उत्तराखंड समुदाय स्वास्थ्य पहल', 'Chamoli & Uttarakhand Digital Health Initiative', 'Uttarakhand Digital Health')}
          </p>
          <p className="text-center sm:text-right">
            {l('हिमालयी प्राथमिक देखभाल एवं सामुदायिक कल्याण हेतु निर्मित', 'Crafted for accessible rural clinical triage & community wellness', 'Accessible rural care & wellness')}
          </p>
        </div>
      </div>
    </footer>
  );
}
