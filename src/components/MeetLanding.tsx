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
    <div className="landing-shell min-h-[100dvh] text-[#202124] flex flex-col">
      <header className="landing-header w-full px-4 sm:px-6 lg:px-10 py-3.5 sm:py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <MeetBrandLogo className="w-9 h-9" />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[20px] sm:text-[22px] font-bold text-[#202124] tracking-tight whitespace-nowrap">
              کلاس مجازی
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-5 text-[#5f6368]">
          <span className="hidden sm:inline-block text-sm md:text-base font-normal tabular-nums whitespace-nowrap">
            {headerTime}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات صدا و افکت‌ها"
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#f1f3f4] text-[#5f6368] transition-colors"
            title="تنظیمات صدا و تصویر"
          >
            <Volume2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات کلاس مجازی"
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#f1f3f4] text-[#5f6368] transition-colors"
            title="تنظیمات"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="landing-main flex-1 flex items-center justify-center px-4 sm:px-6 md:px-12 lg:px-16 py-8 sm:py-12">
        <div className="w-full max-w-[1320px] grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Primary Action Column */}
          <div className="landing-copy lg:col-span-5 flex flex-col items-start text-right">
            <div className="landing-eyebrow mb-5 inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs sm:text-sm font-medium">
              <Sparkles className="h-4 w-4" />
              <span>کلاس آنلاین، با حال‌وهوای واقعی کلاس</span>
            </div>
            <h1 className="text-[36px] sm:text-[48px] lg:text-[54px] leading-[1.32] font-bold text-[#142239] mb-5 text-balance">
              یادگیری بهتر، <span className="landing-title-accent">با هم بودن</span>
            </h1>
            <p className="text-[16px] sm:text-[18px] leading-[1.9] text-[#65738a] mb-7 max-w-[540px]">
              یک فضای آموزشی کامل برای تدریس زنده؛ تصویر و صدا، تخته‌سفید تعاملی، پرسش‌وپاسخ و
              نظرسنجی، همه در یک کلاس ساده و دوست‌داشتنی.
            </p>

            {/* Optional class title input */}
            <div className="w-full max-w-[480px] mb-4">
              <label htmlFor="class-title-input" className="sr-only">
                عنوان کلاس (اختیاری)
              </label>
              <input
                id="class-title-input"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="عنوان کلاس (مثلاً: ریاضی مهندسی - جلسه ۵)"
                className="landing-input w-full h-12 px-4 rounded-xl border text-sm text-[#202124] placeholder:text-[#8994a6] focus:outline-none focus:border-[#536df4] focus:ring-2 focus:ring-[#536df4]/15 transition-colors"
              />
            </div>

            {/* New Meeting CTA + Join Input */}
            <div className="w-full flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="relative">
                <button
                  type="button"
                  disabled={creatingRoom}
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="landing-primary h-12 px-5 rounded-xl text-white font-semibold text-[15px] inline-flex items-center gap-2.5 transition-all whitespace-nowrap shrink-0 disabled:opacity-70"
                >
                  <Video className="w-5 h-5" />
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
                      className="absolute right-0 top-14 z-30 w-64 bg-white rounded-2xl shadow-[0_18px_48px_rgba(29,43,76,0.18)] border border-[#e7eaf0] py-2"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={creatingRoom}
                        onClick={handleCreateLaterLink}
                        className="w-full px-4 py-3 text-right text-sm text-[#202124] hover:bg-[#f1f3f4] flex items-center gap-3 transition-colors"
                      >
                        <Link2 className="w-5 h-5 text-[#5f6368]" />
                        <span>ایجاد جلسه برای بعد</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={creatingRoom}
                        onClick={handleStartInstantMeeting}
                        className="w-full px-4 py-3 text-right text-sm text-[#202124] hover:bg-[#f1f3f4] flex items-center gap-3 transition-colors"
                      >
                        <Plus className="w-5 h-5 text-[#5f6368]" />
                        <span>شروع کلاس فوری</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <form onSubmit={handleJoinWithCode} className="flex items-center gap-2 basis-full sm:basis-auto sm:flex-1 sm:min-w-[270px] max-w-[400px]">
                <div className="relative flex-1">
                  <Keyboard className="w-5 h-5 text-[#5f6368] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <label htmlFor="meeting-code-input" className="sr-only">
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
                    className={`landing-input w-full h-12 pr-11 pl-3.5 rounded-xl border text-[15px] text-[#202124] placeholder:text-[#8994a6] focus:outline-none focus:border-[#536df4] focus:ring-2 focus:ring-[#536df4]/15 ${
                      codeInput ? 'font-mono-code' : ''
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={!codeInput.trim()}
                  className={`h-12 px-4 rounded-md font-medium text-[15px] transition-colors whitespace-nowrap shrink-0 ${
                    codeInput.trim()
                      ? 'text-[#1a73e8] hover:bg-[#1a73e8]/10'
                      : 'text-[#80868b]/60'
                  }`}
                >
                  پیوستن
                </button>
              </form>
            </div>

            {codeError && (
              <p role="alert" className="mt-2.5 text-sm text-[#d93025]">{codeError}</p>
            )}
            {creationError && (
              <p role="alert" className="mt-2.5 text-sm text-[#d93025]">{creationError}</p>
            )}

            <div className="landing-proof w-full max-w-[540px] mt-7 pt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-[#65738a]">
              <span className="inline-flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-600" />
                <span>ابزارهای کامل برای کلاس‌های تعاملی</span>
              </span>
              <button
                type="button"
                disabled={creatingRoom}
                onClick={handleStartInstantMeeting}
                className="text-[#536df4] hover:underline font-semibold disabled:opacity-60"
              >
                شروع سریع به‌عنوان استاد
              </button>
            </div>
          </div>

          <div className="landing-showcase-panel lg:col-span-7 flex flex-col items-center">
            <div className="landing-showcase w-full flex items-center justify-center gap-1 sm:gap-3">
              <button
                type="button"
                aria-label="اسلاید قبلی"
                onClick={() =>
                  setSlideIndex((prev) => (prev - 1 + CAROUSEL_SLIDES.length) % CAROUSEL_SLIDES.length)
                }
                className="landing-arrow w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[#64728a] transition-colors shrink-0"
              >
                <ChevronRight className="w-6 h-6" />
              </button>

              <div className="classroom-preview" aria-label="پیش‌نمایش محیط کلاس آنلاین">
                <div className="preview-orbit preview-orbit-one" />
                <div className="preview-orbit preview-orbit-two" />
                <div className="preview-window">
                  <div className="preview-toolbar">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="preview-dot bg-[#ff7d73]" />
                      <span className="preview-dot bg-[#ffc65c]" />
                      <span className="preview-dot bg-[#64d8a4]" />
                    </div>
                    <span className="hidden sm:block text-[10px] sm:text-xs text-white/55">کلاس زیست‌شناسی · جلسه ۸</span>
                    <span className="preview-live"><span /> زنده</span>
                  </div>
                  <div className="preview-content">
                    <div className="preview-lesson">
                      <div className="preview-board-label"><Sparkles className="h-3 w-3" /> تخته‌سفید استاد</div>
                      <div className="preview-board">
                        <span className="text-[9px] sm:text-[11px] text-[#7b87a0]">ساختار سلول</span>
                        <div className="preview-cell"><span className="preview-cell-core" /></div>
                        <div className="preview-board-caption">هستهٔ سلول · مرکز کنترل</div>
                        <div className="preview-board-line" />
                        <div className="preview-board-note">یادداشت استاد <span>←</span></div>
                      </div>
                      <div className="preview-teacher">
                        <div className="preview-avatar preview-avatar-teacher">م</div>
                        <div><strong>مریم رضایی</strong><span>در حال تدریس</span></div>
                        <div className="preview-audio"><i /><i /><i /><i /><i /></div>
                      </div>
                    </div>
                    <div className="preview-student-grid" aria-hidden="true">
                      <div className="preview-student preview-student-one"><span>آ</span></div>
                      <div className="preview-student preview-student-two"><span>س</span></div>
                      <div className="preview-student preview-student-three"><span>ن</span></div>
                      <div className="preview-student preview-student-four"><span>ر</span></div>
                    </div>
                  </div>
                  <div className="preview-controls">
                    <span className="preview-control preview-mic">●</span>
                    <span className="preview-control">▰</span>
                    <span className="preview-control preview-end">⌕</span>
                    <span className="preview-control">▦</span>
                    <span className="preview-control">•••</span>
                  </div>
                </div>
                <motion.div
                  key={slide.type}
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className={`preview-float-card ${slide.type === 'shield' ? 'preview-security-card' : ''}`}
                >
                  {slide.type === 'link' ? (
                    <>
                      <span className="preview-float-icon"><Link2 className="h-4 w-4" /></span>
                      <span><strong>لینک کلاس آماده‌ست</strong><small>با یک کلیک دعوت کن</small></span>
                    </>
                  ) : slide.type === 'grid' ? (
                    <>
                      <span className="preview-avatar-stack"><i>م</i><i>آ</i><i>س</i></span>
                      <span><strong>همه کنار هم</strong><small>کلاس تعاملی و زنده</small></span>
                    </>
                  ) : (
                    <>
                      <span className="preview-float-icon preview-shield-icon"><Check className="h-4 w-4" /></span>
                      <span><strong>کلاس امن و منظم</strong><small>مدیریت دسترسی با استاد</small></span>
                    </>
                  )}
                  <Sparkles className="preview-card-sparkle h-4 w-4" />
                </motion.div>
              </div>

              <button
                type="button"
                aria-label="اسلاید بعدی"
                onClick={() => setSlideIndex((prev) => (prev + 1) % CAROUSEL_SLIDES.length)}
                className="landing-arrow w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[#64728a] transition-colors shrink-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={slide.title}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mt-5 text-center max-w-[380px]"
              >
                <h2 className="text-[20px] sm:text-[22px] font-bold text-[#142239] mb-2">{slide.title}</h2>
                <p className="text-sm leading-6 text-[#65738a]">{slide.description}</p>
              </motion.div>
            </AnimatePresence>

            <div className="flex items-center gap-2 mt-4">
              {CAROUSEL_SLIDES.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`اسلاید ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    idx === slideIndex ? 'bg-[#536df4]' : 'bg-[#d5dbea] hover:bg-[#aab5cd]'
                  }`}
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
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="share-link-dialog-title"
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-[#dadce0]"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 id="share-link-dialog-title" className="text-lg font-medium text-[#202124]">
                  اطلاعات پیوستن به کلاس شما
                </h3>
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                  className="w-9 h-9 rounded-full hover:bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center"
                  aria-label="بستن پنجره"
                >
                  ✕
                </button>
              </div>
              <p className="text-sm text-[#5f6368] mb-4 leading-6">
                این لینک را برای دانشجویان و شرکت‌کنندگان ارسال کنید تا مستقیماً وارد کلاس شوند:
              </p>
              <div className="bg-[#f1f3f4] rounded-lg px-3.5 py-3 flex items-center justify-between gap-2 mb-5">
                <span dir="ltr" className="text-sm font-mono-code text-[#202124] truncate">
                  {shareUrl}
                </span>
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="px-3 py-1.5 rounded-md bg-white border border-[#dadce0] text-xs font-medium text-[#1a73e8] hover:bg-[#e8f0fe] shrink-0"
                >
                  {copiedLink ? 'کپی شد' : 'کپی لینک'}
                </button>
              </div>
              {copyError && <p role="alert" className="mb-4 text-sm text-[#d93025]">{copyError}</p>}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                  className="px-4 py-2 rounded-md text-sm font-medium text-[#5f6368] hover:bg-[#f1f3f4]"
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
                  className="px-5 py-2 rounded-md text-sm font-medium bg-[#1a73e8] text-white hover:bg-[#1557b0]"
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
