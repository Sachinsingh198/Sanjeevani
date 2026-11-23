import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PhoneOff, Volume2, VolumeX, Mic, X, AlertCircle, Sparkles, PhoneCall, CheckCircle2, BookOpen } from 'lucide-react';
import { sendChatMessage, getOrCreateConversationId } from '../api/client';
import { speakText, preloadSpeech, base64ToAudioUrl, transcribeAudio, applyPlaybackRate, stopAllVoiceAudio } from '../api/voiceClient';
import SanjeevaniOrb from './SanjeevaniOrb';
import { useLanguage } from '../context/LanguageContext';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

/* ─── Tier colour mapping ──────────────────────────────────────────────── */
const TIER_COLOR = {
  Green: { bg: 'bg-forest/20', text: 'text-forest', dot: 'bg-forest' },
  Yellow: { bg: 'bg-warning/20', text: 'text-warning', dot: 'bg-warning' },
  Red: { bg: 'bg-emergency/25', text: 'text-emergency', dot: 'bg-emergency' },
};

const INITIAL_GREETING = 'Namaste! Main Sanjeevani hoon. Aap kaisa mehsoos kar rahe hain? Baat karein…';

export default function LiveVoiceRoom({ onClose }) {
  const { l } = useLanguage();
  const [convState, setConvState] = useState('idle'); // idle | listening | thinking | speaking
  const [latestUserText, setLatestUserText] = useState('');
  const [interimUserText, setInterimUserText] = useState('');
  const [latestReply, setLatestReply] = useState(INITIAL_GREETING);
  const [tier, setTier] = useState('Green');
  const [isRedAlert, setIsRedAlert] = useState(false);
  const [isLiveActive, setIsLiveActive] = useState(true);
  const [transcript, setTranscript] = useState([]);
  const [micNotice, setMicNotice] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState('hindi');
  const [sttLangOverride, setSttLangOverride] = useState(null);
  const [isTextExpanded, setIsTextExpanded] = useState(false);

  const latestAudioRef = useRef(null);
  const latestVoiceTextRef = useRef('');

  const effectiveLang = sttLangOverride || (detectedLanguage === 'english' ? 'en-IN' : 'hi-IN');
  const effectiveLangRef = useRef(effectiveLang);
  effectiveLangRef.current = effectiveLang;

  const [sessionId] = useState(() => 'live-session-' + Date.now());
  const sessionIdRef = useRef(sessionId);
  const convStateRef = useRef('idle');
  convStateRef.current = convState;
  const isLiveActiveRef = useRef(true);
  isLiveActiveRef.current = isLiveActive;
  const tierRef = useRef('Green');
  tierRef.current = tier;
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);
  const currentAudioRef = useRef(null);
  const stopSpeakRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const speechBufferRef = useRef('');
  const isRecognizingRef = useRef(false);
  const currentRequestIdRef = useRef(0);
  const currentAbortControllerRef = useRef(null);

  /* ── In-flight Request Canceller ─────────────────────────────────────── */
  const abortInFlightRequest = useCallback(() => {
    currentRequestIdRef.current++;
    if (currentAbortControllerRef.current) {
      try {
        currentAbortControllerRef.current.abort();
      } catch { /* ignore */ }
      currentAbortControllerRef.current = null;
    }
  }, []);

  /* ── State synchronizer ─────────────────────────────────────────────── */
  const updateConvState = useCallback((nextState) => {
    convStateRef.current = nextState;
    setConvState(nextState);
  }, []);

  const stopCurrentAudio = useCallback(() => {
    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.pause();
        currentAudioRef.current.currentTime = 0;
        currentAudioRef.current.src = '';
      } catch { /* ignore */ }
      currentAudioRef.current = null;
    }
    if (stopSpeakRef.current) {
      try {
        stopSpeakRef.current();
      } catch { /* ignore */ }
      stopSpeakRef.current = null;
    }
    stopAllVoiceAudio();
  }, []);

  /* ── Speech Recognition Controls ────────────────────────────────────── */
  const startListening = useCallback(() => {
    if (!isLiveActiveRef.current) return;
    if (convStateRef.current === 'speaking' || convStateRef.current === 'thinking') return;

    // Start native speech recognition if ready
    try {
      if (recognitionRef.current && !isRecognizingRef.current) {
        recognitionRef.current.lang = effectiveLangRef.current;
        recognitionRef.current.start();
      }
    } catch (err) {
      if (err?.name !== 'InvalidStateError') {
        console.debug('[Sanjeevani Voice] startListening note:', err);
      }
    }

    // Start MediaRecorder for capturing the next user audio phrase
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
      try {
        audioChunksRef.current = [];
        mediaRecorderRef.current.start(100);
      } catch (err) {
        console.debug('[Sanjeevani Voice] MediaRecorder start note:', err);
      }
    }

    updateConvState('listening');
    setMicNotice('');
  }, [updateConvState]);

  const fallbackToVoiceClient = useCallback((text, reqId) => {
    if (!isLiveActiveRef.current) return;
    if (reqId !== undefined && currentRequestIdRef.current !== reqId) return;

    if (stopSpeakRef.current) {
      try { stopSpeakRef.current(); } catch { /* ignore */ }
      stopSpeakRef.current = null;
    }

    stopSpeakRef.current = speakText(text, {
      language: 'hi',
      gender: 'female',
      onStart: () => {
        if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          stopAllVoiceAudio();
          return;
        }
        updateConvState('speaking');
      },
      onEnd: () => {
        if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          return;
        }
        updateConvState('listening');
        if (isLiveActiveRef.current) {
          setTimeout(startListening, 250);
        }
      },
    });
  }, [updateConvState, startListening]);

  /* ── Playback with Progressive Streaming & Inline Audio ─────────────── */
  const playVoiceAudio = useCallback((audioBase64, audioFormat, spokenText, reqId) => {
    stopCurrentAudio();
    if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
      return;
    }
    const fallbackText = spokenText || 'Main sun rahi hoon.';

    // 1. Direct high-fidelity playback if audioBase64 was already generated by pipeline
    if (audioBase64) {
      try {
        const audioUrl = base64ToAudioUrl(audioBase64, audioFormat || 'wav');
        const audio = new Audio(audioUrl);
        applyPlaybackRate(audio);
        currentAudioRef.current = audio;

        audio.onplay = () => {
          if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
            try { audio.pause(); audio.src = ''; } catch { /* ignore */ }
            return;
          }
          updateConvState('speaking');
        };

        audio.onended = () => {
          try { URL.revokeObjectURL(audioUrl); } catch { /* ignore */ }
          if (currentAudioRef.current === audio) currentAudioRef.current = null;
          if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
            return;
          }
          updateConvState('listening');
          if (isLiveActiveRef.current) {
            setTimeout(startListening, 200);
          }
        };

        audio.onerror = (e) => {
          try { URL.revokeObjectURL(audioUrl); } catch { /* ignore */ }
          if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
            return;
          }
          console.warn('[Sanjeevani Voice] Inline audio element error, falling back:', e);
          fallbackToVoiceClient(fallbackText, reqId);
        };

        audio.play().catch((playErr) => {
          try { URL.revokeObjectURL(audioUrl); } catch { /* ignore */ }
          // If playback was intentionally aborted or superseded, NEVER trigger fallback
          if (playErr?.name === 'AbortError' || !isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
            return;
          }
          console.warn('[Sanjeevani Voice] Play prevented by browser policy:', playErr);
          fallbackToVoiceClient(fallbackText, reqId);
        });
        return;
      } catch (err) {
        console.warn('[Sanjeevani Voice] Error initializing audio blob:', err);
      }
    }

    // 2. Progressive streaming via Sarvam streaming endpoint
    try {
      const streamUrl = `${API_BASE}/voice/tts/stream?text=${encodeURIComponent(fallbackText)}&language=hi&gender=female`;
      const streamAudio = new Audio(streamUrl);
      applyPlaybackRate(streamAudio);
      currentAudioRef.current = streamAudio;

      streamAudio.onplay = () => {
        if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          try { streamAudio.pause(); streamAudio.src = ''; } catch { /* ignore */ }
          return;
        }
        updateConvState('speaking');
      };

      streamAudio.onended = () => {
        if (currentAudioRef.current === streamAudio) currentAudioRef.current = null;
        if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          return;
        }
        updateConvState('listening');
        if (isLiveActiveRef.current) {
          setTimeout(startListening, 200);
        }
      };

      streamAudio.onerror = (e) => {
        if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          return;
        }
        console.warn('[Sanjeevani Voice] Streaming TTS error, falling back to local TTS:', e);
        fallbackToVoiceClient(fallbackText, reqId);
      };

      streamAudio.play().catch((playErr) => {
        if (playErr?.name === 'AbortError' || !isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          return;
        }
        console.warn('[Sanjeevani Voice] Stream play blocked by autoplay policy:', playErr);
        fallbackToVoiceClient(fallbackText, reqId);
      });
      return;
    } catch (streamErr) {
      console.warn('[Sanjeevani Voice] Streaming init failed:', streamErr);
    }

    fallbackToVoiceClient(fallbackText, reqId);
  }, [stopCurrentAudio, updateConvState, startListening, fallbackToVoiceClient]);

  /* ── Dispatch User Query ────────────────────────────────────────────── */
  const dispatchUserMessage = useCallback(async (userText) => {
    if (!userText || !userText.trim()) return;
    if (!isLiveActiveRef.current) return;
    const cleanText = userText.trim();

    // Abort any prior in-flight request and immediately halt previous audio
    abortInFlightRequest();
    stopCurrentAudio();

    const requestId = ++currentRequestIdRef.current;
    const abortController = new AbortController();
    currentAbortControllerRef.current = abortController;

    // Reset speech accumulator and update UI
    setInterimUserText('');
    setLatestUserText(cleanText);
    speechBufferRef.current = '';
    setTranscript(prev => [...prev, { role: 'user', text: cleanText }]);
    updateConvState('thinking');

    // Pause recognition during thinking so trailing speech doesn't interfere
    try {
      if (recognitionRef.current && isRecognizingRef.current) {
        recognitionRef.current.abort();
      }
    } catch { /* ignore */ }
    isRecognizingRef.current = false;

    try {
      // High-speed combined call: returns triage text AND inline Sarvam TTS audio
      const res = await sendChatMessage(
        sessionIdRef.current,
        cleanText,
        [],
        'auto',
        true,
        'female',
        [],
        { signal: abortController.signal }
      );

      // Verify call is still active and this request was not superseded by a newer one
      if (!isLiveActiveRef.current || currentRequestIdRef.current !== requestId) {
        return;
      }

      if (res.detected_language) {
        setDetectedLanguage(res.detected_language);
      }
      setLatestReply(res.reply_text);
      const resTier = res.tier || 'Green';
      setTier(resTier);
      tierRef.current = resTier;
      if (resTier === 'Red') {
        setIsRedAlert(true);
      }
      setTranscript(prev => [...prev, { role: 'ai', text: res.reply_text }]);

      const voiceText = res.spoken_reply_text || res.reply_text;
      latestAudioRef.current = { base64: res.audio_base64, format: res.audio_format };
      latestVoiceTextRef.current = voiceText;
      playVoiceAudio(res.audio_base64, res.audio_format, voiceText, requestId);
    } catch (err) {
      // Cleanly ignore cancellations and aborts without uttering error fallback
      if (
        !isLiveActiveRef.current ||
        currentRequestIdRef.current !== requestId ||
        err?.name === 'CanceledError' ||
        err?.name === 'AbortError' ||
        err?.code === 'ERR_CANCELED'
      ) {
        return;
      }
      console.error('[Sanjeevani Live] Pipeline Error:', err);
      const fallback = 'Kshama karein, kuch takneeki samasya aayi. Kripya dobara boliye.';
      setLatestReply(fallback);
      setTranscript(prev => [...prev, { role: 'ai', text: fallback }]);
      fallbackToVoiceClient(fallback, requestId);
    }
  }, [abortInFlightRequest, stopCurrentAudio, updateConvState, playVoiceAudio, fallbackToVoiceClient]);

  /* ── Initialize Speech Recognition & MediaRecorder ──────────────────── */
  useEffect(() => {
    isLiveActiveRef.current = true;
    preloadSpeech(INITIAL_GREETING, 'hi', 'female');

    let stream = null;

    // 1. Setup MediaRecorder for capturing exact audio bytes for Sarvam STT
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
        .then((s) => {
          stream = s;
          mediaStreamRef.current = s;

          const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : MediaRecorder.isTypeSupported('audio/webm')
              ? 'audio/webm'
              : MediaRecorder.isTypeSupported('audio/mp4')
                ? 'audio/mp4'
                : '';

          const recorder = mimeType ? new MediaRecorder(s, { mimeType }) : new MediaRecorder(s);
          mediaRecorderRef.current = recorder;

          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              audioChunksRef.current.push(e.data);
            }
          };

          try {
            audioChunksRef.current = [];
            recorder.start(100);
          } catch { /* ignore */ }
        })
        .catch((err) => {
          console.warn('[LiveVoiceRoom] Microphone access note:', err);
          setMicNotice('Microphone ki anumati (permission) ki zaroorat hai. Kripya browser me mic allow karein.');
        });
    }

    // 2. Setup Real-time WebSpeech recognition for live instant interim text & VAD debounce
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    let rec = null;
    if (SR) {
      rec = new SR();
      rec.lang = effectiveLangRef.current;
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        isRecognizingRef.current = true;
        if (convStateRef.current !== 'speaking' && convStateRef.current !== 'thinking') {
          updateConvState('listening');
        }
      };

      rec.onresult = (e) => {
        // If Sanjeevani is currently thinking or speaking, ignore any recognition events
        // to prevent trailing user speech or speaker audio from self-aborting or echoing
        if (convStateRef.current === 'thinking' || convStateRef.current === 'speaking') {
          return;
        }

        // Ensure MediaRecorder is active and capturing
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
          try {
            audioChunksRef.current = [];
            mediaRecorderRef.current.start(100);
          } catch { /* ignore */ }
        }

        let currentInterim = '';
        for (let i = e.resultIndex; i < e.results.length; ++i) {
          const item = e.results[i];
          const text = item[0]?.transcript || '';
          if (item.isFinal) {
            speechBufferRef.current = (speechBufferRef.current ? speechBufferRef.current + ' ' : '') + text;
          } else {
            currentInterim += text;
          }
        }

        const activeText = ((speechBufferRef.current ? speechBufferRef.current + ' ' : '') + currentInterim).trim();
        setInterimUserText(activeText);

        // Adaptive VAD silence debounce: slower speech & short phrases get longer pauses (up to 1800ms)
        const debounceMs = activeText.length < 15 ? 1800 : activeText.length < 40 ? 1400 : 1100;
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        if (activeText.length >= 2) {
          silenceTimerRef.current = setTimeout(async () => {
            const finalSpoken = activeText.trim();
            if (!finalSpoken || !isLiveActiveRef.current || convStateRef.current !== 'listening') return;

            // Stop MediaRecorder to flush complete audio blob with valid headers
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              try {
                mediaRecorderRef.current.stop();
              } catch { /* ignore */ }
            }

            // Brief tick to collect final chunk
            await new Promise(r => setTimeout(r, 60));
            if (!isLiveActiveRef.current) return;

            const chunks = [...audioChunksRef.current];
            audioChunksRef.current = [];

            // Try Sarvam AI STT (Saaras v3) on the recorded audio blob
            if (chunks.length > 0) {
              const mime = mediaRecorderRef.current?.mimeType || 'audio/webm';
              const audioBlob = new Blob(chunks, { type: mime });
              if (audioBlob.size > 800) {
                try {
                  const sarvamRes = await transcribeAudio(audioBlob);
                  if (!isLiveActiveRef.current) return;
                  if (sarvamRes?.transcript && sarvamRes.transcript.trim()) {
                    dispatchUserMessage(sarvamRes.transcript.trim());
                    return;
                  }
                } catch (sttErr) {
                  console.warn('[LiveVoiceRoom] Sarvam STT failed, using WebSpeech fallback:', sttErr);
                }
              }
            }

            // Fallback to local recognition transcript
            if (!isLiveActiveRef.current) return;
            dispatchUserMessage(finalSpoken);
          }, debounceMs);
        }
      };

      rec.onerror = (e) => {
        if (e.error === 'not-allowed') {
          setMicNotice('Microphone ki anumati (permission) band hai. Kripya browser me mic allow karein.');
        } else if (e.error === 'no-speech') {
          if (isLiveActiveRef.current && convStateRef.current !== 'speaking' && convStateRef.current !== 'thinking') {
            setTimeout(startListening, 300);
          }
        }
      };

      rec.onend = () => {
        isRecognizingRef.current = false;
        if (isLiveActiveRef.current && convStateRef.current !== 'speaking' && convStateRef.current !== 'thinking') {
          setTimeout(startListening, 200);
        }
      };

      recognitionRef.current = rec;
    } else {
      setMicNotice('Aapke browser me speech recognition upalabdha nahi hai. Kripya Chrome ya Edge istemaal karein.');
    }

    // Greet user and initiate listening loop
    fallbackToVoiceClient(INITIAL_GREETING);
    const bootTimer = setTimeout(() => {
      startListening();
    }, 500);

    return () => {
      isLiveActiveRef.current = false;
      clearTimeout(bootTimer);
      abortInFlightRequest();
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);

      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch { /* ignore */ }

      try {
        if (stream) stream.getTracks().forEach((t) => t.stop());
      } catch { /* ignore */ }

      try { rec?.abort(); } catch { /* ignore */ }
      stopCurrentAudio();
      stopAllVoiceAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Interactive Orb / Mic Button Tap ────────────────────────────────── */
  const toggleListeningOrInterrupt = () => {
    if (convState === 'speaking' || convState === 'thinking') {
      stopCurrentAudio();
      abortInFlightRequest();
      updateConvState('listening');
      startListening();
    } else if (convState === 'listening' && interimUserText.trim().length >= 2) {
      // Manual immediate trigger if user taps while speaking
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      dispatchUserMessage(interimUserText.trim());
    } else {
      startListening();
    }
  };

  const handleEndCall = () => {
    setIsLiveActive(false);
    isLiveActiveRef.current = false;
    abortInFlightRequest();
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    try { recognitionRef.current?.abort(); } catch { /* ignore */ }
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    } catch { /* ignore */ }
    stopCurrentAudio();
    stopAllVoiceAudio();
    onClose();
  };

  /* ── Lock background scroll while Live room is open ────────────────── */
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  /* ── Sync Speech Recognition Language ──────────────────────────────── */
  useEffect(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.lang = effectiveLang;
      } catch (e) {
        console.debug('Failed to update rec.lang:', e);
      }
    }
  }, [effectiveLang]);

  /* ── Derived UI values ─────────────────────────────────────────────── */
  const tc = TIER_COLOR[tier] || TIER_COLOR.Green;

  const statusLabel = {
    idle: l('तैयार हूँ…', 'Ready to listen…', 'Taiyar hoon…'),
    listening: l('आपकी बात सुन रहा हूँ… बोलिए 🎙️', 'Listening to you… please speak 🎙️', 'Aapki baat sun raha hoon…'),
    thinking: l('डॉ. संजीवनी समझ रही हैं… 💭', 'Dr. Sanjeevani is analyzing… 💭', 'Soch raha hoon…'),
    speaking: l('डॉ. संजीवनी बोल रही हैं… 🔊', 'Dr. Sanjeevani is speaking… 🔊', 'Bol raha hoon…'),
  }[convState];

  const statusHint = {
    idle: l('बोलना शुरू करें या माइक बटन दबाएं', 'Start speaking or tap the mic button', 'Bolna shuru karein ya Orb dabayein'),
    listening: l('बोलते रहिए (थोड़ा रुकने पर उत्तर मिलेगा)', 'Keep speaking (responds when you pause)', 'Baat karte rahiye'),
    thinking: l('चिकित्सीय सलाह तैयार हो रही है…', 'Preparing clinical guidance…', 'Sanjeevani uttar taiyar kar rahi hai…'),
    speaking: l('रोकने के लिए बीच में बोलें या बटन दबाएं', 'To pause, speak or tap the button', 'Rokne ke liye tap karein'),
  }[convState];

  /* ── RENDER ────────────────────────────────────────────────────────── */
  return (
    <div
      className="fixed inset-0 z-[99999] w-screen h-screen flex flex-col justify-between overflow-hidden select-none"
      style={{ background: 'radial-gradient(ellipse at center top, #182838 0%, #0E1824 50%, #081118 100%)' }}
    >
      {/* ── Visual Flash/Pulse Border for Red Emergency ── */}
      {(isRedAlert || tier === 'Red') && (
        <div className="absolute inset-0 pointer-events-none z-50 border-4 sm:border-8 border-red-600 animate-pulse bg-red-600/10 shadow-[inset_0_0_80px_rgba(220,38,38,0.4)]" />
      )}
      {/* ── TOP HEADER BAR (Minimalist Roobinium / Apple Liquid Glass) ── */}
      <header className="shrink-0 flex items-center justify-between px-4 sm:px-8 py-3 sm:py-4 border-b border-white/10 bg-black/30 backdrop-blur-xl relative">
        {/* Left: Branding */}
        <div className="flex items-center gap-2.5">
          <SanjeevaniOrb state={convState === 'idle' ? 'idle' : convState} size={28} />
          <div>
            <h2 className="font-serif font-bold text-white text-sm sm:text-base leading-tight tracking-wide flex items-center gap-2">
              Dr. Sanjeevani Live
            </h2>
            <p className="text-xs text-white/50 hidden sm:block">Hands-Free Neural Voice Consultation</p>
          </div>
        </div>

        {/* Center: Frosted Capsule Close Pill */}
        <div className="absolute left-1/2 -translate-x-1/2">
          <button
            onClick={handleEndCall}
            className="px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold text-white/90 border border-white/20 bg-white/10 hover:bg-white/15 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95"
            title="चैट बंद करें / Close voice chat"
          >
            <X className="w-3.5 h-3.5 text-white/70" />
            <span>{l('चैट बंद करें', 'Close chat', 'Band karein')}</span>
          </button>
        </div>

        {/* Right: Language Toggle & Tier Pill */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSttLangOverride(prev => (prev === 'en-IN' || (!prev && detectedLanguage === 'english')) ? 'hi-IN' : 'en-IN')}
            className="px-2.5 py-1 rounded-full text-xs font-bold border border-white/20 bg-white/10 hover:bg-white/20 text-white/90 transition-all flex items-center gap-1 shadow-sm"
            title="Aawaaz ki bhasha badlein (Hindi / English)"
          >
            🎙️ {effectiveLang === 'en-IN' ? 'EN' : 'HI'}
          </button>
          <div className={`hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border border-white/10 ${tc.bg} ${tc.text}`}>
            <span className={`w-2 h-2 rounded-full ${tier === 'Green' ? 'animate-pulse' : ''} ${tc.dot}`} />
            Tier {tier}
          </div>
        </div>
      </header>

      {/* ── CENTRAL HERO & CONVERSATION AREA ───────────────────────── */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-2 sm:py-3 min-h-0 overflow-hidden">

        <div className="w-full max-w-md sm:max-w-lg flex flex-col items-center">

          {/* Permission Notice Banner if needed */}
          {micNotice && (
            <div className="w-full mb-4 px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-2 shadow-lg backdrop-blur-md">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>{micNotice}</span>
              </div>
              <button
                onClick={startListening}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs transition-colors shrink-0"
              >
                Mic Chalu Karein
              </button>
            </div>
          )}

          {/* Interactive Centered Orb (Clickable to interrupt / start) */}
          <div
            onClick={toggleListeningOrInterrupt}
            className="relative flex items-center justify-center mb-4 sm:mb-6 cursor-pointer group"
            title={convState === 'speaking' ? 'Tap karein bolna band karne ke liye' : 'Tap karein bolna shuru karne ke liye'}
          >
            {/* Ambient Outer Aura */}
            <div
              className={`absolute rounded-full transition-all duration-700 pointer-events-none ${convState === 'speaking'
                  ? 'w-56 h-56 sm:w-68 sm:h-68 bg-[#8ED14C]/25 shadow-[0_0_100px_rgba(142,209,76,0.4)]'
                  : convState === 'listening'
                    ? 'w-56 h-56 sm:w-68 sm:h-68 bg-[#D4A359]/25 shadow-[0_0_100px_rgba(212,163,89,0.4)]'
                    : convState === 'thinking'
                      ? 'w-56 h-56 sm:w-68 sm:h-68 bg-[#2E4057]/50 shadow-[0_0_90px_rgba(46,64,87,0.5)]'
                      : 'w-44 h-44 sm:w-52 sm:h-52 bg-white/5'
                }`}
            />

            {/* Pulsing Ripple Halo */}
            <div
              className={`absolute rounded-full border-2 transition-all duration-700 pointer-events-none ${convState === 'listening'
                  ? 'w-48 h-48 sm:w-56 sm:h-56 border-gold-warm/60 animate-ping'
                  : convState === 'speaking'
                    ? 'w-48 h-48 sm:w-56 sm:h-56 border-forest/50 animate-ping'
                    : 'w-40 h-40 border-white/10'
                }`}
            />

            {/* Majestic Living Sanjeevani Orb */}
            <SanjeevaniOrb
              state={convState === 'idle' ? 'idle' : convState}
              size={136}
              amplitude={convState === 'speaking' ? 0.65 : convState === 'listening' ? 0.35 : 0}
            />

            {/* Mic / Volume State Badge */}
            <div className="absolute -bottom-2.5 flex items-center justify-center shadow-xl">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center border-2 border-[#09121A] transition-all ${convState === 'listening'
                  ? 'bg-gold-warm text-[#1E2A43] shadow-[0_0_20px_rgba(212,163,89,0.7)] scale-110'
                  : convState === 'speaking'
                    ? 'bg-forest text-white shadow-[0_0_20px_rgba(27,77,62,0.7)]'
                    : convState === 'thinking'
                      ? 'bg-[#2E4057] text-white animate-spin'
                      : 'bg-white/15 text-white/70'
                }`}>
                {convState === 'speaking'
                  ? <Volume2 className="w-4 h-4 animate-pulse" />
                  : <Mic className={`w-4 h-4 ${convState === 'listening' ? 'animate-bounce' : ''}`} />
                }
              </div>
            </div>
          </div>

          {/* Dynamic Audio Frequency Soundwave (Vino Costa / Roobinium Style) */}
          <div className="flex items-center justify-center gap-1.5 h-9 mb-4">
            <span className={`w-1 rounded-full bg-gradient-to-t from-sage to-booti-glow transition-all ${convState === 'speaking' || convState === 'listening' ? 'animate-wave-1' : 'h-1.5 opacity-30'}`} />
            <span className={`w-1 rounded-full bg-gradient-to-t from-gold-warm to-amber-300 transition-all ${convState === 'speaking' || convState === 'listening' ? 'animate-wave-2' : 'h-2 opacity-30'}`} />
            <span className={`w-1.5 rounded-full bg-gradient-to-t from-sage to-emerald-400 transition-all ${convState === 'speaking' || convState === 'listening' ? 'animate-wave-3' : 'h-3 opacity-30'}`} />
            <span className={`w-1 rounded-full bg-gradient-to-t from-gold-warm to-amber-400 transition-all ${convState === 'speaking' || convState === 'listening' ? 'animate-wave-4' : 'h-1.5 opacity-30'}`} />
            <span className={`w-1.5 rounded-full bg-gradient-to-t from-sage to-booti-glow transition-all ${convState === 'speaking' || convState === 'listening' ? 'animate-wave-2' : 'h-2.5 opacity-30'}`} />
            <span className={`w-1 rounded-full bg-gradient-to-t from-gold-warm to-amber-300 transition-all ${convState === 'speaking' || convState === 'listening' ? 'animate-wave-3' : 'h-1 opacity-30'}`} />
            <span className={`w-1 rounded-full bg-gradient-to-t from-sage to-emerald-400 transition-all ${convState === 'speaking' || convState === 'listening' ? 'animate-wave-1' : 'h-2 opacity-30'}`} />
          </div>

          {/* Explicit Clinical Turn-Taking Status Banner */}
          <div
            className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full border shadow-lg mb-3 transition-all duration-300 ${
              convState === 'listening'
                ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-200 ring-2 ring-emerald-500/20'
                : convState === 'thinking'
                ? 'bg-amber-950/90 border-amber-400/60 text-amber-200 ring-2 ring-amber-500/20'
                : convState === 'speaking'
                ? 'bg-sky-950/90 border-sky-400/60 text-sky-200 ring-2 ring-sky-500/20'
                : 'bg-slate-900/90 border-white/20 text-white/95'
            }`}
            role="status"
            aria-live="polite"
          >
            <span
              className={`w-3 h-3 rounded-full shrink-0 ${
                convState === 'listening'
                  ? 'bg-emerald-400 animate-ping'
                  : convState === 'thinking'
                  ? 'bg-amber-400 animate-pulse'
                  : convState === 'speaking'
                  ? 'bg-sky-400 animate-bounce'
                  : 'bg-sage'
              }`}
            />
            <span className="text-xs sm:text-sm font-bold tracking-wide">
              {convState === 'listening'
                ? l('🟢 सुन रहे हैं... कृपया बोलें 🎙️', '🟢 Listening... Please speak freely 🎙️', '🟢 Sun rahe hain... Kripya bolein 🎙️')
                : convState === 'thinking'
                ? l('🟡 डॉक्टर सोच रहे हैं... (विश्लेषण जारी) 💭', '🟡 Doctor Analyzing Symptoms... 💭', '🟡 Dr. Soch rahe hain... 💭')
                : convState === 'speaking'
                ? l('🔵 डॉक्टर संजीवनी बोल रही हैं... 🔊', '🔵 Dr. Sanjeevani Speaking Guidance... 🔊', '🔵 Dr. Sanjeevani bol rahi hain... 🔊')
                : l('⚪ बातचीत के लिए तैयार (बोलें या बटन दबाएं) ✅', '⚪ Ready to listen (Speak or tap mic) ✅', '⚪ Taiyar hain ✅')}
            </span>
          </div>

          {/* Status Label & Micro Hint */}
          <div className="text-center mb-2">
            <h3 className="font-serif text-white text-base sm:text-lg md:text-xl font-bold leading-tight tracking-wide drop-shadow-sm">
              {statusLabel}
            </h3>
            <p className="text-white/60 text-xs sm:text-xs mt-0.5 font-medium">
              {statusHint}
            </p>
          </div>

          {/* ── Prominent Real-time Speech Display ── */}
          <div className="my-2 sm:my-3 min-h-[60px] max-h-32 sm:max-h-40 overflow-y-auto w-full px-2 text-center flex items-center justify-center no-scrollbar">
            {interimUserText ? (
              <h2 className="text-base sm:text-xl md:text-2xl font-bold text-amber-300 leading-snug drop-shadow-md animate-fadeIn">
                "{interimUserText}"
              </h2>
            ) : latestUserText ? (
              <h2 className="text-sm sm:text-lg md:text-xl font-semibold text-white/95 leading-snug drop-shadow-md">
                "{latestUserText}"
              </h2>
            ) : (
              <h2 className="text-sm sm:text-base font-normal text-white/50 italic">
                {l('अपनी तकलीफ या लक्षण बोलकर बताएं…', 'Speak your symptoms naturally in Hindi, Garhwali, or English…')}
              </h2>
            )}
          </div>

          {/* Live Response & Doctor Guidance Card */}
          <div className="w-full bg-slate-900/80 rounded-2xl overflow-hidden shadow-card transition-all border border-white/15 mt-1">
            <div className="px-4 py-2.5 sm:py-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className={`text-xs font-bold uppercase tracking-wider ${tc.text}`}>
                  Dr. Sanjeevani
                </span>

                {/* Option to stop listening / read instead */}
                {convState === 'speaking' ? (
                  <button
                    type="button"
                    onClick={() => {
                      stopCurrentAudio();
                      updateConvState('idle');
                      setIsTextExpanded(true);
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-amber-500/25 hover:bg-amber-500/40 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer border border-amber-500/40"
                    title="Awaaz rokein aur screen par padhein"
                  >
                    <VolumeX className="w-3 h-3 text-amber-400" />
                    <span>आवाज़ रोकें (Mute)</span>
                  </button>
                ) : (latestReply && latestReply !== INITIAL_GREETING) ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const voiceText = latestVoiceTextRef.current || latestReply;
                        playVoiceAudio(latestAudioRef.current?.base64, latestAudioRef.current?.format, voiceText);
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[#8ED14C] text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                      title="Awaaz me sunein"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>सुनें (Listen)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsTextExpanded(p => !p)}
                      className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                      title="Pura nuskha padhein"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>{isTextExpanded ? 'संक्षिप्त ▴' : 'पूरा पढ़ें ▾'}</span>
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-white/50 font-mono">
                    {convState === 'thinking' ? 'Generating Voice…' : 'Neural Voice'}
                  </span>
                )}
              </div>

              <div className={`font-serif text-white/95 text-xs sm:text-sm leading-relaxed ${isTextExpanded ? 'max-h-56 overflow-y-auto pr-1 whitespace-pre-wrap' : 'line-clamp-2 sm:line-clamp-3'}`}>
                {latestReply}
              </div>
            </div>
          </div>

          {/* ── CENTRAL FLOATING DOCK ── */}
          <div className="w-full mt-4 flex items-center justify-center gap-4">
            <div className="bg-slate-900/90 rounded-full px-5 py-2 border border-white/20 shadow-xl flex items-center gap-4">
              {/* Left: Pause / Play toggle */}
              <button
                type="button"
                onClick={() => {
                  if (convState === 'speaking') {
                    stopCurrentAudio();
                    updateConvState('idle');
                  } else {
                    const voiceText = latestVoiceTextRef.current || latestReply;
                    playVoiceAudio(latestAudioRef.current?.base64, latestAudioRef.current?.format, voiceText);
                  }
                }}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/90 flex items-center justify-center transition-all cursor-pointer active:scale-95"
                title={convState === 'speaking' ? 'Pause Voice' : 'Play Voice'}
              >
                {convState === 'speaking' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {/* Center: Radiant Glowing Mic Button */}
              <button
                type="button"
                onClick={toggleListeningOrInterrupt}
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-xl ${
                  convState === 'listening'
                    ? 'bg-emergency text-white shadow-emergency/40 ring-4 ring-emergency/30 animate-pulse'
                    : 'bg-sage hover:bg-sage-deep text-white shadow-sage/40'
                }`}
                title={convState === 'speaking' ? 'Tap to stop speech' : 'Tap to speak'}
              >
                <Mic className="w-6 h-6" />
              </button>

              {/* Right: Done / Send Button */}
              <button
                type="button"
                onClick={async () => {
                  if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
                  const toSend = interimUserText.trim();
                  if (!toSend || convStateRef.current === 'thinking') return;
                  if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                    try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
                  }
                  dispatchUserMessage(toSend);
                }}
                disabled={!interimUserText.trim() || convState === 'thinking'}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/90 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-all cursor-pointer active:scale-95"
                title="Send Speech Immediately"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </button>
            </div>
          </div>

          {/* End Conversation Button */}
          <div className="w-full mt-3 sm:mt-4 space-y-2">
            <button
              onClick={handleEndCall}
              className="btn-emergency w-full max-w-xs mx-auto min-h-[52px] flex items-center justify-center gap-2.5 text-white py-3.5 px-6 rounded-2xl font-bold text-base transition-all shadow-md cursor-pointer active:scale-95"
            >
              <PhoneOff className="w-5 h-5" />
              <span>{l('कॉल समाप्त करें (बातचीत पूरी हुई)', 'End Call', 'Baat Khatam Karein')}</span>
            </button>

            <div className="flex items-center justify-between px-2 text-xs text-white/70 max-w-xs mx-auto font-medium">
              <span>{l('हाथ-मुक्त परामर्श सक्रिय', 'Hands-free mode active', 'Haath-mukt sakriya')}</span>
              <a href="tel:108" className="text-emergency font-bold underline transition-colors">
                {l('🚨 108 एम्बुलेंस', '🚨 108 Ambulance')}
              </a>
            </div>
          </div>

        </div>

      </div>

      {/* ── Persistent Large Docked Call 108 Button for Emergency (Red Tier) ── */}
      {tier === 'Red' && (
        <div className="shrink-0 z-40 bg-gradient-to-r from-red-600 to-[#B85042] px-4 py-3 sm:py-3.5 border-t-2 border-white/30 shadow-2xl flex items-center justify-between gap-3 animate-pulse">
          <div className="flex items-center gap-2.5 text-white min-w-0">
            <AlertCircle className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 text-white animate-bounce" />
            <div>
              <p className="font-extrabold text-xs sm:text-sm uppercase tracking-wide leading-tight">
                आपातकालीन चेतावनी • Critical Emergency Alert
              </p>
              <p className="text-xs text-white/90 truncate">
                Immediate medical evaluation required. Keep patient comfortable & call 108.
              </p>
            </div>
          </div>
          <a
            href="tel:108"
            className="touch-target px-5 sm:px-8 py-2.5 sm:py-3 rounded-xl bg-white text-red-600 hover:bg-gray-100 active:scale-95 font-black text-sm sm:text-base flex items-center gap-2 shadow-2xl shrink-0"
          >
            <PhoneCall className="w-4 h-4 sm:w-5 sm:h-5 text-red-600 fill-current" />
            <span>Call 108 Now</span>
          </a>
        </div>
      )}

      {/* Subtle Bottom Ambient Note */}
      <footer className="shrink-0 py-2.5 text-center text-white/30 text-xs">
        Sanjeevani apne aap sunti aur bolti hai • Kisi bhi waqt bolkar ya Orb tap karke baat karein
      </footer>
    </div>
  );
}
