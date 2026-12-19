/**
 * Question-aware contextual quick-reply derivation.
 * Uses server-generated quick_replies when provided, and falls back to
 * multilingual clinical question analysis (Hindi Devanagari, Hinglish, Garhwali, English)
 * when offline or handling legacy/vision responses.
 */

function cleanQuickOption(raw) {
  let txt = String(raw || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[*`"'“”‘’]/g, '')
    .replace(/^[\-\•\d\.\)\:]+\s*/, '')
    .replace(/\s+/g, ' ')
    .replace(/^[ .?!।,;|]+|[ .?!।,;|]+$/g, '')
    .trim();
  if (txt.length > 42) {
    const cut = txt.slice(0, 40).replace(/\s+\S*$/, '').replace(/[,;:-]+$/, '').trim();
    txt = cut || txt.slice(0, 40).trim();
  }
  return txt;
}

function detectQuestionScript(text, uiLang = 'hi', detectedLanguage = '') {
  const sample = String(text || '');
  if (/[\u0900-\u097F]/.test(sample)) {
    return { langKey: uiLang === 'garhwali' ? 'garhwali' : 'hi', isDeva: true };
  }
  const low = sample.toLowerCase();
  if (/\b(kya|aap|kitne|kab se|takleef|lakshan|bukhar|dard|dawai|khansi|nahi|haan)\b/i.test(low)) {
    return { langKey: uiLang === 'garhwali' ? 'garhwali' : 'hinglish', isDeva: false };
  }
  const detLow = String(detectedLanguage || '').toLowerCase();
  if (detLow === 'english' || detLow === 'en' || uiLang === 'en') {
    return { langKey: 'en', isDeva: false };
  }
  if (detLow === 'hinglish' || uiLang === 'hinglish') {
    return { langKey: 'hinglish', isDeva: false };
  }
  return { langKey: 'hi', isDeva: true };
}

function pickByScript(scriptInfo, hi, hing, en) {
  if (scriptInfo.langKey === 'en') return en;
  if (scriptInfo.isDeva || scriptInfo.langKey === 'hi') return hi;
  return hing;
}

function extractChoicesFromQuestion(questionText, scriptInfo) {
  const qClean = String(questionText || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();
  if (!qClean) return [];

  // 1. Parenthetical example list: (जैसे टी-जोन, ठुड्डी या गाल) / (e.g. forehead, cheeks, or chin)
  const parenMatch = qClean.match(
    /\((?:जैसे|उदा\.?|उदाहरण|e\.g\.|such as|like|jaise)\s*[:\-]?\s*([^)]+)\)/i
  );
  if (parenMatch) {
    const opts = parenMatch[1]
      .split(/\s*(?:,|\/|या फिर|या|अथवा|और|or|and)\s*/i)
      .map(cleanQuickOption)
      .filter((o) => o.length >= 2 && o.length <= 32);
    if (opts.length >= 2) return opts.slice(0, 4);
  }

  // 2. Explicit A-or-B differential question ("क्या ये X हैं या (फिर) Y हैं?")
  const compMatch = qClean.match(
    /(?:क्या\s+(?:यह|ये|वह|आपको|इसमें|दर्द|खांसी|दाने)\s+|kya\s+(?:yeh|ye|aapko|dard|khansi|daane)\s+|is\s+(?:it|this|the\s+\w+)\s+|are\s+(?:they|these|the\s+\w+)\s+)?(.{4,75}?)\s+(?:हैं|है|होती\s*है|होता\s*है|hai|hain|hota\s*hai|hoti\s*hai)?\s+(?:या फिर|या|अथवा|or)\s+(.{4,75}?)(?:\s*(?:हैं|है|होती\s*है|होता\s*है|hai|hain|[?।]|$))/i
  );
  if (compMatch) {
    const stripLead = (s) =>
      s
        .replace(/\([^)]*\)/g, '')
        .replace(
          /^(?:(?:क्या|kya)\s+)?(?:यह|ये|वह|आपको|इनमें|इसमें|पहले|फिर|कोई\s+अन्य|अन्य|yeh|ye|aapko|is it|are they|do you have|are there|does it)\s+/i,
          ''
        )
        .replace(/^(?:यह|ये|दाने|लक्षण|तकलीफ|दर्द|खांसी|बुखार|चकत्ते|daane|lakshan|takleef)\s+/i, '')
        .trim();
    const leftOpt = cleanQuickOption(stripLead(compMatch[1]));
    const rightOpt = cleanQuickOption(stripLead(compMatch[2]));
    const badTokens = new Set(['कोई', 'अन्य', 'नहीं', 'other', 'none', 'something else', 'nothing']);
    if (
      leftOpt &&
      rightOpt &&
      leftOpt.toLowerCase() !== rightOpt.toLowerCase() &&
      !badTokens.has(leftOpt.toLowerCase()) &&
      !badTokens.has(rightOpt.toLowerCase()) &&
      leftOpt.split(/\s+/).length <= 7 &&
      rightOpt.split(/\s+/).length <= 7
    ) {
      const bothLabel = scriptInfo.isDeva
        ? 'दोनों / हल्का लक्षण'
        : scriptInfo.langKey === 'en'
          ? 'Both / Mild'
          : 'Dono / thoda mix';
      return [leftOpt, rightOpt, bothLabel];
    }
  }

  return [];
}

export function deriveContextualQuickReplies(lastBotMessage, uiLang = 'hi', detectedLanguage = '') {
  if (!lastBotMessage) return [];
  const serverReplies =
    Array.isArray(lastBotMessage.quick_replies) && lastBotMessage.quick_replies.length > 0
      ? lastBotMessage.quick_replies
      : Array.isArray(lastBotMessage.visionAnalysis?.quick_replies) && lastBotMessage.visionAnalysis.quick_replies.length > 0
        ? lastBotMessage.visionAnalysis.quick_replies
        : null;

  if (serverReplies && lastBotMessage.conversation_mode && lastBotMessage.conversation_mode !== 'CLINICAL') {
    return serverReplies.filter(item => typeof item === 'string' && item.trim()).slice(0, 4);
  }
  if (serverReplies) {
    return serverReplies.map(cleanQuickOption).filter(Boolean).slice(0, 4);
  }

  if (lastBotMessage.conversation_mode && lastBotMessage.conversation_mode !== 'CLINICAL') return [];
  const text = String(lastBotMessage.text || '');
  if (!text.trim()) return [];

  const scriptInfo = detectQuestionScript(text, uiLang, detectedLanguage);
  const sentences = text
    .split(/(?<=[?।.!])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const questionSentences = sentences.filter(
    (s) =>
      s.includes('?') ||
      /\b(what|when|where|which|how|do you|are you|is there|have you)\b|(?:क्या|कहाँ|कब|कितने|किन|किस|कैसे|कतगा)/i.test(s)
  );
  const focusQ = questionSentences.length > 0 ? questionSentences[questionSentences.length - 1] : sentences[sentences.length - 1] || text;
  const low = focusQ.toLowerCase();
  const fullLow = text.toLowerCase();

  // 1. Choices directly extracted from the chatbot's question phrasing
  const extracted = extractChoicesFromQuestion(focusQ, scriptInfo);
  if (extracted.length >= 2) return extracted;

  // 2. Semantic intent matching in Hindi Devanagari, Hinglish, Garhwali, and English
  if (/(?:कितने दिन|कब से|कितना समय|कितनी देर|कतगा दिन|kitne din|kab se|katga|how many days|how long|since when|duration)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['आज सुबह से', '2–3 दिन से', '1 हफ़्ते से ज़्यादा'],
      ['Aaj subah se', '2-3 din se', '1 hafte se zyada'],
      ['Since today', '2–3 days', 'Over a week']
    );
  }

  if (/(?:क्रीम|दवाई लगाई|कोई दवा|दवा ली|तेल|इलाज|मलहम|cream|ointment|medicine|medication|applied|tried any|taken anything)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['कोई दवा/क्रीम नहीं लगाई', 'घरेलू उपाय किया है', 'हाँ, दवा/क्रीम ली है'],
      ['Koi dawa/cream nahi lagayi', 'Gharelu upay kiya hai', 'Haan, dawa/cream li hai'],
      ['No medicine/cream yet', 'Tried home remedy', 'Used cream/medicine']
    );
  }

  if (/(?:एलर्जी|शुगर|डायबिटी|मधुमेह|बीपी|रक्तचाप|गर्भवती|गर्भ|पुरानी बीमारी|blood pressure|\bbp\b|sugar|diabetes|allergy|allergies|pregnan|comorbid|medical condition)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['कोई पुरानी बीमारी नहीं', 'हाँ, एलर्जी / एसिडिटी है', 'हाँ, BP या शुगर है'],
      ['Koi purani bimari nahi', 'Haan, allergy / acidity hai', 'Haan, BP ya sugar hai'],
      ['No chronic conditions', 'Yes, allergy / acidity', 'Yes, High BP or Diabetes']
    );
  }

  if (/(?:किन हिस्सों|किस हिस्से|कहाँ|किस जगह|किस तरफ|टी-जोन|गाल|ठुड्डी|where|which area|which part|location|t-zone)/i.test(low)) {
    if (/(?:चेहरे|चेहरा|face|facial|दाने|पिंपल|acne)/i.test(fullLow)) {
      return pickByScript(
        scriptInfo,
        ['टी-जोन (माथा व नाक)', 'गालों पर ज़्यादा', 'ठुड्डी व पूरे चेहरे पर'],
        ['T-zone (maatha/naak)', 'Gaalo par zyada', 'Thuddi / poore chehre par'],
        ['T-zone (forehead/nose)', 'Mainly on cheeks', 'Chin & full face']
      );
    }
    return pickByScript(
      scriptInfo,
      ['एक ही जगह सीमित है', 'थोड़ा फैल रहा है', 'दोनों तरफ महसूस होता है'],
      ['Ek hi jagah par hai', 'Thoda fail raha hai', 'Dono taraf hai'],
      ['Localized to one spot', 'Spreading slightly', 'On both sides']
    );
  }

  if (/(?:कट|घाव|चोट|खून|गहरा|रक्त|कैसे लगा|साफ़|जंग|cut|wound|injury|bleed|deep|rusty)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['हल्का ऊपरी कट है', 'खून रुक गया है', 'थोड़ा गहरा व दर्द है', 'साफ़ वस्तु से कटा'],
      ['Halka upari cut hai', 'Khoon ruk gaya hai', 'Thoda gehra aur dard hai', 'Saaf cheez se kata'],
      ['Minor surface cut', 'Bleeding has stopped', 'Slightly deep & sore', 'Clean object cut']
    );
  }

  if (/(?:सूखी|बलगम|कफ|खराश|खांसी|गले|khansi|cough|phlegm|sputum|throat)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['सूखी खांसी है', 'बलगम वाली खांसी', 'गले में खराश/जलन', 'रात में ज़्यादा खांसी'],
      ['Sookhi khansi hai', 'Balgam wali khansi', 'Gale me kharash hai', 'Raat me zyada'],
      ['Dry cough', 'Productive with phlegm', 'Scratchy/sore throat', 'Worse at night']
    );
  }

  if (/(?:दाने|पिंपल|मुंहासे|खुजली|जलन|पस|चकत्ते|बढ़|फैल|acne|pimple|rash|itch|spreading)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['खुजली और जलन है', 'छूने पर दर्द होता है', 'धीरे-धीरे बढ़ रहे हैं', 'दर्द/खुजली नहीं है'],
      ['Khujli aur jalan hai', 'Chhoone par dard hai', 'Dheere badh rahe hain', 'Dard/khujli nahi hai'],
      ['Itchy and irritated', 'Painful to touch', 'Slowly increasing', 'No pain or itching']
    );
  }

  if (/(?:पेट|एसिडिटी|खट्टी डकार|गैस|खाने|भोजन|दस्त|मल|stomach|acidity|gas|bloating|meal|stool|diarrhea)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['खाने के बाद जलन/गैस', 'खाली पेट ज़्यादा दर्द', 'खट्टी डकार व भारीपन', 'पतले दस्त / मरोड़'],
      ['Khane ke baad jalan', 'Khali pet zyada dard', 'Khatti dakar / bharipan', 'Loose motion / marod'],
      ['Burning after meals', 'Worse on empty stomach', 'Sour belching / bloating', 'Loose stools / cramps']
    );
  }

  if (/(?:बुखार|ठंड|कंपकंपी|कमज़ोरी|उल्टी|चक्कर|associated|bukhar|fever|chills|weakness|nausea|vomit)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['हल्का बुखार व थकान', 'ठंड लगकर बुखार', 'बदन दर्द / कमज़ोरी', 'नहीं, अन्य लक्षण नहीं'],
      ['Halka bukhar / thakan', 'Thand lagkar bukhar', 'Badan dard / kamzori', 'Nahi, aur lakshan nahi'],
      ['Mild fever & fatigue', 'Fever with chills', 'Body ache / weakness', 'No other symptoms']
    );
  }

  if (/(?:दर्द|लगातार|तेज़|हल्का|रुक-रुक|सुबह|अकड़न|pain|continuous|severity|stiff|throbbing)/i.test(low)) {
    return pickByScript(
      scriptInfo,
      ['हल्का व कभी-कभी', 'मध्यम, रोज़ाना', 'लगातार व तेज़ दर्द'],
      ['Halka aur kabhi-kabhi', 'Madhyam, rozana', 'Lagatar aur tez dard'],
      ['Mild & intermittent', 'Moderate pain', 'Continuous / strong pain']
    );
  }

  return pickByScript(
    scriptInfo,
    ['हाँ, ऐसा है', 'नहीं, ऐसा नहीं है', 'थोड़ा बहुत / साफ़ नहीं'],
    ['Haan, aisa hai', 'Nahi, aisa nahi hai', 'Thoda bahut / confirm nahi'],
    ['Yes, that applies', 'No, not really', 'Mild / Not sure']
  );
}
