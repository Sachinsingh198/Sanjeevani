import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Sparkles, Wind, Activity, Music, Play, Pause, RotateCcw,
  Volume2, VolumeX, Camera, CameraOff, Flame, Trophy, Clock,
  CheckCircle2, AlertCircle, Heart, Leaf, Shield, Award,
  ChevronRight, RefreshCw, Eye, ArrowRight, Sun, Moon, Mountain,
  Droplet, Coffee, Compass, Check, Sliders, Bell, ArrowLeft
} from 'lucide-react';
import {
  YOGA_ASANAS, evaluatePosture, drawSkeletonOnCanvas, detectPoseFromVideo, resetPoseSmoothing
} from '../lib/poseDetection';
import { speakText } from '../api/voiceClient';
import { initPoseLandmarker } from '../lib/mediapipePoseClient';
import {
  playSingingBowl, playTempleBell, playMeditationChime, playWaterDrop, playHapticPulse,
  ambientSoundscape, speakCue, stopCue
} from '../lib/audioSynthesizer';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {
  getLocalDateKey,
  getTimeSlotInfo,
  loadDailyWellnessState,
  rolloverDailyState,
  syncDailyStateFromServer,
  recordDailyWellnessAction,
  WELLNESS_UPDATED_EVENT,
} from '../lib/dailyWellnessStore';
import MountainRidge from '../components/MountainRidge';
import { WellnessReminderStrip } from '../components/NotificationCenter';
import PageVoiceGuide from '../components/PageVoiceGuide';
import BackButton from '../components/BackButton';
import VideoGuidePlayer from '../components/VideoGuidePlayer';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import toast from 'react-hot-toast';

// ── PRANAYAMA PRESETS ────────────────────────────────────────────────────────
const PRANAYAMA_PATTERNS = [
  {
    id: 'anulom-vilom',
    name: 'Anulom Vilom (Nadi Shodhana)',
    hindiName: 'अनुलोम-विलोम प्राणायाम',
    description: 'Balances nervous system hemispheres, purifies subtle energy nadis, and clears mental fog.',
    inhaleSec: 4,
    holdInSec: 4,
    exhaleSec: 4,
    holdOutSec: 2,
    benefits: 'Calms anxiety, steadies heartbeat, relieves altitude headaches.',
    audioIntro: 'Anulom Vilom sharir aur mastishk ko shant karne ke liye sabse uttam pranayama hai.',
  },
  {
    id: 'box-breathing',
    name: 'Box Breathing',
    hindiName: 'समवृत्ति प्राणायाम',
    description: 'Equal 4-part rhythmic breath used by yogis to enter a state of deep calm under stress.',
    inhaleSec: 4,
    holdInSec: 4,
    exhaleSec: 4,
    holdOutSec: 4,
    benefits: 'Resets the autonomic nervous system and relieves sharp emotional panic.',
    audioIntro: 'Samavritti pranayama tanaav ko turant door karta hai.',
  },
  {
    id: 'bhramari',
    name: 'Bhramari (Humming Bee Breath)',
    hindiName: 'भ्रामरी प्राणायाम',
    description: 'Gentle humming sound like a bee on exhale produces nitric oxide, soothing the brain immediately.',
    inhaleSec: 4,
    holdInSec: 2,
    exhaleSec: 7,
    holdOutSec: 1,
    benefits: 'Instant release of cerebral tension, high blood pressure, and sleeplessness.',
    audioIntro: 'Bhramari me saans chhodte samay bhawre jaisi gungunahat karein.',
  },
  {
    id: 'relax-478',
    name: '4-7-8 Deep Sleep Breathing',
    hindiName: '4-7-8 सुखद निद्रा श्वास',
    description: 'Scientifically proven sedative breath pattern to calm runaway thoughts and drift into peaceful sleep.',
    inhaleSec: 4,
    holdInSec: 7,
    exhaleSec: 8,
    holdOutSec: 1,
    benefits: 'Natural tranquilizer for anxious thoughts and insomnia.',
    audioIntro: 'Chaar saat aath vidhi gehri sukhad neend ke liye anukool hai.',
  },
  {
    id: 'sahaj',
    name: 'Sahaj Dhyan',
    hindiName: 'सहज ध्यान',
    description: 'Gentle, natural wave of breath that requires no force. Perfect for beginners and elderly folks.',
    inhaleSec: 5,
    holdInSec: 0,
    exhaleSec: 5,
    holdOutSec: 0,
    benefits: 'Deep physical relaxation without breath retention effort.',
    audioIntro: 'Sahaj dhyan bina kisi dabav ke prakritik saans lene ka saral abhyas hai.',
  },
];

// ── TRI-DOSHA QUESTIONS ──────────────────────────────────────────────────────
const DOSHA_QUESTIONS = [
  {
    id: 'energy',
    questionEn: 'How does your daily physical energy feel?',
    questionHi: 'आपकी शारीरिक ऊर्जा सामान्यतः कैसी रहती है?',
    options: [
      { labelEn: 'Fast, variable, gets tired quickly', labelHi: 'चंचल, जल्दी थकने वाली', dosha: 'vata' },
      { labelEn: 'Intense, strong, goal-oriented', labelHi: 'तीव्र, केंद्रित और उत्साही', dosha: 'pitta' },
      { labelEn: 'Calm, steady, slow to start', labelHi: 'धीमी, स्थिर और टिकाऊ', dosha: 'kapha' },
    ],
  },
  {
    id: 'digestion',
    questionEn: 'How is your appetite & digestion?',
    questionHi: 'आपकी भूख और पाचन क्रिया कैसी है?',
    options: [
      { labelEn: 'Irregular, prone to gas or bloating', labelHi: 'अनियमित, गैस की समस्या', dosha: 'vata' },
      { labelEn: 'Strong, irritable if meals delayed', labelHi: 'तीव्र भूख, पित्त या एसिडिटी', dosha: 'pitta' },
      { labelEn: 'Slow, feels heavy after food', labelHi: 'धीमी, भोजन के बाद भारीपन', dosha: 'kapha' },
    ],
  },
  {
    id: 'mind',
    questionEn: 'How is your mind & sleep rhythm?',
    questionHi: 'मन की स्थिति और नींद कैसी रहती है?',
    options: [
      { labelEn: 'Overthinking, light and broken sleep', labelHi: 'अधिक सोचना, कच्ची नींद', dosha: 'vata' },
      { labelEn: 'Sharp mind, intense and vivid dreams', labelHi: 'सक्रिय बुद्धि, गहरी पर छोटी नींद', dosha: 'pitta' },
      { labelEn: 'Peaceful, heavy, loves long sleep', labelHi: 'गहरी नींद, उठने में भारीपन', dosha: 'kapha' },
    ],
  },
  {
    id: 'climate',
    questionEn: 'What mountain weather suits your body best?',
    questionHi: 'आपको कैसा मौसम सबसे अनुकूल लगता है?',
    options: [
      { labelEn: 'Craves warmth & sun, sensitive to cold wind', labelHi: 'धूप व गर्माहट पसंद, ठंडी हवा से परेशानी', dosha: 'vata' },
      { labelEn: 'Craves cool breeze, easily feels overheated', labelHi: 'ठंडी हवा व छांव पसंद, जल्दी गर्मी लगना', dosha: 'pitta' },
      { labelEn: 'Craves dry warmth, dislikes damp chilly fog', labelHi: 'सूखा व गर्म मौसम पसंद, कोहरे से असुविधा', dosha: 'kapha' },
    ],
  },
];

// ── HIMALAYAN MARMA POINTS ───────────────────────────────────────────────────
const MARMA_POINTS = [
  {
    id: 'adhipati',
    name: 'Adhipati Marma',
    nameHi: 'अधिपति मर्म',
    location: 'Crown of Head',
    locationHi: 'सिर का शीर्ष',
    category: 'Cerebral Calm & Insomnia',
    categoryHi: 'मानसिक शांति व अनिद्रा निवारण',
    instruction: 'Place your palm on the crown. Apply gentle circular pressure with your middle three fingers.',
    instructionHi: 'हथेली को सिर के शीर्ष पर रखें। बीच की तीन उंगलियों से हल्के गोलाकार दबाव दें।',
    benefits: 'Calms sensory overload, relieves mountain headaches, and induces deep alpha brainwave stillness.',
    benefitsHi: 'सिरदर्द और मानसिक तनाव को दूर कर शांति प्रदान करता है।',
    idealHoldSec: 30,
  },
  {
    id: 'kshipra',
    name: 'Kshipra Marma',
    nameHi: 'क्षिप्र मर्म',
    location: 'Hand Web',
    locationHi: 'अंगूठे व तर्जनी के मध्य',
    category: 'Rapid Tension & Joint Relief',
    categoryHi: 'तनाव व जोड़ों का दर्द निवारण',
    instruction: 'Pinch the webbing between thumb and index finger firmly with the opposite thumb.',
    instructionHi: 'अंगूठे और तर्जनी के बीच के भाग को दूसरे हाथ के अंगूठे से दृढ़ता से दबाएं।',
    benefits: 'Releases shoulder tension, reduces altitude nausea, and relieves acute neck stiffness.',
    benefitsHi: 'कंधों और गर्दन की जकड़न दूर करता है और ऊंचाई पर होने वाली मतली घटाता है।',
    idealHoldSec: 30,
  },
  {
    id: 'hridaya',
    name: 'Hridaya Marma',
    nameHi: 'हृदय मर्म',
    location: 'Center of Sternum',
    locationHi: 'छाती का केंद्र',
    category: 'Emotional Courage & Anahata',
    categoryHi: 'धैर्य व अनाहत चक्र शांति',
    instruction: 'Place right palm flat over sternum center. Breathe deeply and tap or apply gentle warmth.',
    instructionHi: 'दाहिनी हथेली छाती के मध्य पर रखें। गहरी सांस लें और हल्का स्पर्श या गर्माहट दें।',
    benefits: 'Steadies palpitations, dispels grief and loneliness, and opens respiratory breath capacity.',
    benefitsHi: 'घबराहट व दिल की धड़कन संतुलित करता है और श्वसन क्षमता बढ़ाता है।',
    idealHoldSec: 30,
  },
  {
    id: 'nabhi',
    name: 'Nabhi Marma',
    nameHi: 'नाभि मर्म',
    location: 'Navel Center',
    locationHi: 'नाभि केंद्र',
    category: 'Digestive Fire (Samana Vayu)',
    categoryHi: 'पाचन अग्नि व समान वायु',
    instruction: 'Lie down gently. Place fingertips around the navel and apply soft rhythmic pulsing.',
    instructionHi: 'पीठ के बल लेटें। नाभि के चारों ओर उंगलियां रखें और हल्का लयबद्ध दबाव दें।',
    benefits: 'Kindles metabolic agni, reduces stomach cramping, and anchors scattered vitality.',
    benefitsHi: 'पाचन अग्नि तेज करता है, पेट दर्द घटाता है और ऊर्जा को संतुलित करता है।',
    idealHoldSec: 30,
  },
  {
    id: 'janu',
    name: 'Janu Marma',
    nameHi: 'जानु मर्म',
    location: 'Knee Joint Crease',
    locationHi: 'घुटने का जोड़',
    category: 'Mountain Trail Mobility',
    categoryHi: 'पहाड़ी चढ़ाई गतिशीलता',
    instruction: 'Cup both palms over the kneecap while seated. Massage clockwise with warm gentle pressure.',
    instructionHi: 'बैठकर दोनों हथेलियों से घुटने को ढकें। दक्षिणावर्त हल्के दबाव से मालिश करें।',
    benefits: 'Essential for Pahadi villagers climbing steep terraced slopes; lubricates synovial fluid.',
    benefitsHi: 'सीधी चढ़ाई चढ़ने में घुटनों के जोड़ों को चिकनाई और शक्ति प्रदान करता है।',
    idealHoldSec: 30,
  },
];

// ── ALPINE HERBARIUM & TEAS ──────────────────────────────────────────────────
const HIMALAYAN_HERBS = [
  {
    id: 'tulsi',
    name: 'Himalayan Krishna Tulsi',
    nameHi: 'कृष्ण तुलसी',
    botanical: 'Ocimum sanctum',
    icon: '🌿',
    benefit: 'Powerful adaptogen that lowers cortisol and shields against altitude lung irritation.',
    benefitHi: 'रोग-प्रतिरोधक क्षमता बढ़ाती है और फेफड़ों को सर्दी से बचाती है।',
    tag: 'Immunity & Breath',
    tagHi: 'प्रतिरोधक व श्वसन',
    flavor: 'Peppery, warm, sacred herbal note',
    recipe: 'Boil 5-6 fresh leaves with crushed ginger and honey for 3 minutes.',
    recipeHi: '5-6 ताजी पत्तियां अदरक और शहद के साथ 3 मिनट तक उबालें।',
    hindiSpoken: 'Krishna Tulsi: Pahaadi sardi, kaph aur gala kharab hone par sabse uttam hai. Paani mein ubaal kar piyein.',
  },
  {
    id: 'buransh',
    name: 'Wild Buransh Petals',
    nameHi: 'जंगली बुरांश पंखुड़ियां',
    botanical: 'Rhododendron arboreum',
    icon: '🌺',
    benefit: 'State flower of Uttarakhand. Rich in flavonoids, supports heart health and reduces inflammation.',
    benefitHi: 'उत्तराखंड का राज्य फूल। हृदय को शक्ति देता है और सूजन कम करता है।',
    tag: 'Heart & Vitality',
    tagHi: 'हृदय व जीवनी शक्ति',
    flavor: 'Tangy, floral, refreshing nectar note',
    recipe: 'Steep dried crimson petals in hot mountain spring water with a hint of rock sugar.',
    recipeHi: 'सूखी लाल पंखुड़ियों को गर्म पानी और मिश्री के साथ उबालें।',
    hindiSpoken: 'Buransh Phool: Uttarakhand ka rajya phool. Yeh dil ko taazgi aur takat deta hai aur jalan shaant karta hai.',
  },
  {
    id: 'giloy',
    name: 'Pahadi Giloy',
    nameHi: 'पहाड़ी गिलोय',
    botanical: 'Tinospora cordifolia',
    icon: '🌱',
    benefit: 'The divine nectar vine. Cleanses deep metabolic toxins and strengthens systemic immunity.',
    benefitHi: 'दिव्य अमृत बेल। शरीर से विषैले तत्व बाहर कर रोग-प्रतिरोधक क्षमता बढ़ाती है।',
    tag: 'Immunity Shield',
    tagHi: 'रोग-प्रतिरोधक ढाल',
    flavor: 'Deeply bitter, purifying earthy tonic',
    recipe: 'Crush a 2-inch stem and boil down until water reduces to half. Drink warm.',
    recipeHi: '2 इंच तने को कूटकर पानी आधा रहने तक उबालें। गुनगुना पिएं।',
    hindiSpoken: 'Pahadi Giloy: Shareer ki rog-pratirodhak kshamta badhati hai aur bukhar mein shanti deti hai.',
  },
  {
    id: 'timur',
    name: 'Chamoli Timur Berry',
    nameHi: 'चमोली तिम्मूर',
    botanical: 'Zanthoxylum armatum',
    icon: '🌶️',
    benefit: 'High-altitude wild prickly ash. Warms peripheral circulation and relieves joint stiffness.',
    benefitHi: 'पर्वतीय जड़ी। शरीर में गर्माहट लाती है और जोड़ों की जकड़न दूर करती है।',
    tag: 'Warmth & Joints',
    tagHi: 'ऊष्मा व जोड़ राहत',
    flavor: 'Citrusy, tingling, invigorating aroma',
    recipe: 'Lightly crush 3-4 seeds into hot black tea during freezing winter mornings.',
    recipeHi: 'कड़ाके की ठंड में 3-4 दाने कूटकर गर्म चाय में डालकर पिएं।',
    hindiSpoken: 'Chamoli Timur: Thand mein shareer ko garmi deta hai aur jodon ke dard mein turant aaram deta hai.',
  },
  {
    id: 'jatamansi',
    name: 'Alpine Jatamansi',
    nameHi: 'हिमालयी जटामांसी',
    botanical: 'Nardostachys jatamansi',
    icon: '🪵',
    benefit: 'Rare Himalayan rhizome. Renowned in Charaka Samhita as the premier natural neural sedative.',
    benefitHi: 'दुर्लभ पर्वतीय औषधि। चरक संहिता के अनुसार मस्तिष्क को शांत कर गहरी नींद लाती है।',
    tag: 'Deep Sleep & Mind',
    tagHi: 'गहरी नींद व मन शांति',
    flavor: 'Woody, earthy, deeply grounded scent',
    recipe: 'Infuse a pinch with warm milk or chamomile 30 minutes before sleep.',
    recipeHi: 'सोने से 30 मिनट पहले एक चुटकी गर्म दूध के साथ लें।',
    hindiSpoken: 'Alpine Jatamansi: Mann ko shaant karti hai aur gehri sukhad neend laane mein madad karti hai.',
  },
];

