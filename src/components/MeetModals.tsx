import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Volume2, X } from 'lucide-react';
import type { BackgroundEffect, LayoutMode } from '../shared/types.ts';
import { meetSounds } from '../utils/meetSounds.ts';
import { toPersianDigits } from '../utils/persianTime.ts';

interface LayoutModalProps {
  open: boolean;
  layoutMode: LayoutMode;
  maxTiles: number;
  onChangeLayout: (mode: LayoutMode) => void;
  onChangeMaxTiles: (maxTiles: number) => void;
  onClose: () => void;
}

const TILE_STEPS = [6, 9, 16, 30, 49];

export const LayoutModal: React.FC<LayoutModalProps> = ({
  open,
  layoutMode,
  maxTiles,
  onChangeLayout,
  onChangeMaxTiles,
  onClose,
}) => {
  const modes: Array<{ id: LayoutMode; title: string; desc: string }> = [
    { id: 'auto', title: 'خودکار', desc: 'تنظیم هوشمند چیدمان بر اساس ارائه‌دهنده و تعداد افراد' },
    { id: 'tiled', title: 'کاشی‌بندی', desc: 'نمایش همزمان شرکت‌کنندگان تا ۴۹ کاشی در یک صفحه' },
    { id: 'spotlight', title: 'نمای متمرکز', desc: 'نمایش تمام‌صفحه سخنران فعال یا فرد پین‌شده' },
    { id: 'sidebar', title: 'نوار کناری', desc: 'سخنران اصلی در مرکز و بقیه دانشجویان در نوار کناری' },
  ];

  const stepIndex = Math.max(0, TILE_STEPS.indexOf(maxTiles));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="layout-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          >
            <div>
              <div>
                <h3 id="layout-modal-title">
                  تغییر چیدمان صفحه
                </h3>
                <p>
                  انتخاب نحوه نمایش ۱۰+ شرکت‌کننده در کلاس
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن"
              >
                <X />
              </button>
            </div>

            <div>
              <div>
                {modes.map((m) => (
                  <label
                    key={m.id}
                  >
                    <input
                      type="radio"
                      name="layout-mode"
                      checked={layoutMode === m.id}
                      onChange={() => onChangeLayout(m.id)}
                    />
                    <div>
                      <p>{m.title}</p>
                      <p>{m.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div>
                <div>
                  <label htmlFor="max-tiles-slider">
                    حداکثر کاشی‌ها در هر صفحه
                  </label>
                  <span>
                    {toPersianDigits(maxTiles)} نفر
                  </span>
                </div>
                <input
                  id="max-tiles-slider"
                  type="range"
                  min={0}
                  max={TILE_STEPS.length - 1}
                  step={1}
                  value={stepIndex}
                  onChange={(e) => onChangeMaxTiles(TILE_STEPS[Number(e.target.value)] ?? 16)}
                />
                <div>
                  {TILE_STEPS.map((val) => (
                    <span key={val}>{toPersianDigits(val)}</span>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface SettingsModalProps {
  open: boolean;
  devices: MediaDeviceInfo[];
  selectedAudioInput: string;
  selectedVideoInput: string;
  bgEffect: BackgroundEffect;
  onSelectAudioInput: (deviceId: string) => void;
  onSelectVideoInput: (deviceId: string) => void;
  onChangeBgEffect: (effect: BackgroundEffect) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  devices,
  selectedAudioInput,
  selectedVideoInput,
  bgEffect,
  onSelectAudioInput,
  onSelectVideoInput,
  onChangeBgEffect,
  onClose,
}) => {
  const [soundsOn, setSoundsOn] = useState(() => meetSounds.isEnabled());
  const [volume, setVolume] = useState(() => meetSounds.getVolume());

  const audioInputs = devices.filter((d) => d.kind === 'audioinput');
  const videoInputs = devices.filter((d) => d.kind === 'videoinput');

  const handleToggleSounds = (checked: boolean) => {
    setSoundsOn(checked);
    meetSounds.setEnabled(checked);
    if (checked) meetSounds.play('micOn');
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    meetSounds.setVolume(val);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          >
            <div>
              <h3 id="settings-modal-title">
                تنظیمات صدا، تصویر و افکت‌های صوتی
              </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن تنظیمات"
          >
            <X />
          </button>
        </div>

        <div>
          {/* Sound Effects Section */}
          <section>
            <div>
              <div>
                <Volume2 />
                <span>افکت‌های صوتی کلاس مجازی</span>
              </div>
              <input
                type="checkbox"
                aria-label="فعال بودن افکت‌های صوتی"
                checked={soundsOn}
                onChange={(e) => handleToggleSounds(e.target.checked)}
              />
            </div>

            <div>
              <div>
                <span>بلندی صدای افکت‌ها</span>
                <span>{toPersianDigits(Math.round(volume * 100))}٪</span>
              </div>
              <input
                type="range"
                aria-label="بلندی صدای افکت‌ها"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
              />
            </div>

            <div>
              <p>پیش‌نمایش و تست افکت‌های صوتی:</p>
              <div>
                {(
                  [
                    ['join', 'ورود به کلاس'],
                    ['leave', 'خروج'],
                    ['micOn', 'روشن شدن صدا'],
                    ['handRaise', 'بلند کردن دست'],
                    ['micGranted', 'اجازه صحبت'],
                    ['chat', 'پیام چت'],
                    ['reaction', 'واکنش'],
                  ] as const
                ).map(([soundKey, label]) => (
                  <button
                    key={soundKey}
                    type="button"
                    onClick={() => meetSounds.play(soundKey)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Devices */}
          <div>
            <div>
              <label htmlFor="select-mic-device">
                میکروفون
              </label>
              <select
                id="select-mic-device"
                value={selectedAudioInput}
                onChange={(e) => onSelectAudioInput(e.target.value)}
              >
                {audioInputs.length === 0 ? (
                  <option value="">میکروفون پیش‌فرض سیستم</option>
                ) : (
                  audioInputs.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `میکروفون ${toPersianDigits(idx + 1)}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="select-cam-device">
                دوربین
              </label>
              <select
                id="select-cam-device"
                value={selectedVideoInput}
                onChange={(e) => onSelectVideoInput(e.target.value)}
              >
                {videoInputs.length === 0 ? (
                  <option value="">دوربین پیش‌فرض سیستم</option>
                ) : (
                  videoInputs.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `دوربین ${toPersianDigits(idx + 1)}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <span>
                جلوه پس‌زمینه دوربین
              </span>
              <div>
                {(
                  [
                    ['none', 'بدون افکت'],
                    ['blur-light', 'محو ملایم'],
                    ['blur-strong', 'محو قوی'],
                  ] as const
                ).map(([eff, label]) => (
                  <button
                    key={eff}
                    type="button"
                    onClick={() => onChangeBgEffect(eff)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
