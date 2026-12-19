import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  ClassroomPoll,
  FloatingReaction,
  Participant,
  ParticipantRole,
  QuestionItem,
  RoomSettings,
  RoomSnapshot,
  WhiteboardLaserCursor,
  WhiteboardStroke,
  WhiteboardTemplate,
} from '../shared/types.ts';
import { meetSounds } from '../utils/meetSounds.ts';
import { apiUrl, wsUrl } from '../utils/backend.ts';
import {
  createAudioRelayPlayer,
  startAudioRelaySender,
  startScreenRelaySender,
  type AudioRelayPlayer,
  type RelayHandle,
} from '../utils/mediaRelay.ts';

export interface RelayedScreenFrame {
  dataUrl: string;
  width: number;
  height: number;
  ts: number;
}

interface JoinPayload {
  roomId: string;
  participantId: string;
  name: string;
  role: ParticipantRole;
  micOn: boolean;
  camOn: boolean;
  title?: string;
}

interface UseClassroomSocketOptions {
  localStream: MediaStream | null;
  micAudioStream?: MediaStream | null;
  screenStream?: MediaStream | null;
  micOn?: boolean;
  isPresenting?: boolean;
  onForceMuted?: (byHostName: string) => void;
  onMicGranted?: (byHostName: string) => void;
  onRemovedFromRoom?: (reason: 'removed' | 'ended', byName?: string) => void;
  onToast?: (msg: string) => void;
}

// پیش‌فرض STUN معتبر برای اتصال پایدار صدا و تصویر روی موبایل و وای‌فای. تنظیم واقعی (STUN/TURN) از سرور گرفته می‌شود.
const DEFAULT_RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        'stun:stun.cloudflare.com:3478',
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun3.l.google.com:19302',
      ],
    },
  ],
};
const usePollingTransport = import.meta.env.VITE_REALTIME_TRANSPORT === 'polling';

async function fetchRtcConfig(): Promise<RTCConfiguration> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    const res = await fetch(apiUrl('/api/ice'), { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return DEFAULT_RTC_CONFIG;
    const data = (await res.json()) as { iceServers?: RTCIceServer[] };
    return data.iceServers?.length ? { iceServers: data.iceServers } : DEFAULT_RTC_CONFIG;
  } catch {
    return DEFAULT_RTC_CONFIG;
  }
}