const TEA_RECIPES = [
  {
    id: 'buransh-tulsi',
    title: 'Buransh-Tulsi Mountain Kadha',
    hindiTitle: 'बुरांश-तुलसी पर्वतीय काढ़ा',
    steepSeconds: 60,
    herbs: ['Wild Buransh', 'Krishna Tulsi', 'Ginger'],
    benefits: 'Antioxidant heart shield, soothes sore throat from cold mountain drafts.',
    spokenGuide: 'Buransh-Tulsi Kadha: Ek cup paani mein Buransh phool aur Tulsi ke patte daalkar ek minute tak ubaalein. Yeh dil aur gale ke liye amrit hai.',
  },
  {
    id: 'timur-chai',
    title: 'Timur Winter Hearth Infusion',
    hindiTitle: 'तिम्मूर उष्णता चाय',
    steepSeconds: 90,
    herbs: ['Chamoli Timur', 'Cinnamon', 'Black Tea'],
    benefits: 'Warms icy feet and fingers, stimulates sluggish morning circulation.',
    spokenGuide: 'Timur Chai: Chamoli Timur ke dane aur dalchini ko garam chai mein daalein. Yeh thandi subah mein shareer ko garmi aur urja deta hai.',
  },
  {
    id: 'jatamansi-shanti',
    title: 'Alpine Nidra Night Brew',
    hindiTitle: 'जटामांसी सुखद निद्रा पेय',
    steepSeconds: 120,
    herbs: ['Jatamansi', 'Cardamom', 'Chamomile'],
    benefits: 'Melts away cerebral tension for deep restorative Himalayan sleep.',
    spokenGuide: 'Jatamansi Nidra Peya: Sone se aadha ghanta pehle jatamansi aur elaichi ko ubaalkar piyein. Isse chinta door hogi aur gehri neend aayegi.',
  },
];

// ── CURATED WELLNESS JOURNEYS ────────────────────────────────────────────────
const WELLNESS_JOURNEYS = [
  {
    id: 'morning-vitality',
    title: 'Himalayan Morning Vitality',
    titleHi: 'प्रातःकालीन ऊर्जा साधना',
    duration: '15 Mins',
    icon: Sun,
    badge: 'Morning Vitality',
    badgeHi: 'सुबह की साधना',
    tag: 'ऊर्जा व प्राण',
    tagEn: 'Vitality & Prana',
    description: 'Awaken your spine, kindle digestive fire, and center your mind for the day ahead in the hills.',
    descriptionHi: 'रीढ़ को सक्रिय करें, पाचन अग्नि प्रज्वलित करें और दिन की शुरुआत शांति से करें।',
    steps: [
      { type: 'pranayama', title: 'Anulom Vilom • 3 Mins', titleHi: 'अनुलोम विलोम • 3 मिनट' },
      { type: 'yoga', title: 'Tadasana Alignment • 4 Mins', titleHi: 'ताड़ासन मुद्रा जांच • 4 मिनट' },
      { type: 'herbs', title: 'Timur Morning Tea Brew', titleHi: 'तिम्मूर हर्बल चाय' },
      { type: 'sound', title: 'Singing Bowl Centering', titleHi: 'कांस्य पात्र नाद' },
    ],
  },
  {
    id: 'joint-relief',
    title: 'Mountain Joint & Back Relief',
    titleHi: 'जोड़ों व कमर का सुख',
    duration: '12 Mins',
    icon: Mountain,
    badge: 'Gentle & Safe',
    badgeHi: 'सुगम व सुरक्षित',
    tag: 'कमर व घुटने',
    tagEn: 'Joints & Back',
    description: 'Special low-impact mobility asanas and warming breathwork designed for rural arthritis & back ache.',
    descriptionHi: 'पहाड़ी चढ़ाई से जोड़ों और कमर के दर्द में राहत देने वाले सुगम आसन व वार्मिंग प्राणायाम।',
    steps: [
      { type: 'marma', title: 'Janu Knee Marma Stimulation', titleHi: 'जानु मर्म उद्दीपन' },
      { type: 'yoga', title: 'Bhadrasana Hip Opening • 5 Mins', titleHi: 'भद्रासन • 5 मिनट' },
      { type: 'pranayama', title: 'Sahaj Flow Breath • 3 Mins', titleHi: 'सहज श्वास • 3 मिनट' },
    ],
  },
  {
    id: 'evening-nidra',
    title: 'Evening Calm & Restful Sleep',
    titleHi: 'संध्या शांति व सुखद निद्रा',
    duration: '14 Mins',
    icon: Moon,
    badge: 'Night Care',
    badgeHi: 'रात्रि विश्राम',
    tag: 'तनाव मुक्ति',
    tagEn: 'Stress Relief',
    description: 'Release physical fatigue from climbing steep village paths and soothe runaway thoughts.',
    descriptionHi: 'दिनभर की शारीरिक थकान दूर करें, मन को शांत करें और सुखद गहरी नींद प्राप्त करें।',
    steps: [
      { type: 'pranayama', title: 'Bhramari Humming Breath • 4 Mins', titleHi: 'भ्रामरी प्राणायाम • 4 मिनट' },
      { type: 'marma', title: 'Adhipati Crown Pressure Point', titleHi: 'अधिपति मर्म बिंदु' },
      { type: 'herbs', title: 'Alpine Nidra Tea Brew', titleHi: 'जटामांसी निद्रा पेय' },
      { type: 'sound', title: 'Alaknanda Stream Soundscape', titleHi: 'अलकनंदा शांत धारा' },
    ],
  },
];

// ── 7 INTERACTIVE SACRED WELLNESS PILLARS (PAGES INSIDE PAGE) ───────────────
const WELLNESS_PILLARS = [
  {
    id: 'pranayama',
    title: 'वैदिक प्राणायाम व ध्यान',
    titleEn: 'Sacred Breathwork & Meditation',
    shortTitle: 'प्राणायाम',
    shortTitleEn: 'Breathwork',
    tag: 'श्वास व ध्यान',
    tagEn: 'Breath & Meditation',
    duration: '5-15 Mins',
    icon: Wind,
    badge: 'सर्वाधिक प्रिय',
    badgeEn: 'Most Loved',
    badgeColor: 'bg-info-bg text-info-text border-info-border',
    description: '5 प्रामाणिक हिमालयी श्वास विधियां: अनुलोम-विलोम, 4-7-8 सुखद निद्रा, भ्रामरी और समवृत्ति प्राणायाम।',
    descriptionEn: '5 authentic Himalayan breathing techniques: Anulom-Vilom, 4-7-8 Deep Sleep, Bhramari, and Box Breathing with audio cues.',
    actionText: 'श्वास अभ्यास करें',
    actionTextEn: 'Start Breathwork',
    speakPrompt: 'Praanaayaam aur dhyaan kaksh: Yahaan saans lene ke pahaadi abhyaas hain jo mann ko turant shaant karte hain.',
  },
  {
    id: 'dosha',
    title: 'त्रि-दोष प्रकृति परीक्षण',
    titleEn: 'Tri-Dosha Assessment',
    shortTitle: 'दोष परीक्षण',
    shortTitleEn: 'Dosha Scan',
    tag: 'आयुर्वेद',
    tagEn: 'Ayurveda',
    duration: '3 Mins',
    icon: Compass,
    badge: 'आत्म-ज्ञान',
    badgeEn: 'Self-Discovery',
    badgeColor: 'bg-tier-green-bg text-tier-green-text border-tier-green-border',
    description: '4 सरल जीवनशैली प्रश्नों से अपनी वात, पित्त और कफ प्रकृति पहचानें और अनुकूल आहार जानें।',
    descriptionEn: 'Discover your unique body constitution (Vata, Pitta, Kapha) through 4 intuitive lifestyle questions with tailored Himalayan dietary advice.',
    actionText: 'दोष परीक्षण करें',
    actionTextEn: 'Scan Dosha',
    speakPrompt: 'Tri-dosha pareekshan: Chaar saral prashnon se jaanein ki aapka shareer Vaat, Pitta ya Kaph prakriti ka hai.',
  },
  {
    id: 'marma',
    title: 'मर्म बिंदु चिकित्सा',
    titleEn: 'Himalayan Marma Points',
    shortTitle: 'मर्म चिकित्सा',
    shortTitleEn: 'Marma Points',
    tag: 'ऊर्जा बिंदु',
    tagEn: 'Acupressure',
    duration: '5 Mins',
    icon: Heart,
    badge: 'त्वरित राहत',
    badgeEn: 'Instant Relief',
    badgeColor: 'bg-tier-red-bg text-tier-red-text border-tier-red-border',
    description: 'सिरदर्द, थकान व जोड़ों के दर्द को दूर करने वाले 5 मुख्य पर्वतीय एक्यूप्रेशर मर्म बिंदु।',
    descriptionEn: '5 vital high-altitude acupressure points (Adhipati crown, Kshipra hand web, Hridaya heart center, Janu knee) with hold timers.',
    actionText: 'मर्म बिंदु देखें',
    actionTextEn: 'Explore Marma',
    speakPrompt: 'Marma bindu chikitsa: Shareer ke mukhya dabaav binduon ko dabaakar sar dard, kamar aur jodon ka dard door karein.',
  },
  {
    id: 'herbs',
    title: 'हिमालयी औषधि व चाय',
    titleEn: 'Alpine Herbalist & Teas',
    shortTitle: 'औषधि व चाय',
    shortTitleEn: 'Herbal Teas',
    tag: 'जड़ी-बूटी',
    tagEn: 'Natural Herbs',
    duration: 'Kitchen Brew',
    icon: Coffee,
    badge: 'पहाड़ी नुस्खे',
    badgeEn: 'Mountain Teas',
    badgeColor: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border',
    description: 'तिम्मूर चाय, बुरांश अमृत रस, तुलसी-अदरक काढ़ा और जटामांसी निद्रा पेय की पारंपरिक विधियां।',
    descriptionEn: 'Timur pepper tea, Buransh heart nectar, Tulsi-Ginger mountain kadha and traditional recipes for altitude vitality.',
    actionText: 'हर्बल चाय बनाएं',
    actionTextEn: 'Brew Teas',
    speakPrompt: 'Pahaadi aushadhi aur chai: Tulsi, adrak, timur aur buransh ka garam kaadha banayein aur uski aawaz mein vidhi sunein.',
  },
  {
    id: 'sound',
    title: 'ध्वनि चिकित्सा व नाद',
    titleEn: 'Sacred Sound Healing',
    shortTitle: 'ध्वनि ध्यान',
    shortTitleEn: 'Soundscapes',
    tag: 'ध्वनि तरंग',
    tagEn: 'Acoustic Waves',
    duration: 'Continuous',
    icon: Bell,
    badge: '136.1Hz Om / 528Hz',
    badgeEn: '136.1Hz Om / 528Hz',
    badgeColor: 'bg-forest-subtle text-forest dark:text-sage border-border-subtle',
    description: 'तिब्बती गायन पात्र, पहाड़ी मंदिर घंटियां, सोल्फेजियो 528Hz और अलकनंदा की शांत ध्वनियां।',
    descriptionEn: 'Tibetan singing bowls, mountain temple bronze bells, Solfeggio 528Hz tone, and pure Alaknanda river stream acoustic noise.',
    actionText: 'ध्वनि ध्यान सुनें',
    actionTextEn: 'Play Soundscapes',
    speakPrompt: 'Dhwani dhyan: Mandir ki ghanti, alaknanda nadi aur kangsya katora ki pavitra dhwani sunein.',
  },
  {
    id: 'yoga',
    title: 'योगाभ्यास व मुद्रा',
    titleEn: 'AI Yoga & Posture Coach',
    shortTitle: 'योगाभ्यास',
    shortTitleEn: 'Yoga AI',
    tag: 'आसन',
    tagEn: 'Asana Practice',
    duration: '10 Mins',
    icon: Trophy,
    badge: 'कैमरा एआई',
    badgeEn: 'Camera AI',
    badgeColor: 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border',
    description: 'ताड़ासन, भद्रासन, वृक्षासन और वीरभद्रासन के लिए रीयल-टाइम कैमरा मुद्रा सुधार और ऑडियो निर्देश।',
    descriptionEn: 'Real-time on-device MediaPipe pose tracking for Tadasana, Bhadrasana, Vrikshasana & Virabhadrasana with auditory cues.',
    actionText: 'योगाभ्यास करें',
    actionTextEn: 'Start Yoga AI',
    speakPrompt: 'Yogabhyas: Camera AI se aasanon ki sahi mudra seekhein aur shareer ko lacheela banayein.',
  },
  {
    id: 'flow',
    title: 'दैनिक स्वास्थ्य दिनचर्या',
    titleEn: 'Curated Wellness Journeys',
    shortTitle: 'दैनिक यात्रा',
    shortTitleEn: 'Daily Flows',
    tag: 'दिनचर्या',
    tagEn: 'Daily Flow',
    duration: '12-15 Mins',
    icon: Sparkles,
    badge: 'सम्पूर्ण यात्रा',
    badgeEn: 'Full Routine',
    badgeColor: 'bg-info-bg text-info-text border-info-border',
    description: 'प्रातः ऊर्जा, जोड़ों का सुख और संध्या निद्रा के लिए प्राणायाम, आसन, चाय और नाद की मिली-जुली यात्रा।',
    descriptionEn: 'Holistic step-by-step journeys: Morning Vitality, Mountain Joint Relief, and Evening Nidra combining breathing, movement, tea, and soundscapes.',
    actionText: 'दैनिक यात्रा चुनें',
    actionTextEn: 'Choose Journey',
    speakPrompt: 'Dainik dincharya yatra: Subah se raat tak ke poorna swasthya abhyaas ek sath karein.',
  },
];

