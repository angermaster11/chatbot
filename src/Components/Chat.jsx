import React, { useState, useRef, useEffect } from 'react';
import { FiSend, FiPaperclip, FiMic, FiSettings, FiMenu, FiX, FiSun, FiMoon, FiUser, FiPlus, FiTrash2 } from 'react-icons/fi';
import { sendMessageToBot } from '../api/api';
import { data, useNavigate } from 'react-router-dom';
import BotMessage from '../api/BotMessage';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';

const ModernChatUI = () => {
  // State management
  const [messages, setMessages] = useState([
    { id: 1, text: 'Hello! 👋 I\'m COSMO, your multilingual university assistant.\n\n🌐 I can help you in:\n• English\n• हिंदी (Hindi)\n• Hinglish\n• मराठी (Marathi)\n• தமிழ் (Tamil)\n\nJust type in your preferred language!', sender: 'bot' }
  ]);
  const [input, setInput] = useState({
    input: "",
    user_id: localStorage.getItem("user_id") || "",
    token: localStorage.getItem("token") || "",
    fileContent: ""
  });
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [showSettings, setShowSettings] = useState(false);
  const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true');
  const [sessions, setSessions] = useState(() => {
    const savedSessions = localStorage.getItem('chatSessions');
    return savedSessions ? JSON.parse(savedSessions) : [
      { 
        id: 1, 
        title: 'Getting Started', 
        createdAt: new Date().toISOString(),
        messages: [{ id: 1, text: 'Hello! 👋 I\'m COSMO, your multilingual university assistant.\n\n🌐 I can help you in:\n• English\n• हिंदी (Hindi)\n• Hinglish\n• मराठी (Marathi)\n• தமிழ் (Tamil)\n\nJust type in your preferred language!', sender: 'bot' }] 
      }
    ];
  });
  const [activeSession, setActiveSession] = useState(1);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState('');
  const [mediaPreview, setMediaPreview] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [error, setError] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [micActive, setMicActive] = useState(false);

  // Refs
  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const micRef = useRef(null);
  const navigate = useNavigate();

  // Effects
  useEffect(() => {
    const handleResize = () => {
      setSidebarOpen(window.innerWidth > 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const savedUsername = localStorage.getItem("username");
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const loggedIn = localStorage.getItem("isLoggedIn") === "true";
    
    if (loggedIn && savedUsername) {
      setIsLoggedIn(true);
      setUsername(savedUsername);
      const token = localStorage.getItem("token");
      setInput(prev => ({ ...prev, user_id: user.id || "", token: token || "" }));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('darkMode', darkMode);
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('chatSessions', JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = '48px';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 200)}px`;
    }
  }, [input.input]);

  // Helper functions
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Handlers
  const handleSend = async () => {
    if (!input.input.trim() && !fileContent) return;

    try {
      // Create user message with either text or file content
      const messageContent = input.input || fileContent || "Shared a file";
      const userMessage = { 
        id: Date.now(), 
        text: messageContent,
        sender: 'user',
        isFile: !!fileContent,
        timestamp: new Date().toISOString()
      };
      
      // Update UI immediately
      setMessages(prev => [...prev, userMessage]);
      setInput(prev => ({ ...prev, input: "" }));
      
      // Update active session
      setSessions(prev => prev.map(session => 
        session.id === activeSession 
          ? { ...session, messages: [...session.messages, userMessage] }
          : session
      ));

      // Prepare payload for API
      const payload = {
        ...input,
        input: messageContent,
        fileContent: fileContent
      };

      // Show typing indicator
      setIsTyping(true);
      
      // Send to backend
      const botReply = await sendMessageToBot(payload);
      const botMessage = { 
        id: Date.now() + 1, 
        text: botReply, 
        sender: 'bot',
        timestamp: new Date().toISOString()
      };
      
      setMessages(prev => [...prev, botMessage]);
      setSessions(prev => prev.map(session => 
        session.id === activeSession 
          ? { ...session, messages: [...session.messages, botMessage] }
          : session
      ));
      
      setFileContent('');
      setMediaPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      console.error('Send message error:', err);
      setError('Failed to send message. Please try again.');
    } finally {
      setIsTyping(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setError('');
      setMediaPreview(null);
      setFileContent('');

      if (file.size > 10 * 1024 * 1024) {
        throw new Error('File size too large (max 10MB)');
      }

      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onloadend = () => {
          setMediaPreview(reader.result);
          setFileContent(reader.result);
        };
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('audio/')) {
        // Handle audio files
        const audioUrl = URL.createObjectURL(file);
        setMediaPreview(audioUrl);
        setFileContent(`[Audio file: ${file.name}]`);
      } else if (file.type.startsWith('video/')) {
        // Handle video files
        const videoUrl = URL.createObjectURL(file);
        setMediaPreview(videoUrl);
        setFileContent(`[Video file: ${file.name}]`);
      } else {
        // Handle documents
        const formData = new FormData();
        formData.append('file', file);

        let endpoint = '/parse/pdf';
        if (file.type.includes('word')) endpoint = '/parse/docx';
        if (file.type.includes('excel') || file.type.includes('spreadsheet')) endpoint = '/parse/excel';
        if (file.type === 'text/csv') endpoint = '/parse/csv';
        if (file.type === 'text/plain') endpoint = '/parse/txt';

        const response = await axios.post(`http://localhost:8000${endpoint}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        let database = response.data.content || '';
        console.log(database);
        if(Array.isArray(database)) {
          database = database.join('\n');
        }
        console.log(database);
        setFileContent(database);
        setMediaPreview(URL.createObjectURL(file));
      }
    } catch (error) {
      console.error('File upload error:', error);
      setError(error.response?.data?.message || error.message || 'File upload failed');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeMediaPreview = () => {
    setMediaPreview(null);
    setFileContent('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const createNewSession = () => {
    const newSession = {
      id: Date.now(),
      title: `Chat ${new Date().toLocaleTimeString()}`,
      createdAt: new Date().toISOString(),
      messages: []
    };
    setSessions(prev => [...prev, newSession]);
    setActiveSession(newSession.id);
    setMessages([]);
    if (window.innerWidth < 768) setSidebarOpen(false);
  };

  const selectSession = (sessionId) => {
    const session = sessions.find(s => s.id === sessionId) || { messages: [] };
    setActiveSession(sessionId);
    setMessages(session.messages);
    if (window.innerWidth < 768) setSidebarOpen(false);
  };

  const deleteSession = (sessionId, e) => {
    e.stopPropagation();
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (activeSession === sessionId) {
      setMessages([]);
      if (sessions.length > 1) {
        const remainingSessions = sessions.filter(s => s.id !== sessionId);
        setActiveSession(remainingSessions[0].id);
        setMessages(remainingSessions[0].messages);
      } else {
        createNewSession();
      }
    }
  };

  const handleLogin = () => {
    if (isLoggedIn) {
      localStorage.removeItem("username");
      localStorage.removeItem("token");
      localStorage.removeItem("isLoggedIn");
      localStorage.removeItem("user_id");
      setIsLoggedIn(false);
      setUsername('');
      navigate('/');
    } else {
      navigate('/login');
    }
  };

  // ============== DEEPGRAM SPEECH-TO-TEXT ==============
  const wsRef = useRef(null);
  const audioCtxRef = useRef(null);
  const processorRef = useRef(null);
  const [sttTranscript, setSttTranscript] = useState("");

  const float32ToPCM16 = (buffer) => {
    const pcm16 = new Int16Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
      pcm16[i] = Math.max(-1, Math.min(1, buffer[i])) * 32767;
    }
    return pcm16;
  };

  const toggleMic = async () => {
  if (!micActive) {
    try {
      setError('');
      setSttTranscript('');
      
      // Connect to Deepgram STT WebSocket
      const ws = new WebSocket('ws://localhost:5000/ws/stt?lang=hinglish');
      wsRef.current = ws;
      
      ws.onopen = () => {
        console.log('✅ Deepgram STT connected');
      };
      
      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.transcript) {
            if (data.is_final) {
              setSttTranscript(prev => (prev ? prev + ' ' : '') + data.transcript);
              // Update input field with transcript
              setInput(prev => ({ 
                ...prev, 
                input: (prev.input ? prev.input + ' ' : '') + data.transcript 
              }));
            }
          }
        } catch {
          // Fallback for plain text
          if (e.data?.trim()) {
            setSttTranscript(prev => prev + ' ' + e.data);
            setInput(prev => ({ ...prev, input: prev.input + ' ' + e.data }));
          }
        }
      };
      
      ws.onerror = () => {
        setError('STT connection failed');
        setMicActive(false);
      };
      
      ws.onclose = () => {
        console.log('🔌 STT disconnected');
      };
      
      // Get microphone stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micRef.current = { stream };
      
      // Create audio context for real-time processing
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
      
      setMicActive(true);
      
    } catch (err) {
      console.error('Microphone access error:', err);
      setError(`Error accessing microphone: ${err.message}`);
      setMicActive(false);
    }
  } else {
    // Stop recording and cleanup
    if (micRef.current?.stream) {
      micRef.current.stream.getTracks().forEach(track => track.stop());
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close();
    }
    if (wsRef.current) {
      wsRef.current.close();
    }
    
    setMicActive(false);
    
    // Auto-send if there's transcript
    if (input.input?.trim()) {
      setTimeout(() => handleSend(), 100);
    }
  }
};

  return (
    <div className={`flex h-screen ${darkMode ? 'app-bg' : 'app-bg-light'} transition-all duration-500`}>
      {/* Decorative blobs */}
      <div className="blob-1"></div>
      <div className="blob-2"></div>

      {/* Sidebar */}
      <div className={`${darkMode ? 'sidebar-premium' : 'sidebar-premium-light'}
        ${sidebarOpen ? 'w-80 fixed md:relative z-40 h-full' : 'w-0'} 
        transition-all duration-400 overflow-hidden flex flex-col`}
        style={{ minWidth: sidebarOpen ? '20rem' : '0' }}
      >
        {/* Sidebar Header */}
        <div className={`p-6 ${darkMode ? '' : 'border-b border-slate-200'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg ${darkMode ? 'bg-gradient-to-br from-slate-800 to-black shadow-black/40' : 'bg-gradient-to-br from-slate-700 to-slate-900 shadow-slate-400/30'}`}>
                  <span className="text-xl font-bold text-white">C</span>
                </div>
              </div>
              <div>
                <h2 className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-slate-800'}`}>COSMO AI</h2>
                <p className={`text-xs ${darkMode ? 'text-white/40' : 'text-slate-500'}`}>Intelligent Assistant</p>
              </div>
            </div>
            <button 
              onClick={() => setSidebarOpen(false)} 
              className={`${darkMode ? 'icon-btn' : 'icon-btn-light'} md:hidden`}
            >
              <FiX size={18} />
            </button>
          </div>
        </div>

        {/* New Chat Button */}
        <div className="p-5">
          <button 
            onClick={createNewSession} 
            className="w-full flex items-center justify-center gap-3 btn-glow text-white py-4 px-5 rounded-2xl font-semibold text-sm"
          >
            <FiPlus size={20} /> New Conversation
          </button>
        </div>

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto px-4 no-scrollbar">
          <p className={`text-xs font-semibold uppercase tracking-widest px-3 mb-4 ${darkMode ? 'text-white/30' : 'text-slate-400'}`}>
            Recent Chats
          </p>
          <div className="space-y-2">
            {sessions.map(session => (
              <div 
                key={session.id} 
                onClick={() => selectSession(session.id)}
                className={`session-card p-4 cursor-pointer ${activeSession === session.id ? 'active' : ''}`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className={`font-medium truncate flex-1 text-sm ${
                    activeSession === session.id 
                      ? 'text-white' 
                      : darkMode ? 'text-white/80' : 'text-slate-700'
                  }`}>
                    {session.title}
                  </div>
                  <button 
                    onClick={(e) => deleteSession(session.id, e)}
                    className={`p-2 rounded-lg transition-all opacity-0 group-hover:opacity-100 ${
                      activeSession === session.id 
                        ? 'text-white/60 hover:text-white hover:bg-white/10' 
                        : darkMode ? 'text-white/40 hover:text-red-400 hover:bg-red-500/10' : 'text-slate-400 hover:text-red-500 hover:bg-red-50'
                    }`}
                  >
                    <FiTrash2 size={14} />
                  </button>
                </div>
                <div className={`text-xs truncate mt-2 ${
                  activeSession === session.id 
                    ? 'text-white/60' 
                    : darkMode ? 'text-white/40' : 'text-slate-500'
                }`}>
                  {session.messages.length > 0 ? 
                    (() => {
                      const lastMsg = session.messages[session.messages.length - 1];
                      const msgText = typeof lastMsg?.text === 'string' ? lastMsg.text : 
                                      typeof lastMsg?.content === 'string' ? lastMsg.content :
                                      typeof lastMsg === 'string' ? lastMsg : 'Message';
                      return msgText.substring(0, 35) + (msgText.length > 35 ? '...' : '');
                    })()
                    : 'Start a conversation...'}
                </div>
                <div className={`text-xs mt-2 ${
                  activeSession === session.id 
                    ? 'text-white/40' 
                    : darkMode ? 'text-white/25' : 'text-slate-400'
                }`}>
                  {formatDate(session.createdAt)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* User Section */}
        <div className={`p-5 ${darkMode ? 'bg-black/20' : 'border-t border-slate-200 bg-slate-50/80'}`}>
          <div className="flex items-center gap-4 mb-4">
            <div className={`relative w-12 h-12 rounded-2xl flex items-center justify-center ${
              isLoggedIn 
                ? 'bg-gradient-to-br from-slate-700 to-slate-900 avatar-online' 
                : darkMode ? 'bg-white/10' : 'bg-slate-200'
            }`}>
              <FiUser className={`${darkMode || isLoggedIn ? 'text-white' : 'text-slate-600'}`} size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <div className={`text-sm font-semibold truncate ${darkMode ? 'text-white' : 'text-slate-800'}`}>
                {isLoggedIn && username ? username : 'Guest User'}
              </div>
              <div className={`text-xs flex items-center gap-1.5 mt-0.5 ${darkMode ? 'text-white/40' : 'text-slate-500'}`}>
                <span className={`w-2 h-2 rounded-full ${isLoggedIn ? 'bg-green-500' : 'bg-slate-400'}`}></span>
                {isLoggedIn ? 'Online' : 'Not signed in'}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogin}
            className={`w-full py-3 px-4 rounded-xl text-sm font-medium transition-all duration-300 ${
              isLoggedIn
                ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20'
                : 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20'
            }`}
          >
            {isLoggedIn ? '🚪 Sign Out' : '🔐 Sign In'}
          </button>
        </div>
      </div>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Header */}
        <div className={`${darkMode ? 'glass' : 'glass-light'} p-4 flex items-center justify-between sticky top-0 z-10`}>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className={`${darkMode ? 'icon-btn' : 'icon-btn-light'}`}
            >
              <FiMenu size={20} />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gradient">AI Assistant</h1>
              <p className={`text-xs ${darkMode ? 'text-white/40' : 'text-slate-500'}`}>
                Powered by advanced AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Voice Agent - Continuous Conversation */}
            <button
              onClick={() => navigate('/agent')}
              className={`${darkMode ? 'icon-btn' : 'icon-btn-light'} relative group`}
              title="Voice Agent (Continuous)"
            >
              <span className="text-lg">🤖</span>
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            </button>
            <button
              onClick={() => navigate('/speech')}
              className={`${darkMode ? 'icon-btn' : 'icon-btn-light'}`}
              title="Voice Mode"
            >
              <FiMic size={20} />
            </button>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`${darkMode ? 'icon-btn' : 'icon-btn-light'}`}
            >
              {darkMode ? <FiSun size={20} /> : <FiMoon size={20} />}
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`${darkMode ? 'icon-btn' : 'icon-btn-light'}`}
            >
              <FiSettings size={20} />
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="h-full flex flex-col max-w-4xl mx-auto w-full px-4">
            <div className="flex-1 overflow-y-auto py-8 space-y-6">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center p-8 max-w-2xl w-full">
                    {/* Welcome Animation */}
                    <div className="relative w-24 h-24 mx-auto mb-8">
                      <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-grey-700 to-grey-900 flex items-center justify-center shadow-2xl shadow-black/30">
                        <span className="text-5xl">🤖</span>
                      </div>
                    </div>
                    <h3 className={`text-3xl font-bold mb-3 ${darkMode ? 'text-white' : 'text-slate-800'}`}>
                      Welcome to <span className={darkMode ? 'text-white' : 'text-slate-800'}>COSMO</span>
                    </h3>
                    <p className={`text-base mb-10 ${darkMode ? 'text-white/50' : 'text-slate-500'}`}>
                      Your intelligent AI companion for coding, creativity, and conversation
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                      {[
                        { text: "What can you do?", icon: "✨", desc: "Explore capabilities" },
                        { text: "Explain AI simply", icon: "🧠", desc: "Learn something new" },
                        { text: "Help me code", icon: "💻", desc: "Get coding assistance" },
                        { text: "Tell me a joke", icon: "😄", desc: "Have some fun" }
                      ].map((item, idx) => (
                        <button 
                          key={idx}
                          onClick={() => setInput({...input, input: item.text})}
                          className={`${darkMode ? 'welcome-card' : 'welcome-card-light'} p-5 text-left group`}
                        >
                          <span className="text-3xl mb-3 block group-hover:scale-125 transition-transform duration-300">{item.icon}</span>
                          <span className={`text-sm font-semibold block ${darkMode ? 'text-white' : 'text-slate-700'}`}>{item.text}</span>
                          <span className={`text-xs ${darkMode ? 'text-white/40' : 'text-slate-500'}`}>{item.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {messages.map(msg => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 30, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
                      className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[75%] p-5 ${
                        msg.sender === 'user'
                          ? 'msg-user text-white'
                          : darkMode ? 'msg-bot text-white/90' : 'msg-bot-light text-slate-700'
                      }`}>
                        {msg.sender === 'bot' ? (
                          <BotMessage text={msg.text} />
                        ) : msg.isFile ? (
                          mediaPreview ? (
                            mediaPreview.startsWith('data:image') ? (
                              <img
                                src={mediaPreview}
                                alt="User uploaded"
                                className="rounded-2xl max-h-60 object-contain"
                              />
                            ) : (
                              <div className="p-4 bg-white/10 rounded-xl backdrop-blur-sm">
                                <a 
                                  href={mediaPreview} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2 hover:underline"
                                >
                                  <FiPaperclip /> View attached file
                                </a>
                              </div>
                            )
                          ) : (
                            msg.text
                          )
                        ) : (
                          <p className="leading-relaxed">{msg.text}</p>
                        )}
                        <div className={`text-xs mt-3 ${msg.sender === 'user' ? 'text-white/50' : darkMode ? 'text-white/30' : 'text-slate-400'}`}>
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                  {isTyping && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex justify-start"
                    >
                      <div className={`${darkMode ? 'msg-bot' : 'msg-bot-light'} p-5`}>
                        <div className="flex gap-2">
                          <div className="typing-dot"></div>
                          <div className="typing-dot"></div>
                          <div className="typing-dot"></div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>
        </div>

        {/* Input Area */}
        <div className={`${darkMode ? 'glass' : 'glass-light'} p-5 sticky bottom-0`}>
          <div className="max-w-4xl mx-auto">
            {/* Error Display */}
            <AnimatePresence>
              {error && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="mb-4 bg-red-500/10 backdrop-blur-sm text-red-400 px-5 py-4 rounded-2xl flex items-center justify-between border border-red-500/20"
                >
                  <span className="text-sm">{error}</span>
                  <button 
                    onClick={() => setError('')} 
                    className="p-2 hover:bg-red-500/20 rounded-xl transition-colors"
                  >
                    <FiX size={16} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Media Preview */}
            <AnimatePresence>
              {mediaPreview && (
                <motion.div 
                  initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                  animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                >
                  <div className="relative inline-block">
                    {mediaPreview.startsWith('data:image') ? (
                      <img
                        src={mediaPreview}
                        alt="Preview"
                        className="rounded-2xl max-h-48 object-contain border-2 border-grey-500/30"
                      />
                    ) : mediaPreview.startsWith('blob:') && (fileInputRef.current?.files[0]?.type.startsWith('audio/') || 
                                                            fileInputRef.current?.files[0]?.type.startsWith('video/')) ? (
                      fileInputRef.current?.files[0]?.type.startsWith('audio/') ? (
                        <div className={`p-4 rounded-2xl flex items-center gap-3 ${darkMode ? 'bg-grey-600/10' : 'bg-grey-100'}`}>
                          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-grey-700 to-grey-900 flex items-center justify-center">
                            <FiMic className="text-white" size={20} />
                          </div>
                          <span className={`text-sm font-medium ${darkMode ? 'text-white' : 'text-slate-700'}`}>Audio ready to send</span>
                        </div>
                      ) : (
                        <video 
                          src={mediaPreview} 
                          controls 
                          className="rounded-2xl max-h-48 border-2 border-grey-500/30"
                        />
                      )
                    ) : (
                      <div className={`p-4 rounded-2xl flex items-center gap-3 ${darkMode ? 'bg-grey-600/10' : 'bg-grey-100'}`}>
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-grey-700 to-grey-900 flex items-center justify-center">
                          <FiPaperclip className="text-white" size={20} />
                        </div>
                        <span className={`text-sm font-medium truncate max-w-[200px] ${darkMode ? 'text-white' : 'text-slate-700'}`}>
                          {fileInputRef.current?.files[0]?.name}
                        </span>
                      </div>
                    )}
                    <button
                      onClick={removeMediaPreview}
                      className="absolute -top-2 -right-2 w-8 h-8 bg-grey-600 text-white rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform"
                    >
                      <FiX size={16} />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Input Container */}
            <div className="flex items-end gap-3">
              {/* Hidden file input */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,image/*,audio/*,video/*"
                className="hidden"
                id="file-upload"
              />

              {/* Attachment Button */}
              <label 
                htmlFor="file-upload" 
                className={`${darkMode ? 'icon-btn' : 'icon-btn-light'} cursor-pointer flex-shrink-0 ${
                  fileContent ? 'bg-grey-600/20 border-grey-600/30 text-grey-300' : ''
                }`}
              >
                <FiPaperclip size={20} />
              </label>

              {/* Text Input */}
              <div className="flex-1 relative">
                <textarea
                  ref={inputRef}
                  value={input.input}
                  onChange={(e) => setInput({ ...input, input: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Type your message..."
                  className={`${darkMode ? 'input-premium' : 'input-premium-light'} w-full px-6 py-4 resize-none focus:outline-none ${darkMode ? 'text-white placeholder-white/30' : 'text-slate-700 placeholder-slate-400'} leading-relaxed`}
                  rows={1}
                  style={{ minHeight: '56px', maxHeight: '200px' }}
                />
              </div>

              {/* Mic Button */}
              <button 
                onClick={toggleMic}
                className={`${darkMode ? 'icon-btn' : 'icon-btn-light'} flex-shrink-0 ${
                  micActive ? 'bg-grey-600/20 border-grey-600/30 text-grey-300 animate-pulse' : ''
                }`}
              >
                <FiMic size={20} />
              </button>

              {/* Send Button */}
              <button
                onClick={handleSend}
                disabled={!input.input.trim() && !fileContent}
                className={`send-btn flex-shrink-0 ${
                  (!input.input.trim() && !fileContent) ? 'opacity-50' : ''
                }`}
              >
                <FiSend size={20} className="text-white" />
              </button>
            </div>

            <p className={`text-xs text-center mt-4 ${darkMode ? 'text-white/30' : 'text-slate-400'}`}>
              COSMO AI can make mistakes. Please verify important information.
            </p>
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-backdrop fixed inset-0 flex items-center justify-center z-50 p-4"
            onClick={() => setShowSettings(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 30, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 30, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className={`${darkMode ? 'modal-glass' : 'modal-glass-light'} rounded-3xl p-7 max-w-md w-full mx-4`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center mb-8">
                <h3 className={`text-2xl font-bold ${darkMode ? 'text-white' : 'text-slate-800'}`}>Settings</h3>
                <button
                  onClick={() => setShowSettings(false)}
                  className={`${darkMode ? 'icon-btn' : 'icon-btn-light'}`}
                >
                  <FiX size={20} />
                </button>
              </div>

              <div className="space-y-8">
                {/* Appearance */}
                <div>
                  <h4 className={`font-semibold mb-4 flex items-center gap-3 ${darkMode ? 'text-white' : 'text-slate-700'}`}>
                    <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-lg">🎨</span>
                    Appearance
                  </h4>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setDarkMode(false)}
                      className={`theme-pill flex-1 ${!darkMode ? 'active' : ''}`}
                    >
                      ☀️ Light
                    </button>
                    <button
                      onClick={() => setDarkMode(true)}
                      className={`theme-pill flex-1 ${darkMode ? 'active' : ''}`}
                    >
                      🌙 Dark
                    </button>
                  </div>
                </div>

                {/* Chat Settings */}
                <div>
                  <h4 className={`font-semibold mb-4 flex items-center gap-3 ${darkMode ? 'text-white' : 'text-slate-700'}`}>
                    <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-lg">💬</span>
                    Chat
                  </h4>
                  <div className="space-y-1">
                    <button 
                      onClick={() => {
                        setMessages([]);
                        setShowSettings(false);
                      }}
                      className={`settings-option w-full text-left ${darkMode ? 'text-white/80' : 'text-slate-600'}`}
                    >
                      🗑️ Clear current chat
                    </button>
                    <button 
                      onClick={() => {
                        createNewSession();
                        setShowSettings(false);
                      }}
                      className={`settings-option w-full text-left ${darkMode ? 'text-white/80' : 'text-slate-600'}`}
                    >
                      ➕ Start new conversation
                    </button>
                  </div>
                </div>

                {/* Voice Mode */}
                <div>
                  <h4 className={`font-semibold mb-4 flex items-center gap-3 ${darkMode ? 'text-white' : 'text-slate-700'}`}>
                    <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-400 to-rose-500 flex items-center justify-center text-lg">🎤</span>
                    Voice
                  </h4>
                  <button
                    onClick={()=>{
                      navigate('/speech');
                    }}
                    className="w-full btn-glow text-white py-4 px-5 rounded-2xl font-semibold"
                  >
                    🎙️ Enter Voice Mode
                  </button>
                </div>

                {/* Account */}
                <div>
                  <h4 className={`font-semibold mb-4 flex items-center gap-3 ${darkMode ? 'text-white' : 'text-slate-700'}`}>
                    <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-lg">👤</span>
                    Account
                  </h4>
                  <button
                    onClick={handleLogin}
                    className={`w-full py-4 px-5 rounded-2xl font-semibold transition-all duration-300 ${
                      isLoggedIn
                        ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20'
                    }`}
                  >
                    {isLoggedIn ? '🚪 Sign Out' : '🔐 Sign In'}
                  </button>
                </div>

                {/* Version */}
                <div className={`pt-6 ${darkMode ? '' : ''}`}>
                  <p className={`text-xs text-center ${darkMode ? 'text-white/30' : 'text-slate-400'}`}>
                    COSMO AI • Version 1.0.0 • Made with ❤️
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ModernChatUI;