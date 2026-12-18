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
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="layout-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#1e1f20] text-[#e3e3e3] border border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-white/10">
              <div>
                <h3 id="layout-modal-title" className="text-lg font-medium text-white">
                  تنظیم نما
                </h3>
                <p className="text-xs text-[#c4c7c5] mt-1">
                  نحوه نمایش شرکت‌کنندگان در صفحه کلاس
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-2">
                {modes.map((m) => {
                  const active = layoutMode === m.id;
                  return (
                    <label
                      key={m.id}
                      className={`flex items-start gap-3 p-3.5 rounded-2xl cursor-pointer transition-colors ${
                        active ? 'bg-[#004a77]/45 ring-1 ring-[#a8c7fa]' : 'bg-[#28292a] hover:bg-[#333537]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="layout-mode"
                        checked={active}
                        onChange={() => onChangeLayout(m.id)}
                        className="mt-1 accent-[#a8c7fa]"
                      />
                      <div>
                        <p className="text-sm font-medium text-white">{m.title}</p>
                        <p className="text-xs text-[#c4c7c5] mt-0.5">{m.desc}</p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-[#28292a] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="max-tiles-slider" className="text-[#e3e3e3] font-medium">
                    حداکثر کاشی‌ها در هر صفحه
                  </label>
                  <span className="text-[#a8c7fa] font-medium tabular-nums">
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
                  className="w-full accent-[#a8c7fa] cursor-pointer"
                />
                <div className="flex items-center justify-between text-[11px] text-[#8e918f] tabular-nums">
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
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-[#1e1f20] text-[#e3e3e3] border border-white/10 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-white/10 shrink-0">
              <h3 id="settings-modal-title" className="text-lg font-medium text-white">
                تنظیمات
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن تنظیمات"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto meet-scroll">
              {/* Sound Effects */}
              <section className="rounded-2xl bg-[#28292a] p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm font-medium text-white">
                    <Volume2 className="w-4 h-4 text-[#a8c7fa]" />
                    <span>افکت‌های صوتی کلاس</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soundsOn}
                    aria-label="فعال بودن افکت‌های صوتی"
                    data-checked={soundsOn}
                    onClick={() => handleToggleSounds(!soundsOn)}
                    className="meet-switch"
                  >
                    <span className="meet-switch-thumb" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#c4c7c5]">
                    <span>بلندی صدا</span>
                    <span className="tabular-nums text-white">{toPersianDigits(Math.round(volume * 100))}٪</span>
                  </div>
                  <input
                    type="range"
                    aria-label="بلندی صدای افکت‌ها"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    className="w-full accent-[#a8c7fa] cursor-pointer"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-[#c4c7c5]">پیش‌نمایش صداها:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['join', 'ورود'],
                        ['leave', 'خروج'],
                        ['micOn', 'میکروفون'],
                        ['handRaise', 'دست بالا'],
                        ['micGranted', 'اجازه صحبت'],
                        ['chat', 'پیام چت'],
                        ['reaction', 'واکنش'],
                      ] as const
                    ).map(([soundKey, label]) => (
                      <button
                        key={soundKey}
                        type="button"
                        onClick={() => meetSounds.play(soundKey)}
                        className="px-3 py-1.5 rounded-full bg-[#333537] hover:bg-[#3c4043] text-xs text-[#e3e3e3] transition-colors cursor-pointer"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Devices */}
              <div className="space-y-4">
                <div>
                  <label htmlFor="select-mic-device" className="block text-xs font-medium text-[#c4c7c5] mb-1.5">
                    میکروفون
                  </label>
                  <select
                    id="select-mic-device"
                    value={selectedAudioInput}
                    onChange={(e) => onSelectAudioInput(e.target.value)}
                    className="w-full rounded-xl bg-[#28292a] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#a8c7fa]"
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
                  <label htmlFor="select-cam-device" className="block text-xs font-medium text-[#c4c7c5] mb-1.5">
                    دوربین
                  </label>
                  <select
                    id="select-cam-device"
                    value={selectedVideoInput}
                    onChange={(e) => onSelectVideoInput(e.target.value)}
                    className="w-full rounded-xl bg-[#28292a] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#a8c7fa]"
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
                  <span className="block text-xs font-medium text-[#c4c7c5] mb-2">
                    پس‌زمینه سریع دوربین
                  </span>
                  <div className="grid grid-cols-3 gap-2">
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
                        className={`py-2 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          bgEffect === eff
                            ? 'bg-[#a8c7fa] text-[#062e6f]'
                            : 'bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3]'
                        }`}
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
