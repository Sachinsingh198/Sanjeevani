import React, { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { PhoneCall, Navigation, AlertOctagon, HeartHandshake, X, MapPin, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import NearbyFacilityFinder from './NearbyFacilityFinder';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useEmergency } from '../context/EmergencyContext';
import { getEmergencySmsRecipients } from '../lib/emergencyConfig';
import { getFamilyMembers } from '../lib/familyStore';

export default function EscalationCard({ tier, flags = [] }) {
  const { l, toEnglishDigits } = useLanguage();
  const { user } = useAuth();
  const { openEmergencyModal, emergencyConfig } = useEmergency();
  const isRed = tier === 'Red';
  const [showMapModal, setShowMapModal] = useState(false);
  const [showFinderModal, setShowFinderModal] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Calm-but-urgent Red tier haptic trigger (<300ms)
  useEffect(() => {
    if (isRed && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate([100, 50, 100, 50, 200]);
      } catch {}
    }
  }, [isRed]);

  const handleEmergencySmsAndGps = () => {
    setIsLocating(true);
    const dispatchPayload = (lat, lon) => {
      const mapsLink = `https://maps.google.com/?q=${lat},${lon}`;
      const emergencyLabel = emergencyConfig?.block_real_108
        ? `+91${emergencyConfig.emergency_number}`
        : '108';
      const recipients = getEmergencySmsRecipients(
        user,
        getFamilyMembers(user),
        emergencyConfig?.block_real_108 ?? true
      );
      const text = `EMERGENCY SOS - Sanjeevani Triage (${tier}). Helpline: ${emergencyLabel}. GPS Location: ${lat}, ${lon} (${mapsLink}). Flags: ${flags.join(', ') || 'Critical symptoms'}.`;
      try {
        navigator.clipboard?.writeText(text);
        toast.success(l('आपातकालीन लोकेशन SMS तैयार है (कॉपी हो गया)', 'Emergency GPS payload copied & SMS ready!'));
      } catch {}
      window.location.href = `sms:${recipients}?body=${encodeURIComponent(text)}`;
      setIsLocating(false);
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => dispatchPayload(pos.coords.latitude.toFixed(4), pos.coords.longitude.toFixed(4)),
        () => dispatchPayload('30.4079', '79.3176'),
        { timeout: 4000 }
      );
    } else {
      dispatchPayload('30.4079', '79.3176');
    }
  };

  return (
    <>
      <div
        role="alert"
        aria-live={isRed ? 'assertive' : 'polite'}
        className={`p-4 md:p-5 rounded-2xl border-2 my-3 shadow-card transition-all ${
          isRed
            ? 'bg-tier-red-bg border-tier-red-border text-tier-red-text'
            : 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 ${isRed ? 'bg-[#B42824]' : 'bg-[#C97A24]'}`}>
            <AlertOctagon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-serif font-bold text-base md:text-lg text-primary">
              {isRed
                ? l('तत्काल आपातकाल चेतावनी (Emergency Escalation)', 'Immediate Emergency Alert (Red Triage)')
                : l('चिकित्सकीय मूल्यांकन अनुशंसित (PHC Review)', 'Clinical Assessment Recommended (Yellow Triage)')}
            </h4>
            <p className="text-xs md:text-sm text-primary mt-1 font-medium leading-relaxed">
              {isRed
                ? l(
                    'गंभीर लक्षणों की पहचान हुई है। केवल घरेलू नुस्खों पर निर्भर न रहें — तुरंत नजदीकी अस्पताल जाएं या 108 डायल करें।',
                    'High-risk warning signs detected. Do not wait for home care — seek emergency hospital care or dial 108 immediately.'
                  )
                : l(
                    'ये लक्षण 24 घंटे के भीतर प्राथमिक स्वास्थ्य केंद्र (PHC) डॉक्टर को दिखाने आवश्यक हैं।',
                    'Please visit a Primary Health Centre (PHC) physician within 24 hours for clinical examination.'
                  )}
            </p>

            {flags.length > 0 && (
              <div className="mt-3 text-xs bg-surface p-3 rounded-xl border border-border-subtle text-primary">
                <span className="font-bold text-xs uppercase tracking-wider block mb-1 text-muted">
                  {l('चिह्नित क्लिनिकल संकेत:', 'Detected Clinical Flags:')}
                </span>
                <ul className="list-disc list-inside space-y-0.5 text-secondary">
                  {flags.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 mt-4 items-center">
              <button
                type="button"
                onClick={() => openEmergencyModal({ source: 'triage_escalation', reason: `Triage ${tier} Alert`, flags })}
                className={`btn-emergency min-h-[48px] text-sm font-bold py-2.5 px-5 rounded-xl inline-flex items-center gap-2 cursor-pointer ${
                  isRed ? 'ring-2 ring-[#B42824]/30 animate-pulse-gentle' : ''
                }`}
              >
                <PhoneCall className="w-4 h-4" />
                <span>{toEnglishDigits('108')} {l('आपातकालीन / परिवार कॉल', 'Call SOS & Family')}</span>
              </button>

              <button
                type="button"
                onClick={handleEmergencySmsAndGps}
                disabled={isLocating}
                className="btn-secondary min-h-[48px] text-xs sm:text-sm font-bold py-2.5 px-4 rounded-xl inline-flex items-center gap-2 cursor-pointer"
                title="Send emergency SMS with GPS coordinates to 108"
              >
                <MessageSquare className="w-4 h-4 text-tier-red-text" />
                <span>{isLocating ? l('GPS प्राप्त कर रहे हैं…', 'Locating GPS…') : l('108 GPS / SMS भेजें', 'Send 108 GPS SMS')}</span>
              </button>

              <a
                href="tel:104"
                className="btn-secondary min-h-[48px] text-xs sm:text-sm font-bold py-2.5 px-4 rounded-xl inline-flex items-center gap-2"
              >
                <HeartHandshake className="w-4 h-4 text-forest dark:text-sage" />
                <span>{toEnglishDigits('104')} {l('स्वास्थ्य सलाह', 'Health Helpline')}</span>
              </a>

              <button
                type="button"
                onClick={() => setShowFinderModal(true)}
                className="btn-primary min-h-[48px] flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                <span>{l('नज़दीकी अस्पताल / PHC', 'Nearest PHC / Hospital')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMapModal(true)}
                className="btn-secondary min-h-[48px] flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
              >
                <Navigation className="w-4 h-4 text-terracotta" />
                <span>{l('पहाड़ी मार्ग मानचित्र', 'Transit Route Map')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Accessible Facility Finder Dialog */}
      <Dialog.Root open={showFinderModal} onOpenChange={setShowFinderModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs radix-dialog-overlay" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[90] w-[92vw] max-w-lg radix-dialog-content focus:outline-none">
            <Dialog.Title className="sr-only">Nearby Healthcare Facilities</Dialog.Title>
            <Dialog.Description className="sr-only">Locate nearby PHCs and emergency hospitals via GPS.</Dialog.Description>
            <NearbyFacilityFinder onClose={() => setShowFinderModal(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Accessible Hospital Route Map Dialog */}
      <Dialog.Root open={showMapModal} onOpenChange={setShowMapModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs radix-dialog-overlay" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[90] bg-surface text-primary w-[94vw] max-w-4xl rounded-3xl shadow-elevated overflow-hidden flex flex-col h-[80vh] border border-border-subtle radix-dialog-content focus:outline-none">
            <div className="flex items-center justify-between px-6 py-4 bg-surface-secondary border-b border-border-subtle">
              <div>
                <Dialog.Title className="font-serif font-bold text-lg sm:text-xl text-primary flex items-center gap-2">
                  <Navigation className="w-5 h-5 text-terracotta" />
                  <span>{l('पहाड़ी यात्रा मार्ग (District Hospital Route)', 'Mountain Transit Route (District Hospital)')}</span>
                </Dialog.Title>
                <Dialog.Description className="text-xs text-muted mt-0.5">
                  District Hospital Gopeshwar • {l('मार्ग व आपातकालीन पहुंच संदर्भ', 'Regional CHC referral transit view')}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="touch-target p-2 text-muted hover:text-primary hover:bg-surface rounded-full transition-colors cursor-pointer"
                  aria-label="Close route map"
                >
                  <X className="w-5 h-5" />
                </button>
              </Dialog.Close>
            </div>

            <div className="flex-1 w-full bg-surface">
              <iframe
                title="Hospital Route Map"
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d13770.835105267154!2d79.317585!3d30.407945!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39a79cfc4f7be33f%3A0x6790a618e9508bc5!2sDistrict%20Hospital%20Gopeshwar!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin"
                className="w-full h-full border-0"
                allowFullScreen=""
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>

            <div className="px-6 py-3.5 bg-surface-secondary border-t border-border-subtle">
              <p className="text-xs text-secondary leading-relaxed">
                <strong className="text-primary">{l('ध्यान दें:', 'Road Advisory:')}</strong>{' '}
                {l(
                  'पहाड़ी रास्तों पर मौसम का असर हो सकता है। बारिश या भूस्खलन की स्थिति में 108 ड्राइवर से संपर्क बनाए रखें।',
                  'Mountain transit times vary with rain or landslides. Keep in touch with 108 dispatch before departure.'
                )}
              </p>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
