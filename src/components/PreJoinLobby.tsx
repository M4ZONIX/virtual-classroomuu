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
    <div>
      {/* Lobby Top Bar */}
      <header>
        <div>
          <button
            type="button"
            onClick={onBackHome}
            aria-label="بازگشت به صفحه اصلی"
          >
            <ArrowRight />
          </button>
          <MeetBrandLogo />
          <span>کلاس مجازی</span>
        </div>

        <div>
          <span dir="ltr">
            {roomId}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="تنظیمات دستگاه‌ها"
          >
            <Settings />
          </button>
        </div>
      </header>

      {/* Main Pre-Join Green Room */}
      <main>
        <div>
          {/* Camera Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <div
            >
              {!videoShown && <VisualEffectsOverlay effects={visualEffects} />}

              {camOn && localStream ? (
                <div>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={syncVideoDimensions}
                    onResize={syncVideoDimensions}
                  />
                </div>
              ) : (
                <div
                >
                  <motion.div
                    animate={
                      micOn && audioLevel > 0.15
                        ? { scale: [1, 1 + Math.min(0.12, audioLevel * 0.14), 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.2 }}
                  >
                    {getInitialChar(name || 'شما')}
                  </motion.div>
                  <p>
                    {mediaError
                      ? mediaError
                      : camOn
                        ? 'دوربین در حال آماده‌سازی...'
                        : 'دوربین خاموش است'}
                  </p>
                </div>
              )}

              {/* Subtle top/bottom scrim */}
              <div />

              {/* Top-left active audio level meter */}
              <div>
                {[0.2, 0.5, 0.8].map((threshold, idx) => (
                  <span
                    key={threshold}
                  />
                ))}
              </div>

              {/* Floating Visual Effects Button */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onOpenEffects}
                aria-label="جلوه‌های بصری و انیمیشن‌ها"
                title="جلوه‌های بصری و فیلترها"
              >
                <Sparkles />
                <span>{hasAnyEffect ? 'جلوه فعال' : 'جلوه‌ها و افکت'}</span>
              </motion.button>

              {/* Center Mic & Cam Controls */}
              <div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onToggleMic}
                  aria-label={micOn ? 'خاموش کردن میکروفون' : 'روشن کردن میکروفون'}
                >
                  {micOn ? <MicIcon /> : <MicOffIcon />}
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onToggleCam}
                  aria-label={camOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}
                >
                  {camOn ? <VideoCamIcon /> : <VideoCamOffIcon />}
                </motion.button>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={onOpenSettings}
              >
                <Settings />
                <span>بررسی صدا و تصویر</span>
              </button>
              <span>افکت‌های صوتی استاندارد کلاس مجازی فعال است</span>
            </div>
          </motion.div>

          {/* Right Join Info Panel */}
          <div>
            <p>{roomTitle}</p>
            <h1>
              آماده پیوستن هستید؟
            </h1>

            {/* Live Room Occupancy */}
            <div>
              {activeCount > 0 && previewInfo?.participantsPreview ? (
                <>
                  <div>
                    {previewInfo.participantsPreview.map((p) => (
                      <div
                        key={p.id}
                        title={p.name}
                      >
                        {getInitialChar(p.name)}
                      </div>
                    ))}
                  </div>
                  <span>{toPersianDigits(activeCount)} نفر در این کلاس حضور دارند</span>
                </>
              ) : (
                <span>هنوز کسی وارد کلاس نشده است — اولین نفر باشید</span>
              )}
            </div>

            {/* Name Input */}
            <div>
              <label htmlFor="lobby-name-input">
                نام و نام خانوادگی شما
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
              />
              {nameError && <p>{nameError}</p>}
            </div>

            {/* Role Selector */}
            <div>
              <span>
                نقش شما در کلاس
              </span>
              <div              >
                <button
                  type="button"
                  onClick={() => setRole('student')}
                >
                  دانشجو / شرکت‌کننده
                </button>
                <button
                  type="button"
                  onClick={() => setRole('host')}
                >
                  استاد / میزبان
                </button>
              </div>
            </div>

            {role === 'student' && (
              <p>
                میکروفون دانشجویان در ورود به کلاس بسته است و پس از بلند کردن دست و تایید استاد باز می‌شود.
              </p>
            )}

            {previewInfo?.isLocked && role !== 'host' && (
              <div>
                ورود شرکت‌کنندگان جدید به این کلاس توسط میزبان قفل شده است.
              </div>
            )}

            {/* Join CTAs */}
            <div>
              <button
                type="button"
                onClick={() => handleSubmit(false)}
              >
                اکنون بپیوندید
              </button>
              {role === 'host' && (
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                >
                  <PresentToAllIcon />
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
