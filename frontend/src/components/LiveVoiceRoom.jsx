import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PhoneOff, Volume2, VolumeX, Mic, X, AlertCircle, Sparkles, PhoneCall, CheckCircle2, BookOpen } from 'lucide-react';
import { sendChatMessage, getOrCreateConversationId } from '../api/client';
import {
  speakText,
  preloadSpeech,
  base64ToAudioUrl,
  transcribeAudio,
  applyPlaybackRate,
  stopAllVoiceAudio,
  startMediaRecorderCapture,
  isMobileAudioDevice,
  warmVoiceBackend,
  getMicErrorMessage,
} from '../api/voiceClient';
import { useTheme } from '../context/ThemeContext';
import SanjeevaniOrb from './SanjeevaniOrb';
import VoiceProviderSwitcher from './VoiceProviderSwitcher';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import { useLanguage } from '../context/LanguageContext';
import { useEmergency } from '../context/EmergencyContext';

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
  const { openEmergencyModal } = useEmergency();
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
  const [showVoiceStudio, setShowVoiceStudio] = useState(false);
  const { reducedMotion } = useTheme();
  const [liveAmplitude, setLiveAmplitude] = useState(0);
  const [disconnected, setDisconnected] = useState(false);
  const [vadMode, setVadMode] = useState(() => {
    const hasSR = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    return !hasSR || isMobileAudioDevice();
  });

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
  const recorderControllerRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const currentAudioRef = useRef(null);
  const stopSpeakRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const speechBufferRef = useRef('');
  const isRecognizingRef = useRef(false);
  const useWebSpeechRef = useRef(!vadMode);
  const vadCtxRef = useRef(null);
  const vadSourceRef = useRef(null);
  const vadAnalyserRef = useRef(null);
  const vadIntervalRef = useRef(null);
  const isFlushingRef = useRef(false);
  const isAcquiringMicRef = useRef(false);
  const startListeningRef = useRef(null);
  const dispatchUserMessageRef = useRef(null);
  const currentRequestIdRef = useRef(0);
  const currentAbortControllerRef = useRef(null);

  // Read actual microphone or browser-exposed playback samples without rerouting audio.
  useEffect(() => {
    setLiveAmplitude(0);
    if (reducedMotion || !['listening', 'speaking'].includes(convState)) return;
    let analyser = vadAnalyserRef.current;
    let source, playback;
    if (convState === 'speaking') {
      const ctx = vadCtxRef.current;
      const audio = currentAudioRef.current;
      if (!audio?.captureStream || ctx?.state !== 'running') return;
      try {
        playback = audio.captureStream();
        source = ctx.createMediaStreamSource(playback);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
      } catch {
        playback?.getTracks().forEach(track => track.stop());
        return;
      }
    }
    if (!analyser) return;
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      if (document.hidden) return;
      analyser.getFloatTimeDomainData(samples);
      const energy = samples.reduce((sum,v) => sum + v*v, 0);
      setLiveAmplitude(Math.min(1, Math.sqrt(energy / samples.length) * 7));
    }, 80);
    return () => {
      clearInterval(timer);
      source?.disconnect();
      playback?.getTracks().forEach(track => track.stop());
    };
  }, [convState, reducedMotion]);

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

  const stopVadMonitor = useCallback(() => {
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    setLiveAmplitude(0);
  }, []);

  const stopActiveRecorderQuietly = useCallback(async () => {
    stopVadMonitor();
    const ctrl = recorderControllerRef.current;
    recorderControllerRef.current = null;
    if (ctrl) {
      try {
        await ctrl.stop();
      } catch { /* ignore */ }
    }
  }, [stopVadMonitor]);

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

  /* ── Acquire Microphone Once (with Tap-to-Unlock AudioContext) ──────── */
  const ensureMicrophoneStream = useCallback(async () => {
    if (mediaStreamRef.current) {
      const tracks = mediaStreamRef.current.getAudioTracks();
      if (tracks.some((t) => t.readyState === 'live')) {
        if (vadCtxRef.current?.state === 'suspended') {
          vadCtxRef.current.resume().catch(() => {});
        }
        return mediaStreamRef.current;
      }
      mediaStreamRef.current = null;
    }

    if (isAcquiringMicRef.current) return null;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicNotice(l(
        'इस ब्राउज़र में माइक्रोफ़ोन ऑडियो रिकॉर्डिंग उपलब्ध नहीं है। कृपया Chrome या Safari का नया संस्करण उपयोग करें।',
        'Microphone recording is unavailable in this browser. Please use an up-to-date Chrome or Safari browser.'
      ));
      return null;
    }

    isAcquiringMicRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!isLiveActiveRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return null;
      }
      mediaStreamRef.current = stream;
      setDisconnected(false);
      stream.getAudioTracks()[0]?.addEventListener('ended', () => {
        if (!isLiveActiveRef.current || stream !== mediaStreamRef.current) return;
        mediaStreamRef.current = null;
        vadAnalyserRef.current = null;
        vadCtxRef.current?.close().catch(() => {});
        vadCtxRef.current = null;
        setDisconnected(true);
        setMicNotice(l('माइक कनेक्शन टूट गया। फिर से चालू करें।', 'Microphone disconnected. Reconnect and enable it again.'));
        if (convStateRef.current === 'listening') {
          updateConvState('idle');
          stopVadMonitor();
          recognitionRef.current?.abort();
          stopActiveRecorderQuietly();
        }
      }, { once:true });

      // Setup reusable AudioContext + AnalyserNode for zero-contention mobile RMS VAD
      const AudioCtx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
      if (AudioCtx && !vadCtxRef.current) {
        try {
          const ctx = new AudioCtx();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          analyser.smoothingTimeConstant = 0.35;
          src.connect(analyser);
          vadCtxRef.current = ctx;
          vadSourceRef.current = src;
          vadAnalyserRef.current = analyser;
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
        } catch (vadErr) {
          console.debug('[LiveVoiceRoom] VAD AudioContext init note:', vadErr);
        }
      }

      setMicNotice('');
      return stream;
    } catch (err) {
      console.warn('[LiveVoiceRoom] Microphone access error:', err);
      setMicNotice(getMicErrorMessage(err, l));
      return null;
    } finally {
      isAcquiringMicRef.current = false;
    }
  }, [l, stopActiveRecorderQuietly, stopVadMonitor, updateConvState]);

  /* ── Flush Recorded Audio & Transcribe via /voice/stt ───────────────── */
  const flushAndTranscribeTurn = useCallback(async (localTranscriptFallback = '') => {
    if (isFlushingRef.current || !isLiveActiveRef.current) return;
    isFlushingRef.current = true;

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    stopVadMonitor();
    speechBufferRef.current = '';

    try {
      if (recognitionRef.current && isRecognizingRef.current) {
        recognitionRef.current.abort();
      }
    } catch { /* ignore */ }
    isRecognizingRef.current = false;

    const ctrl = recorderControllerRef.current;
    recorderControllerRef.current = null;

    let audioBlob = null;
    if (ctrl) {
      try {
        audioBlob = await ctrl.stop();
      } catch { /* ignore */ }
    }

    if (!isLiveActiveRef.current) {
      isFlushingRef.current = false;
      return;
    }

    const fallbackClean = String(localTranscriptFallback || '').trim();

    if (audioBlob && audioBlob.size >= 150) {
      updateConvState('thinking');
      setInterimUserText(l('आवाज़ समझ रहे हैं…', 'Understanding your voice…'));
      try {
        const sarvamRes = await transcribeAudio(audioBlob);
        if (!isLiveActiveRef.current) {
          isFlushingRef.current = false;
          return;
        }
        const spoken = (sarvamRes?.transcript || fallbackClean || '').trim();
        isFlushingRef.current = false;
        if (spoken) {
          dispatchUserMessageRef.current?.(spoken);
          return;
        }
      } catch (sttErr) {
        console.warn('[LiveVoiceRoom] STT error:', sttErr);
        if (!isLiveActiveRef.current) {
          isFlushingRef.current = false;
          return;
        }
        if (fallbackClean) {
          isFlushingRef.current = false;
          dispatchUserMessageRef.current?.(fallbackClean);
          return;
        }
        setMicNotice(l(
          'आवाज़ सर्वर से जुड़ने में समय लग रहा है। कृपया दोबारा बोलें या ✓ दबाएं।',
          'Voice server took too long to respond. Please speak again.'
        ));
      }
    } else if (fallbackClean) {
      isFlushingRef.current = false;
      dispatchUserMessageRef.current?.(fallbackClean);
      return;
    }

    isFlushingRef.current = false;
    setInterimUserText('');
    updateConvState('idle');
    if (isLiveActiveRef.current) {
      setTimeout(() => startListeningRef.current?.(), 250);
    }
  }, [l, stopVadMonitor, updateConvState]);

  /* ── Client-Side RMS VAD Loop (Mobile / Non-WebSpeech Mode) ─────────── */
  const startVadMonitor = useCallback(() => {
    stopVadMonitor();
    const analyser = vadAnalyserRef.current;
    if (!analyser) return;

    const buf = new Uint8Array(analyser.fftSize);
    const startedAt = Date.now();
    let speechActiveFrames = 0;
    let speechDetected = false;
    let lastSpeechAt = Date.now();
    let noiseFloor = 0.014;

    vadIntervalRef.current = setInterval(() => {
      if (!isLiveActiveRef.current || convStateRef.current !== 'listening' || isFlushingRef.current) {
        return;
      }
      if (vadCtxRef.current?.state === 'suspended') {
        return;
      }

      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const normalized = (buf[i] - 128) / 128;
        sumSq += normalized * normalized;
      }
      const rms = Math.sqrt(sumSq / buf.length);


      if (!speechDetected && rms < 0.035) {
        noiseFloor = noiseFloor * 0.9 + rms * 0.1;
      }

      const threshold = Math.max(0.022, noiseFloor * 2.4);
      const now = Date.now();

      if (rms >= threshold) {
        speechActiveFrames++;
        lastSpeechAt = now;
        if (!speechDetected && speechActiveFrames >= 2) {
          speechDetected = true;
          setInterimUserText(l('सुन रहे हैं… बोलते रहें', 'Listening… keep speaking'));
        }
      } else {
        speechActiveFrames = 0;
      }

      const elapsed = now - startedAt;
      const silenceElapsed = now - lastSpeechAt;
      if ((speechDetected && silenceElapsed >= 1350 && elapsed >= 650) || elapsed >= 18000) {
        flushAndTranscribeTurn('');
      }
    }, 80);
  }, [flushAndTranscribeTurn, l, stopVadMonitor]);

  /* ── Speech Recognition / VAD Recorder Controls ─────────────────────── */
  const startListening = useCallback(async () => {
    if (!isLiveActiveRef.current || isFlushingRef.current) return;
    if (convStateRef.current === 'speaking' || convStateRef.current === 'thinking') return;

    const stream = await ensureMicrophoneStream();
    if (!stream || !isLiveActiveRef.current) {
      updateConvState('idle');
      return;
    }

    if (convStateRef.current === 'speaking' || convStateRef.current === 'thinking') {
      return;
    }

    await stopActiveRecorderQuietly();
    if (!isLiveActiveRef.current) return;

    try {
      recorderControllerRef.current = startMediaRecorderCapture(stream, 150);
    } catch (recErr) {
      console.warn('[LiveVoiceRoom] MediaRecorder start error:', recErr);
      setMicNotice(l('ऑडियो रिकॉर्डिंग शुरू नहीं हो सकी। कृपया माइक अनुमति जांचें।', 'Could not start audio recorder. Check mic permissions.'));
      updateConvState('idle');
      return;
    }

    updateConvState('listening');
    setMicNotice('');
    setInterimUserText('');
    speechBufferRef.current = '';

    if (useWebSpeechRef.current && recognitionRef.current) {
      try {
        if (!isRecognizingRef.current) {
          recognitionRef.current.lang = effectiveLangRef.current;
          recognitionRef.current.start();
        }
      } catch (err) {
        if (err?.name !== 'InvalidStateError') {
          console.debug('[Sanjeevani Voice] Switching to VAD recorder fallback:', err);
          useWebSpeechRef.current = false;
          setVadMode(true);
          startVadMonitor();
        }
      }
    } else {
      startVadMonitor();
    }
  }, [ensureMicrophoneStream, l, startVadMonitor, stopActiveRecorderQuietly, updateConvState]);

  startListeningRef.current = startListening;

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
        stopActiveRecorderQuietly();
        updateConvState('speaking');
      },
      onEnd: () => {
        if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          return;
        }
        updateConvState('idle');
        if (isLiveActiveRef.current) {
          setTimeout(() => startListeningRef.current?.(), 200);
        }
      },
    });
  }, [stopActiveRecorderQuietly, updateConvState]);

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
          stopActiveRecorderQuietly();
          updateConvState('speaking');
        };

        audio.onended = () => {
          try { URL.revokeObjectURL(audioUrl); } catch { /* ignore */ }
          if (currentAudioRef.current === audio) currentAudioRef.current = null;
          if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
            return;
          }
          updateConvState('idle');
          if (isLiveActiveRef.current) {
            setTimeout(() => startListeningRef.current?.(), 200);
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
        stopActiveRecorderQuietly();
        updateConvState('speaking');
      };

      streamAudio.onended = () => {
        if (currentAudioRef.current === streamAudio) currentAudioRef.current = null;
        if (!isLiveActiveRef.current || (reqId !== undefined && currentRequestIdRef.current !== reqId)) {
          return;
        }
        updateConvState('idle');
        if (isLiveActiveRef.current) {
          setTimeout(() => startListeningRef.current?.(), 200);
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
  }, [stopCurrentAudio, stopActiveRecorderQuietly, updateConvState, fallbackToVoiceClient]);

  /* ── Dispatch User Query ────────────────────────────────────────────── */
  const dispatchUserMessage = useCallback(async (userText) => {
    if (!userText || !userText.trim()) return;
    if (!isLiveActiveRef.current) return;
    const cleanText = userText.trim();

    // Abort any prior in-flight request and immediately halt previous audio
    abortInFlightRequest();
    stopCurrentAudio();
    await stopActiveRecorderQuietly();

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
        openEmergencyModal({
          source: 'live_voice_red_auto',
          reason: cleanText || 'Red-tier emergency detected during voice consultation',
          flags: Array.isArray(res.flags) ? res.flags : ['Voice emergency escalation'],
          autoTriggered: true,
        });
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
  }, [abortInFlightRequest, stopCurrentAudio, stopActiveRecorderQuietly, updateConvState, playVoiceAudio, fallbackToVoiceClient, openEmergencyModal]);

  dispatchUserMessageRef.current = dispatchUserMessage;

  /* ── Initialize Voice Pipeline (Desktop WebSpeech + Mobile VAD Recorder) ── */
  useEffect(() => {
    isLiveActiveRef.current = true;
    warmVoiceBackend();
    preloadSpeech(INITIAL_GREETING, 'hi', 'female');

    // Only use concurrent WebSpeech on non-mobile browsers that support it;
    // mobile OSes (Android/iOS) lock the hardware mic exclusively to one API.
    const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    let rec = null;

    if (SR && !isMobileAudioDevice()) {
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
        if (convStateRef.current === 'thinking' || convStateRef.current === 'speaking' || isFlushingRef.current) {
          return;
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
          silenceTimerRef.current = setTimeout(() => {
            const finalSpoken = activeText.trim();
            if (!finalSpoken || !isLiveActiveRef.current || convStateRef.current !== 'listening') return;
            flushAndTranscribeTurn(finalSpoken);
          }, debounceMs);
        }
      };

      rec.onerror = (e) => {
        isRecognizingRef.current = false;
        if (e.error === 'not-allowed' && !mediaStreamRef.current) {
          setMicNotice(getMicErrorMessage({ name: 'NotAllowedError' }, l));
        } else if (e.error === 'audio-capture' || e.error === 'network' || e.error === 'service-not-allowed' || e.error === 'language-not-supported') {
          // Seamless self-healing switch to pure MediaRecorder + RMS VAD
          useWebSpeechRef.current = false;
          setVadMode(true);
          if (isLiveActiveRef.current && convStateRef.current === 'listening') {
            startVadMonitor();
          }
        } else if (e.error === 'no-speech') {
          if (isLiveActiveRef.current && convStateRef.current === 'listening' && useWebSpeechRef.current) {
            setTimeout(() => {
              if (isLiveActiveRef.current && convStateRef.current === 'listening' && !isRecognizingRef.current && useWebSpeechRef.current) {
                try { rec.start(); } catch { /* ignore */ }
              }
            }, 300);
          }
        }
      };

      rec.onend = () => {
        isRecognizingRef.current = false;
        if (isLiveActiveRef.current && convStateRef.current === 'listening' && useWebSpeechRef.current) {
          setTimeout(() => {
            if (isLiveActiveRef.current && convStateRef.current === 'listening' && !isRecognizingRef.current && useWebSpeechRef.current) {
              try { rec.start(); } catch { /* ignore */ }
            }
          }, 250);
        }
      };

      recognitionRef.current = rec;
    } else {
      useWebSpeechRef.current = false;
      setVadMode(true);
    }

    // Pre-acquire microphone permission cleanly on mount, then open listening if greeting hasn't started playing
    ensureMicrophoneStream();
    fallbackToVoiceClient(INITIAL_GREETING);

    // Safety timer: if backend TTS greeting takes >1.8s (cold start) or autoplay blocks,
    // allow immediate listening instead of stalling the screen on idle.
    const bootTimer = setTimeout(() => {
      if (isLiveActiveRef.current && convStateRef.current === 'idle') {
        startListeningRef.current?.();
      }
    }, 1800);

    return () => {
      isLiveActiveRef.current = false;
      clearTimeout(bootTimer);
      abortInFlightRequest();
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      stopVadMonitor();

      const ctrl = recorderControllerRef.current;
      recorderControllerRef.current = null;
      if (ctrl) {
        try { ctrl.recorder?.stop(); } catch { /* ignore */ }
      }

      try {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
      } catch { /* ignore */ }

      try { vadCtxRef.current?.close(); } catch { /* ignore */ }
      vadCtxRef.current = null;

      try { rec?.abort(); } catch { /* ignore */ }
      stopCurrentAudio();
      stopAllVoiceAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Interactive Orb / Mic Button Tap ────────────────────────────────── */
  const toggleListeningOrInterrupt = () => {
    if (vadCtxRef.current?.state === 'suspended') {
      vadCtxRef.current.resume().catch(() => {});
    }

    if (convStateRef.current === 'speaking') {
      stopCurrentAudio();
      abortInFlightRequest();
      updateConvState('idle');
      startListeningRef.current?.();
    } else if (convStateRef.current === 'thinking') {
      if (isFlushingRef.current) return; // STT upload in flight
      stopCurrentAudio();
      abortInFlightRequest();
      updateConvState('idle');
      startListeningRef.current?.();
    } else if (convStateRef.current === 'listening') {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      const fallbackText = useWebSpeechRef.current ? interimUserText.trim() : '';
      flushAndTranscribeTurn(fallbackText);
    } else {
      startListeningRef.current?.();
    }
  };

  const handleEndCall = () => {
    setIsLiveActive(false);
    isLiveActiveRef.current = false;
    abortInFlightRequest();
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    stopVadMonitor();
    try { recognitionRef.current?.abort(); } catch { /* ignore */ }
    const ctrl = recorderControllerRef.current;
    recorderControllerRef.current = null;
    if (ctrl) {
      try { ctrl.recorder?.stop(); } catch { /* ignore */ }
    }
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
    } catch { /* ignore */ }
    try { vadCtxRef.current?.close(); } catch { /* ignore */ }
    vadCtxRef.current = null;
    stopCurrentAudio();
    stopAllVoiceAudio();
    onClose();
  };

  // A backgrounded room must not keep the microphone or a pending auto-restart.
  const closeHiddenRoom = React.useEffectEvent(handleEndCall);
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) closeHiddenRoom(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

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
    listening: l('आपकी बात सुन रहा हूँ… बोलिए', 'Listening to you… please speak', 'Aapki baat sun raha hoon…'),
    thinking: l('संजीवनी AI समझ रही हैं…', 'Sanjeevani AI is analyzing…', 'Soch raha hoon…'),
    speaking: l('संजीवनी AI बोल रही हैं…', 'Sanjeevani AI is speaking…', 'Bol raha hoon…'),
  }[convState];

  const statusHint = {
    idle: l('बोलना शुरू करें या माइक बटन दबाएं', 'Start speaking or tap the mic button', 'Bolna shuru karein ya Orb dabayein'),
    listening: vadMode
      ? l('बोलिए — रुकने पर या माइक/✓ दबाने पर तुरंत उत्तर मिलेगा', 'Speak — auto-sends on pause, or tap Mic / ✓ to send', 'Baat karke Mic ya ✓ dabayein')
      : l('बोलते रहिए (थोड़ा रुकने पर उत्तर मिलेगा)', 'Keep speaking (responds when you pause)', 'Baat karte rahiye'),
    thinking: l('चिकित्सीय सलाह तैयार हो रही है…', 'Preparing clinical guidance…', 'Sanjeevani uttar taiyar kar rahi hai…'),
    speaking: l('रोकने के लिए बीच में बोलें या बटन दबाएं', 'To pause, speak or tap the button', 'Rokne ke liye tap karein'),
  }[convState];

  /* ── RENDER ────────────────────────────────────────────────────────── */
  return (
    <div
      className="fixed inset-0 z-[99999] w-screen h-[100dvh] flex flex-col justify-between overflow-hidden select-none text-[#EEF3F0]"
      style={{ background: 'radial-gradient(ellipse at 50% 15%, #16372E 0%, #0D1E19 52%, #07110E 100%)' }}
    >
      {/* Visual Pulse Frame for Red Emergency Tier */}
      {(isRedAlert || tier === 'Red') && (
        <div className="absolute inset-0 pointer-events-none z-50 border-4 sm:border-8 border-[#B42824] animate-pulse bg-[#B42824]/10" />
      )}

      {/* Top Voice Room Bar */}
      <header className="shrink-0 flex flex-wrap gap-2 items-center justify-between px-3 sm:px-8 py-3 sm:py-4 border-b border-white/10 bg-black/25 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <SanjeevaniOrb state={convState === 'idle' ? 'idle' : convState} size={30} />
          <div className="min-w-0">
            <h2 className="font-serif font-bold text-white text-sm sm:text-base leading-tight truncate">
              Sanjeevani AI
            </h2>
            <p className="text-xs text-[#9AB0A7] hidden sm:block truncate">
              {l('हाथ-मुक्त आवाज़ परामर्श कक्ष', 'Hands-free voice consultation')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleEndCall}
          className="px-4 py-2 rounded-xl text-xs font-bold text-white border border-white/20 bg-white/10 hover:bg-white/20 transition-colors flex items-center gap-1.5 min-h-[42px] cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>{l('कक्ष बंद करें', 'Exit Room')}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <VoiceProviderSwitcher
            mode="compact"
            onCustomize={() => setShowVoiceStudio(true)}
            className="hidden xs:inline-flex"
          />
          <button
            type="button"
            onClick={() => setSttLangOverride(prev => (prev === 'en-IN' || (!prev && detectedLanguage === 'english')) ? 'hi-IN' : 'en-IN')}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-white/20 bg-white/10 hover:bg-white/20 text-white min-h-[40px] cursor-pointer"
            title="Switch Voice Language (Hindi / English)"
          >
            {effectiveLang === 'en-IN' ? 'Lang: EN' : 'भाषा: हिं'}
          </button>
          <div className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-white/15 ${tc.bg} ${tc.text}`}>
            <span className={`w-2 h-2 rounded-full ${tc.dot}`} />
            <span>Tier {tier}</span>
          </div>
        </div>
      </header>

      {/* Center Stage */}
      <div className="flex-1 flex flex-col items-center px-4 py-3 min-h-0 overflow-y-auto">
        <div className="w-full max-w-lg flex flex-col items-center my-auto">
          {/* Mic Notice if permission missing */}
          {micNotice && (
            <div role="alert" className="w-full mb-4 px-4 py-3 rounded-2xl bg-[#C97A24]/20 border border-[#F0CF94]/40 text-[#FEF7EA] text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#F0CF94]" />
                <span>{micNotice}</span>
              </div>
              <button
                type="button"
                onClick={startListening}
                className="px-3 py-1.5 rounded-xl bg-[#F5C19E] min-h-11 hover:opacity-90 text-[#162920] font-bold text-xs shrink-0 cursor-pointer"
              >
                {l('माइक चालू करें', 'Enable Mic')}
              </button>
            </div>
          )}

          {/* Central Botanical Voice Orb */}
          <div
            onClick={toggleListeningOrInterrupt}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleListeningOrInterrupt();
              }
            }}
            aria-label={convState === 'speaking' ? 'Stop AI voice' : 'Start speaking'}
            className="relative flex items-center justify-center mb-5 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6FD0A3] rounded-full p-2"
          >
            <div
              className={`absolute rounded-full transition-all duration-500 pointer-events-none ${
                convState === 'speaking'
                  ? 'w-52 h-52 bg-[#6FD0A3]/18'
                  : convState === 'listening'
                  ? 'w-52 h-52 bg-[#D58B62]/20'
                  : convState === 'thinking'
                  ? 'w-48 h-48 bg-[#225E7C]/25'
                  : 'w-40 h-40 bg-white/5'
              }`}
            />

            <SanjeevaniOrb
              state={disconnected && convState === 'idle' ? 'disconnected' : convState}
              size={140}
              amplitude={liveAmplitude}
            />

            <div className="absolute -bottom-1 flex items-center justify-center">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center border-2 border-[#0D1E19] shadow-lg transition-transform ${
                  convState === 'listening'
                    ? 'bg-[#D58B62] text-white scale-110'
                    : convState === 'speaking'
                    ? 'bg-[#1E6B47] text-white'
                    : convState === 'thinking'
                    ? 'bg-[#225E7C] text-white'
                    : 'bg-white/15 text-white'
                }`}
              >
                {convState === 'speaking' ? <Volume2 className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </div>
            </div>
          </div>

          {/* Explicit Turn-Taking State Pill */}
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full border mb-3 text-xs sm:text-sm font-bold ${
              convState === 'listening'
                ? 'bg-[#D58B62]/20 border-[#D58B62]/60 text-[#FFE5D6]'
                : convState === 'thinking'
                ? 'bg-[#225E7C]/25 border-[#6CB4D4]/50 text-[#D8EFFA]'
                : convState === 'speaking'
                ? 'bg-[#1E6B47]/30 border-[#6FD0A3]/60 text-[#DDFCEB]'
                : 'bg-white/10 border-white/20 text-white'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                convState === 'listening'
                  ? 'bg-[#D58B62] animate-ping'
                  : convState === 'thinking'
                  ? 'bg-[#6CB4D4] animate-pulse'
                  : convState === 'speaking'
                  ? 'bg-[#6FD0A3]'
                  : 'bg-[#9AB0A7]'
              }`}
            />
            <span>{micNotice && convState === 'idle' ? l('माइक बंद है', 'Microphone off') : statusLabel}</span>
          </div>

          <p className="text-xs text-[#9AB0A7] text-center mb-3">{micNotice && convState === 'idle' ? l('फिर प्रयास करें या चैट में लिखें।', 'Retry or exit to type in chat.') : statusHint}</p>

          {/* Live Patient Speech Transcript */}
          <div className="my-2 min-h-[56px] max-h-32 overflow-y-auto w-full px-3 text-center flex items-center justify-center no-scrollbar">
            {interimUserText ? (
              <p className="text-base sm:text-xl font-bold text-[#F5C19E] leading-snug">"{interimUserText}"</p>
            ) : latestUserText ? (
              <p className="text-sm sm:text-lg font-semibold text-white/95 leading-snug">"{latestUserText}"</p>
            ) : (
              <p className="text-sm text-white/55 italic">
                {!micNotice && l('अपनी तकलीफ या लक्षण बोलकर बताएं…', 'Speak naturally in Hindi, Garhwali, or English…')}
              </p>
            )}
          </div>

          {/* Live Doctor Guidance Card */}
          <div className="w-full rounded-2xl bg-[#11231E]/95 border border-white/15 p-4 mt-1 space-y-2 shadow-elevated">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6FD0A3]">
                Dr. Sanjeevani
              </span>

              {convState === 'speaking' ? (
                <button
                  type="button"
                  onClick={() => {
                    stopCurrentAudio();
                    updateConvState('idle');
                    setIsTextExpanded(true);
                  }}
                  className="px-3 py-1 rounded-xl bg-[#D58B62]/25 hover:bg-[#D58B62]/40 text-[#FFE5D6] text-xs font-bold inline-flex items-center gap-1.5 border border-[#D58B62]/45 cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>{l('आवाज़ रोकें', 'Pause Audio')}</span>
                </button>
              ) : latestReply && latestReply !== INITIAL_GREETING ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const voiceText = latestVoiceTextRef.current || latestReply;
                      playVoiceAudio(latestAudioRef.current?.base64, latestAudioRef.current?.format, voiceText);
                    }}
                    className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-[#86EFAC] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{l('सुनें', 'Replay')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsTextExpanded((p) => !p)}
                    className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isTextExpanded ? l('संक्षिप्त', 'Collapse') : l('पूरा पढ़ें', 'Expand')}</span>
                  </button>
                </div>
              ) : (
                <span className="text-xs text-white/50 font-mono">
                  {convState === 'thinking' ? 'Thinking…' : 'Neural Voice'}
                </span>
              )}
            </div>

            <div className={`font-serif text-[#EEF3F0] text-xs sm:text-sm leading-relaxed ${isTextExpanded ? 'max-h-52 overflow-y-auto pr-1 whitespace-pre-wrap' : 'line-clamp-3'}`}>
              {latestReply}
            </div>
          </div>

          {/* Accessible Control Dock */}
          <div className="w-full mt-5 flex flex-col items-center gap-3">
            <div className="bg-[#122620] rounded-full px-5 py-2.5 border border-white/15 shadow-elevated flex items-center gap-5">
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
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label={convState === 'speaking' ? 'Mute voice' : 'Replay voice'}
              >
                {convState === 'speaking' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={toggleListeningOrInterrupt}
                className={`w-16 h-16 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-xl ${
                  convState === 'listening'
                    ? 'bg-[#B42824] text-white ring-4 ring-[#B42824]/35 animate-pulse'
                    : 'bg-[#2C5E50] hover:bg-[#1E6B47] text-white border-2 border-[#6FD0A3]/40'
                }`}
                aria-label={convState === 'listening' ? 'Stop microphone' : 'Tap to speak'}
              >
                <Mic className="w-7 h-7" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (vadCtxRef.current?.state === 'suspended') {
                    vadCtxRef.current.resume().catch(() => {});
                  }
                  if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
                  if (convStateRef.current === 'thinking') return;
                  const fallbackText = useWebSpeechRef.current ? interimUserText.trim() : '';
                  flushAndTranscribeTurn(fallbackText);
                }}
                disabled={convState === 'thinking' || (convState !== 'listening' && !interimUserText.trim())}
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-[#86EFAC] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
                aria-label="Send spoken transcript immediately"
              >
                <CheckCircle2 className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleEndCall}
              className="btn-emergency w-full max-w-xs min-h-[50px] flex items-center justify-center gap-2 rounded-2xl text-sm font-bold cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>{l('वार्तालाप समाप्त करें', 'End Voice Consultation')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Persistent Red Tier 108 Bar */}
      {tier === 'Red' && (
        <div className="shrink-0 z-40 bg-[#B42824] px-4 py-3 border-t border-white/25 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-white min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-xs sm:text-sm uppercase tracking-wide truncate">
                {l('तत्काल आपातकाल चेतावनी', 'Critical Emergency Alert')}
              </p>
              <p className="text-xs text-white/90 truncate">
                {l('तुरंत नजदीकी अस्पताल जाएं या 108 पर कॉल करें।', 'Immediate hospital evaluation required. Call 108.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openEmergencyModal({ source: 'live_voice_room', reason: 'Critical Emergency Alert during Voice Consult' })}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#B42824] font-bold text-sm flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <PhoneCall className="w-4 h-4 fill-current" />
            <span>{l('कॉल 108 / परिवार', 'Call SOS & Family')}</span>
          </button>
        </div>
      )}
      {/* Audio Model & Voice Studio Dialog */}
      <Dialog open={showVoiceStudio} onOpenChange={setShowVoiceStudio}>
        <DialogContent className="block max-w-3xl w-[95vw] max-h-[85dvh] overflow-y-auto p-5 sm:p-6">
          <DialogHeader className="pb-2">
            <DialogTitle>{l('आवाज़ इंजन व ऑडियो मॉडल बदलें', 'Switch Audio Model & Voice (Sarvam / Bhashini)')}</DialogTitle>
            <DialogDescription>
              {l(
                'अगली प्रतिक्रिया के लिए अपनी पसंद का सर्वम AI या भाषिणी AI मॉडल व आवाज़ चुनें।',
                'Select your preferred Sarvam Bulbul or Bhashini Indic audio model for upcoming replies.'
              )}
            </DialogDescription>
          </DialogHeader>
          <VoiceProviderSwitcher mode="settings-card" defaultExpanded={true} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
