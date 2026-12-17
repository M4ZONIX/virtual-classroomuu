import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RotateCcw, Sparkles, Sun, X } from 'lucide-react';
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
import { getInitialChar } from '../utils/persianTime.ts';

interface VisualEffectsModalProps {
  open: boolean;
  effects: VisualEffectsConfig;
  userName?: string;
  onChangeEffects: (next: VisualEffectsConfig) => void;
  onClose: () => void;
}

const BACKGROUNDS: Array<{ id: BackgroundEffect; label: string; previewClass: string }> = [
  { id: 'none', label: 'بدون پس‌زمینه', previewClass: 'bg-[#3c4043]' },
  { id: 'blur-light', label: 'محو ملایم', previewClass: 'bg-[#5f6368]' },
  { id: 'blur-strong', label: 'محو قوی', previewClass: 'bg-[#202124]' },
  { id: 'classroom', label: 'کلاس مدرن', previewClass: 'bg-gradient-to-br from-[#1b3a4b] to-[#141e30]' },
  { id: 'library', label: 'کتابخانه گرم', previewClass: 'bg-gradient-to-br from-[#3b2618] to-[#1a1412]' },
  { id: 'aurora', label: 'شفق قطبی', previewClass: 'meet-aurora-bg' },
  { id: 'sunset', label: 'غروب استودیو', previewClass: 'bg-gradient-to-br from-[#4a1c40] via-[#89253e] to-[#3a6186]' },
];

const FILTERS: Array<{ id: VideoFilter; label: string; swatch: string }> = [
  { id: 'normal', label: 'طبیعی', swatch: 'bg-gradient-to-tr from-[#3c4043] to-[#8ab4f8]' },
  { id: 'warm', label: 'گرم استودیویی', swatch: 'bg-gradient-to-tr from-[#ea8600] to-[#fdd663]' },
  { id: 'cool', label: 'سرد سینمایی', swatch: 'bg-gradient-to-tr from-[#1a73e8] to-[#81d4fa]' },
  { id: 'vivid', label: 'رنگ‌های زنده', swatch: 'bg-gradient-to-tr from-[#ea4335] via-[#fbbc04] to-[#34a853]' },
  { id: 'bw', label: 'سیاه‌وسفید', swatch: 'bg-gradient-to-tr from-[#202124] to-[#bdc1c6]' },
];

const OVERLAYS: Array<{ id: VideoOverlayEffect; label: string; icon: string }> = [
  { id: 'none', label: 'بدون افکت', icon: '∅' },
  { id: 'sparkles', label: 'درخشش ستاره‌ها', icon: '✨' },
  { id: 'confetti', label: 'جشن کلاسی', icon: '🎉' },
  { id: 'snow', label: 'بارش برف', icon: '❄️' },
  { id: 'hearts', label: 'قلب‌های شناور', icon: '💖' },
  { id: 'studio-ring', label: 'نور رینگ', icon: '🔆' },
];

export const VisualEffectsModal: React.FC<VisualEffectsModalProps> = ({
  open,
  effects,
  userName = 'شما',
  onChangeEffects,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'backgrounds' | 'filters' | 'animations'>('backgrounds');

  const resetAll = () => {
    onChangeEffects({
      background: 'none',
      filter: 'normal',
      overlay: 'none',
      studioLight: false,
    });
  };

  const previewBgClass = getBackgroundStageClass(effects.background) || 'bg-[#202124]';
  const previewFilterCss = getVideoFilterCss(effects.filter, effects.studioLight);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="visual-effects-title"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          >
            {/* Header */}
            <div>
              <div>
                <span>
                  <Sparkles />
                </span>
                <div>
                  <h3 id="visual-effects-title">
                    جلوه‌های بصری و انیمیشن‌ها
                  </h3>
                  <p>
                    پس‌زمینه، فیلتر رنگ و افکت‌های متحرک دوربین
                  </p>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={resetAll}
                  title="بازنشانی جلوه‌ها"
                >
                  <RotateCcw />
                  <span>حذف همه</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن جلوه‌های بصری"
                >
                  <X />
                </button>
              </div>
            </div>

            <div>
              {/* Live Preview Stage */}
              <div
              >
                <VisualEffectsOverlay effects={effects} />
                <motion.div
                  animate={{ scale: [1, 1.03, 1] }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                >
                  {getInitialChar(userName)}
                </motion.div>
                <span>
                  پیش‌نمایش زنده جلوه
                </span>
              </div>

              {/* Studio Light Switch */}
              <div>
                <div>
                  <Sun />
                  <div>
                    <p>نورپردازی استودیویی (Studio Light)</p>
                    <p>افزایش شفافیت و روشنایی چهره در کلاس</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  aria-label="نورپردازی استودیویی"
                  checked={effects.studioLight}
                  onChange={(e) => onChangeEffects({ ...effects, studioLight: e.target.checked })}
                />
              </div>

              {/* Tabs */}
              <div>
                {(
                  [
                    ['backgrounds', 'پس‌زمینه'],
                    ['filters', 'فیلتر رنگ'],
                    ['animations', 'افکت‌های متحرک'],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              {activeTab === 'backgrounds' && (
                <div>
                  {BACKGROUNDS.map((bg) => {
                    const active = effects.background === bg.id;
                    return (
                      <motion.button
                        key={bg.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onChangeEffects({ ...effects, background: bg.id })}
                      >
                        <div />
                        <p>{bg.label}</p>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'filters' && (
                <div>
                  {FILTERS.map((flt) => {
                    const active = effects.filter === flt.id;
                    return (
                      <motion.button
                        key={flt.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onChangeEffects({ ...effects, filter: flt.id })}
                      >
                        <span />
                        <span>{flt.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'animations' && (
                <div>
                  {OVERLAYS.map((ov) => {
                    const active = effects.overlay === ov.id;
                    return (
                      <motion.button
                        key={ov.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onChangeEffects({ ...effects, overlay: ov.id })}
                      >
                        <span>{ov.icon}</span>
                        <span>{ov.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
