import { apiUrl } from '../utils/backend.ts';
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Link2,
  Plus,
  Settings,
  Sparkles,
  Video,
  Volume2,
} from 'lucide-react';
import { MeetBrandLogo } from './MeetIcons.tsx';
import { formatMeetHeaderDate } from '../utils/persianTime.ts';
import { sanitizeRoomCode } from '../shared/roomLogic.ts';

interface MeetLandingProps {
  initialRoomCode?: string;
  onEnterLobby: (roomId: string, options: { asHost: boolean; title?: string }) => void;
  onOpenSettings: () => void;
}

const CAROUSEL_SLIDES = [
  {
    title: 'لینکی که می‌توانید به اشتراک بگذارید',
    description:
      'روی «جلسه جدید» کلیک کنید تا لینک اختصاصی کلاس مجازی خود را دریافت کرده و برای دانشجویان ارسال کنید.',
    accent: '#1a73e8',
    type: 'link' as const,
  },
  {
    title: 'ظرفیت بالا برای کلاس‌های ۱۰ نفر و بیشتر',
    description:
      'چیدمان هوشمند کاشی‌بندی خودکار، تخته سفید اختصاصی استاد و نظرسنجی زنده برای مدیریت کلاس‌های شلوغ.',
    accent: '#1e8e3e',
    type: 'grid' as const,
  },
  {
    title: 'کلاس خود را امن و منظم نگه دارید',
    description:
      'دانشجویان با بلند کردن دست و تایید استاد صحبت می‌کنند، دسترسی چت قابل مدیریت است و ورود جدید قفل می‌شود.',
    accent: '#e37400',
    type: 'shield' as const,
  },
];

