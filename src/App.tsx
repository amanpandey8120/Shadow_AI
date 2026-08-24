import React, { useState, useEffect, useRef } from 'react';

// Declare type for Electron API exposed in preload.ts
declare global {
  interface Window {
    electronAPI: {
      processAudio: (arrayBuffer: ArrayBuffer) => Promise<{ success: boolean; error?: string }>;
      onToggleRecording: (callback: () => void) => () => void;
      onStatusUpdate: (callback: (status: string) => void) => () => void;
      onTranscript: (callback: (text: string) => void) => () => void;
      onClaudeResponse: (callback: (chunk: string) => void) => () => void;
    };
  }
}

type Status = 'idle' | 'recording' | 'thinking' | 'responding';

const App: React.FC = () => {
  const [status, setStatus] = useState<Status>('idle');
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [claudeResponse, setClaudeResponse] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recordDuration, setRecordDuration] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const toggleRecordingRef = useRef<() => void>(() => {});
  const responseEndRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Auto-scroll to bottom of Claude's response
  useEffect(() => {
    if (responseEndRef.current) {
      responseEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [claudeResponse, transcript]);

  // Keep toggle recording function ref fresh for IPC callback
  useEffect(() => {
    toggleRecordingRef.current = () => {
      if (isRecording) {
        stopRecording();
      } else {
        startRecording();
      }
    };
  }, [isRecording, stream]);

  // Start recording logic
  const startRecording = async () => {
    try {
      // Clear previous inputs/outputs
      setTranscript('');
      setClaudeResponse('');
      chunksRef.current = [];

      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setStream(audioStream);
      setIsRecording(true);
      setStatus('recording');

      const mediaRecorder = new MediaRecorder(audioStream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const arrayBuffer = await audioBlob.arrayBuffer();
        
        // Hand off to Electron main process
        try {
          await window.electronAPI.processAudio(arrayBuffer);
        } catch (error) {
          console.error('Failed to send audio to main process:', error);
          setStatus('idle');
        }
      };

      mediaRecorder.start();

      // Start counting duration
      setRecordDuration(0);
      timerRef.current = setInterval(() => {
        setRecordDuration((prev) => prev + 1);
      }, 1000);

    } catch (err) {
      console.error('Failed to access microphone:', err);
      setStatus('idle');
      setIsRecording(false);
    }
  };

  // Stop recording logic
  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setStatus('thinking');
  };

  // Clean up timers and audio context on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  // Hook up Electron IPC event listeners
  useEffect(() => {
    const unsubToggle = window.electronAPI.onToggleRecording(() => {
      toggleRecordingRef.current();
    });

    const unsubStatus = window.electronAPI.onStatusUpdate((newStatus: string) => {
      setStatus(newStatus as Status);
    });

    const unsubTranscript = window.electronAPI.onTranscript((text: string) => {
      setTranscript(text);
    });

    const unsubClaude = window.electronAPI.onClaudeResponse((chunk: string) => {
      setStatus('responding');
      setClaudeResponse((prev) => prev + chunk);
    });

    return () => {
      unsubToggle();
      unsubStatus();
      unsubTranscript();
      unsubClaude();
    };
  }, []);

  // Audio Canvas Visualizer Loop
  useEffect(() => {
    if (!isRecording || !stream || !canvasRef.current) return;

    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    
    analyser.fftSize = 256;
    source.connect(analyser);

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return;

    // Adjust canvas dimensions to match resolution
    const resizeCanvas = () => {
      canvas.width = canvas.clientWidth * window.devicePixelRatio;
      canvas.height = canvas.clientHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };
    resizeCanvas();

    let animationId: number;
    
    const draw = () => {
      animationId = requestAnimationFrame(draw);
      analyser.getByteTimeDomainData(dataArray);

      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;

      ctx.clearRect(0, 0, width, height);
      
      // Draw ambient glow
      ctx.shadowBlur = 12;
      ctx.shadowColor = 'rgba(239, 68, 68, 0.5)'; // red glow

      // Draw sound wave line
      ctx.lineWidth = 2.5;
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, 'rgba(239, 68, 68, 0.4)');   // rose red
      gradient.addColorStop(0.5, 'rgba(244, 63, 94, 0.95)'); // solid bright rose
      gradient.addColorStop(1, 'rgba(239, 68, 68, 0.4)');
      ctx.strokeStyle = gradient;

      ctx.beginPath();
      const sliceWidth = width / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        // Scale and center the wave vertically
        const y = (v * height) / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        x += sliceWidth;
      }

      ctx.lineTo(width, height / 2);
      ctx.stroke();
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
      audioContext.close();
    };
  }, [isRecording, stream]);

  // Format record duration as MM:SS
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Reset helper
  const handleReset = () => {
    setStatus('idle');
    setTranscript('');
    setClaudeResponse('');
  };

  // Determine current status configuration (colors, labels)
  const getStatusConfig = () => {
    switch (status) {
      case 'recording':
        return {
          dotClass: 'bg-red-500 animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.7)]',
          label: 'RECORDING',
          borderClass: 'border-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.25)]',
        };
      case 'thinking':
        return {
          dotClass: 'bg-cyan-400 animate-ping shadow-[0_0_10px_rgba(34,211,238,0.7)]',
          label: 'THINKING',
          borderClass: 'border-cyan-500/50 shadow-[0_0_20px_rgba(34,211,238,0.25)]',
        };
      case 'responding':
        return {
          dotClass: 'bg-indigo-400 animate-pulse shadow-[0_0_10px_rgba(129,140,248,0.7)]',
          label: 'STREAMING',
          borderClass: 'border-indigo-500/50 shadow-[0_0_20px_rgba(129,140,248,0.25)]',
        };
      default:
        return {
          dotClass: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]',
          label: 'ASSISTANT',
          borderClass: 'border-slate-800/80 shadow-[0_0_15px_rgba(0,0,0,0.3)]',
        };
    }
  };

  const config = getStatusConfig();

  return (
    <div className="w-screen h-screen flex items-center justify-center p-3 select-none bg-transparent font-sans">
      <div
        className={`w-full h-full flex flex-col rounded-2xl border bg-slate-950/90 text-slate-100 backdrop-blur-xl transition-all duration-300 overflow-hidden ${config.borderClass}`}
      >
        {/* Draggable HUD Header */}
        <div
          className="[webkit-app-region:drag] flex items-center justify-between px-4 py-2.5 border-b border-slate-800/40 bg-slate-900/20"
        >
          <div className="flex items-center space-x-2">
            <span className={`w-2.5 h-2.5 rounded-full transition-all duration-500 ${config.dotClass}`} />
            <span className="text-[11px] font-bold tracking-widest text-slate-400 font-mono">
              {config.label}
            </span>
          </div>
          <div className="[webkit-app-region:no-drag] flex items-center space-x-1.5">
            {(transcript || claudeResponse) && status !== 'thinking' && (
              <button
                onClick={handleReset}
                className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors"
                title="Reset HUD"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8H18" />
                </svg>
              </button>
            )}
            <span className="text-[10px] text-slate-500 font-mono select-none px-1 py-0.5 rounded bg-slate-900/60 border border-slate-800/40">
              Ctrl+Shift+Space
            </span>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 flex flex-col p-4 min-h-0 relative overflow-hidden">
          {status === 'idle' && !transcript && !claudeResponse && (
            <div className="flex-1 flex flex-col items-center justify-center space-y-4">
              <button
                onClick={startRecording}
                className="group relative flex items-center justify-center w-16 h-16 rounded-full bg-slate-900 border border-slate-800 hover:border-emerald-500/50 shadow-lg transition-all duration-300 hover:scale-105"
              >
                {/* Glowing ring under mic */}
                <div className="absolute inset-0 rounded-full bg-emerald-500/0 group-hover:bg-emerald-500/5 blur-md transition-all duration-300" />
                <svg
                  className="w-7 h-7 text-slate-400 group-hover:text-emerald-400 transition-colors"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                  />
                </svg>
              </button>
              <div className="text-center space-y-1">
                <p className="text-xs text-slate-400">Click to start speaking</p>
                <p className="text-[10px] text-slate-500 font-mono">Global shortcut available anywhere</p>
              </div>
            </div>
          )}

          {status === 'recording' && (
            <div className="flex-1 flex flex-col items-center justify-center space-y-4">
              <div className="w-full flex-1 max-h-[80px] flex items-center justify-center">
                <canvas ref={canvasRef} className="w-full h-full max-w-[280px]" />
              </div>
              <div className="flex flex-col items-center space-y-3">
                <span className="text-sm font-mono font-medium text-red-400 animate-pulse">
                  {formatTime(recordDuration)}
                </span>
                <button
                  onClick={stopRecording}
                  className="p-3 rounded-full bg-red-500 hover:bg-red-600 shadow-[0_0_15px_rgba(239,68,68,0.4)] transition-all hover:scale-105"
                  title="Stop recording"
                >
                  <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <rect x="4" y="4" width="12" height="12" rx="2" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {status === 'thinking' && (
            <div className="flex-1 flex flex-col items-center justify-center space-y-3">
              <div className="relative w-12 h-12 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-cyan-500/20" />
                <div className="absolute inset-0 rounded-full border-2 border-t-cyan-400 animate-spin" />
              </div>
              <p className="text-xs text-cyan-400 font-mono animate-pulse">TRANSCRIBING AUDIO...</p>
            </div>
          )}

          {(status === 'responding' || transcript || claudeResponse) && status !== 'thinking' && status !== 'recording' && (
            <div className="flex-1 flex flex-col min-h-0 space-y-3">
              {/* Question bubble */}
              {transcript && (
                <div className="flex justify-end shrink-0">
                  <div className="max-w-[85%] bg-slate-800/60 border border-slate-700/30 px-3 py-1.5 rounded-2xl rounded-tr-none text-xs text-slate-300 italic">
                    "{transcript}"
                  </div>
                </div>
              )}

              {/* Streaming Answer Area */}
              <div className="flex-1 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent text-xs leading-relaxed text-slate-200">
                <div className="flex items-start space-x-2">
                  <div className="w-5 h-5 rounded bg-indigo-600/30 border border-indigo-500/20 flex items-center justify-center shrink-0 mt-0.5">
                    <svg className="w-3.5 h-3.5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </div>
                  <div className="flex-1 whitespace-pre-wrap select-text selection:bg-indigo-500/30">
                    {claudeResponse || (
                      <span className="text-slate-500 italic">Claude is listening...</span>
                    )}
                  </div>
                </div>
                <div ref={responseEndRef} />
              </div>
              
              {/* Floating micro mic button to speak again */}
              {status === 'idle' && (
                <div className="absolute bottom-3 right-3">
                  <button
                    onClick={startRecording}
                    className="p-2 rounded-full bg-slate-900 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-800/80 text-slate-400 hover:text-emerald-400 shadow-md transition-all duration-300"
                    title="Speak again"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;