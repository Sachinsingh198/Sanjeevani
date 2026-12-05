import React, { useState } from 'react';
import {
  Stethoscope,
  Leaf,
  AlertTriangle,
  Clock,
  Sparkles,
  PhoneCall,
  ShieldAlert,
  ThumbsUp,
  ThumbsDown,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sendChatFeedback } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { getEmergencyTelUri } from '../lib/emergencyConfig';

/**
 * Parses inline formatting like ***bold italic***, **bold**, *italic*, __bold__,
 * and highlights phone numbers (104, 108). Also cleans unbalanced partial markers during streaming.
 */
function renderInlineText(text) {
  if (!text) return null;

  // Strip stray trailing unmatched '**' while typewriter/SSE is mid-token
  const normalized = String(text)
    .replace(/__([^_]+?)__/g, '**$1**')
    .replace(/\*\*\*([^*]+?)\*\*\*/g, '**$1**');

  const parts = [];
  const regex = /(\*\*(.+?)\*\*|\*([^*\n]+?)\*|\b(104|108)\b)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      parts.push(normalized.slice(lastIndex, match.index));
    }

    if (match[2] !== undefined) {
      parts.push(
        <strong key={`b-${match.index}`} className="font-bold text-primary">
          {match[2]}
        </strong>
      );
    } else if (match[3] !== undefined) {
      parts.push(
        <span key={`i-${match.index}`} className="font-semibold text-forest dark:text-sage">
          {match[3]}
        </span>
      );
    } else if (match[4] !== undefined) {
      const num = match[4];
      parts.push(
        <a
          key={`tel-${match.index}`}
          href={getEmergencyTelUri(num)}
          className="inline-flex items-center gap-1 font-bold text-sage dark:text-booti-glow hover:underline underline-offset-2 px-1 py-0.5 rounded bg-sage/10 dark:bg-sage/20 text-xs sm:text-xs"
          title={`Call ${num === '108' ? 'Demo SOS (+91 8191980879)' : num}`}
        >
          <PhoneCall className="w-2.5 h-2.5 inline" />
          {num}
        </a>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < normalized.length) {
    // Clean any incomplete '**' at end when actively typing
    const tail = normalized.slice(lastIndex).replace(/\*\*$/g, '');
    if (tail) parts.push(tail);
  }

  return parts;
}

/**
 * Splits run-together bullet points (e.g. ":- bullet 1 - bullet 2") into clean individual strings
 */
function extractBulletPoints(rawItems) {
  const result = [];
  rawItems.forEach((item) => {
    if (typeof item !== 'string') return;
    let clean = item.trim().replace(/^[:\-\s]+/, '');
    if (!clean) return;
    const subParts = clean.split(/\s+[-•]\s+/);
    subParts.forEach((sp) => {
      const trimmed = sp.trim().replace(/^[:\-\s]+/, '');
      if (trimmed) result.push(trimmed);
    });
  });
  return result.length > 0 ? result : (rawItems.filter(Boolean));
}

/**
 * Normalizes section keys to categorize standard medical/bot blocks
 */
function identifySectionType(keyText) {
  const lower = keyText.toLowerCase().trim();

  // Condition / Complaint
  if (lower.includes('takleef') || lower.includes('condition') || lower.includes('lakshan') || lower.includes('तकलीफ')) {
    return 'condition';
  }
  // Possible Cause / Reason / Clinical Assessment
  if (
    lower.includes('karan') ||
    lower.includes('kaaran') ||
    lower.includes('कारण') ||
    lower.includes('possible cause') ||
    lower.includes('possible reason') ||
    lower.includes('reason') ||
    lower.includes('cause') ||
    lower.includes('jaanch') ||
    lower.includes('diagnosis') ||
    lower.includes('assessment') ||
    lower.includes('aanklan') ||
    lower.includes('आंकलन') ||
    lower.includes('जांच')
  ) {
    return 'possible_cause';
  }
  // Alternative remedy
  if (lower.includes('vaikalpik') || lower.includes('alternative') || lower.includes('वैकल्पिक')) {
    return 'alternative_remedy';
  }
  // Remedy name
  if (lower.includes('nuskha') || lower.includes('remedy') || lower.includes('नुस्खा') || lower.includes('upchaar')) {
    return 'remedy';
  }
  // Preparation / method
  if (
    lower.includes('kaise banayein') ||
    lower.includes('banawa') ||
    lower.includes('how to prepare') ||
    lower.includes('बणावा') ||
    lower.includes('tarika') ||
    lower.includes('vidhi')
  ) {
    return 'preparation';
  }
  // Dosage / timing
  if (
    lower.includes('kab') ||
    lower.includes('when to take') ||
    lower.includes('khuraak') ||
    lower.includes('लीणा') ||
    lower.includes('dosage')
  ) {
    return 'dosage';
  }
  // Ayurvedic benefit
  if (lower.includes('ayurvedic') || lower.includes('labh') || lower.includes('laabh') || lower.includes('लाभ')) {
    return 'benefit';
  }
  // Precautions
  if (
    lower.includes('dhyan') ||
    lower.includes('precaution') ||
    lower.includes('savdhani') ||
    lower.includes('ध्यान') ||
    lower.includes('caution') ||
    lower.includes('warning')
  ) {
    return 'precaution';
  }

  return 'generic';
}

