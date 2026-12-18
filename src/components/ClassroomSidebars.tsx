import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  HelpCircle,
  Lock,
  MessageSquare,
  MicOff,
  PenSquare,
  Pin,
  Plus,
  Search,
  Send,
  Shield,
  ThumbsUp,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ClassroomPoll,
  Participant,
  QuestionItem,
  RoomSettings,
  RoomSnapshot,
  SidebarTab,
  VisualEffectsConfig,
} from '../shared/types.ts';
import { MicIcon, MicOffIcon, RaiseHandIcon } from './MeetIcons.tsx';
import { EffectsPanelContent } from './VisualEffectsModal.tsx';
import { formatChatTimestamp, getInitialChar, toPersianDigits } from '../utils/persianTime.ts';

interface ClassroomSidebarsProps {
  activeTab: SidebarTab;
  room: RoomSnapshot;
  localParticipant: Participant;
  localStream?: MediaStream | null;
  visualEffects: VisualEffectsConfig;
  onChangeVisualEffects: (next: VisualEffectsConfig) => void;
  onClose: () => void;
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
}

export const ClassroomSidebars: React.FC<ClassroomSidebarsProps> = ({
  activeTab,
  room,
  localParticipant,
  localStream,
  visualEffects,
  onChangeVisualEffects,
  onClose,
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
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [chatText, setChatText] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [activitySubTab, setActivitySubTab] = useState<'menu' | 'polls' | 'qa'>('menu');

  // Poll form state
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  // Q&A input state
  const [qaInput, setQaInput] = useState('');

  const isHost = localParticipant.role === 'host';

  const raisedHands = useMemo(
    () =>
      room.participants
        .filter((p) => p.handRaised)
        .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0)),
    [room.participants],
  );

  const filteredParticipants = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? room.participants.filter((p) => p.name.toLowerCase().includes(q))
      : room.participants;
    return [...list].sort((a, b) => {
      if (a.role !== b.role) return a.role === 'host' ? -1 : 1;
      if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });
  }, [room.participants, searchTerm]);

  const pinnedMessage = useMemo(
    () => room.chatMessages.find((m) => m.pinned) ?? null,
    [room.chatMessages],
  );

  const inviteUrl = `${window.location.origin}/?room=${room.roomId}`;

  const copyInvite = () => {
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const titleByTab: Record<Exclude<SidebarTab, 'none'>, string> = {
    details: 'جزئیات کلاس',
    people: `افراد`,
    chat: 'پیام‌های داخل تماس',
    activities: 'فعالیت‌ها',
    effects: 'پس‌زمینه‌ها و جلوه‌ها',
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const handleCreatePollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleanOpts.length < 2) return;
    onCreatePoll(pollQuestion.trim(), cleanOpts);
    setPollQuestion('');
    setPollOptions(['', '']);
    setCreatingPoll(false);
  };

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaInput.trim()) return;
    onAskQuestion(qaInput.trim());
    setQaInput('');
  };

  return (
    <AnimatePresence>
      {activeTab !== 'none' && (
        <motion.aside
          key="classroom-sidebar"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          aria-label={titleByTab[activeTab]}
          className="fixed inset-x-0 bottom-0 top-12 z-40 pb-[env(safe-area-inset-bottom)] sm:pb-0 sm:static sm:inset-auto sm:z-auto w-auto sm:w-[360px] shrink-0 flex flex-col bg-[#1e1f20] text-[#e3e3e3] rounded-t-3xl rounded-b-none sm:rounded-2xl border border-white/8 shadow-2xl overflow-hidden"
        >
          {/* Embedded Screenshot 5 Effects Panel */}
          {activeTab === 'effects' ? (
            <EffectsPanelContent
              effects={visualEffects}
              userName={localParticipant.name}
              localStream={localStream}
              camOn={localParticipant.camOn}
              onChangeEffects={onChangeVisualEffects}
              onClose={onClose}
            />
          ) : (
            <>
              {/* Sidebar Header */}
              <div className="flex items-center justify-between px-5 pt-4 pb-3 shrink-0">
                <h2 className="text-[17px] font-medium text-[#e3e3e3]">
                  {titleByTab[activeTab]}
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن پنل کناری"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* TAB 1: DETAILS */}
              {activeTab === 'details' && (
                <div className="flex-1 overflow-y-auto meet-scroll px-5 pb-5 space-y-5">
                  <div>
                    <h3 className="text-xs font-medium text-[#c4c7c5] mb-1">عنوان جلسه</h3>
                    <p className="text-sm font-medium text-white">{room.title}</p>
                  </div>

                  <div className="border-t border-white/10 pt-4 space-y-2.5">
                    <h3 className="text-xs font-medium text-[#c4c7c5]">اطلاعات پیوستن</h3>
                    <p
                      dir="ltr"
                      className="text-xs font-mono text-[#e3e3e3] bg-[#28292a] rounded-xl px-3 py-2.5 break-all select-all"
                    >
                      {inviteUrl}
                    </p>
                    <button
                      type="button"
                      onClick={copyInvite}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium text-[#a8c7fa] hover:bg-[#a8c7fa]/10 transition-colors cursor-pointer"
                    >
                      {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedInvite ? 'لینک دعوت کپی شد' : 'کپی اطلاعات پیوستن'}</span>
                    </button>
                  </div>

                  <div className="rounded-2xl bg-[#28292a] p-4 space-y-2 text-xs text-[#c4c7c5]">
                    <p className="text-sm font-medium text-[#e3e3e3]">وضعیت کلاس مجازی</p>
                    <p>
                      تعداد افراد حاضر:{' '}
                      <strong className="text-white tabular-nums">
                        {toPersianDigits(room.participants.length)} نفر
                      </strong>{' '}
                      (ظرفیت تا ۱۰۰ نفر)
                    </p>
                    <p>
                      میزبان فعلی:{' '}
                      <strong className="text-white">{room.settings.hostName || 'تعیین نشده'}</strong>
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#28292a] p-4 space-y-1.5 text-xs text-[#c4c7c5]">
                    <p className="text-[11px] text-[#8e918f]">سازندگان</p>
                    <p className="text-sm font-medium text-white">سید . حامد . صدرا</p>
                  </div>
                </div>
              )}

              {/* TAB 2: PEOPLE & HOST CONTROLS */}
              {activeTab === 'people' && (
                <div className="flex-1 min-h-0 flex flex-col px-4 pb-4">
                  <div className="space-y-3 shrink-0 pb-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={copyInvite}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full bg-[#a8c7fa]/15 hover:bg-[#a8c7fa]/25 text-[#a8c7fa] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>{copiedInvite ? 'کپی شد' : 'افزودن افراد'}</span>
                      </button>
                      {isHost && (
                        <button
                          type="button"
                          onClick={onMuteAll}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <MicOff className="w-4 h-4" />
                          <span>بستن صدای همه</span>
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-[#c4c7c5] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <label htmlFor="search-people-input" className="sr-only">
                        جستجوی شرکت‌کننده
                      </label>
                      <input
                        id="search-people-input"
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="جستجوی افراد"
                        className="w-full rounded-full bg-[#28292a] border border-white/10 pr-10 pl-4 py-2 text-sm text-[#e3e3e3] placeholder:text-[#8e918f] focus:border-[#a8c7fa] outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto meet-scroll space-y-4">
                    {/* Raised Hands Queue */}
                    {raisedHands.length > 0 && (
                      <section
                        aria-label="دست‌های بالا رفته"
                        className="rounded-2xl bg-[#2c6a38]/25 border border-[#81c995]/25 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#81c995]">
                            <span className="w-4 h-4">
                              <RaiseHandIcon />
                            </span>
                            دست‌های بالا ({toPersianDigits(raisedHands.length)})
                          </span>
                          {isHost && (
                            <button
                              type="button"
                              onClick={onLowerAllHands}
                              className="text-[11px] text-[#c4c7c5] hover:text-white cursor-pointer"
                            >
                              پایین آوردن همه
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {raisedHands.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 rounded-xl bg-[#1e1f20]/70 px-2.5 py-1.5"
                            >
                              <span className="text-xs font-medium text-white truncate">
                                {p.name}
                              </span>
                              {isHost && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onGrantMic(p.id)}
                                    className="px-2 py-1 rounded-full bg-[#81c995] text-[#0a3818] text-[11px] font-medium cursor-pointer"
                                  >
                                    اجازه صحبت
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onLowerHand(p.id)}
                                    className="px-2 py-1 rounded-full bg-white/10 text-[#e3e3e3] text-[11px] cursor-pointer"
                                  >
                                    رد
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Host Controls */}
                    {isHost && (
                      <section
                        aria-label="کنترل‌های میزبان"
                        className="rounded-2xl bg-[#28292a] p-3.5 space-y-3"
                      >
                        <div className="flex items-center gap-2 text-xs font-medium text-[#a8c7fa]">
                          <Shield className="w-4 h-4" />
                          <span>کنترل‌های میزبان</span>
                        </div>
                        {(
                          [
                            {
                              label: 'صحبت آزاد همه',
                              checked: room.settings.allowMicToggle,
                              key: 'allowMicToggle' as const,
                            },
                            {
                              label: 'ارسال پیام در چت',
                              checked: room.settings.allowChat,
                              key: 'allowChat' as const,
                            },
                            {
                              label: 'اشتراک صفحه نمایش',
                              checked: room.settings.allowScreenShare,
                              key: 'allowScreenShare' as const,
                            },
                            {
                              label: 'قفل کردن ورود جدید',
                              checked: room.settings.isLocked,
                              key: 'isLocked' as const,
                              icon: <Lock className="w-3.5 h-3.5 text-[#c4c7c5]" />,
                            },
                          ]
                        ).map((item) => (
                          <div key={item.key} className="flex items-center justify-between gap-3">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#e3e3e3]">
                              {item.icon}
                              {item.label}
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={item.checked}
                              aria-label={item.label}
                              data-checked={item.checked}
                              onClick={() => onUpdateSettings({ [item.key]: !item.checked })}
                              className="meet-switch"
                            >
                              <span className="meet-switch-thumb" />
                            </button>
                          </div>
                        ))}
                      </section>
                    )}

                    {/* Participants List */}
                    <section aria-label="فهرست افراد حاضر" className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#c4c7c5] px-1 tabular-nums">
                        در تماس ({toPersianDigits(filteredParticipants.length)})
                      </p>
                      {filteredParticipants.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 rounded-xl px-2 py-2 hover:bg-white/5 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-medium shrink-0"
                              style={{ backgroundColor: p.avatarColor }}
                            >
                              {getInitialChar(p.name)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm text-[#e3e3e3] truncate">
                                {p.name}
                                {p.id === localParticipant.id ? ' (شما)' : ''}
                              </p>
                              {p.role === 'host' ? (
                                <p className="text-[11px] text-[#c4c7c5]">استاد / میزبان</p>
                              ) : p.canSpeak ? (
                                <p className="text-[11px] text-[#81c995]">مجاز به صحبت</p>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {p.handRaised && (
                              <span
                                title="دست بالا"
                                className="w-6 h-6 rounded-full bg-[#2c6a38] text-[#81c995] flex items-center justify-center p-1"
                              >
                                <RaiseHandIcon />
                              </span>
                            )}
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center p-1 ${
                                p.micOn ? 'text-[#a8c7fa]' : 'text-[#8e918f]'
                              }`}
                            >
                              {p.micOn ? <MicIcon /> : <MicOffIcon />}
                            </span>
                            {isHost && p.id !== localParticipant.id && (
                              <>
                                {p.role === 'student' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      p.canSpeak ? onRevokeMic(p.id) : onGrantMic(p.id)
                                    }
                                    className="px-2 py-1 rounded-full text-[11px] bg-white/10 hover:bg-white/20 text-[#e3e3e3] whitespace-nowrap cursor-pointer"
                                  >
                                    {p.canSpeak ? 'لغو صدا' : 'اجازه'}
                                  </button>
                                )}
                                {p.micOn && (
                                  <button
                                    type="button"
                                    onClick={() => onMuteParticipant(p.id)}
                                    aria-label={`بستن صدای ${p.name}`}
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-[#f28b82] hover:bg-[#dc362e]/20 cursor-pointer"
                                  >
                                    <MicOff className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onRemoveParticipant(p.id)}
                                  aria-label={`اخراج ${p.name}`}
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-[#dc362e]/20 hover:text-[#f28b82] cursor-pointer"
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </section>
                  </div>
                </div>
              )}

              {/* TAB 3: IN-CALL CHAT (Exact Match to Screenshots 1 & 4) */}
              {activeTab === 'chat' && (
                <div className="flex-1 min-h-0 flex flex-col px-4 pb-4 gap-3">
                  {/* Host toggle box matching Screenshot 1 */}
                  {isHost && (
                    <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#28292a] px-4 py-3 shrink-0">
                      <span className="text-xs text-[#e3e3e3]">اجازه ارسال پیام به شرکت‌کنندگان</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={room.settings.allowChat}
                        aria-label="اجازه ارسال پیام برای همه"
                        data-checked={room.settings.allowChat}
                        onClick={() => onUpdateSettings({ allowChat: !room.settings.allowChat })}
                        className="meet-switch"
                      >
                        <span className="meet-switch-thumb" />
                      </button>
                    </div>
                  )}

                  {/* Notice box matching Screenshot 1 */}
                  <div className="rounded-2xl bg-[#28292a] px-4 py-3 text-center text-[11px] leading-relaxed text-[#c4c7c5] shrink-0">
                    <div className="flex items-center justify-center gap-1.5 text-[#e3e3e3] font-medium mb-0.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>چت جلسه موقت است</span>
                    </div>
                    پیام‌ها پس از پایان کلاس ذخیره نمی‌شوند. می‌توانید پیام مهم را سنجاق کنید.
                  </div>

                  {pinnedMessage && (
                    <div className="flex items-start justify-between gap-2 rounded-xl bg-[#004a77]/45 border border-[#a8c7fa]/30 px-3 py-2 shrink-0">
                      <div className="min-w-0">
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[#a8c7fa]">
                          <Pin className="w-3 h-3" />
                          سنجاق‌شده · {pinnedMessage.senderName}
                        </p>
                        <p className="text-xs text-white mt-0.5 break-words">{pinnedMessage.text}</p>
                      </div>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onPinChat(null)}
                          className="text-[11px] text-[#a8c7fa] hover:underline shrink-0 cursor-pointer"
                        >
                          برداشتن
                        </button>
                      )}
                    </div>
                  )}

                  {/* Messages Feed matching Screenshot 4 blue outgoing bubbles */}
                  <div className="flex-1 min-h-0 overflow-y-auto meet-scroll space-y-3 pl-1">
                    {room.chatMessages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center px-4 text-[#8e918f] gap-2">
                        <MessageSquare className="w-8 h-8 opacity-50" />
                        <p className="text-sm text-[#c4c7c5]">هنوز پیامی ارسال نشده است</p>
                      </div>
                    ) : (
                      room.chatMessages.map((msg: ChatMessage) => {
                        const mine = msg.senderId === localParticipant.id;
                        return (
                          <motion.div
                            key={msg.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.16 }}
                            className={`group flex flex-col ${mine ? 'items-start' : 'items-end'}`}
                          >
                            <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-[#c4c7c5]">
                              <span className="font-medium text-[#e3e3e3]">
                                {mine ? 'شما' : msg.senderName}
                              </span>
                              {msg.senderRole === 'host' && !mine && (
                                <span className="text-[#a8c7fa]">میزبان</span>
                              )}
                              <span className="tabular-nums text-[#8e918f]">
                                {formatChatTimestamp(msg.timestamp)}
                              </span>
                              {isHost && (
                                <button
                                  type="button"
                                  onClick={() => onPinChat(msg.id)}
                                  aria-label="سنجاق کردن پیام"
                                  className="opacity-0 group-hover:opacity-100 text-[#c4c7c5] hover:text-[#a8c7fa] transition-opacity cursor-pointer"
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            <div
                              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed break-words ${
                                mine
                                  ? 'bg-[#0b57d0] text-white rounded-tr-md'
                                  : 'bg-[#28292a] text-[#e3e3e3] rounded-tl-md'
                              }`}
                            >
                              {msg.text}
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </div>

                  {/* Pill Input matching Screenshot 1 */}
                  <form onSubmit={handleChatSubmit} className="shrink-0 pt-1">
                    {!room.settings.allowChat && !isHost ? (
                      <p className="text-center text-xs text-[#8e918f] py-2.5 rounded-full bg-[#28292a]">
                        ارسال پیام توسط میزبان بسته شده است.
                      </p>
                    ) : (
                      <div className="flex items-center gap-2 rounded-full bg-[#28292a] border border-white/10 pr-4 pl-2 py-1.5 focus-within:border-[#a8c7fa]">
                        <label htmlFor="in-call-chat-input" className="sr-only">
                          ارسال پیام به همه
                        </label>
                        <input
                          id="in-call-chat-input"
                          type="text"
                          value={chatText}
                          onChange={(e) => setChatText(e.target.value)}
                          placeholder="ارسال پیام..."
                          className="flex-1 bg-transparent text-sm text-[#e3e3e3] placeholder:text-[#8e918f] outline-none min-w-0"
                        />
                        <button
                          type="submit"
                          disabled={!chatText.trim()}
                          aria-label="ارسال پیام"
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[#a8c7fa] disabled:text-[#5f6368] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                        >
                          <Send className="w-4 h-4 rotate-180" />
                        </button>
                      </div>
                    )}
                  </form>
                </div>
              )}

              {/* TAB 4: ACTIVITIES (Smart Whiteboard, Polls, Q&A) */}
              {activeTab === 'activities' && (
                <div className="flex-1 min-h-0 flex flex-col px-4 pb-4">
                  {activitySubTab !== 'menu' && (
                    <div className="flex items-center justify-between mb-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActivitySubTab('menu')}
                        className="inline-flex items-center gap-1.5 text-xs text-[#a8c7fa] hover:underline cursor-pointer"
                      >
                        <ArrowRight className="w-4 h-4" />
                        <span>بازگشت</span>
                      </button>
                      <span className="text-sm font-medium text-[#e3e3e3]">
                        {activitySubTab === 'polls' ? 'نظرسنجی‌ها' : 'پرسش و پاسخ'}
                      </span>
                    </div>
                  )}

                  <div className="flex-1 min-h-0 overflow-y-auto meet-scroll space-y-2.5">
                    {activitySubTab === 'menu' && (
                      <>
                        {isHost && (
                          <button
                            type="button"
                            onClick={() => onToggleWhiteboard(!room.whiteboardActive)}
                            className={`w-full text-right flex items-start gap-3 p-3.5 rounded-2xl transition-colors cursor-pointer ${
                              room.whiteboardActive
                                ? 'bg-[#004a77]/50 ring-1 ring-[#a8c7fa]/50'
                                : 'bg-[#28292a] hover:bg-[#333537]'
                            }`}
                          >
                            <div className="w-10 h-10 rounded-xl bg-[#a8c7fa]/15 text-[#a8c7fa] flex items-center justify-center shrink-0">
                              <PenSquare className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white">
                                {room.whiteboardActive ? 'بستن تخته هوشمند' : 'تخته هوشمند استاد'}
                              </p>
                              <p className="text-xs text-[#c4c7c5] mt-0.5 leading-relaxed">
                                چندصفحه‌ای، اشکال هندسی، یادداشت، لیزر پوینتر و امکان همکاری دانشجویان
                              </p>
                            </div>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setActivitySubTab('polls')}
                          className="w-full text-right flex items-start gap-3 p-3.5 rounded-2xl bg-[#28292a] hover:bg-[#333537] transition-colors cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-xl bg-[#81c995]/15 text-[#81c995] flex items-center justify-center shrink-0">
                            <BarChart3 className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">
                              نظرسنجی زنده ({toPersianDigits(room.polls.length)})
                            </p>
                            <p className="text-xs text-[#c4c7c5] mt-0.5">
                              سنجش سریع یادگیری با نمایش زنده درصد آرا
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActivitySubTab('qa')}
                          className="w-full text-right flex items-start gap-3 p-3.5 rounded-2xl bg-[#28292a] hover:bg-[#333537] transition-colors cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-xl bg-[#fdd663]/15 text-[#fdd663] flex items-center justify-center shrink-0">
                            <HelpCircle className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">
                              پرسش و پاسخ ({toPersianDigits(room.questions.length)})
                            </p>
                            <p className="text-xs text-[#c4c7c5] mt-0.5">
                              ثبت سوالات و رای مثبت به سوالات مهم
                            </p>
                          </div>
                        </button>
                      </>
                    )}

                    {/* POLLS SUB-VIEW */}
                    {activitySubTab === 'polls' && (
                      <div className="space-y-3">
                        {isHost && !creatingPoll && (
                          <button
                            type="button"
                            onClick={() => setCreatingPoll(true)}
                            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#a8c7fa] text-[#062e6f] text-sm font-medium hover:bg-[#c2d9ff] transition-colors cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>ایجاد نظرسنجی جدید</span>
                          </button>
                        )}

                        {creatingPoll && (
                          <form
                            onSubmit={handleCreatePollSubmit}
                            className="rounded-2xl bg-[#28292a] p-3.5 space-y-2.5"
                          >
                            <input
                              type="text"
                              value={pollQuestion}
                              onChange={(e) => setPollQuestion(e.target.value)}
                              placeholder="سوال نظرسنجی..."
                              className="w-full rounded-xl bg-[#1e1f20] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-[#8e918f] outline-none focus:border-[#a8c7fa]"
                            />
                            {pollOptions.map((opt, idx) => (
                              <input
                                key={idx}
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const next = [...pollOptions];
                                  next[idx] = e.target.value;
                                  setPollOptions(next);
                                }}
                                placeholder={`گزینه ${toPersianDigits(idx + 1)}`}
                                className="w-full rounded-xl bg-[#1e1f20] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-[#8e918f] outline-none focus:border-[#a8c7fa]"
                              />
                            ))}
                            {pollOptions.length < 5 && (
                              <button
                                type="button"
                                onClick={() => setPollOptions([...pollOptions, ''])}
                                className="text-xs text-[#a8c7fa] hover:underline cursor-pointer"
                              >
                                + افزودن گزینه
                              </button>
                            )}
                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setCreatingPoll(false)}
                                className="px-3 py-1.5 rounded-full text-xs text-[#c4c7c5] hover:bg-white/10 cursor-pointer"
                              >
                                انصراف
                              </button>
                              <button
                                type="submit"
                                className="px-4 py-1.5 rounded-full text-xs font-medium bg-[#a8c7fa] text-[#062e6f] cursor-pointer"
                              >
                                انتشار
                              </button>
                            </div>
                          </form>
                        )}

                        {room.polls.length === 0 ? (
                          <p className="text-center text-xs text-[#8e918f] py-6">
                            هنوز نظرسنجی‌ای ایجاد نشده است.
                          </p>
                        ) : (
                          room.polls.map((poll: ClassroomPoll) => {
                            const totalVotes = poll.options.reduce(
                              (sum, o) => sum + o.voterIds.length,
                              0,
                            );
                            return (
                              <div
                                key={poll.id}
                                className="rounded-2xl bg-[#28292a] p-3.5 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm font-medium text-white">{poll.question}</p>
                                  <span
                                    className={`text-[11px] shrink-0 ${
                                      poll.isOpen ? 'text-[#81c995]' : 'text-[#8e918f]'
                                    }`}
                                  >
                                    {poll.isOpen ? 'فعال' : 'بسته'}
                                  </span>
                                </div>
                                <div className="space-y-1.5">
                                  {poll.options.map((opt) => {
                                    const voted = opt.voterIds.includes(localParticipant.id);
                                    const pct =
                                      totalVotes > 0
                                        ? Math.round((opt.voterIds.length / totalVotes) * 100)
                                        : 0;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        disabled={!poll.isOpen}
                                        onClick={() => onVotePoll(poll.id, opt.id)}
                                        className={`relative w-full overflow-hidden rounded-xl px-3 py-2 text-right transition-colors cursor-pointer ${
                                          voted
                                            ? 'bg-[#004a77]/45 ring-1 ring-[#a8c7fa]'
                                            : 'bg-[#1e1f20] hover:bg-[#333537]'
                                        }`}
                                      >
                                        <motion.div
                                          initial={{ width: 0 }}
                                          animate={{ width: `${pct}%` }}
                                          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                                          className="absolute inset-y-0 right-0 bg-[#a8c7fa]/20"
                                        />
                                        <div className="relative flex items-center justify-between gap-2 text-xs">
                                          <span className="text-white">{opt.text}</span>
                                          <span className="text-[#c4c7c5] tabular-nums shrink-0">
                                            {toPersianDigits(pct)}٪ ({toPersianDigits(opt.voterIds.length)})
                                          </span>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                                {isHost && poll.isOpen && (
                                  <button
                                    type="button"
                                    onClick={() => onClosePoll(poll.id)}
                                    className="text-xs text-[#f28b82] hover:underline cursor-pointer"
                                  >
                                    بستن نظرسنجی
                                  </button>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {/* Q&A SUB-VIEW */}
                    {activitySubTab === 'qa' && (
                      <div className="space-y-3">
                        <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={qaInput}
                            onChange={(e) => setQaInput(e.target.value)}
                            placeholder="سوال خود را بپرسید..."
                            className="flex-1 rounded-full bg-[#28292a] border border-white/10 px-4 py-2 text-xs text-white placeholder:text-[#8e918f] outline-none focus:border-[#a8c7fa]"
                          />
                          <button
                            type="submit"
                            disabled={!qaInput.trim()}
                            className="px-4 py-2 rounded-full text-xs font-medium bg-[#a8c7fa] text-[#062e6f] disabled:opacity-40 cursor-pointer shrink-0"
                          >
                            ثبت
                          </button>
                        </form>

                        {room.questions.length === 0 ? (
                          <p className="text-center text-xs text-[#8e918f] py-6">
                            هنوز سوالی پرسیده نشده است.
                          </p>
                        ) : (
                          room.questions.map((q: QuestionItem) => {
                            const upvoted = q.upvoterIds.includes(localParticipant.id);
                            return (
                              <div
                                key={q.id}
                                className="rounded-2xl bg-[#28292a] p-3.5 space-y-2"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-[#c4c7c5]">{q.authorName}</span>
                                  {q.answered && (
                                    <span className="text-[#81c995]">پاسخ داده شد</span>
                                  )}
                                </div>
                                <p className="text-sm text-white leading-relaxed">{q.text}</p>
                                <div className="flex items-center justify-between pt-1">
                                  <button
                                    type="button"
                                    onClick={() => onUpvoteQuestion(q.id)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer ${
                                      upvoted
                                        ? 'bg-[#a8c7fa] text-[#062e6f] font-medium'
                                        : 'bg-[#333537] text-[#e3e3e3] hover:bg-[#3c4043]'
                                    }`}
                                  >
                                    <ThumbsUp className="w-3.5 h-3.5" />
                                    <span className="tabular-nums">
                                      {toPersianDigits(q.upvoterIds.length)}
                                    </span>
                                  </button>
                                  {isHost && (
                                    <button
                                      type="button"
                                      onClick={() => onToggleQuestionAnswered(q.id)}
                                      className="text-[11px] text-[#a8c7fa] hover:underline cursor-pointer"
                                    >
                                      {q.answered ? 'علامت بی‌پاسخ' : 'علامت پاسخ داده شد'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
