# CheckSSL

Приложение на Next.js для массовой проверки SSL/TLS-сертификатов.

## Локальный запуск

Требуются Node.js 26.x и npm. Версия Node.js указана в `package.json`
и `.nvmrc` (для менеджеров версий с поддержкой этого файла).

```sh
npm ci
npm run dev
```

Откройте http://localhost:3000.

## Проверки и production-сборка

```sh
npm run lint
npm test
npm run typecheck
npm run build
npm start
```

Сборка использует `next/font/google` и требует доступа к Google Fonts.

## Развёртывание на Vercel

1. Загрузите проект в Git-репозиторий, включая `package-lock.json`.
2. В Vercel выберите **Add New → Project** и импортируйте репозиторий.
3. Укажите корень этого приложения как **Root Directory**. Если приложение
   находится в корне репозитория, оставьте значение по умолчанию.
4. Используйте **Framework Preset: Next.js**. Файл `vercel.json` задаёт
   установку зависимостей через `npm ci` и сборку через `npm run build`.
   Для **Output Directory** оставьте значение по умолчанию для Next.js.
   Версия Node.js 26.x задаётся через `engines.node` в `package.json`.
5. Нажмите **Deploy**.

Текущая версия приложения не требует переменных окружения. Если они появятся,
добавляйте локальные значения в `.env.local`, а значения для деплоя — в настройках
проекта Vercel в разделе **Environment Variables**, затем выполните новый деплой.
Файлы `.env*` исключены из Git; для примера настроек разрешён `.env.example`.

Маршрут `/api/check-ssl` использует Node.js runtime и ограничение выполнения
30 секунд, заданные в `src/app/api/check-ssl/route.ts`. Приложению требуется
серверная обработка запросов; статический экспорт для него не подходит.

Зависимости, результаты сборки, настройки IDE и локальная папка `.vercel`
исключены из Git через `.gitignore`.

Документация: [Next.js на Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs),
[настройки vercel.json](https://vercel.com/docs/project-configuration/vercel-json),
[версии Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).
