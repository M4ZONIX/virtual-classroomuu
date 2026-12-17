import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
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
} from '../shared/types.ts';
import { MicIcon, MicOffIcon, RaiseHandIcon } from './MeetIcons.tsx';
import { formatChatTimestamp, getInitialChar, toPersianDigits } from '../utils/persianTime.ts';

interface ClassroomSidebarsProps {
  activeTab: SidebarTab;
  room: RoomSnapshot;
  localParticipant: Participant;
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
    people: `افراد (${toPersianDigits(room.participants.length)})`,
    chat: 'پیام‌های داخل کلاس',
    activities: 'فعالیت‌های کلاس',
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
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          aria-label={titleByTab[activeTab]}
        >
      {/* Sidebar Header */}
      <div>
        <h2>{titleByTab[activeTab]}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن پنل کناری"
        >
          <X />
        </button>
      </div>

      {/* TAB 1: DETAILS */}
      {activeTab === 'details' && (
        <div>
          <div>
            <h3>عنوان جلسه</h3>
            <p>{room.title}</p>
          </div>

          <div>
            <h3>اطلاعات پیوستن</h3>
            <p dir="ltr">
              {inviteUrl}
            </p>
            <button
              type="button"
              onClick={copyInvite}
            >
              {copiedInvite ? <Check /> : <Copy />}
              <span>{copiedInvite ? 'لینک دعوت کپی شد' : 'کپی اطلاعات پیوستن'}</span>
            </button>
          </div>

          <div>
            <p>وضعیت کلاس مجازی</p>
            <p>
              تعداد افراد حاضر:{' '}
              <strong>
                {toPersianDigits(room.participants.length)} نفر
              </strong>{' '}
              (ظرفیت تا ۱۰۰ شرکت‌کننده همزمان)
            </p>
            <p>
              میزبان فعلی:{' '}
              <strong>{room.settings.hostName || 'تعیین نشده'}</strong>
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: PEOPLE & HOST CONTROLS */}
      {activeTab === 'people' && (
        <div>
          <div>
            <div>
              <button
                type="button"
                onClick={copyInvite}
              >
                <UserPlus />
                <span>{copiedInvite ? 'لینک کپی شد' : 'دعوت افراد'}</span>
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onMuteAll}
                >
                  <MicOff />
                  <span>بستن صدای همه</span>
                </button>
              )}
            </div>

            <div>
              <Search />
              <label htmlFor="search-people-input">
                جستجوی شرکت‌کننده
              </label>
              <input
                id="search-people-input"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="جستجوی افراد..."
              />
            </div>
          </div>

