import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Mic, MicOff, UserX } from 'lucide-react';
import type { BackgroundEffect, Participant, VisualEffectsConfig } from '../shared/types.ts';
import { MicIcon, MicOffIcon, PinIcon, RaiseHandIcon } from './MeetIcons.tsx';
import {
  VisualEffectsOverlay,
  getBackgroundBlurClass,
  getBackgroundStageClass,
  getVideoFilterCss,
} from './VisualEffectsOverlay.tsx';
import { getInitialChar } from '../utils/persianTime.ts';

interface ParticipantTileProps {
  participant: Participant;
  isLocal: boolean;
  isViewerHost: boolean;
  isPinned: boolean;
  stream?: MediaStream | null;
  bgEffect?: BackgroundEffect;
  visualEffects?: VisualEffectsConfig;
  compact?: boolean;
  onTogglePin: (participantId: string) => void;
  onHostMute?: (participantId: string) => void;
  onHostGrantMic?: (participantId: string) => void;
  onHostRevokeMic?: (participantId: string) => void;
  onHostRemove?: (participantId: string) => void;
}

export const ParticipantTile: React.FC<ParticipantTileProps> = ({
  participant,
  isLocal,
  isViewerHost,
  isPinned,
  stream,
  bgEffect = 'none',
  visualEffects,
  compact = false,
  onTogglePin,
  onHostMute,
  onHostGrantMic,
  onHostRevokeMic,
  onHostRemove,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraResolution, setCameraResolution] = useState<{ width: number; height: number } | null>(
    null,
  );
  const showVideo = Boolean(stream && (participant.camOn || participant.isPresenting));

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (showVideo && stream) {
      el.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings?.();
      if (settings?.width && settings?.height) {
        setCameraResolution({ width: settings.width, height: settings.height });
      }
    } else {
      el.srcObject = null;
      setCameraResolution(null);
    }
  }, [showVideo, stream]);

  const syncVideoDimensions = () => {
    const el = videoRef.current;
    if (!el || !el.videoWidth || !el.videoHeight) return;
    setCameraResolution({ width: el.videoWidth, height: el.videoHeight });
  };

  const effectiveEffects: VisualEffectsConfig | null =
    isLocal && !participant.isPresenting
      ? visualEffects ?? {
          background: bgEffect,
          filter: 'normal',
          overlay: 'none',
          studioLight: false,
        }
      : null;

  // وقتی ویدیوی زنده نمایش داده می‌شود، افکت‌ها از قبل داخل خود استریم اعمال شده‌اند
  // (و بقیه هم آن را می‌بینند)؛ CSS فقط برای حالت آواتار (دوربین خاموش) استفاده می‌شود.
  const cssEffects = showVideo ? null : effectiveEffects;
  const blurClass = '';
  const stageBgClass = cssEffects
    ? getBackgroundStageClass(cssEffects.background) || 'bg-[#2c2e33]'
    : 'bg-[#2c2e33]';
  const filterCss = cssEffects
    ? getVideoFilterCss(cssEffects.filter, cssEffects.studioLight)
    : '';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      data-testid={`participant-tile-${participant.id}`}
      data-presenting={participant.isPresenting ? 'true' : undefined}
    >
      {/* Visual Effects Animated Particle & Lighting Layer */}
      {cssEffects && <VisualEffectsOverlay effects={cssEffects} compact={compact} />}

      {/* Video or Meet Avatar Stage */}
      {showVideo ? (
        <div>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isLocal}
            onLoadedMetadata={syncVideoDimensions}
            onResize={syncVideoDimensions}
          />
        </div>
      ) : (
        <div
        >
          {/* Animated Speaking Concentric Halo */}
          {participant.isSpeaking && participant.micOn && (
            <>
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.9, opacity: 0.6 }}
                animate={{ scale: 1.55, opacity: 0 }}
                transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
              />
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.9, opacity: 0.45 }}
                animate={{ scale: 1.35, opacity: 0 }}
                transition={{ duration: 1.2, delay: 0.35, repeat: Infinity, ease: 'easeOut' }}
              />
            </>
          )}
          <motion.div
            animate={participant.isSpeaking && participant.micOn ? { scale: [1, 1.05, 1] } : { scale: 1 }}
            transition={{ duration: 0.65, repeat: participant.isSpeaking && participant.micOn ? Infinity : 0 }}
          >
            {getInitialChar(participant.name)}
          </motion.div>
        </div>
      )}

      {/* Top-Right Mic & Permission Status */}
      <div>
        {!participant.micOn ? (
          <div
            title="میکروفون بسته است"
          >
            <MicOffIcon />
          </div>
        ) : (
          <div
            title="میکروفون روشن است"
          >
            <div>
              {[0, 1, 2].map((bar) => (
                <span
                  key={bar}
                />
              ))}
            </div>
          </div>
        )}

        {participant.role === 'student' && participant.canSpeak && !compact && (
          <span>
            <MicIcon />
            <span>مجاز به صحبت</span>
          </span>
        )}
      </div>

      {/* Top-Left Hand Raised Badge */}
      <AnimatePresence>
        {participant.handRaised && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0, y: -6 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
          >
            <RaiseHandIcon />
            {!compact && <span>دست بالا</span>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center Hover Controls (Meet Floating Action Bar) */}
      <div>
        <div>
          <button
            type="button"
            onClick={() => onTogglePin(participant.id)}
            aria-label={isPinned ? `لغو پین ${participant.name}` : `پین کردن ${participant.name}`}
            title={isPinned ? 'لغو پین' : 'پین کردن در صفحه'}
          >
            <PinIcon />
          </button>

          {isViewerHost && !isLocal && participant.role === 'student' && !participant.canSpeak && onHostGrantMic && (
            <button
              type="button"
              onClick={() => onHostGrantMic(participant.id)}
              aria-label={`اجازه صحبت به ${participant.name}`}
              title="اجازه صحبت"
            >
              <Mic />
            </button>
          )}

          {isViewerHost && !isLocal && (participant.micOn || participant.canSpeak) && (
            <button
              type="button"
              onClick={() =>
                participant.canSpeak && onHostRevokeMic
                  ? onHostRevokeMic(participant.id)
                  : onHostMute?.(participant.id)
              }
              aria-label={`بستن و لغو صدای ${participant.name}`}
              title="لغو اجازه صحبت و بستن میکروفون"
            >
              <MicOff />
            </button>
          )}

          {isViewerHost && !isLocal && onHostRemove && (
            <button
              type="button"
              onClick={() => onHostRemove(participant.id)}
              aria-label={`حذف ${participant.name} از کلاس`}
              title="اخراج از کلاس"
            >
              <UserX />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Scrim & Participant Name */}
      <div />
      <div>
        <div>
          {isPinned && <PinIcon />}
          <span>
            {participant.name}
            {isLocal ? ' (شما)' : ''}
          </span>
        </div>
        <div>
          {showVideo && cameraResolution && !participant.isPresenting && !compact && (
            <span>
              {cameraResolution.width}×{cameraResolution.height}
            </span>
          )}
          {participant.role === 'host' && (
            <span>
              استاد
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
};
