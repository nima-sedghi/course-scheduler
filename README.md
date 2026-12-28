# Course Scheduler

Which two classes fit on a single day without overlapping? Import a Persian course catalog, select courses and instructors, then compare the best timetables.

## Reproduce the sample with Node 22

    npm ci
    npm test
    npm run dev

Import [the synthetic catalog](examples/courses.csv) and choose both courses. Three of the four combinations are conflict-free. With a one-day limit, only the Saturday 08:00–12:00 schedule remains. The [automated test](tests/optimizer.test.js) checks that result using the same CSV and scoring functions.

## Design choices

[Backtracking](src/lib/optimizer.js) rejects overlaps and excess attendance days before descending into the next course. Feasible schedules are ranked by days, total idle time, longest gap, daily span and preferences, in that order. Keeping just 15 results bounds result storage. Search can still grow exponentially, so the UI reports truncation after 700,000 nodes.

Files are parsed in the browser. Excel and PDF readers load only on demand. Check extracted times before relying on them, especially for PDFs. The current model treats each day/time option independently and does not enforce linked multi-day sections.

The original React app was extended with AI assistance for test coverage, result counting and lazy loading.

---

# Course Schedule Optimizer — Version 2

بهینه‌ساز برنامه کلاسی که فایل‌های واقعی ارائه دروس دانشگاه (Excel / CSV / PDF) را خودش می‌خواند،
بدون این‌که کاربر چیزی را دستی تایپ کند، و بهترین ترکیب سکشن‌های بدون تداخل را طبق اولویت‌های
Lexicographic پیدا می‌کند.

## ساختار پوشه‌ها

```
schedule-optimizer-v2/
├── index.html
├── package.json
├── vite.config.js
├── src/
│   ├── main.jsx              نقطه ورود React
│   ├── App.jsx                orchestration: آپلود → پیش‌نمایش → انتخاب دروس → نتایج
│   ├── index.css / styles.css استایل‌ها
│   ├── components/
│   │   ├── CourseSetup.jsx    انتخاب درس + استاد + ترجیح جنسیت
│   │   ├── ResultsView.jsx    پادیوم، جدول مقایسه، آمار
│   │   └── WeeklyCalendar.jsx تقویم هفتگی (جدول با rowSpan)
│   └── lib/
│       ├── timeUtils.js       روزهای هفته، تشخیص روز/ساعت با همه‌ی نگارش‌های رایج، محاسبه Gap
│       ├── normalize.js       نرمال‌سازی متن فارسی (ي/ی، ك/ک، اعداد)، Levenshtein
│       ├── parseTabular.js    تشخیص خودکار هدر + نگاشت ستون‌ها (مشترک بین Excel و CSV)
│       ├── parseExcel.js      خواندن .xlsx/.xls با SheetJS
│       ├── parseCsv.js        خواندن .csv با PapaParse
│       ├── pdfParser.js       استخراج متن از PDF با pdf.js + اصلاح ترتیب کلمات RTL + Parser ردیف‌ها
│       ├── catalog.js         تبدیل رکوردهای خام به فهرست یکتای درس→استاد→سکشن
│       ├── optimizer.js       الگوریتم Backtracking + رتبه‌بندی Lexicographic
│       └── storage.js         ذخیره‌سازی در localStorage
```

## نصب و اجرا

```bash
npm install
npm run dev       # اجرای محیط توسعه (پیش‌فرض: http://localhost:5173)
```

برای build نهایی:

```bash
npm run build      # خروجی در پوشه dist/
npm run preview    # مشاهده build نهایی
```

بک‌اند لازم نیست؛ کل پردازش (parsing فایل، matching، بهینه‌سازی) در خود مرورگر انجام می‌شود
و فایل‌های آپلودی هرگز به هیچ سروری ارسال نمی‌شوند.

## چطور فایل‌ها را آپلود کنم؟

در قدم اول («آپلود») یک یا چند فایل ارائه دروس دانشگاهت را انتخاب کن — هر ترکیبی از Excel،
CSV یا PDF قابل قبول است (مثلاً یک PDF برای دروس عمومی + یک Excel برای دروس تخصصی گروهت).
برنامه:

1. نوع هر فایل را از پسوندش تشخیص می‌دهد.
2. برای Excel/CSV، ردیف هدر را خودش پیدا می‌کند (حتی اگر هدر ردیف اول نباشد) و ستون‌های
   «نام درس، کد درس، کد ارائه، استاد، زمان‌بندی، جنسیت، ...» را بدون فرض ترتیب خاصی نگاشت می‌کند.