          <div>
            {/* Raised Hands Queue */}
            {raisedHands.length > 0 && (
              <section aria-label="دست‌های بالا رفته">
                <div>
                  <span>
                    <RaiseHandIcon />
                    دست‌های بالا رفته ({toPersianDigits(raisedHands.length)})
                  </span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={onLowerAllHands}
                    >
                      پایین آوردن همه
                    </button>
                  )}
                </div>
                <div>
                  {raisedHands.map((p) => (
                    <div key={p.id}>
                      <span>{p.name}</span>
                      {isHost && (
                        <div>
                          <button
                            type="button"
                            onClick={() => onGrantMic(p.id)}
                          >
                            اجازه صحبت
                          </button>
                          <button
                            type="button"
                            onClick={() => onLowerHand(p.id)}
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
              <section aria-label="کنترل‌های میزبان">
                <div>
                  <Shield />
                  <span>مدیریت دسترسی دانشجویان (استاد)</span>
                </div>
                <label>
                  <span>صحبت آزاد همه (بدون نیاز به اجازه دست)</span>
                  <input
                    type="checkbox"
                    checked={room.settings.allowMicToggle}
                    onChange={(e) => onUpdateSettings({ allowMicToggle: e.target.checked })}
                  />
                </label>
                <label>
                  <span>اجازه ارسال پیام در چت</span>
                  <input
                    type="checkbox"
                    checked={room.settings.allowChat}
                    onChange={(e) => onUpdateSettings({ allowChat: e.target.checked })}
                  />
                </label>
                <label>
                  <span>اجازه اشتراک صفحه نمایش</span>
                  <input
                    type="checkbox"
                    checked={room.settings.allowScreenShare}
                    onChange={(e) => onUpdateSettings({ allowScreenShare: e.target.checked })}
                  />
                </label>
                <label>
                  <span>
                    <Lock />
                    قفل کردن ورود افراد جدید
                  </span>
                  <input
                    type="checkbox"
                    checked={room.settings.isLocked}
                    onChange={(e) => onUpdateSettings({ isLocked: e.target.checked })}
                  />
                </label>
              </section>
            )}

            {/* Participants List */}
            <section aria-label="فهرست افراد حاضر">
              <p>
                در کلاس ({toPersianDigits(filteredParticipants.length)})
              </p>
              <div>
                {filteredParticipants.map((p) => (
                  <div
                    key={p.id}
                  >
                    <div>
                      <div
                      >
                        {getInitialChar(p.name)}
                      </div>
                      <div>
                        <p>
                          {p.name}
                          {p.id === localParticipant.id ? ' (شما)' : ''}
                        </p>
                        {p.role === 'host' ? (
                          <p>استاد / میزبان</p>
                        ) : p.canSpeak ? (
                          <p>دارای اجازه صحبت</p>
                        ) : null}
                      </div>
                    </div>

                    <div>
                      {p.handRaised && (
                        <span title="دست بالا">
                          <RaiseHandIcon />
                        </span>
                      )}
                      {p.micOn ? (
                        <span>
                          <MicIcon />
                        </span>
                      ) : (
                        <span>
                          <MicOffIcon />
                        </span>
                      )}
                      {isHost && p.id !== localParticipant.id && (
                        <>
                          {p.role === 'student' && (
                            <button
                              type="button"
                              onClick={() => (p.canSpeak ? onRevokeMic(p.id) : onGrantMic(p.id))}
                            >
                              {p.canSpeak ? 'لغو صدا' : 'اجازه صحبت'}
                            </button>
                          )}
                          {p.micOn && (
                            <button
                              type="button"
                              onClick={() => onMuteParticipant(p.id)}
                              aria-label={`بستن صدای ${p.name}`}
                            >
                              <MicOff />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveParticipant(p.id)}
                            aria-label={`اخراج ${p.name}`}
                          >
                            <UserX />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: IN-CALL CHAT */}
      {activeTab === 'chat' && (
        <div>
          {isHost && (
            <div>
              <span>اجازه ارسال پیام برای همه</span>
              <input
                type="checkbox"
                aria-label="اجازه ارسال پیام برای همه"
                checked={room.settings.allowChat}
                onChange={(e) => onUpdateSettings({ allowChat: e.target.checked })}
              />
            </div>
          )}

          {pinnedMessage && (
            <div>
              <div>
                <p>
                  <Pin />
                  پیام سنجاق‌شده ({pinnedMessage.senderName})
                </p>
                <p>{pinnedMessage.text}</p>
              </div>
              {isHost && (
                <button
                  type="button"
                  onClick={() => onPinChat(null)}
                >
                  برداشتن
                </button>
              )}
            </div>
          )}

          <div>
            {room.chatMessages.length === 0 ? (
              <div>
                <MessageSquare />
                <p>پیامی ثبت نشده است</p>
                <p>
                  پیام‌های ارسالی برای همه حاضران در این جلسه کلاس مجازی نمایش داده می‌شوند.
                </p>
              </div>
            ) : (
              room.chatMessages.map((msg: ChatMessage) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <div>
                    <div>
                      <span>
                        {msg.senderName}
                      </span>
                      {msg.senderRole === 'host' && (
                        <span>میزبان</span>
                      )}
                      <span>
                        {formatChatTimestamp(msg.timestamp)}
                      </span>
                    </div>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onPinChat(msg.id)}
                        aria-label="سنجاق کردن پیام"
                      >
                        <Pin />
                      </button>
                    )}
                  </div>
                  <p>
                    {msg.text}
                  </p>
                </motion.div>
              ))
            )}
          </div>

          <form onSubmit={handleChatSubmit}>
            {!room.settings.allowChat && !isHost ? (
              <p>
                ارسال پیام توسط میزبان بسته شده است.
              </p>
            ) : (
              <div>
                <label htmlFor="in-call-chat-input">
                  ارسال پیام به همه
                </label>
                <input
                  id="in-call-chat-input"
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="ارسال پیام به همه..."
                />
                <button
                  type="submit"
                  disabled={!chatText.trim()}
                  aria-label="ارسال پیام"
                >
                  <Send />
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 4: ACTIVITIES (Whiteboard, Polls, Q&A) */}
      {activeTab === 'activities' && (
        <div>
          {activitySubTab !== 'menu' && (
            <div>
              <button
                type="button"
                onClick={() => setActivitySubTab('menu')}
              >
                بازگشت به فهرست فعالیت‌ها
              </button>
              <span>
                {activitySubTab === 'polls' ? 'نظرسنجی‌ها' : 'پرسش و پاسخ'}
              </span>
            </div>
          )}

          <div>
            {activitySubTab === 'menu' && (
              <>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => onToggleWhiteboard(!room.whiteboardActive)}
                  >
                    <div>
                      <PenSquare />
                    </div>
                    <div>
                      <p>
                        {room.whiteboardActive ? 'بستن تخته سفید استاد' : 'تخته سفید استاد'}
                      </p>
                      <p>
                        تدریس و رسم زنده توسط استاد روی تخته (نمایش زنده برای دانشجویان)
                      </p>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActivitySubTab('polls')}
                >
                  <div>
                    <BarChart3 />
                  </div>
                  <div>
                    <p>
                      نظرسنجی کلاسی ({toPersianDigits(room.polls.length)})
                    </p>
                    <p>
                      سنجش سریع یادگیری دانشجویان با نمایش زنده درصد آرا
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActivitySubTab('qa')}
                >
                  <div>
                    <HelpCircle />
                  </div>
                  <div>
                    <p>
                      پرسش و پاسخ ({toPersianDigits(room.questions.length)})
                    </p>
                    <p>
                      ثبت سوالات کلاسی و رای مثبت به سوالات مهم
                    </p>
                  </div>
                </button>
              </>
            )}

            {/* POLLS SUB-VIEW */}
            {activitySubTab === 'polls' && (
              <div>
                {isHost && !creatingPoll && (
                  <button
                    type="button"
                    onClick={() => setCreatingPoll(true)}
                  >
                    <Plus />
                    <span>ایجاد نظرسنجی جدید</span>
                  </button>
                )}

                {creatingPoll && (
                  <form
                    onSubmit={handleCreatePollSubmit}
                  >
                    <input
                      type="text"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="سوال نظرسنجی..."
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
                      />
                    ))}
                    {pollOptions.length < 5 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions([...pollOptions, ''])}
                      >
                        + افزودن گزینه
                      </button>
                    )}
                    <div>
                      <button
                        type="button"
                        onClick={() => setCreatingPoll(false)}
                      >
                        انصراف
                      </button>
                      <button
                        type="submit"
                      >
                        انتشار نظرسنجی
                      </button>
                    </div>
                  </form>
                )}

                {room.polls.length === 0 ? (
                  <p>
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
                      >
                        <div>
                          <p>{poll.question}</p>
                          <span>
                            {poll.isOpen ? 'فعال' : 'بسته شده'}
                          </span>
                        </div>
                        <div>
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
                              >
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${pct}%` }}
                                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                                />
                                <div>
                                  <span>{opt.text}</span>
                                  <span>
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
              <div>
                <form onSubmit={handleAskSubmit}>
                  <input
                    type="text"
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder="سوال خود را بپرسید..."
                  />
                  <button
                    type="submit"
                    disabled={!qaInput.trim()}
                  >
                    ثبت
                  </button>
                </form>

                {room.questions.length === 0 ? (
                  <p>
                    هنوز سوالی پرسیده نشده است.
                  </p>
                ) : (
                  room.questions.map((q: QuestionItem) => {
                    const upvoted = q.upvoterIds.includes(localParticipant.id);
                    return (
                      <div
                        key={q.id}
                      >
                        <div>
                          <span>{q.authorName}</span>
                          {q.answered && (
                            <span>پاسخ داده شد</span>
                          )}
                        </div>
                        <p>{q.text}</p>
                        <div>
                          <button
                            type="button"
                            onClick={() => onUpvoteQuestion(q.id)}
                          >
                            <ThumbsUp />
                            <span>
                              {toPersianDigits(q.upvoterIds.length)}
                            </span>
                          </button>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() => onToggleQuestionAnswered(q.id)}
                            >
                              {q.answered ? 'علامت به عنوان بی‌پاسخ' : 'علامت پاسخ داده شد'}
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
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
