import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Lock,
  Maximize2,
  Minimize2,
  PenSquare,
  RefreshCcw,
  Settings,
  Sparkles,
} from 'lucide-react';
import type {
  FloatingReaction,
  LayoutMode,
  Participant,
  RoomSettings,
  RoomSnapshot,
  SidebarTab,
  VisualEffectsConfig,
  WhiteboardLaserCursor,
  WhiteboardStroke,
  WhiteboardTemplate,
} from '../shared/types.ts';
import { canParticipantToggleMic } from '../shared/roomLogic.ts';
import { buildPaginatedStage, computeGridGeometry } from '../utils/meetLayout.ts';
import { formatMeetClock, getInitialChar, toPersianDigits } from '../utils/persianTime.ts';
import { ParticipantTile } from './ParticipantTile.tsx';
import { ClassroomSidebars } from './ClassroomSidebars.tsx';
import { WhiteboardStage } from './WhiteboardStage.tsx';
import { LayoutModal } from './MeetModals.tsx';
import { RemoteAudioHub } from './RemoteAudioHub.tsx';
import {
  ActivitiesIcon,
  CallEndIcon,
  CaptionsIcon,
  ChatBubbleIcon,
  InfoOutlineIcon,
  LayoutGridIcon,
  MicIcon,
  MicOffIcon,
  MoodReactionIcon,
  MoreVertIcon,
  PeopleIcon,
  PresentToAllIcon,
  RaiseHandIcon,
  ShieldHostIcon,
  VideoCamIcon,
  VideoCamOffIcon,
} from './MeetIcons.tsx';

interface MeetRoomProps {
  room: RoomSnapshot;
  localParticipantId: string;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  reactions: FloatingReaction[];
  laserCursors: Record<string, WhiteboardLaserCursor>;
  visualEffects: VisualEffectsConfig;
  toastMessage: string | null;
  onChangeVisualEffects: (next: VisualEffectsConfig) => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onSwitchCamera?: () => void;
  onToggleHand: () => void;
  onToggleScreenShare: () => void;
  onSendReaction: (emoji: string) => void;
  onSendChat: (text: string) => void;
  onPinChat: (messageId: string | null) => void;
  onMuteAll: () => void;
  onGrantMic: (targetId: string) => void;
  onRevokeMic: (targetId: string) => void;
  onMuteParticipant: (targetId: string) => void;
  onLowerHand: (targetId: string) => void;
  onLowerAllHands: () => void;
  onRemoveParticipant: (targetId: string) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onCreatePoll: (question: string, options: string[]) => void;
  onVotePoll: (pollId: string, optionId: string) => void;
  onClosePoll: (pollId: string) => void;
  onAskQuestion: (text: string) => void;
  onUpvoteQuestion: (questionId: string) => void;
  onToggleQuestionAnswered: (questionId: string) => void;
  onToggleWhiteboard: (active: boolean) => void;
  onAddWhiteboardStroke: (stroke: WhiteboardStroke) => void;
  onRemoveWhiteboardStroke: (strokeId: string) => void;
  onClearWhiteboard: (pageIndex?: number) => void;
  onChangeWhiteboardPage: (action: 'add' | 'delete' | 'set', page?: number) => void;
  onChangeWhiteboardTemplate: (template: WhiteboardTemplate) => void;
  onToggleWhiteboardAllowStudents: (allow: boolean) => void;
  onSendWhiteboardLaser: (x: number, y: number, active: boolean) => void;
  onOpenEffects: () => void;
  onOpenSettings: () => void;
  onLeaveCall: () => void;
  onEndMeetingForAll: () => void;
}

const REACTION_EMOJIS = ['💖', '👍', '🎉', '👏', '😂', '😮', '😢', '🤔', '👎'];

