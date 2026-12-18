import React from 'react';
import type { BackgroundEffect, VideoFilter, VideoOverlayEffect, VisualEffectsConfig } from '../shared/types.ts';
import { BACKGROUND_IMAGES } from '../utils/backgrounds.ts';

export function getVideoFilterCss(filter: VideoFilter, studioLight: boolean): string {
  const parts: string[] = [];
  if (filter === 'warm') parts.push('sepia(0.24) saturate(1.18) brightness(1.04)');
  else if (filter === 'cool') parts.push('hue-rotate(12deg) saturate(1.08) contrast(1.06)');
  else if (filter === 'bw') parts.push('grayscale(1) contrast(1.12)');
  else if (filter === 'vivid') parts.push('saturate(1.45) contrast(1.08)');

  if (studioLight) parts.push('brightness(1.12) contrast(1.04)');
  return parts.join(' ');
}

export function getBackgroundBlurClass(bg: BackgroundEffect): string {
  if (bg === 'blur-light') return 'blur-[2px] scale-[1.02]';
  if (bg === 'blur-strong') return 'blur-[6px] scale-[1.04]';
  return '';
}

export function getBackgroundStageClass(bg: BackgroundEffect): string {
  switch (bg) {
    case 'classroom':
      return 'bg-gradient-to-br from-[#1b3a4b] via-[#243b55] to-[#141e30]';
    case 'library':
      return 'bg-gradient-to-br from-[#3b2618] via-[#2b1e16] to-[#1a1412]';
    case 'studio':
      return 'bg-gradient-to-br from-[#6b655d] via-[#4a453f] to-[#2e2a26]';
    case 'aurora':
      return 'meet-aurora-bg';
    case 'sunset':
      return 'bg-gradient-to-br from-[#4a1c40] via-[#89253e] to-[#3a6186]';
    default:
      return '';
  }
}

const SPARKLES = Array.from({ length: 16 }, (_, i) => ({
  id: i,
  left: `${6 + ((i * 19) % 88)}%`,
  top: `${8 + ((i * 23) % 80)}%`,
  delay: `${(i % 6) * 0.45}s`,
  duration: `${1.8 + (i % 4) * 0.45}s`,
  size: i % 3 === 0 ? 12 : 8,
}));

const FALLING_PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${4 + ((i * 17) % 92)}%`,
  delay: `${(i % 7) * 0.4}s`,
  duration: `${3.2 + (i % 5) * 0.6}s`,
  color: ['#1a73e8', '#ea4335', '#fbbc04', '#34a853', '#a8c7fa', '#f472b6'][i % 6],
}));

interface VisualEffectsOverlayProps {
  effects: VisualEffectsConfig;
  compact?: boolean;
}

export const VisualEffectsOverlay: React.FC<VisualEffectsOverlayProps> = ({
  effects,
  compact = false,
}) => {
  const overlay: VideoOverlayEffect = effects.overlay;
  const bgImg = BACKGROUND_IMAGES[effects.background];

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      {/* Photo Virtual Background when camera is off */}
      {bgImg && (
        <img
          src={bgImg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
      )}

      {/* Subtle Blur backdrop for blur presets */}
      {(effects.background === 'blur-light' || effects.background === 'blur-strong') && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${
            effects.background === 'blur-strong' ? 'backdrop-blur-md bg-black/25' : 'backdrop-blur-sm bg-black/10'
          }`}
        />
      )}

      {/* Studio Ring Light */}
      {(effects.studioLight || overlay === 'studio-ring') && (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(255,248,230,0.22) 0%, rgba(255,248,230,0.06) 45%, rgba(0,0,0,0.25) 100%)',
          }}
        />
      )}

      {/* Sparkles Effect */}
      {overlay === 'sparkles' &&
        SPARKLES.slice(0, compact ? 8 : 16).map((s) => (
          <span
            key={s.id}
            aria-hidden="true"
            className="meet-sparkle absolute rounded-full bg-amber-200 shadow-[0_0_8px_2px_rgba(253,230,138,0.8)]"
            style={
              {
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                '--delay': s.delay,
                '--dur': s.duration,
              } as React.CSSProperties
            }
          />
        ))}

      {/* Confetti Effect */}
      {overlay === 'confetti' &&
        FALLING_PARTICLES.slice(0, compact ? 10 : 18).map((p) => (
          <span
            key={p.id}
            aria-hidden="true"
            className="meet-fall absolute top-0 rounded-sm"
            style={
              {
                left: p.left,
                width: compact ? 6 : 8,
                height: compact ? 10 : 14,
                backgroundColor: p.color,
                '--delay': p.delay,
                '--dur': p.duration,
              } as React.CSSProperties
            }
          />
        ))}

      {/* Snow Effect */}
      {overlay === 'snow' &&
        FALLING_PARTICLES.slice(0, compact ? 10 : 18).map((p) => (
          <span
            key={p.id}
            aria-hidden="true"
            className="meet-fall absolute top-0 rounded-full bg-white/85"
            style={
              {
                left: p.left,
                width: compact ? 5 : 7,
                height: compact ? 5 : 7,
                '--delay': p.delay,
                '--dur': p.duration,
              } as React.CSSProperties
            }
          />
        ))}

      {/* Floating Hearts Effect */}
      {overlay === 'hearts' &&
        FALLING_PARTICLES.slice(0, compact ? 6 : 12).map((p) => (
          <span
            key={p.id}
            aria-hidden="true"
            className="meet-rise absolute bottom-0 text-lg select-none"
            style={
              {
                left: p.left,
                '--delay': p.delay,
                '--dur': p.duration,
              } as React.CSSProperties
            }
          >
            {p.id % 2 === 0 ? '💖' : '✨'}
          </span>
        ))}
    </div>
  );
};
