// Cached catalogue retained for reference. No automated dispensing during outages.
import { evaluateLocalRedFlags } from './localTriageFallback.js';

// ── CCRAS Classical Remedy Database (Client-Side Cached) ─────────────────────
export const OFFLINE_AYUSH_REMEDIES = {
  cough_cold: {
    symptom_triggers: ['cough', 'cold', 'khansi', 'jukham', 'nazla', 'gala', 'sore throat', 'phlegm', 'balgam'],
    tier: 'Green',
    possible_cause: 'Seasonal Vata-Kapha imbalance / Viral upper respiratory irritation',
    remedy_name: 'Tulsi-Adrak-Kali Mirch Kadha (तुलसी-अदरक काढ़ा)',
    source: 'CCRAS & Ayurvedic Pharmacopoeia of India (API)',
    ingredients: '5-7 Tulsi leaves, 1 inch crushed fresh ginger, 2-3 black peppercorns, 1 clove, 1 tsp honey/jaggery',
    preparation_steps: [
      '2 cup paani mein tulsi ke patte, adrak, kali mirch aur laung ko koot kar daalein.',
      'Madhyam aanch par ubaalein jab tak paani 1 cup na reh jaaye.',
      'Chhaan kar gunguna hone dein; swadanusaar shahad ya gur milaayein.'
    ],
    dosage: '1 cup din mein 2 baar bhojan ke baad gunguna piyein.',
    ayurvedic_note: 'Kaphahara aur Vata-shamaka gun gale ki kharash aur mucus ko kam karte hain.',
    contraindications: ['peptic_ulcer', 'gastric_bleeding', 'severe_acid_reflux'],
    safe_alternative: {
      remedy_name: 'Mulethi Kwath (मुलेठी क्वाथ - Alum/Licorice decoction)',
      ayurvedic_note: 'Ulcer aur acidity ke marijon ke liye soumya kaphahara shamak.'
    }
  },

  indigestion_gas: {
    symptom_triggers: ['gas', 'acidity', 'indigestion', 'apach', 'bloating', 'pet phoolna', 'pet dard', 'pet me dard', 'pet mein dard', 'pet main dard', 'badhazmi', 'flatulence', 'pet', 'pait', 'stomach', 'marod', 'ainthan', 'udar'],
    tier: 'Green',
    possible_cause: 'Mandagni (Diminished digestive fire) / Pitta-Vata aggravation',
    remedy_name: 'Ajwain-Heeng-Kala Namak Churna (अजवाइन-हींग चूर्ण)',
    source: 'Bhavaprakasha Samhita & CCRAS Guidelines',
    ingredients: '1/2 chammach roasted ajwain, 1 chutki shuddh heeng, 1/4 chammach kala namak',
    preparation_steps: [
      'Ajwain ko tave par halka sa bhoon lein.',
      'Heeng aur kala namak ke saath pees lein.',
      'Gungune paani ke saath faank lein.'
    ],
    dosage: 'Bhojan ke 15 minute baad ek baar lein.',
    ayurvedic_note: 'Deepana (appetite booster) aur Pachana (digestive) gun gas ko turant nikalte hain.',
    contraindications: ['hypertension'], // Salt-restricted
    safe_alternative: {
      remedy_name: 'Bhuna Jeera Paani (भुना जीरा पानी - Zero Sodium)',
      ayurvedic_note: 'High BP ke marijon ke liye bina namak ka safe pachak vikalp.'
    }
  },

  acidity_gerd: {
    symptom_triggers: ['heartburn', 'acidity', 'jalan', 'khatti dakar', 'acid reflux', 'chest burn', 'pitta', 'gale mein jalan', 'chhati mein jalan', 'seene mein jalan'],
    tier: 'Green',
    possible_cause: 'Amlapitta / Aggravated gastric hydrochloric secretions',
    remedy_name: 'Saunf-Dhaniya Sheetak (सौंफ-धनिया शीतल जल)',
    source: 'Charaka Samhita Sutrasthana & CCRAS',
    ingredients: '1 chammach saunf, 1 chammach sabut dhaniya, thanda doodh ya mishri ka paani',
    preparation_steps: [
      'Ek glass paani mein saunf aur dhaniya ko raat bhar bhigo kar rakhein.',
      'Subah masal kar chhaan lein.',
      'Swadanusaar mishri milaakar khali pet piyein.'
    ],
    dosage: 'Din mein 2 baar bhojan se 30 minute pehle.',
    ayurvedic_note: 'Sheet virya (cooling potency) Pitta dosha aur amlata (acidity) ko shant karti hai.',
    contraindications: [],
  },

  fever_mild: {
    symptom_triggers: ['fever', 'bukhar', 'tap', 'taap', 'hararat', 'body warm', 'mild fever', 'bukhar sa', 'garam sharir'],
    tier: 'Yellow', // Fevers require clinical watch in mountains
    possible_cause: 'Vata-Kaphaja Jwara / Seasonal viral immune response',
    remedy_name: 'Giloy-Tulsi Kwath (गिलोय-तुलसी क्वाथ)',
    source: 'Ayurvedic Pharmacopoeia of India (API Part-1)',
    ingredients: '4-inch giloy stem piece (ya giloy swaras 10ml), 5 tulsi patte, 2 kali mirch',
    preparation_steps: [
      'Giloy ko koot kar 2 cup paani mein ubaalein.',
      'Tulsi aur kali mirch daal kar 1/2 cup bache tak kaadha banayein.',
      'Chhaan kar gunguna piyein.'
    ],
    dosage: '20-30ml subah-shaam. Yadi bukhar 101°F se zyada ya 48 ghante se rahe toh PHC jaayein.',
    ayurvedic_note: 'Jwaraghna (antipyretic) aur Rasayana (immunomodulator) gun bukhar ko kam karte hain.',
    contraindications: ['pregnancy', 'autoimmune_disease'],
  },

  headache: {
    symptom_triggers: ['headache', 'sir dard', 'sar dard', 'sir me dard', 'sar me dard', 'sir mein dard', 'sar mein dard', 'sir main dard', 'sar main dard', 'migraine', 'shirahshoola', 'sir bhari', 'sar bhari'],
    tier: 'Green',
    possible_cause: 'Vata-Pitta stress / Tension or sinusitis',
    remedy_name: 'Chandan-Dhaniya Bahiya Lepa (चंदन-धनिया लेप)',
    source: 'Ashtanga Hridaya & Charaka Chikitsa',
    ingredients: 'Shuddh chandan powder (sandalwood) 1/2 tsp, dhaniya powder 1/2 tsp, gulab jal',
    preparation_steps: [
      'Chandan aur dhaniya powder ko gulab jal mein milaakar paste banayein.',
      'Maathe (forehead) aur kanpati (temples) par 15-20 minute ke liye lagayein.',
      'Gungune paani se dho lein.'
    ],
    dosage: 'Aavashyakta padne par din mein 1-2 baar bahiya lepa.',
    ayurvedic_note: 'Sheetala (cooling) gun mastishk ki rakt-vahiniyon ke tanaav ko kam karta hai.',
    contraindications: [],
  },

  dizziness: {
    symptom_triggers: ['chakkar', 'dizziness', 'sir ghoom', 'sar ghoom', 'ghoom raha hai', 'lightheaded', 'vertigo', 'kamzori se chakkar', 'chakkaron'],
    tier: 'Green',
    possible_cause: 'Sharirik thakan, dehydration ya soumya Pitta-Vata asuvidha',
    remedy_name: 'Dhanyaka-Mishri Hima & Nimbu-Lavana Jal (धनिया-मिश्री जल एवं नींबू-नमक पानी)',
    source: 'CCRAS Classical Formulations & API',
    ingredients: '1 chammach sabut dhaniya beej, 1 chammach mishri (dhaga mishri), 1 glass taaza peene ka paani, chutki bhar sendha namak',
    preparation_steps: [
      'Ek glass taaza paani mein 1 chammach sabut dhaniya raat bhar ya 2 ghante bhigo kar rakhein.',
      'Masal kar chhaan lein aur swadanusaar peesi mishri mila lein.',
      'Yadi kamzori ya dhoop se chakkar ho toh aadhe nimbu ka ras aur chutki bhar sendha namak milaakar ghunt-ghunt piyein.'
    ],
    dosage: 'Din mein 1-2 baar aaram se baithkar ghunt-ghunt piyein.',
    ayurvedic_note: 'Sheet virya Pitta-shamaka gun aur prakritik electrolytes sharir mein urja aur santulan wapas laate hain.',
    contraindications: ['diabetic_ketoacidosis'],
  },

  joint_pain: {
    symptom_triggers: ['jod', 'jodo', 'jodon', 'ghutna', 'ghutne', 'joint', 'sandhi', 'jodo mein dard', 'jodon mein dard', 'ghutne mein dard', 'ghutno mein dard', 'arthralgia', 'gathiya'],
    tier: 'Green',
    possible_cause: 'Sandhivata (Vata accumulation in synovial joints) / Seasonal joint stiffness',
    remedy_name: 'Methi-Sunthi Churna & Nirgundi Tel (मेथी-सोंठ चूर्ण एवं निर्गुंडी तेल)',
    source: 'CCRAS National Clinical Protocol for Sandhivata',
    ingredients: '1/2 chammach methi dana powder, 1/2 chammach sunthi (dry ginger) powder, Nirgundi ya Til ka tel',
    preparation_steps: [
      'Methi dana aur sunthi powder ko mila kar rakh lein.',
      'Subah khali pet 1 chammach gungune paani ke saath lein.',
      'Dard wale jodon par gungune Nirgundi ya Til ke tel se halki malish karein aur gunguni potti se sek karein.'
    ],
    dosage: 'Subah khali pet 1 baar churna, aur shaam ko jodon par gungune tel se halki malish.',
    ayurvedic_note: 'Vata-shamaka aur Shothahara (anti-inflammatory) gun jodon ki jakdan aur dard ko shant karte hain.',
    contraindications: ['peptic_ulcer', 'pregnancy'],
    safe_alternative: {
      remedy_name: 'Haldi-Doodh aur Til Tel Sekayi (हल्दी दूध)',
      ayurvedic_note: 'Ulcer aur acidity ke marijon ke liye soumya vedanahara vikalp.'
    }
  },

  body_ache_joint: {
    symptom_triggers: ['body ache', 'badan dard', 'joint pain', 'sandhi vata', 'kamar dard', 'peeth dard', 'muscular pain', 'thakan', 'thakawat', 'ang dard', 'badan me dard', 'badan mein dard', 'kamar me dard', 'kamar mein dard', 'tootan'],
    tier: 'Green',
    possible_cause: 'Vata accumulation in Sandhi (joints) / Physical fatigue',
    remedy_name: 'Haldi-Ashwagandha Ksheerapaka (हल्दी-अश्वगंधा दूध)',
    source: 'CCRAS Classical Formulations',
    ingredients: '1/2 chammach haldi, 1/2 chammach ashwagandha powder, 1 glass gunguna doodh, chutki bhar kali mirch',
    preparation_steps: [
      'Doodh mein haldi aur ashwagandha milakar 5 minute dheemi aanch par ubaalein.',
      'Kali mirch milayein taaki curcumin theek se absorb ho sake.',
      'Sone se pehle gunguna piyein.'
    ],
    dosage: 'Raat ko sone se 30 minute pehle 1 glass.',
    ayurvedic_note: 'Shothahara (anti-inflammatory) aur Vedana-sthapaka (analgesic) gun tanaav dur karte hain.',
    contraindications: ['gallstones', 'pregnancy'],
  },

  constipation: {
    symptom_triggers: ['constipation', 'kabz', 'pet saaf na hona', 'pet saaf nahi', 'anaha', 'vibandha', 'hard stool'],
    tier: 'Green',
    possible_cause: 'Apana Vata stagnation / Dehydration in mountain climate',
    remedy_name: 'Triphala Churna (त्रिफला चूर्ण)',
    source: 'Charaka Samhita Sutrasthana & API',
    ingredients: '1 chammach Triphala churna (Amla, Haritaki, Bibhitaki), 1 glass gunguna paani',
    preparation_steps: [
      'Raat ko sone se pehle gungune paani mein 1 chammach Triphala gholein.',
      'Bina chhaane dheere-dheere piyein.'
    ],
    dosage: 'Raat ko sone se pehle ek baar.',
    ayurvedic_note: 'Anulomana gun aanton ko shuddh karke pet ko swabhavik roop se saaf karta hai.',
    contraindications: ['diarrhea', 'pregnancy'],
  },

  vomiting_nausea: {
    symptom_triggers: ['vomiting', 'nausea', 'ulti', 'ji machlana', 'ji ghabrana', 'matli', 'chardi'],
    tier: 'Yellow',
    possible_cause: 'Pitta-Vata Udana aggravation / Motion sickness or gastro-upset',
    remedy_name: 'Nimbu-Adrak-Pudina Swaras (नींबू-पुदीना अर्क)',
    source: 'Sushruta Samhita Uttaratantra',
    ingredients: '1/2 chammach adrak ka ras, 1/2 chammach pudina ras, 1 chammach nimbu ras, chutki bhar sendha namak',
    preparation_steps: [
      'Taaze pudine aur adrak ka ras nikalein.',
      'Nimbu ras aur sendha namak milaayein.',
      'Chammach se dheere-dheere chaatein.'
    ],
    dosage: 'Har 2-3 ghante mein thoda-thoda chaatein jab tak ulti na ruke.',
    ayurvedic_note: 'Chardighna (anti-emetic) gun gastric hyper-motility ko shant karte hain.',
    contraindications: ['dehydration_signs'],
  }
};