/**
 * Parses raw bot text into structured blocks
 */
function parseMessageBlocks(rawText) {
  if (!rawText) return [];

  const normalizedRaw = String(rawText).replace(/\\n/g, '\n');
  const lines = normalizedRaw.split('\n');
  const blocks = [];
  let currentSection = null;
  let currentList = null;

  const flushList = () => {
    if (currentList && currentList.items.length > 0) {
      blocks.push(currentList);
      currentList = null;
    }
  };

  const flushSection = () => {
    if (currentSection) {
      blocks.push(currentSection);
      currentSection = null;
    }
  };

  // Helper to match **Label:** Value, **Label**: Value, **Label** - Value, or bullet/numbered prefix
  const matchLabeledLine = (ln) => {
    const cleanBullet = ln.replace(/^[-*•]\s+/, '');
    // Pattern 1: **Label:** Value OR **Label:**
    let m = cleanBullet.match(/^\*\*([^*]+?):\*\*\s*(.*)$/);
    if (m) return { label: m[1].trim(), inlineContent: m[2].trim() };
    // Pattern 2: **Label**: Value OR **Label** - Value / — Value / – Value
    m = cleanBullet.match(/^\*\*([^*]+?)\*\*\s*(?::|[-–—]{1,2})\s*(.*)$/);
    if (m) return { label: m[1].trim(), inlineContent: m[2].trim() };
    return null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line) {
      // Empty line closes active lists
      flushList();
      continue;
    }

    // Horizontal rule / markdown divider: ---, ***, ___, --
    if (/^[-*_]{2,}$/.test(line)) {
      flushList();
      flushSection();
      blocks.push({ type: 'divider' });
      continue;
    }

    // 1. Check for emergency header or callout
    if (
      line.startsWith('EMERGENCY WARNING:') ||
      line.startsWith('TATKAAL SAVDHANI') ||
      line.includes('Critical life-threatening')
    ) {
      flushList();
      flushSection();
      blocks.push({
        type: 'emergency',
        text: line.replace(/^EMERGENCY WARNING:\s*/i, '').trim(),
      });
      continue;
    }

    // 2. Markdown headings: ### or ## OR standalone bold heading **Heading**
    const headingMatch = line.match(/^(#{1,4})\s*(.+)$/);
    const boldHeadingMatch = !headingMatch && line.match(/^\*\*([^*:\n]{3,80})\*\*$/);
    if (headingMatch || boldHeadingMatch) {
      flushList();
      flushSection();
      blocks.push({
        type: 'heading',
        level: headingMatch ? headingMatch[1].length : 3,
        text: (headingMatch ? headingMatch[2] : boldHeadingMatch[1]).trim(),
      });
      continue;
    }

    // 3. Check for labeled sections (**Label:** Value, **Label** - Value, - **Label:** Value)
    const labeled = matchLabeledLine(line);
    if (labeled) {
      flushList();
      flushSection();

      const { label, inlineContent } = labeled;
      const secType = identifySectionType(label);

      currentSection = {
        type: 'section',
        secType,
        label,
        content: inlineContent ? [inlineContent] : [],
      };
      continue;
    }

    // 4. If we are inside an open section and this line continues it
    if (currentSection) {
      // If line is a numbered item or bullet under preparation/steps
      const stepMatch = line.match(/^(\d+)[\.\)]\s*(.+)$/);
      if (stepMatch) {
        currentSection.content.push({
          type: 'step',
          num: stepMatch[1],
          text: stepMatch[2],
        });
        continue;
      }

      // If line is a bullet item inside the section (keep it in the section!)
      const bulletMatch = line.match(/^[-*•]\s*(.+)$/);
      if (bulletMatch) {
        currentSection.content.push(bulletMatch[1]);
        continue;
      }

      // Plain continuation in section
      currentSection.content.push(line);
      continue;
    }

    // 5. Standalone Referral / Helpline footer line outside sections
    if (
      (line.includes('104') && (line.includes('PHC') || line.includes('call') || line.includes('sampark'))) ||
      line.includes('108 emergency ambulance') ||
      line.startsWith('2 din ma') ||
      line.startsWith('2 din mein')
    ) {
      flushList();
      blocks.push({
        type: 'referral',
        text: line,
      });
      continue;
    }

    // 6. Numbered list item: 1. or 1)
    const numMatch = line.match(/^(\d+)[\.\)]\s*(.+)$/);
    if (numMatch) {
      if (!currentList || currentList.listType !== 'ordered') {
        flushList();
        currentList = { type: 'list', listType: 'ordered', items: [] };
      }
      currentList.items.push({ num: numMatch[1], text: numMatch[2] });
      continue;
    }

    // 7. Bullet item: - or * or •
    const bulletMatch = line.match(/^[-*•]\s*(.+)$/);
    if (bulletMatch) {
      if (!currentList || currentList.listType !== 'unordered') {
        flushList();
        currentList = { type: 'list', listType: 'unordered', items: [] };
      }
      currentList.items.push(bulletMatch[1]);
      continue;
    }

    // 8. Title/intro line right before a labeled section or list (e.g. "प्राथमिक देखभाल के लिए सुझाव (आयुर्वेदिक दृष्टिकोण सहित)")
    const nextNonEmpty = lines.slice(i + 1).map((l) => l.trim()).find(Boolean) || '';
    const nextIsStructured = Boolean(matchLabeledLine(nextNonEmpty)) || /^[-*•\d]/.test(nextNonEmpty);
    if (nextIsStructured && line.length <= 100 && !/[।.!?]$/.test(line)) {
      flushList();
      blocks.push({
        type: 'heading',
        level: 4,
        text: line.replace(/:$/, ''),
      });
      continue;
    }

    // 9. Regular paragraph line
    flushList();
    blocks.push({
      type: 'paragraph',
      text: line,
    });
  }

  flushList();
  flushSection();

  return blocks;
}