export function useClassroomSocket(options: UseClassroomSocketOptions) {
  const {
    localStream,
    micAudioStream = null,
    screenStream = null,
    micOn = false,
    isPresenting = false,
    onForceMuted,
    onMicGranted,
    onRemovedFromRoom,
    onToast,
  } = options;

  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [laserCursors, setLaserCursors] = useState<Record<string, WhiteboardLaserCursor>>({});
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteScreenFrames, setRemoteScreenFrames] = useState<Record<string, RelayedScreenFrame>>({});
  const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});
  const [relayAudioBlocked, setRelayAudioBlocked] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const rtcConfigRef = useRef<RTCConfiguration>(DEFAULT_RTC_CONFIG);
  const joinPayloadRef = useRef<JoinPayload | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pollingTimerRef = useRef<number | null>(null);
  const pollingCursorRef = useRef(0);
  const pollingSendQueueRef = useRef(Promise.resolve());
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const peerJoinedAtRef = useRef<Map<string, number>>(new Map());
  const peerStatesRef = useRef<Map<string, RTCPeerConnectionState>>(new Map());
  const disconnectTimersRef = useRef<Map<string, number>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const lastVideoPresentingRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(localStream);
  const micAudioStreamRef = useRef<MediaStream | null>(micAudioStream);
  const screenStreamRef = useRef<MediaStream | null>(screenStream);
  const micOnRef = useRef(micOn);
  const isPresentingRef = useRef(isPresenting);
  const roomRef = useRef<RoomSnapshot | null>(null);
  const audioRelaySenderRef = useRef<{ trackId: string; handle: RelayHandle } | null>(null);
  const screenRelaySenderRef = useRef<{ trackId: string; handle: RelayHandle } | null>(null);
  const audioRelayPlayerRef = useRef<AudioRelayPlayer | null>(null);
  const callbacksRef = useRef({ onForceMuted, onMicGranted, onRemovedFromRoom, onToast });

  roomRef.current = room;
  micAudioStreamRef.current = micAudioStream;
  screenStreamRef.current = screenStream;
  micOnRef.current = micOn;
  isPresentingRef.current = isPresenting;

  useEffect(() => {
    callbacksRef.current = { onForceMuted, onMicGranted, onRemovedFromRoom, onToast };
  }, [onForceMuted, onMicGranted, onRemovedFromRoom, onToast]);

  useEffect(() => {
    audioRelayPlayerRef.current = createAudioRelayPlayer(() => {
      setRelayAudioBlocked(true);
    });
    return () => {
      audioRelaySenderRef.current?.handle.stop();
      audioRelaySenderRef.current = null;
      screenRelaySenderRef.current?.handle.stop();
      screenRelaySenderRef.current = null;
      audioRelayPlayerRef.current?.destroy();
      audioRelayPlayerRef.current = null;
    };
  }, []);

  const unlockRelayAudio = useCallback(() => {
    void audioRelayPlayerRef.current?.unlock().then((ok) => {
      if (ok) setRelayAudioBlocked(false);
    });
  }, []);

  const sendRaw = useCallback((payload: unknown) => {
    if (usePollingTransport) {
      const session = joinPayloadRef.current;
      if (!session) return;
      pollingSendQueueRef.current = pollingSendQueueRef.current
        .then(async () => {
          const response = await fetch(apiUrl('/api/realtime'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roomId: session.roomId,
              participantId: session.participantId,
              message: payload,
            }),
          });
          if (response.ok) return;
          const result = (await response.json().catch(() => ({}))) as { error?: string };
          const message = result.error || 'ارسال پیام به کلاس انجام نشد.';
          setErrorMessage(message);
          callbacksRef.current.onToast?.(message);
        })
        .catch(() => {
          setConnected(false);
        });
      return;
    }

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const cleanupPeerConnection = useCallback((peerId: string) => {
    const discTimer = disconnectTimersRef.current.get(peerId);
    if (discTimer) {
      window.clearTimeout(discTimer);
      disconnectTimersRef.current.delete(peerId);
    }
    const pc = peerConnectionsRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      peerConnectionsRef.current.delete(peerId);
    }
    makingOfferRef.current.delete(peerId);
    pendingIceRef.current.delete(peerId);
    peerJoinedAtRef.current.delete(peerId);
    peerStatesRef.current.delete(peerId);
    remoteStreamsRef.current.delete(peerId);
    audioRelayPlayerRef.current?.clearPeer(peerId);
    setPeerStates((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
    setRemoteScreenFrames((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
    setRemoteStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const cleanupAllPeers = useCallback(() => {
    for (const peerId of Array.from(peerConnectionsRef.current.keys())) {
      cleanupPeerConnection(peerId);
    }
  }, [cleanupPeerConnection]);

  const flushPendingIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerId);
    if (!queued || queued.length === 0 || !pc.remoteDescription) return;
    pendingIceRef.current.delete(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore invalid/stale candidate
      }
    }
  }, []);

  const sendNegotiationOffer = useCallback(
    async (peerId: string, pc: RTCPeerConnection, iceRestart = false) => {
      if (makingOfferRef.current.get(peerId) || pc.signalingState !== 'stable') return;
      try {
        makingOfferRef.current.set(peerId, true);
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        sendRaw({
          type: 'webrtc:signal',
          targetId: peerId,
          signalType: 'offer',
          payload: pc.localDescription ?? offer,
        });
      } catch {
        // ignore negotiation failure in restricted environments
      } finally {
        makingOfferRef.current.set(peerId, false);
      }
    },
    [sendRaw],
  );

  const findSenderByKind = useCallback(
    (pc: RTCPeerConnection, kind: 'audio' | 'video'): RTCRtpSender | undefined => {
      const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
      for (const tr of transceivers) {
        if (tr.receiver?.track?.kind === kind || tr.sender?.track?.kind === kind) {
          return tr.sender;
        }
      }
      return pc.getSenders().find((s) => s.track?.kind === kind);
    },
    [],
  );

  const ensurePeerConnection = useCallback(
    (peerId: string, isOfferer = false): RTCPeerConnection | null => {
      if (typeof RTCPeerConnection === 'undefined') return null;
      const existing = peerConnectionsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(rtcConfigRef.current);
      peerConnectionsRef.current.set(peerId, pc);

      const currentStream = localStreamRef.current;
      const audioTrack = currentStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
      const videoTrack = currentStream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;

      // Always create sendrecv audio & video transceivers up front on offerer so turning mic/cam ON later
      // only requires instant replaceTrack() with ZERO SDP renegotiation or glare!
      // On answerer, attach local tracks AFTER setRemoteDescription(offer) so m-lines stay 1:1 aligned.
      if (isOfferer && typeof pc.addTransceiver === 'function') {
        const audioTr = pc.addTransceiver('audio', { direction: 'sendrecv' });
        const videoTr = pc.addTransceiver('video', { direction: 'sendrecv' });
        if (audioTrack) void audioTr.sender.replaceTrack(audioTrack).catch(() => {});
        if (videoTrack) void videoTr.sender.replaceTrack(videoTrack).catch(() => {});
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendRaw({
            type: 'webrtc:signal',
            targetId: peerId,
            signalType: 'ice',
            payload: event.candidate.toJSON(),
          });
        }
      };

      const syncRemoteTrack = (incomingTrack: MediaStreamTrack) => {
        let composite = remoteStreamsRef.current.get(peerId);
        if (!composite) {
          composite = new MediaStream();
        }
        const keep = composite
          .getTracks()
          .filter((t) => t.readyState === 'live' && t.kind !== incomingTrack.kind);
        if (incomingTrack.readyState === 'live') {
          keep.push(incomingTrack);
        }
        const syncedStream = new MediaStream(keep);
        remoteStreamsRef.current.set(peerId, syncedStream);
        setRemoteStreams((prev) => ({ ...prev, [peerId]: syncedStream }));
      };

      // Persistent composite MediaStream per peer so adding/updating an audio track NEVER clears the video track
      // and vice versa!
      pc.ontrack = (event) => {
        const incomingTrack = event.track;
        syncRemoteTrack(incomingTrack);
        incomingTrack.onunmute = () => syncRemoteTrack(incomingTrack);
        incomingTrack.onended = () => {
          const composite = remoteStreamsRef.current.get(peerId);
          if (!composite) return;
          const remaining = composite
            .getTracks()
            .filter((t) => t.readyState === 'live' && t.id !== incomingTrack.id);
          const next = new MediaStream(remaining);
          remoteStreamsRef.current.set(peerId, next);
          setRemoteStreams((prev) => ({ ...prev, [peerId]: next }));
        };
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        const oldTimer = disconnectTimersRef.current.get(peerId);
        if (state === 'connected' || state === 'completed') {
          if (oldTimer) {
            window.clearTimeout(oldTimer);
            disconnectTimersRef.current.delete(peerId);
          }
          peerStatesRef.current.set(peerId, 'connected');
          setPeerStates((prev) => (prev[peerId] === 'connected' ? prev : { ...prev, [peerId]: 'connected' }));
          setRemoteScreenFrames((prev) => {
            if (!(peerId in prev)) return prev;
            const next = { ...prev };
            delete next[peerId];
            return next;
          });
          return;
        }
        if (state === 'failed') {
          if (oldTimer) {
            window.clearTimeout(oldTimer);
            disconnectTimersRef.current.delete(peerId);
          }
          peerStatesRef.current.set(peerId, 'failed');
          setPeerStates((prev) => ({ ...prev, [peerId]: 'failed' }));
          const localId = joinPayloadRef.current?.participantId;
          if (localId && localId < peerId) {
            void sendNegotiationOffer(peerId, pc, true);
          }
          return;
        }
        if (state === 'disconnected' && !oldTimer) {
          const timer = window.setTimeout(() => {
            disconnectTimersRef.current.delete(peerId);
            if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
              const localId = joinPayloadRef.current?.participantId;
              if (localId && localId < peerId) {
                void sendNegotiationOffer(peerId, pc, true);
              }
            }
          }, 3500);
          disconnectTimersRef.current.set(peerId, timer);
        }
      };

      pc.onconnectionstatechange = () => {
        const cState = pc.connectionState;
        peerStatesRef.current.set(peerId, cState);
        setPeerStates((prev) => (prev[peerId] === cState ? prev : { ...prev, [peerId]: cState }));
        if (cState === 'connected') {
          setRemoteScreenFrames((prev) => {
            if (!(peerId in prev)) return prev;
            const next = { ...prev };
            delete next[peerId];
            return next;
          });
        }
        if (cState === 'closed') {
          cleanupPeerConnection(peerId);
        }
      };

      peerJoinedAtRef.current.set(peerId, Date.now());
      peerStatesRef.current.set(peerId, pc.connectionState);
      return pc;
    },
    [cleanupPeerConnection, sendNegotiationOffer, sendRaw],
  );

  // Sync local audio/video tracks cleanly: use replaceTrack on pre-allocated transceivers so mic & cam
  // NEVER block or disrupt each other, and force renegotiation when switching screen share or upgrading direction!
  useEffect(() => {
    localStreamRef.current = localStream;
    const liveAudio = localStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
    const liveVideo = localStream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
    const presentingChanged = lastVideoPresentingRef.current !== isPresenting;
    lastVideoPresentingRef.current = isPresenting;

    if (liveVideo && 'contentHint' in liveVideo) {
      try {
        liveVideo.contentHint = isPresenting ? 'detail' : 'motion';
      } catch {
        // ignore unsupported hint
      }
    }

    for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
      let needsNegotiation = false;

      const audioSender = findSenderByKind(pc, 'audio');
      if (audioSender) {
        if (audioSender.track !== liveAudio) {
          void audioSender.replaceTrack(liveAudio).catch(() => {
            if (liveAudio && pc.signalingState === 'stable') {
              void sendNegotiationOffer(peerId, pc);
            }
          });
        }
        const tr = pc.getTransceivers?.().find((t) => t.sender === audioSender);
        if (liveAudio && tr && (tr.direction === 'recvonly' || tr.direction === 'inactive')) {
          tr.direction = 'sendrecv';
          needsNegotiation = true;
        }
      } else if (liveAudio && localStream) {
        pc.addTrack(liveAudio, localStream);
        needsNegotiation = true;
      }

      const videoSender = findSenderByKind(pc, 'video');
      if (videoSender) {
        const hadNullTrack = videoSender.track === null;
        if (videoSender.track !== liveVideo) {
          void videoSender
            .replaceTrack(liveVideo)
            .then(() => {
              if (isPresenting && liveVideo && typeof videoSender.getParameters === 'function') {
                try {
                  const params = videoSender.getParameters();
                  if (params.encodings && params.encodings.length > 0) {
                    params.encodings[0].maxBitrate = 1_800_000;
                    void videoSender.setParameters(params).catch(() => {});
                  }
                } catch {
                  // ignore
                }
              }
            })
            .catch(() => {
              if (liveVideo && pc.signalingState === 'stable') {
                void sendNegotiationOffer(peerId, pc);
              }
            });
        }
        const tr = pc.getTransceivers?.().find((t) => t.sender === videoSender);
        if (liveVideo && tr && (tr.direction === 'recvonly' || tr.direction === 'inactive')) {
          tr.direction = 'sendrecv';
          needsNegotiation = true;
        }
        if (liveVideo && (presentingChanged || hadNullTrack)) {
          needsNegotiation = true;
        }
      } else if (liveVideo && localStream) {
        pc.addTrack(liveVideo, localStream);
        needsNegotiation = true;
      }

      if (needsNegotiation && pc.signalingState === 'stable') {
        void sendNegotiationOffer(peerId, pc);
      }
    }
  }, [localStream, isPresenting, findSenderByKind, sendNegotiationOffer]);

  // Stop screen relay promptly when presenting stops
  useEffect(() => {
    if (!isPresenting && screenRelaySenderRef.current) {
      screenRelaySenderRef.current.handle.stop();
      screenRelaySenderRef.current = null;
      sendRaw({ type: 'media:screen-stop' });
    }
  }, [isPresenting, sendRaw]);

  // Automatic WebSocket media relay fallback: ONLY sends audio/screen frames to peers whose WebRTC
  // connection has NOT reached 'connected' after a brief 2.2s grace period.
  useEffect(() => {
    if (usePollingTransport) return;
    const checkRelay = () => {
      const currentRoom = roomRef.current;
      const localId = joinPayloadRef.current?.participantId;
      if (!currentRoom || !localId || wsRef.current?.readyState !== WebSocket.OPEN) {
        if (audioRelaySenderRef.current) {
          audioRelaySenderRef.current.handle.stop();
          audioRelaySenderRef.current = null;
        }
        if (screenRelaySenderRef.current) {
          screenRelaySenderRef.current.handle.stop();
          screenRelaySenderRef.current = null;
        }
        return;
      }

      const now = Date.now();
      const unlinkedPeers: string[] = [];
      for (const p of currentRoom.participants) {
        if (p.id === localId) continue;
        const pState = peerStatesRef.current.get(p.id);
        const joinedAt = peerJoinedAtRef.current.get(p.id);
        if (!joinedAt) {
          peerJoinedAtRef.current.set(p.id, now);
        }
        const elapsed = now - (joinedAt ?? now);
        if (pState !== 'connected' && elapsed >= 2200) {
          unlinkedPeers.push(p.id);
        }
      }

      // Audio relay fallback
      const liveMicTrack =
        micOnRef.current
          ? (micAudioStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') ??
              localStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') ??
              null)
          : null;

      if (unlinkedPeers.length > 0 && liveMicTrack) {
        if (audioRelaySenderRef.current?.trackId !== liveMicTrack.id) {
          audioRelaySenderRef.current?.handle.stop();
          const handle = startAudioRelaySender(liveMicTrack, (data, sampleRate) => {
            const roomNow = roomRef.current;
            const myId = joinPayloadRef.current?.participantId;
            if (!roomNow || !myId) return;
            const targets = roomNow.participants
              .filter((p) => p.id !== myId && peerStatesRef.current.get(p.id) !== 'connected')
              .map((p) => p.id);
            if (targets.length === 0) return;
            sendRaw({ type: 'media:audio', targetIds: targets, data, sampleRate });
          });
          audioRelaySenderRef.current = handle ? { trackId: liveMicTrack.id, handle } : null;
        }
      } else if (audioRelaySenderRef.current) {
        audioRelaySenderRef.current.handle.stop();
        audioRelaySenderRef.current = null;
      }

      // Screen-share relay fallback
      const activeScreenStream = isPresentingRef.current ? screenStreamRef.current : null;
      const liveScreenTrack =
        activeScreenStream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;

      if (unlinkedPeers.length > 0 && activeScreenStream && liveScreenTrack) {
        if (screenRelaySenderRef.current?.trackId !== liveScreenTrack.id) {
          screenRelaySenderRef.current?.handle.stop();
          const handle = startScreenRelaySender(activeScreenStream, ({ frame, width, height }) => {
            const roomNow = roomRef.current;
            const myId = joinPayloadRef.current?.participantId;
            if (!roomNow || !myId) return;
            const targets = roomNow.participants
              .filter((p) => p.id !== myId && peerStatesRef.current.get(p.id) !== 'connected')
              .map((p) => p.id);
            if (targets.length === 0) return;
            sendRaw({ type: 'media:screen', targetIds: targets, frame, width, height });
          });
          screenRelaySenderRef.current = handle ? { trackId: liveScreenTrack.id, handle } : null;
        }
      } else if (screenRelaySenderRef.current) {
        screenRelaySenderRef.current.handle.stop();
        screenRelaySenderRef.current = null;
      }
    };

    checkRelay();
    const timer = window.setInterval(checkRelay, 1200);
    return () => window.clearInterval(timer);
  }, [connected, room?.participants.length, micOn, isPresenting, localStream, micAudioStream, screenStream, sendRaw]);

  const initiateOffer = useCallback(
    async (peerId: string) => {
      const pc = ensurePeerConnection(peerId, true);
      if (!pc) return;
      await sendNegotiationOffer(peerId, pc);
    },
    [ensurePeerConnection, sendNegotiationOffer],
  );

  const handleServerEvent = useCallback(
    async (data: Record<string, unknown>) => {
      const type = String(data.type || '');
      const localId = joinPayloadRef.current?.participantId;

      if (type === 'error') {
        const msg = String(data.message || 'خطا در ارتباط با کلاس');
        setErrorMessage(msg);
        callbacksRef.current.onToast?.(msg);
        return;
      }

      if (type === 'room:state') {
        const nextRoom = data.room as RoomSnapshot;
        setRoom(nextRoom);
        setErrorMessage(null);
        // Connect WebRTC politely to existing peers (if <= 12 active peers for mesh stability)
        if (localId && nextRoom.participants.length <= 16) {
          for (const p of nextRoom.participants) {
            if (p.id !== localId && localId < p.id) {
              void initiateOffer(p.id);
            }
          }
        }
        return;
      }

      if (type === 'participant:joined') {
        const joined = data.participant as Participant;
        meetSounds.play('join');
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.participants.some((p) => p.id === joined.id)) {
            return {
              ...prev,
              participants: prev.participants.map((p) => (p.id === joined.id ? joined : p)),
            };
          }
          return { ...prev, participants: [...prev.participants, joined] };
        });
        callbacksRef.current.onToast?.(`${joined.name} وارد کلاس شد`);
        if (localId && joined.id !== localId && localId < joined.id) {
          void initiateOffer(joined.id);
        }
        return;
      }

      if (type === 'participant:updated') {
        const updated = data.participant as Participant;
        setRoom((prev) => {
          if (!prev) return prev;
          const prevParticipant = prev.participants.find((p) => p.id === updated.id);
          if (prevParticipant && !prevParticipant.handRaised && updated.handRaised && updated.id !== localId) {
            meetSounds.play('handRaise');
            callbacksRef.current.onToast?.(`${updated.name} دست خود را بلند کرد`);
          }
          if (prevParticipant && !prevParticipant.isPresenting && updated.isPresenting && updated.id !== localId) {
            meetSounds.play('present');
            callbacksRef.current.onToast?.(`${updated.name} در حال اشتراک صفحه نمایش است`);
          }
          return {
            ...prev,
            participants: prev.participants.map((p) => (p.id === updated.id ? updated : p)),
          };
        });
        return;
      }

      if (type === 'participant:left') {
        const leftId = String(data.participantId || '');
        const reason = data.reason === 'removed' ? 'removed' : 'left';
        if (leftId === localId && reason === 'removed') {
          if (usePollingTransport) {
            joinPayloadRef.current = null;
            if (pollingTimerRef.current) window.clearTimeout(pollingTimerRef.current);
            setConnected(false);
          }
          cleanupAllPeers();
          callbacksRef.current.onRemovedFromRoom?.('removed');
          return;
        }
        meetSounds.play('leave');
        cleanupPeerConnection(leftId);
        setRoom((prev) => {
          if (!prev) return prev;
          const leaving = prev.participants.find((p) => p.id === leftId);
          if (leaving) {
            callbacksRef.current.onToast?.(`${leaving.name} کلاس را ترک کرد`);
          }
          return {
            ...prev,
            participants: prev.participants.filter((p) => p.id !== leftId),
          };
        });
        return;
      }

      if (type === 'host:force-mute') {
        const byHostName = String(data.byHostName || 'میزبان');
        meetSounds.play('micOff');
        callbacksRef.current.onForceMuted?.(byHostName);
        return;
      }

      if (type === 'host:mic-granted') {
        const byHostName = String(data.byHostName || 'استاد');
        meetSounds.play('micGranted');
        callbacksRef.current.onMicGranted?.(byHostName);
        return;
      }

      if (type === 'meeting:ended') {
        const byHostName = String(data.byHostName || 'میزبان');
        if (usePollingTransport) {
          joinPayloadRef.current = null;
          if (pollingTimerRef.current) window.clearTimeout(pollingTimerRef.current);
          setConnected(false);
        }
        meetSounds.play('leave');
        cleanupAllPeers();
        callbacksRef.current.onRemovedFromRoom?.('ended', byHostName);
        return;
      }

      if (type === 'settings:updated') {
        const settings = data.settings as RoomSettings;
        setRoom((prev) => (prev ? { ...prev, settings } : prev));
        return;
      }

      if (type === 'chat:message') {
        const message = data.message as ChatMessage;
        if (message.senderId !== localId) {
          meetSounds.play('chat');
        }
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.chatMessages.some((m) => m.id === message.id)) return prev;
          return { ...prev, chatMessages: [...prev.chatMessages, message] };
        });
        return;
      }

      if (type === 'chat:pinned') {
        const messageId = typeof data.messageId === 'string' ? data.messageId : null;
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            chatMessages: prev.chatMessages.map((m) => ({
              ...m,
              pinned: messageId !== null && m.id === messageId,
            })),
          };
        });
        return;
      }

      if (type === 'reaction:received') {
        const item: FloatingReaction = {
          id: String(data.id || Date.now()),
          senderId: String(data.senderId || ''),
          senderName: String(data.senderName || ''),
          emoji: String(data.emoji || '👍'),
          timestamp: Number(data.timestamp || Date.now()),
          lane: 12 + Math.floor(Math.random() * 76),
        };
        if (item.senderId !== localId) {
          meetSounds.play('reaction');
        }
        setReactions((prev) => [...prev.slice(-24), item]);
        window.setTimeout(() => {
          setReactions((prev) => prev.filter((r) => r.id !== item.id));
        }, 2800);
        return;
      }

      if (type === 'poll:updated') {
        const poll = data.poll as ClassroomPoll;
        setRoom((prev) => {
          if (!prev) return prev;
          const exists = prev.polls.some((p) => p.id === poll.id);
          if (!exists) {
            meetSounds.play('poll');
            callbacksRef.current.onToast?.(`نظرسنجی جدید: ${poll.question}`);
          }
          return {
            ...prev,
            polls: exists
              ? prev.polls.map((p) => (p.id === poll.id ? poll : p))
              : [poll, ...prev.polls],
          };
        });
        return;
      }

      if (type === 'qa:updated') {
        const question = data.question as QuestionItem;
        setRoom((prev) => {
          if (!prev) return prev;
          const exists = prev.questions.some((q) => q.id === question.id);
          return {
            ...prev,
            questions: exists
              ? prev.questions.map((q) => (q.id === question.id ? question : q))
              : [question, ...prev.questions],
          };
        });
        return;
      }

      if (type === 'whiteboard:toggled') {
        const active = Boolean(data.active);
        const byName = String(data.byName || '');
        setRoom((prev) => (prev ? { ...prev, whiteboardActive: active } : prev));
        if (active) {
          meetSounds.play('present');
          callbacksRef.current.onToast?.(`${byName} تخته سفید کلاس را باز کرد`);
        }
        return;
      }

      if (type === 'whiteboard:stroke-added') {
        const stroke = data.stroke as WhiteboardStroke;
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.whiteboardStrokes.some((s) => s.id === stroke.id)) return prev;
          return { ...prev, whiteboardStrokes: [...prev.whiteboardStrokes, stroke] };
        });
        return;
      }

      if (type === 'whiteboard:stroke-removed') {
        const strokeId = String(data.strokeId || '');
        setRoom((prev) =>
          prev
            ? { ...prev, whiteboardStrokes: prev.whiteboardStrokes.filter((s) => s.id !== strokeId) }
            : prev,
        );
        return;
      }

      if (type === 'whiteboard:cleared') {
        const pageIndex = typeof data.pageIndex === 'number' ? data.pageIndex : null;
        setRoom((prev) => {
          if (!prev) return prev;
          if (pageIndex === null) return { ...prev, whiteboardStrokes: [] };
          return {
            ...prev,
            whiteboardStrokes: prev.whiteboardStrokes.filter(
              (s) => (s.pageIndex ?? 0) !== pageIndex,
            ),
          };
        });
        return;
      }

      if (type === 'whiteboard:page-updated') {
        const page = Math.max(0, Number(data.page) || 0);
        const pageCount = Math.max(1, Number(data.pageCount) || 1);
        setRoom((prev) =>
          prev ? { ...prev, whiteboardPage: page, whiteboardPageCount: pageCount } : prev,
        );
        return;
      }

      if (type === 'whiteboard:state') {
        const page = Math.max(0, Number(data.page) || 0);
        const pageCount = Math.max(1, Number(data.pageCount) || 1);
        const strokes = Array.isArray(data.strokes) ? (data.strokes as WhiteboardStroke[]) : [];
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                whiteboardPage: page,
                whiteboardPageCount: pageCount,
                whiteboardStrokes: strokes,
              }
            : prev,
        );
        return;
      }

      if (type === 'whiteboard:template-updated') {
        const template = String(data.template || 'dots') as WhiteboardTemplate;
        setRoom((prev) => (prev ? { ...prev, whiteboardTemplate: template } : prev));
        return;
      }

      if (type === 'whiteboard:permission-updated') {
        const allowStudents = Boolean(data.allowStudents);
        setRoom((prev) =>
          prev ? { ...prev, whiteboardAllowStudents: allowStudents } : prev,
        );
        return;
      }

      if (type === 'whiteboard:laser-moved') {
        const cursor: WhiteboardLaserCursor = {
          participantId: String(data.participantId || ''),
          name: String(data.name || ''),
          x: Number(data.x) || 0,
          y: Number(data.y) || 0,
          active: Boolean(data.active),
          updatedAt: Number(data.updatedAt) || Date.now(),
        };
        if (!cursor.participantId) return;
        setLaserCursors((prev) => {
          if (!cursor.active) {
            const next = { ...prev };
            delete next[cursor.participantId];
            return next;
          }
          return { ...prev, [cursor.participantId]: cursor };
        });
        return;
      }

      if (type === 'webrtc:signal') {
        const fromId = String(data.fromId || '');
        const signalType = String(data.signalType || '');
        const payload = data.payload;
        if (!fromId) return;

        const pc = ensurePeerConnection(fromId, false);
        if (!pc) return;

        try {
          if (signalType === 'offer') {
            const isPolite = Boolean(localId && localId > fromId);
            const offerCollision =
              Boolean(makingOfferRef.current.get(fromId)) || pc.signalingState !== 'stable';
            if (offerCollision && !isPolite) {
              return;
            }
            if (offerCollision && isPolite) {
              await Promise.all([
                pc.setLocalDescription({ type: 'rollback' }),
                pc.setRemoteDescription(
                  new RTCSessionDescription(payload as RTCSessionDescriptionInit),
                ),
              ]);
            } else {
              await pc.setRemoteDescription(
                new RTCSessionDescription(payload as RTCSessionDescriptionInit),
              );
            }

            // Ensure our live audio & video tracks are attached to the answerer transceivers immediately!
            const currentStream = localStreamRef.current;
            const liveAudio = currentStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
            const liveVideo = currentStream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
            const aSender = findSenderByKind(pc, 'audio');
            const vSender = findSenderByKind(pc, 'video');
            if (aSender && liveAudio) {
              if (aSender.track !== liveAudio) {
                await aSender.replaceTrack(liveAudio).catch(() => {});
              }
            } else if (!aSender && liveAudio && currentStream) {
              pc.addTrack(liveAudio, currentStream);
            }
            if (vSender && liveVideo) {
              if (vSender.track !== liveVideo) {
                await vSender.replaceTrack(liveVideo).catch(() => {});
              }
            } else if (!vSender && liveVideo && currentStream) {
              pc.addTrack(liveVideo, currentStream);
            }
            // Also make sure transceiver directions allow sending back audio/video
            if (pc.getTransceivers) {
              for (const tr of pc.getTransceivers()) {
                if (tr.direction === 'recvonly') {
                  tr.direction = 'sendrecv';
                }
              }
            }

            await flushPendingIce(fromId, pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendRaw({
              type: 'webrtc:signal',
              targetId: fromId,
              signalType: 'answer',
              payload: pc.localDescription ?? answer,
            });
          } else if (signalType === 'answer') {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(
                new RTCSessionDescription(payload as RTCSessionDescriptionInit),
              );
              await flushPendingIce(fromId, pc);
            }
          } else if (signalType === 'ice' && payload) {
            const candidate = payload as RTCIceCandidateInit;
            if (!candidate.candidate) return;
            if (!pc.remoteDescription) {
              const queue = pendingIceRef.current.get(fromId) ?? [];
              queue.push(candidate);
              pendingIceRef.current.set(fromId, queue);
            } else {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            }
          }
        } catch {
          // ignore transient race conditions in WebRTC signaling
        }
        return;
      }

      if (type === 'media:audio') {
        const fromId = String(data.fromId || '');
        const chunk = typeof data.data === 'string' ? data.data : '';
        const sampleRate = typeof data.sampleRate === 'number' ? data.sampleRate : 16000;
        if (!fromId || !chunk || fromId === localId) return;
        // Skip relayed audio if direct WebRTC P2P is already connected for this peer
        if (peerStatesRef.current.get(fromId) === 'connected') return;
        audioRelayPlayerRef.current?.playChunk(fromId, chunk, sampleRate);
        return;
      }

      if (type === 'media:screen') {
        const fromId = String(data.fromId || '');
        const frame = typeof data.frame === 'string' ? data.frame : '';
        const width = typeof data.width === 'number' ? data.width : 1280;
        const height = typeof data.height === 'number' ? data.height : 720;
        if (!fromId || !frame || fromId === localId) return;
        if (peerStatesRef.current.get(fromId) === 'connected') return;
        setRemoteScreenFrames((prev) => ({
          ...prev,
          [fromId]: { dataUrl: frame, width, height, ts: Date.now() },
        }));
        return;
      }

      if (type === 'media:screen-stop') {
        const fromId = String(data.fromId || '');
        if (!fromId) return;
        setRemoteScreenFrames((prev) => {
          if (!(fromId in prev)) return prev;
          const next = { ...prev };
          delete next[fromId];
          return next;
        });
      }
    },
    [
      cleanupAllPeers,
      cleanupPeerConnection,
      ensurePeerConnection,
      findSenderByKind,
      flushPendingIce,
      initiateOffer,
      sendRaw,
    ],
  );

  const connectAndJoin = useCallback(
    (payload: JoinPayload) => {
      joinPayloadRef.current = payload;
      pollingCursorRef.current = 0;
      setErrorMessage(null);

      if (usePollingTransport) {
        if (pollingTimerRef.current) window.clearTimeout(pollingTimerRef.current);
        void fetchRtcConfig().then(async (config) => {
          rtcConfigRef.current = config;
          try {
            const response = await fetch(apiUrl('/api/realtime'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                roomId: payload.roomId,
                participantId: payload.participantId,
                message: { type: 'room:join', ...payload },
              }),
            });
            const result = (await response.json()) as {
              room?: RoomSnapshot;
              cursor?: number;
              error?: string;
            };
            if (!response.ok || !result.room) {
              throw new Error(result.error || 'ورود به کلاس انجام نشد.');
            }
            pollingCursorRef.current = result.cursor ?? 0;
            await handleServerEvent({ type: 'room:state', room: result.room });
            setConnected(true);

            const poll = async () => {
              if (!joinPayloadRef.current) return;
              try {
                const params = new URLSearchParams({
                  roomId: payload.roomId,
                  participantId: payload.participantId,
                  cursor: String(pollingCursorRef.current),
                });
                const pollResponse = await fetch(`${apiUrl('/api/realtime')}?${params}`, {
                  cache: 'no-store',
                });
                if (!pollResponse.ok) throw new Error('ارتباط با کلاس قطع شد.');
                const update = (await pollResponse.json()) as {
                  events?: Array<Record<string, unknown>>;
                  cursor?: number;
                };
                pollingCursorRef.current = update.cursor ?? pollingCursorRef.current;
                setConnected(true);
                for (const event of update.events ?? []) {
                  await handleServerEvent(event);
                }
              } catch {
                setConnected(false);
              }
              if (joinPayloadRef.current) {
                pollingTimerRef.current = window.setTimeout(() => void poll(), 900);
              }
            };
            void poll();
          } catch (error) {
            const message = error instanceof Error ? error.message : 'ارتباط با کلاس برقرار نشد.';
            setErrorMessage(message);
            setConnected(false);
            callbacksRef.current.onToast?.(message);
          }
        });
        return;
      }

      const openSocket = () => {
        if (wsRef.current) {
          try {
            wsRef.current.close();
          } catch {
            // ignore
          }
        }

        const ws = new WebSocket(wsUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          setConnected(true);
          if (heartbeatTimerRef.current) window.clearInterval(heartbeatTimerRef.current);
          heartbeatTimerRef.current = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 20000);
          // Rebuild any stale/failed peer connections on reconnect
          for (const [peerId, pc] of Array.from(peerConnectionsRef.current.entries())) {
            if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.iceConnectionState === 'failed') {
              cleanupPeerConnection(peerId);
            }
          }
          if (joinPayloadRef.current) {
            ws.send(JSON.stringify({ type: 'room:join', ...joinPayloadRef.current }));
          }
        };

        ws.onmessage = (event) => {
          try {
            const parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
            if (parsed.type === 'pong') return;
            void handleServerEvent(parsed);
          } catch {
            // ignore malformed JSON
          }
        };

        ws.onclose = () => {
          setConnected(false);
          if (heartbeatTimerRef.current) {
            window.clearInterval(heartbeatTimerRef.current);
            heartbeatTimerRef.current = null;
          }
          if (joinPayloadRef.current) {
            reconnectTimerRef.current = window.setTimeout(() => {
              if (joinPayloadRef.current) {
                openSocket();
              }
            }, 1500);
          }
        };
      };

      // ابتدا تنظیمات STUN/TURN را از سرور می‌گیریم، بعد وصل می‌شویم
      void fetchRtcConfig().then((cfg) => {
        rtcConfigRef.current = cfg;
        if (joinPayloadRef.current === payload) openSocket();
      });
    },
    [cleanupPeerConnection, handleServerEvent],
  );

  const leaveRoom = useCallback(() => {
    if (pollingTimerRef.current) {
      window.clearTimeout(pollingTimerRef.current);
      pollingTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    audioRelaySenderRef.current?.handle.stop();
    audioRelaySenderRef.current = null;
    screenRelaySenderRef.current?.handle.stop();
    screenRelaySenderRef.current = null;
    joinPayloadRef.current = null;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    sendRaw({ type: 'room:leave' });
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    cleanupAllPeers();
    setConnected(false);
    setRoom(null);
    setRemoteScreenFrames({});
  }, [cleanupAllPeers, sendRaw]);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (pollingTimerRef.current) {
        window.clearTimeout(pollingTimerRef.current);
      }
      if (heartbeatTimerRef.current) {
        window.clearInterval(heartbeatTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
      cleanupAllPeers();
    };
  }, [cleanupAllPeers]);

  const updateSelf = useCallback(
    (patch: Partial<Pick<Participant, 'micOn' | 'camOn' | 'handRaised' | 'isPresenting' | 'isSpeaking'>>) => {
      const localId = joinPayloadRef.current?.participantId;
      if (joinPayloadRef.current) {
        if (typeof patch.micOn === 'boolean') joinPayloadRef.current.micOn = patch.micOn;
        if (typeof patch.camOn === 'boolean') joinPayloadRef.current.camOn = patch.camOn;
      }
      setRoom((prev) => {
        if (!prev || !localId) return prev;
        return {
          ...prev,
          participants: prev.participants.map((p) => (p.id === localId ? { ...p, ...patch } : p)),
        };
      });
      sendRaw({ type: 'participant:update', ...patch });
    },
    [sendRaw],
  );

  const sendChat = useCallback(
    (text: string) => {
      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      sendRaw({ type: 'chat:send', id, text });
    },
    [sendRaw],
  );

  const pinChat = useCallback((messageId: string | null) => {
    sendRaw({ type: 'chat:pin', messageId });
  }, [sendRaw]);

  const sendReaction = useCallback(
    (emoji: string) => {
      meetSounds.play('reaction');
      const id = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      sendRaw({ type: 'reaction:send', id, emoji });
    },
    [sendRaw],
  );

  const createPoll = useCallback(
    (question: string, optionsList: string[]) => {
      const id = `poll-${Date.now()}`;
      sendRaw({ type: 'poll:create', id, question, options: optionsList });
    },
    [sendRaw],
  );

  const votePoll = useCallback((pollId: string, optionId: string) => {
    sendRaw({ type: 'poll:vote', pollId, optionId });
  }, [sendRaw]);

  const closePoll = useCallback((pollId: string) => {
    sendRaw({ type: 'poll:close', pollId });
  }, [sendRaw]);

  const askQuestion = useCallback((text: string) => {
    const id = `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    sendRaw({ type: 'qa:ask', id, text });
  }, [sendRaw]);

  const upvoteQuestion = useCallback((questionId: string) => {
    sendRaw({ type: 'qa:upvote', questionId });
  }, [sendRaw]);

  const toggleQuestionAnswered = useCallback((questionId: string) => {
    sendRaw({ type: 'qa:toggle-answered', questionId });
  }, [sendRaw]);

  const toggleWhiteboard = useCallback((active: boolean) => {
    sendRaw({ type: 'whiteboard:toggle', active });
  }, [sendRaw]);

  const sendWhiteboardStroke = useCallback(
    (stroke: WhiteboardStroke) => {
      setRoom((prev) =>
        prev ? { ...prev, whiteboardStrokes: [...prev.whiteboardStrokes, stroke] } : prev,
      );
      sendRaw({ type: 'whiteboard:stroke', stroke });
    },
    [sendRaw],
  );

  const removeWhiteboardStroke = useCallback(
    (strokeId: string) => {
      setRoom((prev) =>
        prev
          ? { ...prev, whiteboardStrokes: prev.whiteboardStrokes.filter((s) => s.id !== strokeId) }
          : prev,
      );
      sendRaw({ type: 'whiteboard:stroke-remove', strokeId });
    },
    [sendRaw],
  );

  const clearWhiteboard = useCallback(
    (pageIndex?: number) => {
      setRoom((prev) => {
        if (!prev) return prev;
        if (typeof pageIndex === 'number') {
          return {
            ...prev,
            whiteboardStrokes: prev.whiteboardStrokes.filter(
              (s) => (s.pageIndex ?? 0) !== pageIndex,
            ),
          };
        }
        return { ...prev, whiteboardStrokes: [] };
      });
      sendRaw({ type: 'whiteboard:clear', pageIndex });
    },
    [sendRaw],
  );

  const changeWhiteboardPage = useCallback(
    (action: 'add' | 'delete' | 'set', page?: number) => {
      setRoom((prev) => {
        if (!prev) return prev;
        let pageCount = Math.max(1, prev.whiteboardPageCount ?? 1);
        let nextPage = Math.max(0, Math.min(pageCount - 1, prev.whiteboardPage ?? 0));
        let strokes = prev.whiteboardStrokes;
        if (action === 'add' && pageCount < 20) {
          pageCount += 1;
          nextPage = pageCount - 1;
        } else if (action === 'delete' && pageCount > 1) {
          const removeIdx = nextPage;
          strokes = strokes
            .filter((s) => (s.pageIndex ?? 0) !== removeIdx)
            .map((s) => {
              const pIdx = s.pageIndex ?? 0;
              return pIdx > removeIdx ? { ...s, pageIndex: pIdx - 1 } : s;
            });
          pageCount -= 1;
          nextPage = Math.min(nextPage, pageCount - 1);
        } else if (typeof page === 'number') {
          nextPage = Math.max(0, Math.min(pageCount - 1, Math.floor(page)));
        }
        return {
          ...prev,
          whiteboardPage: nextPage,
          whiteboardPageCount: pageCount,
          whiteboardStrokes: strokes,
        };
      });
      sendRaw({ type: 'whiteboard:page', action, page });
    },
    [sendRaw],
  );

  const setWhiteboardTemplate = useCallback(
    (template: WhiteboardTemplate) => {
      setRoom((prev) => (prev ? { ...prev, whiteboardTemplate: template } : prev));
      sendRaw({ type: 'whiteboard:template', template });
    },
    [sendRaw],
  );

  const setWhiteboardPermission = useCallback(
    (allowStudents: boolean) => {
      setRoom((prev) => (prev ? { ...prev, whiteboardAllowStudents: allowStudents } : prev));
      sendRaw({ type: 'whiteboard:permission', allowStudents });
    },
    [sendRaw],
  );

  const sendWhiteboardLaser = useCallback(
    (x: number, y: number, active: boolean) => {
      sendRaw({ type: 'whiteboard:laser', x, y, active });
    },
    [sendRaw],
  );

  const muteAll = useCallback(() => sendRaw({ type: 'host:mute-all' }), [sendRaw]);
  const grantMic = useCallback((targetId: string) => sendRaw({ type: 'host:grant-mic', targetId }), [sendRaw]);
  const revokeMic = useCallback((targetId: string) => sendRaw({ type: 'host:revoke-mic', targetId }), [sendRaw]);
  const muteParticipant = useCallback((targetId: string) => sendRaw({ type: 'host:mute-participant', targetId }), [sendRaw]);
  const lowerHand = useCallback((targetId: string) => sendRaw({ type: 'host:lower-hand', targetId }), [sendRaw]);
  const lowerAllHands = useCallback(() => sendRaw({ type: 'host:lower-all-hands' }), [sendRaw]);
  const removeParticipant = useCallback((targetId: string) => sendRaw({ type: 'host:remove-participant', targetId }), [sendRaw]);
  const updateSettings = useCallback((settings: Partial<RoomSettings>) => sendRaw({ type: 'host:update-settings', settings }), [sendRaw]);
  const endMeetingForAll = useCallback(() => sendRaw({ type: 'host:end-meeting' }), [sendRaw]);

  return {
    connected,
    room,
    reactions,
    laserCursors,
    remoteStreams,
    remoteScreenFrames,
    peerStates,
    relayAudioBlocked,
    unlockRelayAudio,
    errorMessage,
    connectAndJoin,
    leaveRoom,
    updateSelf,
    sendChat,
    pinChat,
    sendReaction,
    createPoll,
    votePoll,
    closePoll,
    askQuestion,
    upvoteQuestion,
    toggleQuestionAnswered,
    toggleWhiteboard,
    sendWhiteboardStroke,
    removeWhiteboardStroke,
    clearWhiteboard,
    changeWhiteboardPage,
    setWhiteboardTemplate,
    setWhiteboardPermission,
    sendWhiteboardLaser,
    muteAll,
    grantMic,
    revokeMic,
    muteParticipant,
    lowerHand,
    lowerAllHands,
    removeParticipant,
    updateSettings,
    endMeetingForAll,
  };
}
