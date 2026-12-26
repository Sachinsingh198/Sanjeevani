import { useJournal } from '../journey/JournalProvider';
import PhotoTarget, { FramingArt } from '../components/PhotoTarget';
import '../components/studio.css';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Eye, Upload, Volume2, PhoneCall, Activity, Layers, FlaskConical } from 'lucide-react';
import toast from 'react-hot-toast';
import { speakText } from '../api/voiceClient';
import { runEdgeDiagnosticScreening, downloadAbdmFhirBundle } from '../api/screeningClient';
import BackButton from '../components/BackButton';
import VideoGuidePlayer from '../components/VideoGuidePlayer';
import { useLanguage } from '../context/LanguageContext';
import { useEmergency } from '../context/EmergencyContext';
import { Button } from '../design-system/primitives/Button';

const formatDate = (date) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Screening() {
  const { add } = useJournal();
  const { lang, l, isEnglish } = useLanguage();
  const { openEmergencyModal } = useEmergency();
  const [screeningType, setScreeningType] = useState('ANEMIA');
  const [center, setCenter] = useState({ x:50, y:50, size:4 });
  const [preview, setQuality] = useState(null);
  const quality = preview?.status;
  const [confirmed, confirm] = useState(false);
  const [rear, setRear] = useState(false);
  const updateCenter = value => { setCenter(value); confirm(false); setScreeningError(null); };
  const [selectedFile, setSelectedFile] = useState(null);
  const [reference,compare]=useState(null)
  const [selectedImage, setSelectedImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [symptomNote, setSymptomNote] = useState('');
  const [symptomDate, setSymptomDate] = useState('');
  const [result, setResult] = useState(null);

  const [showAnnotated, setShowAnnotated] = useState(true);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isDemoSample, setIsDemoSample] = useState(false);
  const [screeningError, setScreeningError] = useState(null);

  // Live camera enhancements: lighting meter & capture countdown
  const cameraRequest = useRef(0);
  const meter = useRef(null);
  const [brightness, setBrightness] = useState(null);
  const lightingLabel = brightness == null ? l('रोशनी का माप उपलब्ध नहीं', 'Brightness unavailable')
    : brightness < 65 ? l('कम रोशनी', 'Low brightness')
    : brightness > 215 ? l('तेज़ रोशनी', 'High brightness')
    : l('मध्यम रोशनी', 'Moderate brightness');

  function sampleImage(image) {
    try {
      if (!meter.current) {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 36;
        meter.current = canvas.getContext('2d', { willReadFrequently: true });
      }
      const ctx = meter.current;
      ctx.drawImage(image, 0, 0, 48, 36);
      const { data } = ctx.getImageData(0, 0, 48, 36);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        sum += data[i] * .299 + data[i+1] * .587 + data[i+2] * .114;
      }
      setBrightness(Math.round(sum / (data.length / 4)));
    } catch {
      setBrightness(null);
    }
  }
  const [countdown, setCountdown] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [showCaptureVideo, setShowCaptureVideo] = useState(false);

  const photoRef = useRef(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const lightingIntervalRef = useRef(null);
  const countdownTimerRef = useRef(null);

  // Screening modalities metadata
  const modalities = {
    ANEMIA: {
      title: l('निचली पलक', 'Lower eyelid'),
      icon: Eye,
      guideText: l('आंख की नीचे वाली पलक को हल्के से नीचे खींचिए ताकि गुलाबी हिस्सा साफ दिखे। प्राकृतिक रोशनी में बिना फ्लैश के फोटो लें।', 'Gently pull down lower eyelid to expose the pink conjunctiva. Capture in natural daylight without flash.'),
    },
    JAUNDICE: {
      title: l('आँख का सफ़ेद भाग', 'Eye white'),
      icon: Activity,
      guideText: l('आंख के सफेद भाग की साफ तस्वीर लें। सूरज की प्राकृतिक रोशनी में कैमरे के सामने सीधे देखें।', 'Capture a clear image of the white of the eye. Look straight at the camera in natural daylight.'),
    },
    ORAL: {
      title: l('मुँह', 'Mouth'),
      icon: FlaskConical,
      guideText: l('मुंह खोल कर गाल के अंदर की दीवार या जीभ पर बने सफेद धब्बे पर कैमरा फोकस करें।', 'Open mouth and focus camera clearly on inner cheek or tongue lesion.'),
    },
    SKIN: {
      title: l('त्वचा', 'Skin'),
      icon: Layers,
      guideText: l('प्रभावित त्वचा के क्षेत्र को साफ रोशनी में रखें। दाद या चकत्ते के घेरे को केंद्रित करें।', 'Keep the affected skin area in bright light. Center the lesion in frame.'),
    }
  };

  // Stop webcam stream when unmounting or toggling off
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && streamRef.current) stopCamera();
      else if (document.hidden) cameraRequest.current++;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopCamera();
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
        sampleImage(videoRef.current);
      }, 600);
    } else {
      if (lightingIntervalRef.current) clearInterval(lightingIntervalRef.current);
    }
  }, [isCameraActive]);

  const stopCamera = () => {
    cameraRequest.current++;
    setBrightness(null);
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
    const id = ++cameraRequest.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: rear ? 'environment' : 'user' },
      });
      if (id !== cameraRequest.current || document.hidden) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', stopCamera, { once: true });
      streamRef.current = stream;
      setIsCameraActive(true);
      setSelectedImage(null);
      setSelectedFile(null);
      setResult(null);
      toast.success(l('कैमरा सक्रिय हुआ', 'Camera activated', 'Camera sakriya hua'));
    } catch (err) {
      if (id !== cameraRequest.current) return;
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
    if (videoRef.current?.readyState < 2 || !videoRef.current) return;
    const id = cameraRequest.current;
    const v = videoRef.current;
    const width = v.videoWidth || 640;
    const height = v.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(v, 0, 0, width, height);

    canvas.toBlob((blob) => {
      if (blob && id === cameraRequest.current) {
        setSelectedFile(blob);
        setSelectedImage(URL.createObjectURL(blob));
        setIsDemoSample(false);
        setResult(null);
        stopCamera();
        toast.success(l('तस्वीर ले ली गई', 'Photo captured', 'Tasveer capture kar li gayi'));
      }
    }, 'image/png');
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
        }, 1000);
        countdownTimerRef.current = step1;
      }, 1000);
      countdownTimerRef.current = step2;
    }, 1000);
    countdownTimerRef.current = step3;
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      requestId.current++;
      stopCamera();
      setSelectedFile(file);
      setSelectedImage(URL.createObjectURL(file));
      setIsDemoSample(false);
      setResult(null);
      toast.success(l('तस्वीर सफलतापूर्वक चुनी गई', 'Image selected successfully', 'Tasveer safalta-purvak chuni gayi'));
    }
  };

  // Pre-load synthetic clinical demonstration sample for instant 1-click test
  const handleLoadDemoSample = () => {
    stopCamera();
    const ticket = ++requestId.current;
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
      if (blob && ticket === requestId.current) {
        setSelectedFile(blob);
        setSelectedImage(URL.createObjectURL(blob));
        setIsDemoSample(true);
        setResult(null);
        toast.success(l(`नमूना तस्वीर (${modalities[screeningType].title}) लोड हुई`, `Sample image (${modalities[screeningType].title}) loaded`, `Namuna tasveer (${modalities[screeningType].title}) load hui`));
      }
    }, 'image/jpeg', 0.9);
  };

  const handlePlayInstructions = () => {
    const text = modalities[screeningType].guideText + (screeningType==='SKIN' ? '' : l(' चेहरे को भी फ्रेम में रखें।',' Include the surrounding face.'));
    speakText(text, { language: isEnglish ? 'en' : 'hi', gender: 'female' });
  };

  useEffect(() => {
    setSymptomNote('');
    confirm(false);
    setSymptomDate('');
    setCopiedSummary(false);
  }, [selectedImage]);

  const patientDetails = [
    symptomDate && l('लक्षण की तारीख', 'Symptom date') + ': ' + symptomDate,
    symptomNote.trim() && l('आपका विवरण', 'Patient note') + ': ' + symptomNote.trim(),
  ].filter(Boolean);
  const summary = result && !result.is_demo ? [
    result.type + ' · ' + result.dateFormatted,
    result.biomarker + ': ' + result.score,
    ...patientDetails,
    l('इस माप से बीमारी का जोखिम तय नहीं होता।', 'Disease risk is undetermined from this measurement.'),
    result.recommendation,
  ].join('\n') : '';

  const handleDownload = () => {
    const report = { ...result.fhir_report, note: [...(result.fhir_report.note || [])] };
    if (patientDetails.length) report.note.push({ authorString: 'Patient', text: patientDetails.join('\n') });
    const jpegPrefix = 'data:image/jpeg;base64,';
    if (result.annotated_image?.startsWith(jpegPrefix)) {
      const media = { resourceType: 'Media', id: 'screening-photo', status: 'completed',
        content: { contentType: 'image/jpeg', data: result.annotated_image.slice(jpegPrefix.length) } };
      report.contained = [...(report.contained || []), media];
      report.derivedFrom = [...(report.derivedFrom || []), { reference: '#screening-photo' }];
    }
    downloadAbdmFhirBundle(report);
  };

  const canSharePhoto = !!result && !result.is_demo && selectedFile &&
    typeof navigator.share === 'function' && navigator.canShare?.({
      files: [new File([], 'screening-photo.jpg', { type: 'image/jpeg' })],
    });
  const sharePhoto = async () => {
    try {
      const photo = result.annotated_image ? await (await fetch(result.annotated_image)).blob() : selectedFile;
      const file = new File([photo], result.annotated_image ? 'screening-photo.jpg' : selectedFile.name || 'screening-photo',
        { type: photo.type });
      await navigator.share({ title: result.type, text: summary, files: [file] });
    } catch (error) {
      if (error.name !== 'AbortError') toast.error(l('शेयर उपलब्ध नहीं है। PDF सहेजें या माप डाउनलोड करें।', 'Sharing unavailable. Save a PDF or download the observation.'));
    }
  };

  const handlePlayResult = () => {
    speakText(summary, { language: isEnglish ? 'en' : 'hi', gender: 'female' });
  };

  const handleCopySummary = async () => {
    try { await navigator.clipboard.writeText(summary); }
    catch { toast.error(l('कॉपी की अनुमति नहीं मिली।', 'Clipboard unavailable. Use Download or Print.')); return; }
    setCopiedSummary(true);
    toast.success(l('रिपोर्ट कॉपी की गई', 'Summary copied to clipboard', 'Report copy kar li gayi'));
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const requestId = useRef(0);
  useEffect(() => () => { requestId.current++; }, []);
  useEffect(() => () => { if (selectedImage?.startsWith('blob:')) URL.revokeObjectURL(selectedImage); }, [selectedImage]);

  const handleRunScreening = async () => {
    if (!isDemoSample && (!confirmed || quality !== 'ready')) return;
    if (!isDemoSample && !window.confirm(l('माप के लिए यह तस्वीर संजीवनी सर्वर पर भेजें? यह निदान नहीं है।', 'Upload this photo to the Sanjeevani server for color measurement? This does not diagnose a condition.'))) return;
    const id = ++requestId.current;
    setResult(null);
    if (!selectedFile && !selectedImage) {
      toast.error(l('कृपया पहले तस्वीर चुनें या कैमरे से फोटो लें।', 'Please select or capture an image first.', 'Kripya pehle tasveer chunein ya camera se photo lein.'));
      return;
    }

    setLoading(true);
    setScreeningError(null);

    try {
      let fileToSend = selectedFile;
      if (!fileToSend && selectedImage) {
        const res = await fetch(selectedImage);
        fileToSend = await res.blob();
      }

      if (isDemoSample) {
        setResult({ is_demo: true });
        return;
      }
      const data = await runEdgeDiagnosticScreening(screeningType, fileToSend, lang, center);
      if (id !== requestId.current) return;
      if (data.risk_level !== 'NOT_ASSESSED' || !Number.isFinite(data.calculated_index) ||
          data.screening_type !== screeningType ||
          data.roi_localization_method !== (screeningType === 'SKIN' ? 'selected' : 'verified_selection') ||
          !Object.entries(preview.pixels).every(([key, value]) => data.sample_pixels?.[key] === value)) {
        throw new Error(l('माप की पुष्टि नहीं हुई।', 'The service could not confirm a measured photo region.'));
      }
      const observation = {
        type: modalities[screeningType].title, score: data.calculated_index, biomarker: data.biomarker,
        pixels:data.sample_pixels.width, annotated_image: data.annotated_image_base64, fhir_report: data.abdm_fhir_report,
        recommendation: l('चिंता होने पर यह तस्वीर चिकित्सक को दिखाएं।', 'Share the photo with a clinician if you have a health concern.'),
        dateFormatted: formatDate(Date.now()),
      };
      setResult(observation);
      setShowAnnotated(true);
    } catch (err) {
      if (id !== requestId.current) return;
      const detail=err.response?.data?.detail;
      const fit = detail?.suggestion;
      if (fit && fit.x >= 0 && fit.x <= 100 && fit.y >= 0 && fit.y <= 100 && fit.size >= 1 && fit.size <= 40 &&
          [fit.x, fit.y, fit.size].every(Number.isFinite)) {
        confirm(false);
        setScreeningError({fit});
        return;
      }
      setScreeningError(typeof detail==='string' ? detail : err.message && !err.isAxiosError ? err.message : l('सेवा उपलब्ध नहीं है। इंटरनेट जांचकर दोबारा कोशिश करें।', 'Measurement unavailable. Check your connection and retry.'));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  const handleReset = () => {
    updateCenter({ x: 50, y: 50, size:screeningType==='SKIN'?25:screeningType==='ORAL'?8:4 });
    setQuality(null);
    requestId.current++;
    setLoading(false);
    stopCamera();
    setSelectedFile(null);
    setSelectedImage(null);
    setIsDemoSample(false);
    setResult(null);
    setScreeningError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const selected = modalities[screeningType];
  const tips = {
    small:l('भाग बड़ा करें या बड़ी फ़ोटो लें।','Enlarge the square or use a higher-resolution photo.'),
    blur:l('इस हिस्से में बारीकियाँ साफ़ नहीं दिख रहीं। फ़ोकस करके फिर तस्वीर लें।','Too little detail. Refocus and retake, or try a larger area.'),
    dark:l('रोशनी बढ़ाएँ।','Too dark. Try more even light.'),
    bright:l('फ़्लैश बंद करें।','Too bright. Turn off flash.'),
    glare:l('चमक या गहरी छाया हटाएँ।','Glare or deep shadow in the square. Change the light and retake.'),
    invalid:l('तस्वीर नहीं खुली।','Could not open this image. Try a JPEG or PNG.'),
    ready:l('चुने हिस्से की रोशनी और आकार ठीक हैं।','Selection has usable brightness and size.'),
  };
  const editing=selectedImage && !result && !isDemoSample;
  return <div className="practice-shell photo-lab">
    <div className="studio-row"><BackButton/><b>{l('कैमरा जाँच','Camera screening')}</b>
      <button className="studio-btn" onClick={handlePlayInstructions}><Volume2 size={17}/>{l('सुनें','Listen')}</button></div>
    <header>
      <h1>{l('तस्वीर में रंग देखें','Explore a photo')}</h1>
      <p>{l('यह केवल रंग मापता है। इससे बीमारी का पता नहीं चलता।','Measure colour in a selected area. This cannot diagnose or rule out a condition.')}</p>
    </header>
    <nav className="studio-tabs" aria-label={l('फ़ोटो का भाग','Photo area')}>
      {Object.entries(modalities).map(([id,{title,icon:Icon}])=><button key={id} aria-pressed={screeningType===id}
        disabled={loading} onClick={()=>{
          if(id===screeningType) return;
          compare(null);handleReset();setScreeningType(id);setRear(id==='SKIN');setCenter({x:50,y:50,size:id==='SKIN'?25:id==='ORAL'?8:4});
        }}><Icon size={18}/>{title}</button>)}
    </nav>

    <div className="studio-split">
      <section ref={photoRef} className="studio-card studio-stack">
        {isCameraActive ? <>
          <div className="photo-stage live">
            <video autoPlay playsInline muted ref={videoRef}/>
            <div aria-hidden="true" style={{position:'absolute',inset:'25% 20%',border:'2px dashed white',boxShadow:'0 0 0 100vmax #00181236',borderRadius:screeningType==='SKIN'?18:'50%',pointerEvents:'none'}}/>
            <span>{countdown ?? lightingLabel}</span>
          </div>
          <div className="studio-row">
            <button className="studio-btn primary" disabled={countdown!==null} onClick={startCountdownAndCapture}><Camera size={18}/>{l('फ़ोटो लें','Capture in 3s')}</button>
            <button className="studio-btn" onClick={stopCamera}>{l('कैमरा बंद करें','Close camera')}</button>
          </div>
        </> : selectedImage ? <>
          {editing ? <>
            <h2>{l('माप का हिस्सा चुनें','Choose the area to measure')}</h2>
            <p>{l('तस्वीर पर छुएँ और चौकोर हिस्सा ठीक करें।','Tap the photo to move the square. Fine-tune it below.')}</p>
            <PhotoTarget key={selectedImage} src={selectedImage} center={center} onChange={updateCenter} onQuality={setQuality} disabled={loading}/>
          </> : <div className="photo-stage"><img src={result?.annotated_image && showAnnotated ? result.annotated_image : selectedImage} alt={selected.title}/></div>}
          {!isDemoSample&&<div className="studio-stack">
            {reference?.type===screeningType&&<div className="grid grid-cols-2 gap-2">
              {[reference.image,selectedImage].map((image,i)=><figure key={i}><img className="rounded-xl w-full object-contain max-h-48" src={image} alt=""/><figcaption>{i?l('अभी','Current'):l('पहले','Previous')}</figcaption></figure>)}
            </div>}
            <div className="studio-row">
              <button className="studio-btn" disabled={loading||quality!=='ready'} onClick={()=>{
                const photo=new Image()
                photo.onload=()=>{const canvas=document.createElement('canvas')
                const ratio=Math.min(1,600/Math.max(photo.width,photo.height))
                canvas.width=photo.width*ratio;canvas.height=photo.height*ratio
                canvas.getContext('2d').drawImage(photo,0,0,canvas.width,canvas.height)
                compare({type:screeningType,image:canvas.toDataURL('image/jpeg',.86)})
                handleReset()}
                photo.src=selectedImage
              }}>{l('दोबारा लें और मिलाएँ','Retake and compare')}</button>
              {reference&&<button className="studio-btn" onClick={()=>compare(null)}>Clear comparison</button>}
            </div>
            {reference&&<small>Compare framing and light only. The reference stays in memory until cleared or you leave.</small>}
          </div>}
          <div className="studio-row">
            {result?.annotated_image && <button className="studio-btn" onClick={()=>setShowAnnotated(!showAnnotated)}>{showAnnotated?l('मूल फ़ोटो','Original photo'):l('माप देखें','Show selection')}</button>}
            <button className="studio-btn" disabled={loading} onClick={handleReset}>{l('नई तस्वीर','Start over')}</button>
            {result && !isDemoSample && <button className="studio-btn" onClick={()=>{setResult(null);confirm(false)}}>{l('भाग बदलें','Adjust area')}</button>}
          </div>
        </> : <>
          <div className="studio-artboard"><FramingArt type={screeningType}/></div>
          <div className="studio-row">
            <button className="studio-btn primary" onClick={startCamera}><Camera size={18}/>{l('कैमरा खोलें','Open camera')}</button>
            <button className="studio-btn" onClick={()=>fileInputRef.current.click()}><Upload size={17}/>{l('फ़ोटो चुनें','Choose photo')}</button>
          </div>
          <div className="studio-row">
            <label><input type="checkbox" checked={rear} onChange={e=>setRear(e.target.checked)}/> {l('पीछे का कैमरा','Rear camera')}</label>
            <button className="studio-text" onClick={()=>cameraInputRef.current.click()}>{l('फ़ोन कैमरा','Phone camera')}</button>
            <button className="studio-text" onClick={handleLoadDemoSample}>{l('नमूना','Try sample')}</button>
          </div>
        </>}
        <input type="file" hidden accept="image/jpeg,image/png,image/webp" ref={fileInputRef} onChange={handleImageUpload}/>
        <input type="file" hidden accept="image/*" capture={rear?'environment':'user'} ref={cameraInputRef} onChange={handleImageUpload}/>
      </section>
      <div className="studio-stack">
        {result && !result.is_demo ? <section className="studio-card studio-stack" role="region" aria-label={l('फ़ोटो माप','Photo observation')}>
          <h2>{l('तस्वीर का माप','Photo observation')}</h2>
          <div className="studio-note"><p>{result.biomarker}</p><strong className="text-3xl">{result.score}</strong><p>{result.pixels} × {result.pixels} px · {selected.title}</p></div>
          <p>{l('कैमरा और रोशनी इस माप को बदलते हैं। यह जाँच रिपोर्ट नहीं है।','This describes the outlined pixels only. Lighting and camera settings affect the value. No disease risk or lab result was calculated.')} {result.recommendation}</p>
          <label>{l('लक्षण की तारीख','Symptom date')}<input type="date" value={symptomDate} onChange={e=>setSymptomDate(e.target.value)}/></label>
          <label>{l('विवरण','Your note')}<textarea rows={2} maxLength={500} value={symptomNote} onChange={e=>setSymptomNote(e.target.value)}/></label>
                <div className="flex flex-wrap gap-2">
                  {canSharePhoto && <Button onClick={sharePhoto}>{l('तस्वीर और विवरण शेयर करें', 'Share photo and note')}</Button>}
                  <Button onClick={handlePlayResult}>{l('सुनें', 'Listen')}</Button>
                  <Button onClick={handleCopySummary}>{copiedSummary ? l('कॉपी हुआ', 'Copied') : l('कॉपी करें', 'Copy summary')}</Button>
                  {!result.is_demo && <Button onClick={async () => {
                    if (await add({kind:'screening', title:result.type, detail:summary})) toast.success(l('सहेजा','Saved to journal'));
                  }}>{l('जर्नल में सहेजें','Save to journal')}</Button>}
                  {result.fhir_report && <Button onClick={handleDownload}>{l('माप डाउनलोड करें', 'Download observation')}</Button>}
                  <Button onClick={() => window.print()}>{l('प्रिंट या PDF', 'Print or save PDF')}</Button>
                </div>

        </section> : <section className="studio-card studio-stack">
          <h2>{isDemoSample?l('नमूना','Sample preview'):selected.title}</h2>
          <p>{selected.guideText}</p>
          {screeningType!=='SKIN' && <p>{l('चेहरा भी दिखाएँ। छोटा चौकोर हिस्सा केवल चुनी जगह पर रखें।','Include the surrounding face. Keep the square fully inside the target area.')}</p>}
          {isDemoSample ? <p className="studio-note">{l('यह केवल अभ्यास है।','This illustration is for practice. Nothing is uploaded or measured.')}</p> : editing ? <>
            <p className="studio-note" role="status">{tips[quality]}</p>
            {preview?.pixels&&<details className="care-inset">
              <summary>{l('तस्वीर की गुणवत्ता','Photo quality details')}</summary>
              <p>{l('चुना भाग','Crop')} · {preview.pixels.width} × {preview.pixels.height} px</p>
              <p>{l('चमक','Brightness')} · {preview.brightness} / 255</p>
              <p>{l('बहुत गहरे या हल्के पिक्सेल','Very dark or bright pixels')} · {preview.clipping}%</p>
              <small>{l('केवल फोटो की गुणवत्ता।','These checks measure the image only. They cannot establish clinical accuracy.')}</small>
            </details>}
            {quality==='ready' && <label className="studio-confirm"><input type="checkbox" checked={confirmed} disabled={loading} onChange={e=>confirm(e.target.checked)}/>{l('मैंने चुने हुए भाग की जाँच कर ली है।','The enlarged square shows the area I want to measure.')}</label>}
            {screeningError?.fit ? <>
              <p role="alert">{l('चौकोर भाग पहचान की सीमा से बाहर है। नया भाग जाँचकर ही भेजें।','The square extends outside the detected area. Check the enlarged view again before sending.')}</p>
              <button className="studio-btn" onClick={()=>{
                updateCenter(screeningError.fit);
                photoRef.current?.scrollIntoView({block:'center'});
              }}>{l('चौकोर भाग को सीमा में लाएँ','Fit square inside detected area')}</button>
            </> : screeningError && <p role="alert">{screeningError}</p>}
            <button className="studio-btn primary" disabled={!confirmed || quality!=='ready' || loading} onClick={handleRunScreening}>{loading?l('माप रहे हैं…','Checking photo…'):l('भेजें और रंग मापें','Upload and measure colour')}</button>
          </> : <>
            <button className="studio-btn" aria-expanded={showCaptureVideo} onClick={()=>setShowCaptureVideo(!showCaptureVideo)}>{l('९ सेकंड की गाइड','9-second photo guide')}</button>
            {showCaptureVideo && <VideoGuidePlayer src="/videos/screening-capture-guide.mp4" poster="/videos/screening-capture-guide-poster.jpg" title={selected.title} muted showControlsBar/>}
          </>}
          <p className="studio-small">{l('अनुमति मिलने पर पूरी फ़ोटो सर्वर पर भेजी जाती है।','The full photo is sent to the server only after confirmation. Measurements may appear in your account history.')}</p>
        </section>}
      </div>
    </div>
      {result && !result.is_demo && createPortal(
        <article className="screening-print">
          <h1>Sanjeevani · {l('तस्वीर का माप', 'Photo observation')}</h1>
          <p>{summary}</p>
          <img src={result.annotated_image || selectedImage} alt={l('स्क्रीनिंग की तस्वीर', 'Screening photo')} />
        </article>, document.body
      )}

    <button className="studio-text" onClick={()=>openEmergencyModal({source:'screening_footer',reason:'Screening Emergency SOS'})}><PhoneCall size={16}/>108 SOS</button>
  </div>;
}
