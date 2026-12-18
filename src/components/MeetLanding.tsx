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
import { PWAInstallButton } from './PWAInstallButton.tsx';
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
    <div
      dir="rtl"
      className="min-h-screen bg-white text-[#202124] flex flex-col font-sans"
    >
      {/* Clean Google Meet Top Header */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 pt-[env(safe-area-inset-top)] flex items-center justify-between bg-white/95 backdrop-blur-sm border-b border-transparent">
        <div className="flex items-center gap-2.5 min-w-0">
          <MeetBrandLogo className="w-8 h-8 shrink-0" />
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-[19px] sm:text-[22px] font-medium tracking-tight text-[#5f6368] truncate">
              کلاس مجازی
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <span className="hidden sm:inline-block text-[15px] text-[#5f6368] tabular-nums ml-2">
            {headerTime}
          </span>
          <PWAInstallButton variant="light" />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات صدا و افکت‌ها"
            title="تنظیمات صدا و تصویر"
            className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124] transition-colors cursor-pointer"
          >
            <Volume2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات کلاس مجازی"
            title="تنظیمات"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124] transition-colors cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main 2-Column Google Meet Hero */}
      <main className="flex-1 flex items-center justify-center px-5 sm:px-8 lg:px-14 py-8 sm:py-12">
        <div className="w-full max-w-[1220px] grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Primary Action Column */}
          <div className="lg:col-span-6 flex flex-col items-start max-w-[540px]">
            <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[#1a73e8] bg-[#e8f0fe] px-3 py-1.5 rounded-full mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>کلاس آنلاین، با حال‌وهوای واقعی کلاس</span>
            </div>

            <h1 className="text-[36px] sm:text-[44px] leading-[1.22] font-normal tracking-tight text-[#202124] mb-4">
              یادگیری بهتر،{' '}
              <span className="font-semibold text-[#1a73e8]">با هم بودن</span>
            </h1>

            <p className="text-[16px] sm:text-[18px] leading-[1.7] text-[#5f6368] mb-7">
              یک فضای آموزشی کامل برای تدریس زنده؛ تصویر و صدا، تخته‌سفید تعاملی، پرسش‌وپاسخ و
              نظرسنجی، همه در یک کلاس ساده و دوست‌داشتنی.
            </p>

            {/* Optional class title input */}
            <div className="w-full max-w-[440px] mb-4">
              <label
                htmlFor="class-title-input"
                className="sr-only"
              >
                عنوان کلاس (اختیاری)
              </label>
              <input
                id="class-title-input"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="عنوان کلاس (مثلاً: ریاضی مهندسی - جلسه ۵)"
                className="w-full h-11 px-4 rounded-xl border border-[#dadce0] bg-[#f8f9fa] text-[14px] text-[#202124] placeholder:text-[#5f6368] focus:bg-white focus:border-[#1a73e8] focus:outline-none focus:ring-2 focus:ring-[#1a73e8]/15 transition-all"
              />
            </div>

            {/* New Meeting CTA + Join Input */}
            <div className="w-full flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative shrink-0">
                <button
                  type="button"
                  disabled={creatingRoom}
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="w-full sm:w-auto h-12 px-5 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] active:bg-[#185abc] disabled:opacity-60 text-white text-[15px] font-medium inline-flex items-center justify-center gap-2 shadow-sm hover:shadow transition-all cursor-pointer"
                >
                  <Video className="w-[18px] h-[18px]" />
                  <span>{creatingRoom ? 'در حال ساخت…' : 'جلسه جدید'}</span>
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, scale: 0.95, y: -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: -4 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute right-0 top-[calc(100%+8px)] z-30 w-60 py-2 rounded-2xl bg-white border border-[#dadce0] shadow-[0_6px_24px_rgba(32,33,36,0.16)]"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          disabled={creatingRoom}
                          onClick={handleCreateLaterLink}
                          className="w-full px-4 py-3 flex items-center gap-3 text-[14px] text-[#202124] hover:bg-[#f1f3f4] transition-colors cursor-pointer disabled:opacity-50 text-right"
                        >
                          <Link2 className="w-[18px] h-[18px] text-[#5f6368] shrink-0" />
                          <span>ایجاد جلسه برای بعد</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          disabled={creatingRoom}
                          onClick={handleStartInstantMeeting}
                          className="w-full px-4 py-3 flex items-center gap-3 text-[14px] text-[#202124] hover:bg-[#f1f3f4] transition-colors cursor-pointer disabled:opacity-50 text-right"
                        >
                          <Plus className="w-[18px] h-[18px] text-[#5f6368] shrink-0" />
                          <span>شروع کلاس فوری</span>
                        </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>

              <form
                onSubmit={handleJoinWithCode}
                className="flex-1 flex items-center gap-2 min-w-0"
              >
                <div className="relative flex-1 min-w-0">
                  <Keyboard className="w-[18px] h-[18px] text-[#5f6368] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full h-12 pr-11 pl-4 rounded-xl border border-[#80868b]/70 bg-white text-[14px] text-[#202124] placeholder:text-[#5f6368] focus:border-[#1a73e8] focus:border-2 focus:outline-none transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!codeInput.trim()}
                  className="h-12 px-4 rounded-full text-[15px] font-medium text-[#1a73e8] hover:bg-[#e8f0fe] disabled:text-[#9aa0a6] disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default shrink-0"
                >
                  پیوستن
                </button>
              </form>
            </div>

            {codeError && (
              <p role="alert" className="mt-3 text-[13px] text-[#c5221f] font-medium">
                {codeError}
              </p>
            )}
            {creationError && (
              <p role="alert" className="mt-3 text-[13px] text-[#c5221f] font-medium">
                {creationError}
              </p>
            )}

            <div className="w-full border-t border-[#dadce0] mt-8 pt-6 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-[13.5px] text-[#5f6368]">
                <Check className="w-4 h-4 text-[#1e8e3e] shrink-0" />
                <span>ابزارهای کامل برای کلاس‌های تعاملی</span>
              </span>
              <button
                type="button"
                disabled={creatingRoom}
                onClick={handleStartInstantMeeting}
                className="text-[13.5px] font-medium text-[#1a73e8] hover:text-[#174ea6] hover:underline underline-offset-4 cursor-pointer disabled:opacity-60"
              >
                شروع سریع به‌عنوان استاد
              </button>
            </div>
          </div>

          {/* Right Carousel Column — Dark Google Meet + Smart Whiteboard Preview */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full flex items-center justify-center gap-2 sm:gap-4">
              <button
                type="button"
                aria-label="اسلاید قبلی"
                onClick={() =>
                  setSlideIndex((prev) => (prev - 1 + CAROUSEL_SLIDES.length) % CAROUSEL_SLIDES.length)
                }
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124] transition-colors shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <div
                aria-label="پیش‌نمایش محیط کلاس آنلاین"
                className="relative flex-1 max-w-[440px] aspect-[4/3] sm:aspect-[16/12]"
              >
                <div className="absolute -inset-3 rounded-[36px] bg-gradient-to-br from-[#e8f0fe] via-[#f8f9fa] to-[#e6f4ea] -z-10" />
                <div className="absolute -bottom-3 -left-3 w-24 h-24 rounded-full bg-[#a8c7fa]/35 blur-2xl -z-10" />

                {/* Dark Google Meet Room Frame */}
                <div className="w-full h-full rounded-[22px] bg-[#131314] border border-[#28292a] shadow-[0_18px_48px_rgba(32,33,36,0.22)] flex flex-col overflow-hidden p-3 text-[#e3e3e3]">
                  {/* Mock top bar */}
                  <div className="flex items-center justify-between text-[10px] text-[#c4c7c5] pb-2 px-1">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="w-2 h-2 rounded-full bg-[#ea4335]" />
                      <span className="w-2 h-2 rounded-full bg-[#fbbc04]" />
                      <span className="w-2 h-2 rounded-full bg-[#34a853]" />
                    </div>
                    <span className="font-medium truncate">کلاس زیست‌شناسی · جلسه ۸</span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#dc362e]/20 text-[#f2b8b5] font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#ea4335] animate-pulse" />
                      زنده
                    </span>
                  </div>

                  {/* Mock stage: Whiteboard + Participant strip */}
                  <div className="flex-1 grid grid-cols-12 gap-2 min-h-0">
                    {/* Advanced Whiteboard preview */}
                    <div className="col-span-9 rounded-xl bg-[#ffffff] text-[#202124] p-2.5 flex flex-col justify-between relative overflow-hidden">
                      <div className="flex items-center justify-between">
                        <div className="inline-flex items-center gap-1 text-[10px] font-medium text-[#1a73e8] bg-[#e8f0fe] px-2 py-0.5 rounded-full">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>تخته‌سفید استاد</span>
                        </div>
                        <span className="text-[9px] text-[#5f6368] tabular-nums">صفحه ۱ / ۳</span>
                      </div>

                      <div className="flex-1 my-1.5 rounded-lg border border-dashed border-[#dadce0] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:12px_12px] p-2 relative flex flex-col justify-center gap-1.5">
                        <span className="text-[12px] font-semibold text-[#1a73e8]">ساختار سلول</span>
                        <div className="w-2/3 h-1.5 rounded-full bg-[#e8f0fe] overflow-hidden">
                          <span className="block h-full w-3/4 rounded-full bg-[#1a73e8]" />
                        </div>
                        <div className="inline-flex items-center gap-1 text-[9.5px] text-[#3c4043]">
                          <span className="w-2 h-2 rounded-full bg-[#34a853]" />
                          هستهٔ سلول · مرکز کنترل
                        </div>
                        <div className="self-end px-2 py-1 rounded bg-[#fef08a] text-[8.5px] font-medium text-[#422006] shadow-xs rotate-[-2deg]">
                          یادداشت استاد <span className="mr-0.5">←</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between bg-[#1e1f20] text-[#e3e3e3] rounded-lg px-2 py-1">
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 rounded-full bg-[#6d28d9] flex items-center justify-center text-[9px] font-semibold text-white">
                            م
                          </div>
                          <div className="leading-tight">
                            <strong className="block text-[9px] font-medium">مریم رضایی</strong>
                            <span className="block text-[7.5px] text-[#a8c7fa]">در حال تدریس</span>
                          </div>
                        </div>
                        <div className="flex items-end gap-[2px] h-3" aria-hidden="true">
                          <i className="w-[2px] h-1.5 rounded-full bg-[#a8c7fa]" />
                          <i className="w-[2px] h-2.5 rounded-full bg-[#a8c7fa]" />
                          <i className="w-[2px] h-3 rounded-full bg-[#a8c7fa]" />
                          <i className="w-[2px] h-2 rounded-full bg-[#a8c7fa]" />
                          <i className="w-[2px] h-1 rounded-full bg-[#a8c7fa]" />
                        </div>
                      </div>
                    </div>

                    {/* Side participant tiles */}
                    <div className="col-span-3 flex flex-col gap-1.5" aria-hidden="true">
                      {[
                        { ch: 'آ', bg: 'from-[#1e40af] to-[#0f172a]' },
                        { ch: 'س', bg: 'from-[#065f46] to-[#022c22]' },
                        { ch: 'ن', bg: 'from-[#9d174d] to-[#3b0764]' },
                        { ch: 'ر', bg: 'from-[#b45309] to-[#451a03]' },
                      ].map((t) => (
                        <div
                          key={t.ch}
                          className={`flex-1 rounded-lg bg-gradient-to-br ${t.bg} flex items-center justify-center border border-white/10`}
                        >
                          <span className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center text-[10px] font-semibold text-white">
                            {t.ch}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mock floating Meet bottom dock */}
                  <div className="pt-2.5 flex items-center justify-center gap-1.5" aria-hidden="true">
                    <span className="w-6 h-6 rounded-full bg-[#601410] text-[#f2b8b5] flex items-center justify-center text-[8px]">●</span>
                    <span className="w-6 h-6 rounded-full bg-[#333537] text-[#e3e3e3] flex items-center justify-center text-[8px]">▰</span>
                    <span className="w-6 h-6 rounded-full bg-[#a8c7fa] text-[#062e6f] flex items-center justify-center text-[9px]">⌕</span>
                    <span className="w-6 h-6 rounded-full bg-[#333537] text-[#e3e3e3] flex items-center justify-center text-[8px]">▦</span>
                    <span className="w-9 h-6 rounded-full bg-[#dc362e] text-white flex items-center justify-center text-[8px] font-bold">•••</span>
                  </div>
                </div>

                {/* Floating contextual status pill */}
                <motion.div
                  key={slide.type}
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className="hidden sm:flex items-center gap-2.5 absolute -bottom-4 -right-4 bg-white border border-[#dadce0] rounded-2xl px-3.5 py-2.5 shadow-[0_10px_28px_rgba(32,33,36,0.14)]"
                >
                  {slide.type === 'link' ? (
                    <>
                      <span className="w-8 h-8 rounded-full bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
                        <Link2 className="w-4 h-4" />
                      </span>
                      <span className="leading-tight">
                        <strong className="block text-[12px] font-semibold text-[#202124]">لینک کلاس آماده‌ست</strong>
                        <small className="block text-[10.5px] text-[#5f6368]">با یک کلیک دعوت کن</small>
                      </span>
                    </>
                  ) : slide.type === 'grid' ? (
                    <>
                      <span className="flex -space-x-2 space-x-reverse shrink-0">
                        <i className="not-italic w-6 h-6 rounded-full bg-[#6d28d9] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">م</i>
                        <i className="not-italic w-6 h-6 rounded-full bg-[#1a73e8] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">آ</i>
                        <i className="not-italic w-6 h-6 rounded-full bg-[#1e8e3e] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">س</i>
                      </span>
                      <span className="leading-tight">
                        <strong className="block text-[12px] font-semibold text-[#202124]">همه کنار هم</strong>
                        <small className="block text-[10.5px] text-[#5f6368]">کلاس تعاملی و زنده</small>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="w-8 h-8 rounded-full bg-[#e6f4ea] text-[#1e8e3e] flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" />
                      </span>
                      <span className="leading-tight">
                        <strong className="block text-[12px] font-semibold text-[#202124]">کلاس امن و منظم</strong>
                        <small className="block text-[10.5px] text-[#5f6368]">مدیریت دسترسی با استاد</small>
                      </span>
                    </>
                  )}
                  <Sparkles className="w-3.5 h-3.5 text-[#fbbc04] shrink-0" />
                </motion.div>
              </div>

              <button
                type="button"
                aria-label="اسلاید بعدی"
                onClick={() => setSlideIndex((prev) => (prev + 1) % CAROUSEL_SLIDES.length)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124] transition-colors shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={slide.title}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mt-8 text-center max-w-[380px]"
              >
                <h2 className="text-[20px] font-normal text-[#202124] mb-2">
                  {slide.title}
                </h2>
                <p className="text-[13.5px] leading-[1.7] text-[#5f6368]">
                  {slide.description}
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="flex items-center gap-2 mt-5">
              {CAROUSEL_SLIDES.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`اسلاید ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === slideIndex
                      ? 'w-5 bg-[#1a73e8]'
                      : 'w-2 bg-[#dadce0] hover:bg-[#bdc1c6]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Creators Section — سازندگان */}
      <footer className="px-5 sm:px-8 lg:px-14 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4">
        <div className="w-full max-w-[1220px] mx-auto border-t border-[#e8eaed] pt-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-[13px] font-medium text-[#5f6368]">سازندگان:</span>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#f8f9fa] border border-[#dadce0] px-4 py-1.5">
              <span className="flex -space-x-1.5 space-x-reverse" aria-hidden="true">
                <i className="not-italic w-5 h-5 rounded-full bg-[#1a73e8] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">س</i>
                <i className="not-italic w-5 h-5 rounded-full bg-[#34a853] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">ح</i>
                <i className="not-italic w-5 h-5 rounded-full bg-[#9334e6] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white">ص</i>
              </span>
              <span className="text-[13.5px] font-semibold text-[#202124] tracking-tight">
                سید . حامد . صدرا
              </span>
            </div>
          </div>
          <span className="text-[12px] text-[#5f6368]">
            پشتیبانی کامل از اندروید و دسکتاپ
          </span>
        </div>
      </footer>

      {/* Created Link Dialog — Exact Meet "Here's your joining info" Modal */}
      <AnimatePresence>
        {createdLinkModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setCreatedLinkModal(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="share-link-dialog-title"
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[420px] rounded-3xl bg-white p-6 shadow-[0_24px_64px_rgba(0,0,0,0.28)] text-[#202124]"
            >
              <div className="flex items-center justify-between mb-3">
                <h3
                  id="share-link-dialog-title"
                  className="text-[19px] font-normal text-[#202124]"
                >
                  اطلاعات پیوستن به کلاس شما
                </h3>
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                  aria-label="بستن پنجره"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#5f6368] hover:bg-[#f1f3f4] transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="text-[13.5px] leading-relaxed text-[#5f6368] mb-4">
                این لینک را برای دانشجویان و شرکت‌کنندگان ارسال کنید تا مستقیماً وارد کلاس شوند:
              </p>
              <div className="flex items-center gap-2 rounded-xl bg-[#f1f3f4] p-2.5 pr-3">
                <span
                  dir="ltr"
                  className="flex-1 text-[13px] text-[#202124] truncate font-mono select-all"
                >
                  {shareUrl}
                </span>
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="shrink-0 h-8 px-3 rounded-full bg-white hover:bg-[#e8f0fe] text-[12.5px] font-medium text-[#1a73e8] border border-[#dadce0] transition-colors cursor-pointer"
                >
                  {copiedLink ? 'کپی شد' : 'کپی لینک'}
                </button>
              </div>
              {copyError && (
                <p role="alert" className="mt-2.5 text-[12.5px] text-[#c5221f]">
                  {copyError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2 mt-6">
                <button
                  type="button"
                  onClick={() => setCreatedLinkModal(null)}
                  className="h-10 px-4 rounded-full text-[14px] font-medium text-[#5f6368] hover:bg-[#f1f3f4] transition-colors cursor-pointer"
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
                  className="h-10 px-5 rounded-full bg-[#1a73e8] hover:bg-[#1765cc] text-white text-[14px] font-medium transition-colors cursor-pointer"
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
