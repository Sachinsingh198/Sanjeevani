import React, { useState, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Camera, Upload, X, Pill, Stethoscope, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import { scanMedicalImage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import toast from 'react-hot-toast';

export default function MedicalVisionModal({
  isOpen,
  onClose,
  conversationId,
  onScanComplete,
}) {
  const { lang, l } = useLanguage();
  const [scanType, setScanType] = useState('prescription_medicine');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error(l('कृपया एक वैध फोटो चुनें', 'Please choose a valid image file', 'Kripya ek valid photo chunein'));
        return;
      }
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      toast.error(l('कृपया पहले फोटो चुनें या लें', 'Please select or capture a photo first', 'Kripya pehle photo select karein ya lein'));
      return;
    }

    setAnalyzing(true);
    try {
      const result = await scanMedicalImage(selectedFile, scanType, lang, conversationId);
      toast.success(l('विश्लेषण पूर्ण हुआ', 'Analysis complete', 'Analysis complete ho gaya'));
      onScanComplete(result);
      onClose();
    } catch (err) {
      console.error('[Vision Scan Error]', err);
      toast.error(l('विश्लेषण विफल रहा, कृपया दोबारा प्रयास करें', 'Scan failed, please try again', 'Scan fail ho gaya, kripya dobara try karein'));
    } finally {
      setAnalyzing(false);
    }
  };

  const resetSelection = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs radix-dialog-overlay" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-lg clean-card border border-border-subtle shadow-card overflow-hidden flex flex-col max-h-[90vh] radix-dialog-content rounded-2xl focus:outline-none">
          
          {/* Header */}
          <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-surface-secondary">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-forest/10 text-forest dark:text-sage rounded-xl">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <Dialog.Title className="text-base font-bold text-primary">
                  {l('मेडिकल विज़न स्कैनर', 'Medical Vision Scanner', 'Medical Vision Scanner')}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-secondary">
                  {l('दवा पर्ची, स्ट्रिप या चकत्ते की फोटो स्कैन करें', 'Scan Rx, medicine strip or skin rash', 'Dawa parchi, strip ya rash ki photo scan karein')}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-secondary hover:text-primary transition-colors cursor-pointer"
                aria-label={l('बंद करें', 'Close', 'Band karein')}
              >
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* Body */}
          <div className="p-5 overflow-y-auto space-y-4">
            
            {/* Scan Mode Toggle */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-secondary mb-2">
                {l('स्कैन का प्रकार चुनें', 'Select Scan Mode', 'Scan Ka Type Chunein')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScanType('prescription_medicine')}
                  className={`flex items-center gap-2 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    scanType === 'prescription_medicine'
                      ? 'border-forest bg-forest/10 text-forest dark:text-sage shadow-xs'
                      : 'border-border-subtle text-secondary hover:border-forest/40'
                  }`}
                >
                  <Pill className="w-4 h-4 shrink-0" />
                  <span className="truncate">{l('दवा / पर्ची (Rx)', 'Medicine / Strip', 'Dawa / Parchi')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScanType('symptom_skin')}
                  className={`flex items-center gap-2 p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    scanType === 'symptom_skin'
                      ? 'border-forest bg-forest/10 text-forest dark:text-sage shadow-xs'
                      : 'border-border-subtle text-secondary hover:border-forest/40'
                  }`}
                >
                  <Stethoscope className="w-4 h-4 shrink-0" />
                  <span className="truncate">{l('त्वचा / लक्षण', 'Skin / Rash', 'Skin / Lakshan')}</span>
                </button>
              </div>
            </div>

            {/* Upload or Capture Preview Area */}
            <div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className="hidden"
              />

              {!previewUrl ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer border-2 border-dashed border-border-subtle hover:border-forest rounded-2xl p-6 flex flex-col items-center justify-center text-center transition-all bg-surface-secondary hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <div className="p-3 bg-surface rounded-full shadow-xs text-forest dark:text-sage mb-3">
                    <Camera className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-bold text-primary">
                    {l('कैमरा से फोटो लें या गैलरी से चुनें', 'Take a photo or choose from gallery', 'Camera se photo lein ya gallery se chunein')}
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    {l('PNG, JPG या WEBP (स्पष्ट और अच्छी रोशनी में)', 'PNG, JPG or WEBP (Clear & well lit)', 'PNG, JPG ya WEBP (Saaf roshni mein)')}
                  </p>
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden border border-border-subtle bg-surface-secondary">
                  <img
                    src={previewUrl}
                    alt="Medical scan preview"
                    className="w-full max-h-60 object-contain mx-auto"
                  />
                  <button
                    onClick={resetSelection}
                    className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors cursor-pointer"
                    title="Remove"
                    aria-label="Remove image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Clinical Guidance note */}
            <div className="flex items-start gap-2 p-3 bg-surface-secondary border border-border-subtle rounded-xl text-xs text-secondary">
              <AlertCircle className="w-4 h-4 text-forest shrink-0 mt-0.5" />
              <p>
                {scanType === 'prescription_medicine'
                  ? l('दवा का नाम (उदा. Paracetamol 500mg, Amoxicillin आदि) और खुराक वाली साइड साफ रोशनी में स्कैन करें। डॉ. संजीवनी दवा का पूरा विवरण, डॉक्टर की अनुशंसित खुराक, समय और काढ़े के साथ इंटरेक्शन बताएंगी।', 'Scan the side with printed medicine name (e.g. Paracetamol 500mg, Amoxicillin) and dosage. Dr. Sanjeevani will identify what the medicine is for, doctor dosage recommendations, timings, and Ayurvedic interactions.', 'Dawa ka naam aur mg wali printed side scan karein.')
                  : l('प्रभावित त्वचा या चकत्ते को प्राकृतिक रोशनी में केंद्र में रखकर फोटो लें। संजीवनी का कंप्यूटर विज़न एरिथेमा (लालिमा) और खुरदरेपन की जांच कर प्राथमिक फर्स्ट-एड व सलाह देगा।', 'Center the affected skin rash or lesion in clear daylight. Sanjeevani computer vision will evaluate erythema index (redness) and border scaling for triage.', 'Twacha ke rash ko roshni me center karke photo lein.')}
              </p>
            </div>

          </div>

          {/* Footer */}
          <div className="p-4 border-t border-border-subtle flex items-center justify-end gap-2 bg-surface-secondary">
            <Dialog.Close asChild>
              <button
                type="button"
                disabled={analyzing}
                className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer min-h-[40px]"
              >
                {l('रद्द करें', 'Cancel', 'Cancel')}
              </button>
            </Dialog.Close>

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!selectedFile || analyzing}
              className={`btn-primary flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs cursor-pointer min-h-[40px] ${
                !selectedFile || analyzing ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{l('विश्लेषण हो रहा है...', 'Analyzing...', 'Analyze ho raha hai...')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{l('स्कैन और विश्लेषण करें', 'Scan & Analyze', 'Scan & Analyze Karein')}</span>
                </>
              )}
            </button>
          </div>

        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
