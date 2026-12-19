/**
 * Lightweight WebSocket media relay fallback for networks where WebRTC UDP/STUN
 * is blocked or fails to connect (e.g., strict NAT, mobile CGNAT, no TURN server).
 * Automatically stays completely idle whenever WebRTC is connected!
 */

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_INTERVAL_MS = 128; // ~2048 samples @ 16kHz -> smooth speech, tiny frames

function float32ToBase64Int16(samples: Float32Array): string {
  const buf = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64Int16ToFloat32(base64: string): Float32Array | null {
  try {
    const binary = atob(base64);
    if (binary.length < 2) return null;
    const len = binary.length - (binary.length % 2);
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const view = new DataView(bytes.buffer);
    const samples = new Float32Array(len / 2);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = view.getInt16(i * 2, true) / 0x8000;
    }
    return samples;
  } catch {
    return null;
  }
}

function downsampleBuffer(
  input: Float32Array,
  inputRate: number,
  targetRate: number,
): Float32Array {
  if (inputRate === targetRate || inputRate < targetRate) return input;
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += input[i] ?? 0;
      count += 1;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export interface RelayHandle {
  stop: () => void;
}

/**
 * Captures live microphone audio as compact 16kHz Int16 PCM base64 chunks.
 */
export function startAudioRelaySender(
  audioTrack: MediaStreamTrack,
  onChunk: (data: string, sampleRate: number) => void,
): RelayHandle | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let stopped = false;
  let ctx: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  let silentGain: GainNode | null = null;

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const stream = new MediaStream([audioTrack]);
    source = ctx.createMediaStreamSource(stream);
    // 4096 buffer gives reliable low-overhead capture across desktop & Android browsers
    processor = ctx.createScriptProcessor(4096, 1, 1);
    silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    const inputRate = ctx.sampleRate;
    const minSamplesPerChunk = Math.max(
      512,
      Math.round((TARGET_SAMPLE_RATE * CHUNK_INTERVAL_MS) / 1000),
    );
    let pending: number[] = [];

    processor.onaudioprocess = (event) => {
      if (stopped || !audioTrack.enabled || audioTrack.readyState !== 'live') return;
      const channel = event.inputBuffer.getChannelData(0);
      const down = downsampleBuffer(channel, inputRate, TARGET_SAMPLE_RATE);
      for (let i = 0; i < down.length; i += 1) {
        pending.push(down[i] ?? 0);
      }
      if (pending.length >= minSamplesPerChunk) {
        const chunk = new Float32Array(pending.splice(0, pending.length));
        const encoded = float32ToBase64Int16(chunk);
        onChunk(encoded, TARGET_SAMPLE_RATE);
      }
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);
  } catch {
    try {
      ctx?.close().catch(() => {});
    } catch {
      // ignore
    }
    return null;
  }

  return {
    stop: () => {
      stopped = true;
      try {
        if (processor) processor.onaudioprocess = null;
        source?.disconnect();
        processor?.disconnect();
        silentGain?.disconnect();
        void ctx?.close().catch(() => {});
      } catch {
        // ignore
      }
    },
  };
}

export interface AudioRelayPlayer {
  playChunk: (peerId: string, base64: string, sampleRate?: number) => void;
  unlock: () => Promise<boolean>;
  isBlocked: () => boolean;
  clearPeer: (peerId: string) => void;
  destroy: () => void;
}

/**
 * Smooth Web Audio jitter-buffered playback for incoming relayed PCM chunks.
 */
export function createAudioRelayPlayer(onAutoplayBlocked?: () => void): AudioRelayPlayer {
  let ctx: AudioContext | null = null;
  const nextPlayTime = new Map<string, number>();
  let blocked = false;
  let destroyed = false;

  const ensureContext = (): AudioContext | null => {
    if (destroyed || typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          blocked = false;
        })
        .catch(() => {
          blocked = true;
          onAutoplayBlocked?.();
        });
    }
    return ctx;
  };

  return {
    playChunk: (peerId: string, base64: string, sampleRate = TARGET_SAMPLE_RATE) => {
      const samples = base64Int16ToFloat32(base64);
      if (!samples || samples.length === 0) return;
      const audioCtx = ensureContext();
      if (!audioCtx) return;

      if (audioCtx.state === 'suspended') {
        blocked = true;
        onAutoplayBlocked?.();
      }

      try {
        const buffer = audioCtx.createBuffer(1, samples.length, sampleRate);
        buffer.getChannelData(0).set(samples);
        const node = audioCtx.createBufferSource();
        node.buffer = buffer;
        node.connect(audioCtx.destination);

        const now = audioCtx.currentTime;
        const scheduled = nextPlayTime.get(peerId) ?? now;
        // Keep jitter buffer tight (0.04s–0.45s) so voice stays real-time without buildup
        const startAt =
          scheduled < now + 0.01 || scheduled > now + 0.55 ? now + 0.04 : scheduled;
        node.start(startAt);
        nextPlayTime.set(peerId, startAt + buffer.duration);
      } catch {
        // ignore decoding glitch
      }
    },
    unlock: async () => {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      try {
        await audioCtx.resume();
        blocked = audioCtx.state !== 'running';
        return !blocked;
      } catch {
        blocked = true;
        return false;
      }
    },
    isBlocked: () => blocked,
    clearPeer: (peerId: string) => {
      nextPlayTime.delete(peerId);
    },
    destroy: () => {
      destroyed = true;
      nextPlayTime.clear();
      try {
        void ctx?.close().catch(() => {});
      } catch {
        // ignore
      }
      ctx = null;
    },
  };
}

/**
 * Captures periodic JPEG keyframes from a live screen-share MediaStream.
 */
export function startScreenRelaySender(
  screenStream: MediaStream,
  onFrame: (payload: { frame: string; width: number; height: number }) => void,
  intervalMs = 420,
): RelayHandle | null {
  if (typeof document === 'undefined') return null;
  const videoTrack = screenStream.getVideoTracks().find((t) => t.readyState === 'live');
  if (!videoTrack) return null;

  let stopped = false;
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.srcObject = new MediaStream([videoTrack]);
  void video.play().catch(() => {});

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  const capture = () => {
    if (stopped || videoTrack.readyState !== 'live' || !ctx) return;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    const maxW = 1280;
    const scale = vw > maxW ? maxW / vw : 1;
    const cw = Math.max(2, Math.round(vw * scale));
    const ch = Math.max(2, Math.round(vh * scale));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    try {
      ctx.drawImage(video, 0, 0, cw, ch);
      const frame = canvas.toDataURL('image/jpeg', 0.65);
      // Guard payload size (< 300KB base64)
      if (frame.length < 320_000) {
        onFrame({ frame, width: vw, height: vh });
      }
    } catch {
      // ignore tainted/unready frame
    }
  };

  // Capture one quick frame once video metadata is ready, then keep ticking
  const initialTimer = window.setTimeout(capture, 160);
  const timer = window.setInterval(capture, intervalMs);

  return {
    stop: () => {
      stopped = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
      video.srcObject = null;
    },
  };
}
