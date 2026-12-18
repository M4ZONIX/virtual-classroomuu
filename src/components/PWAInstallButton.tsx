import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'light' | 'dark';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'light' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const baseClass =
    variant === 'light'
      ? 'inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-[#dadce0] bg-white hover:bg-[#f1f3f4] text-[#1a73e8] text-[13px] font-medium transition-colors cursor-pointer shrink-0'
      : 'inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-white/15 bg-[#28292a] hover:bg-[#333537] text-[#a8c7fa] text-[13px] font-medium transition-colors cursor-pointer shrink-0';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={baseClass}>
        <Download className="w-4 h-4" />
        <span className="hidden sm:inline">نصب اپلیکیشن</span>
        <span className="sm:hidden">نصب</span>
      </button>
    );
  }

  if (isIOS || isAndroid) {
    return (
      <>
        <button type="button" onClick={() => setShowGuide(true)} className={baseClass}>
          <Smartphone className="w-4 h-4" />
          <span className="hidden sm:inline">نصب روی گوشی</span>
          <span className="sm:hidden">نصب</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-[#1e1f20] border border-white/10 text-[#e3e3e3] p-6 shadow-2xl text-right"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[17px] font-medium text-white">
                  {isIOS ? 'نصب روی آیفون / آیپد' : 'نصب روی اندروید'}
                </h3>
                <button
                  type="button"
                  aria-label="بستن"
                  onClick={() => setShowGuide(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#c4c7c5] hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {isIOS ? (
                <p className="text-[13.5px] leading-7 text-[#c4c7c5]">
                  ۱. دکمه <strong className="text-white">Share</strong> را در نوار پایین سافاری بزنید.
                  <br />
                  ۲. گزینه <strong className="text-white">Add to Home Screen</strong> را انتخاب کنید تا کلاس مجازی مثل اپلیکیشن نصب شود.
                </p>
              ) : (
                <p className="text-[13.5px] leading-7 text-[#c4c7c5]">
                  ۱. منوی سه‌نقطه <strong className="text-white">⋮</strong> مرورگر کروم را بزنید.
                  <br />
                  ۲. گزینه <strong className="text-white">نصب برنامه / Add to Home screen</strong> را انتخاب کنید تا نسخه تمام‌صفحه اندروید اضافه شود.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full h-10 rounded-full bg-[#a8c7fa] hover:bg-[#8ab4f8] text-[#062e6f] text-sm font-medium transition-colors cursor-pointer"
              >
                متوجه شدم
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
