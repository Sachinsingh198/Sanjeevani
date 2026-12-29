// ─────────────────────────────────────────────────────────────────────────────
// Client-side Red-Tier Triage Fail-Safe for Sanjeevani
// Deliberately conservative fail-safe to prevent emergency downgrade during offline/network drops; not a full triage replacement.
// ─────────────────────────────────────────────────────────────────────────────

export const NEGATION_CUES = new Set([
  'no', 'not', 'without', 'denies', 'never',
  'nahi', 'nahin', 'na', 'bina', 'mat', 'ni'
]);

export const MULTI_WORD_NEGATION_CUES = [
  'free of', 'koi nahi', 'koi nahin', 'ni cha', 'ni chha'
];

export const RED_PATTERNS = {
  cardiac_chest_pain: [
    /\bchest\s+(?:tightness|pressure|pain|discomfort)\b/i,
    /\b(?:pressure|pain|tightness|heaviness|crushing\s+pain)\s+(?:in\s+(?:the\s+|my\s+)?)?chest\b/i,
    /\bcrushing\s+(?:chest\s+)?pain\b/i,
    /\b(?:seene|chhati|dil)\s+(?:me\s+)?(?:\w+\s+){0,3}(?:dard|dabav|jalan)\b/i,
    /\bchhati\s+ma\s+(?:bhari\s+)?(?:peed|peer)\b/i,
    /(?:सीने|छाती|दिल)\s+(?:में|मा\s+)?(?:\S+\s+){0,3}(?:दर्द|दबाव|जकड़न|जलन)/i,
    /\bleft\s+arm\s+pain\b/i,
    /\bheart\s+(?:pain|attack)\b/i
  ],
  acute_respiratory_distress: [
    /\b(?:shortness\s+of\s+breath|difficulty\s+breathing|cannot\s+breathe|hardly\s+breathe|unable\s+to\s+breathe|gasping)\b/i,
    /\bsaans\s+(?:lene\s+me\s+)?(?:\w+\s+){0,2}(?:takleef|dikkat|phoolna|phool\s+rahi)\b/i,
    /\bsaans\s+(?:ni\s+aani|lene\s+ma\s+khati\s+takleef)\b/i,
    /(?:सांस|साँस)\s+(?:लेने\s+में|मा\s+)?(?:\S+\s+){0,2}(?:तकलीफ|दिक्कत|फूलना)/i,
    /दम\s+घुट/i,
    /\bdum\s+ghutna\b/i,
    /\bghutan\s+ho\s+rahi\b/i,
    /\b(?:hont|lips)\s+(?:neele|blue)\b/i,
    /\b(?:turning\s+blue|cyanosis)\b/i,
    /\b(?:stridor|squeaking\s+noise\s+when\s+breathing|wheezing\s+severely)\b/i,
    /\bthroat\s+(?:is\s+)?swelling\b/i
  ],
  altered_mental_status: [
    /\b(?:unconscious|unresponsive|fainted|passed\s+out|seizures?|convulsions?|fits?)\b/i,
    /\b(?:behosh|daura|chakkar\s+khakar\s+girna|jhatke\s+aa\s+rahe|hosh\s+me\s+nahi|gir\s+pada)\b/i,
    /(?:बेहोश|दौरा|चक्कर\s+खाकर\s+गिर|झटके)/i
  ],
  severe_hemorrhage: [
    /\b(?:heavy\s+bleeding|coughing\s+blood|vomiting\s+blood|bleeding\s+profusely)\b/i,
    /\bkhoon\s+ki\s+(?:ulti|khasi)\b/i,
    /\b(?:taaza|fresh|deep\s+red)\s+khoon\b/i,
    /\b(?:khoon\s+nikal|khoon\s+beh)\s+raha\b/i,
    /खून\s+की\s+(?:उल्टी|खांसी|खाँसी)/i,
    /(?:ज्यादा\s+खून|ताज़ा\s+खून|गहरा\s+लाल\s+खून)\s+बह/i,
    /\bzyada\s+khoon\s+behna\b/i,
    /\b(?:pathar\s+jaisa\s+sakht|board-like\s+rigidity|sakht\s+pet)\b/i
  ],
  infant_high_fever: [
    /\b(?:infant|baby|newborn)\s+high\s+fever\b/i,
    /\b(?:navjaat|chote\s+bachhe|bachhe)\s+(?:ko\s+)?(?:\w+\s+){0,3}(?:tezz\s+bukhar|10[3-6]\s*degree)\b/i,
    /(?:नवजात|छोटे\s+बच्चे)\s+(?:को\s+)?(?:\S+\s+){0,2}तेज\s+बुखार/i,
    /\b10[3-6]\s*(?:degree|°|f)\b/i
  ],
  anaphylaxis_stroke: [
    /\b(?:face\s+drooping|facial\s+droop|slurred\s+speech|throat\s+closing|lips\s+blue|throat\s+swelling)\b/i,
    /\b(?:chehra\s+tedha|gala\s+band\s+hona|muh\s+tedha|chehra\s+dhalak|jaban\s+ladkhada)\b/i,
    /\b(?:arm|haath|shareer)\s+(?:has\s+)?gone\s+(?:completely\s+)?numb\b/i,
    /\b(?:hath|haath)\s+sunn\b/i,
    /(?:चेहरा\s+टेढ़ा|गला\s+बंद|मुंह\s+टेढ़ा|चेहरे\s+का\s+एक\s+तरफ\s+ढलक|जबान\s+लड़खड़ा)/i,
    /\bthroat\s+(?:is\s+)?swelling\s+shut\b/i
  ]
};

