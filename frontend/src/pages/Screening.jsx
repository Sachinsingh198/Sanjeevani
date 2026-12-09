import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera, Eye, CheckCircle2, ShieldCheck, RefreshCw, FlaskConical,
  AlertCircle, Info, Sparkles, ArrowRight, Upload, Volume2, Stethoscope,
  PhoneCall, Download, Printer, X, FileText, Activity, Layers, HelpCircle,
  Sun, Moon, Copy, Check, Timer
} from 'lucide-react';
import toast from 'react-hot-toast';
import { speakText } from '../api/voiceClient';
import { runEdgeDiagnosticScreening, downloadAbdmFhirBundle } from '../api/screeningClient';
import { runVisionScreening } from '../api/client';
import { runClientDiagnosticScreening, validateScreeningImage } from '../lib/offlineScreeningEngine';
import { queueOfflineScreening } from '../lib/offlineSyncManager';
import PageVoiceGuide from '../components/PageVoiceGuide';
import GuestAccessNotice from '../components/GuestAccessNotice';
import BackButton from '../components/BackButton';
import SuccessCheckmark from '../components/SuccessCheckmark';
import { ScreeningGuideSVG } from '../components/visuals/HimalayanVisuals';
import DisclaimerBanner from '../design-system/primitives/DisclaimerBanner';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useEmergency } from '../context/EmergencyContext';
import { Button } from '../design-system/primitives/Button';
import { Badge } from '../design-system/primitives/Badge';
import { Card } from '../design-system/primitives/Card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../design-system/primitives/Dialog';

