import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Lock,
  Maximize2,
  Minimize2,
  PenSquare,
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
  WhiteboardStroke,
} from '../shared/types.ts';
import { canParticipantToggleMic } from '../shared/roomLogic.ts';
import { buildPaginatedStage } from '../utils/meetLayout.ts';
import { formatMeetClock, toPersianDigits } from '../utils/persianTime.ts';
import { ParticipantTile } from './ParticipantTile.tsx';
import { ClassroomSidebars } from './ClassroomSidebars.tsx';
import { WhiteboardStage } from './WhiteboardStage.tsx';
import { LayoutModal } from './MeetModals.tsx';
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
  visualEffects: VisualEffectsConfig;
  toastMessage: string | null;
  onToggleMic: () => void;
  onToggleCam: () => void;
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
  onClearWhiteboard: () => void;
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
  visualEffects,
  toastMessage,
  onToggleMic,
  onToggleCam,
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
  onClearWhiteboard,
  onOpenEffects,
  onOpenSettings,
  onLeaveCall,
  onEndMeetingForAll,
}) => {
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('none');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('auto');
  const [maxTiles, setMaxTiles] = useState<number>(16);
  const [page, setPage] = useState<number>(0);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [layoutModalOpen, setLayoutModalOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [reactionBarOpen, setReactionBarOpen] = useState(false);
  const [leaveMenuOpen, setLeaveMenuOpen] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [captionLine, setCaptionLine] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [clock, setClock] = useState(() => formatMeetClock(new Date()));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const lastSeenMsgCountRef = useRef(room.chatMessages.length);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const localParticipant: Participant = useMemo(
    () =>
      room.participants.find((p) => p.id === localParticipantId) ?? {
        id: localParticipantId,
        name: 'شما',
        role: 'student',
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

  // Clock ticker
  useEffect(() => {
    const timer = window.setInterval(() => setClock(formatMeetClock(new Date())), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Track unread chat messages when chat drawer is closed
  useEffect(() => {
    if (sidebarTab === 'chat') {
      lastSeenMsgCountRef.current = room.chatMessages.length;
      setUnreadChats(0);
    } else if (room.chatMessages.length > lastSeenMsgCountRef.current) {
      setUnreadChats(room.chatMessages.length - lastSeenMsgCountRef.current);
    }
  }, [room.chatMessages.length, sidebarTab]);

  // Keyboard shortcuts (Ctrl+D mic, Ctrl+E camera)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        onToggleMic();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        onToggleCam();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onToggleMic, onToggleCam]);

  // Live Captions via Web Speech API
  useEffect(() => {
    if (!captionsOn) {
      setCaptionLine('');
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setCaptionLine('زیرنویس زنده فعال شد (در این مرورگر تشخیص گفتار پشتیبانی نمی‌شود).');
      return;
    }
    type SpeechRecInstance = {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const recognition = new (SpeechRec as new () => SpeechRecInstance)();
    recognition.lang = 'fa-IR';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const idx = event.results.length - 1;
      const transcript = event.results[idx]?.[0]?.transcript ?? '';
      if (transcript) setCaptionLine(transcript);
    };
    recognition.onerror = () => {
      setCaptionLine('در انتظار دریافت صدا برای زیرنویس زنده...');
    };
    try {
      recognition.start();
    } catch {
      // ignore
    }
    return () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };
  }, [captionsOn]);

  const effectiveMaxTiles = isMobile ? Math.min(maxTiles, 6) : maxTiles;
  const presentationParticipant = room.participants.find((participant) => participant.isPresenting);
  const usePresentationSpotlight =
    Boolean(presentationParticipant) && layoutMode === 'auto' && !room.whiteboardActive;

  const stage = useMemo(
    () =>
      buildPaginatedStage({
        participants: room.participants,
        localId: localParticipantId,
        pinnedId: usePresentationSpotlight ? null : pinnedId,
        layoutMode: usePresentationSpotlight ? 'spotlight' : layoutMode,
        maxTiles: effectiveMaxTiles,
        page,
      }),
    [
      room.participants,
      localParticipantId,
      pinnedId,
      layoutMode,
      usePresentationSpotlight,
      effectiveMaxTiles,
      page,
    ],
  );

  const displayColumns = isMobile
    ? stage.visibleParticipants.length <= 2
      ? 1
      : 2
    : stage.grid.columns;
  const displayRows = isMobile
    ? Math.max(1, Math.ceil(stage.visibleParticipants.length / Math.max(1, displayColumns)))
    : stage.grid.rows;

  // Clamp page if participants leave
  useEffect(() => {
    if (page > stage.totalPages - 1) {
      setPage(Math.max(0, stage.totalPages - 1));
    }
  }, [page, stage.totalPages]);

  const toggleTab = (tab: Exclude<SidebarTab, 'none'>) => {
    setSidebarTab((prev) => (prev === tab ? 'none' : tab));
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
    >
      {/* Compact Top Bar for Mobile & Desktop Status */}
      <header>
        <div>
          <span>{room.title}</span>
          <span>·</span>
          <span dir="ltr">
            {room.roomId}
          </span>
        </div>

        <div>
          {!isHost && (
            <span
            >
              {canToggleMic
                ? localParticipant.micOn
                  ? 'میکروفون باز است'
                  : 'استاد اجازه صحبت داد — میکروفون را بزنید'
                : localParticipant.handRaised
                  ? 'در انتظار اجازه استاد...'
                  : 'برای صحبت دست خود را بلند کنید'}
            </span>
          )}
          <button
            type="button"
            onClick={handleCopyCode}
            title="کپی کد کلاس"
          >
            {copiedCode ? 'کپی شد' : room.roomId}
          </button>
        </div>
      </header>

      {/* Top Active Presentation / Toast Overlay */}
      <div>
        {localParticipant.isPresenting && (
          <div>
            <span>در حال اشتراک‌گذاری صفحه با کلاس هستید</span>
            <button
              type="button"
              onClick={onToggleScreenShare}
            >
              توقف ارائه
            </button>
          </div>
        )}

        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Stage + Optional Floating Right/Left Sidebar */}
      <main
      >
        {/* Video / Whiteboard Canvas Area */}
        <div>
          {room.whiteboardActive ? (
            <div>
              <div>
                <WhiteboardStage
                  strokes={room.whiteboardStrokes}
                  localId={localParticipantId}
                  canControl={isHost}
                  onAddStroke={onAddWhiteboardStroke}
                  onClearBoard={onClearWhiteboard}
                  onCloseBoard={() => onToggleWhiteboard(false)}
                />
              </div>
              <div>
                {room.participants.slice(0, 6).map((p) => (
                  <div key={p.id}>
                    <ParticipantTile
                      participant={p}
                      isLocal={p.id === localParticipantId}
                      isViewerHost={isHost}
                      isPinned={pinnedId === p.id}
                      stream={getStreamForParticipant(p)}
                      visualEffects={visualEffects}
                      compact
                      onTogglePin={handleTogglePin}
                      onHostMute={onMuteParticipant}
                      onHostGrantMic={onGrantMic}
                      onHostRevokeMic={onRevokeMic}
                      onHostRemove={onRemoveParticipant}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : stage.stageParticipant ? (
            /* Spotlight or Sidebar Mode */
            <div>
              <div>
                <ParticipantTile
                  participant={stage.stageParticipant}
                  isLocal={stage.stageParticipant.id === localParticipantId}
                  isViewerHost={isHost}
                  isPinned={pinnedId === stage.stageParticipant.id}
                  stream={getStreamForParticipant(stage.stageParticipant)}
                  visualEffects={visualEffects}
                  onTogglePin={handleTogglePin}
                  onHostMute={onMuteParticipant}
                  onHostGrantMic={onGrantMic}
                  onHostRevokeMic={onRevokeMic}
                  onHostRemove={onRemoveParticipant}
                />
              </div>

              {stage.visibleParticipants.length > 0 && (
                <div>
                  {stage.visibleParticipants.map((p) => (
                    <div key={p.id}>
                      <ParticipantTile
                        participant={p}
                        isLocal={p.id === localParticipantId}
                        isViewerHost={isHost}
                        isPinned={pinnedId === p.id}
                        stream={getStreamForParticipant(p)}
                        visualEffects={visualEffects}
                        compact
                        onTogglePin={handleTogglePin}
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
                    onHostMute={onMuteParticipant}
                    onHostGrantMic={onGrantMic}
                    onHostRevokeMic={onRevokeMic}
                    onHostRemove={onRemoveParticipant}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Pagination Pill for 10+ / Overflow Participants */}
          {stage.totalPages > 1 && !room.whiteboardActive && (
            <div>
              <button
                type="button"
                aria-label="صفحه قبلی شرکت‌کنندگان"
                disabled={stage.currentPage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ChevronRight />
              </button>
              <span>
                صفحه {toPersianDigits(stage.currentPage + 1)} از {toPersianDigits(stage.totalPages)}
              </span>
              <button
                type="button"
                aria-label="صفحه بعدی شرکت‌کنندگان"
                disabled={stage.currentPage >= stage.totalPages - 1}
                onClick={() => setPage((p) => Math.min(stage.totalPages - 1, p + 1))}
              >
                <ChevronLeft />
              </button>
            </div>
          )}

          {usePresentationSpotlight && presentationParticipant && (
            <div role="group" aria-label="شرکت‌کنندگان کلاس">
              {room.participants
                .filter((participant) => participant.id !== presentationParticipant.id)
                .slice(0, 5)
                .map((participant) => (
                  <div key={participant.id}>
                    <ParticipantTile
                      participant={participant}
                      isLocal={participant.id === localParticipantId}
                      isViewerHost={isHost}
                      isPinned={pinnedId === participant.id}
                      stream={getStreamForParticipant(participant)}
                      visualEffects={visualEffects}
                      compact
                      onTogglePin={handleTogglePin}
                      onHostMute={onMuteParticipant}
                      onHostGrantMic={onGrantMic}
                      onHostRevokeMic={onRevokeMic}
                      onHostRemove={onRemoveParticipant}
                    />
                  </div>
                ))}
            </div>
          )}

          {/* Floating Emoji Reactions */}
          <div>
            {reactions.map((rx) => (
              <div
                key={rx.id}
              >
                <span>{rx.emoji}</span>
                <span>
                  {rx.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* Live Captions Bar */}
          {captionsOn && (
            <div>
              <div>
                {captionLine || 'در حال گوش دادن برای نمایش زیرنویس زنده...'}
              </div>
            </div>
          )}
        </div>

        {/* Google Meet Floating Side Panel */}
        <ClassroomSidebars
          activeTab={sidebarTab}
          room={room}
          localParticipant={localParticipant}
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

      {/* Bottom Google Meet Control Dock */}
      <footer>
        {/* Start Zone: Clock & Meeting Code */}
        <div>
          <span>{clock}</span>
          <span>·</span>
          <button
            type="button"
            onClick={handleCopyCode}
            title="کپی کد کلاس"
          >
            <span dir="ltr">
              {room.roomId}
            </span>
            {copiedCode ? (
              <Check />
            ) : (
              <Copy />
            )}
          </button>
        </div>

        {/* Center Zone: Ergonomic Meet Control Dock */}
        <div>
          {/* Reaction Picker Popover */}
          <AnimatePresence>
            {reactionBarOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.92 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              >
                {REACTION_EMOJIS.map((emoji) => (
                  <motion.button
                    key={emoji}
                    type="button"
                    whileHover={{ scale: 1.25 }}
                    whileTap={{ scale: 0.9 }}
                    aria-label={`ارسال واکنش ${emoji}`}
                    onClick={() => onSendReaction(emoji)}
                  >
                    {emoji}
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* 1. Microphone (Enforces Raise-Hand Permission for Students) */}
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
                ? 'برای صحبت ابتدا دست خود را بلند کنید تا استاد اجازه بدهد'
                : localParticipant.micOn
                  ? 'بستن میکروفون (Ctrl+D)'
                  : 'باز کردن میکروفون (Ctrl+D)'
            }
          >
            {localParticipant.micOn ? (
              <MicIcon />
            ) : (
              <MicOffIcon />
            )}
            {!canToggleMic && (
              <span>
                <Lock />
              </span>
            )}
          </button>

          {/* 2. Camera */}
          <button
            type="button"
            onClick={onToggleCam}
            aria-label={localParticipant.camOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}
            title={localParticipant.camOn ? 'بستن دوربین (Ctrl+E)' : 'باز کردن دوربین (Ctrl+E)'}
          >
            {localParticipant.camOn ? (
              <VideoCamIcon />
            ) : (
              <VideoCamOffIcon />
            )}
          </button>

          {/* 3. Captions (Desktop) */}
          <button
            type="button"
            onClick={() => setCaptionsOn((prev) => !prev)}
            aria-label="زیرنویس زنده"
            aria-pressed={captionsOn}
            title="زیرنویس زنده"
          >
            <CaptionsIcon />
          </button>

          {/* 4. Emoji Reactions */}
          <button
            type="button"
            onClick={() => setReactionBarOpen((prev) => !prev)}
            aria-label="ارسال واکنش"
            aria-expanded={reactionBarOpen}
            title="ارسال واکنش"
          >
            <MoodReactionIcon />
          </button>

          {/* 5. Present Screen */}
          <button
            type="button"
            onClick={onToggleScreenShare}
            aria-label={localParticipant.isPresenting ? 'توقف اشتراک صفحه' : 'اشتراک صفحه نمایش'}
            title="اشتراک صفحه نمایش"
          >
            <PresentToAllIcon />
          </button>

          {/* 6. Raise Hand */}
          <button
            type="button"
            onClick={onToggleHand}
            aria-label={localParticipant.handRaised ? 'پایین آوردن دست' : 'بلند کردن دست'}
            aria-pressed={localParticipant.handRaised}
            title={localParticipant.handRaised ? 'پایین آوردن دست' : 'بلند کردن دست'}
          >
            <RaiseHandIcon />
          </button>

          {/* Mobile Quick People Button inside Dock */}
          <button
            type="button"
            onClick={() => toggleTab('people')}
            aria-label={`نمایش همه افراد (${room.participants.length})`}
          >
            <PeopleIcon />
            <span>
              {toPersianDigits(room.participants.length)}
            </span>
          </button>

          {/* 7. More Options */}
          <div>
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="گزینه‌های بیشتر"
              aria-expanded={moreMenuOpen}
              title="گزینه‌های بیشتر"
            >
              <MoreVertIcon />
            </button>

            <AnimatePresence>
              {moreMenuOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleTab('chat');
                    }}
                  >
                    <ChatBubbleIcon />
                    <span>پیام‌های کلاس ({toPersianDigits(room.chatMessages.length)})</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setReactionBarOpen(true);
                    }}
                  >
                    <MoodReactionIcon />
                    <span>ارسال واکنش</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleTab('activities');
                    }}
                  >
                    <ActivitiesIcon />
                    <span>نظرسنجی و پرسش و پاسخ</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenEffects();
                    }}
                  >
                    <Sparkles />
                    <span>جلوه‌های بصری و انیمیشن‌ها</span>
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onToggleWhiteboard(!room.whiteboardActive);
                      }}
                    >
                      <PenSquare />
                      <span>{room.whiteboardActive ? 'بستن تخته سفید استاد' : 'تخته سفید استاد'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setLayoutModalOpen(true);
                    }}
                  >
                    <LayoutGridIcon />
                    <span>تغییر چیدمان ({toPersianDigits(maxTiles)} کاشی)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      toggleFullscreen();
                    }}
                  >
                    {isFullscreen ? (
                      <Minimize2 />
                    ) : (
                      <Maximize2 />
                    )}
                    <span>{isFullscreen ? 'خروج از تمام صفحه' : 'تمام صفحه'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenSettings();
                    }}
                  >
                    <Settings />
                    <span>تنظیمات و افکت‌های صوتی</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 8. Leave Call (Exact Meet Red Pill) */}
          <div>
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
            >
              <CallEndIcon />
            </motion.button>

            <AnimatePresence>
              {leaveMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveMenuOpen(false);
                      onLeaveCall();
                    }}
                  >
                    فقط خروج من از کلاس
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveMenuOpen(false);
                      onEndMeetingForAll();
                    }}
                  >
                    پایان کلاس برای همه
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* End Zone: Desktop Meet Utility Icons (Hidden on Mobile where Dock/More handles them) */}
        <div>
          <button
            type="button"
            onClick={() => toggleTab('details')}
            aria-label="جزئیات جلسه"
            aria-pressed={sidebarTab === 'details'}
            title="جزئیات کلاس"
          >
            <InfoOutlineIcon />
          </button>

          <button
            type="button"
            onClick={() => toggleTab('people')}
            aria-label={`نمایش همه افراد (${room.participants.length})`}
            aria-pressed={sidebarTab === 'people'}
            title="شرکت‌کنندگان"
          >
            <PeopleIcon />
            <span
              data-testid="participant-count-badge"
            >
              {toPersianDigits(room.participants.length)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleTab('chat')}
            aria-label="چت با همه"
            aria-pressed={sidebarTab === 'chat'}
            title="پیام‌های کلاس"
          >
            <ChatBubbleIcon />
            {unreadChats > 0 && (
              <span>
                {toPersianDigits(unreadChats)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleTab('activities')}
            aria-label="فعالیت‌ها"
            aria-pressed={sidebarTab === 'activities'}
            title="فعالیت‌ها (تخته سفید، نظرسنجی، پرسش و پاسخ)"
          >
            <ActivitiesIcon />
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
