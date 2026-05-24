'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  LiveKitRoom, 
  GridLayout, 
  ParticipantTile, 
  useTracks, 
  useLocalParticipant,
  RoomAudioRenderer
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Mic, MicOff, Video, VideoOff, FileText, PhoneOff, Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { sendTranscript } from '@/app/actions/sendTranscript';
import '@livekit/components-styles';

interface PageProps {
  params: Promise<{ roomName: string }>;
  searchParams: Promise<{ token?: string; email?: string }>;
}

export default function CallRoomScreen({ params, searchParams }: PageProps) {
  const resolvedParams = React.use(params);
  const resolvedSearchParams = React.use(searchParams);
  const roomName = resolvedParams.roomName;
  const token = resolvedSearchParams.token || '';
  const email = resolvedSearchParams.email || '';

  const router = useRouter();

  const [showNotes, setShowNotes] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [emailStatus, setEmailStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [emailMessage, setEmailMessage] = useState('');

  // 1. Session and token validation
  useEffect(() => {
    if (!token) {
      alert('Access token is missing. Routing back to dashboard.');
      router.push('/dashboard');
    }
  }, [token, router]);

  // 2. Poll the Database Live notes endpoint every 4 seconds when the panel is open
  useEffect(() => {
    if (!showNotes || !roomName) return;

    const fetchLiveNotes = async () => {
      try {
        const res = await fetch(`/api/notes?roomName=${encodeURIComponent(roomName)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.transcript !== undefined && data.transcript !== null) {
            setTranscript(String(data.transcript));
          }
        }
      } catch (err) {
        console.error('Error fetching live notes:', err);
      }
    };

    fetchLiveNotes();
    const interval = setInterval(fetchLiveNotes, 4000);
    return () => clearInterval(interval);
  }, [showNotes, roomName]);

  const handleEmailTranscript = async () => {
    if (!roomName || !email) return;

    setEmailStatus('sending');
    try {
      const result = await sendTranscript(roomName, email);
      if (result.success) {
        setEmailStatus('success');
        setEmailMessage(result.message);
      } else {
        setEmailStatus('error');
        setEmailMessage(result.message);
      }
    } catch (err: any) {
      setEmailStatus('error');
      setEmailMessage(err.message || 'SMTP client dispatch failed.');
    }

    // Return to idle state after 5 seconds
    setTimeout(() => {
      setEmailStatus('idle');
    }, 5000);
  };

  const livekitWsUrl = process.env.NEXT_PUBLIC_LIVEKIT_WS_URL || 'ws://localhost:7880';

  return (
    <div className="relative h-screen w-screen bg-black overflow-hidden flex flex-row font-sans select-none">
      
      {/* 1. Core LiveKit Connection & Streaming Viewport */}
      <div className="flex-1 h-full relative flex flex-col justify-center items-center">
        {token ? (
          <LiveKitRoom
            video={true}
            audio={true}
            token={token}
            serverUrl={livekitWsUrl}
            data-lk-theme="default"
            className="w-full h-full"
          >
            {/* Custom high-performance minimalist WebRTC video canvas */}
            <SimpleVideoGrid />

            {/* Custom interactive audio engine renderer */}
            <RoomAudioRenderer />

            {/* Custom Floating bottom Action Dock */}
            <CustomFloatingDock 
              showNotes={showNotes} 
              setShowNotes={setShowNotes} 
              onDisconnect={() => router.push('/dashboard')}
            />
          </LiveKitRoom>
        ) : (
          <div className="flex flex-col items-center gap-4 text-center">
            <span className="h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-mono text-neutral-500">Connecting to channel pipeline...</p>
          </div>
        )}
      </div>

      {/* 2. Slide-out Glassmorphic Script-Note transparent Panel */}
      <div className={`h-full border-l border-neutral-900/80 bg-neutral-950/65 backdrop-blur-2xl transition-all duration-300 flex flex-col justify-between overflow-hidden shadow-2xl z-30 ${
        showNotes ? 'w-80 md:w-96 p-6 opacity-100' : 'w-0 p-0 opacity-0 pointer-events-none'
      }`}>
        <div className="flex flex-col h-full justify-between gap-6">
          
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="h-4 w-4 text-blue-500 animate-pulse" />
              <h3 className="text-xs font-mono tracking-widest text-neutral-400 uppercase">Live Script-Notes</h3>
            </div>

            {/* Live streaming transcription text board */}
            <div className="flex-1 bg-black/80 border border-neutral-900 rounded-2xl p-4 overflow-y-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-neutral-300 shadow-inner selection:bg-blue-500/20">
              {String(transcript).trim() ? (
                transcript
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-4">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-ping mb-2" />
                  <p className="text-[10px] text-neutral-600 leading-normal max-w-xs">
                    Listening for conversations... Server Whisper AI will stream text live here as you speak.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Call to action: Send SMTP summaries */}
          <div className="pt-2 border-t border-neutral-900 flex flex-col gap-2.5">
            {emailStatus === 'success' && (
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl px-4 py-3 text-xs leading-normal">
                <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                <span>Summary dispatched to your inbox!</span>
              </div>
            )}

            {emailStatus === 'error' && (
              <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl px-4 py-3 text-xs leading-normal">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span className="truncate">{emailMessage || 'Failed to send note.'}</span>
              </div>
            )}

            <button
              onClick={handleEmailTranscript}
              disabled={emailStatus === 'sending' || !String(transcript).trim()}
              className="w-full bg-white hover:bg-neutral-200 text-black disabled:bg-neutral-800 disabled:text-neutral-600 text-xs font-bold uppercase tracking-wider py-4 rounded-xl transition duration-150 active:scale-[0.99] cursor-pointer shadow-lg shadow-white/5 flex items-center justify-center gap-2"
            >
              {emailStatus === 'sending' ? (
                <>
                  <span className="h-3.5 w-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  <span>Mailing via Postal...</span>
                </>
              ) : (
                <>
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email Complete Note</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}

// Sub-component: Streamlined Grid rendering camera feeds
function SimpleVideoGrid() {
  const tracks = useTracks([
    { source: Track.Source.Camera, withPlaceholder: true },
    { source: Track.Source.ScreenShare, withPlaceholder: false }
  ]);
  
  return (
    <div className="w-full h-full p-6 flex items-center justify-center bg-black/95">
      <GridLayout tracks={tracks} className="w-full h-full max-w-6xl max-h-[85vh]">
        <ParticipantTile />
      </GridLayout>
    </div>
  );
}

// Sub-component: Bottom interactive dock
interface DockProps {
  showNotes: boolean;
  setShowNotes: (val: boolean) => void;
  onDisconnect: () => void;
}

function CustomFloatingDock({ showNotes, setShowNotes, onDisconnect }: DockProps) {
  const { localParticipant, isCameraEnabled, isMicrophoneEnabled } = useLocalParticipant();

  const toggleCamera = async () => {
    if (!localParticipant) return;
    await localParticipant.setCameraEnabled(!isCameraEnabled);
  };

  const toggleMic = async () => {
    if (!localParticipant) return;
    await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
  };

  return (
    <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 bg-neutral-900/90 border border-neutral-800/80 backdrop-blur-md px-6 py-4 rounded-3xl flex items-center gap-5 shadow-2xl z-40">
      
      {/* Microphone toggle */}
      <button 
        onClick={toggleMic}
        className={`p-3.5 rounded-2xl border transition duration-200 cursor-pointer ${
          isMicrophoneEnabled 
            ? 'bg-neutral-950 text-blue-500 border-blue-500/30 hover:border-blue-500/60 shadow-lg shadow-blue-500/5' 
            : 'bg-rose-500/10 text-rose-500 border-rose-500/20 hover:border-rose-500/40'
        }`}
        title={isMicrophoneEnabled ? "Mute Microphone" : "Unmute Microphone"}
      >
        {isMicrophoneEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
      </button>

      {/* Camera toggle */}
      <button 
        onClick={toggleCamera}
        className={`p-3.5 rounded-2xl border transition duration-200 cursor-pointer ${
          isCameraEnabled 
            ? 'bg-neutral-950 text-blue-500 border-blue-500/30 hover:border-blue-500/60 shadow-lg shadow-blue-500/5' 
            : 'bg-rose-500/10 text-rose-500 border-rose-500/20 hover:border-rose-500/40'
        }`}
        title={isCameraEnabled ? "Stop Camera" : "Start Camera"}
      >
        {isCameraEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
      </button>

      {/* Vertical spacer divider */}
      <div className="w-[1px] h-6 bg-neutral-800" />

      {/* Script-Note toggle switch */}
      <button 
        onClick={() => setShowNotes(!showNotes)} 
        className={`px-5 py-3 rounded-2xl text-[10px] font-mono border tracking-widest uppercase transition duration-200 cursor-pointer ${
          showNotes 
            ? 'bg-blue-600 text-white border-blue-500 hover:bg-blue-500 shadow-lg shadow-blue-500/25' 
            : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:border-neutral-700 hover:text-white'
        }`}
      >
        {showNotes ? '• Notes Open' : 'Script-Note'}
      </button>
      
      {/* End call red trigger */}
      <button 
        onClick={onDisconnect}
        className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] tracking-widest uppercase px-5 py-3 rounded-2xl transition duration-150 active:scale-[0.99] cursor-pointer shadow-lg shadow-rose-600/25 border border-rose-500/30"
      >
        <div className="flex items-center gap-1.5">
          <PhoneOff className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Disconnect</span>
        </div>
      </button>

    </div>
  );
}
