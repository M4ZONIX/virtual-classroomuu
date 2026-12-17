import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { MeetBrandLogo } from './MeetIcons.tsx';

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
    <div>
      <header>
        <MeetBrandLogo />
        <span>کلاس مجازی</span>
      </header>

      <main>
        <h1>{heading}</h1>
        <p dir="ltr">
          {roomId}
        </p>

        <div>
          {leaveReason === 'left' && (
            <button
              type="button"
              onClick={onRejoin}
            >
              بازگشت به کلاس
            </button>
          )}
          <button
            type="button"
            onClick={onReturnHome}
          >
            بازگشت به صفحه اصلی
          </button>
        </div>

        <div>
          <p>
            کیفیت صدا و تصویر در این جلسه چطور بود؟
          </p>
          <div>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`امتیاز ${star} از ۵`}
                onClick={() => setRating(star)}
              >
                <Star
                />
              </button>
            ))}
          </div>
          {rating > 0 && (
            <p>
              ممنون از بازخورد شما! نظر شما با موفقیت ثبت شد.
            </p>
          )}
        </div>
      </main>
    </div>
  );
};
