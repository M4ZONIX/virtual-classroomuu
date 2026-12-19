import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';

interface RemoteAudioHubProps {
  remoteStreams: Record<string, MediaStream>;
  relayAudioBlocked?: boolean;
  onUnlockRelayAudio?: () => void;
}

interface RemoteAudioItemProps {
  peerId: string;
  stream: MediaStream;
  onAutoplayBlocked: () => void;
  registerElement: (peerId: string, el: HTMLAudioElement | null) => void;
}

const RemoteAudioItem: React.FC<RemoteAudioItemProps> = ({
  peerId,
  stream,
  onAutoplayBlocked,
  registerElement,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioOnlyRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    registerElement(peerId, audioRef.current);
    return () => registerElement(peerId, null);
  }, [peerId, registerElement]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const audioTracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
    if (audioTracks.length === 0) {
      el.srcObject = null;
      audioOnlyRef.current = null;
      return;
    }

    const currentTrackIds =
      audioOnlyRef.current
        ?.getAudioTracks()
        .map((t) => t.id)
        .join(',') ?? '';
    const nextTrackIds = audioTracks.map((t) => t.id).join(',');

    if (currentTrackIds !== nextTrackIds || el.srcObject !== audioOnlyRef.current) {
      const nextAudioStream = new MediaStream(audioTracks);
      audioOnlyRef.current = nextAudioStream;
      el.srcObject = nextAudioStream;
    }

    el.muted = false;
    el.volume = 1;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        onAutoplayBlocked();
      });
    }

    const retryPlay = () => {
      if (el.paused && el.srcObject) {
        el.play().catch(() => {});
      }
    };

    for (const track of audioTracks) {
      track.addEventListener('unmute', retryPlay);
    }
    return () => {
      for (const track of audioTracks) {
        track.removeEventListener('unmute', retryPlay);
      }
    };
  }, [stream, onAutoplayBlocked]);

  return <audio ref={audioRef} autoPlay playsInline data-peer-audio={peerId} className="hidden" />;
};

/**
 * پخش‌کننده دائمی و متمرکز صدای تمام شرکت‌کنندگان (مستقل از دوربین، تخته سفید، اسپاتلایت و صفحه‌بندی)
 */
export const RemoteAudioHub: React.FC<RemoteAudioHubProps> = ({
  remoteStreams,
  relayAudioBlocked = false,
  onUnlockRelayAudio,
}) => {
  const elementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const showBanner = autoplayBlocked || relayAudioBlocked;

  const registerElement = useCallback((peerId: string, el: HTMLAudioElement | null) => {
    if (el) elementsRef.current.set(peerId, el);
    else elementsRef.current.delete(peerId);
  }, []);

  const handleAutoplayBlocked = useCallback(() => {
    setAutoplayBlocked(true);
  }, []);

  const unlockAllAudio = useCallback(() => {
    onUnlockRelayAudio?.();
    const attempts: Array<Promise<void>> = [];
    for (const el of elementsRef.current.values()) {
      if (!el.srcObject) continue;
      el.muted = false;
      el.volume = 1;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        attempts.push(p);
      }
    }
    if (attempts.length === 0) {
      setAutoplayBlocked(false);
      return;
    }
    void Promise.allSettled(attempts).then((results) => {
      const anyBlocked = results.some((r) => r.status === 'rejected');
      setAutoplayBlocked(anyBlocked);
    });
  }, [onUnlockRelayAudio]);

  // Automatically retry playing blocked remote audio on the user's next tap/click/key anywhere
  useEffect(() => {
    if (!showBanner) return;
    const unlock = () => unlockAllAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [showBanner, unlockAllAudio]);

  const entries = Object.entries(remoteStreams);

  return (
    <>
      <div aria-hidden="true" className="fixed bottom-0 left-0 w-px h-px overflow-hidden opacity-0 pointer-events-none">
        {entries.map(([peerId, stream]) => (
          <RemoteAudioItem
            key={peerId}
            peerId={peerId}
            stream={stream}
            onAutoplayBlocked={handleAutoplayBlocked}
            registerElement={registerElement}
          />
        ))}
      </div>

      {showBanner && (
        <button
          type="button"
          onClick={unlockAllAudio}
          className="fixed top-16 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 rounded-full bg-[#a8c7fa] hover:bg-[#c2d9ff] text-[#062e6f] px-4 py-2 text-xs sm:text-sm font-medium shadow-2xl cursor-pointer animate-pulse"
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>برای شنیدن صدای کلاس اینجا بزنید</span>
        </button>
      )}
    </>
  );
};