export const MeetRoom: React.FC<MeetRoomProps> = ({
  room,
  localParticipantId,
  localStream,
  screenStream,
  remoteStreams,
  reactions,
  laserCursors,
  visualEffects,
  toastMessage,
  onChangeVisualEffects,
  onToggleMic,
  onToggleCam,
  onSwitchCamera,
  onToggleHand,
  onToggleScreenShare,
  onSendReaction,
  onSendChat,
  onPinChat,
  onMuteAll,
  onGrantMic,
  onRevokeMic,
  onMuteParticipant,
  onLowerHand,
  onLowerAllHands,
  onRemoveParticipant,
  onUpdateSettings,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  onAskQuestion,
  onUpvoteQuestion,
  onToggleQuestionAnswered,
  onToggleWhiteboard,
  onAddWhiteboardStroke,
  onRemoveWhiteboardStroke,
  onClearWhiteboard,
  onChangeWhiteboardPage,
  onChangeWhiteboardTemplate,
  onToggleWhiteboardAllowStudents,
  onSendWhiteboardLaser,
  onOpenSettings,
  onLeaveCall,
  onEndMeetingForAll,
}) => {
  const [clock, setClock] = useState(() => formatMeetClock(new Date()));
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('none');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('auto');
  const [maxTiles, setMaxTiles] = useState(16);
  const [page, setPage] = useState(0);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [reactionBarOpen, setReactionBarOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [layoutModalOpen, setLayoutModalOpen] = useState(false);
  const [leaveMenuOpen, setLeaveMenuOpen] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [captionLine, setCaptionLine] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const lastChatCountRef = useRef(room.chatMessages.length);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const localParticipant = useMemo(
    () =>
      room.participants.find((p) => p.id === localParticipantId) ??
      room.participants[0] ?? {
        id: localParticipantId,
        name: 'شما',
        role: 'student' as const,
        micOn: false,
        canSpeak: false,
        camOn: false,
        handRaised: false,
        handRaisedAt: null,
        isPresenting: false,
        isSpeaking: false,
        avatarColor: '#1a73e8',
        joinedAt: Date.now(),
      },
    [room.participants, localParticipantId],
  );

  useEffect(() => {
    const timer = window.setInterval(() => setClock(formatMeetClock(new Date())), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (room.chatMessages.length > lastChatCountRef.current && sidebarTab !== 'chat') {
      setUnreadChats((c) => c + (room.chatMessages.length - lastChatCountRef.current));
    }
    lastChatCountRef.current = room.chatMessages.length;
  }, [room.chatMessages.length, sidebarTab]);

  useEffect(() => {
    if (sidebarTab === 'chat') setUnreadChats(0);
  }, [sidebarTab]);

  // Live Speech Recognition captions
  useEffect(() => {
    if (!captionsOn) {
      setCaptionLine('');
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;
    if (!SpeechRec) {
      setCaptionLine('زیرنویس خودکار در این مرورگر پشتیبانی نمی‌شود.');
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'fa-IR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      if (last?.[0]?.transcript) {
        setCaptionLine(last[0].transcript);
      }
    };
    try {
      rec.start();
    } catch {
      // ignore permission
    }
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [captionsOn]);

  const effectiveMaxTiles = isMobile ? Math.min(maxTiles, 6) : maxTiles;

  const stage = useMemo(
    () =>
      buildPaginatedStage({
        participants: room.participants,
        localId: localParticipantId,
        layoutMode,
        maxTiles: effectiveMaxTiles,
        page,
        pinnedId,
      }),
    [room.participants, localParticipantId, layoutMode, effectiveMaxTiles, page, pinnedId],
  );

  const gridGeo = useMemo(
    () => computeGridGeometry(Math.max(1, stage.visibleParticipants.length), effectiveMaxTiles),
    [stage.visibleParticipants.length, effectiveMaxTiles],
  );

  const presentationParticipant = useMemo(
    () => room.participants.find((participant) => participant.isPresenting) ?? null,
    [room.participants],
  );

  // Exact Google Meet 1-on-1 layout with floating self-view PiP (Screenshots 1–5)
  const useTwoPersonPip =
    !room.whiteboardActive &&
    !presentationParticipant &&
    layoutMode === 'auto' &&
    room.participants.length === 2;

  const remotePeerForPip = useMemo(
    () => room.participants.find((p) => p.id !== localParticipantId) ?? null,
    [room.participants, localParticipantId],
  );

  const raisedHandUsers = useMemo(
    () => room.participants.filter((p) => p.handRaised),
    [room.participants],
  );

  const usePresentationSpotlight =
    Boolean(presentationParticipant) && !room.whiteboardActive && room.participants.length > 1;

  const toggleTab = (tab: SidebarTab) => {
    setSidebarTab((prev) => (prev === tab ? 'none' : tab));
    setMoreMenuOpen(false);
    setLeaveMenuOpen(false);
  };

  const handleTogglePin = (id: string) => {
    setPinnedId((prev) => (prev === id ? null : id));
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomId).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const getStreamForParticipant = (p: Participant): MediaStream | null => {
    if (p.id === localParticipantId) {
      return p.isPresenting && screenStream ? screenStream : localStream;
    }
    return remoteStreams[p.id] ?? null;
  };

  const isHost = localParticipant.role === 'host';
  const canToggleMic = canParticipantToggleMic(room, localParticipant);

  return (
    <div
      ref={containerRef}
      data-testid="meet-room"
      className="h-dvh w-screen bg-[#131314] text-[#e3e3e3] flex flex-col overflow-hidden select-none"
    >
      {/* Permanent audio hub for all remote peers (decoupled from camera/whiteboard/pagination) */}
      <RemoteAudioHub remoteStreams={remoteStreams} />

      {/* Top Bar — Exact Google Meet Dark Layout (Screenshots 1–5) */}
      <header className="min-h-14 pt-[env(safe-area-inset-top)] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4 shrink-0 z-20">
        {/* Start Zone: Clock | Code + Info Icon */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 text-[13px] sm:text-[15px] text-[#e3e3e3]">
          <span className="tabular-nums whitespace-nowrap shrink-0 font-medium">{clock}</span>
          <span aria-hidden="true" className="text-[#5f6368]">|</span>
          <button
            type="button"
            onClick={handleCopyCode}
            title="کپی کد کلاس"
            className="inline-flex items-center gap-1.5 text-[#e3e3e3] hover:text-white transition-colors truncate cursor-pointer"
          >
            <span dir="ltr" className="font-medium tracking-tight truncate">
              {copiedCode ? 'کپی شد!' : room.roomId}
            </span>
          </button>
          <button
            type="button"
            onClick={() => toggleTab('details')}
            aria-label="جزئیات کلاس"
            title="جزئیات کلاس"
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              sidebarTab === 'details'
                ? 'bg-[#a8c7fa]/20 text-[#a8c7fa]'
                : 'text-[#c4c7c5] hover:bg-white/10'
            }`}
          >
            <span className="w-[18px] h-[18px]">
              <InfoOutlineIcon />
            </span>
          </button>
        </div>

        {/* End Zone: Raised Hand Pill (Screenshot 3) + Participant Stack Pill + Sparkles/Effects Button */}
        <div className="flex items-center gap-2 shrink-0">
          <AnimatePresence>
            {raisedHandUsers.length > 0 && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.85, x: -8 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.85 }}
                onClick={() => toggleTab('people')}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#2c6a38] text-[#e3f9e7] text-xs font-medium shadow-md hover:bg-[#357c43] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-[#81c995] text-[#0a3818] p-0.5 flex items-center justify-center">
                  <RaiseHandIcon />
                </span>
                <span>
                  {raisedHandUsers.length === 1
                    ? raisedHandUsers[0].name
                    : `${toPersianDigits(raisedHandUsers.length)} دست بالا`}
                </span>
              </motion.button>
            )}
          </AnimatePresence>

          {/* Overlapping Avatar Stack + Count matching Screenshots 1–5 */}
          <button
            type="button"
            onClick={() => toggleTab('people')}
            aria-label={`نمایش همه افراد (${room.participants.length})`}
            className={`inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-full border transition-colors cursor-pointer ${
              sidebarTab === 'people'
                ? 'bg-[#a8c7fa]/20 border-[#a8c7fa]/50 text-[#a8c7fa]'
                : 'bg-[#28292a] border-white/10 hover:bg-[#333537] text-[#e3e3e3]'
            }`}
          >
            <div className="flex items-center -space-x-2 space-x-reverse">
              {room.participants.slice(0, 2).map((p) => (
                <span
                  key={p.id}
                  className="w-6 h-6 rounded-full text-[11px] font-medium text-white flex items-center justify-center ring-2 ring-[#28292a]"
                  style={{ backgroundColor: p.avatarColor }}
                >
                  {getInitialChar(p.name)}
                </span>
              ))}
            </div>
            <span data-testid="participant-count-badge" className="text-xs font-medium tabular-nums">
              {toPersianDigits(room.participants.length)}
            </span>
          </button>

          {/* Sparkles / Backgrounds & Effects Toggle (Exact match to Screenshot 5 top corner) */}
          <button
            type="button"
            onClick={() => toggleTab('effects')}
            aria-label="پس‌زمینه‌ها و جلوه‌ها"
            title="پس‌زمینه‌ها و جلوه‌ها"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              sidebarTab === 'effects'
                ? 'bg-[#a8c7fa] text-[#062e6f]'
                : 'bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3]'
            }`}
          >
            <Sparkles className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* Active Presentation Banner & Toast Overlay */}
      <div className="pointer-events-none fixed top-16 inset-x-0 z-30 flex flex-col items-center gap-2 px-4">
        {localParticipant.isPresenting && (
          <div className="pointer-events-auto inline-flex items-center gap-3 px-4 py-2 rounded-full bg-[#0b57d0] text-white text-xs font-medium shadow-xl">
            <span>در حال اشتراک‌گذاری صفحه با کلاس هستید</span>
            <button
              type="button"
              onClick={onToggleScreenShare}
              className="px-3 py-1 rounded-full bg-white text-[#0b57d0] hover:bg-white/90 font-medium cursor-pointer"
            >
              توقف ارائه
            </button>
          </div>
        )}

        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className="px-4 py-2 rounded-full bg-[#28292a]/95 border border-white/10 text-xs sm:text-[13px] text-[#e3e3e3] shadow-2xl backdrop-blur-md"
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Stage + Docked Floating Side Panel */}
      <main className="flex-1 min-h-0 flex gap-3 px-3 sm:px-4 pb-2 overflow-hidden">
        {/* Video / Whiteboard Canvas */}
        <div className="relative flex-1 min-w-0 min-h-0 flex flex-col">
          {room.whiteboardActive ? (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
              <div className="flex-1 min-w-0 min-h-0">
                <WhiteboardStage
                  strokes={room.whiteboardStrokes}
                  localId={localParticipantId}
                  isHost={isHost}
                  allowStudents={Boolean(room.whiteboardAllowStudents)}
                  page={room.whiteboardPage ?? 0}
                  pageCount={room.whiteboardPageCount ?? 1}
                  template={room.whiteboardTemplate ?? 'dots'}
                  laserCursors={laserCursors}
                  onAddStroke={onAddWhiteboardStroke}
                  onRemoveStroke={onRemoveWhiteboardStroke}
                  onClearBoard={onClearWhiteboard}
                  onChangePage={onChangeWhiteboardPage}
                  onChangeTemplate={onChangeWhiteboardTemplate}
                  onToggleAllowStudents={onToggleWhiteboardAllowStudents}
                  onSendLaser={onSendWhiteboardLaser}
                  onCloseBoard={() => onToggleWhiteboard(false)}
                />
              </div>
              <div className="hidden lg:flex lg:flex-col lg:w-48 gap-2 overflow-y-auto meet-scroll shrink-0">
                {room.participants.slice(0, 6).map((p) => (
                  <div key={p.id} className="aspect-[16/10] shrink-0">
                    <ParticipantTile
                      participant={p}
                      isLocal={p.id === localParticipantId}
                      isViewerHost={isHost}
                      isPinned={pinnedId === p.id}
                      stream={getStreamForParticipant(p)}
                      visualEffects={visualEffects}
                      compact
                      onTogglePin={handleTogglePin}
                      onOpenEffects={() => toggleTab('effects')}
                      onHostMute={onMuteParticipant}
                      onHostGrantMic={onGrantMic}
                      onHostRevokeMic={onRevokeMic}
                      onHostRemove={onRemoveParticipant}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : useTwoPersonPip && remotePeerForPip ? (
            /* Exact Google Meet 1-on-1 View with Corner Self-View PiP (Screenshots 1–5) */
            <div className="relative flex-1 min-h-0">
              <ParticipantTile
                participant={remotePeerForPip}
                isLocal={false}
                isViewerHost={isHost}
                isPinned={pinnedId === remotePeerForPip.id}
                stream={getStreamForParticipant(remotePeerForPip)}
                visualEffects={visualEffects}
                onTogglePin={handleTogglePin}
                onHostMute={onMuteParticipant}
                onHostGrantMic={onGrantMic}
                onHostRevokeMic={onRevokeMic}
                onHostRemove={onRemoveParticipant}
              />

              {/* Corner Self-View PiP Tile */}
              <div className="absolute bottom-3 left-3 w-36 h-32 sm:w-56 sm:h-40 z-20 pointer-events-auto">
                <ParticipantTile
                  participant={localParticipant}
                  isLocal
                  isViewerHost={isHost}
                  isPinned={pinnedId === localParticipant.id}
                  stream={getStreamForParticipant(localParticipant)}
                  visualEffects={visualEffects}
                  isPip
                  onTogglePin={handleTogglePin}
                  onOpenEffects={() => toggleTab('effects')}
                />
              </div>
            </div>
          ) : stage.stageParticipant ? (
            /* Spotlight / Presentation / Sidebar Mode */
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
              <div className="flex-1 min-w-0 min-h-0">
                <ParticipantTile
                  participant={stage.stageParticipant}
                  isLocal={stage.stageParticipant.id === localParticipantId}
                  isViewerHost={isHost}
                  isPinned={pinnedId === stage.stageParticipant.id}
                  stream={getStreamForParticipant(stage.stageParticipant)}
                  visualEffects={visualEffects}
                  onTogglePin={handleTogglePin}
                  onOpenEffects={() => toggleTab('effects')}
                  onHostMute={onMuteParticipant}
                  onHostGrantMic={onGrantMic}
                  onHostRevokeMic={onRevokeMic}
                  onHostRemove={onRemoveParticipant}
                />
              </div>

              {stage.visibleParticipants.length > 0 && (
                <div className="flex lg:flex-col gap-2 overflow-auto meet-scroll lg:w-52 shrink-0 h-28 lg:h-auto">
                  {stage.visibleParticipants.map((p) => (
                    <div key={p.id} className="w-40 lg:w-full aspect-[16/10] shrink-0">
                      <ParticipantTile
                        participant={p}
                        isLocal={p.id === localParticipantId}
                        isViewerHost={isHost}
                        isPinned={pinnedId === p.id}
                        stream={getStreamForParticipant(p)}
                        visualEffects={visualEffects}
                        compact
                        onTogglePin={handleTogglePin}
                        onOpenEffects={() => toggleTab('effects')}
                        onHostMute={onMuteParticipant}
                        onHostGrantMic={onGrantMic}
                        onHostRevokeMic={onRevokeMic}
                        onHostRemove={onRemoveParticipant}
                      />
                    </div>
                  ))}
                  {stage.overflowCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setPage((p) => (p + 1) % stage.totalPages)}
                      className="px-3 py-2 rounded-xl bg-[#28292a] hover:bg-[#333537] text-xs font-medium text-[#e3e3e3] shrink-0 cursor-pointer"
                    >
                      +{toPersianDigits(stage.overflowCount)} نفر دیگر
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Adaptive Tiled Grid for 1 to 49+ Participants */
            <div
              data-testid="participant-grid"
              className="flex-1 min-h-0 grid gap-2.5 sm:gap-3"
              style={{
                gridTemplateColumns: `repeat(${gridGeo.columns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${gridGeo.rows}, minmax(0, 1fr))`,
              }}
            >
              <AnimatePresence mode="popLayout">
                {stage.visibleParticipants.map((p) => (
                  <ParticipantTile
                    key={p.id}
                    participant={p}
                    isLocal={p.id === localParticipantId}
                    isViewerHost={isHost}
                    isPinned={pinnedId === p.id}
                    stream={getStreamForParticipant(p)}
                    visualEffects={visualEffects}
                    compact={stage.visibleParticipants.length > 9 || isMobile}
                    onTogglePin={handleTogglePin}
                    onOpenEffects={() => toggleTab('effects')}
                    onHostMute={onMuteParticipant}
                    onHostGrantMic={onGrantMic}
                    onHostRevokeMic={onRevokeMic}
                    onHostRemove={onRemoveParticipant}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Pagination Pill for 10+ Participants */}
          {stage.totalPages > 1 && !room.whiteboardActive && (
            <div className="self-center mt-2 inline-flex items-center gap-2 rounded-full bg-[#1e1f20] border border-white/10 px-3 py-1 text-xs text-[#e3e3e3] shadow-lg">
              <button
                type="button"
                aria-label="صفحه قبلی شرکت‌کنندگان"
                disabled={stage.currentPage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="p-1 rounded-full hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="tabular-nums">
                صفحه {toPersianDigits(stage.currentPage + 1)} از {toPersianDigits(stage.totalPages)}
              </span>
              <button
                type="button"
                aria-label="صفحه بعدی شرکت‌کنندگان"
                disabled={stage.currentPage >= stage.totalPages - 1}
                onClick={() => setPage((p) => Math.min(stage.totalPages - 1, p + 1))}
                className="p-1 rounded-full hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {usePresentationSpotlight && presentationParticipant && (
            <div
              role="group"
              aria-label="شرکت‌کنندگان کلاس"
              className="hidden sm:flex items-center gap-2 mt-2 h-24 shrink-0 overflow-x-auto meet-scroll"
            >
              {room.participants
                .filter((participant) => participant.id !== presentationParticipant.id)
                .slice(0, 5)
                .map((participant) => (
                  <div key={participant.id} className="w-36 h-full shrink-0">
                    <ParticipantTile
                      participant={participant}
                      isLocal={participant.id === localParticipantId}
                      isViewerHost={isHost}
                      isPinned={pinnedId === participant.id}
                      stream={getStreamForParticipant(participant)}
                      visualEffects={visualEffects}
                      compact
                      onTogglePin={handleTogglePin}
                      onOpenEffects={() => toggleTab('effects')}
                      onHostMute={onMuteParticipant}
                      onHostGrantMic={onGrantMic}
                      onHostRevokeMic={onRevokeMic}
                      onHostRemove={onRemoveParticipant}
                    />
                  </div>
                ))}
            </div>
          )}

          {/* Floating Emoji Reaction Stream (Exact match to Screenshot 4 left edge) */}
          <div className="pointer-events-none absolute inset-y-4 left-4 w-36 z-30 overflow-hidden">
            {reactions.map((rx) => (
              <div
                key={rx.id}
                className="meet-reaction-rise absolute bottom-4 flex flex-col items-center gap-1"
                style={{ left: `${(rx.lane % 70)}%` }}
              >
                <span className="text-3xl sm:text-4xl drop-shadow-md leading-none">{rx.emoji}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#4c8df6]/85 text-[#062e6f] text-[10px] font-semibold shadow whitespace-nowrap">
                  {rx.senderId === localParticipantId ? 'شما' : rx.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* Live Captions Bar */}
          {captionsOn && (
            <div className="pointer-events-none absolute bottom-4 inset-x-4 flex justify-center z-20">
              <div className="max-w-2xl px-5 py-2.5 rounded-2xl bg-[#1e1f20]/92 backdrop-blur-md border border-white/10 text-sm text-white shadow-2xl text-center">
                {captionLine || 'در حال گوش دادن برای نمایش زیرنویس زنده...'}
              </div>
            </div>
          )}
        </div>

        {/* Docked Google Meet Floating Side Panel */}
        <ClassroomSidebars
          activeTab={sidebarTab}
          room={room}
          localParticipant={localParticipant}
          localStream={localStream}
          visualEffects={visualEffects}
          onChangeVisualEffects={onChangeVisualEffects}
          onClose={() => setSidebarTab('none')}
          onSendChat={onSendChat}
          onPinChat={onPinChat}
          onMuteAll={onMuteAll}
          onGrantMic={onGrantMic}
          onRevokeMic={onRevokeMic}
          onMuteParticipant={onMuteParticipant}
          onLowerHand={onLowerHand}
          onLowerAllHands={onLowerAllHands}
          onRemoveParticipant={onRemoveParticipant}
          onUpdateSettings={onUpdateSettings}
          onCreatePoll={onCreatePoll}
          onVotePoll={onVotePoll}
          onClosePoll={onClosePoll}
          onAskQuestion={onAskQuestion}
          onUpvoteQuestion={onUpvoteQuestion}
          onToggleQuestionAnswered={onToggleQuestionAnswered}
          onToggleWhiteboard={onToggleWhiteboard}
        />
      </main>

      {/* Bottom Google Meet Control Dock (Exact Match to Screenshots 1–5 + Android Safe Area) */}
      <footer className="min-h-[72px] pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1 px-2 sm:px-5 flex items-center justify-between gap-2 shrink-0 relative z-30">
        {/* Start Zone: Student Speaking Status / Quick Whiteboard button on desktop */}
        <div className="hidden md:flex items-center gap-2 min-w-[140px]">
          {isHost ? (
            <button
              type="button"
              onClick={() => onToggleWhiteboard(!room.whiteboardActive)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                room.whiteboardActive
                  ? 'bg-[#a8c7fa] text-[#062e6f]'
                  : 'bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3]'
              }`}
            >
              <PenSquare className="w-4 h-4" />
              <span>{room.whiteboardActive ? 'بستن تخته' : 'تخته استاد'}</span>
            </button>
          ) : (
            <span className="text-xs text-[#c4c7c5] truncate">
              {canToggleMic
                ? localParticipant.micOn
                  ? 'میکروفون باز است'
                  : 'مجاز به صحبت هستید'
                : localParticipant.handRaised
                  ? 'در انتظار اجازه استاد...'
                  : 'برای صحبت دست بلند کنید'}
            </span>
          )}
        </div>

        {/* Center Zone: Floating Pill Dock matching Screenshots 1–5 (Android 360px friendly) */}
        <div className="relative mx-auto flex items-center gap-1 sm:gap-2 px-1.5 sm:px-3 py-1.5 rounded-full bg-[#1e1f20] border border-white/6 shadow-[0_8px_28px_rgba(0,0,0,0.45)] max-w-full">
          {/* Reaction Picker Popover (Exact match to Screenshot 4) */}
          <AnimatePresence>
            {reactionBarOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#28292a] border border-white/10 shadow-2xl"
              >
                {REACTION_EMOJIS.map((emoji) => (
                  <motion.button
                    key={emoji}
                    type="button"
                    whileHover={{ scale: 1.25 }}
                    whileTap={{ scale: 0.9 }}
                    aria-label={`ارسال واکنش ${emoji}`}
                    onClick={() => onSendReaction(emoji)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xl hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {emoji}
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* 1. Split Mic Pill (Screenshots 1–5) */}
          <div
            className={`relative flex items-center rounded-full h-11 overflow-hidden transition-colors ${
              localParticipant.micOn
                ? 'bg-[#333537] text-[#e3e3e3]'
                : 'bg-[#601410] text-[#f9dedc]'
            }`}
          >
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="تنظیمات میکروفون"
              className="hidden sm:flex items-center justify-center w-6 h-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={
                !canToggleMic
                  ? 'میکروفون قفل است — ابتدا دست خود را بلند کنید'
                  : localParticipant.micOn
                    ? 'خاموش کردن میکروفون'
                    : 'روشن کردن میکروفون'
              }
              title={
                !canToggleMic
                  ? 'ابتدا دست خود را بلند کنید'
                  : localParticipant.micOn
                    ? 'بستن میکروفون (Ctrl+D)'
                    : 'باز کردن میکروفون (Ctrl+D)'
              }
              className="relative flex items-center justify-center w-11 h-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <span className="w-5 h-5">
                {localParticipant.micOn ? <MicIcon /> : <MicOffIcon />}
              </span>
              {!canToggleMic && (
                <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-[#131314] text-[#fdd663] flex items-center justify-center">
                  <Lock className="w-2.5 h-2.5" />
                </span>
              )}
            </button>
          </div>

          {/* 2. Split Camera Pill (Screenshots 1–5) */}
          <div
            className={`flex items-center rounded-full h-11 overflow-hidden transition-colors ${
              localParticipant.camOn
                ? 'bg-[#333537] text-[#e3e3e3]'
                : 'bg-[#601410] text-[#f9dedc]'
            }`}
          >
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="تنظیمات دوربین"
              className="hidden sm:flex items-center justify-center w-6 h-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleCam}
              aria-label={localParticipant.camOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}
              title={localParticipant.camOn ? 'بستن دوربین (Ctrl+E)' : 'باز کردن دوربین (Ctrl+E)'}
              className="flex items-center justify-center w-11 h-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <span className="w-5 h-5">
                {localParticipant.camOn ? <VideoCamIcon /> : <VideoCamOffIcon />}
              </span>
            </button>
          </div>

          {/* 3. Present Screen */}
          <button
            type="button"
            onClick={onToggleScreenShare}
            aria-label={localParticipant.isPresenting ? 'توقف اشتراک صفحه' : 'اشتراک صفحه نمایش'}
            title="اشتراک صفحه نمایش"
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              localParticipant.isPresenting
                ? 'bg-[#a8c7fa] text-[#062e6f]'
                : 'bg-[#333537] hover:bg-[#3c4043] text-[#e3e3e3]'
            }`}
          >
            <span className="w-5 h-5">
              <PresentToAllIcon />
            </span>
          </button>

          {/* 4. Reactions */}
          <button
            type="button"
            onClick={() => setReactionBarOpen((prev) => !prev)}
            aria-label="ارسال واکنش"
            aria-expanded={reactionBarOpen}
            title="ارسال واکنش"
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              reactionBarOpen
                ? 'bg-[#a8c7fa] text-[#062e6f]'
                : 'bg-[#333537] hover:bg-[#3c4043] text-[#e3e3e3]'
            }`}
          >
            <span className="w-5 h-5">
              <MoodReactionIcon />
            </span>
          </button>

          {/* 5. Captions (Desktop) */}
          <button
            type="button"
            onClick={() => setCaptionsOn((prev) => !prev)}
            aria-label="زیرنویس زنده"
            aria-pressed={captionsOn}
            title="زیرنویس زنده"
            className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition-colors cursor-pointer ${
              captionsOn
                ? 'bg-[#a8c7fa] text-[#062e6f]'
                : 'bg-[#333537] hover:bg-[#3c4043] text-[#e3e3e3]'
            }`}
          >
            <span className="w-5 h-5">
              <CaptionsIcon />
            </span>
          </button>

          {/* 6. Raise Hand (Active Pale Blue matching Screenshot 3) */}
          <button
            type="button"
            onClick={onToggleHand}
            aria-label={localParticipant.handRaised ? 'پایین آوردن دست' : 'بلند کردن دست'}
            aria-pressed={localParticipant.handRaised}
            title={localParticipant.handRaised ? 'پایین آوردن دست' : 'بلند کردن دست'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              localParticipant.handRaised
                ? 'bg-[#a8c7fa] text-[#062e6f]'
                : 'bg-[#333537] hover:bg-[#3c4043] text-[#e3e3e3]'
            }`}
          >
            <span className="w-5 h-5">
              <RaiseHandIcon />
            </span>
          </button>

          {/* 7. More Options Menu (Exact match to Screenshot 2) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="گزینه‌های بیشتر"
              aria-expanded={moreMenuOpen}
              title="گزینه‌های بیشتر"
              className={`w-10 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                moreMenuOpen
                  ? 'bg-[#a8c7fa] text-[#062e6f]'
                  : 'bg-[#333537] hover:bg-[#3c4043] text-[#e3e3e3]'
              }`}
            >
              <span className="w-5 h-5">
                <MoreVertIcon />
              </span>
            </button>

            <AnimatePresence>
              {moreMenuOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-64 rounded-2xl bg-[#1e1f20] border border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.65)] py-2 z-50"
                >
                  {isHost && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onToggleWhiteboard(!room.whiteboardActive);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                    >
                      <PenSquare className="w-[18px] h-[18px] text-[#a8c7fa]" />
                      <span>{room.whiteboardActive ? 'بستن تخته هوشمند' : 'تخته هوشمند استاد'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setLayoutModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                  >
                    <span className="w-[18px] h-[18px] text-[#c4c7c5]">
                      <LayoutGridIcon />
                    </span>
                    <span>تنظیم نما ({toPersianDigits(maxTiles)} کاشی)</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleFullscreen();
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-[18px] h-[18px] text-[#c4c7c5]" />
                    ) : (
                      <Maximize2 className="w-[18px] h-[18px] text-[#c4c7c5]" />
                    )}
                    <span>{isFullscreen ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleTab('effects');
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                  >
                    <Sparkles className="w-[18px] h-[18px] text-[#c4c7c5]" />
                    <span>پس‌زمینه‌ها و جلوه‌ها</span>
                  </button>

                  {onSwitchCamera && localParticipant.camOn && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onSwitchCamera();
                      }}
                      className="sm:hidden w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                    >
                      <RefreshCcw className="w-[18px] h-[18px] text-[#a8c7fa]" />
                      <span>چرخش دوربین (جلو / عقب)</span>
                    </button>
                  )}

                  <div className="my-1.5 border-t border-white/10" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleTab('chat');
                    }}
                    className="sm:hidden w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                  >
                    <span className="w-[18px] h-[18px] text-[#c4c7c5]">
                      <ChatBubbleIcon />
                    </span>
                    <span>پیام‌های کلاس ({toPersianDigits(room.chatMessages.length)})</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleTab('activities');
                    }}
                    className="sm:hidden w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                  >
                    <span className="w-[18px] h-[18px] text-[#c4c7c5]">
                      <ActivitiesIcon />
                    </span>
                    <span>فعالیت‌ها و نظرسنجی</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#e3e3e3] hover:bg-white/10 text-right cursor-pointer"
                  >
                    <Settings className="w-[18px] h-[18px] text-[#c4c7c5]" />
                    <span>تنظیمات</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 8. Leave Call Red Pill (Screenshots 1–5) */}
          <div className="relative">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                if (isHost && room.participants.length > 1) {
                  setLeaveMenuOpen((prev) => !prev);
                } else {
                  onLeaveCall();
                }
              }}
              aria-label="خروج از تماس"
              title="ترک کلاس"
              className="w-14 sm:w-16 h-11 rounded-full bg-[#dc362e] hover:bg-[#c5221f] text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
            >
              <span className="w-6 h-6">
                <CallEndIcon />
              </span>
            </motion.button>

            <AnimatePresence>
              {leaveMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="absolute bottom-full left-0 mb-3 w-52 rounded-2xl bg-[#1e1f20] border border-white/10 shadow-2xl p-1.5 z-50"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveMenuOpen(false);
                      onLeaveCall();
                    }}
                    className="w-full text-right px-3 py-2.5 rounded-xl text-sm text-[#e3e3e3] hover:bg-white/10 cursor-pointer"
                  >
                    فقط خروج من
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveMenuOpen(false);
                      onEndMeetingForAll();
                    }}
                    className="w-full text-right px-3 py-2.5 rounded-xl text-sm font-medium text-[#f28b82] hover:bg-[#dc362e]/20 cursor-pointer"
                  >
                    پایان کلاس برای همه
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* End Zone: Side Panel Icons matching Screenshots 1–5 */}
        <div className="hidden sm:flex items-center justify-end gap-1 min-w-[140px]">
          <button
            type="button"
            onClick={() => toggleTab('chat')}
            aria-label="چت با همه"
            aria-pressed={sidebarTab === 'chat'}
            title="پیام‌های داخل تماس"
            className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              sidebarTab === 'chat'
                ? 'bg-[#a8c7fa]/20 text-[#a8c7fa]'
                : 'text-[#e3e3e3] hover:bg-white/10'
            }`}
          >
            <span className="w-5 h-5">
              <ChatBubbleIcon />
            </span>
            {unreadChats > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#a8c7fa] text-[#062e6f] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {toPersianDigits(unreadChats)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleTab('activities')}
            aria-label="فعالیت‌ها"
            aria-pressed={sidebarTab === 'activities'}
            title="فعالیت‌ها (تخته هوشمند، نظرسنجی، پرسش و پاسخ)"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              sidebarTab === 'activities'
                ? 'bg-[#a8c7fa]/20 text-[#a8c7fa]'
                : 'text-[#e3e3e3] hover:bg-white/10'
            }`}
          >
            <span className="w-5 h-5">
              <ActivitiesIcon />
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleTab('people')}
            aria-label="کنترل‌های میزبان و افراد"
            aria-pressed={sidebarTab === 'people'}
            title="افراد و کنترل‌های میزبان"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              sidebarTab === 'people'
                ? 'bg-[#a8c7fa]/20 text-[#a8c7fa]'
                : 'text-[#e3e3e3] hover:bg-white/10'
            }`}
          >
            <span className="w-5 h-5">
              <ShieldHostIcon />
            </span>
          </button>
        </div>
      </footer>

      <LayoutModal
        open={layoutModalOpen}
        layoutMode={layoutMode}
        maxTiles={maxTiles}
        onChangeLayout={setLayoutMode}
        onChangeMaxTiles={setMaxTiles}
        onClose={() => setLayoutModalOpen(false)}
      />
    </div>
  );
};