const extra = {
  crisis: [/suicid(?:e|al)|kill (?:myself|himself|herself)|end my life|want to die|hurt myself|self[- ]harm|jeena nahi|marna chaht|khudkushi|आत्महत्या|जीना नहीं|मरना चाह/i],
  breathing: [/can't breathe|cant breathe|can not breathe|not able to breathe|struggling to breathe|hard to breathe|trouble breathing|not breathing|stopped breathing|saa?ns .{0,16}(?:nahi|nahin|ni) (?:aa|le)|(?:सांस|साँस).{0,18}नहीं (?:आ|ले)/i],
  cardiac: [/chest (?:hurts|is hurting)|(?:छाती|सीने).{0,15}दर्द/i],
  poisoning: [/overdose|swallowed poison|took too many pills/i],
  infant: [/\b(?:newborn|infant|baby)\b.{0,20}\bfever\b/i],
};

export function isNegated(text, start, end) {
  const before = text.slice(0, start).split(/\b(?:but|and i|lekin|i have|i am having|i feel|he has|she has|they have)\b|[,.;!?]/i).pop();
  const after = text.slice(end);
  if (/not sure|not only/.test(before)) return false;
  if (/can't|cannot|not able to breathe|not breathing|jeena nahi|जीना नहीं/i.test(text.slice(start, end))) return false;
  return /\b(?:not|no|never|without|denies|don't|doesn't|didn't)\b(?:\s+\w+){0,5}\s*$/i.test(before) ||
    /^\s*(?:nahi[n]?|ni chha|नहीं|is absent)/i.test(after);
}

export function evaluateLocalRedFlags(text, age) {
  const normalized = String(text || '').normalize('NFKC').toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ');
  const checks = { ...RED_PATTERNS, ...extra };
  if (age != null && age !== '' && age < 1) checks.infant = [/\b(?:fever|bukhar|taap)\b|बुखार/i];
  let kind = 'clear';
  for (const clause of normalized.split(/[.!?।;\n]|(?=\bhistory of\b)|\b(?:but|however|lekin|magar|aur ab|and (?=i |my |she |he |now |severe |sudden |cannot |can't |have |has |is having |having |experiencing |unable to ))\b|लेकिन|, *(?=(?:i |my |now |she |he |cannot|can't|difficulty|severe))/)) {
    const general = /what (?:is|are|causes|if|should someone)|can .+ cause|causes? of|symptoms of|explain|hypothetical|if (?:someone|a person|one)|why do people|kya hot[ai]|agar kisi|क्या होत|कारण|अगर किसी/.test(clause)
      && !/\bi (?:have|feel|am having)|\b(?:mother|father|friend|child|baby|wife|he|she) (?:has|is|can't|cannot)|my chest|right now|currently|mujhe|abhi|मुझे|अभी/.test(clause);
    const historical = /last year|years? ago|last month|as a child|used to|history of|pichle saal|पिछले साल/.test(clause)
      && !/\b(now|again|since|today|still|currently|abhi)\b|अभी/.test(clause);
    for (const [category, patterns] of Object.entries(checks)) {
      for (const pattern of patterns) {
        for (const match of clause.matchAll(new RegExp(pattern.source, 'gi'))) {
          if (isNegated(clause, match.index, match.index + match[0].length)) {
            if (kind === 'clear') kind = 'negated';
          } else if (general || historical) {
            if (kind !== 'possible') kind = general ? 'educational' : 'historical';
          } else if (/not sure|maybe|possibly|might be|what if i/.test(clause)) {
            kind = 'possible';
          } else {
            return { isRed: true, kind: 'emergency', flag: 'CLIENT_FALLBACK_FLAG: ' + category };
          }
        }
      }
    }
  }
  if (kind === 'clear' && /\b(?:breathless|breathing (?:problem|issue)|chest (?:feels odd|feels weird)|danger to myself)\b/.test(normalized)) kind = 'possible';
  return { isRed: false, kind };
}
