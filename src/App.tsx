import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { ParticipantRole, VisualEffectsConfig } from './shared/types.ts';
import {
  canParticipantToggleMic,
  generateMeetCode,
  sanitizeRoomCode,
} from './shared/roomLogic.ts';
import { meetSounds } from './utils/meetSounds.ts';
import { useClassroomSocket } from './hooks/useClassroomSocket.ts';
import { MeetLanding } from './components/MeetLanding.tsx';
import { useEffectsStream } from './hooks/useEffectsStream.ts';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';

type AppScreen = 'landing' | 'lobby' | 'room' | 'postcall';

const PreJoinLobby = lazy(() =>
  import('./components/PreJoinLobby.tsx').then((module) => ({ default: module.PreJoinLobby })),
);
const MeetRoom = lazy(() =>
  import('./components/MeetRoom.tsx').then((module) => ({ default: module.MeetRoom })),
);
const PostCallScreen = lazy(() =>
  import('./components/PostCallScreen.tsx').then((module) => ({ default: module.PostCallScreen })),
);
const SettingsModal = lazy(() =>
  import('./components/MeetModals.tsx').then((module) => ({ default: module.SettingsModal })),
);
const VisualEffectsModal = lazy(() =>
  import('./components/VisualEffectsModal.tsx').then((module) => ({ default: module.VisualEffectsModal })),
);

function ScreenLoading() {
  return (
    <div
      role="status"
      className="h-dvh w-screen bg-[#131314] text-[#e3e3e3] flex items-center justify-center"
    >
      <span className="inline-flex items-center gap-3 text-sm text-[#c4c7c5]">
        <span className="w-5 h-5 rounded-full border-2 border-[#a8c7fa]/30 border-t-[#a8c7fa] animate-spin" />
        کلاس در حال آماده‌شدن است…
      </span>
    </div>
  );
}