3. برای PDF، متن را استخراج و مشکل معروف واردات PDFهای فارسی (کلمات هر ردیف به‌صورت آینه‌ای/
   معکوس ذخیره شده‌اند) را اصلاح می‌کند، سپس با یک الگوریتم مبتنی بر الگو، هر ردیف را به
   درس/کد/استاد/روز/ساعت/جنسیت تجزیه می‌کند.

## Matching چطور کار می‌کند؟

نسخه ۲ برخلاف طرح اولیه، **فایل سومِ «دروس منتخب من» ندارد** — چون در عمل چنین فایلی معمولاً
وجود ندارد. به‌جایش، تمام رکوردهای استخراج‌شده از فایل(های) آپلودی در یک فهرست واحد ادغام و
بر اساس *کد درس* (و در نبود کد، نام نرمال‌شده‌ی درس) به دسته‌های یکتا گروه‌بندی می‌شوند. سپس
خودت در قدم «انتخاب دروس» تیک می‌زنی کدام درس‌ها را می‌خواهی — یعنی Matching بین دو فایل با
یک انتخاب مستقیم و بدون خطا از داخل داده‌ی واقعی جایگزین شده.

برای هر درسِ انتخابی، اگر چند استاد سکشن ارائه کرده باشند، همه را با تعداد سکشن‌شان می‌بینی و
یکی را انتخاب می‌کنی؛ فقط سکشن‌های همان استاد وارد بهینه‌سازی می‌شوند. جدا از آن، برای هر درس
می‌توانی ترجیح جنسیت (هر دو/آقا/خانم) و نوع محدودیت (ترجیحی/الزامی) تعیین کنی.

## Optimization چطور کار می‌کند؟

الگوریتم Backtracking تمام ترکیب‌های سکشن‌ها را (با هرس زودهنگام تداخل‌ها) بررسی و بهترین
گزینه‌ها را به ترتیب **Lexicographic** رتبه‌بندی می‌کند، دقیقاً به این ترتیب:

1. کمترین تعداد روز حضور در دانشگاه
2. کمترین Total Gap
3. کمترین Maximum Daily Gap
4. فشرده‌ترین برنامه (کمترین بازه‌ی کلی روزانه)
5. دوری از ساعات خیلی زود/خیلی دیر (بازه‌ی قابل تنظیم در تنظیمات)
6. تطابق با ترجیح جنسیت (فقط در حالت «ترجیحی» و فقط برای شکستن تساوی؛ در حالت «الزامی» از
   همان ابتدا سکشن‌های نامطابق کلاً از بهینه‌سازی حذف می‌شوند)

معیار بعدی هرگز باعث نقض معیار قبلی نمی‌شود — یعنی ۲ روز حضور با ۲ ساعت Gap همیشه از ۳ روز
حضور با صفر Gap بهتر رتبه‌بندی می‌شود. اگر هیچ ترکیب بدون تداخلی پیدا نشود، برنامه با بررسی
جفت‌های درس، دقیقاً می‌گوید کدام دو درس با هم قابل جمع نیستند.

## قابلیت‌های Robustness (تست‌شده روی فایل‌های واقعی)

- هدر در ردیف اول نباشد (تشخیص خودکار تا ۱۵ ردیف اول)
- ستون‌های اضافی / ترتیب دلخواه ستون‌ها
- سلول‌های خالی
- نگارش‌های مختلف نام روزها (با/بدون فاصله، عربی/فارسی: يكشنبه، یک شنبه، ...)
- ردیف‌های بدون روز/ساعت (مثل کلاس‌های حل تمرین) — در فایل‌های جدولی از بهینه‌سازی کنار گذاشته می‌شوند
- چند سکشن برای یک درس، چند استاد برای یک درس
- PDF با مشکل معروف ترتیب معکوس کلمات فارسی
- تفکیک نام استاد از نام درس وقتی در متن استخراج‌شده به‌هم چسبیده‌اند (با یافتن طولانی‌ترین
  پسوند مشترک بین همه‌ی ردیف‌های هم‌کد — چون نام درس برای یک کد ثابت است ولی استاد متغیر)

هر جایی که تفکیک نام استاد/درس با اطمینان کامل انجام نشود، در پیام‌های هشدار قدم پیش‌نمایش
اعلام می‌شود و می‌توانی «نام نمایشی درس» را در قدم انتخاب دروس دستی اصلاح کنی.

## ذخیره‌سازی

داده‌های پردازش‌شده (سکشن‌ها، انتخاب‌ها، تنظیمات) در `localStorage` مرورگر ذخیره می‌شوند؛
با رفرش صفحه از بین نمی‌روند. دکمه‌های «آپلود فایل جدید» و «پاک کردن اطلاعات» در بالای صفحه
همیشه در دسترس‌اند.

