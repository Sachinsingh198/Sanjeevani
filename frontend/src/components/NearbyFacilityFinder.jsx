import React, { useState } from 'react';
import { MapPin, Navigation, Loader2, AlertCircle } from 'lucide-react';

/**
 * NearbyFacilityFinder — one-tap "find help near me" for patients.
 * Uses browser geolocation, then opens Google Maps search centered on the
 * patient's location for PHCs/hospitals — no backend or API key needed.
 */
export default function NearbyFacilityFinder({ onClose }) {
  const [status, setStatus] = useState('idle'); // idle | locating | error
  const [errorMsg, setErrorMsg] = useState('');

  const handleFind = () => {
    if (!navigator.geolocation) {
      setStatus('error');
      setErrorMsg('Location services not supported in this browser.');
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const url = `https://www.google.com/maps/search/hospital+OR+PHC+OR+clinic/@${latitude},${longitude},14z`;
        window.open(url, '_blank', 'noopener,noreferrer');
        setStatus('idle');
        onClose?.();
      },
      (err) => {
        setStatus('error');
        setErrorMsg(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Please allow location access to find nearby centers.'
            : 'Could not determine your location. Please try again.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="clean-card p-6 shadow-card">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-xl bg-sage/10 text-sage flex items-center justify-center shrink-0">
          <MapPin className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <h3 className="font-serif font-bold text-lg text-primary">निकटतम स्वास्थ्य केंद्र / Find Nearby Centers</h3>
            {onClose && (
              <button 
                onClick={onClose}
                className="text-muted hover:text-primary text-xs font-semibold px-2.5 py-1 rounded-lg hover:bg-surface-secondary transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                ✕
              </button>
            )}
          </div>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            आपके वर्तमान स्थान के आधार पर सबसे नज़दीकी प्राथमिक स्वास्थ्य केंद्र (PHC), सामुदायिक केंद्र (CHC) या जिला अस्पताल की दिशा खोजें।
          </p>

          {status === 'error' && (
            <div className="flex items-start gap-2 mt-3 text-xs text-emergency bg-emergency/10 border border-emergency/20 px-3.5 py-2.5 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            onClick={handleFind}
            disabled={status === 'locating'}
            className="mt-4 btn-primary min-h-[48px] px-5 py-3 rounded-xl text-sm font-bold shadow-xs transition-all disabled:opacity-60 cursor-pointer"
          >
            {status === 'locating' ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> स्थान का पता लगा रहे हैं (Locating)…</>
            ) : (
              <><Navigation className="w-4 h-4" /> नज़दीकी केंद्र खोजें (Find Centers Near Me)</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
