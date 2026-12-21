import React, { useState } from 'react';
import {
  User, AlertTriangle, AlertCircle, RefreshCw, Volume2, VolumeX,
  FileDown, PhoneCall, Sparkles, Stethoscope, Leaf, Edit3,
  ThumbsUp, ThumbsDown, QrCode, Camera, Share2, MessageCircle,
  Pill, ShieldCheck, AudioWaveform, Copy, Check, Info, HeartHandshake
} from 'lucide-react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import TierBadge from '../TierBadge';
import EscalationCard from '../EscalationCard';
import RemedyCard from '../RemedyCard';
import SanjeevaniOrb from '../SanjeevaniOrb';
import StructuredBotMessage, { FormattedClinicalText, InlineClinicalText } from '../StructuredBotMessage';
import PathyaApathyaCard from '../PathyaApathyaCard';
import { ConsultationReminderBar } from '../NotificationCenter';
import { messageArrival } from '../../design-system/motion';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { sendChatFeedback } from '../../api/client';
import { getEmergencyTelUri } from '../../lib/emergencyConfig';

const NEGATIVE_REASONS = [
  { id: 'too_long', hi: 'बहुत लंबा उत्तर', en: 'Too long' },
  { id: 'wrong_lang', hi: 'गलत भाषा', en: 'Wrong language' },
  { id: 'unhelpful', hi: 'सही जवाब नहीं मिला', en: "Didn't answer" },
  { id: 'unsafe', hi: 'सुरक्षित नहीं लगा', en: 'Felt unsafe' },
];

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
  onEditUserMessage,
  onShowReferralQR,
  onOpenJanAushadhi,
  onQuickFollowUp,
  onRequestPhotoUpload,
}) {
  const { lang, l } = useLanguage();
  const { reducedMotion } = useTheme();
  const hasDevaMsg = /[\u0900-\u097F]/.test(msg.text || '');
  const msgL = (hi, en, hinglish) => (hasDevaMsg && lang === 'en' ? hi : l(hi, en, hinglish));
  const [feedback, setFeedback] = useState(null); // null | 'yes' | 'no'
  const [feedbackReason, setFeedbackReason] = useState(null);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const isUser = msg.sender === 'user' || msg.role === 'user';
  const urgent = msg.tier === 'Red' || msg.phase === 'EMERGENCY';
  const sources = [...new Set((msg.remedies || []).map(item => item?.source)
    .filter(source => typeof source === 'string' && source.trim()))];

  const handleToggleTTS = () => {
    if (isSpeaking) {
      onStopSpeaking?.();
    } else {
      onReadAloud?.();
    }
  };

  const submitFeedback = async (helpful, note = null) => {
    if (submittingFeedback) return;
    setSubmittingFeedback(true);
    setFeedback(helpful ? 'yes' : 'no');
    if (note) setFeedbackReason(note);
    try {
      await sendChatFeedback({
        conversationId: msg.conversation_id || conversationId,
        turnIndex: Number.isInteger(turnIndex) ? turnIndex : 1,
        helpful,
        note,
      });
      toast.success(
        helpful
          ? l('धन्यवाद! आपकी प्रतिक्रिया दर्ज की गई।', 'Thank you! Feedback recorded.')
          : note
            ? l('धन्यवाद! इस कारण के साथ प्रतिक्रिया दर्ज हुई।', 'Thanks! We recorded your feedback.')
            : l('प्रतिक्रिया के लिए धन्यवाद — हम इसे और सुधारेंगे।', 'Thanks — tell us briefly what to improve.')
      );
    } catch {
      toast.error(l('प्रतिक्रिया सहेज नहीं सके। कृपया पुनः प्रयास करें।', 'Could not save feedback right now.'));
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const formatShareSummary = () => {
    const patientName = patientMember?.name || 'Self';
    const patientAge = patientMember?.age ? ` (${patientMember.age}y)` : '';
    const condition = msg.consultation_summary?.condition || msg.text?.slice(0, 60) || 'Health Consultation';
    const tier = msg.tier || 'Green';
    const flagsLine = Array.isArray(msg.flags) && msg.flags.length > 0
      ? `\n🚩 *Clinical Flags:* ${msg.flags.join('; ')}`
      : '';
    const remedies = msg.remedies?.map((r) => `• *${r.remedy_name}*: ${r.remedy_text}`).join('\n') || '';

    let pathyaText = '';
    if (msg.consultation_summary?.pathya?.length) {
      pathyaText = `\n\n🥗 *Pathya (Foods to eat):*\n` + msg.consultation_summary.pathya.map((p) => `• ${p}`).join('\n');
    }
    let apathyaText = '';
    if (msg.consultation_summary?.apathya?.length) {
      apathyaText = `\n\n🚫 *Apathya (To avoid):*\n` + msg.consultation_summary.apathya.map((a) => `• ${a}`).join('\n');
    }

    return `🌿 *Sanjeevani Health Consultation Summary*\n👤 Patient: ${patientName}${patientAge}\n🩺 *Condition:* ${condition} (${tier} Tier)${flagsLine}${remedies ? `\n\n🍵 *Recommended Home Remedy:*\n${remedies}` : ''}${pathyaText}${apathyaText}\n\n⚠️ *Emergency Helpline:* 108 | Health Advice: 104 | Tele-MANAS: 14416\n_Note: Preliminary AYUSH clinical triage guidance — not a doctor's final diagnosis._`;
  };

  const handleCopyDoctorSummary = async () => {
    const plain = formatShareSummary().replace(/\*/g, '').replace(/_/g, '');
    try {
      await navigator.clipboard.writeText(plain);
      setCopiedSummary(true);
      toast.success(l('डॉक्टर सारांश कॉपी हो गया!', 'Visit summary copied!'));
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      toast.error(l('कॉपी करने में समस्या आई।', 'Could not copy summary.'));
    }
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
      ? 'border-l-4 border-l-[#B42824] dark:border-l-[#F87171]'
      : msg.tier === 'Yellow'
        ? 'border-l-4 border-l-[#C97A24] dark:border-l-[#FBBF24]'
        : 'border-l-4 border-l-[#1E6B47] dark:border-l-[#34D399]';

  const getTierReason = () => {
    if (msg.tier === 'Red') {
      return l(
        'गंभीर/आपातकालीन लक्षण चिन्हित किए गए हैं। इसलिए घरेलू नुस्खे रोककर तुरंत 108/अस्पताल रेफरल दिखाया गया है।',
        'High-risk emergency red-flag criteria matched, so home remedies are blocked and immediate 108/hospital care is prioritized.'
      );
    }
    if (msg.tier === 'Yellow') {
      return l(
        'लक्षण मध्यम या लंबे समय से चल रहे प्रतीत होते हैं — सुरक्षा के लिए 24 घंटे में डॉक्टर/PHC से जांच की सलाह दी गई है।',
        'Symptoms indicate moderate or persistent risk — a PHC doctor review within 24 hours is recommended alongside supportive care.'
      );
    }
    return l(
      'कोई गंभीर आपातकालीन संकेत नहीं मिले। प्रारंभिक घरेलू देखभाल और निगरानी सुरक्षित मानी गई है; लक्षण बढ़ने पर 104 या डॉक्टर से मिलें।',
      'No emergency red flags were detected. Routine supportive home care is appropriate while monitoring; consult a doctor or 104 if symptoms worsen.'
    );
  };

  const showTierExplain = !isUser && !msg.isLiveStreaming && ['Red', 'Yellow', 'Green'].includes(msg.tier) && (
    msg.phase === 'CONCLUDED' || msg.phase === 'EMERGENCY' || Boolean(msg.flags?.length)
  );

  const showHumanEscalation = !isUser && !msg.isLiveStreaming && (
    msg.is_offline_fallback ||
    msg.phase === 'CONCLUDED' ||
    msg.phase === 'EMERGENCY' ||
    msg.tier === 'Red' ||
    msg.tier === 'Yellow'
  );

  return (
    <motion.div
      {...(reducedMotion || urgent ? { initial: false } : messageArrival)}
      role={urgent ? 'alert' : undefined}
      className={`group/msg flex gap-2 sm:gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      {!isUser && (
        <div className="hidden sm:block shrink-0 mt-1">
          <SanjeevaniOrb
            state={isSpeaking ? 'speaking' : msg.isLiveStreaming ? 'thinking' : 'idle'}
            size={30}
          />
        </div>
      )}

      <div
        className={`consult-bubble ${isUser ? 'mine' : 'reply'} min-w-0 rounded-2xl px-3.5 sm:px-5 ${
          isUser ? 'py-2 sm:py-2.5' : 'py-2.5 sm:py-3.5'
        } text-base leading-relaxed wrap-anywhere ${
          isUser
            ? 'max-w-[88%] sm:max-w-[76%] bg-forest text-white shadow-xs rounded-br-sm'
            : `w-full sm:w-auto sm:max-w-[90%] bg-surface text-primary rounded-tl-sm border border-border-subtle shadow-xs ${tierBorderAccent}`
        }`}
      >
        {isUser ? null : (
          <div className={`mb-1.5 sm:mb-2.5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 ${
            isClinicalHighlight
              ? `border-b ${msg.tier === 'Red' ? 'border-tier-red-border' : 'border-border-subtle'} pb-1.5 sm:pb-2`
              : 'pb-0.5'
          }`}>
            {msg.tier === 'Red' ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#B42824] text-white font-bold text-xs">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{l('आपातकालीन चेतावनी (108)', 'EMERGENCY ALERT (108)')}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
                <span className="sm:hidden shrink-0">
                  <SanjeevaniOrb
                    state={isSpeaking ? 'speaking' : msg.isLiveStreaming ? 'thinking' : 'idle'}
                    size={18}
                  />
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-[11px] sm:text-xs font-bold border border-forest/15 dark:border-sage/25">
                  <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage" />
                  <span>{l('संजीवनी AI', 'Sanjeevani AI')}</span>
                </span>
                {(msg.tier === 'Yellow' || msg.remedies?.length > 0 || msg.phase === 'CONCLUDED') && (
                  <TierBadge tier={msg.tier} size="sm" />
                )}
              </div>
            )}

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {onOpenVoiceStudio && (
                <button
                  type="button"
                  onClick={onOpenVoiceStudio}
                  className="hidden sm:inline-flex min-h-[30px] px-2.5 py-0.5 rounded-full bg-surface-secondary hover:bg-forest-subtle text-secondary hover:text-primary border border-border-subtle text-xs font-semibold items-center gap-1 cursor-pointer transition-colors"
                  title={l('सर्वम या भाषिणी आवाज़ बदलें', 'Switch Sarvam / Bhashini voice')}
                >
                  <AudioWaveform className="w-3 h-3 text-forest dark:text-sage" />
                  <span className="truncate max-w-[100px]">{voiceEngineLabel}</span>
                </button>
              )}

              {!msg.isLiveStreaming && (
                <button
                  type="button"
                  onClick={handleToggleTTS}
                  className={`min-h-10 sm:min-h-[34px] inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                    isSpeaking
                      ? 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border'
                      : 'bg-sage-wash hover:opacity-90 text-forest dark:text-sage border-forest/15 dark:border-sage/25'
                  }`}
                  title={isSpeaking ? l('आवाज़ रोकें', 'Stop playback') : l('आवाज़ में सुनें', 'Listen aloud')}
                >
                  {isSpeaking ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 shrink-0" />
                      <span>{l('रोकें', 'Stop')}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{l('सुनें', 'Listen')}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {!isUser && msg.is_offline_fallback && (
          <div className="mb-3 px-3 py-1.5 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-tier-yellow-text text-xs font-bold flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{l('ऑफ़लाइन उत्तर (अपुष्ट)', 'Offline preliminary guidance')}</span>
          </div>
        )}

        <div className="leading-relaxed">
          {msg.image && (
            <div className="mb-2.5 max-w-xs rounded-xl overflow-hidden border border-border-subtle shadow-xs">
              <img src={msg.image} alt="Medical upload" className="w-full max-h-56 object-cover" />
            </div>
          )}

          {isUser ? (
            <>
              <p className="whitespace-pre-wrap leading-relaxed text-white font-medium select-text text-left">
                {msg.text}
              </p>
              <div className="flex items-center justify-end gap-2 mt-0.5">
                {onEditUserMessage && !msg.isDocument && (
                  <button
                    type="button"
                    onClick={() => onEditUserMessage(msg.text)}
                    className="inline-flex items-center gap-1 text-[10px] text-white/75 hover:text-white transition-colors cursor-pointer"
                    title={l('इस संदेश को संशोधित कर फिर भेजें', 'Edit and resend this message')}
                    aria-label={l('संदेश बदलें', 'Edit message')}
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                    <span>{l('सुधारें', 'Edit')}</span>
                  </button>
                )}
                {msg.timestamp && (
                  <span className="text-[10px] text-white/75 font-mono">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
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
                  high: vl('उच्च स्पष्टता', 'High Confidence', 'Saaf Pahchan'),
                  moderate: vl('मध्यम स्पष्टता', 'Moderate Confidence', 'Madhyam Pahchan'),
                  low: vl('कम स्पष्टता', 'Low Confidence', 'Kam Pahchan'),
                };
                const confBadge =
                  va.confidence_level === 'high'
                    ? 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                    : 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border';
                return (
                <div className="mb-2.5 sm:mb-3.5 p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-surface-secondary border border-border-subtle space-y-2 sm:space-y-2.5 text-left">
                  <div className="flex flex-wrap items-center justify-between border-b border-border-subtle pb-2 gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-forest dark:text-sage min-w-0">
                      {isMedScan ? <Pill className="w-4 h-4 shrink-0" /> : <Sparkles className="w-4 h-4 shrink-0" />}
                      <span className="break-words">{va.title}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {va.detected_category && (
                        <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full bg-surface text-secondary border border-border-subtle">
                          {catLabels[va.detected_category] || va.detected_category}
                        </span>
                      )}
                      {va.confidence_level && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${confBadge}`}>
                          {confLabels[va.confidence_level] || va.confidence_level} {typeof va.confidence_score === 'number' ? `(${Math.round(va.confidence_score * 100)}%)` : ''}
                        </span>
                      )}
                      <TierBadge tier={va.recommended_tier || 'Green'} size="sm" />
                    </div>
                  </div>

                  {(va.classification_label || va.body_part_or_form) && (
                    <div className="p-2.5 rounded-xl bg-forest/10 border border-forest/20 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold tracking-wider text-forest dark:text-sage block">
                          {vl('तस्वीर की पहचान:', 'Visual Classification:', 'Photo ki Pahchan:')}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-primary">
                          {va.classification_label || va.title}
                        </span>
                      </div>
                      {va.body_part_or_form && (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-surface text-secondary border border-border-subtle">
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
                      <strong className="block font-bold tracking-wider text-forest dark:text-sage">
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
                      <strong className="block font-bold tracking-wider text-primary">
                        {isMedScan
                          ? vl('दवा वर्ग व श्रेणी:', 'Formulation & Therapeutic Class:', 'Dawai ka Varg:')
                          : vl('संभावित स्थिति:', 'Visual Possibilities:', 'Sambhavit Sthiti:')}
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
                      <strong className="block font-bold tracking-wider text-forest dark:text-sage">
                        {isMedScan
                          ? vl('दवा का विवरण एवं कार्य:', 'Medicine Overview:', 'Dawai ka Vivaran:')
                          : vl('अवलोकन निष्कर्ष:', 'Observation Summary:', 'Avlokan Nishkarsh:')}
                      </strong>
                      <FormattedClinicalText text={va.key_findings} className="text-secondary" />
                    </div>
                  )}

                  {va.verified_drug_facts && (
                    <div className="p-2.5 rounded-xl bg-info-bg/50 border border-info-border text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-bold tracking-wider text-info-text flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{l('दवा डेटाबेस पुष्टि', 'Pharmacy Database Verification', 'Pharmacy Verification')}</span>
                        </strong>
                        {va.verified_drug_facts.rxcui && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-muted">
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
                      <strong className="block font-bold tracking-wider">
                        {isMedScan
                          ? vl('उपयोग एवं खुराक निर्देश:', 'Usage Guidance:', 'Upyog aur Khurak:')
                          : vl('प्राथमिक देखभाल निर्देश:', 'Immediate Care Guidance:', 'Prathmik Dekhbhal:')}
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
                      <div className="flex items-center gap-1.5 font-bold tracking-wider">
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
                      <div className="flex items-center gap-1.5 font-bold tracking-wider">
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
                      <span className="text-[10px] font-bold tracking-wider text-muted block">
                        {vl('आगे चर्चा करें (एक टैप):', 'Continue discussing this photo:', 'Aage poochhein:')}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {va.follow_up_questions.map((fq, fIdx) => (
                          <button
                            key={fIdx}
                            type="button"
                            onClick={() => onQuickFollowUp(fq)}
                            className="px-2.5 py-1.5 rounded-xl bg-surface border border-border-subtle hover:border-forest text-[11px] font-semibold text-primary cursor-pointer text-left"
                          >
                            {fq} →
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {va.annotated_image_url && (
                    <details className="group rounded-xl border border-border-subtle bg-surface p-2 text-xs cursor-pointer">
                      <summary className="font-semibold text-forest dark:text-sage flex items-center justify-between select-none">
                        <span>{vl('विश्लेषित फोटो चिह्नांकन देखें', 'View Annotated Image Overlay', 'Annotated Photo Dekhein')}</span>
                        <span className="text-xs text-muted group-open:rotate-180 transition-transform">▼</span>
                      </summary>
                      <div className="mt-2 rounded-lg overflow-hidden border border-border-subtle">
                        <img
                          src={va.annotated_image_url}
                          alt="Annotated clinical vision overlay"
                          className="w-full max-h-56 object-contain mx-auto bg-surface-secondary"
                        />
                      </div>
                    </details>
                  )}

                  {(va.vision_provider || (Array.isArray(va.mcp_tools_used) && va.mcp_tools_used.length > 0)) && (
                    <div className="hidden sm:flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-muted font-mono">
                      <span>{l('इंजन:', 'Engine:', 'Engine:')} {va.vision_provider || 'sanjeevani-vision'}</span>
                      {Array.isArray(va.mcp_tools_used) && va.mcp_tools_used.length > 0 && (
                        <span>{l('क्लिनिकल जांच:', 'Clinical Tools:', 'Tools:')} {va.mcp_tools_used.join(', ')}</span>
                      )}
                    </div>
                  )}
                </div>
                );
              })()}

              {msg.tier === 'NOT_ASSESSED' || msg.isLiveStreaming ? (
                <p className="whitespace-pre-wrap break-words">
                  {msg.text}
                  {msg.isLiveStreaming && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-2 h-4 ml-1 align-text-bottom rounded-[2px] bg-forest dark:bg-sage animate-pulse"
                    />
                  )}
                </p>
              ) : (
                <StructuredBotMessage
                  text={msg.text}
                  tier={msg.tier}
                  summary={msg.consultation_summary}
                  conversationId={conversationId}
                  turnIndex={turnIndex}
                  isConcluded={msg.phase === 'CONCLUDED' || (msg.remedies && msg.remedies.length > 0)}
                  remedies={msg.remedies}
                  hideFeedback={true}
                  onReadAloud={onReadAloud}
                  isSpeaking={isSpeaking}
                  onStopSpeaking={onStopSpeaking}
                />
              )}

              {msg.isLiveStreaming && <span className="sr-only">{l('उत्तर आ रहा है', 'Receiving reply')}</span>}
            </>
          )}
        </div>

        {/* Plain-language "Why this tier?" transparency panel */}
        {showTierExplain && (
          <details className="mt-2.5 rounded-xl border border-border-subtle bg-surface-secondary/70 px-3 py-2 text-xs">
            <summary className="cursor-pointer font-semibold text-secondary flex items-center gap-1.5 select-none">
              <Info className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
              <span>{l('यह श्रेणी क्यों चुनी गई?', 'Why was this care level chosen?')}</span>
            </summary>
            <div className="pt-2 space-y-1.5 text-secondary leading-relaxed">
              <p>{getTierReason()}</p>
              {Array.isArray(msg.flags) && msg.flags.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] font-mono text-muted">
                  {msg.flags.map((f, fIdx) => (
                    <li key={fIdx}>{String(f)}</li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        )}

        {/* Proactive Photo Upload CTA when visual confirmation is helpful */}
        {!isUser && msg.requestImageUpload && onRequestPhotoUpload && (
          <div className="mt-2.5 pt-2 border-t border-border-subtle flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onRequestPhotoUpload(msg.suggestedScanType || 'auto')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-forest text-white text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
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
                className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-forest dark:hover:text-sage transition-colors cursor-pointer font-semibold"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{l('लक्षण सुधारें', 'Correct symptom')}</span>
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
                    className="flex-1 min-w-[180px] min-h-[38px] px-3 py-1.5 text-xs rounded-xl border border-border-strong bg-surface-secondary text-primary focus:outline-none focus:ring-2 focus:ring-forest/30"
                    placeholder={l('सही लक्षण लिखें...', 'Type corrected symptom...')}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-xl bg-forest text-white hover:bg-forest-hover cursor-pointer"
                  >
                    {l('अपडेट करें', 'Update')}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelCorrection}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-surface-secondary text-secondary hover:text-primary border border-border-subtle cursor-pointer"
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
                <span>{l('तत्काल डॉक्टर रेफरल पास (QR)', 'Emergency Doctor Referral Pass (QR)')}</span>
              </button>
            )}
          </div>
        )}

        {/* Contraindicated Remedies Safety Notice */}
        {!isUser && Array.isArray(msg.blocked_remedies) && msg.blocked_remedies.length > 0 && (
          <div className="mt-3 p-3.5 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-tier-yellow-text text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{l('सुरक्षा सूचना • रोके गए घरेलू उपचार', 'Safety Notice • Withheld Contraindicated Remedies')}</span>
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

        {!isUser && sources.length > 0 && (
          <details className="my-3 rounded-2xl bg-surface-secondary px-4">
            <summary className="py-3 font-semibold cursor-pointer">{l('संदर्भ', 'Sources')} ({sources.length})</summary>
            <ul className="list-disc pl-5 pb-4 text-secondary">
              {sources.map(source => <li key={source}>{source}</li>)}
            </ul>
          </details>
        )}

        {/* Concluded AYUSH Prescription, Diet & Action Grid */}
        {!isUser && msg.phase === 'CONCLUDED' && msg.remedies?.length > 0 && (
          <div className="mt-2 sm:mt-3 space-y-2.5 sm:space-y-3 pt-2 sm:pt-3 border-t border-border-subtle">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-forest dark:text-sage uppercase tracking-wider flex items-center gap-1.5">
                <Leaf className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{l('देखभाल के अगले कदम', 'Next steps for care')}</span>
              </div>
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

            <div className="hidden sm:block py-2 px-3 bg-tier-yellow-bg border border-tier-yellow-border rounded-xl text-xs text-tier-yellow-text text-center font-medium italic">
              {l('यह AI का प्रारंभिक अनुमान है, डॉक्टर का निश्चित निदान नहीं।', "Preliminary clinical AI triage guidance — not a doctor's final diagnosis.")}
            </div>

            {/* Grouped Prescription Export, Copy & Share Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => onDownloadReport('docx')}
                disabled={isDownloading}
                className="btn-secondary min-h-[38px] sm:min-h-[44px] text-xs font-bold py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl cursor-pointer disabled:opacity-60"
              >
                {isDownloading && downloadingFormat === 'docx' ? (
                  <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {l('तैयार…', 'Preparing…')}</>
                ) : (
                  <><FileDown className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{l('पर्चा (.docx)', 'Slip (.docx)')}</span></>
                )}
              </button>
              <button
                type="button"
                onClick={() => onDownloadReport('pdf')}
                disabled={isDownloading}
                className="btn-secondary min-h-[38px] sm:min-h-[44px] text-xs font-bold py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl cursor-pointer disabled:opacity-60"
              >
                {isDownloading && downloadingFormat === 'pdf' ? (
                  <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {l('PDF…', 'Generating…')}</>
                ) : (
                  <><FileDown className="w-3.5 h-3.5 text-tier-red-text shrink-0" /> <span className="truncate">{l('पर्चा (PDF)', 'Slip (PDF)')}</span></>
                )}
              </button>
              <button
                type="button"
                onClick={handleCopyDoctorSummary}
                className="btn-secondary min-h-[38px] sm:min-h-[44px] text-xs font-bold py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl cursor-pointer col-span-2 sm:col-span-1"
              >
                {copiedSummary ? (
                  <><Check className="w-3.5 h-3.5 text-tier-green-text shrink-0" /> <span className="truncate">{l('कॉपी हुआ', 'Copied')}</span></>
                ) : (
                  <><Copy className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{l('सारांश कॉपी', 'Copy Summary')}</span></>
                )}
              </button>
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="btn-primary min-h-[38px] sm:min-h-[44px] text-xs font-bold py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{l('व्हाट्सएप', 'WhatsApp')}</span>
              </button>
              <button
                type="button"
                onClick={handleSmsShare}
                className="btn-secondary min-h-[38px] sm:min-h-[44px] text-xs font-bold py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{l('SMS भेजें', 'Send SMS')}</span>
              </button>
              {onOpenJanAushadhi && (
                <button
                  type="button"
                  onClick={onOpenJanAushadhi}
                  className="btn-secondary min-h-[38px] sm:min-h-[44px] text-forest dark:text-sage text-xs font-bold py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl cursor-pointer col-span-2 sm:col-span-1"
                >
                  <Pill className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{l('जन औषधि', 'Generics')}</span>
                </button>
              )}
            </div>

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
                className="w-full btn-secondary min-h-[40px] sm:min-h-[44px] text-forest dark:text-sage text-xs font-bold py-2 px-3 rounded-xl cursor-pointer"
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>{l('PHC डॉक्टर रेफरल QR पास', 'PHC Doctor Referral QR Pass')}</span>
              </button>
            )}
          </div>
        )}

        {/* Calm Human Escalation Strip */}
        {showHumanEscalation && (
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-surface-secondary/70 border border-border-subtle flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-secondary">
              <HeartHandshake className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
              <span>{l('किसी वास्तविक व्यक्ति से बात करें:', 'Talk to a real person:')}</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <a
                href={getEmergencyTelUri('104')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-border-subtle font-bold text-forest dark:text-sage hover:underline"
              >
                <PhoneCall className="w-3 h-3 shrink-0" />
                <span>104</span>
              </a>
              <a
                href="tel:14416"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-border-subtle font-bold text-secondary hover:text-primary"
                title="Tele-MANAS mental health support"
              >
                <span>Tele-MANAS 14416</span>
              </a>
            </div>
          </div>
        )}

        {/* Helpful Feedback Footer (Persisted via /chat/feedback with 1-tap negative reasons) */}
        {!isUser && !msg.isLiveStreaming && (msg.phase === 'CONCLUDED' || msg.phase === 'EMERGENCY' || Boolean(msg.visionAnalysis) || (msg.remedies && msg.remedies.length > 0)) && (
          <div className="mt-2 sm:mt-3 pt-2 space-y-2 border-t border-border-subtle">
            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              <span className="truncate">{l('क्या यह सलाह उपयोगी रही?', 'Was this guidance helpful?')}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={submittingFeedback || feedback === 'yes'}
                  onClick={() => submitFeedback(true)}
                  className={`min-h-[34px] px-3 py-1 rounded-full inline-flex items-center gap-1 transition-all cursor-pointer font-semibold disabled:opacity-70 ${
                    feedback === 'yes'
                      ? 'bg-forest text-white'
                      : 'bg-surface-secondary hover:bg-forest-subtle text-secondary hover:text-primary'
                  }`}
                >
                  <ThumbsUp className="w-3 h-3" />
                  <span>{l('हाँ', 'Yes')}</span>
                </button>
                <button
                  type="button"
                  disabled={submittingFeedback}
                  onClick={() => submitFeedback(false)}
                  className={`min-h-[34px] px-3 py-1 rounded-full inline-flex items-center gap-1 transition-all cursor-pointer font-semibold disabled:opacity-70 ${
                    feedback === 'no'
                      ? 'bg-[#B42824] text-white'
                      : 'bg-surface-secondary hover:bg-tier-red-bg text-secondary hover:text-tier-red-text'
                  }`}
                >
                  <ThumbsDown className="w-3 h-3" />
                  <span>{l('नहीं', 'No')}</span>
                </button>
              </div>
            </div>

            {feedback === 'no' && !feedbackReason && (
              <div className="flex flex-wrap items-center gap-1.5 animate-fadeIn">
                <span className="text-[11px] text-muted mr-1">{l('क्या बेहतर करें?', 'What could be better?')}</span>
                {NEGATIVE_REASONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={submittingFeedback}
                    onClick={() => submitFeedback(false, r.en)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-surface-secondary hover:bg-tier-red-bg border border-border-subtle text-secondary hover:text-tier-red-text cursor-pointer"
                  >
                    {l(r.hi, r.en)}
                  </button>
                ))}
              </div>
            )}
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
