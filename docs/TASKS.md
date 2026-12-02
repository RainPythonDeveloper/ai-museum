# Задания команде

Статус на 2026-12-02. Каждая задача — своя ветка, правила слияния и карта файлов в [AGENTS.md](../AGENTS.md).

## Что уже готово (в `main`)
- Хранилище (`node:sqlite`), 5 демо-экспонатов загружаются сами
- Карточка посетителя `/e/<id>` (KZ/RU/EN), главная `/`
- Админка `/admin`, форма оцифровки `/admin/new`, QR-этикетка в казахском стиле с самопроверкой `/admin/<id>`
- Структура по доменам, 108 тестов (`npm run verify`), проверка ключей (`npm run check-keys`)
- Заготовка проверки цитат для гида: `src/lib/guide/verify-claims.ts`

## Кто что делает

| Задача | Ветка | Кто |
|---|---|---|
| Оцифровка с телефона + OpenCV (`/scan`) | `feat/scan` | Claude (сессия Азамата) |
| Киоск с жестами (`/kiosk`) | `feat/kiosk` | Claude (сессия Азамата) |
| Редизайн по Mobbin: карточка (вариант A, готово), главная | `feat/design` | Claude (сессия Азамата) |
| **ИИ-гид** | `feat/guide` | тиммейт 1 |
| **Озвучка** | `feat/voice` | тиммейт 2 |
| **3D/AR, 360°, квиз** | `feat/media` | тиммейт 3 |

## Как начать (каждому)
```bash
git clone https://github.com/Alem-AI-Hackathon/hack-17450991-masters-of-disasters.git
cd hack-17450991-masters-of-disasters
npm install
# .env получить у Азамата лично (НЕ через git и не в общий чат)
npm run check-keys
npm run dev
```
Потом открыть Claude Code в этой папке и дать ему промпт своей задачи ниже.

## Промпты для Claude

### Тиммейт 1 — ИИ-гид (самое важное, 3.3)
```
Прочитай AGENTS.md, docs/PLAN.md (раздел 4.2) и docs/BRIEF.md (3.3). Создай ветку feat/guide от origin/main.
Сделай ИИ-гида для карточки экспоната /e/<id>:
- кнопка «Рассказать историю»: увлекательный рассказ только по описанию экспоната, стриминг;
- чат с уточняющими вопросами + 3 готовых вопроса-кнопки;
- выбор возраста: ребёнок / подросток / взрослый; языки kk/ru/en (язык карточки);
- каждый факт идёт с дословной цитатой из описания, все ответы проходят verifyClaims
  (src/lib/guide/verify-claims.ts), неподтверждённое выбрасывается; нет ответа в данных →
  сообщение из src/lib/guide/messages.ts; плашка «Источник» раскрывает цитату;
- scripts/eval.mjs + npm run eval: 10 провокационных вопросов (автор, цена, даты, которых нет в тексте),
  отчёт сколько гид честно отказал; результат в README.
Модель бери из npm run check-keys (OpenAI). Строку вопроса гиду вставь в {/* slot:guide */} — это children нижней панели ExhibitDock (под мини-плеером, как в Mindtrip); чат открывай шторкой снизу.
Тесты рядом с кодом. npm run verify и npm run build должны пройти. Слей в main по правилам AGENTS.md,
допиши строки 3.3 в таблицу README и строки в docs/CLAUDE_CODE_LOG.md.
```

### Тиммейт 2 — Озвучка (3.4)
```
Прочитай AGENTS.md. Создай ветку feat/voice от origin/main.
- API /api/tts: ElevenLabs, модель eleven_v3, language_code kk/ru/en (казахский проверен), кэш mp3 в
  storage/uploads/<id>/audio/<sha1(текст+голос+язык)>.mp3, отдаётся через /media; ключ только для TTS,
  /v1/user и /v1/models отвечают 401 — это нормально;
- нет ключа или ошибка → озвучка голосом браузера (speechSynthesis), без падения;
- плеер УЖЕ есть: кнопка «Тыңдау» на фото + мини-плеер внизу (ExhibitDock), сейчас читает голосом браузера через src/components/exhibit/read-aloud-store.ts; замени движок в этом store на ElevenLabs mp3 (тот же API readAloud.toggle/load/stop, useReadAloud), браузерный голос оставь запасным;
- голосовой вопрос гиду: запись с микрофона → /api/stt (OpenAI gpt-4o-transcribe, казахский) → текст;
  отдай функцию/событие, которое гид (feat/guide) подхватит.
Тесты для кэша и выбора голоса. npm run verify и npm run build. Слей в main по правилам AGENTS.md,
допиши README (3.4 озвучка) и docs/CLAUDE_CODE_LOG.md.
```

### Тиммейт 3 — 3D/AR, 360°, квиз (3.4)
```
Прочитай AGENTS.md. Создай ветку feat/media от origin/main.
- {/* slot:media */} (во вкладке 360° карточки): если у экспоната есть model (GLB) — <model-viewer> с вращением, ios-src (USDZ) для
  AR Quick Look на iPhone; встроенный 360°-тур https://vrmir3d.com/AzretSultan_VR/ в iframe
  (ленивая загрузка, подпись «© Mir3d.kz»), если у экспоната есть tourScene;
- {/* slot:quiz */} (в конце вкладки «Тарихы»): квиз из 3 вопросов по описанию (OpenAI, structured output), у каждого правильного
  ответа дословная цитата из описания, проверенная verifyClaims; кэш квиза в БД через новую миграцию;
- найди или сделай тестовую GLB-модель (CC0) и добавь к одному демо-экспонату.
Тесты. npm run verify и npm run build. Слей в main по правилам AGENTS.md, допиши README и лог.
```

## Если людей меньше
Свободную задачу заберёт Claude Азамата после своих. Не берите задачу, которая уже есть в таблице с именем.
