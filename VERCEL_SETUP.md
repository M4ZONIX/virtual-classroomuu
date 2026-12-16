# راه‌اندازی کلاس روی Vercel

## شروع سریع

1. در حساب Vercel که به مخزن خصوصی دسترسی دارد، از [New Project](https://vercel.com/new)
   مخزن `M4ZONIX/virtual-classroomuu` را import کن و شاخهٔ `main` را انتخاب کن.
2. دکمهٔ زیر را بزن و در Upstash گزینهٔ اتصال Redis به پروژهٔ Vercel را تأیید کن:

   [اتصال خودکار Upstash Redis به Vercel](https://vercel.com/marketplace/upstash)

3. مطمئن شو این متغیرها به پروژه و محیط **Production** اضافه شده‌اند:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
4. اگر متغیرها پس از اتصال اضافه شدند، در Vercel یک بار **Redeploy** کن.
   سپس آخرین Deploy با وضعیت **Ready** را با **Visit** باز کن.

تأیید اتصال در حساب Vercel لازم است؛ به‌دلایل امنیتی، GitHub نمی‌تواند دیتابیس یا
متغیرهای محرمانه را بدون اجازهٔ مالک حساب بسازد. پس از اتصال اولیه، Deployهای بعدی
با هر push به `main` خودکار اجرا می‌شوند.

## اگر ساخت کلاس خطا داد

در Vercel به **Project → Settings → Environment Variables** برو و وجود دو متغیر بالا
را برای محیط **Production** بررسی کن. اگر نبودند، از
[Upstash Marketplace](https://vercel.com/marketplace/upstash) Redis را به همین پروژه وصل کن
و بعد **Redeploy** بزن. مقدار Token را در GitHub یا کد پروژه قرار نده.

TURN برای شبکه‌هایی که WebRTC در آن‌ها محدود است اختیاری است و باید جداگانه از سرویس
TURN تهیه و در تنظیمات سرور وارد شود.
