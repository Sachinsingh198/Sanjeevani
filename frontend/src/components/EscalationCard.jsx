import React, { useState, useEffect } from 'react';
import { PhoneCall, Navigation, AlertOctagon, HeartHandshake, X, MapPin, MessageSquare, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import NearbyFacilityFinder from './NearbyFacilityFinder';

export default function EscalationCard({ tier, flags = [] }) {
  const isRed = tier === 'Red';
  const [showMapModal, setShowMapModal] = useState(false);
  const [showFinderModal, setShowFinderModal] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Calm-but-urgent Red tier safety trigger (<300ms haptic feedback)
  useEffect(() => {
    if (isRed && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate([100, 50, 100, 50, 200]);
      } catch { /* graceful ignore */ }
    }
  }, [isRed]);

  const handleEmergencySmsAndGps = () => {
    setIsLocating(true);

    const dispatchPayload = (lat, lon) => {
      const flagSummary = flags.length > 0 ? ` Gambhir lakshan: ${flags.join(', ')}.` : '';
      const text = `🚨 आपातकालीन 108 एम्बुलेंस अनुरोध (EMERGENCY 108 AMBULANCE DISPATCH): Chamoli/Gopeshwar Uttarakhand. Triage Tier: ${tier}.${flagSummary} GPS: ${lat}° N, ${lon}° E. Kripya turant ambulance bhejein.`;

      // Copy triage packet to clipboard
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text);
        toast.success('आपातकालीन GPS व ट्राइएज संदेश कॉपी हो गया! 📋');
      }

      // Open pre-filled SMS intent
      window.location.href = `sms:108?body=${encodeURIComponent(text)}`;
      setIsLocating(false);
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(4);
          const lon = pos.coords.longitude.toFixed(4);
          dispatchPayload(lat, lon);
        },
        () => {
          // Gopeshwar / Chamoli headquarters fallback coordinates
          dispatchPayload('30.4079', '79.3176');
        },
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
        className={`p-4 md:p-5 rounded-2xl border-2 my-3 shadow-card transition-all relative overflow-hidden ${
        isRed
          ? 'bg-gradient-to-br from-emergency/15 via-surface to-surface border-emergency text-emergency shadow-lg'
          : 'bg-surface border-warning text-warning'
      }`}>
        <div className="flex items-start gap-3.5">
          <div className={`p-2.5 rounded-xl text-white shrink-0 shadow-xs ${isRed ? 'bg-emergency' : 'bg-warning'}`}>
            <AlertOctagon className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h4 className="font-serif font-bold text-base md:text-lg text-primary">
              {isRed ? '🚨 आपातकाल चेतावनी (Immediate Emergency Alert)' : '⚠️ चिकित्सकीय मूल्यांकन अनुशंसित (Clinical Assessment Recommended)'}
            </h4>
            <p className="text-xs md:text-sm text-primary mt-1 font-medium leading-relaxed">
              {isRed
                ? 'हमारे क्लिनिकल इंजन ने गंभीर लक्षणों की पहचान की है। घरेलू नुस्खों पर निर्भर न रहें — तुरंत अस्पताल जाएं या 108 डायल करें।'
                : 'ये लक्षण 24 घंटे के भीतर पीएचसी डॉक्टर को दिखाने आवश्यक हैं।'}
            </p>

            {flags.length > 0 && (
              <div className="mt-3 text-xs bg-surface-secondary p-3 rounded-xl border border-border-subtle text-primary">
                <span className="font-bold text-xs uppercase tracking-wider block mb-1 text-warning">
                  Clinical Flags / गंभीर संकेत:
                </span>
                <ul className="list-disc list-inside space-y-0.5">
                  {flags.map((f, i) => <li key={i}>{f}</li>)}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 mt-4 items-center">
              <a
                href="tel:108"
                className={`btn-emergency min-h-[48px] text-sm sm:text-base font-bold py-2.5 px-5 rounded-xl shadow-md inline-flex items-center gap-2 transform active:scale-95 transition-all ${
                  isRed ? 'scale-[1.03] ring-2 ring-emergency/50 animate-pulse-gentle' : ''
                }`}
              >
                <PhoneCall className="w-5 h-5 animate-pulse" />
                <span>🚨 108 एम्बुलेंस (Call 108)</span>
              </a>

              {/* Emergency SMS / Copy GPS Payload */}
              <button
                type="button"
                onClick={handleEmergencySmsAndGps}
                disabled={isLocating}
                className="btn-secondary min-h-[48px] text-xs sm:text-sm font-bold py-2.5 px-4 rounded-xl border-emergency/40 text-emergency hover:bg-emergency/10 inline-flex items-center gap-2"
                title="Send pre-filled emergency SMS with GPS coordinates to 108"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{isLocating ? 'GPS प्राप्त कर रहे हैं…' : '108 आपातकालीन SMS / GPS'}</span>
              </button>

              <a
                href="tel:104"
                className="btn-secondary min-h-[48px] text-xs sm:text-sm font-bold py-2.5 px-4 rounded-xl inline-flex items-center gap-2"
              >
                <HeartHandshake className="w-4 h-4 text-gold-warm" />
                <span>📞 104 स्वास्थ्य सलाह</span>
              </a>
              <button
                type="button"
                onClick={() => setShowFinderModal(true)}
                className="min-h-[48px] flex items-center gap-2 bg-sage hover:bg-sage/90 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                <span>🏥 नज़दीकी स्वास्थ्य केंद्र</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMapModal(true)}
                className="min-h-[48px] flex items-center gap-2 bg-card border border-border-subtle text-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs hover:bg-surface transition-colors cursor-pointer"
              >
                <Navigation className="w-4 h-4 text-gold-warm" />
                <span>🗺️ अस्पताल मार्ग (Route)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Facility Finder Modal */}
      {showFinderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-lg relative animate-fadeIn">
            <NearbyFacilityFinder onClose={() => setShowFinderModal(false)} />
            <button
              onClick={() => setShowFinderModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-surface text-muted hover:text-primary touch-target cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Hospital Route Map Modal */}
      {showMapModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-surface text-primary w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[80vh] border border-border-subtle">

            <div className="flex items-center justify-between px-6 py-4 bg-card border-b border-border-subtle">
              <div>
                <h3 className="font-serif font-bold text-xl text-primary flex items-center gap-2">
                  <Navigation className="w-5 h-5 text-gold-warm" />
                  Pahadi Yatra Route (Mountain Transit Route)
                </h3>
                <p className="text-xs text-muted font-sans mt-0.5">
                  District Hospital Gopeshwar Route • Anumanit Samay: ~42 mins
                </p>
              </div>
              <button
                onClick={() => setShowMapModal(false)}
                className="touch-target p-2 text-muted hover:text-rose-soft hover:bg-surface rounded-full transition-all cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-6 h-6" />
              </button>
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

            <div className="px-6 py-4 bg-card border-t border-border-subtle">
              <p className="text-xs text-muted leading-relaxed font-sans">
                <strong className="text-primary">Dhyan Dein:</strong> Pahadi raasto par mausam ka asar ho sakta hai. Agar baarish ya landslide ki soochana ho to 108 driver se sampark banaye rakhein.
              </p>
            </div>

          </div>
        </div>
      )}
    </>
  );
}
