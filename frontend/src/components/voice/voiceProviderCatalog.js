export const DEFAULT_SARVAM_MODELS = [
  {
    id: 'bulbul:v3',
    nameHi: 'बुलबुल v3 (अल्ट्रा HD न्यूरल)',
    nameEn: 'Bulbul v3 (Ultra HD Neural)',
    name: 'Bulbul v3',
    descHi: 'नवीनतम हाई-डेफिनिशन न्यूरल वाणी मॉडल — प्राकृतिक व स्पष्ट उच्चारण',
    descEn: 'Latest high-definition neural voice model — natural and crisp pronunciation',
  },
];

export const DEFAULT_SARVAM_SPEAKERS = [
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

export const DEFAULT_SARVAM_SPEAKERS_BY_MODEL = {
  'bulbul:v3': DEFAULT_SARVAM_SPEAKERS,
  'bulbul:v2': DEFAULT_SARVAM_SPEAKERS,
};

export const DEFAULT_BHASHINI_MODELS = [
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

export const DEFAULT_BHASHINI_GENDERS = [
  { id: 'female', nameHi: 'महिला स्वर (Female)', nameEn: 'Female Voice', name: 'Female Voice', sampleHi: 'नमस्ते! यह भाषिणी राष्ट्रीय महिला वाणी मॉडल का पूर्वावलोकन है।', sampleEn: 'Hello! This is a preview of the Bhashini national female voice model.' },
  { id: 'male', nameHi: 'पुरुष स्वर (Male)', nameEn: 'Male Voice', name: 'Male Voice', sampleHi: 'नमस्कार! यह भाषिणी राष्ट्रीय पुरुष वाणी मॉडल का पूर्वावलोकन है।', sampleEn: 'Hello! This is a preview of the Bhashini national male voice model.' },
];

export const getSpeakerName = (spk, isHindi) => {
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

export const getModelLabel = (model, isHindi) => {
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

export const getModelDesc = (model, isHindi) => {
  if (!model) return '';
  if (model.descHi && model.descEn) return isHindi ? model.descHi : model.descEn;
  return model.desc || '';
};

export const getGenderLabel = (g, isHindi) => {
  if (!g) return '';
  if (g.nameHi && g.nameEn) return isHindi ? g.nameHi : g.nameEn;
  if (g.id === 'female' || g === 'female') return isHindi ? 'महिला स्वर' : 'Female Voice';
  if (g.id === 'male' || g === 'male') return isHindi ? 'पुरुष स्वर' : 'Male Voice';
  return g.name || g;
};