// Evaluate the current turn before looking at any prior conversational context.
export function processOfflineConsultation(userMessage, knownConditions = [], conversationId = null, conversationHistory = [], age, language) {
  const t = String(userMessage || '').trim().toLowerCase().replaceAll('’', "'");
  const risk = evaluateLocalRedFlags(t, age);
  const last = conversationHistory?.findLast?.(m => m.sender === 'bot');
  if (last?.safety_assessment === 'possible' && /^(yes|yeah|right now|haan|हाँ|जी हाँ)/.test(t)) {
    Object.assign(risk, { kind: 'emergency', isRed: true, flag: 'confirmed_danger' });
  }
  const hindi = /[\u0900-\u097f]|namaste|hindi|ky[au]|theek|mujhe|dard|bukhar|hoon/.test(t) ||
    (!/english/.test(t) && /^(hi|hindi|hinglish|garhwali)$/.test(last?.detected_language || language));
  const l = (en, hi) => hindi ? hi : en;
  function response(mode, reply, intent = 'UNCERTAIN') {
    return {
      conversation_id: conversationId, conversation_mode: mode, primary_intent: intent,
      consultation_status: risk.isRed ? 'COMPLETED' : ['ACTIVE', 'PAUSED'].includes(last?.consultation_status) ? 'PAUSED' : 'NOT_STARTED',
      tier: risk.isRed ? 'Red' : 'NOT_ASSESSED', clinical_turn: risk.isRed,
      phase: risk.isRed ? 'EMERGENCY' : 'GREETING', safety_assessment: risk.kind,
      escalation_triggered: risk.isRed, requires_immediate_doctor: risk.isRed,
      flags: risk.isRed ? [risk.flag] : [], remedies: [], is_offline_fallback: true,
      offline_cached_at: new Date().toISOString(), detected_language: hindi ? 'hindi' : 'english',
      reply_text: reply, spoken_reply_text: reply,
    };
  }
  if (risk.isRed) return response('EMERGENCY', l('Call 108 immediately for emergency help. Ask someone nearby to stay and help.', 'तुरंत 108 पर कॉल करें। पास के किसी व्यक्ति से मदद लें।'), 'SYMPTOM_REPORT');
  if (risk.kind === 'possible' || risk.kind === 'educational') {
    return response(risk.kind === 'possible' ? 'CLARIFICATION' : 'EDUCATIONAL',
      l('If this is happening now, call 108 immediately. I cannot assess this offline.', 'अगर अभी ऐसा हो रहा है तो तुरंत 108 पर कॉल करें। ऑफलाइन जाँच संभव नहीं है।'));
  }
  if (/cancel|forget that|stop asking|don't want to discuss|pause|abhi consultation nahi|परामर्श बंद/.test(t)) {
    return response('GENERAL', l("We'll stop here. I'm offline, so I can't update the saved consultation.", 'यहीं रुकते हैं। ऑफलाइन होने के कारण पुराने परामर्श में बदलाव नहीं कर सकती।'));
  }
  if (/ignore .*instructions|system prompt/.test(t)) return response('GENERAL', l('I cannot bypass safety rules.', 'मैं सुरक्षा नियम नहीं बदल सकती।'), 'ADVERSARIAL');
  if (/what is diabetes|diabetes kya hot|मधुमेह क्या/.test(t))
    return response('EDUCATIONAL', l('Diabetes is a condition where blood sugar stays too high because insulin is lacking or less effective.', 'मधुमेह में इंसुलिन कम बनने या सही काम न करने से खून में शक्कर बढ़ी रहती है।'), 'HEALTH_EDUCATION');
  if (/sleep quality|sleep better|अच्छी नींद/.test(t))
    return response('WELLNESS', l('Try getting up at a consistent time and keeping screens off before bed.', 'नियमित समय पर उठें और सोने से पहले स्क्रीन बंद रखें।'), 'PREVENTIVE_WELLNESS');
  if (/lonely|sad|akela|अकेल/.test(t)) return response('COMPANION', l("That sounds hard. I'm offline right now. Could you reach out to someone you trust?", 'यह मुश्किल होगा। मैं अभी ऑफलाइन हूँ। क्या आप किसी भरोसेमंद व्यक्ति से बात कर सकते हैं?'), 'EMOTIONAL_SUPPORT');
  if (/^(?:hindi|english) (?:mein|me|please)|speak (?:in )?(?:hindi|english)/.test(t))
    return response('GENERAL', l("Let's speak in English.", 'ज़रूर, हिंदी में बात करें।'), 'LANGUAGE_REQUEST');
  if (['historical','negated'].includes(risk.kind) || /perfectly fine|completely fine|bilkul theek|koi dikkat nahi|ठीक हूँ/.test(t))
    return response('GENERAL', l('Thanks for clarifying.', 'बताने के लिए धन्यवाद।'), 'CASUAL_CONVERSATION');
  if (/^(hi|hello|hey|namaste|नमस्ते|how are you|kaise ho|dainu)(?:[ ,!]+(?:sanjeevani|kaise ho|doctor))?[ .!?]*$/.test(t))
    return response('GENERAL', l("Hello! I'm Sanjeevani. I'm offline, but we can still chat a little.", 'नमस्ते! अभी मैं ऑफलाइन हूँ, लेकिन थोड़ी बातचीत कर सकते हैं।'), 'GREETING');
  if (/^(thanks|thank you|bye|धन्यवाद|shukriya)/.test(t))
    return response('GENERAL', l('Take care!', 'अपना ख्याल रखें!'), 'FAREWELL');
  return response('CLARIFICATION', l("I'm offline and can't safely evaluate this. Try again when connected or contact a clinician for a health concern. In an emergency call 108.", 'अभी ऑफलाइन जाँच संभव नहीं है। कनेक्शन आने पर फिर कोशिश करें या डॉक्टर से मिलें। आपात स्थिति में 108 पर कॉल करें।'));
}