export const MeetLanding: React.FC<MeetLandingProps> = ({
  initialRoomCode = '',
  onEnterLobby,
  onOpenSettings,
}) => {
  const [headerTime, setHeaderTime] = useState(() => formatMeetHeaderDate(new Date()));
  const [codeInput, setCodeInput] = useState(initialRoomCode);
  const [titleInput, setTitleInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [createdLinkModal, setCreatedLinkModal] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [codeError, setCodeError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeaderTime(formatMeetHeaderDate(new Date()));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const createRoom = async (title: string) => {
    let res: Response;
    try {
      res = await fetch(apiUrl('/api/rooms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
    } catch {
      throw new Error('ارتباط با سرور برقرار نشد. اینترنت را بررسی و دوباره تلاش کن.');
    }
    if (!res.ok) {
      const result = (await res.json().catch(() => null)) as { error?: unknown } | null;
      throw new Error(
        typeof result?.error === 'string'
          ? result.error
          : 'ساخت کلاس انجام نشد. تنظیمات سرور را بررسی و دوباره تلاش کن.',
      );
    }
    const data = (await res.json()) as { roomId?: unknown; title?: unknown };
    if (typeof data.roomId !== 'string' || !data.roomId.trim()) {
      throw new Error('Room creation response did not include a room id');
    }
    return {
      roomId: data.roomId,
      title: typeof data.title === 'string' && data.title.trim() ? data.title : title,
    };
  };

  const handleStartInstantMeeting = async () => {
    if (creatingRoom) return;
    setMenuOpen(false);
    setCreationError(null);
    setCreatingRoom(true);
    const title = titleInput.trim() || 'کلاس مجازی';
    try {
      const room = await createRoom(title);
      onEnterLobby(room.roomId, { asHost: true, title: room.title });
    } catch (error) {
      setCreationError(error instanceof Error ? error.message : 'ساخت کلاس انجام نشد. دوباره تلاش کن.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleCreateLaterLink = async () => {
    if (creatingRoom) return;
    setMenuOpen(false);
    setCreationError(null);
    setCreatingRoom(true);
    const title = titleInput.trim() || 'کلاس مجازی';
    try {
      const room = await createRoom(title);
      setCreatedLinkModal(room.roomId);
      setCopiedLink(false);
      setCopyError(null);
    } catch (error) {
      setCreationError(error instanceof Error ? error.message : 'ساخت لینک کلاس انجام نشد. دوباره تلاش کن.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleJoinWithCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeRoomCode(codeInput);
    if (!cleaned) {
      setCodeError('لطفاً کد یا لینک معتبر کلاس را وارد کنید.');
      return;
    }
    setCodeError(null);
    onEnterLobby(cleaned, { asHost: false });
  };

  const slide = CAROUSEL_SLIDES[slideIndex] ?? CAROUSEL_SLIDES[0];

  const shareUrl = createdLinkModal
    ? `${window.location.origin}/?room=${createdLinkModal}`
    : '';

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    setCopyError(null);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access unavailable');
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
    } catch {
      setCopiedLink(false);
      setCopyError('کپی خودکار در این مرورگر در دسترس نیست؛ لینک را انتخاب و دستی کپی کنید.');
    }
  };

  return (
    <div>
      <header>
        <div>
          <MeetBrandLogo />
          <div>
            <span>
              کلاس مجازی
            </span>
          </div>
        </div>

        <div>
          <span>
            {headerTime}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات صدا و افکت‌ها"
            title="تنظیمات صدا و تصویر"
          >
            <Volume2 />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات کلاس مجازی"
            title="تنظیمات"
          >
            <Settings />
          </button>
        </div>
      </header>

      <main>
        <div>
          {/* Primary Action Column */}
          <div>
            <div>
              <Sparkles />
              <span>کلاس آنلاین، با حال‌وهوای واقعی کلاس</span>
            </div>
            <h1>
              یادگیری بهتر، <span>با هم بودن</span>
            </h1>
            <p>
              یک فضای آموزشی کامل برای تدریس زنده؛ تصویر و صدا، تخته‌سفید تعاملی، پرسش‌وپاسخ و
              نظرسنجی، همه در یک کلاس ساده و دوست‌داشتنی.
            </p>

            {/* Optional class title input */}
            <div>
              <label htmlFor="class-title-input">
                عنوان کلاس (اختیاری)
              </label>
              <input
                id="class-title-input"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="عنوان کلاس (مثلاً: ریاضی مهندسی - جلسه ۵)"
              />
            </div>

            {/* New Meeting CTA + Join Input */}
            <div>
              <div>
                <button
                  type="button"
                  disabled={creatingRoom}
                  onClick={() => setMenuOpen((prev) => !prev)}
                >
                  <Video />
                  <span>{creatingRoom ? 'در حال ساخت…' : 'جلسه جدید'}</span>
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, scale: 0.95, y: -6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={creatingRoom}
                        onClick={handleCreateLaterLink}
                      >
                        <Link2 />
                        <span>ایجاد جلسه برای بعد</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={creatingRoom}
                        onClick={handleStartInstantMeeting}
                      >
                        <Plus />
                        <span>شروع کلاس فوری</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <form onSubmit={handleJoinWithCode}>
                <div>
                  <Keyboard />
                  <label htmlFor="meeting-code-input">
                    کد یا پیوند کلاس را وارد کنید
                  </label>
                  <input
                    id="meeting-code-input"
                    type="text"
                    dir={codeInput ? 'ltr' : 'rtl'}
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value);
                      if (codeError) setCodeError(null);
                    }}
                    placeholder="کد یا پیوند را وارد کنید"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!codeInput.trim()}
                >
                  پیوستن
                </button>
              </form>
            </div>

            {codeError && (
              <p role="alert">{codeError}</p>
            )}
            {creationError && (
              <p role="alert">{creationError}</p>
            )}

            <div>
              <span>
                <Check />
                <span>ابزارهای کامل برای کلاس‌های تعاملی</span>
              </span>
              <button
                type="button"
                disabled={creatingRoom}
                onClick={handleStartInstantMeeting}
              >
                شروع سریع به‌عنوان استاد
              </button>
            </div>
          </div>

          <div>
            <div>
              <button
                type="button"
                aria-label="اسلاید قبلی"
                onClick={() =>
                  setSlideIndex((prev) => (prev - 1 + CAROUSEL_SLIDES.length) % CAROUSEL_SLIDES.length)
                }
              >
                <ChevronRight />
              </button>

              <div aria-label="پیش‌نمایش محیط کلاس آنلاین">
                <div />
                <div />
                <div>
                  <div>
                    <div aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span>کلاس زیست‌شناسی · جلسه ۸</span>
                    <span><span /> زنده</span>
                  </div>
                  <div>
                    <div>
                      <div><Sparkles /> تخته‌سفید استاد</div>
                      <div>
                        <span>ساختار سلول</span>
                        <div><span /></div>
                        <div>هستهٔ سلول · مرکز کنترل</div>
                        <div />
                        <div>یادداشت استاد <span>←</span></div>
                      </div>
                      <div>
                        <div>م</div>
                        <div><strong>مریم رضایی</strong><span>در حال تدریس</span></div>
                        <div><i /><i /><i /><i /><i /></div>
                      </div>
                    </div>
                    <div aria-hidden="true">
                      <div><span>آ</span></div>
                      <div><span>س</span></div>
                      <div><span>ن</span></div>
                      <div><span>ر</span></div>
                    </div>
                  </div>
                  <div>
                    <span>●</span>
                    <span>▰</span>
                    <span>⌕</span>
                    <span>▦</span>
                    <span>•••</span>
                  </div>
                </div>
                <motion.div
                  key={slide.type}
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                >
                  {slide.type === 'link' ? (
                    <>
                      <span><Link2 /></span>
                      <span><strong>لینک کلاس آماده‌ست</strong><small>با یک کلیک دعوت کن</small></span>
                    </>
                  ) : slide.type === 'grid' ? (
                    <>
                      <span><i>م</i><i>آ</i><i>س</i></span>
                      <span><strong>همه کنار هم</strong><small>کلاس تعاملی و زنده</small></span>
                    </>
                  ) : (
                    <>
                      <span><Check /></span>
                      <span><strong>کلاس امن و منظم</strong><small>مدیریت دسترسی با استاد</small></span>
                    </>
                  )}
                  <Sparkles />
                </motion.div>
              </div>

              <button
                type="button"
                aria-label="اسلاید بعدی"
                onClick={() => setSlideIndex((prev) => (prev + 1) % CAROUSEL_SLIDES.length)}
              >
                <ChevronLeft />
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={slide.title}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                <h2>{slide.title}</h2>
                <p>{slide.description}</p>
              </motion.div>
            </AnimatePresence>

            <div>
              {CAROUSEL_SLIDES.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`اسلاید ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                />
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Created Link Dialog — Exact Meet "Here's your joining info" Modal */}
      <AnimatePresence>
        {createdLinkModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="share-link-dialog-title"
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            >
              <div>
                <h3 id="share-link-dialog-title">
                  اطلاعات پیوستن به کلاس شما
                </h3>
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                  aria-label="بستن پنجره"
                >
                  ✕
                </button>
              </div>
              <p>
                این لینک را برای دانشجویان و شرکت‌کنندگان ارسال کنید تا مستقیماً وارد کلاس شوند:
              </p>
              <div>
                <span dir="ltr">
                  {shareUrl}
                </span>
                <button
                  type="button"
                  onClick={copyShareUrl}
                >
                  {copiedLink ? 'کپی شد' : 'کپی لینک'}
                </button>
              </div>
              {copyError && <p role="alert">{copyError}</p>}
              <div>
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                >
                  بستن
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = createdLinkModal;
                    setCreatedLinkModal(null);
                    onEnterLobby(id, { asHost: true, title: titleInput.trim() || 'کلاس مجازی' });
                  }}
                >
                  ورود به کلاس
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
