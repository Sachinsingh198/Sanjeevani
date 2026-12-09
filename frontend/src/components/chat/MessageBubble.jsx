import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  User, AlertTriangle, AlertCircle, Volume2, VolumeX, FileDown,
  Sparkles, Stethoscope, Leaf, Edit3, ThumbsUp, ThumbsDown,
  QrCode, Camera, Share2, MessageCircle, Pill, ShieldCheck, AudioWaveform, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import useTypewriter from '../../lib/useTypewriter';
import TierBadge from '../TierBadge';
import EscalationCard from '../EscalationCard';
import RemedyCard from '../RemedyCard';
import SanjeevaniOrb from '../SanjeevaniOrb';
import StructuredBotMessage, { FormattedClinicalText, InlineClinicalText } from '../StructuredBotMessage';
import PathyaApathyaCard from '../PathyaApathyaCard';
import { ConsultationReminderBar } from '../NotificationCenter';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';

/**
 * MessageBubble — Clinical consultation message & care outcome card.
 * Enforces explicit uncertainty handling, >=44px touch targets, >=12px type, and honest labeling.
 */
export default function MessageBubble({
  msg,
  conversationId,
  turnIndex,
  patientMember = null,
  voiceEngineLabel = '',
  onOpenVoiceStudio,
  onReadAloud,
  isSpeaking,
  onStopSpeaking,
  onDownloadReport,
  isDownloading,
  downloadingFormat,
  isLatestBot,
  currentPhase,
  isCorrecting,
  correctionText,
  onStartCorrection,
  onCancelCorrection,
  onCorrectionChange,
  onSubmitCorrection,
  onShowReferralQR,
  onOpenJanAushadhi,
  onQuickFollowUp,
  onRequestPhotoUpload,
}) {
  const { lang, l } = useLanguage();
  const { reducedMotion } = useTheme();
  const hasDevaMsg = /[\u0900-\u097F]/.test(msg.text || '');
  const msgL = (hi, en, hinglish) => (hasDevaMsg && lang === 'en' ? hi : l(hi, en, hinglish));
  const [feedback, setFeedback] = useState(null);

  const isUser = msg.sender === 'user' || msg.role === 'user';
  const shouldStream = !isUser && isLatestBot && !msg.is_offline_fallback && !msg.isLiveStreaming;
  const { displayText, isStreaming, skipToEnd } = useTypewriter(
    msg.text || '',
    shouldStream,
    16,
    3
  );
  const visibleText = shouldStream ? displayText : msg.text;

  const handleToggleTTS = () => {
    if (isSpeaking) {
      onStopSpeaking?.();
    } else {
      onReadAloud?.();
    }
  };

  const formatShareSummary = () => {
    const patientName = patientMember?.name || 'Self';
    const patientAge = patientMember?.age ? ` (${patientMember.age}y)` : '';
    const condition = msg.consultation_summary?.condition || msg.text?.slice(0, 50) || 'Health Consultation';
    const tier = msg.tier || 'Green';
    const remedies = msg.remedies?.map((r) => `• *${r.remedy_name}*: ${r.remedy_text}`).join('\n') || '';

    let pathyaText = '';
    if (msg.consultation_summary?.pathya?.length) {
      pathyaText = `\n\n🥗 *Pathya (Foods to eat):*\n` + msg.consultation_summary.pathya.map((p) => `• ${p}`).join('\n');
    }
    let apathyaText = '';
    if (msg.consultation_summary?.apathya?.length) {
      apathyaText = `\n\n🚫 *Apathya (To avoid):*\n` + msg.consultation_summary.apathya.map((a) => `• ${a}`).join('\n');
    }

    return `🌿 *Sanjeevani Health Guidance Summary*\n👤 Profile: ${patientName}${patientAge}\n🩺 *Topic:* ${condition} (${tier} Priority)\n\n🍵 *Suggested Supportive Care:*\n${remedies}${pathyaText}${apathyaText}\n\n⚠️ *Emergency Helpline:* 108 | Health Advice: 104\n_Note: Preliminary AI health guidance — confirm with a qualified clinician._`;
  };

  const handleWhatsAppShare = () => {
    const text = formatShareSummary();
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleSmsShare = () => {
    const text = formatShareSummary();
    window.location.href = `sms:?body=${encodeURIComponent(text)}`;
  };

  const isClinicalHighlight =
    msg.tier === 'Red' ||
    msg.tier === 'Yellow' ||
    msg.phase === 'CONCLUDED' ||
    Boolean(msg.visionAnalysis) ||
    (msg.remedies && msg.remedies.length > 0);

  const tierBorderAccent = !isClinicalHighlight
    ? ''
    : msg.tier === 'Red'
      ? 'border-l-4 border-l-tier-red-accent'
      : msg.tier === 'Yellow'
        ? 'border-l-4 border-l-tier-yellow-accent'
        : 'border-l-4 border-l-tier-green-accent';

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? { duration: 0.01 } : { type: 'spring', stiffness: 360, damping: 28 }}
      className={`flex gap-2 sm:gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      {!isUser && (
        <div className="hidden sm:block shrink-0 mt-1">
          <SanjeevaniOrb
            state={isSpeaking ? 'speaking' : isStreaming || msg.isLiveStreaming ? 'thinking' : 'idle'}
            size={30}
          />
        </div>
      )}

      <div
        className={`min-w-0 rounded-2xl px-3.5 sm:px-5 ${
          isUser ? 'py-2.5' : 'py-3 sm:py-3.5'
        } text-xs sm:text-sm leading-relaxed break-words ${
          isUser
            ? 'max-w-[85%] sm:max-w-[76%] bg-forest text-white shadow-sm border border-transparent dark:border-white/15 rounded-br-xs'
            : `w-full sm:w-auto sm:max-w-[86%] bg-surface text-primary rounded-tl-xs border border-border-subtle shadow-xs ${tierBorderAccent}`
        }`}
      >
        {isUser ? null : (
          <div className={`mb-2 flex flex-wrap items-center justify-between gap-2 ${
            isClinicalHighlight
              ? `border-b ${msg.tier === 'Red' ? 'border-tier-red-border' : 'border-border-subtle'} pb-2`
              : 'pb-1'
          }`}>
            {msg.tier === 'Red' ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emergency text-white font-bold text-xs">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{l('आपातकालीन चेतावनी (108)', 'URGENT WARNING (108)')}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
                <span className="sm:hidden shrink-0">
                  <SanjeevaniOrb
                    state={isSpeaking ? 'speaking' : isStreaming || msg.isLiveStreaming ? 'thinking' : 'idle'}
                    size={20}
                  />
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold border border-forest/15 dark:border-sage/25">
                  <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage" />
                  <span>{l('संजीवनी सहायक (AI)', 'Sanjeevani Assistant')}</span>
                </span>
                {(msg.tier === 'Yellow' || msg.remedies?.length > 0 || msg.phase === 'CONCLUDED') && (
                  <TierBadge tier={msg.tier} size="sm" />
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenVoiceStudio && (
                <button
                  type="button"
                  onClick={onOpenVoiceStudio}
                  className="hidden sm:inline-flex min-h-[44px] px-3 py-1 rounded-xl bg-surface-secondary hover:bg-forest-subtle text-secondary hover:text-primary border border-border-subtle text-xs font-semibold items-center gap-1.5 cursor-pointer transition-colors"
                  title={l('सर्वम या भाषिणी आवाज़ बदलें', 'Switch voice model')}
                >
                  <AudioWaveform className="w-3.5 h-3.5 text-forest dark:text-sage" />
                  <span className="truncate max-w-[100px]">{voiceEngineLabel}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleTTS}
                className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                  isSpeaking
                    ? 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border'
                    : 'bg-sage-wash hover:opacity-90 text-forest dark:text-sage border-forest/15 dark:border-sage/25'
                }`}
                aria-label={isSpeaking ? l('आवाज़ रोकें', 'Stop playback') : l('आवाज़ में सुनें', 'Listen aloud')}
                title={isSpeaking ? l('आवाज़ रोकें', 'Stop playback') : l('आवाज़ में सुनें', 'Listen aloud')}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="w-4 h-4 shrink-0" />
                    <span>{l('रोकें', 'Stop')}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>{l('सुनें', 'Listen')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {!isUser && msg.is_offline_fallback && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-tier-yellow-text text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{l('ऑफ़लाइन नियम-आधारित उत्तर (सीमित — नेटवर्क आने पर पुनः पूछें या डॉक्टर को दिखाएं)', 'Offline rule-based guidance (limited — verify when online or consult a clinician)')}</span>
          </div>
        )}

        <div className="leading-relaxed text-xs sm:text-sm">
          {msg.image && (
            <div className="mb-2.5 max-w-xs rounded-xl overflow-hidden border border-border-subtle shadow-xs">
              <img src={msg.image} alt={l('अपलोड की गई तस्वीर', 'Uploaded health image')} className="w-full max-h-56 object-cover" />
            </div>
          )}

          {isUser ? (
            <>
              <p className="whitespace-pre-wrap leading-relaxed text-white font-medium text-xs sm:text-sm select-text text-left">
                {msg.text}
              </p>
              {msg.timestamp && (
                <div className="text-xs text-white/80 text-right mt-1 font-mono">
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </>
          ) : (
            <>
              {msg.visionAnalysis && (() => {
                const va = msg.visionAnalysis;
                const isMedScan =
                  va.scan_type === 'prescription_medicine' ||
                  va.detected_category === 'medicine_strip' ||
                  va.detected_category === 'prescription';
                const hasDevaVision = /[\u0900-\u097F]/.test(`${va.title || ''} ${va.classification_label || ''} ${va.key_findings || ''}`);
                const vl = (hi, en, hinglish) => (hasDevaVision && lang === 'en' ? hi : l(hi, en, hinglish));
                const catLabels = {
                  medicine_strip: vl('दवा की पट्टी', 'Medicine Strip', 'Dawa ki Strip'),
                  prescription: vl('डॉक्टर की पर्ची', 'Prescription (Rx)', 'Doctor Parchi'),
                  skin_condition: vl('त्वचा अवलोकन', 'Skin Observation', 'Skin Observation'),
                  body_part_injury: vl('शरीर / चोट अवलोकन', 'Body Part / Injury', 'Body Part / Chot'),
                  eye_oral_exam: vl('आंख / मुंह जांच', 'Eye / Oral Exam', 'Aankh / Muh Jaanch'),
                  unclear: vl('स्पष्ट फोटो आवश्यक', 'Clearer Photo Needed', 'Saaf Photo Chahiye'),
                };
                const confLabels = {
                  high: vl('अपेक्षाकृत स्पष्ट', 'Clear Capture', 'Saaf Pahchan'),
                  moderate: vl('मध्यम स्पष्टता (पुष्टि आवश्यक)', 'Moderate Clarity (Verify)', 'Madhyam Pahchan'),
                  low: vl('अस्पष्ट — पुनः फोटो या डॉक्टर को दिखाएं', 'Uncertain / Unclear — Retake or See Doctor', 'Kam Pahchan'),
                };
                const confBadge =
                  va.confidence_level === 'high'
                    ? 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                    : 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border';
                return (
                <div className="mb-3 p-3 sm:p-4 rounded-2xl bg-surface-secondary border border-border-subtle space-y-2.5 text-left">
                  <div className="flex flex-wrap items-center justify-between border-b border-border-subtle pb-2 gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-forest dark:text-sage min-w-0">
                      {isMedScan ? <Pill className="w-4 h-4 shrink-0" /> : <Sparkles className="w-4 h-4 shrink-0" />}
                      <span className="break-words">{va.title}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {va.detected_category && (
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface text-secondary border border-border-subtle">
                          {catLabels[va.detected_category] || va.detected_category}
                        </span>
                      )}
                      {va.confidence_level && (
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${confBadge}`}>
                          {confLabels[va.confidence_level] || va.confidence_level}
                        </span>
                      )}
                      <TierBadge tier={va.recommended_tier || 'Green'} size="sm" />
                    </div>
                  </div>

                  {(va.classification_label || va.body_part_or_form) && (
                    <div className="p-2.5 rounded-xl bg-forest/10 border border-forest/20 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-forest dark:text-sage block">
                          {vl('प्रारंभिक तस्वीर अवलोकन:', 'Preliminary Visual Note:', 'Photo Avlokan:')}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-primary">
                          {va.classification_label || va.title}
                        </span>
                      </div>
                      {va.body_part_or_form && (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-surface text-secondary border border-border-subtle">
                          {va.body_part_or_form}
                        </span>
                      )}
                    </div>
                  )}

                  {Array.isArray(va.active_salts) && va.active_salts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {va.active_salts.map((salt, sIdx) => (
                        <span
                          key={sIdx}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-tier-green-bg text-tier-green-text text-xs font-bold border border-tier-green-border"
                        >
                          <Pill className="w-3 h-3 shrink-0" />
                          {salt}
                        </span>
                      ))}
                    </div>
                  )}

                  {Array.isArray(va.identified_items) && va.identified_items.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {va.identified_items.map((item, iIdx) => (
                        <span
                          key={iIdx}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-surface text-primary text-xs font-semibold border border-border-subtle"
                        >
                          {isMedScan ? (
                            <Pill className="w-3 h-3 text-tier-green-text shrink-0" />
                          ) : (
                            <Stethoscope className="w-3 h-3 text-forest dark:text-sage shrink-0" />
                          )}
                          {item}
                        </span>
                      ))}
                    </div>
                  )}

                  {Array.isArray(va.visual_observations) && va.visual_observations.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-surface text-xs border border-border-subtle space-y-1">
                      <strong className="block font-bold text-forest dark:text-sage">
                        {vl('तस्वीर में क्या दिख रहा है:', 'What is Observed in Photo:', 'Photo me Kya Dikh Raha Hai:')}
                      </strong>
                      <ul className="list-disc list-inside space-y-0.5 text-secondary">
                        {va.visual_observations.map((obs, oIdx) => (
                          <li key={oIdx} className="leading-snug"><InlineClinicalText text={obs} /></li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(va.differential_possibilities) && va.differential_possibilities.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-surface text-xs border border-border-subtle space-y-1">
                      <strong className="block font-bold text-primary">
                        {isMedScan
                          ? vl('दवा वर्ग व श्रेणी:', 'Formulation & Therapeutic Class:', 'Dawai ka Varg:')
                          : vl('संभावित कारण (केवल जानकारी हेतु):', 'Possible Explanations (Informational Only):', 'Sambhavit Sthiti:')}
                      </strong>
                      <ul className="list-disc list-inside space-y-0.5 text-secondary">
                        {va.differential_possibilities.map((diff, dIdx) => (
                          <li key={dIdx} className="leading-snug"><InlineClinicalText text={diff} /></li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {va.key_findings && (
                    <div className="p-2.5 rounded-xl bg-surface text-xs border border-border-subtle space-y-1">
                      <strong className="block font-bold text-forest dark:text-sage">
                        {isMedScan
                          ? vl('दवा का विवरण:', 'Medicine Overview:', 'Dawai ka Vivaran:')
                          : vl('मुख्य अवलोकन:', 'Observation Summary:', 'Avlokan Nishkarsh:')}
                      </strong>
                      <FormattedClinicalText text={va.key_findings} className="text-secondary" />
                    </div>
                  )}

                  {va.verified_drug_facts && (
                    <div className="p-2.5 rounded-xl bg-info-bg/50 border border-info-border text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-bold text-info-text flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{l('दवा संदर्भ डेटाबेस', 'Pharmacy Reference Match', 'Pharmacy Verification')}</span>
                        </strong>
                        {va.verified_drug_facts.rxcui && (
                          <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-muted">
                            RxCUI {va.verified_drug_facts.rxcui}
                          </span>
                        )}
                      </div>
                      {va.verified_drug_facts.normalized_generic && (
                        <p className="font-semibold text-primary">
                          {l('मूल सॉल्ट:', 'Generic Salt:', 'Generic Salt:')} {va.verified_drug_facts.normalized_generic}
                          {va.verified_drug_facts.therapeutic_class ? ` • ${va.verified_drug_facts.therapeutic_class}` : ''}
                        </p>
                      )}
                      {va.verified_drug_facts.openfda_indications && (
                        <p className="text-secondary leading-snug">{va.verified_drug_facts.openfda_indications}</p>
                      )}
                    </div>
                  )}

                  {va.dosage_instructions && (
                    <div className="p-2.5 rounded-xl bg-tier-green-bg text-xs border border-tier-green-border space-y-1 text-tier-green-text">
                      <strong className="block font-bold">
                        {isMedScan
                          ? vl('सामान्य उपयोग जानकारी (पर्ची से मिलाएं):', 'Usage Note (Verify with Prescription):', 'Upyog aur Khurak:')
                          : vl('शुरुआती देखभाल निर्देश:', 'Immediate Care Guidance:', 'Prathmik Dekhbhal:')}
                      </strong>
                      <FormattedClinicalText text={va.dosage_instructions} />
                    </div>
                  )}

                  {Array.isArray(va.safety_warnings) && va.safety_warnings.length > 0 && (
                    <div className={`p-2.5 rounded-xl text-xs border space-y-1.5 ${
                      va.recommended_tier === 'Red'
                        ? 'bg-tier-red-bg border-tier-red-border text-tier-red-text'
                        : 'bg-tier-yellow-bg border-tier-yellow-border text-tier-yellow-text'
                    }`}>
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{vl('सावधानियां व कब डॉक्टर को दिखाएं:', 'Precautions & When to See a Doctor:', 'Savdhani:')}</span>
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 text-xs">
                        {va.safety_warnings.map((warn, wIdx) => (
                          <li key={wIdx} className="leading-snug"><InlineClinicalText text={warn} /></li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {va.ayurvedic_interaction_note && (
                    <div className="p-2.5 rounded-xl bg-tier-yellow-bg text-tier-yellow-text text-xs border border-tier-yellow-border space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Leaf className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isMedScan
                            ? vl('आयुर्वेदिक काढ़ा व दवा का अंतर:', 'Herb-Drug Spacing Advice:', 'Kadha aur Dawai ka Gap:')
                            : vl('आयुर्वेदिक देखभाल सलाह:', 'Ayurvedic Supportive Care:', 'Ayurvedic Dekhbhal:')}
                        </span>
                      </div>
                      <FormattedClinicalText text={va.ayurvedic_interaction_note} />
                    </div>
                  )}

                  {Array.isArray(va.follow_up_questions) && va.follow_up_questions.length > 0 && onQuickFollowUp && (
                    <div className="pt-1 space-y-1.5">
                      <span className="text-xs font-bold text-muted block">
                        {vl('आगे चर्चा करें (एक टैप):', 'Continue discussing this photo:', 'Aage poochhein:')}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {va.follow_up_questions.map((fq, fIdx) => (
                          <button
                            key={fIdx}
                            type="button"
                            onClick={() => onQuickFollowUp(fq)}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-surface border border-border-subtle hover:border-forest text-xs font-semibold text-primary cursor-pointer text-left"
                          >
                            {fq} →
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {va.annotated_image_url && (
                    <details className="group rounded-xl border border-border-subtle bg-surface p-2.5 text-xs cursor-pointer">
                      <summary className="font-semibold text-forest dark:text-sage flex items-center justify-between select-none min-h-[36px]">
                        <span>{vl('विश्लेषित फोटो चिह्नांकन देखें', 'View Annotated Image Overlay', 'Annotated Photo Dekhein')}</span>
                        <span className="text-xs text-muted group-open:rotate-180 transition-transform">▼</span>
                      </summary>
                      <div className="mt-2 rounded-lg overflow-hidden border border-border-subtle">
                        <img
                          src={va.annotated_image_url}
                          alt={l('चिह्नित स्वास्थ्य छवि', 'Annotated health vision overlay')}
                          className="w-full max-h-56 object-contain mx-auto bg-surface-secondary"
                        />
                      </div>
                    </details>
                  )}
                </div>
                );
              })()}

              <StructuredBotMessage
                text={visibleText}
                tier={msg.tier}
                summary={isStreaming || msg.isLiveStreaming ? null : msg.consultation_summary}
                conversationId={conversationId}
                turnIndex={turnIndex}
                isConcluded={msg.phase === 'CONCLUDED' || (msg.remedies && msg.remedies.length > 0)}
                remedies={msg.remedies}
                hideFeedback={true}
                onReadAloud={onReadAloud}
                isSpeaking={isSpeaking}
                onStopSpeaking={onStopSpeaking}
              />

              {(isStreaming || msg.isLiveStreaming) && (
                <div className="flex items-center gap-2 mt-2">
                  <span className={`inline-block w-1.5 h-4 bg-forest dark:bg-sage rounded-full ${reducedMotion ? '' : 'animate-pulse'}`} />
                  {isStreaming && (
                    <button
                      type="button"
                      onClick={skipToEnd}
                      className="min-h-[44px] px-2 text-xs text-muted hover:text-primary transition-colors cursor-pointer font-semibold"
                    >
                      {l('पूरा दिखाएं ↓', 'Show full response ↓')}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Proactive Photo Upload CTA when visual confirmation is helpful */}
        {!isUser && msg.requestImageUpload && onRequestPhotoUpload && (
          <div className="mt-2.5 pt-2 border-t border-border-subtle flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onRequestPhotoUpload(msg.suggestedScanType || 'auto')}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest text-white text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>
                {msg.suggestedScanType === 'prescription_medicine'
                  ? msgL('दवा की फोटो लें / अपलोड करें', 'Upload Medicine Strip / Rx Photo', 'Dawai ki Photo Upload Karein')
                  : msgL('प्रभावित हिस्से की फोटो लें / अपलोड करें', 'Upload / Take Photo to Confirm', 'Photo Upload Karein')}
              </span>
            </button>
          </div>
        )}

        {/* In-consultation Symptom Correction */}
        {!isUser && isLatestBot && currentPhase === 'CONSULTATION' && (
          <div className="mt-2.5 pt-2 border-t border-border-subtle">
            {!isCorrecting ? (
              <button
                type="button"
                onClick={onStartCorrection}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-xs text-secondary hover:text-forest dark:hover:text-sage transition-colors cursor-pointer font-semibold"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{l('लक्षण सुधारें या विवरण जोड़ें', 'Edit / clarify symptoms')}</span>
              </button>
            ) : (
              <form onSubmit={onSubmitCorrection} className="mt-1 space-y-2 animate-fadeIn">
                <p className="text-xs font-bold text-forest dark:text-sage">
                  {l('अपना लक्षण सही करें:', 'Update symptom note:')}
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="text"
                    value={correctionText}
                    onChange={(e) => onCorrectionChange(e.target.value)}
                    className="flex-1 min-w-[180px] min-h-[44px] px-3 py-2 text-xs rounded-xl border border-border-strong bg-surface-secondary text-primary focus:outline-none focus:ring-2 focus:ring-forest/30"
                    placeholder={l('सही लक्षण लिखें...', 'Type corrected symptom...')}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2 text-xs font-bold rounded-xl bg-forest text-white hover:bg-forest-hover cursor-pointer"
                  >
                    {l('अपडेट करें', 'Update')}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelCorrection}
                    className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-surface-secondary text-secondary hover:text-primary border border-border-subtle cursor-pointer"
                  >
                    {l('रद्द', 'Cancel')}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Emergency & PHC Referral Escalation */}
        {!isUser && (msg.tier === 'Red' || msg.tier === 'Yellow') && (
          <div className="mt-3 space-y-2">
            <EscalationCard tier={msg.tier} flags={msg.flags ?? []} />
            {onShowReferralQR && (
              <button
                type="button"
                onClick={() =>
                  onShowReferralQR({
                    conversationId,
                    tier: msg.tier,
                    flags: msg.flags,
                    remedies: msg.remedies,
                    consultationSummary: msg.text,
                    timestamp: new Date().toISOString(),
                  })
                }
                className="w-full min-h-[44px] flex items-center justify-center gap-2 bg-tier-red-bg hover:opacity-90 text-tier-red-text text-xs font-bold py-2 px-3 rounded-xl border border-tier-red-border transition-all cursor-pointer"
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>{l('तत्काल डॉक्टर रेफरल पास (QR)', 'PHC Summary Pass (QR)')}</span>
              </button>
            )}
          </div>
        )}

        {/* Contraindicated Remedies Safety Notice */}
        {!isUser && Array.isArray(msg.blocked_remedies) && msg.blocked_remedies.length > 0 && (
          <div className="mt-3 p-3.5 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-tier-yellow-text text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{l('सुरक्षा सूचना • रोके गए घरेलू उपचार', 'Safety Notice • Filtered Remedies')}</span>
            </div>
            <p className="leading-relaxed">
              {l(
                'आपकी स्वास्थ्य स्थिति के कारण निम्नलिखित उपचार सुरक्षा कारणों से रोक दिए गए हैं:',
                'Based on your health conditions, these remedies were safely filtered out:'
              )}
            </p>
            <ul className="space-y-1.5">
              {msg.blocked_remedies.map((b, bIdx) => (
                <li key={bIdx} className="bg-surface p-2 rounded-lg border border-tier-yellow-border text-primary">
                  <strong className="text-tier-yellow-text">
                    {typeof b === 'object' ? b.remedy_name || b.remedy || 'Remedy' : b}:{' '}
                  </strong>
                  <span>{typeof b === 'object' ? b.reason || 'Contraindicated for your condition' : ''}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Safety Check & Explicit Uncertainty Handling */}
        {!isUser && (msg.phase === 'CONCLUDED' || (msg.remedies && msg.remedies.length > 0) || msg.consultation_summary) && (
          <div className="my-2 px-3 py-2 rounded-xl bg-surface-secondary border border-border-subtle flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-forest dark:text-sage font-bold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{l('सुरक्षा नियम जांच पूर्ण • प्रारंभिक सलाह', 'Safety Rules Checked • Preliminary Guidance')}</span>
            </span>
          </div>
        )}

        {/* Concluded Supportive Care Plan, Diet & Next-Step Actions */}
        {!isUser && msg.phase === 'CONCLUDED' && msg.remedies?.length > 0 && (
          <div className="mt-2.5 space-y-3 pt-3 border-t border-border-subtle">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-forest dark:text-sage uppercase tracking-wider flex items-center gap-1.5">
                <Leaf className="w-4 h-4 shrink-0" />
                <span>{l('शुरुआती देखभाल सुझाव', 'Supportive Care Plan')}</span>
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-secondary border border-border-subtle text-secondary">
                {l('आराम न मिले तो PHC जाएं', 'Consult PHC if unresolved')}
              </span>
            </div>

            <RemedyCard remedies={msg.remedies} />
            <ConsultationReminderBar
              conversationId={msg.conversation_id || conversationId}
              condition={msg.consultation_summary?.condition || msg.remedies[0]?.remedy_name || 'Health Recovery'}
              remedies={msg.remedies}
              queryText={msg.consultation_summary?.chief_complaint || msg.consultation_summary?.condition || ''}
            />

            {(msg.consultation_summary?.pathya?.length > 0 || msg.consultation_summary?.apathya?.length > 0) && (
              <PathyaApathyaCard
                pathya={msg.consultation_summary.pathya}
                apathya={msg.consultation_summary.apathya}
                condition={msg.consultation_summary.condition}
              />
            )}

            <div className="py-2.5 px-3 bg-tier-yellow-bg border border-tier-yellow-border rounded-xl text-xs text-tier-yellow-text font-medium leading-relaxed">
              {l(
                'अस्पष्टता व सुरक्षा सूचना: यह AI का प्रारंभिक अनुमान है, चिकित्सक का निश्चित निदान नहीं। यदि लक्षण बदलें, अस्पष्ट रहें या 48 घंटे में आराम न मिले तो नजदीकी PHC डॉक्टर को दिखाएं।',
                'Uncertainty & Safety Notice: This is preliminary guidance, not a clinical diagnosis. If symptoms feel unclear, change, or persist after 48h, visit a qualified clinician.'
              )}
            </div>

            {/* Export & Share Grid */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onDownloadReport('docx')}
                disabled={isDownloading}
                className="btn-secondary min-h-[44px] text-xs font-bold py-2 px-3 rounded-xl cursor-pointer disabled:opacity-60"
              >
                {isDownloading && downloadingFormat === 'docx' ? (
                  <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {l('तैयार…', 'Preparing…')}</>
                ) : (
                  <><FileDown className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{l('सारांश (.docx)', 'Summary (.docx)')}</span></>
                )}
              </button>
              <button
                type="button"
                onClick={() => onDownloadReport('pdf')}
                disabled={isDownloading}
                className="btn-secondary min-h-[44px] text-xs font-bold py-2 px-3 rounded-xl cursor-pointer disabled:opacity-60"
              >
                {isDownloading && downloadingFormat === 'pdf' ? (
                  <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {l('PDF…', 'Generating…')}</>
                ) : (
                  <><FileDown className="w-3.5 h-3.5 text-tier-red-text shrink-0" /> <span className="truncate">{l('सारांश (PDF)', 'Summary (PDF)')}</span></>
                )}
              </button>
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="btn-primary min-h-[44px] text-xs font-bold py-2 px-3 rounded-xl cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{l('व्हाट्सएप', 'WhatsApp')}</span>
              </button>
              <button
                type="button"
                onClick={handleSmsShare}
                className="btn-secondary min-h-[44px] text-xs font-bold py-2 px-3 rounded-xl cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{l('SMS भेजें', 'Send SMS')}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {onShowReferralQR && (
                <button
                  type="button"
                  onClick={() =>
                    onShowReferralQR({
                      conversationId,
                      tier: msg.tier,
                      flags: msg.flags,
                      remedies: msg.remedies,
                      consultationSummary: msg.text,
                      timestamp: new Date().toISOString(),
                    })
                  }
                  className="btn-secondary min-h-[44px] text-forest dark:text-sage text-xs font-bold py-2 px-3 rounded-xl cursor-pointer"
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span className="truncate">{l('PHC QR पास', 'PHC QR Pass')}</span>
                </button>
              )}
              {onOpenJanAushadhi && (
                <button
                  type="button"
                  onClick={onOpenJanAushadhi}
                  className="btn-secondary min-h-[44px] text-forest dark:text-sage text-xs font-bold py-2 px-3 rounded-xl cursor-pointer"
                >
                  <Pill className="w-4 h-4 shrink-0" />
                  <span className="truncate">{l('जन औषधि', 'Generics Info')}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Helpful Feedback Footer */}
        {!isUser && !isStreaming && (msg.phase === 'CONCLUDED' || msg.phase === 'EMERGENCY' || Boolean(msg.visionAnalysis) || (msg.remedies && msg.remedies.length > 0)) && (
          <div className="mt-3 pt-2.5 flex items-center justify-between gap-2 text-xs text-muted border-t border-border-subtle">
            <span className="truncate">{l('क्या यह सलाह उपयोगी रही?', 'Was this guidance helpful?')}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFeedback('yes');
                  toast.success(l('धन्यवाद! आपकी प्रतिक्रिया दर्ज की गई।', 'Thank you! Feedback recorded.'));
                }}
                className={`min-h-[44px] min-w-[44px] px-3.5 py-1.5 rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer font-semibold ${
                  feedback === 'yes'
                    ? 'bg-forest text-white'
                    : 'bg-surface-secondary hover:bg-forest-subtle text-secondary hover:text-primary'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{l('हाँ', 'Yes')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFeedback('no');
                  toast.success(l('धन्यवाद! हम इसे और सुधारेंगे।', 'Thank you! We will improve.'));
                }}
                className={`min-h-[44px] min-w-[44px] px-3.5 py-1.5 rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer font-semibold ${
                  feedback === 'no'
                    ? 'bg-emergency text-white'
                    : 'bg-surface-secondary hover:bg-tier-red-bg text-secondary hover:text-tier-red-text'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>{l('नहीं', 'No')}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {isUser && (
        <div className="hidden sm:flex w-8 h-8 rounded-full bg-forest text-white items-center justify-center shrink-0 mt-1 shadow-xs">
          <User className="w-4 h-4" />
        </div>
      )}
    </motion.div>
  );
}
