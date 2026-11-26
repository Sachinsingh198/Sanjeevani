import React, { useState } from 'react';
import { MapPin, Navigation, Building2, AlertCircle, PhoneCall } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function NearbyFacilityFinder({ onClose }) {
  const { l, toEnglishDigits } = useLanguage();
  const [status, setStatus] = useState('idle'); // idle | locating | error
  const [errorMsg, setErrorMsg] = useState('');

  const handleFind = () => {
    if (!navigator.geolocation) {
      setStatus('error');
      setErrorMsg(l('आपके ब्राउज़र में लोकेशन सेवा उपलब्ध नहीं है।', 'Location services are not supported in this browser.'));
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const url = `https://www.google.com/maps/search/hospital+OR+PHC+OR+CHC/@${latitude},${longitude},14z`;
        window.open(url, '_blank', 'noopener,noreferrer');
        setStatus('idle');
        onClose?.();
      },
      (err) => {
        setStatus('error');
        setErrorMsg(
          err.code === err.PERMISSION_DENIED
            ? l('लोकेशन अनुमति नहीं मिली। कृपया ब्राउज़र में लोकेशन ऑन करें।', 'Location permission denied. Please allow location access to find nearby centers.')
            : l('आपकी लोकेशन प्राप्त नहीं हो सकी। कृपया नीचे दिए गए नजदीकी विकल्प देखें।', 'Could not determine your location. Please check regional hospitals below or try again.')
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="clean-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-base sm:text-lg text-primary">
              {l('नज़दीकी अस्पताल / PHC खोजें', 'Find Nearest PHC / Hospital')}
            </h3>
            <p className="text-xs text-secondary">
              {l('आपके GPS स्थान के पास सरकारी व आपातकालीन केंद्र', 'Government & emergency care centers near your GPS location')}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-muted hover:text-primary px-3 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle cursor-pointer"
          >
            {l('बंद करें', 'Close')}
          </button>
        )}
      </div>

      {status === 'error' && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-tier-yellow-text text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={handleFind}
          disabled={status === 'locating'}
          className="btn-primary flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm inline-flex items-center justify-center gap-2 min-h-[48px] cursor-pointer disabled:opacity-60"
        >
          <Navigation className={`w-4 h-4 ${status === 'locating' ? 'animate-spin' : ''}`} />
          <span>
            {status === 'locating'
              ? l('लोकेशन खोजी जा रही है...', 'Detecting GPS location...')
              : l('मैप पर नज़दीकी PHC / अस्पताल खोलें', 'Open Nearby Hospitals on Map')}
          </span>
        </button>

        <a
          href="tel:104"
          className="btn-secondary py-3 px-4 rounded-xl text-xs sm:text-sm inline-flex items-center justify-center gap-2 min-h-[48px]"
        >
          <PhoneCall className="w-4 h-4 text-forest dark:text-sage" />
          <span>{l('104 से केंद्र पूछें', `Call ${toEnglishDigits('104')} Directory`)}</span>
        </a>
      </div>

      <p className="text-xs text-muted flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-terracotta shrink-0" />
        <span>{l('उत्तराखंड क्षेत्र: गोपेश्वर, जोशीमठ, कर्णप्रयाग व नजदीकी CHC/PHC मैपिंग सक्रिय', 'Active coverage for Chamoli, Rudraprayag, Tehri & statewide PHC/CHC centers')}</span>
      </p>
    </div>
  );
}