const formatDate = (date) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Screening() {
  const { user } = useAuth();
  const { lang, l, isEnglish, toEnglishDigits } = useLanguage();
  const { reducedMotion } = useTheme();
  const { openEmergencyModal } = useEmergency();
  const [screeningType, setScreeningType] = useState('ANEMIA');
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imageQuality, setImageQuality] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [activeStep, setActiveStep] = useState(1);
  const [showAnnotated, setShowAnnotated] = useState(true);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [isDemoSample, setIsDemoSample] = useState(false);
  const [screeningError, setScreeningError] = useState(null);

  // Live camera enhancements: lighting meter & capture countdown
  const [lightingStatus, setLightingStatus] = useState('good'); // 'low' | 'good' | 'harsh'
  const [lightingBrightness, setLightingBrightness] = useState(65);
  const [countdown, setCountdown] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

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
      subtitle: l('स्क्लेरल इक्टेरस • बिलिरूबिन अनुमान', 'Scleral Icterus • Bilirubin Estimation'),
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
      subtitle: l('एरिथेमा व फंगल इन्फेक्शन जांच', 'Cutaneous Erythema & Fungal Ringworm Screening'),
      icon: Layers,
      guideText: l('प्रभावित त्वचा के क्षेत्र को साफ रोशनी में रखें। दाद या चकत्ते के घेरे को केंद्रित करें।', 'Keep the affected skin area in bright light. Center the lesion in frame.'),
      placeholderSample: 'skin'
    }
  };

  // Stop webcam stream when unmounting or toggling off
  useEffect(() => {
    return () => {
      stopCamera();
      if (lightingIntervalRef.current) clearInterval(lightingIntervalRef.current);
      if (countdownTimerRef.current) clearTimeout(countdownTimerRef.current);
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
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 48;
          canvas.height = 36;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(videoRef.current, 0, 0, 48, 36);
          const data = ctx.getImageData(0, 0, 48, 36).data;
          let sum = 0;
          for (let i = 0; i < data.length; i += 4) {
            sum += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          }
          const avg = Math.round(sum / (data.length / 4));
          const pct = Math.round((avg / 255) * 100);
          setLightingBrightness(pct);
          if (avg < 65) {
            setLightingStatus('low');
          } else if (avg > 215) {
            setLightingStatus('harsh');
          } else {
            setLightingStatus('good');
          }
        } catch {
          // Cross-origin or read error fallback
        }
      }, 600);
    } else {
      if (lightingIntervalRef.current) clearInterval(lightingIntervalRef.current);
    }
  }, [isCameraActive]);

  const stopCamera = () => {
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
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      setSelectedImage(null);
      setSelectedFile(null);
      setResult(null);
      setActiveStep(1);
      toast.success(l('कैमरा सक्रिय हुआ', 'Camera activated', 'Camera sakriya hua'));
    } catch (err) {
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
    if (!videoRef.current) return;
    const v = videoRef.current;
    const width = v.videoWidth || 640;
    const height = v.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(v, 0, 0, width, height);

    canvas.toBlob(async (blob) => {
      if (blob) {
        const qual = await validateScreeningImage(blob);
        setImageQuality(qual);
        setSelectedFile(blob);
        setSelectedImage(URL.createObjectURL(blob));
        setIsDemoSample(false);
        setResult(null);
        setActiveStep(2);
        stopCamera();
        if (!qual.ok) {
          toast.error(l('फोटो की गुणवत्ता कम है — कृपया बेहतर रोशनी और फोकस में दोबारा लें।', 'Photo quality check failed — retake in clearer light and focus.'));
        } else {
          toast.success(l('तस्वीर ले ली गई', 'Photo captured', 'Tasveer capture kar li gayi'));
        }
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

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      stopCamera();
      const qual = await validateScreeningImage(file);
      setImageQuality(qual);
      setSelectedFile(file);
      setSelectedImage(URL.createObjectURL(file));
      setIsDemoSample(false);
      setResult(null);
      setScreeningError(null);
      setActiveStep(2);
      if (!qual.ok) {
        toast.error(l('तस्वीर जांच गुणवत्ता मानकों पर खरी नहीं उतरी — कृपया निर्देश देखें।', 'Image failed quality checks — please check guidance and retake.'));
      } else {
        toast.success(l('तस्वीर सफलतापूर्वक चुनी गई', 'Image selected successfully', 'Tasveer safalta-purvak chuni gayi'));
      }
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
        setImageQuality({
          ok: true,
          status: 'good',
          width: 320,
          height: 240,
          brightnessPct: 68,
          sharpness: 14,
          issues: [],
        });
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

  const handlePlayResult = () => {
    if (!result) return;
    const text = `${result.type}. ${result.estimated_metric || ''}. ${result.recommendation}`;
    speakText(text, { language: isEnglish ? 'en' : 'hi', gender: 'female' });
  };

  const handleCopySummary = () => {
    if (!result) return;
    const summary = `${result.type} - ${result.risk}\nBiomarker: ${result.biomarker}\nScore: ${result.score} (Cutoff: ${result.threshold})\n${result.estimated_metric ? `Metric: ${result.estimated_metric}\n` : ''}Recommendation: ${result.recommendation}\nDate: ${result.dateFormatted}`;
    navigator.clipboard.writeText(summary);
    setCopiedSummary(true);
    toast.success(l('रिपोर्ट कॉपी की गई', 'Summary copied to clipboard', 'Report copy kar li gayi'));
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const handleRunScreening = useCallback(async () => {
    if (!selectedFile && !selectedImage) {
      toast.error(l('कृपया पहले तस्वीर चुनें या कैमरे से फोटो लें।', 'Please select or capture an image first.', 'Kripya pehle tasveer chunein ya camera se photo lein.'));
      return;
    }

    if (imageQuality && !imageQuality.ok) {
      toast.error(l('कृपया पहले अच्छी रोशनी और स्पष्ट फोकस वाली नई तस्वीर अपलोड करें।', 'Photo failed quality check (too dark, glare, blurry, or tiny). Please retake a clearer photo first.'));
      return;
    }

    setLoading(true);
    setScreeningError(null);
    setActiveStep(2);

    try {
      let fileToSend = selectedFile;
      if (!fileToSend && selectedImage) {
        const res = await fetch(selectedImage);
        fileToSend = await res.blob();
      }

      let data = null;

      if (screeningType === 'ANEMIA' || screeningType === 'JAUNDICE') {
        data = await runVisionScreening(screeningType, fileToSend);
      } else {
        try {
          data = await runEdgeDiagnosticScreening(screeningType, fileToSend, lang);
        } catch {
          data = await runClientDiagnosticScreening(screeningType, fileToSend || selectedImage);
        }
      }

      const calculatedScore = typeof data.calculated_index === 'number'
        ? data.calculated_index
        : parseFloat(data.calculated_index || 0);

      const cutoffThreshold = typeof data.cutoff_threshold === 'number'
        ? data.cutoff_threshold
        : parseFloat(data.cutoff_threshold || 0);

      const now = new Date();
      const timestampIso = now.toISOString();
      const dateFormatted = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const timeFormatted = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

      setResult({
        type: data.screening_type === 'ANEMIA'
          ? l('खून की कमी जांच', 'Anemia Screening')
          : data.screening_type === 'JAUNDICE'
            ? l('पीलिया जांच', 'Jaundice Screening')
            : data.screening_type === 'ORAL_MUCOSA'
              ? l('मुख रोग जांच', 'Oral Leukoplakia Screening')
              : l('त्वचा रोग जांच', 'Skin Lesion Screening'),
        biomarker: data.biomarker,
        score: calculatedScore,
        threshold: cutoffThreshold,
        estimated_metric: data.estimated_metric,
        risk: data.risk_level,
        confidence: data.confidence_score,
        quality: data.quality_assessment,
        recommendation: data.clinical_recommendation,
        ayurveda: data.ayurvedic_recommendation,
        annotated_image: data.annotated_image_base64,
        fhir_report: data.abdm_fhir_report,
        roi_localization_method: data.roi_localization_method || 'estimated',
        visual_classification: data.visual_classification || null,
        differential_possibilities: data.differential_possibilities || [],
        visual_observations: data.visual_observations || [],
        vision_provider: data.vision_provider || null,
        mcp_tools_used: data.mcp_tools_used || [],
        is_demo: isDemoSample,
        source: data.source || (data.is_offline_fallback ? 'offline_fallback' : 'backend_cv'),
        timestamp: timestampIso,
        dateFormatted,
        timeFormatted,
      });

      // Save scan to localStorage under 'sanjeevani_screenings'
      try {
        const existing = JSON.parse(localStorage.getItem('sanjeevani_screenings') || '[]');
        const newEntry = {
          id: existing.length > 0 ? (Number(existing[0].id) + 1) : 1,
          date: dateFormatted,
          type: screeningType === 'ANEMIA' ? 'Anemia Scan (Hb)' : 'Jaundice Scan (Sclera)',
          biomarker: data.biomarker,
          calculated_index: calculatedScore,
          cutoff_threshold: cutoffThreshold,
          risk: data.risk_level,
          estimated_metric: data.estimated_metric,
          clinical_recommendation: data.clinical_recommendation,
        };
        localStorage.setItem('sanjeevani_screenings', JSON.stringify([newEntry, ...existing.slice(0, 19)]));
      } catch (saveErr) {
        console.warn('Failed to persist screening to localStorage:', saveErr);
      }

      setShowAnnotated(true);
      setActiveStep(3);
      toast.success(l('एआई जांच सफलतापूर्वक पूर्ण हुई', 'AI Screening completed successfully', 'AI Jaanch safalta-purvak poori hui'));
    } catch (err) {
      console.error('Screening execution error:', err);
      const errorMsg = err?.response?.data?.detail || err?.message || l('जांच में समस्या आई। कृपया तस्वीर दोबारा जांचें।', 'Screening error encountered. Please check image and retry.', 'Jaanch mein samasya aayi. Kripya tasveer dobara check karein.');
      setScreeningError(errorMsg);

      toast.error(
        (t) => (
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="line-clamp-2">{errorMsg}</span>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t.id);
                handleRunScreening();
              }}
              className="px-2.5 py-1 bg-emergency text-white rounded-lg font-bold shrink-0 cursor-pointer shadow-xs min-h-[44px]"
            >
              Try Again
            </button>
          </div>
        ),
        { duration: 8000 }
      );
    } finally {
      setLoading(false);
    }
  }, [selectedFile, selectedImage, imageQuality, screeningType, isDemoSample, lang, l]);

  const handleReset = () => {
    stopCamera();
    setSelectedFile(null);
    setSelectedImage(null);
    setImageQuality(null);
    setIsDemoSample(false);
    setResult(null);
    setScreeningError(null);
    setActiveStep(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 space-y-5 text-primary pb-24 safe-bottom-nav">

      {/* ── Universal Back Button & Context Header ─────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <BackButton fallback="/mitra" label={l('वापस जाएं', 'Back')} />
        <PageVoiceGuide pageKey="screening" compact />
      </div>

      <GuestAccessNotice compact />

      {/* ── Compact Header & Mode Switcher Bar ────────────────────────── */}
      <div className="clean-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 bg-sage-wash text-forest dark:text-sage border border-forest/15 px-3 py-1 rounded-full text-xs font-bold mb-2">
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>{l('प्रारंभिक कैमरा जांच (गैर-निदान)', 'Preliminary Camera Check (Non-Diagnostic)')}</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-primary tracking-tight">
            {l('नेत्र व त्वचा प्रारंभिक स्वास्थ्य जांच', 'Preliminary Eye & Skin Check')}
          </h1>
          <p className="text-xs sm:text-sm text-secondary mt-1 max-w-2xl leading-relaxed">
            {l('यह केवल शुरुआती संकेत देखने के लिए है — किसी भी बीमारी की पुष्टि के लिए लैब टेस्ट और डॉक्टर की जांच जरूरी है।', 'Preliminary visual screening only — always confirm results with laboratory tests and a doctor.')}
          </p>
        </div>

        {/* 4-Modality Segmented Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-surface-secondary p-1.5 rounded-2xl border border-border-subtle shrink-0">
          {Object.entries(modalities).map(([key, mod]) => {
            const ModIcon = mod.icon;
            const isSelected = screeningType === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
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
                <ModIcon className="w-4 h-4 shrink-0" />
                <span className="truncate text-left leading-tight">{mod.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 4-Step Guided Progress Stepper ──────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { step: 1, label: l('1. जांच का प्रकार', '1. Category'), desc: modalities[screeningType].title },
          { step: 2, label: l('2. तस्वीर कैप्चर', '2. Capture'), desc: selectedImage ? l('तस्वीर तैयार', 'Image Ready') : l('कैमरा या गैलरी', 'Camera / Gallery') },
          { step: 3, label: l('3. प्रारंभिक जांच', '3. Preliminary Check'), desc: loading ? l('स्कैन जारी...', 'Checking...') : result ? l('प्रारंभिक रिपोर्ट तैयार', 'Check Complete') : l('स्कैन शुरू करें', 'Run Check') },
          { step: 4, label: l('4. डॉक्टर सलाह व रेफरल', '4. Clinician Next Steps'), desc: result ? (result.risk?.includes('HIGH') || result.risk?.includes('RISK') ? l('PHC जांच जरूरी', 'PHC Confirm Needed') : l('सलाह देखें', 'Review Guidance')) : l('प्रतीक्षारत', 'Pending') },
        ].map((s) => (
          <div
            key={s.step}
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

      {/* ── 12-Column Split Screening Workbench ────────────────────── */}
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
                    <div className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-md backdrop-blur-md ${
                      lightingStatus === 'good'
                        ? 'bg-forest/90 text-white'
                        : lightingStatus === 'low'
                          ? 'bg-warning/95 text-warning-contrast'
                          : 'bg-emergency/90 text-white'
                    }`}>
                      <Sun className={`w-3.5 h-3.5 ${reducedMotion ? '' : 'animate-pulse'}`} />
                      <span>
                        {lightingStatus === 'good'
                          ? l('रोशनी: उत्तम (Optimal Light)', 'Lighting: Optimal')
                          : lightingStatus === 'low'
                            ? l('रोशनी कम है (Low Light)', 'Lighting: Low')
                            : l('रोशनी बहुत तेज है (Harsh Glare)', 'Lighting: Harsh Glare')}
                      </span>
                    </div>

                    <span className="px-2.5 py-0.5 rounded-full bg-black/60 text-white/90 text-xs font-mono backdrop-blur-xs">
                      {lightingBrightness}%
                    </span>
                  </div>

                  {/* Countdown Overlay Animation */}
                  {countdown !== null && (
                    <div className={`absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center text-white z-30 ${reducedMotion ? '' : 'animate-pulse'}`}>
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
                    <div className="relative w-64 h-44 border-2 border-dashed border-forest/80 rounded-[45%] flex items-center justify-center shadow-lg bg-forest/5">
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
              /* Image Preview with Pre-Upload Quality Gate & Overlay Toggle */
              <div className="space-y-3 w-full">
                {imageQuality ? (
                  <div
                    role="status"
                    className={`p-3 rounded-xl border text-left text-xs space-y-1 ${
                      imageQuality.status === 'fail'
                        ? 'bg-tier-red-bg border-tier-red-border text-tier-red-text'
                        : imageQuality.status === 'warn'
                          ? 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text'
                          : 'bg-tier-green-bg border-tier-green-border text-tier-green-text'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      <span>
                        {imageQuality.status === 'fail'
                          ? l('फोटो गुणवत्ता कम — दोबारा फोटो लें', 'Photo Quality Too Low — Please Retake')
                          : imageQuality.status === 'warn'
                            ? l('फोटो स्वीकार्य है (सुधार संभव)', 'Photo Acceptable (Minor Warning)')
                            : l('फोटो गुणवत्ता अच्छी है • स्कैन के लिए तैयार', 'Good Photo Quality • Ready for Preliminary Check')}
                      </span>
                      <span className="font-mono">
                        {toEnglishDigits(`${imageQuality.width}×${imageQuality.height}`)} • {toEnglishDigits(imageQuality.brightnessPct)}%
                      </span>
                    </div>
                    {imageQuality.issues.map((iss) => (
                      <p key={iss.code} className="leading-snug font-medium">
                        • {l(iss.hi, iss.en)}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between px-3.5 py-2 bg-success/10 border border-success/20 rounded-xl text-xs text-success font-bold">
                    <div className="flex items-center gap-2">
                      <SuccessCheckmark size={18} strokeWidth={3.5} />
                      <span>{l('तस्वीर कैप्चर पूर्ण • जांच हेतु तैयार', 'Photo Captured • Ready for Preliminary Check')}</span>
                    </div>
                  </div>
                )}
                <div className="relative inline-block max-w-full">
                  <img
                    src={result && showAnnotated && result.annotated_image ? result.annotated_image : selectedImage}
                    alt="Screening Preview"
                    className="max-h-64 rounded-2xl object-contain mx-auto shadow-md border border-border-subtle"
                  />

                  {/* Visual ROI Alignment Guide Overlay */}
                  {(!result || !showAnnotated || !result.annotated_image) && (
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
                    <div className="absolute inset-0 bg-forest/60 backdrop-blur-xs rounded-2xl flex flex-col items-center justify-center text-white p-4">
                      <RefreshCw className="w-9 h-9 animate-spin mb-2" />
                      <span className="text-xs font-bold tracking-wider">
                        {l('कलरिमेट्रिक बायोमार्कर विश्लेषण जारी है...', 'Analyzing Colorimetric Biomarkers...')}
                      </span>
                    </div>
                  )}
                </div>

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
                      {l('एआई बायोमार्कर ओवरले', 'AI Biomarker Overlay')}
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
                    {l('तस्वीर बदलें (Upload Another)', 'Change Photo / Upload Another')}
                  </button>
                </div>
              </div>
            ) : (
              /* Dropzone Placeholder with Anatomical Screening Diagram */
              <div className="py-5 sm:py-7 space-y-4 w-full">
                <ScreeningGuideSVG type={screeningType} className="mx-auto shadow-xs rounded-2xl" />
                <div>
                  <span className="text-sm sm:text-base font-bold text-primary block">
                    {l('ऊपर दिए चित्र के अनुसार फोटो लें या अपलोड करें', 'Follow guide above to capture or upload photo')}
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
                    <span>{l('कैमरा से फोटो लें', 'Take Eye Photo')}</span>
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
                {screeningType === 'ANEMIA' ? l('पलक नीचे खींचें', 'Lower eyelid') : l('सफेद भाग पर ध्यान', 'Focus sclera')}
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
            disabled={(!selectedImage && !selectedFile) || loading || (imageQuality && !imageQuality.ok)}
            className="w-full min-h-[48px] py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 shadow-sm cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>{l('प्रारंभिक जांच जारी है...', 'Running Preliminary Check...')}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>{l('प्रारंभिक स्वास्थ्य जांच शुरू करें', 'Run Preliminary Check')}</span>
              </>
            )}
          </Button>
        </div>

        {/* Right Column: Results & Clinical Actions (6 cols) */}
        <div className="lg:col-span-6 clean-card p-5 sm:p-6 space-y-5 border border-border-subtle shadow-card">
          {result ? (
            <div className="space-y-5 animate-fadeIn">

              {/* Prominent Simulated Demo Data Warning */}
              {result.is_demo && (
                <div className="p-3.5 rounded-2xl bg-emergency/15 border-2 border-emergency text-emergency text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-xs">
                  <AlertCircle className="w-4 h-4 text-emergency shrink-0" />
                  <span>DEMO / SIMULATED DATA — not a real screening</span>
                </div>
              )}

              {/* Estimated ROI Notice */}
              {result.roi_localization_method === 'estimated' && (
                <div className="p-4 rounded-2xl bg-warning/15 border-2 border-warning/40 text-primary text-xs leading-relaxed flex items-start gap-3 shadow-xs">
                  <AlertCircle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-sm font-bold block mb-1 text-primary">
                      {l('अनुमानित क्षेत्र चेतावनी (Estimated ROI)', 'Estimated ROI Warning — Lower Clinical Reliability')}
                    </strong>
                    <span className="text-muted">
                      {l('तस्वीर में लक्षित क्षेत्र स्पष्ट रूप से नहीं मिला। यह परिणाम अनुमानित क्रॉप पर आधारित है। बेहतर रोशनी में दोबारा फोटो लें।', 'Target region could not be localized precisely with high confidence. Result uses estimated fallback crop.')}
                    </span>
                  </div>
                </div>
              )}

              {/* Persistent Medical Disclaimer */}
              <div className="p-3.5 rounded-2xl bg-forest/10 border border-forest/20 text-xs text-primary flex items-start gap-2.5 shadow-xs">
                <Info className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="block font-semibold">
                    {l('यह प्रारंभिक AI जांच है, अंतिम चिकित्सा निदान नहीं। किसी भी चिंता के लिए डॉक्टर से परामर्श लें।', 'Preliminary AI screening — not a final medical diagnosis. Always consult a licensed physician.')}
                  </strong>
                </div>
              </div>

              {/* Header result badge & title */}
              <div className="border-b border-border-subtle pb-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs uppercase tracking-wider font-bold text-muted">
                    {l('प्रारंभिक जांच सारांश (अपुष्ट)', 'Preliminary Screening Summary (Non-Diagnostic)')}
                  </span>
                  <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                    result.risk?.includes('HIGH') || result.risk?.includes('SUSPECTED') || result.risk?.includes('ACTIVE')
                      ? 'bg-emergency text-white'
                      : result.risk?.includes('MILD') || result.risk?.includes('BORDERLINE') || result.risk?.includes('MODERATE')
                        ? 'bg-warning text-warning-contrast font-bold'
                        : 'bg-forest text-white'
                  }`}>
                    {result.risk === 'HIGH_ANEMIA_RISK'
                      ? l('खून की कमी का प्रारंभिक संकेत', 'Possible Anemia Cue')
                      : result.risk === 'MODERATE_ANEMIA_RISK'
                        ? l('हल्का फीकापन संकेत', 'Mild Pallor Cue')
                      : result.risk === 'JAUNDICE_RISK'
                        ? l('पीलिया का प्रारंभिक संकेत', 'Possible Jaundice Cue')
                        : result.risk === 'ORAL_LESION_SUSPECTED'
                          ? l('मुख जांच आवश्यक', 'Oral Exam Advised')
                          : result.risk === 'ACTIVE_INFLAMMATION_RISK'
                            ? l('त्वचा जांच आवश्यक', 'Dermatology Exam Advised')
                            : result.risk === 'NORMAL'
                              ? l('कोई बड़ा संकेत नहीं (प्रारंभिक)', 'No Major Cue (Preliminary)')
                              : result.risk}
                  </span>
                </div>
                <h3 className="font-serif font-bold text-xl text-primary">
                  {result.type}
                </h3>
                {result.visual_classification && (
                  <div className="mt-2.5 p-3 rounded-xl bg-forest/10 border border-forest/25 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{l('तस्वीर अवलोकन (AI सहायक)', 'Preliminary Visual Observation')}</span>
                      </span>
                      {result.vision_provider && (
                        <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface text-muted border border-border-subtle">
                          {result.vision_provider}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-primary">{result.visual_classification}</p>
                    {Array.isArray(result.differential_possibilities) && result.differential_possibilities.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {result.differential_possibilities.map((diff, dIdx) => (
                          <span key={dIdx} className="text-xs px-2 py-0.5 rounded-lg bg-surface text-secondary border border-border-subtle">
                            {diff}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Estimated Clinical Metric Highlight Card */}
              {result.estimated_metric && (
                <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-muted block uppercase tracking-wider">
                      {l('अनुमानित क्लिनिकल मान (Estimated Metric):', 'Estimated Clinical Metric:')}
                    </span>
                    <span className="font-serif font-bold text-lg sm:text-xl text-primary">
                      {toEnglishDigits(result.estimated_metric)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handlePlayResult}
                    title="Audio Suniye"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-surface text-forest hover:bg-forest/10 border border-border-subtle flex items-center justify-center shadow-xs cursor-pointer"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>
              )}

              {/* Biomarker Index Breakdown */}
              <div className="bg-surface-secondary p-4 rounded-2xl text-xs space-y-2.5 border border-border-subtle">
                <div className="flex justify-between items-center">
                  <span className="text-muted">Biomarker Model:</span>
                  <span className="font-medium text-primary text-right truncate max-w-[200px]">{result.biomarker}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted">Calculated Index Score:</span>
                  <span className="font-mono font-bold text-primary text-sm">{toEnglishDigits(result.score)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted">Clinical Cutoff Baseline:</span>
                  <span className="font-mono text-muted">{toEnglishDigits(result.threshold)}</span>
                </div>
                {result.quality && (
                  <div className="flex justify-between items-center pt-1 border-t border-border-subtle">
                    <span className="text-muted">{l('रोशनी व गुणवत्ता:', 'Lighting & Quality:')}</span>
                    <span className="text-xs text-forest font-medium">{result.quality}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1 border-t border-border-subtle">
                  <span className="text-muted">{l('लक्षित क्षेत्र पहचान:', 'ROI Localization:')}</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    result.roi_localization_method === 'detected'
                      ? 'bg-forest/15 text-forest border border-forest/20'
                      : 'bg-warning/20 text-warning border border-warning/30'
                  }`}>
                    {result.roi_localization_method === 'detected' ? '🎯 Detected (MediaPipe)' : '📐 Estimated (Fallback)'}
                  </span>
                </div>
              </div>

              {/* Visual Biomarker Spectrum Animated Gauge */}
              {typeof result.score === 'number' && typeof result.threshold === 'number' && (
                <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-2.5 shadow-2xs">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-primary flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-forest" />
                      <span>{l('बायोमार्कर स्पेक्ट्रम विश्लेषण', 'Biomarker Spectrum Analysis', 'Biomarker Spectrum Jaanch')}</span>
                    </span>
                    <span className="font-mono text-xs font-bold text-muted">
                      Score: {toEnglishDigits(result.score.toFixed(3))} | Cutoff: {toEnglishDigits(result.threshold.toFixed(2))}
                    </span>
                  </div>

                  {(() => {
                    let scorePct = 50;
                    let cutoffPct = 50;
                    if (screeningType === 'ANEMIA') {
                      scorePct = Math.max(5, Math.min(95, ((result.score - 0.05) / (0.45 - 0.05)) * 100));
                      cutoffPct = Math.max(5, Math.min(95, ((result.threshold - 0.05) / (0.45 - 0.05)) * 100));
                    } else if (screeningType === 'JAUNDICE') {
                      scorePct = Math.max(5, Math.min(95, ((result.score - 0) / (0.35 - 0)) * 100));
                      cutoffPct = Math.max(5, Math.min(95, ((result.threshold - 0) / (0.35 - 0)) * 100));
                    }
                    return (
                      <div className="relative pt-6 pb-4">
                        {/* Score Pin Marker */}
                        <div
                          className="absolute top-0 transform -translate-x-1/2 flex flex-col items-center transition-all duration-700 z-10"
                          style={{ left: `${scorePct}%` }}
                        >
                          <span className="px-2 py-0.5 rounded-md bg-primary text-surface text-xs font-mono font-bold shadow-xs whitespace-nowrap">
                            Score: {toEnglishDigits(result.score.toFixed(3))}
                          </span>
                          <div className="w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-primary" />
                        </div>

                        {/* Spectrum Track */}
                        <div className={`h-4 rounded-full overflow-hidden shadow-inner flex ${
                          screeningType === 'ANEMIA'
                            ? 'bg-gradient-to-r from-red-500 via-amber-400 to-emerald-500'
                            : 'bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500'
                        }`} />

                        {/* Cutoff Marker */}
                        <div
                          className="absolute top-4 transform -translate-x-1/2 flex flex-col items-center z-5"
                          style={{ left: `${cutoffPct}%` }}
                        >
                          <div className="w-0.5 h-6 bg-primary border-dashed shadow-xs" />
                          <span className="text-xs font-bold text-muted mt-1 whitespace-nowrap">
                            Cutoff ({toEnglishDigits(result.threshold.toFixed(2))})
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex justify-between items-center text-xs text-muted font-semibold pt-1">
                    <span>
                      {screeningType === 'ANEMIA'
                        ? l('⚠️ उच्च जोखिम (< 0.20)', '⚠️ High Risk (< 0.20)')
                        : l('✅ सुरक्षित (< 0.15)', '✅ Safe (< 0.15)')}
                    </span>
                    <span>
                      {screeningType === 'ANEMIA'
                        ? l('✅ सुरक्षित (> 0.20)', '✅ Safe (> 0.20)')
                        : l('⚠️ उच्च जोखिम (> 0.15)', '⚠️ High Risk (> 0.15)')}
                    </span>
                  </div>
                </div>
              )}

              {/* Clinician Confirmation & PHC Referral Guidance */}
              <div className="p-4 rounded-2xl bg-info-bg/70 border border-info-border text-xs leading-relaxed text-info-text space-y-1.5">
                <strong className="font-bold flex items-center gap-1.5 text-sm">
                  <Stethoscope className="w-4 h-4 shrink-0" />
                  <span>{l('चिकित्सक व लैब पुष्टि निर्देश:', 'Clinician & Lab Confirmation Guidance:')}</span>
                </strong>
                <p>
                  {screeningType === 'ANEMIA'
                    ? l('रक्त की कमी की सटीक पुष्टि केवल रक्त जांच (CBC / हीमोग्लोबिन टेस्ट) से होती है। कृपया नजदीकी PHC या स्वास्थ्य केंद्र पर जांच कराएं।', 'Only a blood test (CBC / Hemoglobin) confirms anemia. Visit your nearest PHC or clinic to verify.')
                    : screeningType === 'JAUNDICE'
                      ? l('पीलिया की पुष्टि के लिए डॉक्टर की जांच व Liver Function Test (Serum Bilirubin) आवश्यक है। गहरे पीले पेशाब या बुखार में देर न करें।', 'Confirmation requires medical exam and a Serum Bilirubin (LFT) test. Seek prompt care if fatigue, dark urine, or fever occur.')
                      : screeningType === 'ORAL'
                        ? l('मुख के किसी भी सफेद या लाल चकत्ते की जांच केवल दंत चिकित्सक / ENT विशेषज्ञ ही कर सकते हैं। तंबाकू/गुटखा तुरंत बंद करें।', 'Any persistent mouth patch requires examination by a Dentist or ENT specialist. Cease tobacco/areca nut immediately.')
                        : l('त्वचा के चकत्ते या घाव का सही उपचार त्वचा विशेषज्ञ / PHC चिकित्सक की प्रत्यक्ष जांच से ही तय होता है।', 'Skin rashes require an in-person clinician or dermatologist evaluation for safe targeted treatment.')}
                </p>
              </div>

              {/* Plain-Language Advisory Note Card */}
              <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle text-xs leading-relaxed text-primary space-y-1.5">
                <span className="font-bold text-forest dark:text-sage mb-1 flex items-center gap-1.5 text-sm">
                  <Stethoscope className="w-4 h-4" />
                  <span>{l('शुरुआती देखभाल सुझाव:', 'Supportive Next-Step Guidance:')}</span>
                </span>
                <p className="text-primary text-xs leading-relaxed">
                  {result.recommendation}
                </p>
              </div>

              {/* CCRAS Ayurvedic Care Advice */}
              {result.ayurveda && (
                <div className="p-4 rounded-2xl bg-forest/10 border border-forest/20 text-xs leading-relaxed text-primary space-y-1.5">
                  <span className="font-bold text-forest mb-1 flex items-center gap-1.5 text-sm">
                    <Sparkles className="w-4 h-4 text-forest" />
                    <span>{l('आयुर्वेदिक पोषण व उपाय (CCRAS):', 'Ayurvedic Dietary & Herbal Care:')}</span>
                  </span>
                  <p className="text-primary text-xs leading-relaxed">
                    {result.ayurveda}
                  </p>
                </div>
              )}

              {/* Referral & Action Buttons */}
              <div className="space-y-3 pt-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setShowReferralModal(true)}
                  className="w-full min-h-[48px] py-3.5 px-4 text-xs shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>{l('पीएचसी डॉक्टर के लिए रेफरल पर्चा खोलें', 'Open Referral Slip for PHC Doctor')}</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>

                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleCopySummary}
                    className="min-h-[48px] text-xs flex items-center justify-center gap-1.5"
                  >
                    {copiedSummary ? <Check className="w-4 h-4 text-forest" /> : <Copy className="w-4 h-4 text-muted" />}
                    <span>{copiedSummary ? l('कॉपी हो गया', 'Copied') : l('रिपोर्ट कॉपी करें', 'Copy Summary')}</span>
                  </Button>

                  <Link
                    to="/mitra/chat"
                    className="btn-secondary min-h-[48px] text-xs flex items-center justify-center gap-1.5 rounded-2xl font-bold border border-border-subtle bg-surface hover:bg-surface-secondary"
                  >
                    <Stethoscope className="w-4 h-4 text-forest" />
                    <span>{l('संजीवनी सहायक से सलाह लें', 'Discuss with Health Assistant')}</span>
                  </Link>
                </div>
              </div>

            </div>
          ) : screeningError ? (
            <div className="py-12 px-4 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emergency/15 text-emergency flex items-center justify-center mx-auto shadow-inner">
                <AlertCircle className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-emergency">
                  {l('एआई जांच असफल रही (Screening Failed)', 'AI Screening Failed', 'AI Jaanch Asafal Rahi')}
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
            /* Biomarker Reference & Calibration Guide (Pre-Scan Idle State) */
            <div className="space-y-4 animate-fadeIn">
              <div className="flex items-center gap-2.5 pb-3 border-b border-border-subtle">
                <div className="w-8 h-8 rounded-xl bg-forest-subtle text-forest dark:text-sage flex items-center justify-center shrink-0">
                  <FlaskConical className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-sm sm:text-base text-primary">
                    {l('बायोमार्कर संदर्भ एवं कैलिब्रेशन गाइड', 'Biomarker Reference & Calibration Guide')}
                  </h3>
                  <p className="text-xs text-muted">
                    {l('OpenCV व कलरिमेट्रिक एज डायग्नोस्टिक मानक', 'OpenCV Colorimetric Edge Standards')}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-primary flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-tier-yellow-text" />
                      Gray-World & CLAHE Normalization
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-forest-subtle text-forest dark:text-sage border border-border-subtle">
                      Preprocessing
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {l('पहाड़ी इलाकों में धूप-छांव और असमान रोशनी को स्वचालित रूप से संतुलित करता है ताकि ऊतक का वास्तविक रंग स्पष्ट रहे।', 'Corrects ambient mountain lighting conditions and enhances mucosal contrast before colorimetric indexing.')}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-primary flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-tier-red-text" />
                      CIELAB a*/L* Erythema Index
                    </span>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-tier-red-bg text-tier-red-text border border-tier-red-border">
                      Cutoff: 0.20
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {l('कंजंक्टिवा के हीमोग्लोबिन लालिमा को मापता है। 0.20 से कम मान एनीमिया (रक्त की कमी) के उच्च जोखिम का संकेत देता है।', 'Measures palpebral conjunctiva redness; indices < 0.20 indicate high risk of microcytic or nutritional anemia.')}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-primary flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-tier-yellow-text" />
                      HSV Scleral Icterus Ratio
                    </span>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border">
                      Cutoff: 0.35
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {l('आंख की पुतली के सफेद भाग (स्क्लेरा) में पीले रंग के फैलाव का विश्लेषण करता है, जिससे पीलिया का प्रारंभिक संकेत मिलता है।', 'Quantifies yellow pigment distribution on the sclera for early jaundice and elevated bilirubin detection.')}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-primary flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-forest dark:text-sage" />
                      ABDM FHIR Diagnostic Report
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-forest-subtle text-forest dark:text-sage border border-border-subtle">
                      Compliance
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    {l('जांच रिपोर्ट स्वतः आयुष्मान भारत डिजिटल मिशन (ABDM) प्रारूप में तैयार होती है जिसे पीएचसी डॉक्टर को दिखाया जा सकता है।', 'Generates a standardized FHIR R4 diagnostic slip for referral to local Primary Health Centers.')}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-forest-subtle text-center text-xs text-forest dark:text-sage font-medium border border-border-subtle">
                {l('👈 बाईं ओर तस्वीर चुनें या कैमरा चालू करके स्कैन करें', '👈 Select an image on the left or use camera to start scan')}
              </div>
            </div>
          )}
        </div>

      </div>

      {/* ── Accessible Radix Dialog: ABDM FHIR Referral Modal ─────────────────── */}
      <Dialog open={showReferralModal && !!result} onOpenChange={setShowReferralModal}>
        <DialogContent className="max-w-lg w-[94vw] p-6 space-y-5 rounded-3xl">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-forest/15 text-forest flex items-center justify-center font-bold">
                सं
              </div>
              <div>
                <DialogTitle className="font-serif font-bold text-base text-primary">
                  {l('एबीडीएम डायग्नोस्टिक रेफरल पर्चा', 'ABDM Diagnostic Referral Slip')}
                </DialogTitle>
                <p className="text-xs text-muted">
                  Ayushman Bharat Digital Mission • FHIR R4 DiagnosticReport
                </p>
              </div>
            </div>
          </DialogHeader>

          {/* Demo Notice inside Modal */}
          {result?.is_demo && (
            <div className="p-3 rounded-2xl bg-emergency/10 border border-emergency/30 text-emergency text-xs font-bold text-center uppercase tracking-wide">
              ⚠️ DEMO / SIMULATED DATA — not a real screening (Do not use for medical referral)
            </div>
          )}

          {/* Referral Slip Data Sheet */}
          <div className="bg-surface-secondary p-4 rounded-2xl text-xs space-y-2.5 border border-border-subtle font-mono">
            <div className="flex justify-between">
              <span className="text-muted">Patient Name:</span>
              <span className="font-bold text-primary">{user?.name || 'Aapka Naam (Self)'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Report ID:</span>
              <span className="font-bold text-primary">{result?.fhir_report?.id || 'SANJ-REF-001'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Date / Time:</span>
              <span>{result?.dateFormatted || (result?.timestamp ? formatDate(result.timestamp) : 'N/A')} {result?.timeFormatted || ''}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Screening Test:</span>
              <span className="font-bold">{result?.type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Biomarker Model:</span>
              <span className="font-bold text-primary">{result?.biomarker}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Calculated Score:</span>
              <span className="font-bold">{toEnglishDigits(result?.score)} (Cutoff: {toEnglishDigits(result?.threshold)})</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Estimated Metric:</span>
              <span className="font-bold text-forest">{toEnglishDigits(result?.estimated_metric || 'N/A')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Risk Grade:</span>
              <span className="font-bold">{result?.risk}</span>
            </div>
          </div>

          {/* Referral Note */}
          <div className="p-3.5 rounded-2xl bg-surface-secondary border border-border-subtle text-xs leading-relaxed">
            <span className="font-bold text-forest block mb-1">
              {l('प्राथमिक स्वास्थ्य केंद्र (PHC) चिकित्सक हेतु:', 'For Primary Health Centre (PHC) Physician:')}
            </span>
            <p className="text-primary">
              {result?.recommendation}
            </p>
          </div>

          {/* Modal Actions */}
          <div className="space-y-2 pt-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  if (result?.fhir_report) {
                    downloadAbdmFhirBundle(result.fhir_report);
                    toast.success(l('एबीडीएम एफएचआईआर डायग्नोस्टिक रिपोर्ट JSON डाउनलोड हुआ', 'ABDM FHIR DiagnosticReport JSON downloaded'));
                  }
                }}
                className="min-h-[48px] flex-1 py-3 px-4 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download FHIR JSON</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() => window.print()}
                className="min-h-[48px] flex-1 py-3 px-4 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{l('पर्चा प्रिंट करें', 'Print Referral Slip')}</span>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
