import { apiUrl } from '../utils/backend.ts';
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Settings, Sparkles } from 'lucide-react';
import type {
  ParticipantRole,
  RoomPreviewInfo,
  VisualEffectsConfig,
} from '../shared/types.ts';
import {
  MeetBrandLogo,
  MicIcon,
  MicOffIcon,
  PresentToAllIcon,
  VideoCamIcon,
  VideoCamOffIcon,
} from './MeetIcons.tsx';
import {
  VisualEffectsOverlay,
  getBackgroundBlurClass,
  getBackgroundStageClass,
  getVideoFilterCss,
} from './VisualEffectsOverlay.tsx';
import { getInitialChar, toPersianDigits } from '../utils/persianTime.ts';

interface PreJoinLobbyProps {
  roomId: string;
  initialTitle?: string;
  defaultAsHost?: boolean;
  defaultName?: string;
  micOn: boolean;
  camOn: boolean;
  visualEffects: VisualEffectsConfig;
  localStream: MediaStream | null;
  mediaError: string | null;
  audioLevel: number;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onOpenEffects: () => void;
  onOpenSettings: () => void;
  onBackHome: () => void;
  onJoin: (payload: { name: string; role: ParticipantRole; presentImmediately: boolean }) => void;
}

export const PreJoinLobby: React.FC<PreJoinLobbyProps> = ({
  roomId,
  initialTitle,
  defaultAsHost = false,
  defaultName = '',
  micOn,
  camOn,
  visualEffects,
  localStream,
  mediaError,
  audioLevel,
  onToggleMic,
  onToggleCam,
  onOpenEffects,
  onOpenSettings,
  onBackHome,
  onJoin,
}) => {
  const [name, setName] = useState(defaultName);
  const [role, setRole] = useState<ParticipantRole>(defaultAsHost ? 'host' : 'student');
  const [nameError, setNameError] = useState<string | null>(null);
  const [previewInfo, setPreviewInfo] = useState<RoomPreviewInfo | null>(null);
  const [cameraResolution, setCameraResolution] = useState<{ width: number; height: number } | null>(
    null,
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchPreview = async () => {
      try {
        const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomId)}`));
        if (res.ok && !cancelled) {
          const data = (await res.json()) as RoomPreviewInfo;
          setPreviewInfo(data);
        }
      } catch {
        // ignore network hiccup
      }
    };
    void fetchPreview();
    const interval = window.setInterval(fetchPreview, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [roomId]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (localStream && camOn) {
      videoEl.srcObject = localStream;
      const track = localStream.getVideoTracks()[0];
      const settings = track?.getSettings?.();
      if (settings?.width && settings?.height) {
        setCameraResolution({ width: settings.width, height: settings.height });
      }
    } else {
      videoEl.srcObject = null;
      setCameraResolution(null);
    }
  }, [localStream, camOn]);

  const syncVideoDimensions = () => {
    const el = videoRef.current;
    if (!el || !el.videoWidth || !el.videoHeight) return;
    setCameraResolution({ width: el.videoWidth, height: el.videoHeight });
  };

  const handleSubmit = (presentImmediately: boolean) => {
    const clean = name.trim();
    if (!clean) {
      setNameError('لطفاً نام و نام خانوادگی خود را وارد کنید.');
      return;
    }
    setNameError(null);
    onJoin({ name: clean, role, presentImmediately });
  };

  // با دوربین روشن، افکت‌ها داخل خود استریم اعمال شده‌اند؛ CSS فقط برای حالت آواتار است.
  const videoShown = camOn && !!localStream;
  const bgFilterClass = '';
  const stageBgClass = (!videoShown && getBackgroundStageClass(visualEffects.background)) || 'bg-[#202124]';
  const filterCss = videoShown ? '' : getVideoFilterCss(visualEffects.filter, visualEffects.studioLight);
  const hasAnyEffect =
    visualEffects.background !== 'none' ||
    visualEffects.filter !== 'normal' ||
    visualEffects.overlay !== 'none' ||
    visualEffects.studioLight;

  const roomTitle = previewInfo?.title || initialTitle || 'کلاس مجازی';
  const activeCount = previewInfo?.participantCount ?? 0;

  return (
    <div className="min-h-dvh bg-[#131314] text-[#e3e3e3] flex flex-col">
      {/* Lobby Top Bar */}
      <header className="h-16 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="بازگشت به صفحه اصلی"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <span className="w-8 h-8">
            <MeetBrandLogo />
          </span>
          <span className="text-lg font-medium text-[#e3e3e3] whitespace-nowrap">کلاس مجازی</span>
        </div>

        <div className="flex items-center gap-2">
          <span dir="ltr" className="text-sm font-mono text-[#c4c7c5] hidden sm:inline">
            {roomId}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات دستگاه‌ها"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Pre-Join Green Room */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 pb-8">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-8 lg:gap-12 items-center">
          {/* Camera Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-3"
          >
            <div
              className={`relative max-w-full max-h-[62vh] mx-auto rounded-3xl overflow-hidden bg-[#1e1f20] shadow-2xl ring-1 ring-white/10 flex items-center justify-center ${
                videoShown && cameraResolution ? 'w-auto' : 'w-full'
              } ${!videoShown ? getBackgroundStageClass(visualEffects.background) : ''}`}
              style={{
                aspectRatio:
                  videoShown && cameraResolution
                    ? `${cameraResolution.width} / ${cameraResolution.height}`
                    : '16 / 9',
                filter:
                  !videoShown && getVideoFilterCss(visualEffects.filter, visualEffects.studioLight)
                    ? getVideoFilterCss(visualEffects.filter, visualEffects.studioLight)
                    : undefined,
              }}
            >
              {!videoShown && <VisualEffectsOverlay effects={visualEffects} />}

              {camOn && localStream ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={syncVideoDimensions}
                  onResize={syncVideoDimensions}
                  className={`w-full h-full block object-contain scale-x-[-1] ${getBackgroundBlurClass(
                    visualEffects.background,
                  )}`}
                />
              ) : (
                <div className="relative z-10 flex flex-col items-center gap-4 px-6 text-center">
                  <motion.div
                    animate={
                      micOn && audioLevel > 0.15
                        ? { scale: [1, 1 + Math.min(0.12, audioLevel * 0.14), 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.2 }}
                    className="w-24 h-24 rounded-full bg-[#3949ab] text-white text-4xl font-medium flex items-center justify-center shadow-lg ring-8 ring-white/10"
                  >
                    {getInitialChar(name || 'شما')}
                  </motion.div>
                  <p className="text-sm text-[#e3e3e3]/90">
                    {mediaError
                      ? mediaError
                      : camOn
                        ? 'دوربین در حال آماده‌سازی...'
                        : 'دوربین خاموش است'}
                  </p>
                </div>
              )}

              {/* Bottom scrim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 to-transparent"
              />

              {/* Top-left audio level meter */}
              <div className="absolute top-4 left-4 z-20 flex items-center gap-1 bg-black/45 backdrop-blur-sm rounded-full px-2.5 py-2">
                {[0.2, 0.5, 0.8].map((threshold) => (
                  <span
                    key={threshold}
                    className={`w-1 rounded-full transition-all ${
                      micOn && audioLevel > threshold
                        ? 'bg-[#a8c7fa] h-3.5'
                        : 'bg-white/35 h-1.5'
                    }`}
                  />
                ))}
              </div>

              {/* Floating Visual Effects Button */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onOpenEffects}
                aria-label="جلوه‌های بصری و انیمیشن‌ها"
                title="پس‌زمینه‌ها و جلوه‌ها"
                className={`absolute bottom-4 left-4 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium backdrop-blur-md transition-colors cursor-pointer ${
                  hasAnyEffect
                    ? 'bg-[#a8c7fa] text-[#062e6f]'
                    : 'bg-black/50 hover:bg-black/70 text-white border border-white/15'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>{hasAnyEffect ? 'جلوه فعال' : 'جلوه‌ها'}</span>
              </motion.button>

              {/* Center Mic & Cam Controls */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onToggleMic}
                  aria-label={micOn ? 'خاموش کردن میکروفون' : 'روشن کردن میکروفون'}
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors shadow-lg cursor-pointer ${
                    micOn
                      ? 'bg-[#333537]/90 hover:bg-[#3c4043] text-white border border-white/20'
                      : 'bg-[#dc362e] hover:bg-[#c5221f] text-white'
                  }`}
                >
                  <span className="w-6 h-6">{micOn ? <MicIcon /> : <MicOffIcon />}</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onToggleCam}
                  aria-label={camOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors shadow-lg cursor-pointer ${
                    camOn
                      ? 'bg-[#333537]/90 hover:bg-[#3c4043] text-white border border-white/20'
                      : 'bg-[#dc362e] hover:bg-[#c5221f] text-white'
                  }`}
                >
                  <span className="w-6 h-6">{camOn ? <VideoCamIcon /> : <VideoCamOffIcon />}</span>
                </motion.button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-white/15 hover:bg-white/10 text-xs font-medium text-[#e3e3e3] transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>بررسی صدا و تصویر</span>
              </button>
              <span className="text-xs text-[#8e918f]">
                افکت‌های پس‌زمینه و صوتی کلاس آماده است
              </span>
            </div>
          </motion.div>

          {/* Join Info Panel */}
          <div className="flex flex-col items-center lg:items-start text-center lg:text-right space-y-5">
            <div>
              <p className="text-sm text-[#a8c7fa] font-medium mb-1">{roomTitle}</p>
              <h1 className="text-3xl font-normal text-white">آماده پیوستن هستید؟</h1>
            </div>

            {/* Live Room Occupancy */}
            <div className="flex items-center gap-2.5 text-sm text-[#c4c7c5]">
              {activeCount > 0 && previewInfo?.participantsPreview ? (
                <>
                  <div className="flex items-center -space-x-2 space-x-reverse">
                    {previewInfo.participantsPreview.map((p) => (
                      <div
                        key={p.id}
                        title={p.name}
                        className="w-7 h-7 rounded-full text-xs font-medium text-white flex items-center justify-center ring-2 ring-[#131314]"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {getInitialChar(p.name)}
                      </div>
                    ))}
                  </div>
                  <span>{toPersianDigits(activeCount)} نفر در کلاس حاضرند</span>
                </>
              ) : (
                <span>هنوز کسی وارد نشده است — اولین نفر باشید</span>
              )}
            </div>

            {/* Name Input */}
            <div className="w-full space-y-1.5 text-right">
              <label htmlFor="lobby-name-input" className="block text-xs text-[#c4c7c5]">
                نام و نام خانوادگی
              </label>
              <input
                id="lobby-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit(false);
                }}
                placeholder="مثلاً: استاد محمدی یا سارا حسینی"
                className="w-full rounded-xl bg-[#1e1f20] border border-white/15 px-4 py-3 text-sm text-white placeholder:text-[#8e918f] outline-none focus:border-[#a8c7fa]"
              />
              {nameError && <p className="text-xs text-[#f28b82]">{nameError}</p>}
            </div>

            {/* Role Selector */}
            <div className="w-full space-y-2 text-right">
              <span className="block text-xs text-[#c4c7c5]">نقش شما در کلاس</span>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#1e1f20] border border-white/10">
                <button
                  type="button"
                  onClick={() => setRole('student')}
                  className={`py-2 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    role === 'student'
                      ? 'bg-[#a8c7fa] text-[#062e6f]'
                      : 'text-[#c4c7c5] hover:text-white'
                  }`}
                >
                  دانشجو / شرکت‌کننده
                </button>
                <button
                  type="button"
                  onClick={() => setRole('host')}
                  className={`py-2 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    role === 'host'
                      ? 'bg-[#a8c7fa] text-[#062e6f]'
                      : 'text-[#c4c7c5] hover:text-white'
                  }`}
                >
                  استاد / میزبان
                </button>
              </div>
            </div>

            {role === 'student' && (
              <p className="text-xs text-[#8e918f] leading-relaxed">
                میکروفون دانشجویان در بدو ورود بسته است و پس از بلند کردن دست و تایید استاد باز می‌شود.
              </p>
            )}

            {previewInfo?.isLocked && role !== 'host' && (
              <div className="w-full rounded-xl bg-[#601410]/60 border border-[#f28b82]/30 px-4 py-2.5 text-xs text-[#f9dedc]">
                ورود شرکت‌کنندگان جدید به این کلاس توسط میزبان قفل شده است.
              </div>
            )}

            {/* Join CTAs */}
            <div className="w-full flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="flex-1 min-w-[160px] px-7 py-3 rounded-full bg-[#a8c7fa] hover:bg-[#c2d9ff] text-[#062e6f] text-sm font-medium shadow-md transition-colors cursor-pointer"
              >
                اکنون بپیوندید
              </button>
              {role === 'host' && (
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#8e918f] text-[#a8c7fa] hover:bg-[#a8c7fa]/10 text-sm font-medium transition-colors cursor-pointer"
                >
                  <span className="w-5 h-5">
                    <PresentToAllIcon />
                  </span>
                  <span>ارائه صفحه</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
