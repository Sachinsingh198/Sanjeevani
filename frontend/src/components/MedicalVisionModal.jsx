import React, { useState, useRef, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Camera,
  Upload,
  X,
  Pill,
  Stethoscope,
  Sparkles,
  Loader2,
  AlertCircle,
  Wand2,
} from 'lucide-react';
import { scanMedicalImage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import toast from 'react-hot-toast';

export default function MedicalVisionModal({
  isOpen,
  onClose,
  conversationId,
  patientContext = null,
  onScanComplete,
  initialScanType = 'auto',
  initialFile = null,
  preferredLanguage = null,
}) {
  const { lang, l } = useLanguage();
  const [scanType, setScanType] = useState(initialScanType || 'auto');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [userQuestion, setUserQuestion] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setScanType(initialScanType || 'auto');
      if (initialFile && initialFile.type?.startsWith('image/')) {
        setSelectedFile(initialFile);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(initialFile);
        });
      }
    }
  }, [isOpen, initialScanType, initialFile]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error(l('कृपया एक वैध फोटो चुनें', 'Please choose a valid image file', 'Kripya ek valid photo chunein'));
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
    if (e.target) e.target.value = '';
  };

  const resetSelection = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      toast.error(l('कृपया पहले फोटो चुनें या लें', 'Please select or capture a photo first', 'Kripya pehle photo select karein ya lein'));
      return;
    }

    setAnalyzing(true);
    try {
      const effectiveLang = preferredLanguage || lang;
      const result = await scanMedicalImage(
        selectedFile,
        scanType,
        effectiveLang,
        conversationId,
        userQuestion,
        patientContext
      );
      toast.success(l('एआई वर्गीकरण व जांच पूर्ण हुई', 'Vision AI classification complete', 'Analysis complete ho gaya'));
      onScanComplete?.({ ...result, user_question: userQuestion.trim() });
      resetSelection();
      setUserQuestion('');
      onClose?.();
    } catch (err) {
      console.error('[Vision Scan Error]', err);
      toast.error(l('विश्लेषण विफल रहा, कृपया दोबारा प्रयास करें', 'Scan failed, please try again', 'Scan fail ho gaya, kripya dobara try karein'));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs radix-dialog-overlay" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-lg clean-card border border-border-subtle shadow-card overflow-hidden flex flex-col max-h-[92vh] radix-dialog-content rounded-2xl focus:outline-none">
          {/* Header */}
          <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-surface-secondary">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-forest/10 text-forest dark:text-sage rounded-xl">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <Dialog.Title className="text-base font-bold text-primary">
                  {l('मल्टीमॉडल एआई विज़न स्कैनर', 'Multimodal Vision Classifier', 'Medical Vision Scanner')}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-secondary">
                  {l(
                    'त्वचा, शरीर का अंग, चोट, दवा स्ट्रिप या पर्ची की स्पष्ट पहचान',
                    'AI classification for skin, body parts, injuries, or medicine strips',
                    'Twacha, body part ya dawa strip ki AI pahchan'
                  )}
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
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
            {/* Scan Mode Toggle */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-secondary mb-2">
                {l('पहचान मोड चुनें', 'Classification Mode', 'Scan Ka Type Chunein')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setScanType('auto')}
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer text-center ${
                    scanType === 'auto'
                      ? 'border-forest bg-forest/10 dark:border-sage/50 dark:bg-sage-wash text-forest dark:text-sage shadow-xs'
                      : 'border-border-subtle text-secondary hover:border-forest/40 dark:hover:border-sage/40'
                  }`}
                >
                  <Wand2 className="w-4 h-4 shrink-0" />
                  <span>{l('ऑटो-पहचान', 'Smart Auto')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScanType('prescription_medicine')}
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer text-center ${
                    scanType === 'prescription_medicine'
                      ? 'border-forest bg-forest/10 dark:border-sage/50 dark:bg-sage-wash text-forest dark:text-sage shadow-xs'
                      : 'border-border-subtle text-secondary hover:border-forest/40 dark:hover:border-sage/40'
                  }`}
                >
                  <Pill className="w-4 h-4 shrink-0" />
                  <span>{l('दवा / पर्ची', 'Medicine Strip')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScanType('symptom_skin')}
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer text-center ${
                    scanType === 'symptom_skin'
                      ? 'border-forest bg-forest/10 dark:border-sage/50 dark:bg-sage-wash text-forest dark:text-sage shadow-xs'
                      : 'border-border-subtle text-secondary hover:border-forest/40 dark:hover:border-sage/40'
                  }`}
                >
                  <Stethoscope className="w-4 h-4 shrink-0" />
                  <span>{l('त्वचा / अंग', 'Skin / Body')}</span>
                </button>
              </div>
            </div>

            {/* Upload or Camera Capture */}
            <div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className="hidden"
              />
              <input
                type="file"
                ref={cameraInputRef}
                onChange={handleFileChange}
                accept="image/*"
                capture="environment"
                className="hidden"
              />

              {!previewUrl ? (
                <div className="border-2 border-dashed border-border-subtle rounded-2xl p-5 flex flex-col items-center justify-center text-center bg-surface-secondary space-y-3">
                  <div className="p-3 bg-surface rounded-full shadow-xs text-forest dark:text-sage">
                    <Camera className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-primary">
                      {l('कैमरा से फोटो लें या गैलरी से चुनें', 'Capture photo or upload from device')}
                    </p>
                    <p className="text-xs text-secondary mt-0.5">
                      {l('PNG, JPG या WEBP (स्पष्ट व अच्छी रोशनी में)', 'Well-lit crisp photo works best for accurate classification')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="btn-primary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{l('कैमरा खोलें', 'Take Photo')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{l('गैलरी / फ़ाइल', 'Upload Image')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden border border-border-subtle bg-surface-secondary">
                  <img
                    src={previewUrl}
                    alt="Medical scan preview"
                    className="w-full max-h-56 object-contain mx-auto"
                  />
                  <button
                    type="button"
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

            {/* Optional User Context / Prompt Box (Gemini / ChatGPT style) */}
            <div>
              <label className="block text-xs font-bold text-secondary mb-1">
                {l('इस फोटो से जुड़ा सवाल या लक्षण लिखें (वैकल्पिक)', 'Ask a question or add context (Optional)')}
              </label>
              <input
                type="text"
                value={userQuestion}
                onChange={(e) => setUserQuestion(e.target.value)}
                maxLength={250}
                placeholder={
                  scanType === 'prescription_medicine'
                    ? l('जैसे: यह दवा किस काम आती है और दिन में कितनी बार लें?', 'e.g. What is this strip for and when to take it?')
                    : l('जैसे: 3 दिन से हाथ पर खुजली/सूजन है, यह क्या हो सकता है?', 'e.g. Itchy patch on arm for 3 days — what could this be?')
                }
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-surface-secondary text-xs text-primary focus:outline-none focus:border-forest"
              />
            </div>

            {/* Guidance Note */}
            <div className="flex items-start gap-2 p-3 bg-surface-secondary border border-border-subtle rounded-xl text-xs text-secondary">
              <AlertCircle className="w-4 h-4 text-forest shrink-0 mt-0.5" />
              <p>
                {scanType === 'prescription_medicine'
                  ? l(
                      'दवा के नाम, सॉल्ट व खुराक वाली साइड की साफ फोटो लें। एआई + MCP फार्मेसी टूल सक्रिय सॉल्ट, खुराक और आयुर्वेदिक अंतर की पुष्टि करेंगे।',
                      'Photograph the printed drug/salt side clearly. Vision AI + Medical MCP tools verify active salts, dosage safety, and Ayurvedic interactions.'
                    )
                  : l(
                      'प्रभावित त्वचा, सूजन, घाव या शरीर के अंग को साफ रोशनी में केंद्रित करें। यह प्रारंभिक एआई वर्गीकरण है — गंभीर स्थिति में डॉक्टर या 108 से संपर्क करें।',
                      'Keep skin rash, swelling, eye/oral area, or injury clearly framed in bright light. This provides preliminary multimodal classification alongside PHC triage guidance.'
                    )}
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
                  <span>{l('एआई विश्लेषण जारी है...', 'Classifying Image...', 'Analyze ho raha hai...')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{l('पहचानें और विश्लेषण करें', 'Classify & Analyze', 'Scan & Analyze Karein')}</span>
                </>
              )}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
