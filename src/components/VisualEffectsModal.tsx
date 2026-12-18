import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Ban, Layers, RotateCcw, Sun, X } from 'lucide-react';
import type {
  BackgroundEffect,
  VideoFilter,
  VideoOverlayEffect,
  VisualEffectsConfig,
} from '../shared/types.ts';
import {
  VisualEffectsOverlay,
  getBackgroundStageClass,
  getVideoFilterCss,
} from './VisualEffectsOverlay.tsx';
import { BACKGROUND_IMAGES } from '../utils/backgrounds.ts';
import { getInitialChar } from '../utils/persianTime.ts';

interface EffectsPanelContentProps {
  effects: VisualEffectsConfig;
  userName?: string;
  localStream?: MediaStream | null;
  camOn?: boolean;
  onChangeEffects: (next: VisualEffectsConfig) => void;
  onClose: () => void;
}

const FEATURED_BACKGROUNDS: Array<{ id: BackgroundEffect; label: string }> = [
  { id: 'library', label: 'کتابخانه گرم' },
  { id: 'studio', label: 'اتاق مدرن' },
  { id: 'classroom', label: 'کلاس دانشگاه' },
  { id: 'sunset', label: 'غروب کوهستان' },
];

const BLUR_BACKGROUNDS: Array<{ id: BackgroundEffect; label: string }> = [
  { id: 'none', label: 'بدون افکت' },
  { id: 'blur-light', label: 'محو ملایم' },
  { id: 'blur-strong', label: 'محو قوی' },
  { id: 'aurora', label: 'شفق قطبی' },
];

const FILTERS: Array<{ id: VideoFilter; label: string; swatch: string }> = [
  { id: 'normal', label: 'طبیعی', swatch: 'bg-gradient-to-tr from-[#3c4043] to-[#a8c7fa]' },
  { id: 'warm', label: 'گرم استودیویی', swatch: 'bg-gradient-to-tr from-[#ea8600] to-[#fdd663]' },
  { id: 'cool', label: 'سرد سینمایی', swatch: 'bg-gradient-to-tr from-[#1a73e8] to-[#81d4fa]' },
  { id: 'vivid', label: 'رنگ‌های زنده', swatch: 'bg-gradient-to-tr from-[#ea4335] via-[#fbbc04] to-[#34a853]' },
  { id: 'bw', label: 'سیاه‌وسفید', swatch: 'bg-gradient-to-tr from-[#202124] to-[#bdc1c6]' },
];

const OVERLAYS: Array<{ id: VideoOverlayEffect; label: string; icon: string }> = [
  { id: 'none', label: 'بدون انیمیشن', icon: '∅' },
  { id: 'sparkles', label: 'درخشش ستاره‌ها', icon: '✨' },
  { id: 'confetti', label: 'جشن کلاسی', icon: '🎉' },
  { id: 'snow', label: 'بارش برف', icon: '❄️' },
  { id: 'hearts', label: 'قلب‌های شناور', icon: '💖' },
  { id: 'studio-ring', label: 'نور رینگ', icon: '🔆' },
];

