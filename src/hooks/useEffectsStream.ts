import { useEffect, useMemo, useRef, useState } from 'react';
import type { VisualEffectsConfig } from '../shared/types.ts';
import { createEffectsPipeline, hasAnyEffect } from '../utils/effectsPipeline.ts';

/**
 * اگر افکتی فعال باشد، تصویر دوربین را از canvas رد می‌کند و استریم جدید می‌دهد.
 * بدون افکت، همان استریم اصلی برمی‌گردد (بدون مصرف CPU اضافه).
 * تغییرات ترک صدا (روشن/خاموش کردن میکروفون) باعث بازسازی پایپ‌لاین تصویر نمی‌شود!
 */
export function useEffectsStream(
  source: MediaStream | null,
  effects: VisualEffectsConfig,
  enabled: boolean,
  onError?: (message: string) => void,
): MediaStream | null {
  const effectsRef = useRef(effects);
  effectsRef.current = effects;

  const videoTrack = source?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
  const videoTrackId = videoTrack?.id ?? '';
  const audioTracks = source?.getAudioTracks().filter((t) => t.readyState === 'live') ?? [];
  const audioKey = audioTracks.map((t) => t.id).join(',');

  const active = enabled && Boolean(videoTrack) && hasAnyEffect(effects);

  const [processed, setProcessed] = useState<{ trackId: string; videoTrack: MediaStreamTrack } | null>(null);

  useEffect(() => {
    if (!active || !videoTrack) {
      setProcessed(null);
      return;
    }
    const videoOnlySource = new MediaStream([videoTrack]);
    const pipeline = createEffectsPipeline(videoOnlySource, () => effectsRef.current, onError);
    if (!pipeline) {
      setProcessed(null);
      return;
    }
    const outVideoTrack = pipeline.stream.getVideoTracks()[0];
    if (outVideoTrack) {
      setProcessed({ trackId: videoTrack.id, videoTrack: outVideoTrack });
    } else {
      setProcessed(null);
    }
    return () => pipeline.destroy();
    // Only rebuild when active state or the actual videoTrackId changes — never on mic toggle!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, videoTrackId, onError]);

  return useMemo(() => {
    if (active && processed && processed.trackId === videoTrackId && processed.videoTrack.readyState === 'live') {
      const liveAudio = source?.getAudioTracks().filter((t) => t.readyState === 'live') ?? [];
      return new MediaStream([processed.videoTrack, ...liveAudio]);
    }
    return source;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, processed, videoTrackId, audioKey, source]);
}
