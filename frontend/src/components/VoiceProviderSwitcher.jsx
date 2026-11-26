import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2, ArrowLeftRight, Check, Sparkles, RefreshCw, Play, Square,
  ChevronDown, ChevronUp, SlidersHorizontal, Radio, ShieldCheck
} from 'lucide-react';
import {
  getVoiceProviderConfig,
  setVoiceProviderConfig,
  previewVoiceAudio,
  stopAllVoiceAudio,
  getCachedVoiceConfig,
} from '../api/voiceClient';
import { useLanguage } from '../context/LanguageContext';
import toast from 'react-hot-toast';

const DEFAULT_SARVAM_MODELS = [
  {
    id: 'bulbul:v3',
    nameHi: 'बुलबुल v3 (अल्ट्रा HD न्यूरल)',
    nameEn: 'Bulbul v3 (Ultra HD Neural)',
    name: 'Bulbul v3',
    descHi: 'नवीनतम हाई-डेफिनिशन न्यूरल वाणी मॉडल — प्राकृतिक व स्पष्ट उच्चारण',
    descEn: 'Latest high-definition neural voice model — natural and crisp pronunciation',
  },
];

const DEFAULT_SARVAM_SPEAKERS = [
  { id: 'meera', nameHi: 'मीरा', nameEn: 'Meera', name: 'Meera', gender: 'female', sampleHi: 'नमस्ते, मैं मीरा हूँ। संजीवनी स्वास्थ्य परामर्श में आपका स्वागत है।', sampleEn: 'Hello, I am Meera. Welcome to Sanjeevani health consultation.' },
  { id: 'ananya', nameHi: 'अनन्या', nameEn: 'Ananya', name: 'Ananya', gender: 'female', sampleHi: 'नमस्कार, मैं अनन्या हूँ। आपके स्वास्थ्य से जुड़ी किसी भी समस्या के लिए मैं यहाँ हूँ।', sampleEn: 'Hello, I am Ananya. I am here for all your health queries.' },
  { id: 'ritu', nameHi: 'रितु', nameEn: 'Ritu', name: 'Ritu', gender: 'female', sampleHi: 'नमस्ते जी, मैं रितु हूँ। शांत मन और स्वस्थ जीवन के लिए परामर्श शुरू करें।', sampleEn: 'Hello, I am Ritu. Let us begin consultation for a calm mind and healthy life.' },
  { id: 'priya', nameHi: 'प्रिया', nameEn: 'Priya', name: 'Priya', gender: 'female', sampleHi: 'प्रणाम, मैं प्रिया हूँ। संजीवनी एआई परामर्श सेवा में आपका स्वागत है।', sampleEn: 'Greetings, I am Priya. Welcome to Sanjeevani AI consultation service.' },
  { id: 'kavya', nameHi: 'काव्या', nameEn: 'Kavya', name: 'Kavya', gender: 'female', sampleHi: 'नमस्कार, मैं काव्या हूँ। संजीवनी सेवा में आपका हार्दिक स्वागत है।', sampleEn: 'Greetings, I am Kavya. A warm welcome to Sanjeevani service.' },
  { id: 'shreya', nameHi: 'श्रेया', nameEn: 'Shreya', name: 'Shreya', gender: 'female', sampleHi: 'नमस्ते, मैं डॉ. श्रेया हूँ। स्वास्थ्य जांच में मैं आपकी सहायता करूँगी।', sampleEn: 'Hello, I am Dr. Shreya. I will assist you with your health assessment.' },
  { id: 'shubh', nameHi: 'शुभ', nameEn: 'Shubh', name: 'Shubh', gender: 'male', sampleHi: 'नमस्कार, मैं शुभ हूँ। अपनी स्वास्थ्य समस्या मुझे विस्तार से बताएं।', sampleEn: 'Greetings, I am Shubh. Please share your health symptoms in detail.' },
  { id: 'arjun', nameHi: 'अर्जुन', nameEn: 'Arjun', name: 'Arjun', gender: 'male', sampleHi: 'प्रणाम, मैं अर्जुन हूँ। पहाड़ों के मौसम और सेहत के लिए परामर्श लें।', sampleEn: 'Greetings, I am Arjun. Feel free to seek consultation for health in mountain weather.' },
  { id: 'rahul', nameHi: 'राहुल', nameEn: 'Rahul', name: 'Rahul', gender: 'male', sampleHi: 'नमस्कार, मैं राहुल हूँ। आज आपका स्वास्थ्य कैसा है?', sampleEn: 'Hello, I am Rahul. How are you feeling today?' },
  { id: 'aditya', nameHi: 'आदित्य', nameEn: 'Aditya', name: 'Aditya', gender: 'male', sampleHi: 'नमस्ते, मैं डॉ. आदित्य हूँ। संजीवनी में आपका स्वागत है।', sampleEn: 'Hello, I am Dr. Aditya. Welcome to Sanjeevani.' },
  { id: 'amit', nameHi: 'अमित', nameEn: 'Amit', name: 'Amit', gender: 'male', sampleHi: 'नमस्कार, मैं डॉ. अमित हूँ। आज आपकी सेहत कैसी है?', sampleEn: 'Greetings, I am Dr. Amit. How is your health today?' },
  { id: 'dev', nameHi: 'देव', nameEn: 'Dev', name: 'Dev', gender: 'male', sampleHi: 'प्रणाम, मैं देव हूँ। संजीवनी स्वास्थ्य परामर्श में आपका स्वागत है।', sampleEn: 'Greetings, I am Dev. Welcome to Sanjeevani health consultation.' },
];

