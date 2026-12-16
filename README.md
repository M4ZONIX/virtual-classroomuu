# کلاس مجازی

کلاس آنلاین فارسی با ویدیو، صدا، چت، وایت‌بورد، نظرسنجی و افکت‌های تصویری.
فرانت: React + Vite + Tailwind. توسعه‌ی محلی و Render از Express/WebSocket استفاده می‌کنند؛
نسخه‌ی Vercel از Functions و Upstash Redis با انتقال رویدادهای HTTP استفاده می‌کند.

## راه‌اندازی روی Vercel

[صفحهٔ راه‌اندازی Vercel و اتصال خودکار Redis را باز کنید](VERCEL_SETUP.md).
مخزن GitHub خصوصی است، پس Deploy را از داخل حساب Vercel دارای دسترسی به مخزن آغاز کنید؛
اتصال Upstash را فقط یک‌بار تأیید کنید تا متغیرهای Redis خودکار به پروژه اضافه شوند.

## اجرا روی کامپیوتر

```bash
npm install
npm run dev        # http://localhost:3000
npm test
```

## انتشار روی Vercel

1. مخزن خصوصی را از [Vercel New Project](https://vercel.com/new) import کنید؛ `vercel.json`
   تنظیمات بیلد و API را انجام می‌دهد.
2. [Upstash Redis را از Marketplace وصل کنید](https://vercel.com/marketplace/upstash) تا
   `UPSTASH_REDIS_REST_URL` و `UPSTASH_REDIS_REST_TOKEN` به پروژه اضافه شوند.
3. برای کلاس‌هایی که شبکه‌ی شرکت‌کنندگان به TURN نیاز دارد، متغیرهای TURN را نیز در Vercel تنظیم کنید.
4. Deploy کنید. توابع `/api/*` روی Vercel اجرا می‌شوند و فایل‌های React از همان دامنه سرو می‌شوند.

Vercel میزبان اجرای فرانت و API است؛ Redisِ مدیریت‌شده از طریق Integration لازم است چون
توابع serverless حافظه‌ی مشترک یا WebSocket دائمی ندارند. نسخه‌ی Vercel رویدادهای کلاس و
سیگنالینگ WebRTC را با polling سبک HTTP جابه‌جا می‌کند؛ خودِ جریان صدا و تصویر همچنان
مستقیم بین مرورگرها با WebRTC برقرار می‌شود. در نتیجه از polling کمی تأخیر بیشتر از WebSocket دارد.
برای توسعه‌ی محلی نیازی به Redis نیست.

### انتشار روی Render (اختیاری)

فایل `render.yaml` همچنان اجرای یکپارچه‌ی Express و WebSocket را روی Render تنظیم می‌کند:
در Render گزینه‌ی **New → Blueprint** را انتخاب و مخزن را وصل کنید. سرور، فرانت و WebSocket
روی همان دامنه اجرا می‌شوند.

### سرور TURN (برای اتصال ویدیو)
بدون TURN، بعضی کاربران (موبایل، شبکه‌های سخت‌گیر) به هم وصل نمی‌شوند. یک سرویس TURN رایگان بگیرید
(مثلاً Metered یا Cloudflare Calls) و در Render این متغیرها را بگذارید:

| متغیر | مثال |
|---|---|
| `TURN_URLS` | `turn:host:3478,turns:host:443?transport=tcp` |
| `TURN_USERNAME` | نام کاربری سرویس |
| `TURN_CREDENTIAL` | رمز سرویس |
| `STUN_URLS` (اختیاری) | `stun:stun.cloudflare.com:3478` |

رمز TURN فقط در متغیرهای سرور می‌ماند و از مسیر `/api/ice` به مرورگر می‌رسد.

### Docker
```bash
docker build -t virtual-classroom .
docker run -p 3000:3000 virtual-classroom
```

## افکت‌های تصویر
- جداسازی فرد از پس‌زمینه با MediaPipe Selfie Segmentation؛ مدل و wasm از `/mediapipe` (همین دامنه) لود می‌شود
  و هنگام `npm install` به `public/mediapipe` کپی می‌شود.
- محو پس‌زمینه، پس‌زمینه‌های مجازی، فیلترها، نور استودیو و انیمیشن‌ها روی canvas اعمال می‌شوند
  و خروجی برای بقیه‌ی شرکت‌کننده‌ها هم ارسال می‌شود.
- افکت‌ها فقط وقتی روشن باشند CPU مصرف می‌کنند. اگر تب مرورگر در پس‌زمینه برود، مرورگر نرخ فریم را کم می‌کند.

## محدودیت‌ها
- در Vercel، وضعیت اتاق‌ها با Redis نگهداری می‌شود و پس از ۶ ساعت منقضی می‌شود.
- اتصال ویدیو از WebRTC همتا‌به‌همتا استفاده می‌کند؛ برای شبکه‌های محدود، TURN را تنظیم کنید.
- فونت‌ها از npm (`@fontsource`) می‌آیند و هیچ درخواستی به Google Fonts زده نمی‌شود.
