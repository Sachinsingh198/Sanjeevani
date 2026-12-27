import { useJournal } from '../journey/JournalProvider'
import toast from 'react-hot-toast'
import { evaluateLocalRedFlags } from '../lib/localTriageFallback';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PhoneOff, Volume2, VolumeX, Mic, X, AlertCircle, Sparkles, PhoneCall, CheckCircle2, BookOpen, Keyboard, Camera, Send, MessageCircle, Pause, Play, Gauge, MessageSquareText } from 'lucide-react';
import { playVoiceEarcon } from '../lib/audioSynthesizer';

import {
  streamSpeech,
  speakText,
  base64ToAudioUrl,
  transcribeAudio,
  stopAllVoiceAudio,
  startMediaRecorderCapture,
  isMobileAudioDevice,
  warmVoiceBackend,
  getMicErrorMessage,
} from '../api/voiceClient';
import { enableLiveSpeaker, liveSpeaker } from '../api/liveSpeaker';
import { useTheme } from '../context/ThemeContext';
import Presence from '../sanctuary/Presence';
import Workflow from '../sanctuary/Workflow';
import './visuals/aurora.css';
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


/* ─── Tier colour mapping ──────────────────────────────────────────────── */
const TIER_COLOR = {
  Green: { bg: 'bg-forest/20', text: 'text-emerald-200', dot: 'bg-emerald-300' },
  Yellow: { bg: 'bg-warning/20', text: 'text-yellow-200', dot: 'bg-warning' },
  Red: { bg: 'bg-emergency/25', text: 'text-red-200', dot: 'bg-emergency' },
};

const INITIAL_GREETING = 'Namaste! Main Sanjeevani hoon. Aaj kis baare mein baat karein?';