const DEFAULT_SARVAM_SPEAKERS_BY_MODEL = {
  'bulbul:v3': DEFAULT_SARVAM_SPEAKERS,
  'bulbul:v2': DEFAULT_SARVAM_SPEAKERS,
};

const DEFAULT_BHASHINI_MODELS = [
  {
    id: 'ai4bharat/indic-tts-coqui-indo_aryan-gpu--t4',
    nameHi: 'कोकी इंडो-आर्यन (हिंदी / गढ़वाली)',
    nameEn: 'Coqui Indo-Aryan (Hindi / Pahari)',
    name: 'Coqui Indo-Aryan',
    descHi: 'AI4Bharat राष्ट्रीय वाणी मॉडल — हिंदी, गढ़वाली, कुमाऊँनी व उत्तर भारतीय भाषाएँ',
    descEn: 'AI4Bharat National Voice Model — Hindi, Garhwali, Kumaoni & North Indian languages',
  },
  {
    id: 'ai4bharat/indic-tts-coqui-dravidian-gpu--t4',
    nameHi: 'कोकी द्रविड़ियन (दक्षिण भारतीय)',
    nameEn: 'Coqui Dravidian (South Indic)',
    name: 'Coqui Dravidian',
    descHi: 'AI4Bharat राष्ट्रीय वाणी मॉडल — तमिल, तेलुगु, कन्नड़ व मलयालम भाषाएँ',
    descEn: 'AI4Bharat National Voice Model — Tamil, Telugu, Kannada & Malayalam languages',
  },
];

const DEFAULT_BHASHINI_GENDERS = [
  { id: 'female', nameHi: 'महिला स्वर (Female)', nameEn: 'Female Voice', name: 'Female Voice', sampleHi: 'नमस्ते! यह भाषिणी राष्ट्रीय महिला वाणी मॉडल का पूर्वावलोकन है।', sampleEn: 'Hello! This is a preview of the Bhashini national female voice model.' },
  { id: 'male', nameHi: 'पुरुष स्वर (Male)', nameEn: 'Male Voice', name: 'Male Voice', sampleHi: 'नमस्कार! यह भाषिणी राष्ट्रीय पुरुष वाणी मॉडल का पूर्वावलोकन है।', sampleEn: 'Hello! This is a preview of the Bhashini national male voice model.' },
];

const getSpeakerName = (spk, isHindi) => {
  if (!spk) return '';
  if (spk.nameHi && spk.nameEn) return isHindi ? spk.nameHi : spk.nameEn;
  if (!spk.name) return spk.id || '';
  const match = spk.name.match(/^([^(]+)\s*\(([^)]+)\)$/);
  if (match) {
    const part1 = match[1].trim();
    const part2 = match[2].trim();
    return /[\u0900-\u097F]/.test(part1) ? (isHindi ? part1 : part2) : (isHindi ? part2 : part1);
  }
  return spk.name;
};

const getModelLabel = (model, isHindi) => {
  if (!model) return '';
  if (model.nameHi && model.nameEn) return isHindi ? model.nameHi : model.nameEn;
  if (!model.name) return model.id || '';
  const match = model.name.match(/^([^(]+)\s*\(([^)]+)\)$/);
  if (match) {
    const part1 = match[1].trim();
    const part2 = match[2].trim();
    return /[\u0900-\u097F]/.test(part1) ? (isHindi ? part1 : part2) : (isHindi ? part2 : part1);
  }
  return model.name;
};

const getModelDesc = (model, isHindi) => {
  if (!model) return '';
  if (model.descHi && model.descEn) return isHindi ? model.descHi : model.descEn;
  return model.desc || '';
};

const getGenderLabel = (g, isHindi) => {
  if (!g) return '';
  if (g.nameHi && g.nameEn) return isHindi ? g.nameHi : g.nameEn;
  if (g.id === 'female' || g === 'female') return isHindi ? 'महिला स्वर' : 'Female Voice';
  if (g.id === 'male' || g === 'male') return isHindi ? 'पुरुष स्वर' : 'Male Voice';
  return g.name || g;
};

/**
 * VoiceProviderSwitcher
 *
 * Allows 1-click runtime switching between Bhashini AI (MeitY / AI4Bharat Indic Engine)
 * and Sarvam AI (Bulbul:v3 Neural Indic Voice), plus model, speaker/pitch & speed customization
 * with live interactive audio preview before selecting.
 */
