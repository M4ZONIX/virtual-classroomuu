import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Mic, MicOff, Sparkles, UserX } from 'lucide-react';
import type { BackgroundEffect, Participant, VisualEffectsConfig } from '../shared/types.ts';
import type { RelayedScreenFrame } from '../hooks/useClassroomSocket.ts';
import { MicOffIcon, PinIcon, RaiseHandIcon } from './MeetIcons.tsx';
import {
  VisualEffectsOverlay,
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
  remoteScreenFrame?: RelayedScreenFrame | null;
  bgEffect?: BackgroundEffect;
  visualEffects?: VisualEffectsConfig;
  compact?: boolean;
  isPip?: boolean;
  onTogglePin: (participantId: string) => void;
  onOpenEffects?: () => void;
  onHostMute?: (participantId: string) => void;
  onHostGrantMic?: (participantId: string) => void;
  onHostRevokeMic?: (participantId: string) => void;
  onHostRemove?: (participantId: string) => void;
}

// Compute a rich Google Meet dark gradient backdrop derived from the participant's avatarColor
function getMeetTileBackground(baseHex: string): string {
  const palette: Record<string, { bg: string; orb: string }> = {
    '#1a73e8': { bg: 'linear-gradient(145deg, #164e8c 0%, #0d2b52 100%)', orb: '#1a73e8' },
    '#ea4335': { bg: 'linear-gradient(145deg, #7f1d1d 0%, #450a0a 100%)', orb: '#b91c1c' },
    '#34a853': { bg: 'linear-gradient(145deg, #14532d 0%, #052e16 100%)', orb: '#15803d' },
    '#e37400': { bg: 'linear-gradient(145deg, #7c2d12 0%, #431407 100%)', orb: '#c2410c' },
    '#9334e6': { bg: 'linear-gradient(145deg, #6a1b9a 0%, #3b0764 100%)', orb: '#7e22ce' },
    '#00897b': { bg: 'linear-gradient(145deg, #134e4a 0%, #042f2e 100%)', orb: '#0f766e' },
    '#d81b60': { bg: 'linear-gradient(145deg, #831843 0%, #4a0424 100%)', orb: '#be185d' },
    '#3949ab': { bg: 'linear-gradient(145deg, #312e81 0%, #1e1b4b 100%)', orb: '#4338ca' },
    '#039be5': { bg: 'linear-gradient(145deg, #0c4a6e 0%, #082f49 100%)', orb: '#0284c7' },
    '#7cb342': { bg: 'linear-gradient(145deg, #365314 0%, #1a2e05 100%)', orb: '#4d7c0f' },
  };
  return (palette[baseHex.toLowerCase()] ?? palette['#9334e6']).bg;
}

function getMeetOrbColor(baseHex: string): string {
  const palette: Record<string, string> = {
    '#1a73e8': '#1a73e8',
    '#ea4335': '#b91c1c',
    '#34a853': '#15803d',
    '#e37400': '#c2410c',
    '#9334e6': '#8e24aa',
    '#00897b': '#0f766e',
    '#d81b60': '#be185d',
    '#3949ab': '#4338ca',
    '#039be5': '#0284c7',
    '#7cb342': '#4d7c0f',
  };
  return palette[baseHex.toLowerCase()] ?? baseHex;
}

