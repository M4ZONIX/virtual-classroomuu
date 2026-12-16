# کلاس مجازی

کلاس آنلاین فارسی با ویدیو، صدا، چت، وایت‌بورد، نظرسنجی و افکت‌های تصویری.
فرانت: React + Vite + Tailwind. توسعه‌ی محلی و Render از Express/WebSocket استفاده می‌کنند؛
نسخه‌ی Vercel از Functions و Upstash Redis با انتقال رویدادهای HTTP استفاده می‌کند.

## انتشار یک‌کلیکی روی Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FM4ZONIX%2Faaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa%2Ftree%2Fvercel-deploy&project-name=virtual-classroom&repository-name=virtual-classroom&integration-ids=oac_V3R1GIpkoJorr6fqyiwdhl17)

این دکمه پروژه را از همین شاخه می‌سازد و Upstash Redis را در روند راه‌اندازی پیشنهاد می‌دهد؛
برای ساخت دیتابیس و افزودن متغیرهای محرمانه باید اتصال را در حساب Vercel تأیید کنید.
بعد از این تأیید، Deployهای بعدی خودکارند. TURN برای بعضی شبکه‌ها اختیاری است و باید
اطلاعات سرویس TURN خودتان را جداگانه در تنظیمات Vercel وارد کنید.

## اجرا روی کامپیوتر

```bash
npm install
npm run dev        # http://localhost:3000
npm test
```

## انتشار روی Vercel

1. از دکمه‌ی بالای صفحه استفاده کنید، یا مخزن را دستی در Vercel import کنید؛ `vercel.json`
   بیلد فرانت و مسیرهای API را تنظیم می‌کند.
2. اگر دستی import کردید، از Marketplace یک دیتابیس **Upstash Redis** به پروژه متصل کنید تا
   `UPSTASH_REDIS_REST_URL` و `UPSTASH_REDIS_REST_TOKEN` به‌صورت Environment Variables اضافه شوند.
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
