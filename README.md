# Раскладка плитки — Android

Приложение-обёртка: веб-версия из `app/src/main/assets/www` работает внутри WebView, без интернета.
Проекты хранятся на телефоне, PDF сохраняется в папку «Загрузки».

## Сборка APK
- Автоматически: при каждом изменении GitHub собирает APK и выкладывает его в Releases:
  https://github.com/umidsodikov/tiling-app/releases/latest/download/tiling-app.apk
- Вручную: откройте папку в Android Studio и нажмите Run.

## Обновление
Скопируйте свежие файлы из `tiling-app/` в `app/src/main/assets/www/`.
