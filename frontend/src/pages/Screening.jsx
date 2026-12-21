import { useJournal } from '../journey/JournalProvider';
import FluidSelection from '../components/visuals/FluidSelection';
import Liquid from '../components/visuals/Liquid';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Eye, CheckCircle2, ShieldCheck, RefreshCw, FlaskConical, AlertCircle, Sparkles, Upload, Volume2, PhoneCall, Download, Activity, Layers, Sun, Copy, Check, Timer, Film } from 'lucide-react';
import toast from 'react-hot-toast';
import { speakText } from '../api/voiceClient';
import { runEdgeDiagnosticScreening, downloadAbdmFhirBundle } from '../api/screeningClient';
import PageVoiceGuide from '../components/PageVoiceGuide';
import BackButton from '../components/BackButton';
import SuccessCheckmark from '../components/SuccessCheckmark';
import VideoGuidePlayer from '../components/VideoGuidePlayer';
import { ScreeningGuideSVG } from '../components/visuals/HimalayanVisuals';
import { useLanguage } from '../context/LanguageContext';
import { useEmergency } from '../context/EmergencyContext';
import { Button } from '../design-system/primitives/Button';

const formatDate = (date) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Screening() {
  const { add } = useJournal();
  const { lang, l, isEnglish, toEnglishDigits } = useLanguage();
  const { openEmergencyModal } = useEmergency();
  const [screeningType, setScreeningType] = useState('ANEMIA');
  const [skinCenter, setSkinCenter] = useState({ x: 50, y: 50 });
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [symptomNote, setSymptomNote] = useState('');
  const [symptomDate, setSymptomDate] = useState('');
  const [result, setResult] = useState(null);
  const [activeStep, setActiveStep] = useState(1);
  const [showAnnotated, setShowAnnotated] = useState(true);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isDemoSample, setIsDemoSample] = useState(false);
  const [screeningError, setScreeningError] = useState(null);

  // Live camera enhancements: lighting meter & capture countdown
  const cameraRequest = useRef(0);
  const meter = useRef(null);
  const [brightness, setBrightness] = useState(null);
  const lightingLabel = brightness == null ? l('रोशनी का माप उपलब्ध नहीं', 'Brightness unavailable')
    : brightness < 65 ? l('कम रोशनी', 'Low brightness')
    : brightness > 215 ? l('तेज़ रोशनी', 'High brightness')
    : l('मध्यम रोशनी', 'Moderate brightness');

  function sampleImage(image) {
    try {
      if (!meter.current) {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 36;
        meter.current = canvas.getContext('2d', { willReadFrequently: true });
      }
      const ctx = meter.current;
      ctx.drawImage(image, 0, 0, 48, 36);
      const { data } = ctx.getImageData(0, 0, 48, 36);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        sum += data[i] * .299 + data[i+1] * .587 + data[i+2] * .114;
      }
      setBrightness(Math.round(sum / (data.length / 4)));
    } catch {
      setBrightness(null);
    }
  }
  const [countdown, setCountdown] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [showCaptureVideo, setShowCaptureVideo] = useState(false);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const lightingIntervalRef = useRef(null);
  const countdownTimerRef = useRef(null);

  // Screening modalities metadata
  const modalities = {
    ANEMIA: {
      title: l('खून की कमी', 'Anemia Screening'),
      subtitle: l('कंजंक्टिवा पेलोर • एरिथेमा इंडेक्स', 'Palpebral Conjunctiva Pallor • CIELAB Erythema Index'),
      icon: Eye,
      guideText: l('आंख की नीचे वाली पलक को हल्के से नीचे खींचिए ताकि गुलाबी हिस्सा साफ दिखे। प्राकृतिक रोशनी में बिना फ्लैश के फोटो लें।', 'Gently pull down lower eyelid to expose the pink conjunctiva. Capture in natural daylight without flash.'),
      placeholderSample: 'anemia'
    },
    JAUNDICE: {
      title: l('पीलिया जांच', 'Jaundice Screening'),
      subtitle: l('स्क्लेरल इक्टेरस • रंग माप', 'Scleral Icterus • Eye color measurement'),
      icon: Activity,
      guideText: l('आंख के सफेद भाग की साफ तस्वीर लें। सूरज की प्राकृतिक रोशनी में कैमरे के सामने सीधे देखें।', 'Capture a clear image of the white of the eye. Look straight at the camera in natural daylight.'),
      placeholderSample: 'jaundice'
    },
    ORAL: {
      title: l('मुख रोग', 'Oral Lesions Screening'),
      subtitle: l('ल्यूकोप्लाकिया सफेद चकत्ते • म्यूकोसा जांच', 'Leukoplakia White Patches • Tobacco Mucosa Screening'),
      icon: FlaskConical,
      guideText: l('मुंह खोल कर गाल के अंदर की दीवार या जीभ पर बने सफेद धब्बे पर कैमरा फोकस करें।', 'Open mouth and focus camera clearly on inner cheek or tongue lesion.'),
      placeholderSample: 'oral'
    },
    SKIN: {
      title: l('त्वचा रोग', 'Skin Lesions Screening'),
      subtitle: l('तस्वीर का रंग', 'Selected-area color measurement'),
      icon: Layers,
      guideText: l('प्रभावित त्वचा के क्षेत्र को साफ रोशनी में रखें। दाद या चकत्ते के घेरे को केंद्रित करें।', 'Keep the affected skin area in bright light. Center the lesion in frame.'),
      placeholderSample: 'skin'
    }
  };

  // Stop webcam stream when unmounting or toggling off
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && streamRef.current) stopCamera();
      else if (document.hidden) cameraRequest.current++;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopCamera();
    };
  }, []);

  // Ensure stream is attached to video element as soon as isCameraActive mounts the video
  useEffect(() => {
    if (isCameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch((err) => {
        console.warn('Video auto-play warning:', err);
      });

      // Start lighting analysis loop (every 600ms)
      if (lightingIntervalRef.current) clearInterval(lightingIntervalRef.current);
      lightingIntervalRef.current = setInterval(() => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        sampleImage(videoRef.current);
      }, 600);
    } else {
      if (lightingIntervalRef.current) clearInterval(lightingIntervalRef.current);
    }
  }, [isCameraActive]);

  const stopCamera = () => {
    cameraRequest.current++;
    setBrightness(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (lightingIntervalRef.current) clearInterval(lightingIntervalRef.current);
    if (countdownTimerRef.current) clearTimeout(countdownTimerRef.current);
    setCountdown(null);
    setIsCameraActive(false);
  };

  const startCamera = async () => {
    const id = ++cameraRequest.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      });
      if (id !== cameraRequest.current || document.hidden) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', stopCamera, { once: true });
      streamRef.current = stream;
      setIsCameraActive(true);
      setSelectedImage(null);
      setSelectedFile(null);
      setResult(null);
      setActiveStep(2);
      toast.success(l('कैमरा सक्रिय हुआ', 'Camera activated', 'Camera sakriya hua'));
    } catch (err) {
      if (id !== cameraRequest.current) return;
      console.error('Camera access error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        toast.error(l('कैमरा अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग्स में कैमरा अनुमति दें।', 'Camera permission denied. Please allow camera in browser settings.', 'Camera permission nahi mili. Kripya browser settings mein camera allow karein.'));
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        toast.error(l('कोई कैमरा डिवाइस नहीं मिला। कृपया तस्वीर अपलोड करें।', 'No camera device found. Please upload an image.', 'Koi camera device nahi mila. Kripya tasveer upload karein.'));
      } else {
        toast.error(l(`कैमरा शुरू नहीं हो सका (${err.message || 'Error'})। कृपया तस्वीर अपलोड करें।`, `Could not start camera (${err.message || 'Error'}). Please upload an image.`, `Camera shuru nahi ho saka (${err.message || 'Error'}). Kripya tasveer upload karein.`));
      }
      setIsCameraActive(false);
    }
  };

  const executeCapture = () => {
    if (videoRef.current?.readyState < 2 || !videoRef.current) return;
    const id = cameraRequest.current;
    const v = videoRef.current;
    const width = v.videoWidth || 640;
    const height = v.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(v, 0, 0, width, height);

    canvas.toBlob((blob) => {
      if (blob && id === cameraRequest.current) {
        setSelectedFile(blob);
        setSelectedImage(URL.createObjectURL(blob));
        setIsDemoSample(false);
        setResult(null);
        setActiveStep(2);
        stopCamera();
        toast.success(l('तस्वीर ले ली गई', 'Photo captured', 'Tasveer capture kar li gayi'));
      }
    }, 'image/jpeg', 0.9);
  };

  const startCountdownAndCapture = () => {
    if (countdown !== null) return;
    setCountdown(3);

    const step3 = setTimeout(() => {
      setCountdown(2);
      const step2 = setTimeout(() => {
        setCountdown(1);
        const step1 = setTimeout(() => {
          setCountdown(null);
          executeCapture();
        }, 800);
        countdownTimerRef.current = step1;
      }, 800);
      countdownTimerRef.current = step2;
    }, 800);
    countdownTimerRef.current = step3;
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      stopCamera();
      setSelectedFile(file);
      setSelectedImage(URL.createObjectURL(file));
      setIsDemoSample(false);
      setResult(null);
      setActiveStep(2);
      toast.success(l('तस्वीर सफलतापूर्वक चुनी गई', 'Image selected successfully', 'Tasveer safalta-purvak chuni gayi'));
    }
  };

  // Pre-load synthetic clinical demonstration sample for instant 1-click test
  const handleLoadDemoSample = () => {
    stopCamera();
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');

    if (screeningType === 'ANEMIA') {
      ctx.fillStyle = 'rgb(200, 150, 128)';
      ctx.fillRect(0, 0, 320, 240);
      ctx.fillStyle = 'rgb(232, 235, 239)';
      ctx.beginPath();
      ctx.ellipse(160, 100, 80, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(62, 42, 29)';
      ctx.beginPath();
      ctx.arc(160, 100, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(156, 78, 78)';
      ctx.beginPath();
      ctx.ellipse(160, 155, 60, 18, 0, 0, Math.PI);
      ctx.fill();
    } else if (screeningType === 'JAUNDICE') {
      ctx.fillStyle = 'rgb(200, 150, 128)';
      ctx.fillRect(0, 0, 320, 240);
      ctx.fillStyle = 'rgb(214, 206, 101)';
      ctx.beginPath();
      ctx.ellipse(160, 120, 85, 45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(42, 31, 24)';
      ctx.beginPath();
      ctx.arc(160, 120, 26, 0, Math.PI * 2);
      ctx.fill();
    } else if (screeningType === 'ORAL') {
      ctx.fillStyle = 'rgb(179, 74, 91)';
      ctx.fillRect(0, 0, 320, 240);
      ctx.fillStyle = 'rgb(237, 232, 238)';
      ctx.beginPath();
      ctx.ellipse(160, 120, 50, 35, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgb(212, 165, 135)';
      ctx.fillRect(0, 0, 320, 240);
      ctx.fillStyle = 'rgb(194, 59, 56)';
      ctx.beginPath();
      ctx.ellipse(160, 120, 55, 45, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    canvas.toBlob((blob) => {
      if (blob) {
        setSelectedFile(blob);
        setSelectedImage(URL.createObjectURL(blob));
        setIsDemoSample(true);
        setResult(null);
        setActiveStep(2);
        toast.success(l(`नमूना तस्वीर (${modalities[screeningType].title}) लोड हुई`, `Sample image (${modalities[screeningType].title}) loaded`, `Namuna tasveer (${modalities[screeningType].title}) load hui`));
      }
    }, 'image/jpeg', 0.9);
  };

  const handlePlayInstructions = () => {
    const text = modalities[screeningType].guideText;
    speakText(text, { language: isEnglish ? 'en' : 'hi', gender: 'female' });
  };

  useEffect(() => {
    setSymptomNote('');
    setSymptomDate('');
    setCopiedSummary(false);
  }, [selectedImage]);

  const patientDetails = [
    symptomDate && l('लक्षण की तारीख', 'Symptom date') + ': ' + symptomDate,
    symptomNote.trim() && l('आपका विवरण', 'Patient note') + ': ' + symptomNote.trim(),
  ].filter(Boolean);
  const summary = result && !result.is_demo ? [
    result.type + ' · ' + result.dateFormatted,
    result.biomarker + ': ' + result.score,
    ...patientDetails,
    l('इस माप से बीमारी का जोखिम तय नहीं होता।', 'Disease risk is undetermined from this measurement.'),
    result.recommendation,
  ].join('\n') : '';

  const handleDownload = () => {
    const report = { ...result.fhir_report, note: [...(result.fhir_report.note || [])] };
    if (patientDetails.length) report.note.push({ authorString: 'Patient', text: patientDetails.join('\n') });
    const jpegPrefix = 'data:image/jpeg;base64,';
    if (result.annotated_image?.startsWith(jpegPrefix)) {
      const media = { resourceType: 'Media', id: 'screening-photo', status: 'completed',
        content: { contentType: 'image/jpeg', data: result.annotated_image.slice(jpegPrefix.length) } };
      report.contained = [...(report.contained || []), media];
      report.derivedFrom = [...(report.derivedFrom || []), { reference: '#screening-photo' }];
    }
    downloadAbdmFhirBundle(report);
  };

  const canSharePhoto = !!result && !result.is_demo && selectedFile &&
    typeof navigator.share === 'function' && navigator.canShare?.({
      files: [new File([], 'screening-photo.jpg', { type: 'image/jpeg' })],
    });
  const sharePhoto = async () => {
    try {
      const photo = result.annotated_image ? await (await fetch(result.annotated_image)).blob() : selectedFile;
      const file = new File([photo], result.annotated_image ? 'screening-photo.jpg' : selectedFile.name || 'screening-photo',
        { type: photo.type });
      await navigator.share({ title: result.type, text: summary, files: [file] });
    } catch (error) {
      if (error.name !== 'AbortError') toast.error(l('शेयर उपलब्ध नहीं है। PDF सहेजें या माप डाउनलोड करें।', 'Sharing unavailable. Save a PDF or download the observation.'));
    }
  };

  const handlePlayResult = () => {
    speakText(summary, { language: isEnglish ? 'en' : 'hi', gender: 'female' });
  };

  const handleCopySummary = async () => {
    try { await navigator.clipboard.writeText(summary); }
    catch { toast.error(l('कॉपी की अनुमति नहीं मिली।', 'Clipboard unavailable. Use Download or Print.')); return; }
    setCopiedSummary(true);
    toast.success(l('रिपोर्ट कॉपी की गई', 'Summary copied to clipboard', 'Report copy kar li gayi'));
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const requestId = useRef(0);
  useEffect(() => () => { requestId.current++; }, []);
  useEffect(() => () => { if (selectedImage?.startsWith('blob:')) URL.revokeObjectURL(selectedImage); }, [selectedImage]);

  const handleRunScreening = async () => {
    const id = ++requestId.current;
    setResult(null);
    if (!selectedFile && !selectedImage) {
      toast.error(l('कृपया पहले तस्वीर चुनें या कैमरे से फोटो लें।', 'Please select or capture an image first.', 'Kripya pehle tasveer chunein ya camera se photo lein.'));
      return;
    }

    setLoading(true);
    setScreeningError(null);
    setActiveStep(3);

    try {
      let fileToSend = selectedFile;
      if (!fileToSend && selectedImage) {
        const res = await fetch(selectedImage);
        fileToSend = await res.blob();
      }

      if (isDemoSample) {
        setResult({ is_demo: true });
        setActiveStep(4);
        return;
      }
      const data = await runEdgeDiagnosticScreening(screeningType, fileToSend, lang, skinCenter);
      if (id !== requestId.current) return;
      if (data.risk_level !== 'NOT_ASSESSED' || !Number.isFinite(data.calculated_index) ||
          data.screening_type !== screeningType ||
          data.roi_localization_method !== (screeningType === 'SKIN' ? 'selected' : 'detected')) {
        throw new Error(l('माप की पुष्टि नहीं हुई।', 'The service could not confirm a measured photo region.'));
      }
      const observation = {
        type: modalities[screeningType].title, score: data.calculated_index, biomarker: data.biomarker,
        annotated_image: data.annotated_image_base64, fhir_report: data.abdm_fhir_report,
        recommendation: l('चिंता होने पर यह तस्वीर चिकित्सक को दिखाएं।', 'Share the photo with a clinician if you have a health concern.'),
        dateFormatted: formatDate(Date.now()),
      };
      setResult(observation);
      setShowAnnotated(true);
      setActiveStep(4);
      try {
        const history = JSON.parse(localStorage.getItem('sanjeevani_screenings') || '[]');
        localStorage.setItem('sanjeevani_screenings', JSON.stringify([{
          id: Date.now(), date: observation.dateFormatted, type: observation.type, risk: data.risk_level,
          biomarker: observation.biomarker, calculated_index: observation.score,
        }, ...history.slice(0, 19)]));
      } catch { /* The observation remains available in this session. */ }
    } catch (err) {
      if (id !== requestId.current) return;
      setActiveStep(2);
      setScreeningError(err.response?.data?.detail || l('सेवा उपलब्ध नहीं है। इंटरनेट जांचकर दोबारा कोशिश करें।', 'Measurement unavailable. Check your connection and retry.'));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  const handleReset = () => {
    setSkinCenter({ x: 50, y: 50 });
    requestId.current++;
    setLoading(false);
    stopCamera();
    setSelectedFile(null);
    setSelectedImage(null);
    setIsDemoSample(false);
    setResult(null);
    setScreeningError(null);
    setActiveStep(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 space-y-6 text-primary pb-24 safe-bottom-nav">

      {/* ── Universal Back Button & Context Header ─────────────────── */}
      <div className="flex items-center justify-between pb-1">
        <BackButton fallback="/mitra" label={l('वापस जाएं', 'Back')} />
        <span className="text-xs text-muted font-medium">
          {l('डिजिटल स्वास्थ्य जांच • चरणबद्ध विश्लेषण', 'Digital Health Screening • Step-by-Step')}
        </span>
      </div>

      {/* ── Compact Header & Mode Switcher Bar ────────────────────────── */}
      <div className="flow-panel sky clean-card p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <Liquid />
        <div>
          <div className="inline-flex items-center gap-1.5 bg-sage-wash text-forest dark:text-sage border border-forest/15 px-3 py-1 rounded-full text-xs font-bold mb-2">
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>{l('आयुर्-विज़न', 'Ayur-Vision')}</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-primary tracking-tight">
            {l('नेत्र व स्वास्थ्य बायोमार्कर जांच', 'Screening photos')}
          </h1>
          <p className="text-xs sm:text-sm text-secondary mt-1 max-w-2xl leading-relaxed">
            {l('तस्वीर में दिख रहे रंग और क्षेत्र का माप लें।', 'Measure visible color in a photo for discussion with your clinician.')}
          </p>
        </div>

        {/* 4-Modality Segmented Switcher */}
        <div className="fluid-tabs modality-tabs grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-surface-secondary p-1.5 rounded-2xl border border-border-subtle shrink-0">
          {Object.entries(modalities).map(([key, mod]) => {
            const ModIcon = mod.icon;
            const isSelected = screeningType === key;
            return (
              <button
                key={key}
                aria-pressed={isSelected}
                type="button"
                onClick={() => {
                  handleReset();
                  setScreeningType(key);
                  setResult(null);
                  setActiveStep(1);
                  setScreeningError(null);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                  isSelected
                    ? 'bg-forest text-white shadow-xs'
                    : 'text-secondary hover:text-primary hover:bg-surface'
                }`}
              >
                {isSelected && <FluidSelection group="Screening" />}
                  <ModIcon className="w-4 h-4 shrink-0" />
                <span className="truncate text-left leading-tight">{mod.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 4-Step Guided Progress Stepper ──────────────────────── */}
      <div className="screen-progress grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { step: 1, label: l('1. जांच का प्रकार', '1. Category'), desc: modalities[screeningType].title },
          { step: 2, label: l('2. तस्वीर कैप्चर', '2. Capture'), desc: selectedImage ? l('तस्वीर तैयार', 'Image Ready') : l('कैमरा या गैलरी', 'Camera / Gallery') },
          { step: 3, label: l('3. एआई स्कैन', '3. Photo measurement'), desc: loading ? l('स्कैन जारी...', 'Analyzing...') : result ? l('स्कैन पूर्ण', 'Complete') : l('स्कैन शुरू करें', 'Run Scan') },
          { step: 4, label: l('4. रिपोर्ट व सलाह', '4. Report & Advice'), desc: result ? (l('तैयार', 'Ready')) : l('प्रतीक्षारत', 'Pending') },
        ].map((s) => (
          <div
            key={s.step}
            aria-current={activeStep === s.step ? 'step' : undefined}
            className={`p-3 rounded-2xl border transition-all ${
              activeStep === s.step
                ? 'bg-surface border-forest shadow-xs'
                : activeStep > s.step
                  ? 'bg-surface border-border-subtle text-secondary'
                  : 'bg-surface-secondary/70 border-border-subtle text-muted'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold">
              <span>{s.label}</span>
              {activeStep > s.step && <SuccessCheckmark size={16} strokeWidth={3} />}
            </div>
            <div className="text-xs text-muted truncate mt-0.5">{s.desc}</div>
          </div>
        ))}
      </div>

      {/* ── Page Voice Guide Banner ───────────────────────────────── */}
      <PageVoiceGuide pageKey="screening" />

      {/* ── 12-Column Split Diagnostic Workbench ────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Left Column: Image Capture & Controls (6 cols) */}
        <div className="lg:col-span-6 clean-card p-5 sm:p-6 space-y-4 border border-border-subtle shadow-card">

          {/* Section Heading & Audio Guide */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-primary">
                {modalities[screeningType].title}
              </h2>
              <p className="text-xs text-muted">
                {modalities[screeningType].subtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={handlePlayInstructions}
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-bold text-forest hover:underline cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-forest" />
              <span>{l('निर्देश सुनें', 'Voice Guide', 'Nirdesh Sunein')}</span>
            </button>
          </div>

          {/* Interactive Capture Frame / Dropzone */}
          <div className="border-2 border-dashed border-forest/30 dark:border-border-subtle rounded-3xl p-4 text-center relative bg-mist/40 dark:bg-surface-secondary/40 overflow-hidden min-h-[280px] flex flex-col items-center justify-center">

            {/* Live Camera View with Reticle & Lighting Meter */}
            {isCameraActive ? (
              <div className="w-full space-y-3 relative">
                <div className="relative rounded-2xl overflow-hidden bg-black max-w-sm mx-auto shadow-md">
                  <video
                    ref={(el) => {
                      videoRef.current = el;
                      if (el && streamRef.current && el.srcObject !== streamRef.current) {
                        el.srcObject = streamRef.current;
                        el.play().catch((e) => console.warn('Play error:', e));
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={(e) => {
                      e.target.play().catch((err) => console.warn('Play error on metadata:', err));
                    }}
                    className="w-full aspect-4/3 object-cover rounded-2xl border-2 border-forest/30"
                  />

                  {/* Live Ambient Lighting Meter Overlay */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-20">
                    <div role="status" className="px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 bg-black/75 text-white">
                      <Sun size={15} /> {lightingLabel}
                    </div>
                    {brightness != null && <span className="px-2 py-1 rounded-full bg-black/75 text-white text-xs tabular-nums">{Math.round(brightness / 2.55)}%</span>}
                  </div>

                  {/* Countdown Overlay Animation */}
                  {countdown !== null && (
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center text-white z-30" role="status">
                      <span className="text-6xl font-black font-serif text-white drop-shadow-lg">
                        {toEnglishDigits(countdown)}
                      </span>
                      <span className="text-xs font-bold mt-2 text-white/90">
                        {l('स्थिर रहें... तस्वीर ली जा रही है', 'Hold steady... capturing', 'Sthir rahein...')}
                      </span>
                    </div>
                  )}

                  {/* Reticle Viewfinder & Anatomical Contour Mask */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-4">
                    <div className="relative w-[78%] h-[60%] border-2 border-white/80 rounded-[45%] flex items-center justify-center shadow-lg bg-forest/5">
                      <span className="absolute -top-1 -left-1 w-6 h-6 border-t-3 border-l-3 border-forest rounded-tl-xl" />
                      <span className="absolute -top-1 -right-1 w-6 h-6 border-t-3 border-r-3 border-forest rounded-tr-xl" />
                      <span className="absolute -bottom-1 -left-1 w-6 h-6 border-b-3 border-l-3 border-forest rounded-bl-xl" />
                      <span className="absolute -bottom-1 -right-1 w-6 h-6 border-b-3 border-r-3 border-forest rounded-br-xl" />
                      
                      {/* Center Target Crosshair & Alignment arc */}
                      <div className="absolute inset-x-6 bottom-4 h-8 border-b-2 border-warning rounded-b-full flex items-center justify-center">
                        <span className="text-xs font-bold text-white bg-black/80 px-2.5 py-0.5 rounded-full shadow-xs">
                          {screeningType === 'ANEMIA'
                            ? l('निचली पलक यहाँ रखें (Lower Eyelid)', 'Align Lower Eyelid Here')
                            : screeningType === 'JAUNDICE'
                              ? l('सफेद भाग यहाँ रखें (Sclera)', 'Align Sclera Here')
                              : l('लक्षित भाग यहाँ रखें (Target Region)', 'Align Target Here')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Camera Control Actions */}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={executeCapture}
                    disabled={countdown !== null}
                    className="min-h-[48px] px-6 text-xs flex items-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{l('तुरंत फोटो लें', 'Instant Capture')}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    onClick={startCountdownAndCapture}
                    disabled={countdown !== null}
                    className="min-h-[48px] px-4 text-xs flex items-center gap-2"
                  >
                    <Timer className="w-4 h-4 text-forest" />
                    <span>{l('3s टाइमर के साथ', '3s Countdown')}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    onClick={stopCamera}
                    className="min-h-[48px] px-4 text-xs text-muted hover:text-primary"
                  >
                    {l('कैमरा बंद करें', 'Close Camera')}
                  </Button>
                </div>
              </div>
            ) : selectedImage ? (
              /* Image Preview with Original vs AI Overlay Toggle */
              <div className="space-y-3 w-full">
                <div className="flex items-center justify-between px-3.5 py-2 bg-success/10 border border-success/20 rounded-xl text-xs text-success font-bold">
                  <div className="flex items-center gap-2">
                    <SuccessCheckmark size={18} strokeWidth={3.5} />
                    <span role="status">{isDemoSample ? l('नमूना', 'Sample photo') : l('तस्वीर तैयार', 'Photo ready') + ' · ' + lightingLabel}</span>
                  </div>
                </div>
                <div className="relative inline-block max-w-full">
                  <img
                    src={result && showAnnotated && result.annotated_image ? result.annotated_image : selectedImage}
                    alt={l('चुनी हुई तस्वीर', 'Screening preview')}
                    onLoad={e => { if (!result && !isDemoSample) sampleImage(e.currentTarget); }}
                    className="max-h-64 rounded-2xl object-contain mx-auto shadow-md border border-border-subtle"
                  />

                  {screeningType === 'SKIN' && !isDemoSample && (!result || !showAnnotated) && (
                    <div aria-hidden="true" className="absolute border-2 border-white outline-2 outline-forest pointer-events-none"
                      style={{ width: '30%', height: '30%', left: (skinCenter.x - 15) + '%', top: (skinCenter.y - 15) + '%' }} />
                  )}
                  {/* Visual ROI Alignment Guide Overlay */}
                  {screeningType !== 'SKIN' && (!result || !showAnnotated || !result.annotated_image) && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-[62%] h-[50%] border-2 border-dashed border-forest bg-forest/15 rounded-[50%] flex items-center justify-center shadow-lg">
                        <span className="text-xs font-bold text-white bg-black/75 px-3 py-1 rounded-full backdrop-blur-xs text-center max-w-[90%] shadow-xs">
                          {screeningType === 'ANEMIA'
                            ? l('निचली पलक का गुलाबी हिस्सा (60% ROI)', 'Center Lower Eyelid Here (60% ROI)')
                            : screeningType === 'JAUNDICE'
                              ? l('आंख का सफेद भाग (Sclera)', 'Center Eye White (Sclera) Here')
                              : l('लक्षित भाग यहाँ केंद्रित करें', 'Center Target Region Here')}
                        </span>
                      </div>
                    </div>
                  )}

                  {loading && (
                    <div className="photo-scan-effect overflow-hidden absolute inset-0 bg-forest/60 backdrop-blur-xs rounded-2xl flex flex-col items-center justify-center text-white p-4">
                      <RefreshCw className="w-9 h-9 animate-spin mb-2" />
                      <span className="text-xs font-bold tracking-wider">
                        {l('कलरिमेट्रिक बायोमार्कर विश्लेषण जारी है...', 'Analyzing Colorimetric Biomarkers...')}
                      </span>
                    </div>
                  )}
                </div>

                {screeningType === 'SKIN' && !isDemoSample && (
                  <fieldset disabled={loading} className="rounded-xl border border-border-subtle p-3 space-y-2">
                    <legend className="px-1 text-sm font-bold">{l('माप की जगह चुनें', 'Position the measurement box')}</legend>
                    {['x', 'y'].map(axis => <label key={axis} className="flex items-center gap-3 text-sm">
                      <span className="w-20">{axis === 'x' ? l('दाएं-बाएं', 'Horizontal') : l('ऊपर-नीचे', 'Vertical')}</span>
                      <input type="range" min="15" max="85" value={skinCenter[axis]} className="flex-1"
                        onChange={event => { setSkinCenter({ ...skinCenter, [axis]: Number(event.target.value) }); setResult(null); setScreeningError(null); setActiveStep(2); }} />
                    </label>)}
                  </fieldset>
                )}
                {!isDemoSample && (
                  <fieldset className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4">
                    <legend className="px-2 font-bold">{l('चिकित्सक के लिए विवरण', 'Details for your clinician')}</legend>
                    <label className="block space-y-1">
                      <span className="text-sm font-semibold">{l('लक्षण की तारीख (वैकल्पिक)', 'Symptom date (optional)')}</span>
                      <input type="date" value={symptomDate} onChange={e => { setSymptomDate(e.target.value); setCopiedSummary(false); }}
                        className="block min-h-12 max-w-full rounded-xl border border-border-strong bg-surface px-3 text-primary" />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-sm font-semibold">{l('आपने क्या महसूस किया? (वैकल्पिक)', 'What did you notice? (optional)')}</span>
                      <textarea rows={3} maxLength={1200} value={symptomNote}
                        onChange={e => { setSymptomNote(e.target.value); setCopiedSummary(false); }}
                        className="block w-full resize-y rounded-xl border border-border-strong bg-surface p-3 text-base"
                        placeholder={l('अपने शब्दों में लक्षण लिखें…', 'Describe the symptom in your own words…')} />
                    </label>
                  </fieldset>
                )}

                {/* Overlay Toggle Bar if Result is available */}
                {result && result.annotated_image && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAnnotated(true)}
                      className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        showAnnotated
                          ? 'bg-forest text-white shadow-xs'
                          : 'bg-surface-secondary text-muted hover:text-primary'
                      }`}
                    >
                      {l('एआई बायोमार्कर ओवरले', 'Measured area')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAnnotated(false)}
                      className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        !showAnnotated
                          ? 'bg-forest text-white shadow-xs'
                          : 'bg-surface-secondary text-muted hover:text-primary'
                      }`}
                    >
                      {l('मूल तस्वीर (Original)', 'Original Photo')}
                    </button>
                  </div>
                )}

                <div>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="min-h-[44px] px-3 text-xs text-emergency font-bold hover:underline cursor-pointer"
                  >
                    {l('फिर से तस्वीर लें या बदलें', 'Retake or replace photo')}
                  </button>
                </div>
              </div>
            ) : (
              /* Dropzone Placeholder with Anatomical Screening Diagram + 9s Video Capture Guide Toggle */
              <div className="py-5 sm:py-7 space-y-4 w-full">
                <div className="inline-flex items-center rounded-xl bg-surface p-1 border border-border-subtle shadow-xs">
                  <button
                    type="button"
                    onClick={() => setShowCaptureVideo(false)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      !showCaptureVideo ? 'bg-forest text-white shadow-xs' : 'text-secondary hover:text-primary'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{l('चित्र गाइड', 'Visual Diagram')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCaptureVideo(true)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      showCaptureVideo ? 'bg-forest text-white shadow-xs' : 'text-secondary hover:text-primary'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{l('9s कैमरा वीडियो गाइड', 'Watch 9s Capture Guide')}</span>
                  </button>
                </div>

                {showCaptureVideo ? (
                  <div className="max-w-lg mx-auto text-left">
                    <VideoGuidePlayer
                      src="/videos/screening-capture-guide.mp4"
                      poster="/videos/screening-capture-guide-poster.jpg"
                      badge={l('9s फोटो विधि गाइड', '9s Capture Guide')}
                      title={l('आयुर्-विज़न फोटो कैप्चर गाइड', 'Ayur-Vision Framing & Lighting Guide')}
                      subtitle={l(
                        'समान प्राकृतिक रोशनी में अंडाकार फ्रेम के बीच आंख/त्वचा रखकर 3 सेकंड स्थिर रहें।',
                        'Align inside the oval guide under even daylight and hold steady for 3 seconds.'
                      )}
                      autoPlay
                      loop
                      muted
                      showControlsBar
                    />
                  </div>
                ) : (
                  <ScreeningGuideSVG type={screeningType} className="mx-auto shadow-xs rounded-2xl" />
                )}

                <div>
                  <span className="text-sm sm:text-base font-bold text-primary block">
                    {l('ऊपर दिए गाइड के अनुसार फोटो लें या अपलोड करें', 'Follow guide above to capture or upload photo')}
                  </span>
                  <span className="text-xs text-muted mt-1 block max-w-sm mx-auto leading-relaxed">
                    {l('साफ प्राकृतिक रोशनी में कैमरा स्थिर रखें या नीचे डेमो नमूने से परीक्षण करें', 'Use even daylight and steady framing, or try the demo sample')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[48px] px-4 py-2.5 text-xs flex items-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{l('कैमरा से फोटो लें', 'Take photo')}</span>
                  </Button>

                  <label className="btn-secondary min-h-[48px] px-4 py-2.5 text-xs flex items-center gap-2 shadow-xs cursor-pointer rounded-2xl font-bold border border-border-subtle bg-surface hover:bg-surface-secondary">
                    <Upload className="w-4 h-4 text-forest" />
                    <span>{l('गैलरी से अपलोड करें', 'Upload Photo')}</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>

                  <Button
                    type="button"
                    variant="secondary"
                    onClick={startCamera}
                    className="min-h-[48px] px-4 py-2.5 text-xs flex items-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-muted" />
                    <span>{l('लाइव वेबकैम', 'Live Webcam')}</span>
                  </Button>

                  <button
                    type="button"
                    onClick={handleLoadDemoSample}
                    className="min-h-[48px] px-4 py-2.5 bg-tier-yellow-bg hover:opacity-90 border border-tier-yellow-border text-tier-yellow-text rounded-2xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <Sparkles className="w-4 h-4 text-tier-yellow-text" />
                    <span>{l('डेमो नमूना जांचें', 'Demo Photo')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3-Step Photography Guidance Checklist */}
          <div className="grid grid-cols-3 gap-2 text-center pt-1 border-t border-border-subtle">
            <div className="p-3 rounded-xl bg-surface border border-border-subtle">
              <span className="block text-xs font-bold text-primary">1. {l('प्राकृतिक रोशनी', 'Daylight')}</span>
              <span className="block text-xs text-muted truncate mt-0.5">{l('फ्लैश बंद रखें', 'Avoid harsh flash')}</span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border-subtle">
              <span className="block text-xs font-bold text-primary">2. {l('लक्षित हिस्सा', 'Expose Target')}</span>
              <span className="block text-xs text-muted truncate mt-0.5">
                {modalities[screeningType].title}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border-subtle">
              <span className="block text-xs font-bold text-primary">3. {l('केंद्रित करें', 'Center ROI')}</span>
              <span className="block text-xs text-muted truncate mt-0.5">{l('60% घेरा भरें', 'Fill oval')}</span>
            </div>
          </div>

          {/* Action Trigger Button */}
          <Button
            type="button"
            variant="primary"
            onClick={handleRunScreening}
            disabled={(!selectedImage && !selectedFile) || loading}
            className="w-full min-h-[48px] py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 shadow-sm cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>{l('बायोमार्कर स्कैन जारी है...', 'Scanning Biomarkers...')}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>{l('तस्वीर का माप लें', 'Measure photo')}</span>
              </>
            )}
          </Button>
        </div>

        {/* Right Column: Results & Clinical Actions (6 cols) */}
        <div className="lg:col-span-6 clean-card p-5 sm:p-6 space-y-5 border border-border-subtle shadow-card">
          {result ? (
            <section aria-live="polite" className="photo-observation space-y-4">
              <h2 className="font-serif text-2xl font-bold">{result.is_demo ? l('नमूना पूर्वावलोकन', 'Sample preview') : l('तस्वीर का माप', 'Photo observation')}</h2>
              {result.is_demo ? <p>{l('यह चित्र केवल अभ्यास के लिए है। अपनी तस्वीर चुनकर माप लें।', 'This illustration is for practice. Select your own photo for a measurement.')}</p> : <>
                <p className="text-secondary">{screeningType === 'SKIN'
                  ? l('चुने हुए हिस्से का रंग मापा गया।', 'Color was measured inside the box you positioned.')
                  : l('माप की जगह तस्वीर पर हरे घेरे में दिखाई गई है।', 'The green outline shows the detected region used for this measurement.')}</p>
                <div className="rounded-2xl bg-sage-wash p-5"><p>{result.biomarker}</p><strong className="text-3xl">{result.score}</strong></div>
                <p>{l('इस माप से बीमारी का जोखिम तय नहीं होता।', 'Disease risk is undetermined from this measurement.')} {result.recommendation}</p>
                <div className="flex flex-wrap gap-2">
                  {canSharePhoto && <Button onClick={sharePhoto}>{l('तस्वीर और विवरण शेयर करें', 'Share photo and note')}</Button>}
                  <Button onClick={handlePlayResult}>{l('सुनें', 'Listen')}</Button>
                  <Button onClick={handleCopySummary}>{copiedSummary ? l('कॉपी हुआ', 'Copied') : l('कॉपी करें', 'Copy summary')}</Button>
                  {!result.is_demo && <Button onClick={async () => {
                    if (await add({kind:'screening', title:result.type, detail:summary})) toast.success(l('सहेजा','Saved to journal'));
                  }}>{l('जर्नल में सहेजें','Save to journal')}</Button>}
                  {result.fhir_report && <Button onClick={handleDownload}>{l('माप डाउनलोड करें', 'Download observation')}</Button>}
                  <Button onClick={() => window.print()}>{l('प्रिंट या PDF', 'Print or save PDF')}</Button>
                </div>
              </>}
            </section>
          ) : screeningError ? (
            <div className="py-12 px-4 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emergency/15 text-emergency flex items-center justify-center mx-auto shadow-inner">
                <AlertCircle className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-emergency">
                  {l('माप उपलब्ध नहीं है', 'Measurement unavailable')}
                </h4>
                <p className="text-xs text-muted max-w-sm mx-auto">
                  {screeningError}
                </p>
              </div>
              <div className="flex justify-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleRunScreening}
                  className="px-4 py-2.5 min-h-[48px] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{l('पुनः प्रयास करें', 'Try Again', 'Dobara Koshish Karein')}</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-sage-wash p-6 space-y-3">
              <Eye className="size-7 text-sage" />
              <h2 className="font-serif text-xl font-bold">{l('तस्वीर कैसे लें', 'Frame your photo')}</h2>
              <p>{modalities[screeningType].guideText}</p>
              <p className="text-sm text-secondary">{l('आंख और मुंह की जांच के लिए आसपास का चेहरा भी दिखाएं।', 'For eye and mouth photos, include the surrounding face so the region can be located.')}</p>
            </div>
          )}
        </div>
      </div>

      {result && !result.is_demo && createPortal(
        <article className="screening-print">
          <h1>Sanjeevani · {l('तस्वीर का माप', 'Photo observation')}</h1>
          <p>{summary}</p>
          <img src={result.annotated_image || selectedImage} alt={l('स्क्रीनिंग की तस्वीर', 'Screening photo')} />
        </article>, document.body
      )}

      {/* Safety Footer */}
      <div className="max-w-4xl mx-auto mt-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted text-center sm:text-left bg-surface p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-forest shrink-0" />
          <span>
            {l('यह सुविधा केवल प्रारंभिक कंप्यूटर-विज़न सिमुलेशन हेतु है और अंतिम नैदानिक निर्णय नहीं है। किसी भी आपात स्थिति में तुरंत 108 या निकटतम पीएचसी से संपर्क करें।', 'This screening is an experimental computer-vision tool for rural triaging and not a definitive hospital diagnosis. In an emergency, call 108 immediately.')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => openEmergencyModal({ source: 'screening_footer', reason: 'Screening Emergency SOS' })}
          className="shrink-0 inline-flex items-center gap-1 font-bold text-emergency hover:underline min-h-[48px] px-2 cursor-pointer"
        >
          <PhoneCall className="w-4 h-4" /> 108 SOS
        </button>
      </div>

    </div>
  );
}
