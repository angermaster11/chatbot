import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";

// Supported languages
const LANGUAGES = [
  { code: "hinglish", name: "Hinglish", flag: "🇮🇳", ttsLang: "hi-IN" },
  { code: "en", name: "English", flag: "🇬🇧", ttsLang: "en-US" },
  { code: "hi", name: "हिंदी", flag: "🇮🇳", ttsLang: "hi-IN" },
  { code: "mr", name: "मराठी", flag: "🇮🇳", ttsLang: "mr-IN" },
  { code: "ta", name: "தமிழ்", flag: "🇮🇳", ttsLang: "ta-IN" },
];

export default function SpeechToText() {
  const navigate = useNavigate();

  // ================= STATE =================
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [selectedLang, setSelectedLang] = useState("hinglish");
  const [showLangMenu, setShowLangMenu] = useState(false);

  // ================= REFS =================
  const wsRef = useRef(null);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const processorRef = useRef(null);
  const synthRef = useRef(null);

  // ================= CONFIG =================
  const STT_WS = `ws://localhost:5000/ws/stt?lang=${selectedLang}`;
  const CHAT_API = "http://localhost:8001/chat";

  // Get current language config
  const currentLang = LANGUAGES.find(l => l.code === selectedLang) || LANGUAGES[0];

  // ================= UTILS =================
  const float32ToPCM16 = (buffer) => {
    const pcm16 = new Int16Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
      pcm16[i] = Math.max(-1, Math.min(1, buffer[i])) * 32767;
    }
    return pcm16;
  };

  const stopSpeech = () => {
    if (synthRef.current?.speaking) {
      synthRef.current.cancel();
      setSpeaking(false);
    }
  };

  // ================= WEBSOCKET (Deepgram) =================
  const connectWS = useCallback(() => {
    if (wsRef.current) wsRef.current.close();

    const ws = new WebSocket(STT_WS);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log(`✅ Deepgram WebSocket connected [${selectedLang}]`);
      setWsConnected(true);
    };

    ws.onmessage = (e) => {
      try {
        // Handle JSON response from Deepgram server
        const data = JSON.parse(e.data);
        
        if (data.transcript) {
          if (data.is_final) {
            // Final transcript - append to full transcript
            setTranscript((prev) => (prev ? prev + " " : "") + data.transcript);
            setInterimTranscript("");
          } else {
            // Interim result - show in real-time
            setInterimTranscript(data.transcript);
          }
        }
        
        // Handle speech events
        if (data.event === "speech_started") {
          console.log("🎤 Speech started");
        } else if (data.event === "utterance_end") {
          console.log("🛑 Utterance ended");
        }
      } catch {
        // Fallback for plain text responses (old server)
        if (e.data?.trim()) {
          setTranscript((prev) => prev + " " + e.data);
        }
      }
    };

    ws.onerror = () => setWsConnected(false);
    ws.onclose = () => setWsConnected(false);
  }, [STT_WS, selectedLang]);

  useEffect(() => {
    synthRef.current = window.speechSynthesis;
    connectWS();

    return () => {
      wsRef.current?.close();
      stopSpeech();
    };
  }, [connectWS]);

  // ================= RECORDING =================
  const startRecording = async () => {
    stopSpeech();
    setTranscript("");
    setInterimTranscript("");
    setResponse("");

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      connectWS();
      await new Promise((r) => setTimeout(r, 500));
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;

    audioCtxRef.current = new AudioContext({ sampleRate: 16000 });
    const source = audioCtxRef.current.createMediaStreamSource(stream);

    processorRef.current = audioCtxRef.current.createScriptProcessor(2048, 1, 1);
    processorRef.current.onaudioprocess = (e) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        const input = e.inputBuffer.getChannelData(0);
        wsRef.current.send(float32ToPCM16(input).buffer);
      }
    };

    source.connect(processorRef.current);
    processorRef.current.connect(audioCtxRef.current.destination);

    setIsRecording(true);
  };

  const stopRecording = async () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    processorRef.current?.disconnect();
    await audioCtxRef.current?.close();

    setIsRecording(false);
    setInterimTranscript("");

    // Combine any interim with final transcript
    const finalText = transcript.trim();
    if (finalText) sendToChat(finalText);
  };

  // ================= CHAT =================
  const sendToChat = async (text) => {
    setLoading(true);
    try {
      const res = await fetch(CHAT_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: text,
          user_id: localStorage.getItem("user_id") || "",
          token: localStorage.getItem("token") || "",
          fileContent: ""
        })
      });

      const data = await res.json();
      setResponse(data.output || "No response");
      speak(data.output || "");
    } catch {
      setResponse("❌ Backend not reachable");
    } finally {
      setLoading(false);
    }
  };

  // ================= TTS (Multilingual) =================
  const speak = (text) => {
    if (!text) return;
    stopSpeech();

    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1;
    u.pitch = 1;
    u.lang = currentLang.ttsLang; // Set language for TTS
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    synthRef.current.speak(u);
  };

  // ================= LANGUAGE CHANGE =================
  const handleLangChange = (langCode) => {
    setSelectedLang(langCode);
    setShowLangMenu(false);
    // Reconnect WebSocket with new language
    if (wsRef.current) {
      wsRef.current.close();
    }
  };

  // Reconnect when language changes
  useEffect(() => {
    if (!isRecording) {
      connectWS();
    }
  }, [selectedLang]);

  // ================= UI =================
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 to-purple-800 text-white p-6">
      <div className="max-w-4xl mx-auto">

        {/* HEADER */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold">🎙️ Voice Assistant</h1>
            <p className="text-indigo-200 text-sm">Multilingual Support</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Language Selector */}
            <div className="relative">
              <button
                onClick={() => setShowLangMenu(!showLangMenu)}
                className="bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-lg flex items-center gap-2 transition-all"
              >
                <span className="text-xl">{currentLang.flag}</span>
                <span>{currentLang.name}</span>
                <svg className={`w-4 h-4 transition-transform ${showLangMenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {/* Dropdown Menu */}
              {showLangMenu && (
                <div className="absolute top-full mt-2 right-0 bg-indigo-800 rounded-lg shadow-xl overflow-hidden z-50 min-w-[150px]">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => handleLangChange(lang.code)}
                      className={`w-full px-4 py-3 text-left hover:bg-indigo-700 flex items-center gap-3 transition-all
                        ${selectedLang === lang.code ? 'bg-indigo-600' : ''}`}
                    >
                      <span className="text-xl">{lang.flag}</span>
                      <span>{lang.name}</span>
                      {selectedLang === lang.code && (
                        <svg className="w-4 h-4 ml-auto" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            <button
              onClick={() => navigate("/agent")}
              className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-lg transition-all"
              title="Continuous Voice Agent"
            >
              🤖 Agent
            </button>
            <button
              onClick={() => navigate("/")}
              className="bg-purple-600 hover:bg-purple-700 px-4 py-2 rounded-lg transition-all"
            >
              💬 Chat
            </button>
          </div>
        </div>

        {/* CONNECTION STATUS */}
        <div className="flex justify-center mb-4">
          <span className={`px-3 py-1 rounded-full text-sm flex items-center gap-2 ${
            wsConnected ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'
          }`}>
            <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-400' : 'bg-red-400'}`}></span>
            {wsConnected ? `STT Connected (${currentLang.name})` : 'STT Offline'}
          </span>
        </div>

        {/* MIC */}
        <div className="flex flex-col items-center">
          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={`w-28 h-28 rounded-full text-4xl shadow-xl transition-all transform hover:scale-105
              ${isRecording ? "bg-red-500 animate-pulse ring-4 ring-red-300/50" : "bg-indigo-600 hover:bg-indigo-700"}
            `}
          >
            {isRecording ? "⏹️" : "🎤"}
          </button>

          <p className="mt-4 text-indigo-200">
            {wsConnected
              ? isRecording
                ? `🎤 Listening in ${currentLang.name}...`
                : "Tap mic to speak"
              : "⚠️ STT Server Offline"}
          </p>
        </div>

        {/* TRANSCRIPT */}
        <div className="mt-8 bg-white/10 backdrop-blur-sm p-4 rounded-xl">
          <h3 className="text-indigo-300 mb-2 flex items-center gap-2">
            <span>📝</span> You said ({currentLang.name})
          </h3>
          <p className="min-h-[60px]">
            {transcript || interimTranscript || "..."}
            {interimTranscript && transcript && (
              <span className="text-indigo-400 italic"> {interimTranscript}</span>
            )}
            {isRecording && !transcript && !interimTranscript && (
              <span className="text-indigo-400 animate-pulse">Listening...</span>
            )}
          </p>
        </div>

        {/* RESPONSE */}
        <div className="mt-6 bg-white/10 backdrop-blur-sm p-4 rounded-xl">
          <h3 className="text-indigo-300 mb-2 flex items-center gap-2">
            <span>🤖</span> COSMO
          </h3>
          <div className="min-h-[60px]">
            {loading ? (
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-white rounded-full animate-bounce"></div>
                <div className="w-2 h-2 bg-white rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                <div className="w-2 h-2 bg-white rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
              </div>
            ) : response || "..."}
          </div>
        </div>

        {/* FOOTER */}
        <p className="text-center text-sm mt-6 text-indigo-300">
          {speaking ? "🔊 AI Speaking..." : ""}
        </p>

        {/* LANGUAGE INFO */}
        <div className="mt-8 text-center text-xs text-indigo-400">
          <p>🌐 Supported: English • हिंदी • Hinglish • मराठी • தமிழ்</p>
        </div>
      </div>
    </div>
  );
}