function getInitialParticipantId(): string {
  // Always assign a unique ID per tab/window so duplicating a tab never collides in the room
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `u-${Date.now().toString(36)}-${rand}`;
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [roomId, setRoomId] = useState<string>('');
  const [roomTitle, setRoomTitle] = useState<string>('کلاس مجازی');
  const [defaultAsHost, setDefaultAsHost] = useState(false);
  const [participantId] = useState<string>(getInitialParticipantId);
  const [userName, setUserName] = useState<string>(() => {
    try {
      return window.localStorage.getItem('kls_user_name') ?? '';
    } catch {
      return '';
    }
  });
  const [userRole, setUserRole] = useState<ParticipantRole>('student');

  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [visualEffects, setVisualEffects] = useState<VisualEffectsConfig>({
    background: 'none',
    filter: 'normal',
    overlay: 'none',
    studioLight: false,
  });
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioInput, setSelectedAudioInput] = useState('');
  const [selectedVideoInput, setSelectedVideoInput] = useState('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [leaveReason, setLeaveReason] = useState<'left' | 'removed' | 'ended'>('left');
  const [endedByName, setEndedByName] = useState<string | undefined>(undefined);

  const toastTimerRef = useRef<number | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioRequestRef = useRef(0);
  const videoRequestRef = useRef(0);
  const pendingMicRef = useRef(false);
  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);

  micOnRef.current = micOn;
  camOnRef.current = camOn;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  const stopMediaStream = useCallback((stream: MediaStream | null) => {
    if (!stream) return;
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }, []);

  const mergeLocalTrack = useCallback((kind: 'audio' | 'video', newTrack: MediaStreamTrack | null, stopPrevious: boolean) => {
    const prevStream = localStreamRef.current;
    const keepTracks: MediaStreamTrack[] = [];
    if (prevStream) {
      for (const t of prevStream.getTracks()) {
        if (t.kind === kind) {
          if (stopPrevious && t !== newTrack) t.stop();
        } else if (t.readyState === 'live') {
          keepTracks.push(t);
        }
      }
    }
    if (newTrack && newTrack.readyState === 'live') {
      keepTracks.push(newTrack);
    }
    const nextStream = keepTracks.length > 0 ? new MediaStream(keepTracks) : null;
    localStreamRef.current = nextStream;
    setLocalStream(nextStream);
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list);
    } catch {
      // ignore
    }
  }, []);

  // Acquire ONLY audio track so turning on mic NEVER stops or restarts the active webcam!
  const acquireAudioTrack = useCallback(
    async (deviceIdOverride?: string): Promise<boolean> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('دسترسی به میکروفون در این مرورگر در دسترس نیست.');
        return false;
      }
      const reqId = ++audioRequestRef.current;
      const targetDevice = deviceIdOverride ?? selectedAudioInput;
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: targetDevice
            ? {
                deviceId: { exact: targetDevice },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
          video: false,
        });
        const newTrack = audioStream.getAudioTracks()[0] ?? null;
        if (reqId !== audioRequestRef.current || !newTrack) {
          stopMediaStream(audioStream);
          return false;
        }
        newTrack.enabled = micOnRef.current;
        mergeLocalTrack('audio', newTrack, true);
        setMediaError(null);
        void refreshDevices();
        return true;
      } catch {
        if (reqId === audioRequestRef.current) {
          showToast('اجازه دسترسی به میکروفون داده نشد؛ دوربین شما بدون تغییر فعال می‌ماند.');
        }
        return false;
      }
    },
    [mergeLocalTrack, refreshDevices, selectedAudioInput, showToast, stopMediaStream],
  );

  // Acquire ONLY video track so turning on/switching cam NEVER stops or restarts the active mic!
  const acquireVideoTrack = useCallback(
    async (opts?: { deviceId?: string; facing?: 'user' | 'environment' }): Promise<boolean> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('دسترسی به دوربین در این مرورگر در دسترس نیست.');
        return false;
      }
      const reqId = ++videoRequestRef.current;
      const targetDevice = opts?.deviceId !== undefined ? opts.deviceId : selectedVideoInput;
      const targetFacing = opts?.facing ?? facingMode;
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: targetDevice
            ? { deviceId: { exact: targetDevice } }
            : { facingMode: { ideal: targetFacing } },
        });
        const newTrack = videoStream.getVideoTracks()[0] ?? null;
        if (reqId !== videoRequestRef.current || !newTrack) {
          stopMediaStream(videoStream);
          return false;
        }
        newTrack.enabled = camOnRef.current;
        mergeLocalTrack('video', newTrack, true);
        setMediaError(null);
        void refreshDevices();
        return true;
      } catch {
        if (reqId === videoRequestRef.current) {
          showToast('اجازه دسترسی به دوربین داده نشد؛ میکروفون شما بدون تغییر فعال می‌ماند.');
        }
        return false;
      }
    },
    [facingMode, mergeLocalTrack, refreshDevices, selectedVideoInput, showToast, stopMediaStream],
  );

  // Clean up streams on unmount
  useEffect(() => {
    return () => {
      audioRequestRef.current += 1;
      videoRequestRef.current += 1;
      stopMediaStream(localStreamRef.current);
      stopMediaStream(screenStreamRef.current);
    };
  }, [stopMediaStream]);

  // Real microphone level analyzer (throttled for smooth Android & desktop performance)
  const socketRefUpdateSpeaking = useRef<(speaking: boolean) => void>(() => {});
  const lastAudioLevelRef = useRef(0);
  useEffect(() => {
    if (!localStream || !micOn) {
      if (lastAudioLevelRef.current !== 0) {
        lastAudioLevelRef.current = 0;
        setAudioLevel(0);
      }
      socketRefUpdateSpeaking.current(false);
      return;
    }
    const audioTracks = localStream.getAudioTracks().filter((t) => t.readyState === 'live');
    if (audioTracks.length === 0) return;

    let timerId = 0;
    let ctx: AudioContext | null = null;
    let lastSpeaking = false;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const audioOnlyStream = new MediaStream(audioTracks);
      const source = ctx.createMediaStreamSource(audioOnlyStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) sum += data[i] ?? 0;
        const avg = sum / data.length / 255;

        // Only push audioLevel React state on the lobby screen (and only if noticeably changed)
        if (screen === 'lobby') {
          const level = Math.min(1, avg * 3.5);
          if (Math.abs(level - lastAudioLevelRef.current) > 0.04) {
            lastAudioLevelRef.current = level;
            setAudioLevel(level);
          }
        }

        const speakingNow = avg > 0.045;
        if (speakingNow !== lastSpeaking) {
          lastSpeaking = speakingNow;
          socketRefUpdateSpeaking.current(speakingNow);
        }
        timerId = window.setTimeout(sample, 100);
      };
      sample();
    } catch {
      // ignore audio context restriction
    }

    return () => {
      if (timerId) window.clearTimeout(timerId);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [localStream, micOn, screen]);

  // تصویر دوربین بعد از اعمال افکت‌های واقعی (محو/پس‌زمینه/فیلتر/انیمیشن)
  const effectsStream = useEffectsStream(localStream, visualEffects, camOn, showToast);

  // ALWAYS preserve live microphone audio tracks even while screen sharing (screenStream has audio: false)!
  const outboundStream = useMemo(() => {
    if (!screenStream) return effectsStream;
    const screenVideoTracks = screenStream.getVideoTracks().filter((t) => t.readyState === 'live');
    const micAudioTracks = localStream?.getAudioTracks().filter((t) => t.readyState === 'live') ?? [];
    const screenAudioTracks = screenStream.getAudioTracks().filter((t) => t.readyState === 'live');
    const combinedAudio = micAudioTracks.length > 0 ? micAudioTracks : screenAudioTracks;
    return new MediaStream([...screenVideoTracks, ...combinedAudio]);
  }, [screenStream, effectsStream, localStream]);

  const socket = useClassroomSocket({
    localStream: outboundStream,
    micAudioStream: localStream,
    screenStream,
    micOn,
    isPresenting: Boolean(screenStream),
    onForceMuted: (byHostName) => {
      setMicOn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      showToast(`میکروفون شما توسط ${byHostName} بسته شد`);
    },
    onMicGranted: (byHostName) => {
      showToast(`${byHostName} به شما اجازه صحبت داد — اکنون می‌توانید میکروفون را باز کنید`);
    },
    onRemovedFromRoom: (reason, byName) => {
      stopMediaStream(localStreamRef.current);
      stopMediaStream(screenStreamRef.current);
      localStreamRef.current = null;
      screenStreamRef.current = null;
      setLocalStream(null);
      setScreenStream(null);
      setLeaveReason(reason);
      setEndedByName(byName);
      setScreen('postcall');
    },
    onToast: showToast,
  });

  useEffect(() => {
    socketRefUpdateSpeaking.current = (speaking: boolean) => {
      if (screen === 'room') {
        socket.updateSelf({ isSpeaking: speaking });
      }
    };
  }, [screen, socket]);

  // URL query parameter routing (?room=xxx & ?autostart=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramRoom = sanitizeRoomCode(params.get('room') ?? '');
    const autostart = params.get('autostart') === '1';

    if (paramRoom) {
      setRoomId(paramRoom);
      if (autostart) {
        const autoName = userName.trim() || 'استاد کلاس';
        setUserName(autoName);
        setUserRole('host');
        setScreen('room');
        socket.connectAndJoin({
          roomId: paramRoom,
          participantId,
          name: autoName,
          role: 'host',
          micOn: false,
          camOn: false,
          title: 'کلاس مجازی',
        });
      } else {
        setScreen('lobby');
      }
    } else if (autostart) {
      const code = generateMeetCode();
      const autoName = userName.trim() || 'استاد کلاس';
      setRoomId(code);
      setUserName(autoName);
      setUserRole('host');
      setScreen('room');
      socket.connectAndJoin({
        roomId: code,
        participantId,
        name: autoName,
        role: 'host',
        micOn: false,
        camOn: false,
        title: 'کلاس مجازی',
      });
    }
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enterLobby = (nextRoomId: string, options: { asHost: boolean; title?: string }) => {
    setRoomId(nextRoomId);
    setDefaultAsHost(options.asHost);
    if (options.title) setRoomTitle(options.title);
    const url = new URL(window.location.href);
    url.searchParams.set('room', nextRoomId);
    window.history.replaceState({}, '', url.toString());
    setScreen('lobby');
  };

  useEffect(() => {
    if (screen !== 'room' || !socket.room || pendingMicRef.current) return;
    const me = socket.room.participants.find((p) => p.id === participantId);
    // Only auto-mute if the server explicitly forbids this participant from speaking right now
    if (me && !canParticipantToggleMic(socket.room, me) && micOnRef.current) {
      micOnRef.current = false;
      setMicOn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
  }, [screen, socket.room, participantId]);

  const handleToggleMic = async () => {
    const next = !micOnRef.current;
    if (next && screen === 'room' && socket.room) {
      const me = socket.room.participants.find((p) => p.id === participantId);
      if (me && !canParticipantToggleMic(socket.room, me)) {
        meetSounds.play('micOff');
        showToast('ابتدا دست خود را بلند کنید تا استاد اجازه صحبت بدهد.');
        return;
      }
    }
    meetSounds.play(next ? 'micOn' : 'micOff');
    pendingMicRef.current = true;
    micOnRef.current = next;
    setMicOn(next);

    try {
      const existingAudio = localStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live');
      if (next && !existingAudio) {
        const ok = await acquireAudioTrack();
        if (!ok) {
          micOnRef.current = false;
          setMicOn(false);
          return;
        }
      } else if (existingAudio) {
        existingAudio.enabled = next;
      }

      if (screen === 'room') {
        socket.updateSelf({ micOn: next, isSpeaking: next ? undefined : false });
      }
    } finally {
      window.setTimeout(() => {
        pendingMicRef.current = false;
      }, 600);
    }
  };

  const handleToggleCam = async () => {
    const next = !camOnRef.current;
    camOnRef.current = next;
    setCamOn(next);

    const existingVideo = localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live');
    if (next && !existingVideo) {
      const ok = await acquireVideoTrack();
      if (!ok) {
        camOnRef.current = false;
        setCamOn(false);
        return;
      }
    } else if (existingVideo) {
      existingVideo.enabled = next;
    }

    if (screen === 'room') {
      socket.updateSelf({ camOn: next });
    }
  };

  const handleSwitchCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    setSelectedVideoInput('');
    if (camOnRef.current) {
      await acquireVideoTrack({ deviceId: '', facing: nextFacing });
    }
  };

  const handleToggleHand = () => {
    const me = socket.room?.participants.find((p) => p.id === participantId);
    const next = !(me?.handRaised ?? false);
    if (next) meetSounds.play('handRaise');
    socket.updateSelf({ handRaised: next });
  };

  const handleToggleScreenShare = async () => {
    if (screenStreamRef.current) {
      stopMediaStream(screenStreamRef.current);
      screenStreamRef.current = null;
      setScreenStream(null);
      socket.updateSelf({ isPresenting: false });
      return;
    }

    if (socket.room && !socket.room.settings.allowScreenShare && userRole !== 'host') {
      showToast('اشتراک صفحه نمایش توسط میزبان محدود شده است.');
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast('اشتراک صفحه در این مرورگر پشتیبانی نمی‌شود.');
      return;
    }

    try {
      let display: MediaStream;
      try {
        display = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'AbortError') {
          throw err;
        }
        display = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
      }
      screenStreamRef.current = display;
      setScreenStream(display);
      meetSounds.play('present');
      socket.updateSelf({ isPresenting: true });

      const videoTrack = display.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          screenStreamRef.current = null;
          setScreenStream(null);
          socket.updateSelf({ isPresenting: false });
        };
      }
    } catch {
      showToast('اشتراک صفحه لغو شد.');
    }
  };

  const handleJoinRoom = async ({
    name,
    role,
    presentImmediately,
  }: {
    name: string;
    role: ParticipantRole;
    presentImmediately: boolean;
  }) => {
    setUserName(name);
    setUserRole(role);
    try {
      window.localStorage.setItem('kls_user_name', name);
    } catch {
      // ignore
    }
    const joinMicOn = role === 'host' ? micOn : false;
    if (role === 'student' && micOn) {
      setMicOn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    meetSounds.play('join');
    setScreen('room');
    socket.connectAndJoin({
      roomId,
      participantId,
      name,
      role,
      micOn: joinMicOn,
      camOn,
      title: roomTitle,
    });
    if (presentImmediately) {
      window.setTimeout(() => {
        void handleToggleScreenShare();
      }, 250);
    }
  };

  const handleLeaveCall = () => {
    meetSounds.play('leave');
    socket.leaveRoom();
    stopMediaStream(localStreamRef.current);
    stopMediaStream(screenStreamRef.current);
    localStreamRef.current = null;
    screenStreamRef.current = null;
    setLocalStream(null);
    setScreenStream(null);
    setLeaveReason('left');
    setEndedByName(undefined);
    setScreen('postcall');
  };

  const handleEndMeetingForAll = () => {
    meetSounds.play('leave');
    socket.endMeetingForAll();
    socket.leaveRoom();
    stopMediaStream(localStreamRef.current);
    stopMediaStream(screenStreamRef.current);
    localStreamRef.current = null;
    screenStreamRef.current = null;
    setLocalStream(null);
    setScreenStream(null);
    setLeaveReason('ended');
    setEndedByName(userName);
    setScreen('postcall');
  };

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<ScreenLoading />}>
      {screen === 'landing' && (
        <MeetLanding
          initialRoomCode={roomId}
          onEnterLobby={enterLobby}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {screen === 'lobby' && (
        <PreJoinLobby
          roomId={roomId}
          initialTitle={roomTitle}
          defaultAsHost={defaultAsHost}
          defaultName={userName}
          micOn={micOn}
          camOn={camOn}
          visualEffects={visualEffects}
          localStream={effectsStream}
          mediaError={mediaError}
          audioLevel={audioLevel}
          onToggleMic={() => void handleToggleMic()}
          onToggleCam={() => void handleToggleCam()}
          onOpenEffects={() => setEffectsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onBackHome={() => {
            stopMediaStream(localStreamRef.current);
            localStreamRef.current = null;
            setLocalStream(null);
            setScreen('landing');
          }}
          onJoin={(payload) => void handleJoinRoom(payload)}
        />
      )}

      {screen === 'room' && (
        <MeetRoom
          room={
            socket.room ?? {
              roomId,
              title: roomTitle,
              participants: [
                {
                  id: participantId,
                  name: userName || 'شما',
                  role: userRole,
                  micOn: userRole === 'host' ? micOn : false,
                  canSpeak: userRole === 'host',
                  camOn,
                  handRaised: false,
                  handRaisedAt: null,
                  isPresenting: false,
                  isSpeaking: false,
                  avatarColor: '#1a73e8',
                  joinedAt: Date.now(),
                },
              ],
              chatMessages: [],
              polls: [],
              questions: [],
              whiteboardStrokes: [],
              whiteboardActive: false,
              whiteboardPage: 0,
              whiteboardPageCount: 1,
              whiteboardTemplate: 'dots',
              whiteboardAllowStudents: false,
              settings: {
                allowChat: true,
                allowScreenShare: true,
                allowMicToggle: false,
                isLocked: false,
                hostName: userRole === 'host' ? userName : '',
              },
              createdAt: Date.now(),
            }
          }
          localParticipantId={participantId}
          localStream={effectsStream}
          screenStream={screenStream}
          remoteStreams={socket.remoteStreams}
          remoteScreenFrames={socket.remoteScreenFrames}
          relayAudioBlocked={socket.relayAudioBlocked}
          onUnlockRelayAudio={socket.unlockRelayAudio}
          reactions={socket.reactions}
          laserCursors={socket.laserCursors}
          visualEffects={visualEffects}
          toastMessage={toastMessage ?? socket.errorMessage}
          onChangeVisualEffects={setVisualEffects}
          onToggleMic={() => void handleToggleMic()}
          onToggleCam={() => void handleToggleCam()}
          onSwitchCamera={() => void handleSwitchCamera()}
          onToggleHand={handleToggleHand}
          onToggleScreenShare={() => void handleToggleScreenShare()}
          onSendReaction={socket.sendReaction}
          onSendChat={socket.sendChat}
          onPinChat={socket.pinChat}
          onMuteAll={socket.muteAll}
          onGrantMic={socket.grantMic}
          onRevokeMic={socket.revokeMic}
          onMuteParticipant={socket.muteParticipant}
          onLowerHand={socket.lowerHand}
          onLowerAllHands={socket.lowerAllHands}
          onRemoveParticipant={socket.removeParticipant}
          onUpdateSettings={socket.updateSettings}
          onCreatePoll={socket.createPoll}
          onVotePoll={socket.votePoll}
          onClosePoll={socket.closePoll}
          onAskQuestion={socket.askQuestion}
          onUpvoteQuestion={socket.upvoteQuestion}
          onToggleQuestionAnswered={socket.toggleQuestionAnswered}
          onToggleWhiteboard={socket.toggleWhiteboard}
          onAddWhiteboardStroke={socket.sendWhiteboardStroke}
          onRemoveWhiteboardStroke={socket.removeWhiteboardStroke}
          onClearWhiteboard={socket.clearWhiteboard}
          onChangeWhiteboardPage={socket.changeWhiteboardPage}
          onChangeWhiteboardTemplate={socket.setWhiteboardTemplate}
          onToggleWhiteboardAllowStudents={socket.setWhiteboardPermission}
          onSendWhiteboardLaser={socket.sendWhiteboardLaser}
          onOpenEffects={() => setEffectsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onLeaveCall={handleLeaveCall}
          onEndMeetingForAll={handleEndMeetingForAll}
        />
      )}

      {screen === 'postcall' && (
        <PostCallScreen
          roomId={roomId}
          leaveReason={leaveReason}
          endedByName={endedByName}
          onRejoin={() => setScreen('lobby')}
          onReturnHome={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.toString());
            setRoomId('');
            setScreen('landing');
          }}
        />
      )}
      </Suspense>

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            devices={devices}
            selectedAudioInput={selectedAudioInput}
            selectedVideoInput={selectedVideoInput}
            bgEffect={visualEffects.background}
            onSelectAudioInput={(id) => {
              setSelectedAudioInput(id);
              if (micOnRef.current) void acquireAudioTrack(id);
            }}
            onSelectVideoInput={(id) => {
              setSelectedVideoInput(id);
              if (camOnRef.current) void acquireVideoTrack({ deviceId: id });
            }}
            onChangeBgEffect={(background) =>
              setVisualEffects((prev) => ({ ...prev, background }))
            }
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}

      {effectsOpen && (
        <Suspense fallback={null}>
          <VisualEffectsModal
            open={effectsOpen}
            effects={visualEffects}
            userName={userName || 'شما'}
            localStream={effectsStream}
            camOn={camOn}
            onChangeEffects={setVisualEffects}
            onClose={() => setEffectsOpen(false)}
          />
        </Suspense>
      )}
      <OfflineIndicator />
    </MotionConfig>
  );
}