export function InlineClinicalText({ text }) {
  return <>{renderInlineText(text)}</>;
}

/**
 * Reusable compact block formatter for Vision cards and guidance fields so
 * multi-line markdown (**Heading** - detail, bullets, numbered steps, *terms*) renders cleanly.
 */
export function FormattedClinicalText({ text, className = '' }) {
  if (!text) return null;
  const blocks = parseMessageBlocks(String(text));
  if (!blocks || blocks.length === 0) return null;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <div
              key={idx}
              className="text-xs font-extrabold text-primary border-b border-border-subtle pb-1 pt-0.5"
            >
              {renderInlineText(block.text)}
            </div>
          );
        }
        if (block.type === 'section') {
          const bodyItems = block.content || [];
          return (
            <div
              key={idx}
              className="p-2 rounded-lg bg-surface-secondary/70 border border-border-subtle/80 space-y-0.5"
            >
              <div className="flex items-start gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage shrink-0 mt-1.5" />
                <div className="min-w-0 flex-1 text-xs leading-relaxed text-primary">
                  <strong className="font-bold text-forest dark:text-sage mr-1.5">
                    {block.label}:
                  </strong>
                  {bodyItems.map((it, i) => (
                    <span key={i} className={i > 0 ? 'block mt-1' : ''}>
                      {typeof it === 'object' && it.type === 'step'
                        ? `${it.num}. ${it.text}`
                        : renderInlineText(it)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={idx} className="space-y-1 pl-0.5">
              {block.items.map((item, li) => (
                <li key={li} className="flex items-start gap-2 text-xs leading-relaxed text-primary">
                  {block.listType === 'ordered' ? (
                    <span className="font-bold text-forest dark:text-sage shrink-0">{item.num}.</span>
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage shrink-0 mt-1.5" />
                  )}
                  <span className="flex-1">
                    {renderInlineText(typeof item === 'object' ? item.text : item)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'divider') {
          return <div key={idx} className="my-1 border-t border-border-subtle" />;
        }
        return (
          <p key={idx} className="text-xs leading-relaxed text-primary">
            {renderInlineText(block.text)}
          </p>
        );
      })}
    </div>
  );
}

export default function StructuredBotMessage({
  text,
  tier,
  summary,
  conversationId,
  turnIndex = 1,
  isConcluded = false,
  remedies = [],
  onFeedback,
  onReadAloud = null,
  isSpeaking = false,
  onStopSpeaking = null,
}) {
  const { l, isHindi } = useLanguage();
  const [feedbackStatus, setFeedbackStatus] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (!text && !summary) return null;

  const isRemedyConclusion =
    isConcluded ||
    Boolean(summary?.remedy_name) ||
    Boolean(remedies?.length > 0) ||
    /(?:नुस्खा|remedy|kashaya|kadha|churna|vati|swarasa|dhyan rakhein|104 par call)/i.test(text || '');

  const handleFeedback = async (isHelpful) => {
    if (submitting || feedbackStatus !== null) return;
    setSubmitting(true);
    try {
      if (onFeedback) {
        await onFeedback(isHelpful);
      } else if (conversationId) {
        await sendChatFeedback({
          conversationId,
          turnIndex: turnIndex || 1,
          helpful: isHelpful,
        });
      }
      setFeedbackStatus(isHelpful ? 'helpful' : 'not_helpful');
    } catch (err) {
      console.warn('[Feedback error]:', err);
      setFeedbackStatus(isHelpful ? 'helpful' : 'not_helpful');
    } finally {
      setSubmitting(false);
    }
  };

  const renderFeedbackWidget = () => {
    if (!isRemedyConclusion || (isConcluded && remedies && remedies.length > 0)) return null;
    return (
      <div className="mt-3 pt-2.5 border-t border-sage/15 dark:border-gray-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-fadeIn">
        <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
          {feedbackStatus ? (
            <span className="text-sage dark:text-booti-glow font-bold flex items-center gap-1">
              ✓ {l('धन्यवाद! आपकी प्रतिक्रिया दर्ज हो गई।', 'Thank you! Feedback recorded.')}
            </span>
          ) : (
            <span>{l('क्या यह नुस्खा और सलाह उपयोगी रही?', 'Was this remedy and advice helpful?')}</span>
          )}
        </div>
        {!feedbackStatus && (
          <div className="flex items-center gap-1.5 self-end sm:self-center">
            <button
              type="button"
              onClick={() => handleFeedback(true)}
              disabled={submitting}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-sage/10 hover:bg-sage/20 text-sage dark:text-booti-glow transition-all cursor-pointer disabled:opacity-50"
              title={l('हाँ, उपयोगी रहा', 'Yes, it was helpful')}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>{l('हाँ', 'Yes')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleFeedback(false)}
              disabled={submitting}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-soft/10 hover:bg-rose-soft/20 text-rose-soft dark:text-red-300 transition-all cursor-pointer disabled:opacity-50"
              title={l('नहीं, आराम नहीं आया', 'No, not helpful')}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>{l('नहीं', 'No')}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderSummaryFallback = () => (
    <div className="space-y-3 text-xs sm:text-sm leading-relaxed">
      {summary.condition && (
        <div className="p-2.5 sm:p-3 rounded-xl bg-mist dark:bg-[#131D2A] border border-sage/15 dark:border-gray-700/60">
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
            <span className="w-2 h-2 rounded-full bg-sage" />
            Aapki Takleef (Reported Symptoms)
          </div>
          <p className="text-xs sm:text-sm font-medium text-primary dark:text-[#E2E8F0]">
            {renderInlineText(summary.condition)}
          </p>
        </div>
      )}

      {summary.possible_cause && (
        <div className="p-2.5 sm:p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/50">
          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider mb-1">
            <Stethoscope className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Sambhavit Karan (Possible Reason)
          </div>
          <p className="text-xs sm:text-sm font-semibold text-primary dark:text-[#E2E8F0]">
            {renderInlineText(summary.possible_cause)}
          </p>
        </div>
      )}

      {summary.remedy_name && (
        <div className="space-y-1.5">
          {/* Voice accessibility control banner */}
          {isSpeaking ? (
            <div className="flex items-center justify-between p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                <span>नुस्खा आवाज़ में सुनाया जा रहा है...</span>
              </div>
              {onStopSpeaking && (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-100 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
                  title="Awaaz rokein aur screen par padhein"
                >
                  <VolumeX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>पढ़ना चाहते हैं? आवाज़ रोकें</span>
                </button>
              )}
            </div>
          ) : onReadAloud && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={onReadAloud}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sage/10 hover:bg-sage/20 text-sage dark:text-booti-glow text-xs font-semibold border border-sage/20 transition-all cursor-pointer"
                title="Pura nuskha aawaaz me sunein"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>पूरा नुस्खा आवाज़ में सुनें (Listen Aloud)</span>
              </button>
            </div>
          )}
          <div className="p-3 rounded-xl bg-gold-warm/10 dark:bg-gold-warm/15 border border-gold-warm/30 flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gold-warm text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
              <Leaf className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold uppercase tracking-wider text-gold-warm dark:text-gold-warm">
                Nuskha (Verified Remedy)
              </div>
              <div className="text-sm font-bold text-primary dark:text-[#F4F6F0]">
                {summary.remedy_name}
              </div>
            </div>
          </div>
        </div>
      )}

      {summary.preparation_steps && summary.preparation_steps.length > 0 && (() => {
        let steps = [];
        summary.preparation_steps.forEach(st => {
          if (typeof st === 'string') {
            const lines = st.split(/\n+/).map(l => l.replace(/^\s*\d+[\.\)]\s*/, '').trim()).filter(Boolean);
            if (lines.length > 1) {
              steps.push(...lines);
            } else {
              steps.push(st.replace(/^\s*\d+[\.\)]\s*/, '').trim());
            }
          } else {
            steps.push(String(st));
          }
        });
        if (steps.length === 0) return null;
        let stepCount = 0;
        return (
          <div className="p-3 rounded-xl bg-white dark:bg-[#15202E] border border-gray-200 dark:border-gray-700/80 shadow-xs space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-primary dark:text-[#E2E8F0]">
              <Sparkles className="w-3.5 h-3.5 text-gold-warm" />
              <span>{l('बनाने की विधि', 'How to Prepare')}</span>
            </div>
            <div className="space-y-1.5 pl-1">
              {steps.map((st, i) => {
                const isSubheading = /^\*\*[^*:]+(?::\*\*|\*\*[:]?)$/.test(st.trim());
                if (isSubheading) {
                  return (
                    <div key={i} className="pt-2 pb-0.5 text-xs font-bold text-primary dark:text-[#E2E8F0] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-gold-warm" />
                      <span>{renderInlineText(st)}</span>
                    </div>
                  );
                }
                if (st.trim().startsWith('**') && st.trim().length < 25 && !st.includes('.') && !st.includes(':')) {
                  return null;
                }
                stepCount += 1;
                return (
                  <div key={i} className="flex items-start gap-2 text-xs sm:text-sm">
                    <span className="w-5 h-5 rounded-full bg-sage/15 dark:bg-sage/30 text-sage dark:text-booti-glow text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {stepCount}
                    </span>
                    <span className="text-gray-800 dark:text-gray-200 flex-1 leading-snug">{renderInlineText(st)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {summary.dosage && summary.dosage.length > 0 && (
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{l('खुराक व समय', 'Dosage & Timing')}</span>
          </div>
          <div className="space-y-1 pl-1">
            {summary.dosage.map((d, i) => (
              <div key={i} className="flex items-start gap-2 text-xs sm:text-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0 mt-1.5" />
                <span className="text-emerald-950 dark:text-emerald-100 font-medium">{renderInlineText(d)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {summary.precautions && summary.precautions.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs sm:text-sm space-y-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              {l('सावधानियां व परहेज', 'Precautions')}
            </div>
          </div>
          <div className="space-y-1.5 pl-1">
            {summary.precautions.map((p, i) => (
              <div key={i} className="flex items-start gap-2 text-xs sm:text-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0 mt-1.5" />
                <span className="leading-relaxed text-amber-950 dark:text-amber-100">{renderInlineText(p)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {renderFeedbackWidget()}
    </div>
  );

  const blocks = parseMessageBlocks(text);

  // 1. If text produced structured clinical blocks, render them directly!
  // This guarantees 100% visual consistency between streaming and completed phases.
  if (blocks && blocks.length > 0) {
    return (
      <div className="space-y-2 sm:space-y-3 text-xs sm:text-sm leading-relaxed">
        {blocks.map((block, idx) => {
          // --- 1. EMERGENCY WARNING BLOCK ---
          if (block.type === 'emergency') {
          return (
            <div
              key={idx}
              className="p-3 sm:p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5 text-red-800 dark:text-red-200 shadow-xs"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400 mt-0.5 animate-pulse" />
              <div className="space-y-1">
                <div className="text-xs sm:text-xs font-extrabold uppercase tracking-wide text-red-700 dark:text-red-300">
                  {l('तत्काल चेतावनी', 'Emergency Alert')}
                </div>
                <div className="text-xs sm:text-sm font-medium">{renderInlineText(block.text)}</div>
              </div>
            </div>
          );
        }

        // --- 2. STRUCTURED CLINICAL SECTIONS ---
        if (block.type === 'section') {
          const { secType, label, content } = block;

          // (a) Reported Condition / Takleef
          if (secType === 'condition') {
            const bodyText = content.filter((c) => typeof c === 'string').join(' ');
            return (
              <div
                key={idx}
                className="p-3 rounded-xl bg-surface-secondary border border-border-subtle"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-muted uppercase tracking-wider mb-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage" />
                  {label}
                </div>
                <p className="text-xs sm:text-sm font-medium text-primary">
                  {renderInlineText(bodyText)}
                </p>
              </div>
            );
          }

          // (b) Possible Reason / Cause / Clinical Assessment
          if (secType === 'possible_cause' || secType === 'diagnosis') {
            const bodyText = content.filter((c) => typeof c === 'string').join(' ');
            return (
              <div
                key={idx}
                className="p-3 sm:p-3.5 rounded-xl bg-sage-wash border border-forest/20 dark:border-sage/30"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-forest dark:text-sage mb-1">
                  <Stethoscope className="w-3.5 h-3.5 shrink-0" />
                  <span>{label.replace(/Diagnosis/i, 'Possible Reason').replace(/Jaanch/i, 'Karan')}</span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-primary leading-snug">
                  {renderInlineText(bodyText)}
                </p>
              </div>
            );
          }

          // (c) Remedy / Nuskha
          if (secType === 'remedy') {
            if (isConcluded && remedies && remedies.length > 0) {
              return null;
            }
            const bodyText = content.filter((c) => typeof c === 'string').join(' ');
            return (
              <div key={idx} className="space-y-1.5">
                {isSpeaking ? (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-tier-yellow-text">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#C97A24] animate-ping" />
                      <span>नुस्खा आवाज़ में सुनाया जा रहा है...</span>
                    </div>
                    {onStopSpeaking && (
                      <button
                        type="button"
                        onClick={onStopSpeaking}
                        className="px-2.5 py-1 rounded-lg bg-surface border border-tier-yellow-border text-tier-yellow-text font-bold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>आवाज़ रोकें</span>
                      </button>
                    )}
                  </div>
                ) : onReadAloud && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={onReadAloud}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sage-wash hover:opacity-90 text-forest dark:text-sage text-xs font-semibold border border-forest/20 transition-all cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{l('पूरा नुस्खा आवाज़ में सुनें', 'Listen to full remedy')}</span>
                    </button>
                  </div>
                )}
                <div className="p-3 rounded-xl bg-surface-secondary border border-terracotta/30 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-terracotta text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Leaf className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-terracotta">
                      {label}
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-primary">
                      {renderInlineText(bodyText)}
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          // (d) Preparation / Kaise Banayein (Steps)
          if (secType === 'preparation') {
            if (isConcluded && remedies && remedies.length > 0) {
              return null;
            }
            let stepCounter = 0;
            return (
              <div
                key={idx}
                className="p-3 rounded-xl bg-surface border border-border-subtle space-y-2"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                  <Sparkles className="w-3.5 h-3.5 text-terracotta" />
                  <span>{label}</span>
                </div>
                <div className="space-y-1.5 pl-1">
                  {content.map((item, ci) => {
                    if (typeof item === 'object' && item.type === 'step') {
                      const stepText = (item.text || '').trim();
                      const isSubheading = /^\*\*[^*:]+(?::\*\*|\*\*[:]?)$/.test(stepText);
                      if (isSubheading) {
                        return (
                          <div key={ci} className="pt-2 pb-0.5 text-xs font-bold text-primary flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-terracotta" />
                            <span>{renderInlineText(stepText)}</span>
                          </div>
                        );
                      }
                      if (stepText.startsWith('**') && stepText.length < 25 && !stepText.includes('.') && !stepText.includes(':')) {
                        return null;
                      }
                      stepCounter += 1;
                      return (
                        <div key={ci} className="flex items-start gap-2 text-xs sm:text-sm">
                          <span className="w-5 h-5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {stepCounter}
                          </span>
                          <span className="text-secondary flex-1">{renderInlineText(stepText)}</span>
                        </div>
                      );
                    }
                    return (
                      <div key={ci} className="text-xs sm:text-sm text-secondary">
                        {renderInlineText(item)}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          // (e) Dosage / Kab Tak Lein
          if (secType === 'dosage') {
            if (isConcluded && remedies && remedies.length > 0) {
              return null;
            }
            const rawItems = content.filter((c) => typeof c === 'string');
            const items = extractBulletPoints(rawItems);
            return (
              <div
                key={idx}
                className="p-3 rounded-xl bg-info-bg border border-info-border text-info-text space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </div>
                <div className="space-y-1 pl-1">
                  {items.map((it, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs sm:text-sm">
                      {items.length > 1 && <span className="w-1.5 h-1.5 rounded-full bg-info shrink-0 mt-1.5" />}
                      <span className="leading-relaxed text-primary">{renderInlineText(it)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          // (f) Ayurvedic Benefit / Labh
          if (secType === 'benefit') {
            const bodyText = content.filter((c) => typeof c === 'string').join(' ');
            return (
              <div
                key={idx}
                className="p-3 rounded-xl bg-tier-green-bg border border-tier-green-border text-primary text-xs sm:text-sm"
              >
                <strong className="font-semibold text-tier-green-text mr-1">{label}:</strong>
                <span>{renderInlineText(bodyText)}</span>
              </div>
            );
          }

          // (g) Precautions / Dhyan Rakhein
          if (secType === 'precaution') {
            const rawItems = content.filter((c) => typeof c === 'string');
            const items = extractBulletPoints(rawItems);
            const hasReferralMention = items.some(it => it.includes('104') || it.includes('108') || it.includes('PHC'));
            return (
              <div
                key={idx}
                className="p-3 rounded-xl bg-tier-yellow-bg border border-tier-yellow-border text-primary text-xs sm:text-sm space-y-2"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-tier-yellow-text" />
                  <div className="text-xs font-bold uppercase tracking-wider text-tier-yellow-text">
                    {label}
                  </div>
                </div>
                <div className="space-y-1.5 pl-1">
                  {items.map((it, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs sm:text-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#C97A24] shrink-0 mt-1.5" />
                      <span className="leading-relaxed text-primary">{renderInlineText(it)}</span>
                    </div>
                  ))}
                </div>
                {hasReferralMention && (
                  <div className="pt-1.5 flex items-center gap-2">
                    <a
                      href="tel:104"
                      className="btn-primary flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold"
                    >
                      <PhoneCall className="w-3 h-3" />
                      104 (Health)
                    </a>
                    <a
                      href={getEmergencyTelUri('108')}
                      className="btn-emergency flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold"
                    >
                      <PhoneCall className="w-3 h-3" />
                      108 (Ambulance)
                    </a>
                  </div>
                )}
              </div>
            );
          }

          // (h) Alternative Remedy / Vaikalpik Nuskha
          if (secType === 'alternative_remedy') {
            const bodyLines = content.filter((c) => typeof c === 'string');
            return (
              <div
                key={idx}
                className="p-3 sm:p-3.5 rounded-xl bg-sage-wash border border-forest/20 space-y-2 mt-2"
              >
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-forest dark:text-sage">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </div>
                <div className="text-xs sm:text-sm text-primary space-y-1.5 pl-1">
                  {bodyLines.map((line, li) => (
                    <p key={li} className="leading-relaxed font-medium">
                      {renderInlineText(line)}
                    </p>
                  ))}
                </div>
              </div>
            );
          }

          // (i) Generic Labeled Guidance Point (e.g. **साफ-सफ़ाई** - ..., **एंटीसेप्टिक** - ...)
          const bodyItems = content || [];
          return (
            <div key={idx} className="p-2.5 sm:p-3 rounded-xl bg-surface-secondary/75 border border-border-subtle space-y-1">
              <div className="flex items-start gap-2">
                <span className="w-2 h-2 rounded-full bg-forest dark:bg-sage shrink-0 mt-1.5" />
                <div className="min-w-0 flex-1 space-y-1 text-xs sm:text-sm leading-relaxed text-primary">
                  <div className="font-bold text-forest dark:text-sage">{label}</div>
                  {bodyItems.map((c, ci) => (
                    <p key={ci} className="text-secondary leading-relaxed">
                      {typeof c === 'string'
                        ? renderInlineText(c)
                        : c.type === 'step'
                        ? renderInlineText(`${c.num}. ${c.text}`)
                        : c.text}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          );
        }

        // --- DIVIDER BLOCK ---
        if (block.type === 'divider') {
          return (
            <div key={idx} className="my-2 border-t border-border-subtle" />
          );
        }

        // --- 3. LIST BLOCKS (ORDERED / UNORDERED) ---
        if (block.type === 'list') {
          if (block.listType === 'ordered') {
            return (
              <div key={idx} className="space-y-1.5 my-1">
                {block.items.map((item, li) => (
                  <div key={li} className="flex items-start gap-2 text-xs sm:text-sm">
                    <span className="w-5 h-5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {item.num}
                    </span>
                    <span className="text-primary flex-1 leading-snug">
                      {renderInlineText(item.text)}
                    </span>
                  </div>
                ))}
              </div>
            );
          }

          return (
            <div key={idx} className="space-y-1 my-1 pl-1">
              {block.items.map((item, li) => (
                <div key={li} className="flex items-start gap-2 text-xs sm:text-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-forest dark:bg-sage shrink-0 mt-2" />
                  <span className="text-primary flex-1 leading-relaxed">
                    {renderInlineText(item)}
                  </span>
                </div>
              ))}
            </div>
          );
        }

        // --- 4. REFERRAL & EMERGENCY HELPLINE FOOTER ---
        if (block.type === 'referral') {
          return (
            <div
              key={idx}
              className="mt-2 p-3 rounded-xl bg-sage-wash border border-forest/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="text-xs sm:text-sm text-primary flex items-start sm:items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0 mt-0.5 sm:mt-0" />
                <span>{renderInlineText(block.text)}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <a
                  href="tel:104"
                  className="btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold min-h-[36px]"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  104 (Health)
                </a>
                <a
                  href={getEmergencyTelUri('108')}
                  className="btn-emergency flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold min-h-[36px]"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  108 (Ambulance)
                </a>
              </div>
            </div>
          );
        }

        // --- 5. HEADINGS ---
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className="font-bold text-sm sm:text-base text-primary pt-1 border-b border-border-subtle pb-1"
            >
              {renderInlineText(block.text)}
            </h4>
          );
        }

        // --- 6. REGULAR PARAGRAPH ---
        return (
          <p key={idx} className="leading-relaxed text-primary">
            {renderInlineText(block.text)}
          </p>
        );
      })}
      {renderFeedbackWidget()}
    </div>
  );
}

  // 2. Fallback: If no structured blocks parsed from text, render from structured summary
  if (summary && (summary.remedy_name || summary.possible_cause || summary.condition)) {
    return renderSummaryFallback();
  }

  // 3. Fallback for plain unformatted text
  if (text) {
    return (
      <div className="space-y-3 text-sm sm:text-base leading-relaxed">
        <p className="leading-relaxed text-gray-800 dark:text-gray-200">
          {renderInlineText(text)}
        </p>
        {renderFeedbackWidget()}
      </div>
    );
  }

  return null;
}