export default function VoiceProviderSwitcher({
  compact = false,
  mode = 'dropdown', // 'dropdown' | 'compact' | 'settings-card'
  defaultExpanded = true,
  onCustomize,
  className = '',
}) {
  const { l, isHindi, toEnglishDigits } = useLanguage();
  const [config, setConfig] = useState(() => {
    const cached = getCachedVoiceConfig();
    const currentModel = cached?.sarvam_model || 'bulbul:v3';
    const speakersByModel = cached?.available_sarvam_speakers_by_model || DEFAULT_SARVAM_SPEAKERS_BY_MODEL;
    return {
      primary: cached?.primary || cached?.provider || 'bhashini',
      fallback: cached?.fallback || 'sarvam',
      offline_fallback: 'neural_indic',
      sarvam_model: currentModel,
      sarvam_speaker: cached?.sarvam_speaker || 'meera',
      bhashini_model: cached?.bhashini_model || 'ai4bharat/indic-tts-coqui-indo_aryan-gpu--t4',
      bhashini_gender: cached?.bhashini_gender || 'female',
      tts_speed: cached?.tts_speed || 1.0,
      available_sarvam_models: cached?.available_sarvam_models?.length ? cached.available_sarvam_models : DEFAULT_SARVAM_MODELS,
      available_sarvam_speakers: speakersByModel[currentModel] || DEFAULT_SARVAM_SPEAKERS,
      available_sarvam_speakers_by_model: speakersByModel,
      available_bhashini_models: cached?.available_bhashini_models?.length ? cached.available_bhashini_models : DEFAULT_BHASHINI_MODELS,
      available_bhashini_genders: cached?.available_bhashini_genders?.length ? cached.available_bhashini_genders : DEFAULT_BHASHINI_GENDERS,
    };
  });

  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activePreviewId, setActivePreviewId] = useState(null);
  const [expandedDetails, setExpandedDetails] = useState(defaultExpanded);
  const [speakerGenderFilter, setSpeakerGenderFilter] = useState('all'); // 'all' | 'female' | 'male'
  const cancelPreviewRef = useRef(null);
  const previewReqIdRef = useRef(0);

  const normalizeStateWithCfg = (prev, cfg) => {
    const speakersByModel = cfg.available_sarvam_speakers_by_model || prev.available_sarvam_speakers_by_model || DEFAULT_SARVAM_SPEAKERS_BY_MODEL;
    const currentModel = cfg.sarvam_model || prev.sarvam_model || 'bulbul:v3';
    const modelSpeakers = speakersByModel[currentModel] || speakersByModel['bulbul:v3'] || DEFAULT_SARVAM_SPEAKERS;
    const resolvedPrimary = cfg.provider || cfg.primary || prev.primary;
    return {
      ...prev,
      ...cfg,
      primary: resolvedPrimary,
      provider: resolvedPrimary,
      fallback: resolvedPrimary === 'bhashini' ? 'sarvam' : 'bhashini',
      available_sarvam_models: cfg.available_sarvam_models?.length ? cfg.available_sarvam_models : prev.available_sarvam_models,
      available_sarvam_speakers: modelSpeakers,
      available_sarvam_speakers_by_model: speakersByModel,
      available_bhashini_models: cfg.available_bhashini_models?.length ? cfg.available_bhashini_models : prev.available_bhashini_models,
      available_bhashini_genders: cfg.available_bhashini_genders?.length ? cfg.available_bhashini_genders : prev.available_bhashini_genders,
    };
  };

  useEffect(() => {
    let mounted = true;
    getVoiceProviderConfig()
      .then((cfg) => {
        if (mounted && cfg) {
          setConfig((prev) => normalizeStateWithCfg(prev, cfg));
        }
      })
      .catch((err) => console.warn('Could not load voice provider config:', err));

    const handleSync = (e) => {
      if (mounted && e.detail) {
        setConfig((prev) => normalizeStateWithCfg(prev, e.detail));
      }
    };
    window.addEventListener('sanjeevani:voice-config-changed', handleSync);

    return () => {
      mounted = false;
      window.removeEventListener('sanjeevani:voice-config-changed', handleSync);
      stopAllVoiceAudio();
      cancelPreviewRef.current?.();
    };
  }, []);

  const handleUpdateConfig = async (patch) => {
    setLoading(true);
    try {
      const updated = {
        provider: patch.provider ?? config.primary,
        sarvam_model: patch.sarvam_model ?? config.sarvam_model,
        sarvam_speaker: patch.sarvam_speaker ?? config.sarvam_speaker,
        bhashini_model: patch.bhashini_model ?? config.bhashini_model,
        bhashini_gender: patch.bhashini_gender ?? config.bhashini_gender,
        tts_speed: patch.tts_speed ?? config.tts_speed,
        clear_cache: true,
      };
      const prevPrimary = config.primary;
      const res = await setVoiceProviderConfig(updated);
      const resolvedCfg = normalizeStateWithCfg(config, {
        ...res,
        provider: patch.provider ?? res?.provider ?? res?.primary ?? updated.provider,
        primary: patch.provider ?? res?.primary ?? res?.provider ?? updated.provider,
      });
      setConfig(resolvedCfg);
      window.dispatchEvent(new CustomEvent('sanjeevani:voice-config-changed', { detail: resolvedCfg }));

      if (patch.provider && patch.provider !== prevPrimary) {
        const primaryName = patch.provider === 'bhashini' ? (isHindi ? 'भाषिणी AI' : 'Bhashini AI') : (isHindi ? 'सर्वम AI' : 'Sarvam AI');
        const fallbackName = patch.provider === 'bhashini' ? (isHindi ? 'सर्वम AI' : 'Sarvam AI') : (isHindi ? 'भाषिणी AI' : 'Bhashini AI');
        toast.success(l(`प्राथमिक: ${primaryName} • बैकअप: ${fallbackName}`, `Primary: ${primaryName} • Fallback: ${fallbackName}`), { duration: 3000 });
      } else {
        toast.success(l('वाणी मॉडल व आवाज़ सेटिंग सुरक्षित की गई', 'Voice model & speaker settings saved'), { duration: 2200 });
      }
    } catch (err) {
      console.error('Failed to update voice config:', err);
      toast.error(l('वॉइस सेटिंग अपडेट करने में त्रुटि आई', 'Failed to update voice settings'));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSarvamModel = (targetModel) => {
    if (loading) return;
    const speakersByModel = config.available_sarvam_speakers_by_model || DEFAULT_SARVAM_SPEAKERS_BY_MODEL;
    const validSpeakers = speakersByModel[targetModel] || speakersByModel['bulbul:v3'] || [];
    const isCurrentSpeakerValid = validSpeakers.some((s) => s.id === config.sarvam_speaker);
    const nextSpeaker = isCurrentSpeakerValid ? config.sarvam_speaker : (validSpeakers[0]?.id || 'meera');

    handleUpdateConfig({
      sarvam_model: targetModel,
      sarvam_speaker: nextSpeaker,
    });
  };

  const handleSwitchProvider = (targetProvider) => {
    if (loading || targetProvider === config.primary) return;
    handleUpdateConfig({ provider: targetProvider });
  };

  const togglePrimary = () => {
    const next = config.primary === 'bhashini' ? 'sarvam' : 'bhashini';
    handleSwitchProvider(next);
  };

  const isBhashini = config.primary === 'bhashini';

  const stopActivePreview = () => {
    previewReqIdRef.current++;
    stopAllVoiceAudio();
    if (cancelPreviewRef.current) {
      cancelPreviewRef.current();
      cancelPreviewRef.current = null;
    }
    setActivePreviewId(null);
  };

  const playPreview = async (previewId, { text, provider, model, speaker, gender }) => {
    if (activePreviewId === previewId) {
      stopActivePreview();
      return;
    }
    stopActivePreview();
    const myReqId = previewReqIdRef.current;
    setActivePreviewId(previewId);

    try {
      const cleanup = await previewVoiceAudio({
        text,
        language: isHindi ? 'hi' : 'en',
        gender: gender || 'female',
        provider: provider || config.primary,
        model,
        speaker,
        onStart: () => {},
        onEnd: () => {
          if (previewReqIdRef.current === myReqId) {
            setActivePreviewId(null);
          }
        },
      });

      if (previewReqIdRef.current !== myReqId) {
        cleanup?.();
        return;
      }
      cancelPreviewRef.current = cleanup;
    } catch {
      if (previewReqIdRef.current === myReqId) {
        setActivePreviewId(null);
      }
    }
  };

  const sarvamModels = config.available_sarvam_models || DEFAULT_SARVAM_MODELS;
  const sarvamSpeakersByModel = config.available_sarvam_speakers_by_model || DEFAULT_SARVAM_SPEAKERS_BY_MODEL;
  const sarvamSpeakers = sarvamSpeakersByModel[config.sarvam_model] || sarvamSpeakersByModel['bulbul:v3'] || DEFAULT_SARVAM_SPEAKERS;
  const bhashiniModels = config.available_bhashini_models || DEFAULT_BHASHINI_MODELS;
  const bhashiniGenders = config.available_bhashini_genders || DEFAULT_BHASHINI_GENDERS;

  const activeSpeakerObj = sarvamSpeakers.find((s) => s.id === config.sarvam_speaker);
  const activeSpeakerLabel = getSpeakerName(activeSpeakerObj, isHindi) || config.sarvam_speaker;
  const activeVoiceBadge = isBhashini
    ? `${isHindi ? 'भाषिणी' : 'Bhashini'} • ${config.bhashini_gender === 'male' ? l('पुरुष', 'Male') : l('महिला', 'Female')}`
    : `${isHindi ? 'सर्वम' : 'Sarvam'} • ${activeSpeakerLabel}`;

  // ── COMPACT BADGE MODE ──────────────────────────────────────────────────────
  if (compact || mode === 'compact') {
    return (
      <div className={`${className.includes('hidden') ? '' : 'inline-flex '}items-center gap-1 min-w-0 max-w-full ${className}`}>
        <button
          type="button"
          onClick={onCustomize || togglePrimary}
          disabled={loading}
          className="inline-flex items-center gap-1.5 sm:gap-2 h-10 px-2.5 sm:px-3 min-w-0 max-w-full w-full sm:w-auto rounded-xl text-xs font-bold bg-surface-secondary hover:bg-forest-subtle text-primary border border-border-subtle hover:border-forest/40 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
          title={
            onCustomize
              ? l('भाषिणी / सर्वम वाणी मॉडल व आवाज़ बदलें', 'Choose Sarvam or Bhashini audio model & voice')
              : l(`प्राथमिक आवाज़ बदलें (${isBhashini ? 'भाषिणी' : 'सर्वम'})`, `Switch engine (${isBhashini ? 'Bhashini' : 'Sarvam'})`)
          }
        >
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-forest dark:text-sage shrink-0" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
          )}
          <span className="truncate min-w-0">{activeVoiceBadge}</span>
          {onCustomize ? (
            <SlidersHorizontal className="w-3.5 h-3.5 text-muted shrink-0" />
          ) : (
            <ArrowLeftRight className="w-3 h-3 text-muted shrink-0" />
          )}
        </button>
      </div>
    );
  }

  // ── SETTINGS CARD MODE (Mounted in Profile, Consultation Audio Studio, & Live Room) ─
  if (mode === 'settings-card') {
    const filteredSarvamSpeakers = sarvamSpeakers.filter((spk) =>
      speakerGenderFilter === 'all' ? true : spk.gender === speakerGenderFilter
    );

    return (
      <div className={`space-y-5 ${className}`}>
        {/* Header Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border-subtle">
          <div>
            <h3 className="text-base sm:text-lg font-serif font-bold text-primary flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-forest dark:text-sage shrink-0" />
              <span>{l('वाणी इंजन व ऑडियो मॉडल चयन (Sarvam / Bhashini)', 'Voice Engine & Audio Model Selection')}</span>
            </h3>
            <p className="text-xs sm:text-sm text-muted mt-0.5 leading-relaxed">
              {l(
                'अपनी सुविधा अनुसार भाषिणी (राष्ट्रीय इंडिक) या सर्वम (न्यूरल HD) इंजन, मॉडल और आवाज़ सुनकर चुनें।',
                'Choose between Bhashini (MeitY Indic) and Sarvam AI (Bulbul Neural), select voice models, and preview audio live.'
              )}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-tier-green-bg text-tier-green-text border border-tier-green-border text-xs font-bold self-start sm:self-center shrink-0">
            <Radio className="w-3.5 h-3.5" />
            <span>{activeVoiceBadge}</span>
          </div>
        </div>

        {/* 2-Column Responsive Cards for Primary Engine Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Engine Card 1: Bhashini AI */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border transition-all flex flex-col justify-between gap-4 ${
              isBhashini
                ? 'bg-forest-subtle border-forest dark:border-sage ring-2 ring-forest/20 dark:ring-sage/30 shadow-xs'
                : 'bg-surface border-border-subtle hover:border-border-strong'
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleSwitchProvider('bhashini')}
                  aria-pressed={isBhashini}
                  className="flex items-center gap-2.5 text-left cursor-pointer min-h-[44px]"
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      isBhashini ? 'bg-forest text-white' : 'border-2 border-border-strong bg-surface'
                    }`}
                  >
                    {isBhashini && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span className="text-sm sm:text-base font-serif font-bold text-primary">
                    {isHindi ? 'भाषिणी AI (Bhashini)' : 'Bhashini AI'}
                  </span>
                </button>
                <span className="text-xs bg-tier-green-bg text-tier-green-text border border-tier-green-border font-bold px-2.5 py-0.5 rounded-full shrink-0">
                  Digital India
                </span>
              </div>

              <p className="text-xs text-secondary leading-relaxed">
                {l(
                  'भारत सरकार का MeitY / AI4Bharat राष्ट्रीय इंडिक वाणी इंजन। हिंदी, गढ़वाली व क्षेत्रीय उच्चारण के लिए उपयुक्त।',
                  'Government of India MeitY / AI4Bharat Indic engine. Tailored for Hindi, Pahari dialects, and regional clarity.'
                )}
              </p>
            </div>

            <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleSwitchProvider('bhashini')}
                disabled={isBhashini || loading}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isBhashini
                    ? 'bg-forest text-white'
                    : 'bg-surface-secondary text-primary border border-border-subtle hover:bg-forest hover:text-white'
                }`}
              >
                {isBhashini ? l('✓ प्राथमिक सक्रिय', '✓ Primary Active') : l('भाषिणी चुनें', 'Select Bhashini')}
              </button>

              <button
                type="button"
                onClick={() =>
                  playPreview('bhashini-main-preview', {
                    text: isHindi
                      ? 'नमस्ते! यह भाषिणी वाणी मॉडल का परीक्षण संदेश है। हम आपकी स्वास्थ्य सहायता के लिए तत्पर हैं।'
                      : 'Hello! This is a test message from Bhashini voice model. We are ready to assist with your healthcare.',
                    provider: 'bhashini',
                    model: config.bhashini_model,
                    gender: config.bhashini_gender,
                  })
                }
                className={`min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer border ${
                  activePreviewId === 'bhashini-main-preview'
                    ? 'bg-[#B42824] text-white border-[#B42824]'
                    : 'bg-surface text-primary border-border-subtle hover:border-border-strong'
                }`}
              >
                {activePreviewId === 'bhashini-main-preview' ? (
                  <><Square className="w-3.5 h-3.5" /> <span>{l('रोकें', 'Stop')}</span></>
                ) : (
                  <><Volume2 className="w-3.5 h-3.5" /> <span>{l('सुनकर परखें', 'Preview Audio')}</span></>
                )}
              </button>
            </div>
          </div>

          {/* Engine Card 2: Sarvam AI */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border transition-all flex flex-col justify-between gap-4 ${
              !isBhashini
                ? 'bg-forest-subtle border-forest dark:border-sage ring-2 ring-forest/20 dark:ring-sage/30 shadow-xs'
                : 'bg-surface border-border-subtle hover:border-border-strong'
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleSwitchProvider('sarvam')}
                  aria-pressed={!isBhashini}
                  className="flex items-center gap-2.5 text-left cursor-pointer min-h-[44px]"
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      !isBhashini ? 'bg-forest text-white' : 'border-2 border-border-strong bg-surface'
                    }`}
                  >
                    {!isBhashini && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span className="text-sm sm:text-base font-serif font-bold text-primary">
                    {isHindi ? 'सर्वम AI (Sarvam)' : 'Sarvam AI'}
                  </span>
                </button>
                <span className="text-xs bg-info-bg text-info-text border border-info-border font-bold px-2.5 py-0.5 rounded-full shrink-0">
                  Bulbul v3 HD
                </span>
              </div>

              <p className="text-xs text-secondary leading-relaxed">
                {l(
                  'अल्ट्रा-लो लेटेंसी भारतीय न्यूरल वाणी मॉडल। 12 प्राकृतिक वक्ताओं और अत्यंत स्पष्ट उच्चारण के साथ।',
                  'Ultra-low latency Neural Indic voice engine featuring 12 natural voices and expressively clear phrasing.'
                )}
              </p>
            </div>

            <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleSwitchProvider('sarvam')}
                disabled={!isBhashini || loading}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  !isBhashini
                    ? 'bg-forest text-white'
                    : 'bg-surface-secondary text-primary border border-border-subtle hover:bg-forest hover:text-white'
                }`}
              >
                {!isBhashini ? l('✓ प्राथमिक सक्रिय', '✓ Primary Active') : l('सर्वम चुनें', 'Select Sarvam')}
              </button>

              <button
                type="button"
                onClick={() =>
                  playPreview('sarvam-main-preview', {
                    text: isHindi
                      ? 'नमस्ते! यह सर्वम बुलबुल न्यूरल वाणी मॉडल का परीक्षण संदेश है। उत्तराखंड के पहाड़ी क्षेत्रों में आपका स्वागत है।'
                      : 'Hello! This is a test message from Sarvam Bulbul neural voice model. Welcome to Uttarakhand health consultation.',
                    provider: 'sarvam',
                    model: config.sarvam_model,
                    speaker: config.sarvam_speaker,
                  })
                }
                className={`min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer border ${
                  activePreviewId === 'sarvam-main-preview'
                    ? 'bg-[#B42824] text-white border-[#B42824]'
                    : 'bg-surface text-primary border-border-subtle hover:border-border-strong'
                }`}
              >
                {activePreviewId === 'sarvam-main-preview' ? (
                  <><Square className="w-3.5 h-3.5" /> <span>{l('रोकें', 'Stop')}</span></>
                ) : (
                  <><Volume2 className="w-3.5 h-3.5" /> <span>{l('सुनकर परखें', 'Preview Audio')}</span></>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── MODEL, SPEAKER & PITCH CUSTOMIZATION STUDIO ── */}
        <div className="bg-surface border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-terracotta shrink-0" />
              <h4 className="font-serif font-bold text-sm sm:text-base text-primary">
                {l('ऑडियो मॉडल, वक्ता व गति अनुकूलन', 'Audio Models, Speakers & Speed')}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setExpandedDetails(!expandedDetails)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-surface-secondary text-xs font-semibold text-secondary hover:text-primary inline-flex items-center gap-1 cursor-pointer"
              aria-expanded={expandedDetails}
            >
              <span>{expandedDetails ? l('संक्षिप्त करें', 'Hide Models') : l('सभी मॉडल दिखाएं', 'Show Models')}</span>
              {expandedDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {expandedDetails && (
            <div className="space-y-6 animate-fadeIn">
              {/* SECTION A: SARVAM AI MODELS & SPEAKERS */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-info shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-primary">
                      {l('सर्वम AI — मॉडल व वक्ता चयन', 'Sarvam AI — Model & Speaker Selection')}
                    </span>
                  </div>
                  <span className="text-xs text-muted">
                    {l('सक्रिय: ', 'Active: ')}<strong className="text-primary">{config.sarvam_model}</strong> • <strong className="text-primary">{activeSpeakerLabel}</strong>
                  </span>
                </div>

                {/* Sarvam Models Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {sarvamModels.map((m) => {
                    const isSelected = config.sarvam_model === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectSarvamModel(m.id)}
                        aria-pressed={isSelected}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex items-start justify-between gap-2 min-h-[60px] ${
                          isSelected
                            ? 'bg-info-bg border-info-border text-info-text ring-1 ring-info-border'
                            : 'bg-surface-secondary/50 border-border-subtle hover:border-border-strong text-primary'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold">{getModelLabel(m, isHindi)}</span>
                            {isSelected && (
                              <span className="text-xs bg-forest text-white px-2 py-0.5 rounded-full font-bold">
                                {l('चयनित', 'Selected')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted leading-snug">{getModelDesc(m, isHindi)}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Sarvam Speakers Filter + Grid */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-secondary">
                      {l('उपलब्ध वक्ता (चुनने से पहले सुनें):', 'Available Speakers (Preview before selecting):')}
                    </p>
                    <div className="inline-flex bg-surface-secondary p-0.5 rounded-lg border border-border-subtle">
                      {[
                        { id: 'all', label: l('सभी', 'All') },
                        { id: 'female', label: l('महिला', 'Female') },
                        { id: 'male', label: l('पुरुष', 'Male') },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSpeakerGenderFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                            speakerGenderFilter === tab.id
                              ? 'bg-forest text-white'
                              : 'text-secondary hover:text-primary'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {filteredSarvamSpeakers.map((spk) => {
                      const isSelected = config.sarvam_speaker === spk.id;
                      const isPlaying = activePreviewId === `sarvam-spk-${spk.id}`;
                      const displayName = getSpeakerName(spk, isHindi);
                      const sampleText =
                        (isHindi ? spk.sampleHi : spk.sampleEn) ||
                        spk.sample ||
                        (isHindi ? `नमस्ते, मैं ${displayName} हूँ।` : `Hello, I am ${displayName}.`);

                      return (
                        <div
                          key={spk.id}
                          className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                            isSelected
                              ? 'bg-forest-subtle border-forest dark:border-sage ring-1 ring-forest/20'
                              : 'bg-surface-secondary/40 border-border-subtle hover:border-border-strong'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleUpdateConfig({ sarvam_speaker: spk.id, provider: 'sarvam' })}
                            aria-pressed={isSelected}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer min-h-[40px]"
                          >
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-xs ${
                                isSelected ? 'bg-forest text-white font-bold' : 'border border-border-strong bg-surface'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <span className="min-w-0 truncate block">
                              <span className="text-xs font-bold text-primary block truncate">{displayName}</span>
                              <span className="text-xs text-muted block truncate">{getGenderLabel(spk.gender, isHindi)}</span>
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              playPreview(`sarvam-spk-${spk.id}`, {
                                text: sampleText,
                                provider: 'sarvam',
                                model: config.sarvam_model,
                                speaker: spk.id,
                              })
                            }
                            aria-label={`${isPlaying ? l('रोकें', 'Stop') : l('सुनें', 'Play')} ${displayName}`}
                            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all shrink-0 cursor-pointer border ${
                              isPlaying
                                ? 'bg-[#B42824] text-white border-[#B42824]'
                                : 'bg-surface text-primary border-border-subtle hover:border-border-strong'
                            }`}
                          >
                            {isPlaying ? (
                              <><Square className="w-3 h-3" /> <span>{l('रोकें', 'Stop')}</span></>
                            ) : (
                              <><Play className="w-3 h-3" /> <span>{l('सुनें', 'Play')}</span></>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* SECTION B: BHASHINI AI MODELS & GENDERS */}
              <div className="space-y-3 pt-4 border-t border-border-subtle">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-tier-green-accent shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-primary">
                      {l('भाषिणी AI — क्षेत्रीय मॉडल व स्वर चयन', 'Bhashini AI — Regional Model & Voice Pitch')}
                    </span>
                  </div>
                  <span className="text-xs text-muted">
                    {l('सक्रिय स्वर: ', 'Active Pitch: ')}<strong className="text-primary">{getGenderLabel(config.bhashini_gender, isHindi)}</strong>
                  </span>
                </div>

                {/* Bhashini Model Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {bhashiniModels.map((bm) => {
                    const isSelected = config.bhashini_model === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => handleUpdateConfig({ bhashini_model: bm.id, provider: 'bhashini' })}
                        aria-pressed={isSelected}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between gap-1.5 min-h-[68px] ${
                          isSelected
                            ? 'bg-tier-green-bg border-tier-green-border text-tier-green-text ring-1 ring-tier-green-border'
                            : 'bg-surface-secondary/50 border-border-subtle hover:border-border-strong text-primary'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="text-xs font-bold">{getModelLabel(bm, isHindi)}</span>
                          {isSelected && (
                            <span className="text-xs bg-forest text-white px-2 py-0.5 rounded-full font-bold shrink-0">
                              {l('चयनित', 'Selected')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted leading-snug">{getModelDesc(bm, isHindi)}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Bhashini Voice Pitch Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {bhashiniGenders.map((bg) => {
                    const isSelected = config.bhashini_gender === bg.id;
                    const isPlaying = activePreviewId === `bhashini-gender-${bg.id}`;
                    const genderLabel = getGenderLabel(bg, isHindi);
                    const sampleText =
                      (isHindi ? bg.sampleHi : bg.sampleEn) ||
                      bg.sample ||
                      (isHindi ? `नमस्ते, यह भाषिणी ${genderLabel} का परीक्षण है।` : `Hello, this is a test of Bhashini ${genderLabel}.`);

                    return (
                      <div
                        key={bg.id}
                        className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-tier-green-bg border-tier-green-border ring-1 ring-tier-green-border'
                            : 'bg-surface-secondary/40 border-border-subtle hover:border-border-strong'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleUpdateConfig({ bhashini_gender: bg.id, provider: 'bhashini' })}
                          aria-pressed={isSelected}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer min-h-[40px]"
                        >
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-xs ${
                              isSelected ? 'bg-forest text-white font-bold' : 'border border-border-strong bg-surface'
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                          <span className="text-xs font-bold text-primary truncate">{genderLabel}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            playPreview(`bhashini-gender-${bg.id}`, {
                              text: sampleText,
                              provider: 'bhashini',
                              model: config.bhashini_model,
                              gender: bg.id,
                            })
                          }
                          aria-label={`${isPlaying ? l('रोकें', 'Stop') : l('सुनें', 'Play')} ${genderLabel}`}
                          className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all shrink-0 cursor-pointer border ${
                            isPlaying
                              ? 'bg-[#B42824] text-white border-[#B42824]'
                              : 'bg-surface text-primary border-border-subtle hover:border-border-strong'
                          }`}
                        >
                          {isPlaying ? (
                            <><Square className="w-3 h-3" /> <span>{l('रोकें', 'Stop')}</span></>
                          ) : (
                            <><Play className="w-3 h-3" /> <span>{l('सुनें', 'Play')}</span></>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SECTION C: VOICE PLAYBACK SPEED */}
              <div className="pt-4 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-primary block">
                    {l('बोलने की गति (Voice Speed)', 'Audio Playback Pace')}
                  </span>
                  <span className="text-xs text-muted">
                    {l('बुजुर्गों के लिए धीमी गति या सामान्य गति चुनें।', 'Adjust clarity pace for elderly or rapid listening.')}
                  </span>
                </div>
                <div className="inline-flex bg-surface-secondary p-1 rounded-xl border border-border-subtle gap-1">
                  {[
                    { value: 0.85, label: l('धीमी (0.85x)', 'Slow 0.85x') },
                    { value: 1.0, label: l('सामान्य (1.0x)', 'Normal 1.0x') },
                    { value: 1.15, label: l('तेज़ (1.15x)', 'Fast 1.15x') },
                  ].map((sp) => {
                    const active = Math.abs((config.tts_speed || 1.0) - sp.value) < 0.05;
                    return (
                      <button
                        key={sp.value}
                        type="button"
                        onClick={() => handleUpdateConfig({ tts_speed: sp.value })}
                        className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          active ? 'bg-forest text-white shadow-2xs' : 'text-secondary hover:text-primary'
                        }`}
                      >
                        {toEnglishDigits ? toEnglishDigits(sp.label) : sp.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Fallback Information Banner */}
        <div className="p-3.5 rounded-xl bg-surface-secondary border border-border-subtle flex items-center gap-2.5 text-xs text-secondary">
          <ShieldCheck className="w-4 h-4 text-tier-green-text shrink-0" />
          <span>
            <strong className="text-primary">{l('स्वचालित बैकअप श्रृंखला सक्रिय:', 'Automatic Failover Chain Active:')}</strong>{' '}
            {isBhashini ? (isHindi ? 'भाषिणी AI' : 'Bhashini AI') : (isHindi ? 'सर्वम AI' : 'Sarvam AI')}
            {' → '}
            {isBhashini ? (isHindi ? 'सर्वम AI' : 'Sarvam AI') : (isHindi ? 'भाषिणी AI' : 'Bhashini AI')}
            {' → '}
            {l('ऑफ़लाइन ब्राउज़र वाणी', 'Offline Browser Neural Voice')}
          </span>
        </div>
      </div>
    );
  }

  // ── DROPDOWN MODE (Header / Quick Popover) ──────────────────────────────────
  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setShowDropdown(!showDropdown)}
        disabled={loading}
        className="inline-flex items-center gap-2 min-h-[42px] px-3 py-1.5 rounded-xl text-xs font-bold bg-surface hover:bg-surface-secondary text-primary border border-border-subtle hover:border-border-strong transition-all cursor-pointer shadow-2xs"
        aria-expanded={showDropdown}
      >
        {loading ? (
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-forest dark:text-sage" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-forest dark:text-sage" />
        )}
        <div className="text-left leading-tight">
          <span className="text-[11px] text-muted block uppercase tracking-wider font-semibold">
            {l('वॉइस मॉडल', 'Voice Model')}
          </span>
          <span className="text-xs font-bold text-primary">
            {activeVoiceBadge}
          </span>
        </div>
        <ArrowLeftRight className="w-3.5 h-3.5 text-muted ml-0.5" />
      </button>

      {showDropdown && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowDropdown(false)}
          />
          <div className="absolute right-0 mt-2 w-80 max-w-[92vw] rounded-2xl bg-surface border border-border-subtle shadow-elevated p-3.5 z-50 animate-fadeIn space-y-2.5 text-left">
            <div className="pb-2 border-b border-border-subtle flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-primary">{l('ऑडियो इंजन व मॉडल चुनें', 'Audio Engine & Voice Model')}</p>
                <p className="text-xs text-muted leading-tight mt-0.5">
                  {l('प्राथमिक इंजन चुनें; दूसरा स्वतः बैकअप रहेगा।', 'Select primary engine; the other remains automatic fallback.')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                handleSwitchProvider('bhashini');
                setShowDropdown(false);
              }}
              className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                isBhashini
                  ? 'bg-forest-subtle border-forest dark:border-sage text-primary font-bold'
                  : 'bg-surface border-border-subtle hover:bg-surface-secondary text-primary'
              }`}
            >
              <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                isBhashini ? 'bg-forest text-white' : 'border border-border-strong'
              }`}>
                {isBhashini && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-primary">{isHindi ? 'भाषिणी AI (Coqui)' : 'Bhashini AI (Coqui)'}</span>
                  <span className="text-[11px] bg-tier-green-bg text-tier-green-text border border-tier-green-border px-1.5 py-0.5 rounded font-bold">
                    MeitY
                  </span>
                </div>
                <p className="text-xs text-muted leading-tight mt-0.5 font-normal">
                  {config.bhashini_gender === 'male' ? l('पुरुष स्वर • इंडिक AI', 'Male Voice • Indic AI') : l('महिला स्वर • इंडिक AI', 'Female Voice • Indic AI')}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                handleSwitchProvider('sarvam');
                setShowDropdown(false);
              }}
              className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                !isBhashini
                  ? 'bg-forest-subtle border-forest dark:border-sage text-primary font-bold'
                  : 'bg-surface border-border-subtle hover:bg-surface-secondary text-primary'
              }`}
            >
              <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                !isBhashini ? 'bg-forest text-white' : 'border border-border-strong'
              }`}>
                {!isBhashini && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-primary">{isHindi ? 'सर्वम AI (Bulbul v3)' : 'Sarvam AI (Bulbul v3)'}</span>
                  <span className="text-[11px] bg-info-bg text-info-text border border-info-border px-1.5 py-0.5 rounded font-bold">
                    {activeSpeakerLabel}
                  </span>
                </div>
                <p className="text-xs text-muted leading-tight mt-0.5 font-normal">
                  {l('न्यूरल HD वाणी • 12 भारतीय आवाज़ें', 'Neural HD Voice • 12 Indic speakers')}
                </p>
              </div>
            </button>

            {onCustomize && (
              <button
                type="button"
                onClick={() => {
                  setShowDropdown(false);
                  onCustomize();
                }}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-surface-secondary hover:bg-forest hover:text-white border border-border-subtle text-xs font-bold text-primary transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{l('सभी मॉडल व वक्ता चुनें', 'Choose Models, Speakers & Preview')}</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