export const ParticipantTile: React.FC<ParticipantTileProps> = ({
  participant,
  isLocal,
  isViewerHost,
  isPinned,
  stream,
  remoteScreenFrame = null,
  bgEffect = 'none',
  visualEffects,
  compact = false,
  isPip = false,
  onTogglePin,
  onOpenEffects,
  onHostMute,
  onHostGrantMic,
  onHostRevokeMic,
  onHostRemove,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoOnlyStreamRef = useRef<MediaStream | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [cameraResolution, setCameraResolution] = useState<{ width: number; height: number } | null>(
    null,
  );
  const liveVideoTrack = stream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
  const hasLiveVideoTrack = Boolean(liveVideoTrack);
  const showRelayedScreen = Boolean(
    !isLocal &&
      participant.isPresenting &&
      remoteScreenFrame?.dataUrl &&
      (!hasLiveVideoTrack || !videoReady),
  );
  const showVideo = Boolean(
    hasLiveVideoTrack && (participant.camOn || participant.isPresenting),
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (showVideo && liveVideoTrack) {
      const currentTrackId = videoOnlyStreamRef.current?.getVideoTracks()[0]?.id;
      if (currentTrackId !== liveVideoTrack.id || el.srcObject !== videoOnlyStreamRef.current) {
        const videoOnly = new MediaStream([liveVideoTrack]);
        videoOnlyStreamRef.current = videoOnly;
        el.srcObject = videoOnly;
        setVideoReady(false);
      }
      el.muted = true;
      void el.play().catch(() => {});
      const settings = liveVideoTrack.getSettings?.();
      if (settings?.width && settings?.height) {
        setCameraResolution({ width: settings.width, height: settings.height });
      }
      const handleUnmute = () => {
        void el.play().catch(() => {});
        if (el.videoWidth > 0 && el.videoHeight > 0) {
          setCameraResolution({ width: el.videoWidth, height: el.videoHeight });
          setVideoReady(true);
        }
      };
      liveVideoTrack.addEventListener('unmute', handleUnmute);
      return () => {
        liveVideoTrack.removeEventListener('unmute', handleUnmute);
      };
    }
    el.srcObject = null;
    videoOnlyStreamRef.current = null;
    setVideoReady(false);
    setCameraResolution(null);
  }, [showVideo, liveVideoTrack]);

  const syncVideoDimensions = () => {
    const el = videoRef.current;
    if (!el || !el.videoWidth || !el.videoHeight) return;
    setCameraResolution({ width: el.videoWidth, height: el.videoHeight });
    setVideoReady(true);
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

  const cssEffects = showVideo || showRelayedScreen ? null : effectiveEffects;
  const stageBgClass = cssEffects ? getBackgroundStageClass(cssEffects.background) : '';
  const filterCss = cssEffects
    ? getVideoFilterCss(cssEffects.filter, cssEffects.studioLight)
    : '';
  const tileGradient = getMeetTileBackground(participant.avatarColor);
  const orbColor = getMeetOrbColor(participant.avatarColor);

  const isSpeakingActive = participant.isSpeaking && participant.micOn;
  const mediaWidth = showRelayedScreen ? remoteScreenFrame?.width : cameraResolution?.width;
  const mediaHeight = showRelayedScreen ? remoteScreenFrame?.height : cameraResolution?.height;
  const videoAspectRatio =
    (showVideo || showRelayedScreen) && mediaWidth && mediaHeight && mediaWidth > 0 && mediaHeight > 0
      ? `${mediaWidth} / ${mediaHeight}`
      : undefined;

  return (
    <div
      data-testid={`participant-tile-${participant.id}`}
      data-presenting={participant.isPresenting ? 'true' : undefined}
      className={`relative w-full h-full flex items-center justify-center ${
        isPip ? 'justify-end items-end' : ''
      }`}
    >
      <motion.div
        layout
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className={`group relative overflow-hidden select-none rounded-2xl w-full h-full ${
          isPip ? 'shadow-[0_12px_32px_rgba(0,0,0,0.55)] ring-1 ring-white/15' : ''
        } ${
          isSpeakingActive ? 'ring-2 ring-[#a8c7fa]' : ''
        } ${stageBgClass}`}
        style={{
          background: stageBgClass
            ? undefined
            : showVideo || showRelayedScreen
              ? '#131314'
              : tileGradient,
          filter: filterCss || undefined,
          maxWidth: videoAspectRatio ? '100%' : undefined,
          maxHeight: videoAspectRatio ? '100%' : undefined,
        }}
      >
        {/* Visual Effects Animated Layer when avatar is shown */}
        {cssEffects && <VisualEffectsOverlay effects={cssEffects} compact={compact || isPip} />}

        {/* Relayed screen-share frame (shown seamlessly when WebRTC video frame hasn't arrived) */}
        {showRelayedScreen && remoteScreenFrame && (
          <img
            src={remoteScreenFrame.dataUrl}
            alt={`صفحه به‌اشتراک‌گذاشته‌شده ${participant.name}`}
            data-testid={`relayed-screen-${participant.id}`}
            className="absolute inset-0 w-full h-full object-contain bg-[#131314] z-10"
          />
        )}

        {/* Video or Exact Google Meet Concentric Avatar Stage (audio is handled exclusively by RemoteAudioHub) */}
        {showVideo ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={syncVideoDimensions}
            onLoadedData={syncVideoDimensions}
            onResize={syncVideoDimensions}
            className={`w-full h-full block object-contain bg-[#131314] ${
              isLocal && !participant.isPresenting ? 'scale-x-[-1]' : ''
            } ${showRelayedScreen ? 'opacity-0' : 'opacity-100'}`}
          />
        ) : showRelayedScreen ? null : (
        <div className="relative z-10 w-full h-full flex items-center justify-center">
          {/* Concentric Meet halo ring (exact match to Screenshot 1) */}
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className={`rounded-full bg-white/10 flex items-center justify-center ${
                isPip ? 'w-16 h-16' : compact ? 'w-20 h-20' : 'w-32 h-32 sm:w-36 sm:h-36'
              }`}
            />
            {isSpeakingActive && (
              <>
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-2 border-[#a8c7fa]/70"
                  initial={{ scale: 0.92, opacity: 0.8 }}
                  animate={{ scale: 1.48, opacity: 0 }}
                  transition={{ duration: 1.25, repeat: Infinity, ease: 'easeOut' }}
                />
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-2 border-[#a8c7fa]/50"
                  initial={{ scale: 0.92, opacity: 0.6 }}
                  animate={{ scale: 1.28, opacity: 0 }}
                  transition={{ duration: 1.25, delay: 0.35, repeat: Infinity, ease: 'easeOut' }}
                />
              </>
            )}
            <motion.div
              animate={isSpeakingActive ? { scale: [1, 1.05, 1] } : { scale: 1 }}
              transition={{ duration: 0.7, repeat: isSpeakingActive ? Infinity : 0 }}
              className={`absolute rounded-full flex items-center justify-center font-medium text-white shadow-inner ${
                isPip
                  ? 'w-12 h-12 text-xl'
                  : compact
                    ? 'w-14 h-14 text-2xl'
                    : 'w-24 h-24 sm:w-28 sm:h-28 text-4xl sm:text-5xl'
              }`}
              style={{ backgroundColor: orbColor }}
            >
              {getInitialChar(participant.name)}
            </motion.div>
          </div>
        </div>
      )}

      {/* Top-Left Speaking Audio Wave Pill / Muted Mic Badge (Matches Screenshot 4) */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5">
        {!participant.micOn ? (
          <div
            title="میکروفون بسته است"
            className={`rounded-full bg-[#131314]/65 backdrop-blur-sm text-white flex items-center justify-center ${
              isPip || compact ? 'w-6 h-6' : 'w-7 h-7'
            }`}
          >
            <span className={isPip || compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}>
              <MicOffIcon />
            </span>
          </div>
        ) : (
          <div
            title="میکروفون روشن است"
            className={`rounded-full flex items-center justify-center transition-colors ${
              isSpeakingActive
                ? 'bg-[#a8c7fa] text-[#062e6f]'
                : 'bg-[#1a73e8]/90 text-white'
            } ${isPip || compact ? 'w-6 h-6' : 'w-7 h-7'}`}
          >
            <div className="flex items-center gap-[2px] h-3">
              {[0, 1, 2].map((bar) => (
                <span
                  key={bar}
                  className={`w-[2.5px] rounded-full bg-current ${
                    isSpeakingActive ? 'meet-wave-bar' : 'h-1.5'
                  }`}
                  style={{
                    height: isSpeakingActive ? (bar === 1 ? '12px' : '8px') : bar === 1 ? '9px' : '5px',
                    animationDelay: `${bar * 0.14}s`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Center Hover Action Pill (Exact Match to Screenshot 3 PiP & Tile Hover) */}
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
        <div className="pointer-events-auto flex items-center gap-1 px-2 py-1.5 rounded-full bg-[#202124]/85 backdrop-blur-md border border-white/10 shadow-xl">
          <button
            type="button"
            onClick={() => onTogglePin(participant.id)}
            aria-label={isPinned ? `لغو پین ${participant.name}` : `پین کردن ${participant.name}`}
            title={isPinned ? 'لغو پین' : 'پین کردن در صفحه'}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isPinned ? 'bg-[#a8c7fa] text-[#062e6f]' : 'text-[#e3e3e3] hover:bg-white/15'
            }`}
          >
            <span className="w-4 h-4">
              <PinIcon />
            </span>
          </button>

          {isLocal && onOpenEffects && (
            <button
              type="button"
              onClick={onOpenEffects}
              aria-label="پس‌زمینه‌ها و جلوه‌ها"
              title="پس‌زمینه‌ها و جلوه‌ها"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#e3e3e3] hover:bg-white/15 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          )}

          {isViewerHost && !isLocal && participant.role === 'student' && !participant.canSpeak && onHostGrantMic && (
            <button
              type="button"
              onClick={() => onHostGrantMic(participant.id)}
              aria-label={`اجازه صحبت به ${participant.name}`}
              title="اجازه صحبت"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#81c995] hover:bg-[#2c6a38]/50 transition-colors cursor-pointer"
            >
              <Mic className="w-4 h-4" />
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
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#f28b82] hover:bg-[#dc362e]/30 transition-colors cursor-pointer"
            >
              <MicOff className="w-4 h-4" />
            </button>
          )}

          {isViewerHost && !isLocal && onHostRemove && (
            <button
              type="button"
              onClick={() => onHostRemove(participant.id)}
              aria-label={`حذف ${participant.name} از کلاس`}
              title="اخراج از کلاس"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#f28b82] hover:bg-[#dc362e]/30 transition-colors cursor-pointer"
            >
              <UserX className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/25 to-transparent z-10"
      />

      {/* Bottom Name & Raised Hand Green Pill (Matches Screenshots 1 & 3) */}
      <div
        className={`absolute inset-x-3 bottom-2.5 z-20 flex items-center justify-between gap-2 ${
          isPip ? 'text-[11px]' : 'text-xs sm:text-[13px]'
        }`}
      >
        <div className="min-w-0 flex items-center gap-1.5">
          <AnimatePresence>
            {participant.handRaised ? (
              <motion.span
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.7, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#81c995] text-[#0a3818] font-medium shadow-sm max-w-full"
              >
                <span className="w-3.5 h-3.5 shrink-0">
                  <RaiseHandIcon />
                </span>
                <span className="truncate">{participant.name}</span>
              </motion.span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-white font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] min-w-0">
                {isPinned && (
                  <span className="w-3.5 h-3.5 shrink-0 text-[#a8c7fa]">
                    <PinIcon />
                  </span>
                )}
                <span className="truncate">
                  {participant.name}
                  {isLocal && !isPip ? ' (شما)' : ''}
                </span>
              </span>
            )}
          </AnimatePresence>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px] text-white/80 drop-shadow">
          {showVideo && cameraResolution && !participant.isPresenting && !compact && !isPip && (
            <span className="hidden md:inline font-mono tabular-nums">
              {cameraResolution.width}×{cameraResolution.height}
            </span>
          )}
          {participant.role === 'host' && !isPip && (
            <span className="text-[#a8c7fa] font-medium">استاد</span>
          )}
          {participant.role === 'student' && participant.canSpeak && !compact && !isPip && (
            <span className="text-[#81c995]">مجاز به صحبت</span>
          )}
        </div>
      </div>
      </motion.div>
    </div>
  );
};