export default function LiveVoiceRoom({ onClose, onTurn, onOpenPhoto, trace, progress }) {
  const { lang, l } = useLanguage();
  const journal = useJournal();
  const turnHandler = useRef(onTurn);
  turnHandler.current = onTurn;
  const greeting = useRef(lang === 'en' ? 'Hello, I’m Sanjeevani. What would you like to talk about?' : INITIAL_GREETING).current;
  const playbackLanguage = useRef(lang === 'en' ? 'en' : 'hi');
  const transcription = useRef(null);
  const { openEmergencyModal } = useEmergency();
  const [convState, setConvState] = useState('idle'); // idle | listening | thinking | speaking
  const [pendingSpeech, setPendingSpeech] = useState(null);
  const [latestUserText, setLatestUserText] = useState('');
  const [interimUserText, setInterimUserText] = useState('');
  const [latestReply, setLatestReply] = useState(greeting);
  const [tier, setTier] = useState('NOT_ASSESSED');
  const [isRedAlert, setIsRedAlert] = useState(false);
  const [isLiveActive, setIsLiveActive] = useState(true);
  const [transcript, setTranscript] = useState([]);
  const [micNotice, setMicNotice] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState(lang === 'en' ? 'english' : 'hindi');
  const [network,setNetwork]=useState(()=>navigator.onLine?navigator.connection?.effectiveType||'':'offline')
  const [responseMs,setResponseMs]=useState(null)
  const [waiting,setWaiting]=useState(false)
  const [dialect,setDialect]=useState(lang==='garh')
  useEffect(()=>{
    const update=()=>setNetwork(navigator.onLine?navigator.connection?.effectiveType||'':'offline')
    navigator.connection?.addEventListener('change',update)
    window.addEventListener('offline',update)
    window.addEventListener('online',update)
    return ()=>{navigator.connection?.removeEventListener('change',update);window.removeEventListener('offline',update);window.removeEventListener('online',update)}
  },[])
  const [sttLangOverride, setSttLangOverride] = useState(null);
  const [isTextExpanded, setIsTextExpanded] = useState(false);
  const [showVoiceStudio, setShowVoiceStudio] = useState(false);
  const { reducedMotion, highContrast, saveData } = useTheme();
  const [disconnected, setDisconnected] = useState(false);
  const [isSlowSpeed, setIsSlowSpeed] = useState(false);
  const isSlowSpeedRef = useRef(false);
  isSlowSpeedRef.current = isSlowSpeed;
  const [pushToTalk, setPushToTalk] = useState(false);
  const pushToTalkRef = useRef(false);
  pushToTalkRef.current = pushToTalk;
  const [pausedByBg, setPausedByBg] = useState(false);
  const [isNoisyEnv, setIsNoisyEnv] = useState(false);
  const [showTypedInput, setShowTypedInput] = useState(false);
  const [typedDraft, setTypedDraft] = useState('');
  const [showFullTranscript, setShowFullTranscript] = useState(false);
  const [showEndSummary, setShowEndSummary] = useState(false);
  const [lastOutcome, setLastOutcome] = useState(null);
  const barsRef = useRef(null);
  const energyRef = useRef(0);
  const [mode,setMode] = useState(()=>localStorage.sjVoiceStyle || 'orb');
  const safeMode = reducedMotion || highContrast || saveData || localStorage.sjLite==='1' || tier === 'Red' ? 'simple': mode;
  const noiseFloorRef = useRef(0.014);
  const bargeInFramesRef = useRef(0);
  const bargeInIntervalRef = useRef(null);
  const [vadMode, setVadMode] = useState(() => {
    const hasSR = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    return !hasSR || isMobileAudioDevice();
  });

  const [playback, setPlayback] = useState('idle');
  const resumeTimerRef = useRef(null);
  const latestAudioRef = useRef(null);
  const latestVoiceTextRef = useRef('');

  const effectiveLang = sttLangOverride || (/^en/i.test(detectedLanguage) ? 'en-IN' : 'hi-IN');
  const effectiveLangRef = useRef(effectiveLang);
  effectiveLangRef.current = effectiveLang;

  const convStateRef = useRef('idle');
  convStateRef.current = convState;
  const isLiveActiveRef = useRef(true);
  isLiveActiveRef.current = isLiveActive;
  const tierRef = useRef('NOT_ASSESSED');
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

  // Update waveform bar transforms directly via DOM refs (avoids re-rendering the entire room 12x/sec).
  useEffect(() => {
    const resetBars = () => {
      energyRef.current=0;
      barsRef.current?.parentElement?.style.removeProperty('--sj-level');
      const children = barsRef.current?.children;
      if (!children) return;
      for (let i = 0; i < children.length; i++) children[i].style.transform = 'scaleY(1)';
    };
    if (reducedMotion || !['listening', 'speaking'].includes(convState)) {
      resetBars();
      return;
    }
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
      if (document.hidden || !barsRef.current) return;
      analyser.getFloatTimeDomainData(samples);
      const energy = samples.reduce((sum, v) => sum + v * v, 0);
      const amp = Math.min(1, Math.sqrt(energy / samples.length) * 7);
      energyRef.current = amp;
      barsRef.current.parentElement?.style.setProperty('--sj-level',String(amp));
      const children = barsRef.current.children;
      for (let i = 0; i < children.length; i++) {
        children[i].style.transform = `scaleY(${1 + amp * (1 + Math.sin(i * 2.2) ** 2)})`;
      }
    }, 80);
    return () => {
      clearInterval(timer);
      resetBars();
      source?.disconnect();
      playback?.getTracks().forEach(track => track.stop());
    };
  }, [convState, reducedMotion]);

  /* ── Stop Helpers ────────────────────────────────────────────────────── */
  const stopBargeInMonitor = useCallback(() => {
    if (bargeInIntervalRef.current) {
      clearInterval(bargeInIntervalRef.current);
      bargeInIntervalRef.current = null;
    }
    bargeInFramesRef.current = 0;
  }, []);

  /* ── In-flight Request Canceller ─────────────────────────────────────── */
  const abortInFlightRequest = useCallback(() => {
    transcription.current?.abort();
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
    stopBargeInMonitor();
    clearTimeout(resumeTimerRef.current);
    currentAudioRef.current = null;
    setPlayback('idle');
    if (stopSpeakRef.current) {
      try {
        stopSpeakRef.current();
      } catch { /* ignore */ }
      stopSpeakRef.current = null;
    }
    stopAllVoiceAudio();
  }, [stopBargeInMonitor]);

  /* ── Hands-Free Barge-In Monitor (calibrated above echo/noise floor) ── */
  const startBargeInMonitor = useCallback(() => {
    stopBargeInMonitor();
    const analyser = vadAnalyserRef.current;
    if (!analyser || pushToTalkRef.current) return;
    const buf = new Uint8Array(analyser.fftSize);
    bargeInFramesRef.current = 0;

    bargeInIntervalRef.current = setInterval(() => {
      if (!isLiveActiveRef.current || convStateRef.current !== 'speaking' || pushToTalkRef.current) {
        return;
      }
      if (vadCtxRef.current?.state === 'suspended') return;
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const normalized = (buf[i] - 128) / 128;
        sumSq += normalized * normalized;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      const bargeThreshold = Math.max(0.088, Math.min(0.29, noiseFloorRef.current * 4.4));
      if (rms >= bargeThreshold) {
        bargeInFramesRef.current++;
        if (bargeInFramesRef.current >= (rms > bargeThreshold * 2 ? 3 : 4)) {
          stopBargeInMonitor();
          stopCurrentAudio();
          abortInFlightRequest();
          updateConvState('idle');
          playVoiceEarcon('listen');
          startListeningRef.current?.();
        }
      } else {
        bargeInFramesRef.current = Math.max(0, bargeInFramesRef.current - 1);
      }
    }, 80);
  }, [abortInFlightRequest, stopBargeInMonitor, stopCurrentAudio, updateConvState]);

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
      stopBargeInMonitor();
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
  }, [l, stopActiveRecorderQuietly, stopVadMonitor, stopBargeInMonitor, updateConvState]);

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
        transcription.current?.abort();
        const stt = new AbortController();
        transcription.current = stt;
        const sarvamRes = await transcribeAudio(audioBlob, {language:effectiveLangRef.current, signal:stt.signal});
        if (stt.signal.aborted) return;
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
        if (sttErr.code === 'ERR_CANCELED') { isFlushingRef.current = false; return; }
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
      resumeTimerRef.current = setTimeout(() => startListeningRef.current?.(), 250);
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


      if (!speechDetected && rms < 0.08) {
        noiseFloor = noiseFloor * 0.9 + rms * 0.1;
        noiseFloorRef.current = noiseFloor;
        setIsNoisyEnv((prev) => (noiseFloor > 0.055 ? true : noiseFloor < 0.04 ? false : prev));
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
      // Keep longer pauses for a short utterance or a noisy microphone.
      const pauseMs = noiseFloor < 0.04 && lastSpeechAt - startedAt > 2500 ? 1050 : 1350;
      // In push-to-talk mode never auto-submit on silence; only flush on safety ceiling (30s) or release.
      if ((!pushToTalkRef.current && speechDetected && silenceElapsed >= pauseMs && elapsed >= 650) || elapsed >= 30000) {
        flushAndTranscribeTurn('');
      }
    }, 80);
  }, [flushAndTranscribeTurn, l, stopVadMonitor]);

  /* ── Speech Recognition / VAD Recorder Controls ─────────────────────── */
  const startListening = useCallback(async () => {
    if (!isLiveActiveRef.current || isFlushingRef.current) return;
    if (convStateRef.current !== 'idle') return;

    const stream = await ensureMicrophoneStream();
    if (!stream || !isLiveActiveRef.current || convStateRef.current !== 'idle') return;

    await stopActiveRecorderQuietly();
    if (!isLiveActiveRef.current || convStateRef.current !== 'idle') return;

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
    playVoiceEarcon('listen');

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

  const playVoiceAudio = useCallback((text, { introductory = false, replay = false, retry = false } = {}) => {
    if (!isLiveActiveRef.current) return;
    const reqId = currentRequestIdRef.current;
    const valid = () => isLiveActiveRef.current && currentRequestIdRef.current === reqId;
    stopCurrentAudio();
    if (replay) enableLiveSpeaker();
    clearTimeout(silenceTimerRef.current);
    updateConvState('thinking');
    setPlayback('preparing');
    stopActiveRecorderQuietly();
    try { recognitionRef.current?.abort(); } catch { /* already stopped */ }
    isRecognizingRef.current = false;

    const resume = () => {
      if (!valid()) return;
      currentAudioRef.current = null;
      setPlayback('idle');
      updateConvState('idle');
      resumeTimerRef.current = setTimeout(() => {
        if (valid() && convStateRef.current === 'idle') startListeningRef.current?.();
      }, 200);
    };

    const failed = () => {
      if (!valid()) return;
      // A greeting is optional. A missed answer must stay available for retry.
      if (introductory) return resume();
      currentAudioRef.current = null;
      setPlayback('failed');
      updateConvState('idle');
    };

    let started = false;
    const desiredSpeed = isSlowSpeedRef.current ? 0.85 : 1.0;
    const options = {
      player: liveSpeaker(),
      language: playbackLanguage.current,
      speed: desiredSpeed,
      onStart: audio => {
        if (!valid()) return;
        started = true;
        currentAudioRef.current = audio;
        setPlayback('idle');
        updateConvState('speaking');
        playVoiceEarcon('ready');
        if (!introductory) startBargeInMonitor();
      },
      onEnd: resume,
      onError: failed,
    };

    // If streaming is unsupported or the connection fails before the first
    // sound, try the complete clip endpoint before relying on an OS voice.
    const playClip = () => {
      if (!valid()) return;
      let clipUrl;
      if (latestAudioRef.current?.base64) {
        try {
          const { base64, format } = latestAudioRef.current;
          clipUrl = base64ToAudioUrl(base64, format || 'wav');
        } catch { /* request a fresh clip */ }
      }
      const release = () => { if (clipUrl) URL.revokeObjectURL(clipUrl); };
      const cancel = speakText(text, {
        ...options, clipUrl,
        onEnd: () => { release(); resume(); },
        onError: () => { release(); failed(); },
      });
      stopSpeakRef.current = () => { cancel(); release(); };
    };
    // The complete clip is cached even when autoplay was refused. Retry it
    // inside the tap so that a new network round trip cannot lose activation.
    if (introductory || retry || latestAudioRef.current?.base64) {
      playClip();
    } else {
      stopSpeakRef.current = streamSpeech(text, {
        ...options,
        onError: () => started ? failed() : playClip(),
      });
    }
  }, [stopCurrentAudio, stopActiveRecorderQuietly, updateConvState, startBargeInMonitor]);

  /* ── Dispatch User Query ────────────────────────────────────────────── */
  const dispatchUserMessage = useCallback(async (userText) => {
    if (!userText || !userText.trim()) return;
    if (!isLiveActiveRef.current) return;
    const cleanText = userText.trim();

    // Abort any prior in-flight request and immediately halt previous audio
    abortInFlightRequest();
    stopCurrentAudio();
    await stopActiveRecorderQuietly();

    if (!isLiveActiveRef.current) return;
    const requestId = ++currentRequestIdRef.current;
    const abortController = new AbortController();
    currentAbortControllerRef.current = abortController;

    // Reset speech accumulator and update UI
    setInterimUserText('');
    setLatestUserText(cleanText);
    speechBufferRef.current = '';
    setTranscript(prev => [...prev, { role: 'user', text: cleanText }]);
    updateConvState('thinking');
    playVoiceEarcon('thinking');

    // Pause recognition during thinking so trailing speech doesn't interfere
    try {
      if (recognitionRef.current && isRecognizingRef.current) {
        recognitionRef.current.abort();
      }
    } catch { /* ignore */ }
    isRecognizingRef.current = false;

    try {
      const started=performance.now()
      let first=true
      setWaiting(true)
      const res = await turnHandler.current(cleanText, {
        signal: abortController.signal,
        language: dialect?'garhwali':sttLangOverride ? sttLangOverride.slice(0,2) : lang==='garh'?'hi':lang,
        onPartial:partial=>{
          if(!isLiveActiveRef.current||abortController.signal.aborted||currentRequestIdRef.current!==requestId)return
          if(first&&partial){setWaiting(false);setResponseMs(Math.round(performance.now()-started));first=false}
        },
        onEmergency: () => setIsRedAlert(true),
      });

      // Verify call is still active and this request was not superseded by a newer one
      if (!isLiveActiveRef.current || currentRequestIdRef.current !== requestId) {
        return;
      }

      setWaiting(false)
      if(first)setResponseMs(Math.round(performance.now()-started))
      if (!res) {
        updateConvState('idle');
        setLatestReply(l('उत्तर नहीं मिला। परामर्श इतिहास देखें।', 'No reply received. Check consultation history.'));
        return;
      }
      playbackLanguage.current = /^en/i.test(res.detected_language || effectiveLangRef.current) ? 'en' : 'hi';
      if (res.detected_language) {
        setDetectedLanguage(res.detected_language);
      }
      setLatestReply(res.reply_text);
      const resTier = res.tier || 'NOT_ASSESSED';
      setTier(resTier);
      tierRef.current = resTier;
      if (resTier === 'Red' || res.escalation_triggered) setIsRedAlert(true);
      setTranscript(prev => [...prev, { role: 'ai', text: res.reply_text, tier: resTier }]);
      if (res.remedies?.length > 0 || res.phase === 'CONCLUDED' || resTier === 'Yellow' || resTier === 'Red') {
        setLastOutcome({
          tier: resTier,
          condition: res.consultation_summary?.condition || cleanText.slice(0, 60),
          remedies: res.remedies || [],
          summaryText: res.reply_text,
        });
      }

      const voiceText = res.spoken_reply_text?.trim() || res.reply_text;
      latestAudioRef.current = { base64: res.audio_base64, format: res.audio_format };
      latestVoiceTextRef.current = voiceText;
      playVoiceAudio(voiceText);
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
      const fallback = l('कृपया दोबारा बोलें।', 'Something went wrong. Please speak again.');
      setLatestReply(fallback);
      setTranscript(prev => [...prev, { role: 'ai', text: fallback }]);
      latestVoiceTextRef.current = fallback;
      latestAudioRef.current = null;
      playVoiceAudio(fallback);
    }
  }, [abortInFlightRequest, stopCurrentAudio, stopActiveRecorderQuietly, updateConvState, playVoiceAudio, l, lang, sttLangOverride,dialect]);

  dispatchUserMessageRef.current = text => {
    if (localStorage.sjVoiceReview === '1' && !evaluateLocalRedFlags(text).isRed) {
      setInterimUserText('');
      updateConvState('idle');
      setPendingSpeech(text);
    } else dispatchUserMessage(text);
  };

  /* ── Initialize Voice Pipeline (Desktop WebSpeech + Mobile VAD Recorder) ── */
  useEffect(() => {
    isLiveActiveRef.current = true;
    warmVoiceBackend();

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
        if (!isLiveActiveRef.current || convStateRef.current !== 'listening') {
          rec.abort();
          return;
        }
        isRecognizingRef.current = true;
      };

      rec.onresult = (e) => {
        if (convStateRef.current !== 'listening' || isFlushingRef.current) {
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

        // Adaptive VAD silence debounce (disabled in Push-to-Talk mode)
        if (!pushToTalkRef.current) {
          const completeSentence = !currentInterim && activeText.length >= 15 && /[.!?।]$/.test(activeText.trim());
          const debounceMs = completeSentence ? 800 : activeText.length < 15 ? 1800 : activeText.length < 40 ? 1400 : 1100;
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          if (activeText.length >= 2) {
            silenceTimerRef.current = setTimeout(() => {
              const finalSpoken = activeText.trim();
              if (!finalSpoken || !isLiveActiveRef.current || convStateRef.current !== 'listening') return;
              flushAndTranscribeTurn(finalSpoken);
            }, debounceMs);
          }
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

    // Acquire the mic while the greeting loads, but only record once it finishes.
    ensureMicrophoneStream();
    playVoiceAudio(greeting, { introductory: true });

    // Never delay the first question indefinitely for a cold greeting.
    const greetingCancel = stopSpeakRef.current;
    const bootTimer = setTimeout(() => {
      if (isLiveActiveRef.current && stopSpeakRef.current === greetingCancel && convStateRef.current === 'thinking') {
        stopCurrentAudio();
        updateConvState('idle');
        startListeningRef.current?.();
      }
    }, 6000);

    return () => {
      isLiveActiveRef.current = false;
      clearTimeout(bootTimer);
      abortInFlightRequest();
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      stopVadMonitor();
      stopBargeInMonitor();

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

  /* ── Interactive Stage / Mic Button Tap ────────────────────────────────── */
  const toggleListeningOrInterrupt = () => {
    if (convStateRef.current === 'idle') {
      stopCurrentAudio();
      enableLiveSpeaker();
    }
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

  const performFullTeardown = () => {
    setIsLiveActive(false);
    isLiveActiveRef.current = false;
    abortInFlightRequest();
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    stopVadMonitor();
    stopBargeInMonitor();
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
  };

  const handleEndCall = (skipSummary = false) => {
    performFullTeardown();
    if (!skipSummary && transcript.length > 0 && !showEndSummary) {
      setPendingSpeech(null);
      setShowEndSummary(true);
      updateConvState('idle');
      return;
    }
    onClose();
  };

  const shareVoiceSummaryOnWhatsApp = () => {
    const lines = transcript
      .slice(-8)
      .map((item) => `${item.role === 'user' ? '👤' : '🩺'} ${item.text}`)
      .join('\n\n');
    const summary = `🌿 *Sanjeevani Voice Consultation Summary*\nTier: ${tier}\n\n${lines}\n\n⚠️ Emergency: 108 | Advice: 104 | Tele-MANAS: 14416`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(summary)}`, '_blank', 'noopener,noreferrer');
  };

  const handleTypedSubmit = (e) => {
    e.preventDefault();
    const text = typedDraft.trim();
    if (!text) return;
    setTypedDraft('');
    setShowTypedInput(false);
    enableLiveSpeaker();
    dispatchUserMessage(text);
  };

  // Pause cleanly when backgrounded instead of killing the consultation call.
  const pauseForBackground = React.useEffectEvent(() => {
    if (!isLiveActiveRef.current || showEndSummary) return;
    stopVadMonitor();
    stopBargeInMonitor();
    stopCurrentAudio();
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    try { recognitionRef.current?.abort(); } catch { /* ignore */ }
    const ctrl = recorderControllerRef.current;
    recorderControllerRef.current = null;
    if (ctrl) {
      try { ctrl.recorder?.stop(); } catch { /* ignore */ }
    }
    updateConvState('idle');
    setPausedByBg(true);
  });
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) pauseForBackground();
    };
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

  const stageState = convState === 'idle' && (disconnected || micNotice || playback === 'failed') ? 'disconnected' : convState;
  const micAction = convState === 'listening' ? l('आवाज़ भेजें', 'Send spoken message')
    : convState === 'speaking' || convState === 'thinking' ? l('रोकें और बोलें', 'Interrupt and speak')
    : l('बोलना शुरू करें', 'Tap to speak');
  const statusLabel = playback === 'failed' ? l('आवाज़ नहीं चली', 'Audio couldn’t play')
    : playback === 'preparing' ? l('आवाज़ तैयार हो रही है…', 'Preparing voice reply…') : {
    idle: l('तैयार हूँ…', 'Ready to listen…', 'Taiyar hoon…'),
    listening: l('सुन रहे हैं', 'Listening', 'Sun rahe hain'),
    thinking: l('सोच रही हूँ…', 'Thinking…', 'Soch raha hoon…'),
    speaking: l('बोल रही हूँ…', 'Speaking…', 'Bol raha hoon…'),
  }[convState];

  const statusHint = playback === 'failed' ? l('उत्तर सुनने के लिए सुनें दबाएँ।', 'Tap Play reply to try again, or use the mic to continue.')
    : playback === 'preparing' ? l('माइक रुका है।', 'Microphone paused') : {
    idle: l('बोलना शुरू करें या माइक बटन दबाएं', 'Start speaking or tap the mic button', 'Bolna shuru karein ya mic dabayein'),
    listening: vadMode
      ? l('रुकने पर संदेश जाएगा। अभी भेजने के लिए ✓ दबाएँ।', 'Pause to send, or tap ✓ to send now.', 'Rukne par message jayega, ya ✓ dabayein.')
      : l('बोलते रहिए (थोड़ा रुकने पर उत्तर मिलेगा)', 'Keep speaking (responds when you pause)', 'Baat karte rahiye'),
    thinking: l('चिकित्सीय सलाह तैयार हो रही है…', 'Preparing clinical guidance…', 'Sanjeevani uttar taiyar kar rahi hai…'),
    speaking: l('रोकने के लिए बीच में बोलें या बटन दबाएं', 'To pause, speak or tap the button', 'Rokne ke liye tap karein'),
  }[convState];

  /* ── RENDER ────────────────────────────────────────────────────────── */
  return (
    <div
      data-state={stageState}
      data-motion={!reducedMotion && !highContrast && !saveData && stageState !== 'disconnected' && tier !== 'Red'}
      className="aurora-room fixed inset-x-0 z-[99999] flex flex-col overflow-hidden select-none text-[#EEF3F0]"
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
              {(network||responseMs!==null)&&<small className="block font-sans text-[10px] text-teal-100" title="Browser network estimate · time to first reply">{network} {waiting&&convState==='thinking'?'…':responseMs!==null&&(' · '+(responseMs/1000).toFixed(1)+'s')}</small>}
            </h2>
            <p className="text-xs text-[#9AB0A7] hidden sm:block truncate">
              {l('हाथ-मुक्त आवाज़ परामर्श कक्ष', 'Hands-free voice consultation')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleEndCall(false)}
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
            onClick={() => {
              if(dialect){setDialect(false);setSttLangOverride('en-IN')}
              else if(effectiveLang==='en-IN')setSttLangOverride('hi-IN')
              else{setDialect(true);setSttLangOverride('hi-IN')}
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-white/20 bg-white/10 hover:bg-white/20 text-white min-h-[40px] cursor-pointer"
            title="English / Hindi / Garhwali replies with Hindi recognition"
          >
            {dialect?'गढ़वाली':effectiveLang === 'en-IN' ? 'Lang: EN' : 'भाषा: हिं'}
          </button>
          {tier !== "NOT_ASSESSED" && <div className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-white/15 ${tc.bg} ${tc.text}`}>
            <span className={`w-2 h-2 rounded-full ${tc.dot}`} />
            <span>Tier {tier}</span>
          </div>}
        </div>
      </header>

      {/* Center Stage */}
      <div className="voice-conversation flex-1 flex flex-col items-center min-h-0 overflow-y-auto">
        {pendingSpeech !== null ? (
        <form className="voice-review" onSubmit={event => {
          event.preventDefault();
          setPendingSpeech(null);
          dispatchUserMessage(pendingSpeech);
        }}>
          <label>{l('मैंने यह सुना। भेजने से पहले जाँचें।','What I heard. Check before sending.')}
            <textarea autoFocus value={pendingSpeech} onChange={e => setPendingSpeech(e.target.value)}/>
          </label>
          <button type="submit" disabled={!pendingSpeech.trim()}>{l('भेजें','Confirm & send')}</button>
          <button type="button" onClick={() => setPendingSpeech(null)}>{l('रद्द करें','Discard')}</button>
        </form>
        ) : showEndSummary ? (
          <div className="w-full max-w-md my-auto rounded-3xl bg-[#102622]/95 border border-white/15 p-6 space-y-5 text-center shadow-2xl">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif text-2xl font-bold text-white">
                {l('बातचीत सहेजी गई', 'Saved to your chat history')}
              </h3>
              <p className="text-sm text-white/80">
                {l(
                  `आपकी ${transcript.length} संवाद पंक्तियाँ परामर्श इतिहास में सुरक्षित हैं।`,
                  `${transcript.length} turn(s) from this voice consultation are ready to review in chat.`
                )}
              </p>
            </div>
            <details className="text-left text-sm text-white max-h-[26dvh] overflow-auto">
              <summary className="cursor-pointer font-bold">{l('बातचीत का सार','Call recap')}</summary>
              {['user','assistant'].map(role=>{
                const last=transcript.filter(t=>role==='user'?t.role==='user':t.role!=='user').at(-1)
                return last && <p key={role} className="mt-3 whitespace-pre-wrap"><b>{role==='user'?l('आप','You'):l('संजीवनी','Sanjeevani')} · </b>{last.text}</p>
              })}
            </details>
            {lastOutcome?.remedies?.length > 0 && (
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-left text-xs text-white/90 space-y-1">
                <strong className="text-emerald-300 block">{l('सुझाया गया उपचार:', 'Recommended care:')}</strong>
                <span>{lastOutcome.remedies[0].remedy_name}</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={shareVoiceSummaryOnWhatsApp}
                className="min-h-[46px] rounded-2xl bg-[#1E6B47] hover:bg-[#237B52] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{l('व्हाट्सएप पर सारांश भेजें', 'Share Summary on WhatsApp')}</span>
              </button>
              <a
                href="tel:104"
                className="min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{l('104 स्वास्थ्य हेल्पलाइन', 'Call 104 Health Helpline')}</span>
              </a>
              <button
                type="button"
                onClick={() => handleEndCall(true)}
                className="min-h-[46px] rounded-2xl bg-white text-[#123B32] font-bold text-sm cursor-pointer"
              >
                {l('पूरा चैट देखें / बंद करें', 'Done — Back to Chat')}
              </button>
            </div>
          </div>
        ) : (
        <div className="voice-content w-full max-w-lg flex flex-col items-center my-auto">
          {/* Paused-by-background resume banner */}
          {pausedByBg && (
            <div role="status" className="w-full mb-3 px-4 py-3 rounded-2xl bg-[#1C4A40]/90 border border-emerald-400/35 text-white text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Pause className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>{l('ऐप बाहर जाने पर कॉल रुकी थी। जारी रखने के लिए टैप करें।', 'Call paused while away. Tap Resume to continue.')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPausedByBg(false);
                  enableLiveSpeaker();
                  startListeningRef.current?.();
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-300 text-[#0B231E] font-bold text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{l('जारी', 'Resume')}</span>
              </button>
            </div>
          )}

          {/* Noisy-environment gentle coaching */}
          {isNoisyEnv && convState === 'listening' && (
            <div className="w-full mb-3 px-3.5 py-2 rounded-2xl bg-amber-500/20 border border-amber-300/35 text-amber-100 text-xs flex items-center justify-between gap-2">
              <span>{l('आस-पास शोर अधिक है — फोन करीब रखें या लिखकर भेजें।', 'Noisy background detected — hold phone closer or tap Type below.')}</span>
              <button
                type="button"
                onClick={() => setShowTypedInput(true)}
                className="px-2.5 py-1 rounded-lg bg-amber-200 text-[#1F1A10] font-bold text-[11px] shrink-0 cursor-pointer"
              >
                {l('लिखें', 'Type')}
              </button>
            </div>
          )}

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

          <div className="voice-presentation">
            <button type="button" className="aurora-stage" onClick={toggleListeningOrInterrupt}
              aria-label={micAction} data-state={stageState}>
              {safeMode !== 'simple' && <Presence mode={safeMode} state={stageState} level={energyRef} busy={progress === 'retriever_node'}/>}
              <span className="aurora-status" role="status" aria-live="polite">
                <Sparkles size={18} aria-hidden="true"/>
                {micNotice && convState === 'idle' ? l('माइक बंद है', 'Microphone off') : statusLabel}
              </span>
              <span ref={barsRef} className="aurora-bars" aria-hidden="true">
                {Array.from({ length: 31 }, (_, i) => (
                  <i key={i} style={{
                    height: 4 + 7 * Math.abs(Math.sin(i * .54) * Math.cos(i * .17)),
                    transform: 'scaleY(1)',
                  }}/>
                ))}
              </span>
            </button>
            {!reducedMotion && !highContrast && !saveData && tier !== 'Red' && <div className="sj-modes">
              {[['orb',l('आभा','Orb')],['guide',l('AI साथी','AI companion')],['simple',l('सरल','Simple')]].map(([id,label])=>
                <button key={id} aria-pressed={mode===id} onClick={()=>{localStorage.sjVoiceStyle=id; setMode(id)}}>{label}</button>)}
            </div>}
            <p className="voice-hint text-base text-white/85 text-center">{micNotice && convState === 'idle'
              ? l('फिर प्रयास करें या लिखें दबाएँ।', 'Try again or tap Type to write a reply.') : statusHint}</p>
          </div>

          {/* Live Patient Speech Transcript */}
          <div className="voice-heard empty:hidden w-full text-center" role="log" aria-live="polite" aria-atomic="true" aria-label={l('आपकी आवाज़','Your live captions')}>
            {interimUserText ? (
              <p className="text-base sm:text-xl font-bold text-[#F5C19E] leading-snug">"{interimUserText}"</p>
            ) : latestUserText ? (
              <p className="text-sm sm:text-lg font-semibold text-white/95 leading-snug">"{latestUserText}"</p>
            ) : null}
          </div>

          {/* Live Doctor Guidance Card */}
          <div className="aurora-reply w-full rounded-3xl p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold uppercase tracking-wider text-cyan-200">
                Dr. Sanjeevani
              </span>

              <div className="voice-reply-actions flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsSlowSpeed((s) => !s)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1 border cursor-pointer ${
                    isSlowSpeed
                      ? 'bg-emerald-400/25 border-emerald-300/50 text-emerald-100'
                      : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/20'
                  }`}
                  title={l('धीमी आवाज़ (0.85x) चालू/बंद करें', 'Toggle slower 0.85x speech speed')}
                >
                  <Gauge className="w-3 h-3" />
                  <span>{isSlowSpeed ? '0.85x' : '1.0x'}</span>
                </button>

                {transcript.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowFullTranscript((p) => !p)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      showFullTranscript ? 'bg-white/25 text-white' : 'bg-white/10 hover:bg-white/20 text-white/85'
                    }`}
                  >
                    <MessageSquareText className="w-3 h-3" />
                    <span>{l('पूरा संवाद', 'History')}</span>
                  </button>
                )}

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
                ) : latestReply && (latestReply !== greeting || playback === 'failed') && convState !== 'thinking' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const voiceText = latestVoiceTextRef.current || latestReply;
                        playVoiceAudio(voiceText, { replay: true, retry: playback === 'failed' });
                      }}
                      className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-[#86EFAC] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{playback === 'failed' ? l('सुनें', 'Play reply') : l('सुनें', 'Replay')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsTextExpanded((p) => !p)}
                      className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{isTextExpanded ? l('संक्षिप्त', 'Collapse') : l('पूरा पढ़ें', 'Expand')}</span>
                    </button>
                  </>
                ) : (
                  <span className="text-sm text-white/80">
                    {convState === 'thinking' ? l('सोच रहे हैं…', 'Thinking…') : l('आवाज़', 'Voice')}
                  </span>
                )}
              </div>
            </div>

            {showFullTranscript ? (
              <div className="max-h-56 overflow-y-auto pr-1 space-y-2 text-sm">
                {transcript.map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl px-3 py-2 ${
                      item.role === 'user' ? 'bg-white/15 text-amber-100 text-right' : 'bg-black/25 text-white'
                    }`}
                  >
                    <span className="block text-[10px] uppercase tracking-wider opacity-70 mb-0.5">
                      {item.role === 'user' ? l('आप', 'You') : 'Dr. Sanjeevani'}
                    </span>
                    <span className="whitespace-pre-wrap">{item.text}</span>
                    {item.role!=='user' && item.text && journal?.scope && <button type="button" className="block min-h-11 underline text-emerald-200"
                      disabled={journal.data.events.some(e=>e.kind==='voice-bookmark'&&e.detail===item.text)}
                      onClick={async()=>{
                        if(confirm(l('इस डिवाइस की डायरी में सहेजें?', 'Save this AI reply in the local journal for')+' '+journal.member.name+'?') &&
                          await journal.add({kind:'voice-bookmark',title:l('सहेजा गया AI उत्तर','Saved AI reply'),detail:item.text}))
                          toast.success(l('डायरी में सहेजा गया','Saved to document vault'))
                      }}>{journal.data.events.some(e=>e.kind==='voice-bookmark'&&e.detail===item.text)?l('सहेजा गया','Saved'):l('उत्तर सहेजें','Save reply')}</button>}
                  </div>
                ))}
              </div>
            ) : (
              <div key={latestReply} tabIndex={0} role="region" aria-label={l('सहायक का उत्तर','Assistant captions')} className={`text-white text-base leading-relaxed ${isTextExpanded ? 'max-h-60 overflow-y-auto pr-1 whitespace-pre-wrap' : 'max-h-36 overflow-y-auto pr-1 whitespace-pre-wrap'}`}>
                {latestReply}
              </div>
            )}

            {/* In-room Quick Action Card on Concluded / Yellow / Red Outcomes */}
            {lastOutcome && (
              <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
                {lastOutcome.remedies?.[0]?.remedy_name && (
                  <span className="text-xs font-semibold text-emerald-200 truncate max-w-full">
                    🌿 {lastOutcome.remedies[0].remedy_name}
                  </span>
                )}
                <button
                  type="button"
                  onClick={shareVoiceSummaryOnWhatsApp}
                  className="ml-auto px-2.5 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{l('व्हाट्सएप', 'WhatsApp')}</span>
                </button>
                <a
                  href="tel:104"
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <PhoneCall className="w-3 h-3" />
                  <span>104</span>
                </a>
              </div>
            )}
          </div>

          <Workflow trace={trace}/>
        </div>
        )}
      </div>

      {/* Keep the call controls outside the scrollable conversation. */}
      {!showEndSummary && (
        <div className="voice-controls">
          {pendingSpeech === null && (showTypedInput ? (
            <form onSubmit={handleTypedSubmit} className="voice-compose">
              <input
                type="text"
                autoFocus
                aria-label={l('अपना उत्तर लिखें', 'Type your reply')}
                value={typedDraft}
                onChange={(e) => setTypedDraft(e.target.value)}
                placeholder={l('शोर है? यहाँ लिखकर भेजें…', 'Type your reply here…')}
                className="flex-1 min-h-[46px] px-4 rounded-2xl bg-black/35 border border-white/25 text-white placeholder:text-white/55 text-sm focus:outline-none focus:border-emerald-300"
              />
              <button
                type="submit"
                disabled={!typedDraft.trim() || convState === 'thinking'}
                className="min-h-[46px] px-4 rounded-2xl bg-emerald-400 text-[#0B231E] font-bold text-sm disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
              >
                <Send className="w-4 h-4" />
                <span>{l('भेजें', 'Send')}</span>
              </button>
              <button type="button" className="voice-dismiss" onClick={() => setShowTypedInput(false)}
                aria-label={l('लिखना बंद करें', 'Close keyboard')}>
                <X size={19}/>
              </button>
            </form>
          ) : (
            <div className="voice-tools text-xs">
              <button
                type="button"
                aria-pressed={pushToTalk}
                onClick={() => {
                  setPushToTalk((p) => {
                    const next = !p;
                    pushToTalkRef.current = next;
                    if (next) stopBargeInMonitor();
                    return next;
                  });
                }}
                className={`px-3 py-1.5 rounded-full border font-semibold cursor-pointer transition-colors ${
                  pushToTalk
                    ? 'bg-amber-300/25 border-amber-300/50 text-amber-100'
                    : 'bg-white/10 border-white/15 text-white/80 hover:bg-white/20'
                }`}
              >
                {pushToTalk ? l('होल्ड-टू-टॉक चालू', 'Hold-to-Talk ON') : l('ऑटो हैंड्स-फ्री', 'Auto Hands-Free')}
              </button>
              <button
                type="button"
                onClick={() => setShowTypedInput(true)}
                className="px-3 py-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-white/20 text-white/90 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>{l('लिखें', 'Type')}</span>
              </button>
              {onOpenPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    performFullTeardown();
                    onOpenPhoto();
                  }}
                  className="px-3 py-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-white/20 text-white/90 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{l('फोटो', 'Photo')}</span>
                </button>
              )}
            </div>
          ))}

          <div className="voice-call-row">
            {pendingSpeech === null && <div className="aurora-dock rounded-full flex items-center">
              <button
                type="button"
                onClick={() => {
                  if (convState === 'speaking') {
                    stopCurrentAudio();
                    updateConvState('idle');
                  } else {
                    const voiceText = latestVoiceTextRef.current || latestReply;
                    playVoiceAudio(voiceText, { replay: true, retry: playback === 'failed' });
                  }
                }}
                className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                disabled={convState === 'thinking'}
                aria-label={convState === 'speaking' ? l('आवाज़ रोकें', 'Mute voice') : l('फिर सुनें', 'Replay voice')}
              >
                {convState === 'speaking' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={pushToTalk ? undefined : toggleListeningOrInterrupt}
                onPointerDown={pushToTalk ? () => {
                  enableLiveSpeaker();
                  if (convStateRef.current === 'speaking') stopCurrentAudio();
                  startListeningRef.current?.();
                } : undefined}
                onPointerUp={pushToTalk ? () => {
                  if (convStateRef.current === 'listening') {
                    const fallbackText = useWebSpeechRef.current ? interimUserText.trim() : '';
                    flushAndTranscribeTurn(fallbackText);
                  }
                } : undefined}
                onPointerCancel={pushToTalk ? () => {
                  if (convStateRef.current === 'listening') {
                    const fallbackText = useWebSpeechRef.current ? interimUserText.trim() : '';
                    flushAndTranscribeTurn(fallbackText);
                  }
                } : undefined}
                className="aurora-mic"
                aria-label={pushToTalk ? l('बोलने के लिए दबाकर रखें', 'Hold to speak') : micAction}
                title={pushToTalk ? l('बोलने के लिए दबाकर रखें', 'Hold to speak') : micAction}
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
                className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-[#86EFAC] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
                aria-label={l('अभी भेजें', 'Send spoken transcript immediately')}
              >
                <CheckCircle2 className="w-5 h-5" />
              </button>
            </div>}

            <button type="button" onClick={() => handleEndCall(false)} className="voice-end">
              <PhoneOff size={19} aria-hidden="true" />
              <span>{l('कॉल काटें', 'End call')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Persistent Red Tier 108 Bar */}
      {tier === 'Red' && (
        <div className="voice-alert shrink-0 z-40 bg-[#B42824] px-4 py-3 border-t border-white/25 flex items-center justify-between gap-3">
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