export const EffectsPanelContent: React.FC<EffectsPanelContentProps> = ({
  effects,
  userName = 'شما',
  localStream,
  camOn = false,
  onChangeEffects,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'backgrounds' | 'filters' | 'appearance'>('backgrounds');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const showLiveVideo = Boolean(localStream && camOn);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = showLiveVideo ? localStream ?? null : null;
  }, [showLiveVideo, localStream]);

  const resetAll = () => {
    onChangeEffects({
      background: 'none',
      filter: 'normal',
      overlay: 'none',
      studioLight: false,
    });
  };

  const previewBgClass = getBackgroundStageClass(effects.background);
  const previewFilterCss = getVideoFilterCss(effects.filter, effects.studioLight);
  const hasAny =
    effects.background !== 'none' ||
    effects.filter !== 'normal' ||
    effects.overlay !== 'none' ||
    effects.studioLight;

  return (
    <div className="flex flex-col h-full bg-[#1e1f20] text-[#e3e3e3]">
      {/* Header matching Screenshot 5 */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 shrink-0">
        <h2 className="text-[17px] font-medium text-[#e3e3e3]">پس‌زمینه‌ها و جلوه‌ها</h2>
        <div className="flex items-center gap-1">
          {hasAny && (
            <button
              type="button"
              onClick={resetAll}
              title="حذف همه جلوه‌ها"
              aria-label="حذف همه جلوه‌ها"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن جلوه‌های بصری"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Live Preview Box matching Screenshot 5 */}
      <div className="px-4 shrink-0">
        <div
          className={`relative w-full aspect-[16/9] rounded-2xl overflow-hidden bg-[#131314] ring-1 ring-white/10 flex items-center justify-center ${
            !showLiveVideo ? previewBgClass : ''
          }`}
          style={!showLiveVideo && previewFilterCss ? { filter: previewFilterCss } : undefined}
        >
          {showLiveVideo ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />
          ) : (
            <>
              <VisualEffectsOverlay effects={effects} compact />
              <div className="relative z-10 w-16 h-16 rounded-full bg-[#3949ab] text-white text-2xl font-medium flex items-center justify-center shadow-lg ring-4 ring-white/10">
                {getInitialChar(userName)}
              </div>
            </>
          )}

          {/* Bottom-left blue stack badge from Screenshot 5 */}
          <button
            type="button"
            onClick={() =>
              setActiveTab((t) =>
                t === 'backgrounds' ? 'filters' : t === 'filters' ? 'appearance' : 'backgrounds',
              )
            }
            title="جابجایی سریع تب جلوه‌ها"
            aria-label="جابجایی سریع تب جلوه‌ها"
            className="absolute bottom-2.5 left-2.5 z-20 w-9 h-9 rounded-xl bg-[#4c8df6]/85 hover:bg-[#4c8df6] text-white flex items-center justify-center shadow-lg backdrop-blur-sm transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3 Google Meet Underline Tabs (Screenshot 5) */}
      <div className="grid grid-cols-3 border-b border-white/10 mt-3 px-2 shrink-0">
        {(
          [
            ['backgrounds', 'پس‌زمینه‌ها'],
            ['filters', 'فیلترها'],
            ['appearance', 'ظاهر'],
          ] as const
        ).map(([key, label]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`relative py-3 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'text-[#a8c7fa]' : 'text-[#c4c7c5] hover:text-white'
              }`}
            >
              {label}
              {active && (
                <motion.span
                  layoutId="effects-tab-indicator"
                  className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-[#a8c7fa]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto meet-scroll px-4 py-3 space-y-3">
        {activeTab === 'backgrounds' && (
          <>
            {/* Featured Card Group ("جدید") */}
            <div className="rounded-2xl bg-[#28292a] p-3">
              <p className="text-[13px] font-medium text-[#e3e3e3] mb-2.5">جدید</p>
              <div className="grid grid-cols-2 gap-2">
                {FEATURED_BACKGROUNDS.map((bg) => {
                  const active = effects.background === bg.id;
                  const img = BACKGROUND_IMAGES[bg.id];
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onChangeEffects({ ...effects, background: bg.id })}
                      className={`group relative aspect-[16/10] rounded-xl overflow-hidden transition-all cursor-pointer ${
                        active
                          ? 'ring-2 ring-[#a8c7fa] ring-offset-2 ring-offset-[#28292a]'
                          : 'ring-1 ring-white/10 hover:ring-white/30'
                      }`}
                    >
                      {img ? (
                        <img
                          src={img}
                          alt={bg.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className={`w-full h-full ${getBackgroundStageClass(bg.id)}`} />
                      )}
                      <span className="absolute inset-x-0 bottom-0 px-2 py-1 text-[11px] font-medium text-white bg-gradient-to-t from-black/80 to-transparent text-right">
                        {bg.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Blur and Personal Group */}
            <div className="rounded-2xl bg-[#28292a] p-3">
              <p className="text-[13px] font-medium text-[#e3e3e3] mb-2.5">محو کردن و ساده</p>
              <div className="grid grid-cols-2 gap-2">
                {BLUR_BACKGROUNDS.map((bg) => {
                  const active = effects.background === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onChangeEffects({ ...effects, background: bg.id })}
                      className={`flex flex-col items-center justify-center gap-1.5 h-16 rounded-xl transition-all cursor-pointer ${
                        bg.id === 'aurora' ? 'meet-aurora-bg text-white' : 'bg-[#333537] text-[#e3e3e3]'
                      } ${
                        active
                          ? 'ring-2 ring-[#a8c7fa] ring-offset-2 ring-offset-[#28292a]'
                          : 'hover:bg-[#3c4043]'
                      }`}
                    >
                      {bg.id === 'none' && <Ban className="w-4 h-4 text-[#c4c7c5]" />}
                      <span className="text-xs font-medium">{bg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'filters' && (
          <div className="rounded-2xl bg-[#28292a] p-3 space-y-2.5">
            <p className="text-[13px] font-medium text-[#e3e3e3]">فیلترهای رنگ دوربین</p>
            <div className="grid grid-cols-2 gap-2">
              {FILTERS.map((flt) => {
                const active = effects.filter === flt.id;
                return (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => onChangeEffects({ ...effects, filter: flt.id })}
                    className={`flex flex-col items-center gap-2 p-2.5 rounded-xl bg-[#333537] transition-all cursor-pointer ${
                      active
                        ? 'ring-2 ring-[#a8c7fa] ring-offset-2 ring-offset-[#28292a]'
                        : 'hover:bg-[#3c4043]'
                    }`}
                  >
                    <span className={`w-full h-10 rounded-lg ${flt.swatch}`} />
                    <span className="text-xs font-medium text-[#e3e3e3]">{flt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'appearance' && (
          <>
            <div className="rounded-2xl bg-[#28292a] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Sun className="w-5 h-5 text-[#fdd663] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#e3e3e3]">نورپردازی استودیویی</p>
                  <p className="text-xs text-[#c4c7c5]">روشن‌تر و شفاف‌تر کردن چهره</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={effects.studioLight}
                aria-label="نورپردازی استودیویی"
                data-checked={effects.studioLight}
                onClick={() => onChangeEffects({ ...effects, studioLight: !effects.studioLight })}
                className="meet-switch"
              >
                <span className="meet-switch-thumb" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#28292a] p-3 space-y-2.5">
              <p className="text-[13px] font-medium text-[#e3e3e3]">جلوه‌های متحرک</p>
              <div className="grid grid-cols-2 gap-2">
                {OVERLAYS.map((ov) => {
                  const active = effects.overlay === ov.id;
                  return (
                    <button
                      key={ov.id}
                      type="button"
                      onClick={() => onChangeEffects({ ...effects, overlay: ov.id })}
                      className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl bg-[#333537] transition-all cursor-pointer ${
                        active
                          ? 'ring-2 ring-[#a8c7fa] ring-offset-2 ring-offset-[#28292a]'
                          : 'hover:bg-[#3c4043]'
                      }`}
                    >
                      <span className="text-xl leading-none">{ov.icon}</span>
                      <span className="text-xs text-[#e3e3e3]">{ov.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

interface VisualEffectsModalProps {
  open: boolean;
  effects: VisualEffectsConfig;
  userName?: string;
  localStream?: MediaStream | null;
  camOn?: boolean;
  onChangeEffects: (next: VisualEffectsConfig) => void;
  onClose: () => void;
}

export const VisualEffectsModal: React.FC<VisualEffectsModalProps> = ({
  open,
  effects,
  userName,
  localStream,
  camOn,
  onChangeEffects,
  onClose,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-end p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="پس‌زمینه‌ها و جلوه‌ها"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="w-full max-w-[360px] h-full rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <EffectsPanelContent
              effects={effects}
              userName={userName}
              localStream={localStream}
              camOn={camOn}
              onChangeEffects={onChangeEffects}
              onClose={onClose}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
