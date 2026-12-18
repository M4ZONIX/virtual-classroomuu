import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { MeetBrandLogo } from './MeetIcons.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface PostCallScreenProps {
  roomId: string;
  leaveReason: 'left' | 'removed' | 'ended';
  endedByName?: string;
  onRejoin: () => void;
  onReturnHome: () => void;
}

export const PostCallScreen: React.FC<PostCallScreenProps> = ({
  roomId,
  leaveReason,
  endedByName,
  onRejoin,
  onReturnHome,
}) => {
  const [rating, setRating] = useState<number>(0);

  const heading =
    leaveReason === 'ended'
      ? `کلاس توسط ${endedByName || 'میزبان'} به پایان رسید`
      : leaveReason === 'removed'
        ? 'شما توسط میزبان از کلاس خارج شدید'
        : 'از کلاس خارج شدید';

  return (
    <div className="min-h-dvh bg-[#131314] text-[#e3e3e3] flex flex-col">
      <header className="min-h-16 pt-[env(safe-area-inset-top)] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8">
            <MeetBrandLogo />
          </span>
          <span className="text-lg font-medium text-[#e3e3e3]">کلاس مجازی</span>
        </div>
        <PWAInstallButton variant="dark" />
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 pb-12 text-center">
        <h1 className="text-3xl sm:text-4xl font-normal text-white mb-2">{heading}</h1>
        <p dir="ltr" className="text-sm font-mono text-[#c4c7c5] mb-7">
          {roomId}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
          {leaveReason === 'left' && (
            <button
              type="button"
              onClick={onRejoin}
              className="px-6 py-2.5 rounded-full border border-[#8e918f] text-[#a8c7fa] hover:bg-[#a8c7fa]/10 text-sm font-medium transition-colors cursor-pointer"
            >
              بازگشت به کلاس
            </button>
          )}
          <button
            type="button"
            onClick={onReturnHome}
            className="px-6 py-2.5 rounded-full bg-[#a8c7fa] hover:bg-[#c2d9ff] text-[#062e6f] text-sm font-medium transition-colors cursor-pointer"
          >
            بازگشت به صفحه اصلی
          </button>
        </div>

        <div className="w-full max-w-sm rounded-3xl bg-[#1e1f20] border border-white/10 p-6 space-y-4">
          <p className="text-sm text-[#e3e3e3]">
            کیفیت صدا و تصویر در این جلسه چطور بود؟
          </p>
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`امتیاز ${star} از ۵`}
                onClick={() => setRating(star)}
                className="p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Star
                  className={`w-7 h-7 transition-colors ${
                    star <= rating
                      ? 'fill-[#fdd663] text-[#fdd663]'
                      : 'text-[#8e918f]'
                  }`}
                />
              </button>
            ))}
          </div>
          {rating > 0 && (
            <p className="text-xs text-[#81c995]">
              ممنون از بازخورد شما! نظر شما ثبت شد.
            </p>
          )}
        </div>
      </main>

      <footer className="pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-center text-xs text-[#c4c7c5]">
        سازندگان: <strong className="text-white font-medium">سید . حامد . صدرا</strong>
      </footer>
    </div>
  );
};
