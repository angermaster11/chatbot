// VoiceAgent.jsx - Robust ChatGPT-style Voice Conversation
// Complete rewrite with proper state machine and flow control
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

// Languages
const LANGUAGES = [
  { code: "hinglish", name: "Hinglish", flag: "🇮🇳", ttsLang: "hi-IN" },
  { code: "en", name: "English", flag: "🇬🇧", ttsLang: "en-US" },
  { code: "hi", name: "हिंदी", flag: "🇮🇳", ttsLang: "hi-IN" },
  { code: "mr", name: "मराठी", flag: "🇮🇳", ttsLang: "mr-IN" },
  { code: "ta", name: "தமிழ்", flag: "🇮🇳", ttsLang: "ta-IN" },
];

// State machine - strict state transitions
const STATE = {
  IDLE: 'idle',
  LISTENING: 'listening', 
  PROCESSING: 'processing',
  SPEAKING: 'speaking'
};

export default function VoiceAgent() {
  const navigate = useNavigate();
  
  // ==================== STATE ====================
  const [state, setState] = useState(STATE.IDLE);
  const [isActive, setIsActive] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [history, setHistory] = useState([]);
  const [lang, setLang] = useState("hinglish");
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [volume, setVolume] = useState(0);

  // ==================== REFS ====================
  const stateRef = useRef(STATE.IDLE);
  const isActiveRef = useRef(false);
  const wsRef = useRef(null);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const workletRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);
  const transcriptRef = useRef("");
  const lastSpeechRef = useRef(Date.now());
  const silenceTimerRef = useRef(null);
  const volumeAnimRef = useRef(null);
  const ttsCallbackRef = useRef(null);

  // ==================== CONFIG ====================
  const WS_URL = `ws://localhost:5000/ws/stt?lang=${lang}`;
  const API_URL = "http://localhost:8001/chat";
  const SILENCE_MS = 1200; // 1.2s silence to trigger
  const MIN_TEXT = 2;
  const NOISE_THRESHOLD = 0.025;

  const currentLang = LANGUAGES.find(l => l.code === lang) || LANGUAGES[0];

  // ==================== STATE MACHINE ====================
  const changeState = useCallback((newState) => {
    console.log(`🔄 State: ${stateRef.current} → ${newState}`);
    stateRef.current = newState;
    setState(newState);
  }, []);

  // Sync refs
  useEffect(() => { isActiveRef.current = isActive; }, [isActive]);
  useEffect(() => { transcriptRef.current = transcript; }, [transcript]);

  // ==================== CLEANUP ====================
  const stopAllAudio = useCallback(() => {
    // Stop silence timer
    if (silenceTimerRef.current) {
      clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    
    // Stop volume animation
    if (volumeAnimRef.current) {
      cancelAnimationFrame(volumeAnimRef.current);
      volumeAnimRef.current = null;
    }
    
    // Stop mic stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    
    // Close audio context
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    
    analyserRef.current = null;
    workletRef.current = null;
    setVolume(0);
  }, []);

  const stopTTS = useCallback(() => {
    ttsCallbackRef.current = null;
    if (synthRef.current?.speaking) {
      synthRef.current.cancel();
    }
  }, []);

  // ==================== WEBSOCKET ====================
  const connectWS = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;
    
    if (wsRef.current) {
      wsRef.current.close();
    }

    console.log("🔌 Connecting WebSocket...");
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("✅ WebSocket connected");
      setConnected(true);
      setError("");
    };

    ws.onmessage = (e) => {
      // IMPORTANT: Only process messages in LISTENING state
      if (stateRef.current !== STATE.LISTENING) return;
      
      try {
        const data = JSON.parse(e.data);
        if (data.transcript?.trim()) {
          lastSpeechRef.current = Date.now();
          
          if (data.is_final) {
            setTranscript(prev => {
              const newText = prev ? `${prev} ${data.transcript}` : data.transcript;
              transcriptRef.current = newText;
              return newText;
            });
            setInterim("");
          } else {
            setInterim(data.transcript);
          }
        }
      } catch {}
    };

    ws.onerror = () => {
      setConnected(false);
      setError("Connection error");
    };

    ws.onclose = () => {
      setConnected(false);
      // Auto reconnect if active
      if (isActiveRef.current && stateRef.current !== STATE.IDLE) {
        setTimeout(() => {
          if (isActiveRef.current) connectWS();
        }, 1000);
      }
    };
  }, [WS_URL]);

  // ==================== TTS ====================
  const speak = useCallback((text, onComplete) => {
    if (!text?.trim() || !isActiveRef.current) {
      onComplete?.();
      return;
    }

    // Stop any existing speech
    stopTTS();
    
    changeState(STATE.SPEAKING);
    console.log(`🔊 Speaking: "${text.slice(0, 40)}..."`);

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.lang = currentLang.ttsLang;

    // Get best voice
    const voices = synthRef.current?.getVoices() || [];
    const voice = voices.find(v => 
      v.lang.startsWith(currentLang.ttsLang.split('-')[0]) && 
      (v.name.includes('Google') || v.name.includes('Microsoft'))
    ) || voices.find(v => v.lang.startsWith(currentLang.ttsLang.split('-')[0]));
    if (voice) utterance.voice = voice;

    // Store callback
    ttsCallbackRef.current = onComplete;

    utterance.onend = () => {
      console.log("🔊 TTS complete");
      const callback = ttsCallbackRef.current;
      ttsCallbackRef.current = null;
      
      // Only proceed if still active and callback exists
      if (isActiveRef.current && callback) {
        // Small delay to ensure clean state transition
        setTimeout(() => {
          if (isActiveRef.current) {
            callback();
          } else {
            changeState(STATE.IDLE);
          }
        }, 100);
      } else {
        changeState(STATE.IDLE);
      }
    };

    utterance.onerror = (e) => {
      // Ignore 'interrupted' and 'canceled' - they're intentional
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.error("TTS error:", e.error);
      }
      
      const callback = ttsCallbackRef.current;
      ttsCallbackRef.current = null;
      
      if (isActiveRef.current && callback) {
        setTimeout(() => {
          if (isActiveRef.current) {
            callback();
          } else {
            changeState(STATE.IDLE);
          }
        }, 100);
      } else {
        changeState(STATE.IDLE);
      }
    };

    synthRef.current?.speak(utterance);
  }, [currentLang, changeState, stopTTS]);

  // ==================== CHAT API ====================
  const sendMessage = useCallback(async (text) => {
    if (!text?.trim() || text.length < MIN_TEXT) return null;
    
    changeState(STATE.PROCESSING);
    console.log(`💬 Sending: "${text}"`);
    
    setHistory(prev => [...prev, { role: 'user', text, time: new Date() }]);

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: text,
          user_id: localStorage.getItem("user_id") || "voice_user",
          token: localStorage.getItem("token") || "",
          fileContent: ""
        })
      });
      
      const data = await res.json();
      const response = data.output || "Could you repeat that?";
      
      setHistory(prev => [...prev, { role: 'ai', text: response, time: new Date() }]);
      return response;
    } catch (err) {
      console.error("API error:", err);
      return "Sorry, connection error.";
    }
  }, [changeState]);

  // ==================== MICROPHONE ====================
  const startMic = useCallback(async () => {
    if (stateRef.current !== STATE.LISTENING) return;
    
    try {
      // Get microphone
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000
        }
      });
      streamRef.current = stream;

      // Create audio context
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: 16000
      });
      
      const source = audioCtxRef.current.createMediaStreamSource(stream);
      
      // Analyser for volume
      analyserRef.current = audioCtxRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      source.connect(analyserRef.current);

      // Volume monitoring
      const freqData = new Uint8Array(analyserRef.current.frequencyBinCount);
      const checkVolume = () => {
        if (!analyserRef.current || stateRef.current !== STATE.LISTENING) {
          setVolume(0);
          return;
        }
        analyserRef.current.getByteFrequencyData(freqData);
        const avg = freqData.reduce((a, b) => a + b, 0) / freqData.length / 255;
        setVolume(avg > NOISE_THRESHOLD ? avg : 0);
        volumeAnimRef.current = requestAnimationFrame(checkVolume);
      };
      checkVolume();

      // Audio processor - send to WebSocket
      const processor = audioCtxRef.current.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (e) => {
        if (wsRef.current?.readyState !== WebSocket.OPEN) return;
        if (stateRef.current !== STATE.LISTENING) return;
        
        const input = e.inputBuffer.getChannelData(0);
        
        // Simple RMS check
        let sum = 0;
        for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
        const rms = Math.sqrt(sum / input.length);
        
        // Only send if above noise floor
        if (rms > NOISE_THRESHOLD) {
          const pcm = new Int16Array(input.length);
          for (let i = 0; i < input.length; i++) {
            pcm[i] = Math.max(-1, Math.min(1, input[i])) * 32767;
          }
          wsRef.current.send(pcm.buffer);
        }
      };
      
      source.connect(processor);
      processor.connect(audioCtxRef.current.destination);
      workletRef.current = processor;

      console.log("🎤 Microphone started");
      
    } catch (err) {
      console.error("Mic error:", err);
      setError("Microphone access denied");
      changeState(STATE.IDLE);
    }
  }, [changeState]);

  // ==================== LISTENING MODE ====================
  const startListening = useCallback(async () => {
    if (!isActiveRef.current) return;
    if (stateRef.current === STATE.SPEAKING || stateRef.current === STATE.PROCESSING) {
      console.log("⏳ Can't listen - busy:", stateRef.current);
      return;
    }
    
    // Reset
    setTranscript("");
    setInterim("");
    transcriptRef.current = "";
    lastSpeechRef.current = Date.now();
    
    changeState(STATE.LISTENING);
    
    // Connect WebSocket if needed
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      connectWS();
      await new Promise(r => setTimeout(r, 500));
    }
    
    // Start microphone
    await startMic();
    
    // Start silence detection
    if (silenceTimerRef.current) clearInterval(silenceTimerRef.current);
    
    silenceTimerRef.current = setInterval(() => {
      // Double check we're still in listening state
      if (stateRef.current !== STATE.LISTENING) {
        clearInterval(silenceTimerRef.current);
        silenceTimerRef.current = null;
        return;
      }
      
      const silence = Date.now() - lastSpeechRef.current;
      const text = transcriptRef.current?.trim() || "";
      
      if (silence > SILENCE_MS && text.length >= MIN_TEXT) {
        console.log(`🤫 Silence (${silence}ms), processing...`);
        clearInterval(silenceTimerRef.current);
        silenceTimerRef.current = null;
        processInput();
      }
    }, 150);
    
  }, [connectWS, startMic, changeState]);

  // ==================== PROCESS INPUT ====================
  const processInput = useCallback(async () => {
    const text = transcriptRef.current?.trim();
    
    // Stop mic while processing
    stopAllAudio();
    
    if (!text || text.length < MIN_TEXT) {
      console.log("⚠️ No valid text, resuming listen");
      if (isActiveRef.current) {
        setTimeout(() => startListening(), 200);
      }
      return;
    }
    
    // Get AI response
    const response = await sendMessage(text);
    setAiResponse(response || "");
    
    if (response && isActiveRef.current) {
      // Speak response, then listen again
      speak(response, () => {
        if (isActiveRef.current) {
          startListening();
        }
      });
    } else {
      changeState(STATE.IDLE);
    }
  }, [stopAllAudio, sendMessage, speak, startListening, changeState]);

  // ==================== BARGE-IN (Interrupt AI) ====================
  const handleBargeIn = useCallback(() => {
    if (stateRef.current !== STATE.SPEAKING) return;
    
    console.log("🛑 BARGE-IN: Interrupting AI");
    stopTTS();
    
    // Immediately start listening
    setTranscript("");
    setInterim("");
    transcriptRef.current = "";
    startListening();
  }, [stopTTS, startListening]);

  // ==================== START/STOP ====================
  const start = useCallback(async () => {
    console.log("🚀 Starting conversation");
    setIsActive(true);
    isActiveRef.current = true;
    
    setHistory([]);
    setAiResponse("");
    setError("");
    setTranscript("");
    setInterim("");
    transcriptRef.current = "";
    
    // Connect WebSocket
    connectWS();
    await new Promise(r => setTimeout(r, 300));
    
    // Greeting
    const greeting = lang === 'hi' 
      ? "नमस्ते! मैं COSMO हूं। बोलिए।"
      : lang === 'hinglish' 
        ? "Hello! Main COSMO. Boliye, main sun raha hoon."
        : lang === 'mr'
          ? "नमस्कार! मी COSMO. बोला."
          : lang === 'ta'
            ? "வணக்கம்! நான் COSMO. சொல்லுங்க."
            : "Hello! I'm COSMO. Go ahead, I'm listening.";
    
    setAiResponse(greeting);
    setHistory([{ role: 'ai', text: greeting, time: new Date() }]);
    
    // Speak greeting then listen
    speak(greeting, () => {
      if (isActiveRef.current) {
        startListening();
      }
    });
  }, [lang, connectWS, speak, startListening]);

  const stop = useCallback(() => {
    console.log("🛑 Stopping");
    setIsActive(false);
    isActiveRef.current = false;
    
    stopTTS();
    stopAllAudio();
    
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    
    changeState(STATE.IDLE);
    setConnected(false);
  }, [stopTTS, stopAllAudio, changeState]);

  // ==================== LIFECYCLE ====================
  useEffect(() => {
    synthRef.current = window.speechSynthesis;
    synthRef.current?.getVoices();
    synthRef.current?.addEventListener('voiceschanged', () => synthRef.current?.getVoices());
    
    return () => stop();
  }, []);

  // ==================== UI ====================
  const getIcon = () => {
    switch (state) {
      case STATE.LISTENING: return "🎤";
      case STATE.PROCESSING: return "🧠";
      case STATE.SPEAKING: return "🔊";
      default: return "😴";
    }
  };

  const getText = () => {
    switch (state) {
      case STATE.LISTENING: return "Listening...";
      case STATE.PROCESSING: return "Thinking...";
      case STATE.SPEAKING: return "Speaking... (tap to interrupt)";
      default: return "Ready";
    }
  };

  const getColor = () => {
    switch (state) {
      case STATE.LISTENING: return "from-green-500 to-emerald-600";
      case STATE.PROCESSING: return "from-yellow-500 to-orange-500";
      case STATE.SPEAKING: return "from-blue-500 to-indigo-600";
      default: return "from-gray-500 to-gray-600";
    }
  };

  const handleMainButton = () => {
    if (!isActive) {
      start();
    } else if (state === STATE.SPEAKING) {
      handleBargeIn(); // Interrupt AI
    } else {
      stop();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      {/* Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl animate-pulse delay-1000" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto p-6">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-white to-purple-200 bg-clip-text text-transparent">
              🤖 COSMO Voice
            </h1>
            <p className="text-purple-300 text-sm mt-1">Natural conversation • Tap to interrupt</p>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Language */}
            <div className="relative">
              <button
                onClick={() => !isActive && setShowLangMenu(!showLangMenu)}
                disabled={isActive}
                className={`bg-white/10 hover:bg-white/20 px-4 py-2 rounded-xl flex items-center gap-2 border border-white/10 ${isActive ? 'opacity-50' : ''}`}
              >
                <span className="text-xl">{currentLang.flag}</span>
                <span className="text-sm">{currentLang.name}</span>
              </button>
              
              <AnimatePresence>
                {showLangMenu && !isActive && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="absolute top-full mt-2 right-0 bg-slate-800/95 backdrop-blur-lg rounded-xl shadow-2xl z-50 min-w-[160px] border border-white/10"
                  >
                    {LANGUAGES.map((l) => (
                      <button
                        key={l.code}
                        onClick={() => { setLang(l.code); setShowLangMenu(false); }}
                        className={`w-full px-4 py-3 text-left hover:bg-white/10 flex items-center gap-3 ${lang === l.code ? 'bg-purple-500/30' : ''}`}
                      >
                        <span className="text-xl">{l.flag}</span>
                        <span className="text-sm">{l.name}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button onClick={() => navigate("/")} className="bg-white/10 hover:bg-white/20 px-4 py-2 rounded-xl text-sm border border-white/10">
              💬 Chat
            </button>
          </div>
        </div>

        {/* Status */}
        <div className="flex justify-center gap-4 mb-6">
          <div className={`px-4 py-2 rounded-full text-sm flex items-center gap-2 ${connected ? 'bg-green-500/20 text-green-300 border border-green-500/30' : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'}`}>
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-yellow-400'}`} />
            {connected ? 'Connected' : 'Connecting...'}
          </div>
        </div>

        {/* Main Button */}
        <div className="flex flex-col items-center mb-8">
          <motion.div
            animate={{ scale: isActive ? [1, 1.03, 1] : 1 }}
            transition={{ duration: 2, repeat: isActive ? Infinity : 0 }}
            className="relative"
          >
            {/* Volume ring */}
            {state === STATE.LISTENING && volume > 0 && (
              <motion.div
                className="absolute inset-0 rounded-full border-4 border-green-400"
                animate={{ scale: 1 + volume * 0.5, opacity: 0.5 + volume * 0.5 }}
                style={{ margin: -12 }}
              />
            )}
            
            <button
              onClick={handleMainButton}
              className={`w-36 h-36 rounded-full text-5xl shadow-2xl transform hover:scale-105 transition-transform bg-gradient-to-br ${getColor()} relative overflow-hidden`}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
              <span className="relative z-10">{getIcon()}</span>
              
              {/* Listening ripples */}
              {state === STATE.LISTENING && (
                <>
                  <motion.div className="absolute inset-0 rounded-full border-2 border-white/20" animate={{ scale: [1, 1.4], opacity: [0.4, 0] }} transition={{ duration: 1.5, repeat: Infinity }} />
                  <motion.div className="absolute inset-0 rounded-full border-2 border-white/20" animate={{ scale: [1, 1.4], opacity: [0.4, 0] }} transition={{ duration: 1.5, repeat: Infinity, delay: 0.5 }} />
                </>
              )}
              
              {/* Processing spinner */}
              {state === STATE.PROCESSING && (
                <motion.div className="absolute inset-4 rounded-full border-4 border-transparent border-t-white/40" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
              )}
            </button>
          </motion.div>

          <p className="mt-6 text-lg font-medium">{getText()}</p>
          <p className="text-purple-300 text-sm mt-1">
            {isActive ? (state === STATE.SPEAKING ? "Tap button to interrupt" : "Tap to stop") : "Tap to start"}
          </p>
        </div>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mb-6 p-4 bg-red-500/20 border border-red-500/30 rounded-xl text-center text-red-300">
              ⚠️ {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Transcript */}
        <AnimatePresence>
          {(transcript || interim) && state === STATE.LISTENING && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-6 p-5 bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10">
              <div className="flex items-center gap-2 mb-2 text-green-400 text-sm">
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                You're saying...
              </div>
              <p className="text-lg">
                {transcript}
                {interim && <span className="text-purple-300 italic"> {interim}</span>}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* AI Response */}
        <AnimatePresence>
          {aiResponse && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6 p-5 bg-gradient-to-br from-purple-500/20 to-blue-500/20 backdrop-blur-sm rounded-2xl border border-purple-500/20">
              <div className="flex items-center gap-2 mb-2 text-purple-300 text-sm">
                <span>🤖</span> COSMO
              </div>
              <p className="text-lg leading-relaxed">{aiResponse}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* History */}
        {history.length > 1 && (
          <div className="mt-8">
            <h3 className="text-sm font-semibold text-purple-300 mb-4">📜 History</h3>
            <div className="space-y-3 max-h-60 overflow-y-auto">
              {history.slice(0, -1).map((msg, i) => (
                <div key={i} className={`p-3 rounded-xl text-sm ${msg.role === 'user' ? 'bg-blue-500/20 ml-8' : 'bg-purple-500/20 mr-8'}`}>
                  <div className="text-xs opacity-60 mb-1">{msg.role === 'user' ? '👤 You' : '🤖 COSMO'}</div>
                  <p className="opacity-80">{msg.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Instructions */}
        {!isActive && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-12 text-center text-purple-300/60 text-sm">
            <p>✨ Fast 1.2s response • Tap button to interrupt AI • Natural flow</p>
          </motion.div>
        )}
      </div>
    </div>
  );
}
