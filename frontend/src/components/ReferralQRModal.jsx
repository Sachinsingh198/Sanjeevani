import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  X, QrCode, Download, Printer, ShieldCheck, Stethoscope,
  Copy, Check, Share2, AlertCircle, PhoneCall
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../context/LanguageContext';
import { toEnglishDigits } from '../lib/i18n';

/**
 * ReferralQRModal — Generates an official PHC / CHC Doctor Referral QR Code
 * containing consultation token, triage tier, and clinical summary for instant
 * front-desk scanning at Uttarakhand government clinics.
 */
export default function ReferralQRModal({
  isOpen,
  onClose,
  consultation = {},
  patientName = 'Sanjeevani Patient'
}) {
  const [copied, setCopied] = useState(false);
  const { lang, l } = useLanguage();

  const convId = consultation.conversationId || 'demo-session';
  const tier = consultation.tier || 'Green';
  const summary = consultation.summary || 'Clinical Triage Assessment';
  const dateRaw = consultation.updatedAt ? new Date(consultation.updatedAt) : new Date();
  const dateStr = toEnglishDigits(
    dateRaw.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  );

  const referralPayload = JSON.stringify({
    app: 'Sanjeevani-2.0',
    type: 'PHC_REFERRAL',
    id: convId,
    tier: tier,
    patient: patientName,
    date: dateStr,
    summary: summary,
    protocol: 'MTS-India',
  });

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(referralPayload)}`;

  const handleCopyToken = () => {
    navigator.clipboard?.writeText(convId);
    setCopied(true);
    toast.success(l('सत्र टोकन कॉपी हो गया!', 'Session Token copied successfully!', 'Session Token copy ho gaya!'));
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const isRed = tier === 'Red';
  const isYellow = tier === 'Yellow';

  const tierLabel = isRed
    ? l('तत्काल रेफरल', 'Emergency Immediate Referral', 'Tatkal Referral')
    : isYellow
    ? l('आशा / क्लिनिक जांच', 'ASHA / Clinic Review', 'ASHA / Clinic Jaanch')
    : l('सामान्य परामर्श', 'Routine Advice', 'Aam Salah');

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs radix-dialog-overlay" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-md clean-card border border-border-subtle shadow-card overflow-hidden radix-dialog-content rounded-2xl focus:outline-none select-text">
          {/* Header Strip */}
          <div className={`px-5 py-4 border-b flex items-center justify-between ${
            isRed ? 'bg-emergency/10 border-emergency/20' :
            isYellow ? 'bg-warning/10 border-warning/20' :
            'bg-forest/10 border-forest/20'
          }`}>
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs ${
                isRed ? 'bg-emergency' : isYellow ? 'bg-warning text-white' : 'bg-forest'
              }`}>
                <QrCode className="w-4 h-4" />
              </div>
              <div>
                <Dialog.Title className="font-serif font-bold text-sm text-primary">
                  {l('प्राथमिक स्वास्थ्य केंद्र रेफरल पास', 'PHC Doctor Referral Pass', 'PHC Doctor Referral Pass')}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-secondary">
                  Uttarakhand Health Informatics • Gopeshwar CHC
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-secondary hover:text-primary transition-colors cursor-pointer"
                aria-label={l('बंद करें', 'Close', 'Band karein')}
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Modal Body */}
          <div className="p-5 sm:p-6 space-y-4 text-center">
            
            {/* Triage Badge */}
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
              isRed ? 'bg-emergency/10 text-emergency border-emergency/30' :
              isYellow ? 'bg-warning/10 text-warning border-warning/30' :
              'bg-forest/10 text-forest dark:text-sage border-forest/30'
            }`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{l('प्राथमिकता स्तर', 'Triage Tier', 'Triage Tier')}: {tier} • {tierLabel}</span>
            </div>

            {/* QR Code Container */}
            <div className="flex justify-center my-2">
              <div className="p-3 bg-white rounded-xl border border-border-subtle shadow-xs inline-block">
                <img
                  src={qrImageUrl}
                  alt="Doctor Referral QR Code"
                  className="w-48 h-48 sm:w-52 sm:h-52 object-contain rounded-lg"
                  loading="eager"
                />
              </div>
            </div>

            <p className="text-xs text-secondary max-w-xs mx-auto">
              {l(
                'प्राथमिक स्वास्थ्य केंद्र या अस्पताल काउंटर पर डॉक्टर या स्वास्थ्य कार्यकर्ता को यह कोड स्कैन कराएं।',
                'Present this QR pass to the attending clinician or desk at the primary health centre for immediate triage.',
                'PHC ya hospital counter par doctor ya ASHA karyakarta ko yeh code scan karayein.'
              )}
            </p>

            {/* Clinical Summary Snippet */}
            <div className="p-3 bg-surface-secondary rounded-xl text-left border border-border-subtle space-y-1 text-xs">
              <div className="flex justify-between items-center text-xs text-secondary">
                <span>{l('रोगी', 'Patient', 'Mareez')}: <strong>{patientName}</strong></span>
                <span>{l('दिनांक', 'Date', 'Date')}: {dateStr}</span>
              </div>
              <p className="font-semibold text-primary line-clamp-2">
                {summary}
              </p>
              <div className="pt-1 flex items-center justify-between text-xs text-secondary font-mono">
                <span className="truncate max-w-[200px]">ID: {convId}</span>
                <button
                  type="button"
                  onClick={handleCopyToken}
                  className="inline-flex items-center gap-1 text-forest dark:text-sage hover:underline cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-forest dark:text-sage" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? l('कॉपी हो गया', 'Copied', 'Copied') : l('आईडी कॉपी करें', 'Copy ID', 'ID copy karein')}</span>
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handlePrint}
                className="btn-secondary flex-1 py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{l('पास प्रिंट करें', 'Print Pass', 'Pass Print Karein')}</span>
              </button>
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="btn-primary flex-1 py-2.5 px-3 rounded-xl text-xs cursor-pointer min-h-[40px]"
                >
                  {l('पूर्ण (बंद करें)', 'Close', 'Band Karein')}
                </button>
              </Dialog.Close>
            </div>

            {isRed && (
              <div className="pt-1 text-xs text-emergency font-bold flex items-center justify-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
                <span>{l('आपातकालीन स्थिति में तुरंत 108 पर कॉल करें', 'In emergency, immediately dial 108 ambulance', 'Aapatkal mein turant 108 par call karein')}</span>
              </div>
            )}

          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
