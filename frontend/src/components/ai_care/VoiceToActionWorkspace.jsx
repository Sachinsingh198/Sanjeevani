import React, { useState, useEffect, useRef } from 'react';
import {
  Mic, MicOff, Sparkles, Upload, ArrowRight, ShieldAlert,
  PhoneCall, AlertTriangle, HelpCircle, Link2, Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useEmergency } from '../../context/EmergencyContext';
import AgentStatus from '../agent/AgentStatus';
import AgentPlan from '../agent/AgentPlan';
import AgentApprovalPanel from '../agent/AgentApprovalPanel';
import AgentTaskList from '../agent/AgentTaskList';
import {
  createVoiceActionPlan,
  executeAiCarePlan,
  fetchVoiceDemoCommands,
  performAiCareTaskAction,
  transcribeVoiceAudio,
} from '../../api/aiCareClient';
import {
  convertBlobToWav,
  startMediaRecorderCapture,
  isMobileAudioDevice,
  getMicErrorMessage,
} from '../../api/voiceClient';

export default function VoiceToActionWorkspace({
  sessionId,
  agentState,
  openrouterStatus,
  demoMode,
  onEnableDemoMode,
  onOpenSettings,
  onStateUpdated,
}) {
  const { lang, l } = useLanguage();
  const { reducedMotion } = useTheme();
  const { openEmergencyModal } = useEmergency();

  const [transcript, setTranscript] = useState('');
  const [voiceLang, setVoiceLang] = useState(lang === 'hi' ? 'hi' : 'en');
  const [remDate, setRemDate] = useState('');
  const [remTime, setRemTime] = useState('');
  const [demoCommands, setDemoCommands] = useState([]);

  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [audioWarning, setAudioWarning] = useState('');

  const recognitionRef = useRef(null);
  const recorderCtrlRef = useRef(null);
  const canvasRef = useRef(null);
  const audioStreamRef = useRef(null);
  const animFrameRef = useRef(null);
  const audioCtxRef = useRef(null);

  useEffect(() => {
    fetchVoiceDemoCommands()
      .then((cmds) => setDemoCommands(cmds))
      .catch(() => {});

    return () => {
      stopAudioVisualizer();
      const ctrl = recorderCtrlRef.current;
      recorderCtrlRef.current = null;
      if (ctrl) {
        try { ctrl.recorder?.stop(); } catch { /* ignore */ }
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const stopAudioVisualizer = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    try {
      audioStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      audioStreamRef.current = null;
    } catch {
      // ignore
    }
    try {
      audioCtxRef.current?.close();
      audioCtxRef.current = null;
    } catch {
      // ignore
    }
  };

  const startAudioVisualizer = async (existingStream) => {
    if (reducedMotion || !existingStream || !canvasRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(existingStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const draw = () => {
        if (!canvasRef.current) return;
        const canvas = canvasRef.current;
        const c2d = canvas.getContext('2d');
        analyser.getByteFrequencyData(dataArray);
        c2d.clearRect(0, 0, canvas.width, canvas.height);
        const barW = Math.max(3, (canvas.width / bufferLength) - 2);
        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
          const val = dataArray[i] / 255;
          const barH = Math.max(4, val * canvas.height);
          c2d.fillStyle = '#123B32';
          c2d.fillRect(x, canvas.height - barH, barW, barH);
          x += barW + 2;
        }
        animFrameRef.current = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      // Microphone visualization optional on restricted devices
    }
  };

  const stopRecorderAndTranscribe = async () => {
    const ctrl = recorderCtrlRef.current;
    recorderCtrlRef.current = null;
    setListening(false);

    let blob = null;
    if (ctrl) {
      try {
        blob = await ctrl.stop();
      } catch {
        // ignore
      }
    }
    stopAudioVisualizer();

    if (!blob || blob.size < 150) {
      setAudioWarning(l('कोई ऑडियो रिकॉर्ड नहीं हुआ। कृपया दोबारा बोलें।', 'No audio captured. Please speak clearly and tap stop.'));
      return;
    }

    setTranscribing(true);
    try {
      const wavBlob = await convertBlobToWav(blob);
      const res = await transcribeVoiceAudio(sessionId, wavBlob, voiceLang);
      if (res?.ok && res?.transcript) {
        setTranscript(res.transcript);
        toast.success(l('ऑडियो ट्रांसक्राइब हो गया। कृपया जांच कर लक्ष्य योजना बनाएं।', 'Audio transcribed via OpenRouter! Edit or generate plan below.'));
      } else {
        setAudioWarning(res?.error || 'Audio transcription unavailable with current OpenRouter model.');
        toast.error(res?.error || 'Audio model unsupported');
      }
      await onStateUpdated?.();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Audio transcription error.');
    } finally {
      setTranscribing(false);
    }
  };

  const toggleLiveMic = async () => {
    setAudioWarning('');
    if (listening) {
      if (recorderCtrlRef.current) {
        await stopRecorderAndTranscribe();
        return;
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      stopAudioVisualizer();
      setListening(false);
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    // On mobile phones or browsers without SpeechRecognition, record natively via MediaRecorder
    // with a single shared stream so hardware mic never locks, then transcribe via OpenRouter.
    if ((isMobileAudioDevice() || !SpeechRec) && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStreamRef.current = stream;
        recorderCtrlRef.current = startMediaRecorderCapture(stream, 200);
        setListening(true);
        await startAudioVisualizer(stream);
        toast(l('सुन रहा हूँ... बोलने के बाद दोबारा माइक दबाएं', 'Listening... tap mic again when done'), { icon: '🎙️' });
      } catch (err) {
        stopAudioVisualizer();
        setListening(false);
        const msg = getMicErrorMessage(err, l);
        setAudioWarning(msg);
        toast.error(msg);
      }
      return;
    }

    if (!SpeechRec) {
      setAudioWarning(
        l(
          'इस ब्राउज़र में लाइव Web Speech नहीं है — आप ऑडियो क्लिप अपलोड कर सकते हैं, नीचे लिख सकते हैं या Demo B चुन सकते हैं।',
          'Live browser SpeechRecognition is unavailable here — upload an audio file (with Gemini OpenRouter), type below, or use Demo B.'
        )
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (ev) => {
        let finalStr = '';
        for (let i = 0; i < ev.results.length; i++) {
          finalStr += ev.results[i][0].transcript + ' ';
        }
        setTranscript(finalStr.trim());
      };
      rec.onerror = () => {
        stopAudioVisualizer();
        setListening(false);
      };
      rec.onend = () => {
        stopAudioVisualizer();
        setListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      stopAudioVisualizer();
      setListening(false);
    }
  };

  const handleAudioFileUpload = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setTranscribing(true);
    setAudioWarning('');
    try {
      const res = await transcribeVoiceAudio(sessionId, f, voiceLang);
      if (res?.ok && res?.transcript) {
        setTranscript(res.transcript);
        toast.success(l('ऑडियो ट्रांसक्राइब हो गया। कृपया जांच कर लक्ष्य योजना बनाएं।', 'Audio transcribed via OpenRouter! Edit or generate plan below.'));
      } else {
        setAudioWarning(res?.error || 'Audio transcription unavailable with current OpenRouter model.');
        toast.error(res?.error || 'Audio model unsupported');
      }
      await onStateUpdated?.();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Audio transcription error.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleBuildVoicePlan = async (overrideText = null, forceDemoFlag = false) => {
    const text = (typeof overrideText === 'string' ? overrideText : transcript).trim();
    if (!text) {
      toast.error(l('कृपया बोलकर या लिखकर निर्देश दर्ज करें।', 'Please speak or type your instruction first.'));
      return;
    }

    setPlanning(true);
    try {
      const res = await createVoiceActionPlan({
        session_id: sessionId,
        transcript: text,
        language: voiceLang,
        preferred_reminder_date: remDate || null,
        preferred_reminder_time: remTime || null,
        demo_mode: Boolean(demoMode || forceDemoFlag),
      });

      if (res?.openrouter_config_required) {
        toast.error(res.message);
        onOpenSettings?.();
        return;
      }

      if (res?.state) {
        await onStateUpdated?.(res.state);
      }

      const nextPlan = res?.state?.plan;
      if (nextPlan?.safety?.emergency_halt) {
        toast.error(l('आपातकालीन लक्षण चिह्नित — सुरक्षित 108 मार्गदर्शन सक्रिय।', 'Urgent symptoms flagged — 108 emergency safety alert active.'));
      } else {
        toast.success(l('मल्टी-गोल कार्य योजना तैयार है — अनुमोदन करें।', 'Multi-goal plan decomposed cleanly — review and approve steps.'));
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Could not generate Voice-to-Action plan.');
    } finally {
      setPlanning(false);
    }
  };

  const handleExecuteApproved = async ({ approvedTaskIds, taskOverrides, simulateFailureTaskId }) => {
    const plan = agentState?.plan;
    if (!plan || executing) return;
    setExecuting(true);
    try {
      const next = await executeAiCarePlan(plan.plan_id, {
        session_id: sessionId,
        approved_task_ids: approvedTaskIds,
        task_overrides: taskOverrides,
        simulate_failure_task_id: simulateFailureTaskId,
      });
      await onStateUpdated?.(next);
      toast.success(l('स्वीकृत कार्य निष्पादित व सत्यापित।', 'Approved steps executed & results verified.'));
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Execution failed.');
    } finally {
      setExecuting(false);
    }
  };

  const handleTaskAction = async (taskId, action, overrideArgs = null) => {
    try {
      const next = await performAiCareTaskAction(taskId, {
        session_id: sessionId,
        action,
        tool_args_override: overrideArgs,
      });
      await onStateUpdated?.(next);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Task action failed.');
    }
  };

  const activePlan = agentState?.plan || null;
  const detectedGoals = activePlan?.context?.detected_goals || [];
  const clarifications = activePlan?.context?.clarification_questions || [];
  const isEmergency = Boolean(activePlan?.safety?.emergency_halt);

  return (
    <div className="space-y-6">
      <section className="clean-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold">
              <Mic className="w-3.5 h-3.5" />
              <span>Feature 2 • Voice-to-Action Multi-Goal Agent</span>
            </span>
            <h2 className="font-serif font-bold text-xl text-primary">
              {l('बोली गई बात से स्वचालित कार्य योजना (Voice-to-Action)', 'Multimodal Voice-to-Action Orchestrator')}
            </h2>
            <p className="text-xs sm:text-sm text-secondary max-w-3xl">
              {l(
                'हिंदी, अंग्रेज़ी या हिंग्लिश में कई लक्ष्य एक साथ बोलें या लिखें। एजेंट लक्ष्यों को तोड़ता है, दस्तावेज़ संदर्भ जाँचता है, और आपकी सहमति के बाद टूल्स चलाता है।',
                'Speak or edit multi-goal instructions in Hindi, English, or Hinglish. The agent decomposes goals & dependencies, retrieves uploaded document context, and executes approved tools.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value)}
              aria-label="Voice language"
              className="min-h-[42px] px-3 rounded-xl border border-border-strong bg-surface text-xs font-bold"
            >
              <option value="en">English / Hinglish</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>
        </div>

        {/* OpenRouter Required Notice for Live Voice Reasoning */}
        {!openrouterStatus?.configured && !demoMode && (
          <div className="p-3.5 rounded-xl bg-tier-yellow-bg/60 border border-tier-yellow-border flex flex-wrap items-center justify-between gap-3 text-xs text-tier-yellow-text">
            <span>
              {l(
                'लाइव OpenRouter गोल-विश्लेषण के लिए API कुंजी आवश्यक है (आप नीचे से तुरंत Demo B भी आज़मा सकते हैं)।',
                'Live Voice-to-Action AI reasoning requires an OpenRouter API key — configure it cleanly or switch on Presentation Demo Mode.'
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-3 py-1.5 rounded-lg bg-forest text-white font-bold cursor-pointer"
              >
                Configure OpenRouter
              </button>
              <button
                type="button"
                onClick={onEnableDemoMode}
                className="px-3 py-1.5 rounded-lg bg-surface border border-border-strong text-primary font-bold cursor-pointer"
              >
                Enable Demo Mode
              </button>
            </div>
          </div>
        )}

        {/* Capture Bar: Mic + Audio Visualizer + File Upload */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center p-4 rounded-2xl bg-surface-secondary/75 border border-border-subtle">
          <div className="lg:col-span-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLiveMic}
              className={`min-h-[46px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                listening
                  ? 'bg-[#B42824] text-white animate-pulse'
                  : 'bg-forest text-white hover:bg-forest-deep'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{listening ? l('रिकॉर्डिंग रोकें', 'Stop Listening') : l('माइक से बोलें', 'Start Voice Capture')}</span>
            </button>

            <label className="btn-secondary min-h-[46px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              {transcribing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{transcribing ? 'Transcribing...' : l('ऑडियो अपलोड', 'Upload Audio')}</span>
              <input
                type="file"
                accept=".wav,.mp3,.webm,.ogg,.m4a,audio/*"
                onChange={handleAudioFileUpload}
                disabled={transcribing}
                className="sr-only"
              />
            </label>
          </div>

          <div className="lg:col-span-8 flex items-center gap-3">
            <canvas
              ref={canvasRef}
              width={420}
              height={46}
              aria-label="Live audio input waveform visualization"
              className="w-full h-11 rounded-xl bg-surface border border-border-subtle"
            />
          </div>
        </div>

        {audioWarning && (
          <p className="text-xs text-tier-yellow-text bg-tier-yellow-bg/50 border border-tier-yellow-border p-3 rounded-xl flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{audioWarning}</span>
          </p>
        )}

        {/* Editable Transcript Box */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="voice-transcript-box" className="text-xs font-bold text-primary">
              {l('संपादन योग्य ट्रांसक्रिप्ट (बोलने या सुधारने के बाद लक्ष्य निकालें)', 'Editable Speech Transcript (Hindi / English / Hinglish)')}
            </label>
            <span className="text-[11px] font-mono text-muted">{transcript.length} chars</span>
          </div>
          <textarea
            id="voice-transcript-box"
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={l(
              'उदा: अगले हफ्ते डॉक्टर अपॉइंटमेंट की तैयारी करनी है। मेरी अपलोड की गई रिपोर्ट देखकर सवाल तैयार करें और कल शाम याद दिलाएं।',
              "e.g. I want to prepare for my doctor's appointment next week. Review my uploaded report, prepare questions and remind me tomorrow evening."
            )}
            className="w-full rounded-2xl border border-border-strong bg-surface p-4 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-forest/30"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-bold text-secondary mb-1">Optional Reminder Date</label>
              <input
                type="date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-border-strong bg-surface text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-secondary mb-1">Optional Reminder Time</label>
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-border-strong bg-surface text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => handleBuildVoicePlan()}
              disabled={planning}
              className="btn-primary min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{planning ? l('विश्लेषण जारी...', 'Extracting Goals...') : l('लक्ष्य निकालें व कार्य योजना बनाएं', 'Extract Goals & Generate Plan')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Demo B Scenarios */}
        <div className="pt-2 border-t border-border-subtle space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-terracotta" />
            <span>{l('प्रस्तुति डेमो B (Voice-to-Action परिदृश्य)', 'Presentation Demo B (Multimodal Voice Scenarios)')}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {(demoCommands.length > 0 ? demoCommands : [
              {
                id: 'fallback_demo_b',
                label: 'Appointment + Report Review + Tomorrow Evening Reminder',
                label_hi: 'अपॉइंटमेंट + रिपोर्ट समीक्षा + कल शाम रिमाइंडर',
                transcript: "I want to prepare for my doctor's appointment next week. Review my uploaded report, prepare questions and remind me tomorrow evening.",
              },
            ]).map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => {
                  setTranscript(cmd.transcript);
                  handleBuildVoicePlan(cmd.transcript, true);
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  cmd.is_safety_demo
                    ? 'bg-tier-red-bg/50 border-tier-red-border text-tier-red-text hover:bg-tier-red-bg'
                    : 'bg-surface border-border-strong text-primary hover:border-forest'
                }`}
              >
                {l(cmd.label_hi || cmd.label, cmd.label)}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Live Workflow Pipeline Status */}
      <AgentStatus
        stage={planning ? 'understanding_goal' : executing ? 'executing_approved_tasks' : activePlan?.stage || 'idle'}
        mode={demoMode ? 'demo_simulated' : 'backend_live'}
        llmInfo={openrouterStatus}
      />

      {/* Urgent Emergency Halt */}
      {isEmergency && activePlan?.safety?.urgent_guidance && (
        <section className="clean-card p-6 border-2 border-[#B42824] bg-tier-red-bg space-y-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-tier-red-text shrink-0 mt-0.5" />
            <div>
              <h3 className="font-serif font-bold text-lg text-tier-red-text">
                {activePlan.safety.urgent_guidance.title}
              </h3>
              <p className="text-sm text-primary mt-1">{activePlan.safety.urgent_guidance.summary}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openEmergencyModal({ source: 'ai_care_voice_halt', reason: transcript })}
              className="btn-emergency px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              <span>{l('आपातकालीन SOS मदद खोलें', 'Open Emergency SOS Routing')}</span>
            </button>
          </div>
        </section>
      )}

      {/* Multi-Goal Decomposition + Clarification Cards */}
      {detectedGoals.length > 0 && !isEmergency && (
        <section className="clean-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif font-bold text-base text-primary flex items-center gap-2">
              <Link2 className="w-4 h-4 text-forest dark:text-sage" />
              <span>{l(`पहचाने गए लक्ष्य (${detectedGoals.length})`, `Decomposed Goals (${detectedGoals.length})`)}</span>
            </h3>
            {agentState?.documents?.length > 0 && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-tier-green-bg text-tier-green-text border border-tier-green-border">
                Linked Session Doc: {agentState.documents[0].filename}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {detectedGoals.map((g, i) => (
              <div key={i} className="p-3.5 rounded-xl bg-surface-secondary/75 border border-border-subtle space-y-1">
                <span className="text-[11px] font-mono font-bold text-forest dark:text-sage">GOAL {i + 1}</span>
                <p className="text-xs font-semibold text-primary leading-snug">{g}</p>
              </div>
            ))}
          </div>

          {clarifications.length > 0 && (
            <div className="p-3.5 rounded-xl bg-tier-yellow-bg/45 border border-tier-yellow-border text-xs text-tier-yellow-text space-y-1">
              <strong className="flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>{l('स्पष्टीकरण व अतिरिक्त जानकारी सुझाव:', 'Agent Clarifications & Context Notes:')}</span>
              </strong>
              <ul className="list-disc pl-5 space-y-0.5">
                {clarifications.map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Plan -> Human Approval Gate -> Verified Tool Execution */}
      <AgentPlan plan={activePlan} />

      <AgentApprovalPanel
        plan={activePlan}
        executing={executing}
        onApproveAndExecute={handleExecuteApproved}
        onCancelTask={(tid) => handleTaskAction(tid, 'cancel')}
      />

      <AgentTaskList
        plan={activePlan}
        reminders={agentState?.reminders || []}
        onRetryTask={(tid) => handleTaskAction(tid, 'retry')}
        onCancelTask={(tid) => handleTaskAction(tid, 'cancel')}
        onCompleteManual={(tid) => handleTaskAction(tid, 'complete_manual')}
      />
    </div>
  );
}
