PIXEL AI 0.3 — ANDROID ПРИЛОЖЕНИЕ

СПОСОБ 1 (самый быстрый, без программ — 1 минута):
1. Распакуйте эту папку.
2. Залейте папку (index.html, manifest.json, sw.js, icon-192.png, icon-512.png)
   на бесплатный хостинг — например, Cloudflare Pages или Netlify Drop (https://app.netlify.com/drop).
3. Откройте выданную ссылку на телефоне в Chrome.
4. Нажмите меню (три точки) -> "Установить приложение" / "Добавить на главный экран".
   На Android появится отдельное приложение Pixel AI 0.3 с вашим логотипом и без адресной строки!

СПОСОБ 2 (настоящий .apk файл через Android Studio):
1. Создайте новый проект Empty Views Activity в Android Studio (package: com.pixelai.app).
2. Положите index.html в app/src/main/assets/index.html.
3. Замените MainActivity.kt и AndroidManifest.xml файлами из папки android_studio/.
4. Нажмите Build -> Build Bundle(s) / APK(s) -> Build APK(s).