export default function WellnessStudio({ defaultTab = 'hub' }) {
  const { section } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { lang, l, isHindi, toEnglishDigits } = useLanguage();

  const basePath = '/mitra/wellness';

  // Support both /mitra/wellness/:section and query string ?tab=...
  const rawParam = section || searchParams.get('tab') || defaultTab || 'hub';
  const normalizedInitial = rawParam === 'dhyan' ? 'pranayama' : rawParam;
  
  const VALID_TABS = ['hub', 'flow', 'pranayama', 'dosha', 'marma', 'herbs', 'sound', 'yoga'];
  const activeTab = VALID_TABS.includes(normalizedInitial) ? normalizedInitial : 'hub';

  const handleNavigateToPillar = (pillarId) => {
    if (pillarId === 'hub') {
      navigate(basePath);
    } else {
      navigate(`${basePath}/${pillarId}`);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const handleTabChange = handleNavigateToPillar;

  // Instantly scroll to top whenever tab changes to prevent feeling trapped on same scroll offset
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  // Mobile Swipe Gesture Navigation
  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;
    if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      const currentIndex = VALID_TABS.indexOf(activeTab);
      if (deltaX < 0 && currentIndex < VALID_TABS.length - 1) {
        handleNavigateToPillar(VALID_TABS[currentIndex + 1]);
        if (navigator.vibrate) navigator.vibrate(25);
      } else if (deltaX > 0 && currentIndex > 0) {
        handleNavigateToPillar(VALID_TABS[currentIndex - 1]);
        if (navigator.vibrate) navigator.vibrate(25);
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  // ── UNIFIED WELLNESS STATS & HYDRATION (REAL DAILY + DB PERSISTED) ──────────
  const { user } = useAuth();
  const userId = user?.id || null;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const [clockNow, setClockNow] = useState(() => new Date());
  const timeSlotInfo = getTimeSlotInfo(clockNow);

  const [wellnessStats, setWellnessStats] = useState(() => loadDailyWellnessState(userId));
  const wellnessStatsRef = useRef(wellnessStats);
  wellnessStatsRef.current = wellnessStats;

  useEffect(() => {
    let cancelled = false;
    setWellnessStats(loadDailyWellnessState(userId));
    if (userId) {
      syncDailyStateFromServer(userId).then((serverState) => {
        if (!cancelled && serverState) {
          setWellnessStats(serverState);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    const onExternalUpdate = (e) => {
      if (e?.detail && typeof e.detail === 'object') {
        setWellnessStats(rolloverDailyState(e.detail, getLocalDateKey()));
      } else {
        setWellnessStats(loadDailyWellnessState(userIdRef.current));
      }
    };
    window.addEventListener(WELLNESS_UPDATED_EVENT, onExternalUpdate);

    const clockTicker = setInterval(() => {
      const now = new Date();
      setClockNow(now);
      const todayKey = getLocalDateKey(now);
      if (wellnessStatsRef.current?.date && wellnessStatsRef.current.date !== todayKey) {
        const rolled = rolloverDailyState(wellnessStatsRef.current, todayKey);
        setWellnessStats(rolled);
        if (userIdRef.current) {
          syncDailyStateFromServer(userIdRef.current, now).then((synced) => {
            if (synced) setWellnessStats(synced);
          });
        }
      }
    }, 60000);

    return () => {
      window.removeEventListener(WELLNESS_UPDATED_EVENT, onExternalUpdate);
      clearInterval(clockTicker);
    };
  }, []);

  const recordWellnessAction = (actionPayload) => {
    recordDailyWellnessAction(userIdRef.current, actionPayload).then((nextState) => {
      if (nextState) setWellnessStats(nextState);
    });
  };

  const handleDrinkWater = (glassIndex) => {
    playWaterDrop();
    const current = wellnessStatsRef.current?.waterGlassesToday || 0;
    const nextCount = glassIndex < current ? glassIndex : Math.min(8, glassIndex + 1);
    recordWellnessAction({
      event_type: 'hydration',
      water_glasses: nextCount,
      log_event: nextCount > current,
      note: `${nextCount}/8 mountain water glasses`,
    });
    if (nextCount === 8) {
      toast.success('शानदार! आज का 2 लीटर हिमालयी जल लक्ष्य पूरा हुआ!', { icon: '💧' });
      playTempleBell(980, 3);
    } else {
      toast(`जल ग्रहण: ${nextCount}/8 गिलास`, { icon: '💧' });
    }
  };

  // ── AMBIENT SOUND ENGINE ───────────────────────────────────────────────────
  const [ambientTrack, setAmbientTrack] = useState('off');

  const toggleAmbientSound = (track) => {
    if (ambientTrack === track) {
      ambientSoundscape.stop();
      setAmbientTrack('off');
      toast('Soundscape paused', { icon: '🔇' });
    } else {
      ambientSoundscape.start(track);
      setAmbientTrack(track);
      const names = {
        river: 'Alaknanda River Stream',
        om: '136.1Hz Cosmic Om Drone',
        bowls: 'Tibetan Singing Bowls',
        bells: 'Pahadi Temple Bells',
        wind: 'Himalayan Pine Wind',
      };
      toast(`Playing ${names[track] || track}`, { icon: '🎶' });
    }
  };

  useEffect(() => {
    return () => {
      ambientSoundscape.stop();
    };
  }, []);

  // ── SACRED PRANAYAMA MANDALA ENGINE ────────────────────────────────────────
  const [selectedPranayama, setSelectedPranayama] = useState(PRANAYAMA_PATTERNS[0]);
  const [isBreathingActive, setIsBreathingActive] = useState(false);
  const [breathPhase, setBreathPhase] = useState('idle'); // 'inhale' | 'hold-in' | 'exhale' | 'hold-out'
  const [phaseSecondsLeft, setPhaseSecondsLeft] = useState(0);
  const [smoothProgress, setSmoothProgress] = useState(0); // 0.0 to 1.0 driven by rAF
  const [breathCyclesDone, setBreathCyclesDone] = useState(0);
  const breathRafRef = useRef(null);
  const phaseStartTimeRef = useRef(0);
  const phaseDurationRef = useRef(4000);
  const lastPoseFrameTimeRef = useRef(0);

  const [voiceGuideEnabled, setVoiceGuideEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('sanjeevani_meditation_voice_guide');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const voiceGuideRef = useRef(voiceGuideEnabled);
  voiceGuideRef.current = voiceGuideEnabled;

  const currentLang = lang || 'hi';
  const langRef = useRef(currentLang);
  langRef.current = currentLang;

  const triggerPhaseHaptic = (phase) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        if (phase === 'inhale') {
          navigator.vibrate([40, 30, 40]);
        } else if (phase === 'hold-in') {
          navigator.vibrate(30);
        } else if (phase === 'exhale') {
          navigator.vibrate(60);
        } else {
          navigator.vibrate([20, 20]);
        }
      }
    } catch {}
    playHapticPulse();
  };

  const toggleVoiceGuide = () => {
    setVoiceGuideEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sanjeevani_meditation_voice_guide', JSON.stringify(next));
      } catch {}
      if (next) {
        toast.success('बोलकर निर्देश चालू (Voice Guide ON)', { icon: '🗣️' });
        speakCue(langRef.current === 'en' ? 'Voice guidance enabled' : 'बोलकर निर्देश चालू किए गए हैं।', langRef.current === 'en' ? 'en-IN' : 'hi-IN');
      } else {
        stopCue();
        toast('केवल घंटी चालू (Chime Only)', { icon: '🔇' });
      }
      return next;
    });
  };

  const announceBreathPhase = (phase, lang) => {
    if (!voiceGuideRef.current) return;
    const isEn = lang === 'en';
    let text = '';
    if (phase === 'inhale') {
      text = isEn ? 'Breathe in' : 'सांस अंदर लें';
    } else if (phase === 'hold-in') {
      text = isEn ? 'Hold' : 'सांस रोकें';
    } else if (phase === 'exhale') {
      text = isEn ? 'Breathe out' : 'सांस बाहर छोड़ें';
    } else if (phase === 'hold-out') {
      text = isEn ? 'Relax' : 'विश्राम करें';
    }
    if (text) {
      speakCue(text, isEn ? 'en-IN' : 'hi-IN');
    }
  };

  const handleStartBreathwork = () => {
    setIsBreathingActive(true);
    triggerPhaseHaptic('inhale');
    playSingingBowl(216, 2.5);
    if (voiceGuideEnabled) {
      const isEn = langRef.current === 'en';
      const prompt = isEn
        ? 'Close your eyes. Breathe in deeply.'
        : 'अपनी आँखें बंद करें, गहरी सांस अंदर लें।';
      speakCue(prompt, isEn ? 'en-IN' : 'hi-IN');
    }
  };

  const handleStopBreathwork = () => {
    setIsBreathingActive(false);
    stopCue();
    if (breathRafRef.current) cancelAnimationFrame(breathRafRef.current);
    setSmoothProgress(0);
    if (voiceGuideEnabled) {
      const isEn = langRef.current === 'en';
      speakCue(isEn ? 'Session paused. Relax.' : 'सत्र रोका गया। विश्राम करें।', isEn ? 'en-IN' : 'hi-IN');
    }
  };

  useEffect(() => {
    let breathTimer = null;
    if (isBreathingActive) {
      const p = selectedPranayama;
      const sequence = [
        { phase: 'inhale', dur: p.inhaleSec, text: l('श्वास लें', 'Inhale') },
        { phase: 'hold-in', dur: p.holdInSec, text: l('रोकें', 'Hold') },
        { phase: 'exhale', dur: p.exhaleSec, text: l('श्वास छोड़ें', 'Exhale') },
        { phase: 'hold-out', dur: p.holdOutSec, text: l('विश्राम', 'Rest') },
      ].filter((s) => s.dur > 0);

      let currentSeqIdx = 0;
      setBreathPhase(sequence[0].phase);
      setPhaseSecondsLeft(sequence[0].dur);
      phaseDurationRef.current = sequence[0].dur * 1000;
      phaseStartTimeRef.current = 0;
      playMeditationChime(sequence[0].phase);
      triggerPhaseHaptic(sequence[0].phase);

      // Smooth requestAnimationFrame ticker for fluid 60fps circle expansion
      const tickRaf = (now) => {
        if (!phaseStartTimeRef.current) {
          phaseStartTimeRef.current = now;
        }
        const elapsed = now - phaseStartTimeRef.current;
        const progress = Math.min(1, Math.max(0, elapsed / Math.max(1, phaseDurationRef.current)));
        setSmoothProgress(progress);
        breathRafRef.current = requestAnimationFrame(tickRaf);
      };
      breathRafRef.current = requestAnimationFrame(tickRaf);

      breathTimer = setInterval(() => {
        setPhaseSecondsLeft((prev) => {
          if (prev <= 1) {
            currentSeqIdx = (currentSeqIdx + 1) % sequence.length;
            const nextStep = sequence[currentSeqIdx];
            setBreathPhase(nextStep.phase);
            phaseDurationRef.current = nextStep.dur * 1000;
            phaseStartTimeRef.current = performance.now();
            playMeditationChime(nextStep.phase);
            triggerPhaseHaptic(nextStep.phase);

            // Announce spoken cue so user doesn't need to open eyes or read screen
            if (voiceGuideRef.current) {
              announceBreathPhase(nextStep.phase, langRef.current);
            }

            if (currentSeqIdx === 0) {
              setBreathCyclesDone((c) => {
                const nextC = c + 1;
                if (nextC % 5 === 0) {
                  playTempleBell(852, 4);
                  toast.success(`अद्भुत! ${nextC} प्राणायाम चक्र पूर्ण हुए!`, { icon: '🪷' });
                  if (voiceGuideRef.current) {
                    setTimeout(() => {
                      speakCue(
                        langRef.current === 'en'
                          ? `Wonderful, ${nextC} cycles completed.`
                          : `बहुत सुंदर, ${nextC} चक्र पूर्ण हुए।`,
                        langRef.current === 'en' ? 'en-IN' : 'hi-IN'
                      );
                    }, 1200);
                  }
                }
                return nextC;
              });
              const nextBreaths = (wellnessStatsRef.current?.breathCyclesToday || 0) + 1;
              recordWellnessAction({
                event_type: 'pranayama',
                delta_breaths: 1,
                delta_minutes: nextBreaths % 4 === 0 ? 1 : 0,
                delta_sessions: nextBreaths % 5 === 1 ? 1 : 0,
                log_event: nextBreaths % 5 === 1,
                note: 'Pranayama breathing round',
              });
            }
            return nextStep.dur;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      setBreathPhase('idle');
      setPhaseSecondsLeft(0);
      setSmoothProgress(0);
      if (breathRafRef.current) cancelAnimationFrame(breathRafRef.current);
      stopCue();
    }

    return () => {
      if (breathTimer) clearInterval(breathTimer);
      if (breathRafRef.current) cancelAnimationFrame(breathRafRef.current);
      stopCue();
    };
  }, [isBreathingActive, selectedPranayama, l]);

  // Compute mandala scale & aura based on breath phase
  const getMandalaVisuals = () => {
    switch (breathPhase) {
      case 'inhale':
        return {
          scale: 'scale-115 sm:scale-120',
          glow: 'from-emerald-400/40 via-teal-300/30 to-sage/50',
          borderColor: 'border-emerald-400',
          label: l('श्वास अंदर लें', 'Inhale Deeply'),
          sub: l('धीमी और गहरी सांस अंदर भरें', 'Fill your lungs with pure prana'),
        };
      case 'hold-in':
        return {
          scale: 'scale-115 sm:scale-120',
          glow: 'from-amber-400/40 via-gold-warm/40 to-amber-500/50',
          borderColor: 'border-gold-warm',
          label: l('सांस रोकें', 'Hold Still'),
          sub: l('श्वास भीतर रोककर शांत रहें', 'Retain the sacred stillness inside'),
        };
      case 'exhale':
        return {
          scale: 'scale-90 sm:scale-95',
          glow: 'from-indigo-400/30 via-slate-400/20 to-sky-500/40',
          borderColor: 'border-indigo-400',
          label: l('धीरे-धीरे सांस छोड़ें', 'Exhale Calmly'),
          sub: l('तनाव और चिंता को बाहर छोड़ें', 'Release all tension down to the earth'),
        };
      case 'hold-out':
        return {
          scale: 'scale-90',
          glow: 'from-purple-400/20 via-pink-400/20 to-indigo-500/30',
          borderColor: 'border-purple-400',
          label: l('विश्राम करें', 'Rest & Hold'),
          sub: l('श्वास बाहर रोककर पूर्ण शांति महसूस करें', 'Rest in pure awareness'),
        };
      default:
        return {
          scale: 'scale-100',
          glow: 'from-sage/20 via-gold-warm/15 to-sage/30',
          borderColor: 'border-[#5b8257]',
          label: l('तैयार रहें', 'Ready to Begin'),
          sub: l('प्रारंभ करें बटन दबाकर श्वास साधना शुरू करें', 'Press Start to begin guided sacred breathing'),
        };
    }
  };

  const mandalaVisuals = getMandalaVisuals();

  // ── TRI-DOSHA BALANCE SCANNER STATE ────────────────────────────────────────
  const [doshaAnswers, setDoshaAnswers] = useState({});
  const [doshaResult, setDoshaResult] = useState(null);

  const handleSelectDoshaOption = (questionId, doshaType) => {
    playHapticPulse();
    const nextAnswers = { ...doshaAnswers, [questionId]: doshaType };
    setDoshaAnswers(nextAnswers);

    const totalAns = Object.keys(nextAnswers).length;
    let counts = { vata: 0, pitta: 0, kapha: 0 };
    Object.values(nextAnswers).forEach((d) => counts[d]++);

    const vataPct = Math.round((counts.vata / Math.max(1, totalAns)) * 100);
    const pittaPct = Math.round((counts.pitta / Math.max(1, totalAns)) * 100);
    const kaphaPct = 100 - vataPct - pittaPct;

    let dominant = 'vata';
    if (counts.pitta > counts.vata && counts.pitta >= counts.kapha) dominant = 'pitta';
    else if (counts.kapha > counts.vata && counts.kapha > counts.pitta) dominant = 'kapha';

    setDoshaResult({
      vataPct,
      pittaPct,
      kaphaPct,
      dominant,
      isComplete: totalAns === DOSHA_QUESTIONS.length,
    });

    if (totalAns === DOSHA_QUESTIONS.length) {
      playTempleBell(852, 3);
      toast.success('दोष परीक्षण पूर्ण हुआ! नीचे अपनी व्यक्तिगत औषधि देखें।', { icon: '🌿' });
    }
  };

  const resetDosha = () => {
    setDoshaAnswers({});
    setDoshaResult(null);
  };

  // ── MARMA ACUPRESSURE STATE ────────────────────────────────────────────────
  const [selectedMarma, setSelectedMarma] = useState(MARMA_POINTS[0]);
  const [marmaPressing, setMarmaPressing] = useState(false);
  const [marmaTimeLeft, setMarmaTimeLeft] = useState(selectedMarma.idealHoldSec);

  useEffect(() => {
    setMarmaTimeLeft(selectedMarma.idealHoldSec);
    setMarmaPressing(false);
  }, [selectedMarma]);

  useEffect(() => {
    let timer = null;
    if (marmaPressing) {
      playHapticPulse();
      timer = setInterval(() => {
        setMarmaTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setMarmaPressing(false);
            playTempleBell(852, 4);
            toast.success(`${selectedMarma.name} मर्म उद्दीपन सफल रहा!`, { icon: '✨' });
            recordWellnessAction({
              event_type: 'marma',
              delta_minutes: 1,
              delta_sessions: 1,
              log_event: true,
              note: 'Marma acupressure hold',
            });
            return selectedMarma.idealHoldSec;
          }
          if (prev % 5 === 0) playHapticPulse();
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [marmaPressing, selectedMarma]);

  // ── ALPINE TEA BREW KETTLE TIMER STATE ─────────────────────────────────────
  const [selectedTea, setSelectedTea] = useState(TEA_RECIPES[0]);
  const [teaBrewing, setTeaBrewing] = useState(false);
  const [teaSecondsLeft, setTeaSecondsLeft] = useState(selectedTea.steepSeconds);

  useEffect(() => {
    setTeaSecondsLeft(selectedTea.steepSeconds);
    setTeaBrewing(false);
  }, [selectedTea]);

  useEffect(() => {
    let teaTimer = null;
    if (teaBrewing) {
      playWaterDrop();
      teaTimer = setInterval(() => {
        setTeaSecondsLeft((prev) => {
          if (prev <= 1) {
            clearInterval(teaTimer);
            setTeaBrewing(false);
            playTempleBell(740, 4);
            recordWellnessAction({
              event_type: 'tea',
              delta_sessions: 1,
              log_event: true,
              note: `${selectedTea.title} herbal decoction brewed`,
            });
            toast.success(`आपकी ${selectedTea.title} पककर तैयार है! आनंद लें।`, { icon: '☕' });
            return selectedTea.steepSeconds;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (teaTimer) clearInterval(teaTimer);
    };
  }, [teaBrewing, selectedTea]);

  // ── YOGASHALA AI STATE ─────────────────────────────────────────────────────
  const [selectedAsana, setSelectedAsana] = useState(YOGA_ASANAS[0]);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [showPracticeSteps, setShowPracticeSteps] = useState(false);
  const [poseModelLoading, setPoseModelLoading] = useState(false);
  const [isHoldingPose, setIsHoldingPose] = useState(false);
  const [holdTimerSec, setHoldTimerSec] = useState(selectedAsana.targetHoldsSec);
  const [alignmentScore, setAlignmentScore] = useState(null);
  const [postureChecks, setPostureChecks] = useState([]);
  const [feedbackMessage, setFeedbackMessage] = useState('Camera ke samne pura sharir dikhayein taaki jaanch ho sake.');
  const [showCompletionModal, setShowCompletionModal] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(null);
  const cameraRequest = useRef(0);
  const remainingMs = useRef(0);

  const [cameraVoice, setCameraVoice] = useState(false);
  const [framing, setFraming] = useState('searching');
  const lastSpoken = useRef({ text: '', at: 0 });
  const cancelCameraSpeech = useRef(null);
  const sideView = ['bhujangasana', 'utkatasana'].includes(selectedAsana.id);
  const setupCue = sideView
    ? l('फोन को स्थिर रखें और कैमरा अपनी बगल में रखें। सिर से पैर तक फ्रेम में आएं।', 'Stand your phone securely beside your practice space for a side view. Fit your head and feet in the picture.')
    : l('फोन को स्थिर रखें। कैमरे की ओर मुंह करें और सिर से पैर तक फ्रेम में आएं।', 'Stand your phone securely in front of you. Face the camera and leave room above your head and below your feet.');
  const cameraCue = !isCameraActive ? setupCue : framing === 'visible'
    ? l('जोड़ दिख रहे हैं। कैमरा यहीं रखें।', 'Your joints are in view. Keep the camera here.')
    : framing === 'feet'
      ? l('पैर साफ नहीं दिख रहे। थोड़ा पीछे जाएं या कैमरे का रुख पैरों की ओर करें।', 'Your feet are hard to see. Move back or tilt the camera toward your feet.')
      : l('पूरा शरीर साफ नहीं दिख रहा। रोशनी जांचें और फ्रेम के बीच में आएं।', 'Your full body is hard to see. Check the light and move into the center of the picture.');

  useEffect(() => {
    if (!cameraVoice || activeTab !== 'yoga') return;
    if (lastSpoken.current.text === cameraCue) return;
    // Wait for tracking to settle and leave space between spoken instructions.
    const delay = Math.max(isCameraActive ? 1200 : 0, lastSpoken.current.at + 6500 - Date.now());
    const timer = setTimeout(() => {
      if (document.hidden) return;
      lastSpoken.current = { text: cameraCue, at: Date.now() };
      cancelCameraSpeech.current = speakText(cameraCue, { language: lang === 'en' ? 'en' : 'hi' });
    }, delay);
    return () => clearTimeout(timer);
  }, [cameraVoice, cameraCue, activeTab, isCameraActive, lang]);

  const silenceCamera = () => {
    cancelCameraSpeech.current?.();
    cancelCameraSpeech.current = null;
    lastSpoken.current = { text: '', at: 0 };
    setCameraVoice(false);
  };

  const stopCamera = () => {
    silenceCamera();
    setFraming('searching');
    cameraRequest.current++;
    remainingMs.current = 0;
    setHoldTimerSec(selectedAsana.targetHoldsSec);
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    cancelAnimationFrame(animationFrameRef.current);
    resetPoseSmoothing();
    setPoseModelLoading(false);
    setIsCameraActive(false);
    setIsHoldingPose(false);
    setAlignmentScore(null);
    setPostureChecks([]);
  };

  const startCamera = async () => {
    const request = ++cameraRequest.current;
    setPoseModelLoading(true);
    setShowPracticeSteps(false);
    try {
      await initPoseLandmarker();
      if (request !== cameraRequest.current) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      });
      if (request !== cameraRequest.current || !videoRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      if (request !== cameraRequest.current) return;
      setIsCameraActive(true);
      setPoseModelLoading(false);
    } catch {
      if (request !== cameraRequest.current) return;
      stopCamera();
      toast.error(l('कैमरा या मॉडल उपलब्ध नहीं है। फिर कोशिश करें या अभ्यास के चरण देखें।', 'Camera or tracking model unavailable. Retry or open the practice steps.'));
    }
  };

  useEffect(() => () => { stopCamera(); }, [activeTab]);

  useEffect(() => {
    if (!isCameraActive) return;
    let lastFrame = -1;
    let lastSample = 0;
    let lastAligned = 0;
    const processFrame = now => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      const fresh = video.readyState >= 2 && video.currentTime !== lastFrame && !document.hidden;
      if (fresh && now - lastSample >= 90) {
        lastFrame = video.currentTime;
        lastSample = now;
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        const points = detectPoseFromVideo(video);
        const assessment = evaluatePosture(points, selectedAsana.id, video.videoWidth / video.videoHeight);
        const canSee = i => points?.[i]?.visibility >= 0.6 && points[i].y >= 0 && points[i].y <= 1;
        const feetMissing = canSee(11) && canSee(12) && (!canSee(27) || !canSee(28));
        setFraming(assessment.jointsInView ? 'visible' : feetMissing ? 'feet' : 'searching');
        setAlignmentScore(assessment.jointsInView ? assessment.score : null);
        setPostureChecks(assessment.checks);
        setFeedbackMessage(assessment.feedbackText);
        drawSkeletonOnCanvas(canvas, assessment.jointsInView ? points : null, assessment.checks);
        if (isHoldingPose && assessment.isReady) {
          if (lastAligned && now - lastAligned < 500) remainingMs.current -= now - lastAligned;
          lastAligned = now;
          setHoldTimerSec(Math.max(0, Math.ceil(remainingMs.current / 1000)));
          if (remainingMs.current <= 0) {
            setIsHoldingPose(false);
            setShowCompletionModal(true);
            playMeditationChime('start');
            recordWellnessAction({ event_type: 'yoga', delta_asanas: 1, delta_sessions: 1,
              delta_minutes: Math.max(1, Math.round(selectedAsana.targetHoldsSec / 60)),
              log_event: true, note: selectedAsana.name + ' tracked hold' });
            return;
          }
        } else lastAligned = 0;
      } else if (lastSample && now - lastSample > 500) {
        lastSample = 0;
        lastAligned = 0;
        setFraming('searching');
        setAlignmentScore(null);
        setPostureChecks([]);
        drawSkeletonOnCanvas(canvas, null);
      }
      animationFrameRef.current = requestAnimationFrame(processFrame);
    };
    animationFrameRef.current = requestAnimationFrame(processFrame);
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [isCameraActive, isHoldingPose, selectedAsana]);

  const currentPillar = WELLNESS_PILLARS.find((p) => p.id === activeTab);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="min-h-screen bg-mist text-primary transition-colors duration-300 relative pb-24 safe-bottom-nav select-text"
    >
      {/* Background Mountain Contours */}
      <div className="absolute top-0 left-0 right-0 pointer-events-none opacity-20 dark:opacity-10 z-0">
        <MountainRidge tone="pine" className="w-full h-44 object-cover" />
      </div>

      <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 relative z-10 space-y-5">
        {/* ══════════════════════════════════════════════════════════════
            1. SANCTUARY HUB VIEW (Only rendered when activeTab === 'hub')
            Contains: Hero Banner, Hydration Tracker, Voice Guide,
            Persistent Soundtrack Bar, and the 7 Practice Cards
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'hub' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Top Hero Banner & Interactive Hydration Bar */}
            <div className="clean-card p-5 sm:p-7 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <BackButton fallback="/mitra" />
                    <span className="text-xs font-bold uppercase tracking-wider px-3 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage border border-forest/15">
                      {l('संजीवनी आरोग्यशाला', 'Sanjeevani Wellness Studio')}
                    </span>
                    <span className="text-xs text-muted flex items-center gap-1 font-medium">
                      <Mountain className="w-3.5 h-3.5 text-forest dark:text-sage" /> {l('चमोली हिमालयी साधना', 'Chamoli Hill Sanctuary')}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-serif font-bold text-primary tracking-tight">
                    {l('आरोग्यशाला', 'Interactive Wellness Sanctuary')}
                  </h1>
                  <p className="text-xs sm:text-sm text-secondary mt-1 leading-relaxed">
                    {l('वैदिक श्वास चक्र, त्रिदोष परीक्षण, मर्म चिकित्सा एवं हिमालयी जड़ी-बूटी ज्ञान।', 'Sacred Breathing Mandala, Tri-Dosha Scanner, Marma Acupressure & Alpine Tea Herbalist.')}
                  </p>
                </div>

                {/* Mindful Minutes, Cycles & Daily Streak Progress Rings */}
                <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                  {/* Mindful Minutes Ring */}
                  <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
                    <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                        <circle
                          cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                          strokeDasharray={88}
                          strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.mindfulMinutesToday / 15))}
                          strokeLinecap="round"
                          className="text-forest transition-all duration-700"
                        />
                      </svg>
                      <Clock className="w-3.5 h-3.5 text-forest absolute" />
                    </div>
                    <div>
                      <span className="text-[11px] text-muted uppercase font-bold block leading-none">{l('सजग समय', 'Mindful')}</span>
                      <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                        {wellnessStats.mindfulMinutesToday}/15 {l('मि', 'm')}
                      </span>
                    </div>
                  </div>

                  {/* Breath Cycles Ring */}
                  <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
                    <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                        <circle
                          cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                          strokeDasharray={88}
                          strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.breathCyclesToday / 30))}
                          strokeLinecap="round"
                          className="text-warning transition-all duration-700"
                        />
                      </svg>
                      <Activity className="w-3.5 h-3.5 text-warning absolute" />
                    </div>
                    <div>
                      <span className="text-[11px] text-muted uppercase font-bold block leading-none">{l('श्वास चक्र', 'Breaths')}</span>
                      <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                        {wellnessStats.breathCyclesToday}/30
                      </span>
                    </div>
                  </div>

                  {/* Daily Streak Ring */}
                  <div className="bg-surface border border-border-subtle rounded-2xl px-3 py-2 flex items-center gap-2.5 shadow-2xs">
                    <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                      <svg className="w-9 h-9 -rotate-90">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3" className="text-border-subtle" />
                        <circle
                          cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="3"
                          strokeDasharray={88}
                          strokeDashoffset={88 - (88 * Math.min(1, wellnessStats.streakDays / 7))}
                          strokeLinecap="round"
                          className="text-orange-500 transition-all duration-700"
                        />
                      </svg>
                      <Flame className="w-3.5 h-3.5 text-orange-500 absolute" />
                    </div>
                    <div>
                      <span className="text-[11px] text-muted uppercase font-bold block leading-none">{l('साधना क्रम', 'Streak')}</span>
                      <span className="text-xs sm:text-sm font-bold text-primary font-mono">
                        {wellnessStats.streakDays} {l('दिन', wellnessStats.streakDays === 1 ? 'Day' : 'Days')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Interactive Himalayan Spring Water Tracker */}
              <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Droplet className="w-4 h-4 text-sky-500 animate-bounce" />
                  <span className="text-xs font-bold text-primary">
                    {l('दैनिक जल साधना:', 'Daily Mountain Hydration:')}
                  </span>
                  <span className="text-xs font-semibold text-muted">
                    {wellnessStats.waterGlassesToday}/8 {l('गिलास', 'Glasses')} ({wellnessStats.waterGlassesToday * 250}ml)
                  </span>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
                    const filled = idx < wellnessStats.waterGlassesToday;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleDrinkWater(idx)}
                        title={`Glass ${idx + 1}`}
                        className={`w-7 h-8 sm:w-8 sm:h-9 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer ${
                          filled
                            ? 'bg-[#0369A1] text-white border-[#075985] shadow-xs scale-105'
                            : 'bg-surface-secondary border-border-strong text-secondary hover:border-info'
                        }`}
                      >
                        <Droplet className={`w-3.5 h-3.5 ${filled ? 'fill-current' : ''}`} />
                        <span className="text-xs font-bold mt-0.5">{idx + 1}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      recordWellnessAction({
                        event_type: 'hydration',
                        water_glasses: 0,
                        log_event: false,
                      });
                      toast(l('जल गणना रीसेट की गई', 'Hydration reset for today'), { icon: '💧' });
                    }}
                    className="text-xs text-muted hover:text-primary px-1 py-1 rounded-md cursor-pointer"
                    aria-label={l('जल ट्रैकर रीसेट करें', 'Reset water log')}
                    title={l('जल ट्रैकर रीसेट करें', 'Reset water log')}
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Real 7-Day Consistency & Active Time Slot Strip */}
              <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sage/15 text-sage dark:text-booti-glow">
                    {isHindi ? timeSlotInfo.badgeHi : timeSlotInfo.badgeEn}
                  </span>
                  <span className="text-xs text-muted">
                    {l('पिछले 7 दिनों की निरंतरता', '7-Day Practice Log')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {(wellnessStats.last7Days || []).map((dayItem) => (
                    <div
                      key={dayItem.date}
                      title={`${dayItem.date}: ${dayItem.minutes}m • ${dayItem.breathCycles} breaths • ${dayItem.waterGlasses} glasses`}
                      className={`px-2 py-1 rounded-lg border text-center min-w-[36px] transition-all ${
                        dayItem.isToday
                          ? 'border-sage bg-sage/12 text-primary font-bold'
                          : dayItem.active
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-border-subtle bg-surface-secondary/70 text-muted'
                      }`}
                    >
                      <span className="block text-[10px] leading-tight">
                        {isHindi ? dayItem.dayShortHi : dayItem.dayShortEn}
                      </span>
                      <span
                        className={`mt-1 mx-auto block w-2 h-2 rounded-full ${
                          dayItem.active ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700'
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Page Voice Guide Banner */}
            <PageVoiceGuide pageKey="wellness" />

            {/* ── Screen 6 Concept: Breathe. Balance. Be Well. Hero Card + Guided Pranayama Video ── */}
            <div className="clean-card overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <div className="relative flex-1 min-h-[200px] sm:min-h-[224px] w-full bg-gradient-to-br from-[#081D18] via-[#123B32] to-[#1C5A49] flex flex-col justify-end p-5 sm:p-7 text-white overflow-hidden">
                    <div className="absolute inset-0 opacity-20 pointer-events-none">
                      <MountainRidge tone="stone" className="w-full h-full object-cover" />
                    </div>
                    <div className="relative z-10 space-y-2">
                      <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/15 text-[#A7E8C7] border border-white/20 w-fit">
                        {l('दैनिक कल्याण साधना', 'Daily Wellness Sanctuary')}
                      </span>
                      <h2 className="font-serif text-2xl sm:text-4xl font-bold text-white tracking-tight leading-tight">
                        {l('श्वास। संतुलन। आरोग्य।', 'Breathe. Balance. Be Well.')}
                      </h2>
                      <p className="text-xs sm:text-sm text-white/90 max-w-lg leading-relaxed font-medium">
                        {l('शरीर और मन के संतुलन के लिए समर्पित योग, वैदिक प्राणायाम और ध्यान साधना।', 'Focused mindfulness, Vedic pranayama breathwork, and AI-guided yoga.')}
                      </p>
                    </div>
                  </div>

                  {/* 3 Core Pillar Switcher Pills (Yoga, Pranayama, Meditation) */}
                  <div className="p-4 sm:p-5 bg-surface flex items-center justify-center lg:justify-start gap-3 border-t border-border-subtle flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleNavigateToPillar('yoga')}
                      className="btn-primary px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 min-h-[44px] cursor-pointer"
                    >
                      <Trophy className="w-4 h-4" />
                      <span>{l('योग (Yoga AI)', 'Yoga AI')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigateToPillar('pranayama')}
                      className="btn-secondary px-5 py-2.5 rounded-xl bg-sage-wash text-forest dark:text-sage border-forest/20 text-xs sm:text-sm font-bold flex items-center gap-2 min-h-[44px] cursor-pointer"
                    >
                      <Wind className="w-4 h-4" />
                      <span>{l('प्राणायाम (Pranayama)', 'Pranayama')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigateToPillar('sound')}
                      className="btn-secondary px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 min-h-[44px] cursor-pointer"
                    >
                      <Music className="w-4 h-4 text-info" />
                      <span>{l('ध्यान (Soundscape)', 'Meditation Soundscape')}</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-[#081D18] flex flex-col justify-center border-t lg:border-t-0 lg:border-l border-border-subtle">
                  <VideoGuidePlayer
                    src="/videos/wellness-pranayama-guide.mp4"
                    poster="/videos/wellness-pranayama-guide-poster.jpg"
                    badge={l('4-2-4-2 श्वास गाइड', '4-2-4-2 Breath Guide')}
                    title={l('वैदिक प्राणायाम श्वास लय पूर्वावलोकन', 'Guided Himalayan Pranayama Preview')}
                    autoPlay
                    loop
                    muted
                    showControlsBar
                    className="rounded-none border-0 shadow-none bg-transparent"
                  />
                </div>
              </div>
            </div>

            {/* Beginner Routine Quick-Start Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => handleNavigateToPillar('yoga')}
                className="clean-card-interactive p-4 flex items-center justify-between text-left group cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-forest dark:bg-sage" />
                    <span className="text-xs font-bold uppercase text-muted">12 min • All Levels</span>
                  </div>
                  <h4 className="font-serif font-bold text-sm text-primary group-hover:text-forest dark:group-hover:text-sage transition-colors">
                    {l('सरल योगाभ्यास (Beginner Flow)', 'Beginner Yoga Flow')}
                  </h4>
                  <p className="text-xs text-muted">
                    {l('ताड़ासन व भद्रासन कोमल खिंचाव', 'Gentle stretches for a healthy you.')}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-full bg-sage-wash text-forest dark:text-sage flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleNavigateToPillar('pranayama')}
                className="clean-card-interactive p-4 flex items-center justify-between text-left group cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-terracotta" />
                    <span className="text-xs font-bold uppercase text-muted">5 min • Sacred Breath</span>
                  </div>
                  <h4 className="font-serif font-bold text-sm text-primary group-hover:text-terracotta transition-colors">
                    {l('अनुलोम-विलोम प्राणायाम', 'Nadi Shodhana Pranayama')}
                  </h4>
                  <p className="text-xs text-muted">
                    {l('नाड़ी शुद्धि व मानसिक संतुलन', 'Balances nervous system hemispheres.')}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-full bg-tier-yellow-bg text-tier-yellow-text flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleNavigateToPillar('sound')}
                className="clean-card-interactive p-4 flex items-center justify-between text-left group cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-info" />
                    <span className="text-xs font-bold uppercase text-muted">10 min • Deep Calm</span>
                  </div>
                  <h4 className="font-serif font-bold text-sm text-primary group-hover:text-info transition-colors">
                    {l('कांस्य पात्र नाद ध्यान', 'Tibetan Bowl Soundscape')}
                  </h4>
                  <p className="text-xs text-muted">
                    {l('ध्वनि तरंगों से तनाव मुक्ति', 'Harmonic acoustic wave relaxation.')}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-full bg-info-bg text-info-text flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              </button>
            </div>

            {/* Persistent Soundtrack Bar */}
            <div className="bg-gradient-to-r from-sage/10 via-[#D4A359]/10 to-sage/10 dark:from-sage/20 dark:via-card dark:to-sage/20 border border-sage/30 rounded-2xl p-2.5 sm:p-3 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-2 shrink-0">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${ambientTrack !== 'off' ? 'bg-sage text-white animate-pulse' : 'bg-gray-200 dark:bg-gray-800 text-gray-500'}`}>
                  <Music className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs uppercase font-bold tracking-wider text-sage dark:text-booti-glow block leading-none">
                    {l('हिमालयी नाद संगीत', 'Himalayan Soundscape')}
                  </span>
                  <span className="text-xs font-bold text-primary">
                    {ambientTrack === 'river' ? l('अलकनंदा धारा (शांत नाद)', 'Alaknanda Stream (Pink Noise)') : ambientTrack === 'om' ? l('136.1Hz ब्रह्मांडीय ॐ', '136.1Hz Cosmic Om') : ambientTrack === 'bowls' ? l('तिब्बती गायन पात्र', 'Tibetan Bowls') : ambientTrack === 'bells' ? l('मंदिर घंटियां', 'Temple Bells') : ambientTrack === 'wind' ? l('चीड़ वन वायु', 'Pine Wind') : l('ध्वनि बंद', 'Acoustics Off')}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => toggleAmbientSound('river')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${ambientTrack === 'river' ? 'bg-forest text-white shadow-xs' : 'bg-surface text-secondary border border-border-subtle hover:bg-forest-subtle'}`}
                >
                  🌊 {l('अलकनंदा', 'Stream')}
                </button>
                <button
                  onClick={() => toggleAmbientSound('om')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${ambientTrack === 'om' ? 'bg-[#9A3F1A] text-white shadow-xs' : 'bg-surface text-secondary border border-border-subtle hover:bg-tier-yellow-bg'}`}
                >
                  🕉️ 136Hz ॐ
                </button>
                <button
                  onClick={() => toggleAmbientSound('bowls')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${ambientTrack === 'bowls' ? 'bg-forest text-white shadow-xs' : 'bg-surface text-secondary border border-border-subtle hover:bg-forest-subtle'}`}
                >
                  🥣 {l('कांस्य पात्र', 'Bowls')}
                </button>
                {ambientTrack !== 'off' && (
                  <button
                    onClick={() => toggleAmbientSound(ambientTrack)}
                    className="p-1.5 text-tier-red-text hover:bg-tier-red-bg rounded-xl cursor-pointer"
                    aria-label={l('ध्वनि बंद करें', 'Mute Soundscape')}
                    title={l('ध्वनि बंद करें', 'Mute Soundscape')}
                  >
                    <VolumeX className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Hub Practice Selector Intro */}
            <div className="bg-gradient-to-r from-sage/15 via-gold-warm/10 to-sage/15 dark:from-sage/20 dark:via-[#131E2B] dark:to-sage/20 border border-sage/25 rounded-3xl p-5 sm:p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-xs sm:text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-forest text-white">
                      {l('🌿 7 दिव्य स्तंभ', '🌿 7 Wellness Pillars')}
                    </span>
                    <span className="text-xs text-muted font-medium">{l('समर्पित कक्ष', 'Dedicated Spaces')}</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-serif font-bold text-primary">
                    {l('आरोग्यशाला कक्ष चुनें', 'Select Wellness Practice')}
                  </h2>
                  <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed max-w-2xl">
                    {l('प्रत्येक स्तंभ एक स्वतंत्र आरोग्य कक्ष है। किसी भी अभ्यास पर टैप करें और समर्पित पृष्ठ पर अभ्यास करें।', 'Each pillar is an independent wellness sanctuary. Tap any practice to enter its dedicated focus space.')}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-muted font-bold">{l('त्वरित यात्रा:', 'Quick Journey:')}</span>
                  <button
                    onClick={() => handleTabChange('flow')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#9A3F1A] text-white font-bold text-xs shadow-xs hover:bg-[#823415] transition-all cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{l('दैनिक यात्रा', 'Daily Flow')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 7 Interactive Pillar Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {WELLNESS_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.id}
                    onClick={() => handleTabChange(pillar.id)}
                    className="group bg-white/95 dark:bg-[#131E2B] border border-gray-200/80 dark:border-gray-800 hover:border-sage/50 dark:hover:border-sage/50 rounded-3xl p-5 sm:p-6 shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Badges & Icon */}
                      <div className="flex items-start justify-between gap-2 mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-sage/10 dark:bg-sage/20 text-sage dark:text-booti-glow flex items-center justify-center group-hover:scale-110 group-hover:bg-sage group-hover:text-white transition-all shadow-2xs">
                          <Icon className="w-6 h-6" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (pillar.speakPrompt) speakCue(pillar.speakPrompt, 'hi-IN');
                            }}
                            className="p-1.5 rounded-full bg-gold-warm/15 hover:bg-gold-warm/25 text-gold-warm transition-all cursor-pointer"
                            title={l('आवाज़ में सुनें', 'Listen to Audio')}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <div className="flex flex-col items-end gap-1">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${pillar.badgeColor}`}>
                              {isHindi ? pillar.badge : (pillar.badgeEn || pillar.badge)}
                            </span>
                            <span className="text-xs font-mono text-muted flex items-center gap-1">
                              <Clock className="w-3 h-3 text-gold-warm" /> {pillar.duration}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Titles & Subtitle */}
                      <span className="text-xs font-bold uppercase tracking-wider text-sage dark:text-booti-glow">
                        {isHindi ? pillar.tag : (pillar.tagEn || pillar.tag)}
                      </span>
                      <h3 className="font-serif font-bold text-base sm:text-lg text-primary mt-0.5 leading-snug group-hover:text-sage dark:group-hover:text-booti-glow transition-colors">
                        {isHindi ? pillar.title : (pillar.titleEn || pillar.title)}
                      </h3>
                      <p className="text-xs text-muted mt-2 line-clamp-3 leading-relaxed">
                        {isHindi ? pillar.description : (pillar.descriptionEn || pillar.description)}
                      </p>
                    </div>

                    {/* Bottom Action CTA */}
                    <div className="mt-5 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs font-bold text-sage dark:text-booti-glow group-hover:translate-x-0.5 transition-transform">
                      <span>{isHindi ? pillar.actionText : (pillar.actionTextEn || pillar.actionText)}</span>
                      <div className="w-7 h-7 rounded-full bg-sage/10 dark:bg-sage/20 flex items-center justify-center group-hover:bg-sage group-hover:text-white transition-all">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            2. DEDICATED SEPARATE SUB-VIEW HEADER
            - When on other tabs: Clean header with Back to Hub & Pillar Switcher
            - When on Pranayama (Meditation): Ultra-clean, distraction-free bar
              WITHOUT other feature pills to prevent losing focus!
        ══════════════════════════════════════════════════════════════ */}
        {activeTab !== 'hub' && activeTab !== 'pranayama' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/95 dark:bg-card p-3 sm:p-4 rounded-2xl border border-sage/20 dark:border-gray-800 shadow-xs animate-fadeIn">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleTabChange('hub')}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-sage dark:text-booti-glow hover:underline cursor-pointer group"
                title={l('आरोग्यशाला हब पर वापस जाएं', 'Return to Wellness Hub')}
              >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                <span>{l('आरोग्यशाला हब', 'Wellness Hub')}</span>
              </button>
              {currentPillar && (
                <span className="text-xs sm:text-sm font-serif font-bold text-primary border-l border-gray-300 dark:border-gray-700 pl-3">
                  {isHindi ? currentPillar.title : (currentPillar.titleEn || currentPillar.title)}
                </span>
              )}
            </div>

            {/* Responsive Pillar Selector (wrapped pills, zero horizontal scroll!) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleTabChange('hub')}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-mist dark:bg-[#131E2B] text-muted hover:text-primary transition-all cursor-pointer"
              >
                🏠 {l('हब', 'Hub')}
              </button>
              {WELLNESS_PILLARS.map((p) => {
                const Icon = p.icon;
                const isActive = activeTab === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleTabChange(p.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-sage text-white shadow-xs'
                        : 'bg-mist dark:bg-[#131E2B] text-muted hover:text-primary'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{isHindi ? p.shortTitle : (p.shortTitleEn || p.shortTitle)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 1: DEDICATED SACRED PRANAYAMA & MEDITATION (MATCHING IMAGE)
            - Completely isolated page with zero distractions from other tabs
            - Fits entirely on screen without requiring scrolling
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'pranayama' && (
          <div className="animate-fadeIn max-w-xl mx-auto space-y-2">
            
            {/* Minimal Distraction-Free Header Bar */}
            <div className="flex items-center justify-between gap-2 bg-[#111A24] border border-[#1E2E40] px-3.5 py-2 rounded-2xl shadow-md">
              <button
                type="button"
                onClick={() => handleTabChange('hub')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-300 hover:text-white transition-colors cursor-pointer group shrink-0"
                title="आरोग्यशाला हब पर वापस जाएं"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-400 group-hover:-translate-x-1 transition-transform" />
                <span>{l('आरोग्यशाला हब', 'Wellness Hub')}</span>
              </button>

              {/* Minimal Rhythm Switcher (Right) */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {PRANAYAMA_PATTERNS.map((p) => {
                  const isSel = selectedPranayama.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPranayama(p);
                        setIsBreathingActive(false);
                        stopCue();
                        playMeditationChime('inhale');
                      }}
                      className={`px-2 py-1 rounded-lg text-xs sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        isSel
                          ? 'bg-[#5b8257] text-white shadow-xs'
                          : 'bg-[#182332] text-gray-400 hover:text-gray-200 border border-[#26374a]'
                      }`}
                      title={p.benefits}
                    >
                      {isHindi ? p.hindiName.split(' ')[0] : p.name.split(' ')[0]} ({p.inhaleSec}-{p.holdInSec}-{p.exhaleSec})
                    </button>
                  );
                })}
              </div>
            </div>

            <WellnessReminderStrip
              category="meditation"
              defaultTime="20:30"
              defaultTitle={l('दैनिक ध्यान व प्राणायाम सत्र', 'Daily Meditation & Pranayama')}
              defaultBody={l('अनुलोम-विलोम व श्वास ध्यान का समय हो गया है।', 'Time for peaceful breathing and meditation.')}
              dark={true}
            />

            {/* DEDICATED IMMERSIVE SACRED BREATHING MANDALA CARD (MATCHING USER'S IMAGE) */}
            <div className="bg-[#111A24] border border-[#1E2E40] rounded-3xl p-4 sm:p-6 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden">
              
              {/* Subtle dynamic background aura */}
              <div className={`absolute w-64 h-64 sm:w-80 sm:h-80 rounded-full bg-gradient-to-tr ${mandalaVisuals.glow} blur-3xl opacity-35 transition-all duration-1000 pointer-events-none`} />

              {/* Top Controls: Spoken Voice Guide Toggle Pill */}
              <div className="relative z-10 mb-2 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoiceGuide}
                  className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    voiceGuideEnabled
                      ? 'bg-[#5b8257]/25 border-[#5b8257]/50 text-emerald-300 hover:bg-[#5b8257]/35'
                      : 'bg-gray-800/80 border-gray-700 text-gray-400 hover:text-gray-200'
                  }`}
                  title={l('आँखें बंद होने पर बोलकर निर्देश सुनने के लिए टॉगल करें', 'Toggle spoken voice instructions for closed eyes practice')}
                >
                  <Volume2 className={`w-3.5 h-3.5 ${voiceGuideEnabled ? 'text-emerald-400 animate-pulse' : 'text-gray-500'}`} />
                  <span>
                    {voiceGuideEnabled ? l('बोलकर निर्देश: चालू', 'Voice Guide: Active') : l('बोलकर निर्देश: बंद (केवल घंटी)', 'Voice Guide: Off (Chime Only)')}
                  </span>
                </button>
              </div>

              {/* SACRED MANDALA CONTAINER (MATCHING USER'S IMAGE) */}
              <div className="relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center my-2 sm:my-3">
                
                {/* Rotating 8 Golden-Olive Spikes (Lotus Sunburst as in image) */}
                <svg
                  viewBox="0 0 200 200"
                  className={`absolute inset-0 w-full h-full animate-mandala-spin transition-transform duration-1000 ease-out ${mandalaVisuals.scale}`}
                >
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                    <g key={deg} transform={`rotate(${deg} 100 100)`}>
                      <polygon
                        points="100,8 109,46 91,46"
                        fill="#6B7745"
                        stroke="#505A32"
                        strokeWidth="0.75"
                        opacity="0.9"
                      />
                      <polygon
                        points="100,16 105,44 95,44"
                        fill="#869553"
                        opacity="0.5"
                      />
                    </g>
                  ))}
                </svg>

                {/* Dark circular border ring enclosing inner disc */}
                <div className="absolute w-40 h-40 sm:w-46 sm:h-46 rounded-full border-[6px] border-[#182635] shadow-2xl pointer-events-none" />

                {/* Circular Stroke Progress Countdown Ring */}
                <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
                  <circle
                    cx="50%"
                    cy="50%"
                    r="70"
                    fill="none"
                    stroke="#182635"
                    strokeWidth="4"
                  />
                  {isBreathingActive && (
                    <circle
                      cx="50%"
                      cy="50%"
                      r="70"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeDasharray={440}
                      strokeDashoffset={440 - (440 * (1 - smoothProgress))}
                      strokeLinecap="round"
                      className={`transition-none ${
                        breathPhase === 'inhale'
                          ? 'text-emerald-400'
                          : breathPhase === 'hold-in'
                          ? 'text-amber-400'
                          : breathPhase === 'exhale'
                          ? 'text-sky-400'
                          : 'text-indigo-400'
                      }`}
                    />
                  )}
                </svg>

                {/* Central Mandala Nucleus (Green Disc matching user's image) with smooth rAF scale */}
                <div
                  style={{
                    transform: breathPhase === 'inhale'
                      ? `scale(${0.92 + 0.28 * smoothProgress})`
                      : breathPhase === 'exhale'
                      ? `scale(${1.20 - 0.28 * smoothProgress})`
                      : breathPhase === 'hold-in'
                      ? 'scale(1.20)'
                      : 'scale(0.92)',
                    transition: isBreathingActive ? 'none' : 'transform 0.5s ease-out'
                  }}
                  className={`w-32 h-32 sm:w-36 sm:h-36 rounded-full shadow-2xl flex flex-col items-center justify-center z-10 bg-[#5b8257] border-2 border-[#6f9c6c] text-white`}
                >
                  <span className="text-xs sm:text-xs font-bold uppercase tracking-wider text-white/90">
                    {breathPhase === 'inhale'
                      ? l('श्वास लें', 'Inhale')
                      : breathPhase === 'hold-in'
                      ? l('रोकें', 'Hold')
                      : breathPhase === 'exhale'
                      ? l('श्वास छोड़ें', 'Exhale')
                      : breathPhase === 'hold-out'
                      ? l('विश्राम', 'Rest')
                      : l('आरंभ', 'Begin')}
                  </span>

                  <span className="text-3xl sm:text-4xl font-serif font-extrabold my-0.5 leading-none text-white drop-shadow-sm select-none">
                    ॐ
                  </span>

                  <span className="text-xs sm:text-xs font-semibold text-white/90">
                    {isBreathingActive ? `${phaseSecondsLeft}s • ${l('चक्र', 'Cycle')}: ${breathCyclesDone}` : `${l('चक्र', 'Cycle')}: ${breathCyclesDone}`}
                  </span>
                </div>
              </div>

              {/* Subtitle & Phase Cue */}
              <h3 className="text-base sm:text-lg font-serif font-bold text-white mb-0.5">
                {isBreathingActive ? `${mandalaVisuals.label} (${phaseSecondsLeft}s)` : l('तैयार रहें', 'Ready')}
              </h3>
              <p className="text-xs text-gray-300 dark:text-gray-400 max-w-sm mb-4 leading-normal">
                {isBreathingActive
                  ? (voiceGuideEnabled
                      ? l('अपनी आँखें बंद रखें • बोलकर निर्देश दिए जा रहे हैं', 'Keep eyes closed • Spoken guidance active')
                      : mandalaVisuals.sub)
                  : l('निर्देशित श्वसन अभ्यास शुरू करने के लिए स्टार्ट दबाएं', 'Press Start to begin guided sacred breathing')}
              </p>

              {/* Bottom Action Controls: Big Green Button + Reset Button (MATCHING USER'S IMAGE) */}
              <div className="flex items-center justify-center gap-3 w-full max-w-sm mb-2">
                {!isBreathingActive ? (
                  <button
                    type="button"
                    onClick={handleStartBreathwork}
                    className="flex-1 bg-[#5b8257] hover:bg-[#4d7049] text-white py-3 px-5 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                    <span>{l('प्राणायाम शुरू करें', 'Start Breathwork')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopBreathwork}
                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white py-3 px-5 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                    <span>{l('विश्राम दें', 'Pause')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsBreathingActive(false);
                    stopCue();
                    setBreathCyclesDone(0);
                    toast(l('चक्र रीसेट किए गए', 'Cycles reset'), { icon: '🔄' });
                  }}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#182332] hover:bg-[#203044] border border-[#26374a] text-gray-300 hover:text-white flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
                  title={l('चक्र रीसेट करें', 'Reset cycles')}
                >
                  <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>

              {/* Compact Ambient Acoustic Soundscapes */}
              <div className="pt-2.5 mt-2 border-t border-[#1E2E40] w-full flex items-center justify-center gap-2 flex-wrap text-xs">
                <span className="text-xs sm:text-xs text-gray-400 font-semibold flex items-center gap-1">
                  <Music className="w-3 h-3 text-sage" /> {l('नाद तरंग:', 'Soundscapes:')}
                </span>
                <button
                  type="button"
                  onClick={() => toggleAmbientSound('river')}
                  className={`px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold transition-all cursor-pointer ${
                    ambientTrack === 'river'
                      ? 'bg-sage text-white'
                      : 'bg-[#182332] text-gray-300 hover:bg-[#223247] border border-[#26374a]'
                  }`}
                >
                  🌊 {l('अलकनंदा', 'Alaknanda')}
                </button>
                <button
                  type="button"
                  onClick={() => toggleAmbientSound('om')}
                  className={`px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold transition-all cursor-pointer ${
                    ambientTrack === 'om'
                      ? 'bg-[#9A3F1A] text-white'
                      : 'bg-[#182332] text-gray-300 hover:bg-[#223247] border border-[#26374a]'
                  }`}
                >
                  🕉️ 136Hz {l('ॐ', 'Om')}
                </button>
                <button
                  type="button"
                  onClick={() => playSingingBowl(216, 4)}
                  className="px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold bg-[#182332] text-gray-300 hover:bg-[#223247] border border-[#26374a] transition-all cursor-pointer"
                >
                  🥣 {l('कांस्य कटोरा', 'Singing Bowl')}
                </button>
                {ambientTrack !== 'off' && (
                  <button
                    type="button"
                    onClick={() => toggleAmbientSound(ambientTrack)}
                    className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                    title={l('ध्वनि बंद करें', 'Mute audio')}
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 2: TRI-DOSHA BALANCE SCANNER (INTERACTIVE DIAL)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'dosha' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-warm-indigo border border-gray-200 dark:border-gray-800 rounded-3xl p-5 sm:p-8 shadow-xs">
              <div className="max-w-xl mx-auto text-center space-y-2 mb-6">
                <div className="w-12 h-12 rounded-2xl bg-gold-warm/20 text-gold-warm mx-auto flex items-center justify-center">
                  <Compass className="w-6 h-6" />
                </div>
                <h3 className="font-serif font-bold text-xl text-primary">
                  {l('त्रि-दोष संतुलन परीक्षण', 'Tri-Dosha Balance Scanner')}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300">
                  {l('प्रत्येक लक्षण के लिए विकल्प चुनें और अपने वात-पित्त-कफ संतुलन को जानें।', 'Touch the dial for each symptom to discover your current Vata-Pitta-Kapha bio-energy balance and Himalayan remedies.')}
                </p>
              </div>

              {/* 4 Interactive Touch Dials */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {DOSHA_QUESTIONS.map((q, qIdx) => (
                  <div key={q.id} className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-sage block">
                      {l(`प्रश्न ${qIdx + 1} / 4`, `Question ${qIdx + 1} of 4`)}
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-primary">
                      {isHindi ? q.questionHi : q.questionEn}
                    </h4>

                    <div className="space-y-1.5 pt-1">
                      {q.options.map((opt, optIdx) => {
                        const isChosen = doshaAnswers[q.id] === opt.dosha;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => handleSelectDoshaOption(q.id, opt.dosha)}
                            className={`w-full text-left p-2.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center justify-between ${
                              isChosen
                                ? 'bg-sage text-white border-sage shadow-xs'
                                : 'bg-white dark:bg-warm-indigo border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-sage/50'
                            }`}
                          >
                            <span>{isHindi ? opt.labelHi : opt.labelEn}</span>
                            {isChosen && <Check className="w-4 h-4 shrink-0 ml-2" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* REAL-TIME ANIMATED DOSHA BALANCE METER */}
              {doshaResult && (
                <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-serif font-bold text-base text-primary">
                        {l('आपका प्रकृतिक संतुलन', 'Your Bio-Energy Profile')}
                      </h4>
                      <span className="text-xs text-gray-500">
                        {l('प्रमुख दोष:', 'Dominant Dosha:')} <strong className="text-sage uppercase">{doshaResult.dominant}</strong>
                      </span>
                    </div>
                    <button
                      onClick={resetDosha}
                      className="text-xs text-gray-400 hover:text-gray-600 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> {l('पुनः जांचें', 'Re-scan')}
                    </button>
                  </div>

                  {/* Multi-Colored Segmented Meter */}
                  <div className="space-y-1.5">
                    <div className="h-4 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden flex">
                      <div
                        style={{ width: `${doshaResult.vataPct}%` }}
                        className="bg-sky-500 transition-all duration-500"
                        title={`Vata ${doshaResult.vataPct}%`}
                      />
                      <div
                        style={{ width: `${doshaResult.pittaPct}%` }}
                        className="bg-amber-500 transition-all duration-500"
                        title={`Pitta ${doshaResult.pittaPct}%`}
                      />
                      <div
                        style={{ width: `${doshaResult.kaphaPct}%` }}
                        className="bg-emerald-500 transition-all duration-500"
                        title={`Kapha ${doshaResult.kaphaPct}%`}
                      />
                    </div>
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-sky-500">{l('वात', 'Vata')}: {doshaResult.vataPct}%</span>
                      <span className="text-amber-500">{l('पित्त', 'Pitta')}: {doshaResult.pittaPct}%</span>
                      <span className="text-emerald-500">{l('कफ', 'Kapha')}: {doshaResult.kaphaPct}%</span>
                    </div>
                  </div>

                  {/* Tailored Ayurvedic Wisdom Card */}
                  <div className="bg-sage/10 border border-sage/30 rounded-2xl p-4 flex items-start gap-3">
                    <Leaf className="w-5 h-5 text-sage shrink-0 mt-0.5" />
                    <div className="text-xs text-primary space-y-1">
                      <strong className="font-bold text-sage block">
                        {doshaResult.dominant === 'vata'
                          ? l('वात शमन मार्गदर्शन', 'Vata Grounding Protocol')
                          : doshaResult.dominant === 'pitta'
                          ? l('पित्त शमन मार्गदर्शन', 'Pitta Cooling Protocol')
                          : l('कफ जागरण मार्गदर्शन', 'Kapha Energizing Protocol')}
                      </strong>
                      <p className="text-gray-600 dark:text-gray-300">
                        {doshaResult.dominant === 'vata'
                          ? l('गुनगुने तिल के तेल से मालिश (अभ्यंग), गरम ताजा भोजन लें और ठंडी हवा से बचें। तुलसी-अदरक काढ़े का सेवन करें और अनुलोम-विलोम करें।', 'Warm sesame oil self-massage (Abhyanga), warm cooked grains, avoid chilly dry winds, and drink Tulsi-Ginger infusion. Practice Anulom-Vilom.')
                          : doshaResult.dominant === 'pitta'
                          ? l('बुरांश पंखुड़ियों की चाय जैसे शीतल पेय और मीठे फल लें। अत्यधिक मिर्च-मसालों से बचें। भ्रामरी प्राणायाम और ध्यान करें।', 'Cooling drinks like Buransh petal tea, sweet fruits, avoid excessive spicy chilies. Practice Bhramari pranayama and meditation.')
                          : l('तिमूर और काली मिर्च से बने गरम पेय लें, गांव की पगडंडियों पर तेज चलें और भारी चिकने भोजन से बचें। कपालभाति का अभ्यास करें।', 'Warm spiced drinks with Timur and black pepper, brisk walking on village trails, avoid heavy oily dairy foods. Practice vigorous Kapalabhati.')}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 3: HIMALAYAN MARMA ACUPRESSURE STUDIO
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'marma' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Marma Point List */}
              <div className="lg:col-span-5 space-y-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500 block">
                  {l('हिमालयी मर्म बिंदु चुनें:', 'Select Himalayan Marma Point:')}
                </span>
                <div className="space-y-2">
                  {MARMA_POINTS.map((m) => {
                    const isSelected = selectedMarma.id === m.id;
                    return (
                      <div
                        key={m.id}
                        onClick={() => setSelectedMarma(m)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sage text-white border-sage shadow-xs'
                            : 'bg-white dark:bg-warm-indigo border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200 hover:border-sage/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-serif font-bold text-sm">{isHindi ? m.nameHi : m.name}</h4>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                            {isHindi ? m.locationHi : m.location}
                          </span>
                        </div>
                        <span className={`text-xs block mt-0.5 ${isSelected ? 'text-white/80' : 'text-gold-warm'}`}>
                          {isHindi ? m.categoryHi : m.category}
                        </span>
                        <p className={`text-xs mt-1 line-clamp-2 ${isSelected ? 'text-white/80' : 'text-gray-500'}`}>
                          {isHindi ? m.benefitsHi : m.benefits}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TACTILE 30-SECOND PRESSURE COACH */}
              <div className="lg:col-span-7 bg-white dark:bg-warm-indigo border border-gray-200 dark:border-gray-800 rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center shadow-xs relative overflow-hidden min-h-[460px]">
                <div className="max-w-md mx-auto space-y-2 mb-6">
                  <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-1 rounded-full bg-sage/15 text-sage">
                    {isHindi ? selectedMarma.locationHi : selectedMarma.location}
                  </span>
                  <h3 className="font-serif font-bold text-xl text-primary">
                    {isHindi ? selectedMarma.nameHi : selectedMarma.name}
                  </h3>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {isHindi ? selectedMarma.instructionHi : selectedMarma.instruction}
                  </p>
                </div>

                {/* Tactile Pressure Orb with Pulse Rings */}
                <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center mb-6">
                  {marmaPressing && (
                    <>
                      <div className="absolute inset-0 rounded-full border-2 border-sage/40 animate-ripple pointer-events-none" />
                      <div className="absolute inset-4 rounded-full border border-gold-warm/40 animate-ping pointer-events-none" />
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (!marmaPressing) {
                        setMarmaPressing(true);
                      } else {
                        setMarmaPressing(false);
                      }
                    }}
                    className={`w-44 h-44 sm:w-48 sm:h-48 rounded-full shadow-xl flex flex-col items-center justify-center transition-all cursor-pointer ${
                      marmaPressing
                        ? 'bg-gradient-to-tr from-sage via-emerald-600 to-teal-500 text-white scale-105 shadow-emerald-500/30'
                        : 'bg-gradient-to-tr from-gold-warm via-amber-500 to-sage text-primary hover:scale-102 shadow-amber-500/20'
                    }`}
                  >
                    <Heart className={`w-8 h-8 mb-1 ${marmaPressing ? 'animate-pulse text-white' : 'text-primary'}`} />
                    <span className="text-2xl font-serif font-bold">
                      {marmaPressing ? `${marmaTimeLeft}s` : l('दबाकर रखें', 'Press & Hold')}
                    </span>
                    <span className="text-xs font-bold uppercase opacity-85 mt-1">
                      {marmaPressing ? l('गहरी सांस लें', 'Breathe Deeply') : l('उत्तेजित करने के लिए स्पर्श करें', 'Tap to Stimulate')}
                    </span>
                  </button>
                </div>

                {/* Key Benefits Card */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-3.5 max-w-sm text-left flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-sage shrink-0 mt-0.5" />
                  <div className="text-xs text-gray-600 dark:text-gray-300">
                    <strong className="text-primary block font-bold">{l('चिकित्सीय लाभ:', 'Clinical Benefit:')}</strong>
                    {isHindi ? selectedMarma.benefitsHi : selectedMarma.benefits}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 4: ALPINE HERBARIUM & LIVE TEA BREW KETTLE
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'herbs' && (
          <div className="space-y-6">

            {/* ── ALPINE HERBAL BREW VISUAL HERO CARD ── */}
            <div className="relative rounded-3xl overflow-hidden shadow-md border border-amber-500/30 bg-gradient-to-br from-amber-950/90 via-[#1E2A43] to-primary text-white">
              <div className="relative h-60 sm:h-72 w-full overflow-hidden group">
                <img
                  src="/assets/wellness/herbal_brew.jpg"
                  alt={l('हिमालयी पारंपरिक चाय व काढ़ा', 'Himalayan Traditional Tea and Decoction')}
                  className="w-full h-full object-cover object-center filter brightness-95 contrast-105 group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex flex-col justify-end p-4 sm:p-6">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-600/90 text-white text-xs sm:text-xs font-extrabold uppercase tracking-wider mb-1.5 w-fit shadow-md">
                    <span>{l('🫖 पहाड़ी रसोई काढ़ा', '🫖 Mountain Hearth Brew')}</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl md:text-3xl font-serif font-bold text-white leading-tight drop-shadow-md">
                    {isHindi ? selectedTea.hindiTitle : selectedTea.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-xl leading-relaxed drop-shadow-sm">
                    {isHindi ? (selectedTea.benefitsHi || selectedTea.benefits) : selectedTea.benefits}
                  </p>
                </div>

                {/* 1-Tap Voice Guide Button for Illiterate Users */}
                <button
                  onClick={() => speakCue(selectedTea.spokenGuide || `${selectedTea.title}. ${selectedTea.benefits}`, 'hi-IN')}
                  className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-lg active:scale-95 transition-all cursor-pointer"
                  title={l('पूरी चाय विधि आवाज़ में सुनें', 'Listen to full recipe audio')}
                >
                  <Volume2 className="w-4 h-4 animate-bounce" />
                  <span>{l('🔊 विधि सुनें', '🔊 Listen Guide')}</span>
                </button>
              </div>

              {/* 4-Step Visual Brewing Pictograms for Low-Literacy / Illiterate Users */}
              <div className="p-3.5 sm:p-4 bg-white dark:bg-[#131E2B] text-primary dark:text-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-t border-amber-500/20 text-center">
                <div className="p-2 sm:p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">💧</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('1. पानी उबालें', '1. Boil Water')}</span>
                  <span className="text-xs text-muted">{l('1 कप पानी', '1 Cup Water')}</span>
                </div>
                <div className="p-2 sm:p-2.5 rounded-xl bg-sage/10 border border-sage/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">🌿</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('2. जड़ी-बूटी डालें', '2. Add Herbs')}</span>
                  <span className="text-xs text-muted">{l('पत्ती व अदरक', 'Leaves & Ginger')}</span>
                </div>
                <div className="p-2 sm:p-2.5 rounded-xl bg-gold-warm/10 border border-gold-warm/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">⏱️</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('3. धीमी आंच पर ढकें', '3. Simmer & Cover')}</span>
                  <span className="text-xs text-muted">{l('1-2 मिनट भाप', '1-2 Min Steam')}</span>
                </div>
                <div className="p-2 sm:p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl mb-0.5">☕</span>
                  <span className="text-xs font-bold text-primary dark:text-white">{l('4. गुनगुना पिएं', '4. Sip Warm')}</span>
                  <span className="text-xs text-muted">{l('सुकून का घूंट', 'Sip of Peace')}</span>
                </div>
              </div>
            </div>
            
            {/* Live Tea Brew Steeping Assistant */}
            <div className="bg-gradient-to-r from-amber-500/10 via-gold-warm/10 to-sage/10 dark:from-[#131E2B] dark:to-[#131E2B] border border-gold-warm/30 rounded-3xl p-5 sm:p-7 shadow-xs">
              <div className="space-y-4">
                
                {/* Recipe Selection Tabs */}
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-muted block mb-2">
                    {l('काढ़ा या चाय का प्रकार चुनें:', 'Select Tea or Decoction Recipe:')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {TEA_RECIPES.map((recipe) => (
                      <button
                        key={recipe.id}
                        onClick={() => setSelectedTea(recipe)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] ${
                          selectedTea.id === recipe.id
                            ? 'bg-[#9A3F1A] text-white shadow-xs ring-2 ring-terracotta/40 font-extrabold'
                            : 'bg-surface border border-border-subtle text-secondary hover:border-terracotta/50'
                        }`}
                      >
                        {isHindi ? recipe.hindiTitle : recipe.title}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Active Recipe Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-gray-200/60 dark:border-gray-800">
                  <div>
                    <h4 className="font-serif font-bold text-base sm:text-lg text-primary">
                      {isHindi ? selectedTea.hindiTitle : selectedTea.title}
                    </h4>
                    <p className="text-xs text-muted dark:text-muted mt-0.5">
                      {isHindi ? (selectedTea.benefitsHi || selectedTea.benefits) : selectedTea.benefits}
                    </p>
                  </div>
                  <button
                    onClick={() => speakCue(selectedTea.spokenGuide || selectedTea.benefits, 'hi-IN')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gold-warm/15 hover:bg-gold-warm/25 text-gold-warm font-bold text-xs w-fit cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" /> <span>{l('विधि सुनें', 'Listen')}</span>
                  </button>
                </div>

                {/* Interactive Ingredients Badges (Tap to Speak for Illiterate Users) */}
                <div>
                  <span className="text-xs font-bold text-muted block mb-1.5">
                    {l('आवश्यक सामग्री (किसी भी जड़ी-बूटी को सुनकर जानें):', 'Required Ingredients (Tap any herb to listen):')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedTea.herbs.map((h, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => speakCue(`${h}: Is chai mein ${h} daal kar gunguna ubaalein.`, 'hi-IN')}
                        className="bg-sage/15 hover:bg-sage/25 text-sage dark:text-booti-glow px-3 py-1.5 rounded-xl text-xs font-bold border border-sage/30 flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                      >
                        <span>🌿</span>
                        <span>{h}</span>
                        <Volume2 className="w-3 h-3 opacity-70" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Steeping Controls */}
                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-gray-200/60 dark:border-gray-800">
                  <button
                    onClick={() => setTeaBrewing(!teaBrewing)}
                    className={`px-5 py-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-md transition-all active:scale-95 min-h-[44px] ${
                      teaBrewing ? 'bg-amber-500 text-white animate-pulse' : 'bg-sage text-white hover:bg-sage/90'
                    }`}
                  >
                    {teaBrewing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                    <span>{teaBrewing ? l(`उबाल आ रहा है (${teaSecondsLeft}s)`, `Steeping (${teaSecondsLeft}s)`) : l(`काढ़ा पकाना शुरू करें (${selectedTea.steepSeconds}s)`, `Start Brew (${selectedTea.steepSeconds}s)`)}</span>
                  </button>

                  <button
                    onClick={() => {
                      handleDrinkWater(wellnessStats.waterGlassesToday);
                      toast.success(l('चाय पीकर जल साधना में दर्ज किया गया!', 'Tea logged to hydration log!'), { icon: '☕' });
                    }}
                    className="px-4 py-3 bg-white dark:bg-warm-indigo border border-gray-200 dark:border-gray-700 rounded-2xl text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-300 hover:bg-gold-warm/20 flex items-center gap-1.5 cursor-pointer active:scale-95 min-h-[44px]"
                  >
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>{l('कप पिएं', 'Log Cup')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Alpine Herbarium Cards with Audio Guidance */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-primary">
                    {l('हिमालयी जड़ी-बूटी ज्ञान', 'Sacred Himalayan Herbarium')}
                  </h3>
                  <p className="text-xs text-muted dark:text-muted">
                    {l('किसी भी जड़ी-बूटी के स्पीकर बटन को दबाकर उसकी उपयोगिता सुनें:', 'Tap speaker icon on any herb to listen to its benefits:')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {HIMALAYAN_HERBS.map((herb) => (
                  <div
                    key={herb.id}
                    className="bg-white dark:bg-warm-indigo border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-2.5 shadow-xs hover:border-sage transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xl">{herb.icon || '🌿'}</span>
                        <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sage/15 text-sage dark:text-booti-glow">
                          {isHindi ? herb.tagHi : herb.tag}
                        </span>
                      </div>
                      <button
                        onClick={() => speakCue(herb.hindiSpoken || `${herb.name}. ${herb.benefit}. Pahaadi vidhi: ${herb.recipe}`, 'hi-IN')}
                        className="p-1.5 rounded-xl bg-gold-warm/15 hover:bg-gold-warm/25 text-gold-warm transition-all cursor-pointer"
                        title={l('जड़ी-बूटी की जानकारी सुनें', 'Listen to herb details')}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <h4 className="font-serif font-bold text-sm sm:text-base text-primary">{isHindi ? herb.nameHi : herb.name}</h4>
                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
                        {isHindi ? herb.benefitHi : herb.benefit}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-100 dark:border-gray-800 text-xs space-y-1">
                      <div className="text-gold-warm font-semibold">
                        🍵 <strong>{l('पहाड़ी विधि:', 'Pahadi Method:')}</strong> {isHindi ? herb.recipeHi : herb.recipe}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 5: MULTI-TRACK SOUND SANCTUARY MIXER
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'sound' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-warm-indigo border border-gray-200 dark:border-gray-800 rounded-3xl p-6 sm:p-8 shadow-xs">
              <div className="max-w-xl mx-auto text-center space-y-2 mb-6">
                <div className="w-12 h-12 rounded-2xl bg-gold-warm/20 text-gold-warm mx-auto flex items-center justify-center">
                  <Music className="w-6 h-6" />
                </div>
                <h3 className="font-serif font-bold text-xl text-primary">
                  {l('ध्वनि चिकित्सा मिक्सर', 'Vedic Naad Sanctuary Console')}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300">
                  {l('बिना इंटरनेट के सीधे आपके ब्राउज़र में निर्मित शुद्ध ध्वनिक आवृत्तियाँ।', 'Pure acoustic harmonic frequencies generated directly in your browser without internet streaming.')}
                </p>
              </div>

              {/* 5 Sound Generators Console */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                
                {/* 1. Alaknanda Stream */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🌊</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('अलकनंदा जलधारा', 'Alaknanda Stream')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('पहाड़ी नदी की शांतिदायक कल-कल ध्वनि।', 'Low-pass filtered pink noise mimicking mountain waters.')}</p>
                  </div>
                  <button
                    onClick={() => toggleAmbientSound('river')}
                    className={`w-full py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${ambientTrack === 'river' ? 'bg-red-500 text-white' : 'bg-sage text-white hover:bg-sage/90'}`}
                  >
                    {ambientTrack === 'river' ? l('जलधारा बंद करें', 'Stop Stream') : l('जलधारा चलाएं', 'Play Stream')}
                  </button>
                </div>

                {/* 2. 136.1Hz Cosmic Om */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🕉️</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">136.1Hz {l('ब्रह्मांडीय ॐ', 'Cosmic Om')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('मानसिक शांति और ध्यान के लिए ॐ नाद।', 'Sanskrit planetary tuning frequency for somatic calm.')}</p>
                  </div>
                  <button
                    onClick={() => toggleAmbientSound('om')}
                    className={`w-full py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${ambientTrack === 'om' ? 'bg-[#B42824] text-white' : 'bg-[#9A3F1A] text-white hover:bg-[#823415]'}`}
                  >
                    {ambientTrack === 'om' ? l('ध्वनि बंद करें', 'Stop Drone') : l('निरंतर ॐ', 'Continuous Om')}
                  </button>
                </div>

                {/* 3. Singing Bowls */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🥣</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('तिब्बती कांस्य कटोरा', 'Tibetan Singing Bowl')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('216Hz अनाहत चक्र आवृत्ति।', '216Hz Anahata frequency with acoustic overtones.')}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => playSingingBowl(216, 5.0)}
                      className="flex-1 bg-forest text-white py-2 rounded-xl text-xs font-bold hover:bg-forest-hover cursor-pointer"
                    >
                      {l('एक बार बजाएं', 'Strike Once')}
                    </button>
                    <button
                      onClick={() => toggleAmbientSound('bowls')}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer ${ambientTrack === 'bowls' ? 'bg-[#B42824] text-white' : 'bg-forest-subtle text-forest dark:text-sage'}`}
                    >
                      {ambientTrack === 'bowls' ? l('रोकें', 'Stop') : l('लूप पर चलाएं', 'Loop')}
                    </button>
                  </div>
                </div>

                {/* 4. Pahadi Temple Bells */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🔔</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('पीतल की मंदिर घंटी', 'Brass Temple Bell')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('मानसिक स्पष्टता और चेतना जागृति हेतु घंटी ध्वनि।', 'Pure brass bell chime for awakening mental clarity.')}</p>
                  </div>
                  <button
                    onClick={() => playTempleBell(852, 4.0)}
                    className="w-full bg-[#9A3F1A] text-white py-2 rounded-xl text-xs font-bold hover:bg-[#823415] cursor-pointer"
                  >
                    {l('घंटी बजाएं', 'Ring Bell')}
                  </button>
                </div>

                {/* 5. Himalayan Pine Wind */}
                <div className="bg-mist dark:bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-center space-y-3">
                  <span className="text-3xl block">🌲</span>
                  <div>
                    <h4 className="font-serif font-bold text-sm text-primary">{l('देवदार की हवा', 'Alpine Pine Wind')}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{l('अनिद्रा और तनाव मुक्ति के लिए मंद बयार।', 'Soft rustling pine needle breeze for insomnia.')}</p>
                  </div>
                  <button
                    onClick={() => toggleAmbientSound('wind')}
                    className={`w-full py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${ambientTrack === 'wind' ? 'bg-red-500 text-white' : 'bg-sage text-white hover:bg-sage/90'}`}
                  >
                    {ambientTrack === 'wind' ? l('हवा बंद करें', 'Stop Wind') : l('हवा चलाएं', 'Play Breeze')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 6: YOGASHALA (POSTURE CAMERA AI & ASANAS)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'yoga' && (
          <div className="space-y-6">
            <WellnessReminderStrip
              category="yoga"
              defaultTime="06:30"
              defaultTitle={l('दैनिक योग और आसन अभ्यास', 'Daily Yoga & Posture Practice')}
              defaultBody={l('ताड़ासन व दैनिक योग सत्र का समय हो गया है।', 'Time for your daily guided yoga & stretching session.')}
            />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Asana Selection Carousel */}
              <div className="lg:col-span-4 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500 block">
                  {l('आसन चुनें:', 'Select Asana:')}
                </span>
                <div className="space-y-2">
                  {YOGA_ASANAS.map((asana) => {
                    const isSelected = selectedAsana.id === asana.id;
                    const asanaDisplayName = isHindi
                      ? (asana.hindiName ? asana.hindiName.replace(/\s*\(.*?\)/, '') : asana.name)
                      : asana.name.replace(/\s*\(.*?\)/, '');
                    const diffText = isHindi
                      ? (asana.difficulty === 'Beginner' ? 'सरल' : asana.difficulty === 'Intermediate' ? 'मध्यम' : 'उन्नत')
                      : asana.difficulty;
                    return (
                      <button type="button" aria-pressed={isSelected}
                        key={asana.id}
                        onClick={() => {
                          remainingMs.current = 0;
                          setSelectedAsana(asana);
                          setAlignmentScore(null);
                          setPostureChecks([]);
                          resetPoseSmoothing();
                          setHoldTimerSec(asana.targetHoldsSec);
                          setIsHoldingPose(false);
                        }}
                        className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'bg-sage text-white border-sage shadow-xs'
                            : 'bg-white dark:bg-warm-indigo border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200 hover:border-sage/50'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-serif font-bold text-sm">{asanaDisplayName}</h4>
                            <span className={`text-xs px-1.5 py-0.2 rounded font-sans font-bold uppercase ${isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                              {diffText}
                            </span>
                          </div>
                          <p className={`text-xs mt-0.5 line-clamp-1 ${isSelected ? 'text-white/80' : 'text-gray-500'}`}>
                            {asana.benefits || asana.keyFocus}
                          </p>
                        </div>
                        <span className={`text-xs font-bold shrink-0 ml-2 ${isSelected ? 'text-white' : 'text-sage'}`}>
                          {asana.targetHoldsSec}s
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Target Joint Alignment & Key Focus Info */}
                <div className="bg-white dark:bg-warm-indigo border border-gray-200 dark:border-gray-800 rounded-2xl p-4 text-xs space-y-2.5">
                  <div>
                    <strong className="font-bold text-gray-700 dark:text-gray-300 block mb-0.5">
                      {l('मुद्रा संरेखण मुख्य बिंदु:', 'Key Alignment Focus:')}
                    </strong>
                    <p className="text-gray-600 dark:text-gray-400 text-xs leading-relaxed">
                      {selectedAsana.keyFocus}
                    </p>
                  </div>

                  {selectedAsana.precautions && (
                    <div className="pt-2 border-t border-gray-100 dark:border-gray-800 text-xs text-gold-warm">
                      ⚠️ <strong>{l('सावधानी:', 'Precautions:')}</strong> {selectedAsana.precautions}
                    </div>
                  )}
                </div>
              </div>

              {/* Live Camera Viewport */}
              <div className="lg:col-span-8 space-y-4">
                <div className="rounded-2xl border border-border-subtle bg-surface p-4 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-44">
                    <h3 className="font-semibold">{l('कैमरे की स्थिति', 'Camera positioning')}</h3>
                    <p className="mt-1 text-sm text-secondary">{cameraCue}</p>
                  </div>
                  <button type="button" aria-pressed={cameraVoice}
                    onClick={() => cameraVoice ? silenceCamera() : setCameraVoice(true)}
                    className="btn-secondary min-h-12 px-3 rounded-xl text-sm font-semibold">
                    {cameraVoice ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
                    {l('बोलकर मार्गदर्शन', 'Spoken guide')} · {cameraVoice ? l('चालू', 'On') : l('बंद', 'Off')}
                  </button>
                </div>
                <div className="yoga-view relative aspect-4/3 w-full bg-black rounded-3xl overflow-hidden border-2 border-gray-200 dark:border-gray-800 shadow-sm flex items-center justify-center">
                  
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] ${isCameraActive ? 'opacity-100' : 'opacity-0'}`}
                  />

                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={480}
                    className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] pointer-events-none z-10 ${isCameraActive ? 'opacity-100' : 'opacity-0'}`}
                  />

                  <div aria-hidden="true" className="yoga-frame" data-tracked={isCameraActive && framing === 'visible'}>
                    <i /><i /><i /><i />
                  </div>

                  {poseModelLoading && (
                    <div className="absolute inset-0 bg-black/85 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-6 text-center text-white">
                      <div className="w-12 h-12 border-3 border-sage border-t-transparent rounded-full animate-spin mb-4" />
                      <h4 className="font-bold text-sm text-white font-serif">
                        {l('AI मॉडल लोड हो रहा है...', 'Loading AI model...')}
                      </h4>
                      <p className="text-xs text-white/70 mt-1 max-w-xs">
                        {l('रीयल-टाइम कंकाल ट्रैकिंग मॉडल प्रारंभ हो रहा है...', 'Initializing real-time skeletal tracking model...')}
                      </p>
                    </div>
                  )}

                  {!isCameraActive && (
                    <div className="text-center p-6 space-y-3 z-10">
                      <div className="camera-beacon relative w-16 h-16 rounded-3xl bg-white/10 mx-auto flex items-center justify-center text-white/70">
                        <Camera className="w-8 h-8" />
                      </div>
                      <h4 className="text-white font-serif font-bold text-lg">{l('AI योग मुद्रा कैमरा', 'AI Posture Camera')}</h4>
                      <p className="text-xs text-white/60 max-w-sm mx-auto">
                        {l('रीयल-टाइम में अपने जोड़ और मुद्राओं की जांच करने के लिए कैमरा चालू करें, या अभ्यास के चरण पढ़ें।', 'Turn on your camera to check joint angles in real time, or read the camera-free practice steps.')}
                      </p>
                      <div className="flex items-center justify-center gap-3 pt-2">
                        <button
                          disabled={poseModelLoading}
                          onClick={startCamera}
                          className="bg-sage hover:bg-sage/90 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md"
                        >
                          <Camera className="w-4 h-4" /> {l('कैमरा चालू करें', 'Start Camera')}
                        </button>
                        <button
                          onClick={() => setShowPracticeSteps(value => !value)}
                          aria-expanded={showPracticeSteps}
                          className="bg-white/20 hover:bg-white/30 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" /> {l('अभ्यास के चरण', 'Practice steps')}
                        </button>
                      </div>
                    </div>
                  )}

                  {isCameraActive && (
                    <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
                      <div className="bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-xl text-white flex items-center gap-2 border border-white/10">
                        <span className={`w-2 h-2 rounded-full ${alignmentScore === 100 ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`} />
                        <span className="text-xs font-bold">{alignmentScore === null ? l('पूरा शरीर दिखाएं', 'Tracking unavailable') : l('जोड़ों की जांच', 'Alignment checks') + ' · ' + postureChecks.filter(check => check.passed).length + '/' + postureChecks.length}</span>
                      </div>

                      <div className="bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-xl text-white flex items-center gap-2 border border-white/10">
                        <Clock className="w-3.5 h-3.5 text-gold-warm" />
                        <span className="text-xs font-bold">{isHoldingPose && alignmentScore !== 100 ? l('ठहराव रुका', 'Hold paused') : l('ठहराव', 'Hold')}: {holdTimerSec}s</span>
                      </div>
                    </div>
                  )}

                  {isCameraActive && (
                    <div className="absolute bottom-3 left-3 right-3 z-20 bg-black/80 backdrop-blur-md p-3 rounded-2xl border border-white/15 text-white flex items-center justify-between gap-3">
                      <div className="text-xs">
                        <span className="text-xs text-emerald-400 font-bold uppercase block">{l('AI प्रशिक्षक:', 'AI Instructor:')}</span>
                        <span className="leading-snug">{alignmentScore === null ? l('पूरा शरीर कैमरे में दिखाएं।', 'Step back so your joints are visible.') : feedbackMessage}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isHoldingPose ? (
                          <button
                            onClick={() => {
                              if (remainingMs.current <= 0) remainingMs.current = selectedAsana.targetHoldsSec * 1000;
                              setIsHoldingPose(true);
                              playSingingBowl(216, 2);
                            }}
                            disabled={alignmentScore !== 100}
                            className="disabled:opacity-50 bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            {l('ठहराव शुरू करें', 'Start Hold')}
                          </button>
                        ) : (
                          <button
                            onClick={() => setIsHoldingPose(false)}
                            className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            {l('रोकें', 'Pause')}
                          </button>
                        )}
                        <button
                          onClick={stopCamera}
                          className="bg-red-500/80 hover:bg-red-600 text-white p-1.5 rounded-xl cursor-pointer"
                          title={l('कैमरा बंद करें', 'Stop Camera')}
                        >
                          <CameraOff className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {isCameraActive && (
                  <div aria-hidden="true" className="h-1.5 rounded-full overflow-hidden bg-sage-wash">
                    <div className="hold-progress h-full bg-sage origin-left" style={{
                      transform: 'scaleX(' + (1 - holdTimerSec / selectedAsana.targetHoldsSec) + ')',
                    }} />
                  </div>
                )}
                {showPracticeSteps && (
                  <div className="care-panel rounded-2xl bg-surface p-5 border border-border-subtle">
                    <h3 className="font-bold">{selectedAsana.name}</h3>
                    <ol className="list-decimal pl-5 mt-2 space-y-2">{selectedAsana.steps.map(step => <li key={step}>{step}</li>)}</ol>
                  </div>
                )}
                {isCameraActive && postureChecks.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {postureChecks.map((chk, i) => (
                      <div
                        key={i}
                        className={`text-xs px-3 py-1.5 rounded-xl border flex items-center gap-1.5 ${
                          chk.passed
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {chk.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                        <span>{chk.name}: <strong>{chk.current}</strong></span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 7: CURATED WELLNESS JOURNEYS (DAILY FLOW)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'flow' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[...WELLNESS_JOURNEYS]
                .sort((a, b) =>
                  a.id === timeSlotInfo.recommendedJourneyId
                    ? -1
                    : b.id === timeSlotInfo.recommendedJourneyId
                      ? 1
                      : 0,
                )
                .map((journey) => {
                  const Icon = journey.icon;
                  const isRecommendedNow = journey.id === timeSlotInfo.recommendedJourneyId;
                  return (
                  <div
                    key={journey.id}
                    className={`bg-white dark:bg-warm-indigo rounded-3xl p-5 flex flex-col justify-between shadow-xs transition-all ${
                      isRecommendedNow
                        ? 'border-2 border-sage ring-2 ring-sage/20'
                        : 'border border-gray-200 dark:border-gray-800 hover:border-sage'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3 gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold uppercase tracking-wider bg-sage/15 text-sage dark:text-booti-glow px-2.5 py-1 rounded-full">
                            {isHindi ? journey.badgeHi : journey.badge}
                          </span>
                          {isRecommendedNow && (
                            <span className="text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                              {l('अभी उपयुक्त', 'Recommended Now')}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold text-gray-500 flex items-center gap-1 shrink-0">
                          <Clock className="w-3.5 h-3.5" /> {journey.duration}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 rounded-2xl bg-gold-warm/20 text-gold-warm flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="font-serif font-bold text-base text-primary">
                          {isHindi ? journey.titleHi : journey.title}
                        </h3>
                      </div>

                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-2 leading-relaxed">
                        {isHindi ? journey.descriptionHi : journey.description}
                      </p>

                      <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                        <span className="text-xs uppercase font-bold text-gray-400 block">{l('दैनिक अभ्यास क्रम:', 'Himalayan Protocol:')}</span>
                        {journey.steps.map((st, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-xs text-primary dark:text-muted">
                            <span className="w-4 h-4 rounded-full bg-sage/20 text-sage text-xs font-bold flex items-center justify-center">
                              {idx + 1}
                            </span>
                            <span>{isHindi ? st.titleHi : st.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        const firstStep = journey.steps[0];
                        handleTabChange(firstStep.type);
                        toast.success(`Starting ${isHindi ? journey.titleHi : journey.title}!`);
                      }}
                      className="mt-5 w-full bg-sage hover:bg-sage/90 text-white py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{l('यह अभ्यास शुरू करें', 'Start Journey')}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Sub-view Footer: Back to Hub */}
        {activeTab !== 'hub' && (
          <div className="pt-6 border-t border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <p className="text-xs text-muted">
              {l('सत्र समाप्त हुआ? अन्य अभ्यासों के लिए आरोग्यशाला हब पर लौटें।', 'Session complete? Return to the Wellness Hub for more practices.')}
            </p>
            <button
              onClick={() => handleTabChange('hub')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sage/10 hover:bg-sage/20 text-sage dark:text-booti-glow font-bold text-xs sm:text-sm transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{l('← आरोग्यशाला हब पर वापस जाएं', '← Back to Wellness Hub')}</span>
            </button>
          </div>
        )}

      </div>

      {/* Accessible Yoga Completion Dialog */}
      <Dialog open={showCompletionModal} onOpenChange={setShowCompletionModal}>
        <DialogContent className="max-w-sm text-center p-6 sm:p-8 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-tier-green-bg text-tier-green-text border border-tier-green-border mx-auto flex items-center justify-center">
            <Trophy className="w-8 h-8" />
          </div>
          <DialogHeader className="text-center sm:text-center">
            <DialogTitle>{l('अभ्यास पूर्ण हुआ!', 'Session Complete!')}</DialogTitle>
            <DialogDescription>
              {l(
                `आपने सफलतापूर्वक ${isHindi ? (selectedAsana.hindiName ? selectedAsana.hindiName.replace(/\s*\(.*?\)/, '') : selectedAsana.name) : selectedAsana.name.replace(/\s*\(.*?\)/, '')} का ${selectedAsana.targetHoldsSec} सेकंड तक अभ्यास किया।`,
                `You successfully held ${selectedAsana.name.replace(/\s*\(.*?\)/, '')} for ${selectedAsana.targetHoldsSec} seconds.`
              )}
            </DialogDescription>
          </DialogHeader>
          <button
            type="button"
            onClick={() => setShowCompletionModal(false)}
            className="btn-primary w-full py-3 rounded-xl font-bold text-sm cursor-pointer min-h-[48px]"
          >
            {l('जारी रखें', 'Continue')}
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
