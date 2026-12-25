=== Pixel AI Android PWA + Windows Desktop Icon (v4.4.4) ===

Файли в архіві:
- index.html      — оновлений сайт Pixel AI (уже з фіксом Workers Proxy, авто-ретраєм та кнопкою EXE)
- manifest.json   — конфігурація Android-додатка (відкривається на весь екран без панелі браузера)
- sw.js           — сервіс-воркер для швидкого запуску і роботи оболонки
- icon-192.png    — іконка для Android та браузера (192x192)
- icon-512.png    — велика іконка для Android splash-екрана (512x512)
- pixel_ai.ico    — іконка для ярлика Windows і PyInstaller (--icon=pixel_ai.ico)

Як поставити іконку на робочий стіл Windows (для Pixel_AI_Desktop_4_4_0.exe):
1. Поклади pixel_ai.ico в папку F:\Pixel_AI_Desktop_4_4_0_READY_with_key\
2. Правий клік по ярлику Pixel AI на робочому столі -> Властивості -> Змінити значок -> вибери pixel_ai.ico -> ОК!

Як встановити як додаток на Android:
1. Залий усі 5 веб-файлів (index.html, manifest.json, sw.js, icon-192.png, icon-512.png) в одну папку на GitHub Pages.
2. Відкрий посилання в Chrome на Android -> натисни «Установити на Android» (або меню ⋮ -> «Установити додаток»).
3. Для справжнього .apk файлу — встав посилання цього сайту на https://www.pwabuilder.com/ -> Android -> Download APK.
