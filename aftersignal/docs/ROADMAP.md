# ROADMAP · подробная инструкция для разработчика и ИИ-агента · 31.12.2026

Q2.12 · Открытие центра Краснодара из поиска и кнопкой без зависимости от 504 Overpass. Вне этого района доступность провайдера не гарантирована.

Q2.6 / Q2.12 · Недостающие сюжетные здания на динамической карте заменяются явно обозначенным лагерем при наличии свободного места.

Q2.12 · Выбор доступных зданий клавиатурой и возврат к обычному старту до подтверждения.

Q2.12 · Поиск на глобусе больше не позволяет подтвердить предыдущий район после изменения строки.

Q2.12 · При ошибке загрузки можно открыть встроенный OSM без автоматической смены мира.

Q2.12 · PARTIAL. Готовность OSM-района, объяснение ошибки и повторный запрос у кнопки выбора, повторное открытие сохранённого района.

Q2.12 · Готовность кнопки берега проверяется после ответа карты. Один повтор 502/503/504 в пределах прежнего времени ожидания, без обхода ограничений провайдера.

Q2.6 / Q2.12 · Восстановлены две секции окна при центральном перпендикулярном стыке, общий запас здания и готовность кнопки входа. Прямой сценарий укрепления окон в Chromium остаётся неподтверждённым.

Q2.2 / Q2.5 · Проверены подход пешком к водительской двери и работа печи в доме с отдельной гостиной в Вадуце.

Q2.12 · Глобус по умолчанию использует реальные OSM-районы. Ручной повтор при ошибке, явный выбор учебной карты и модели сохранён.

Надёжность сохранений · Повтор атомарной замены при кратком EPERM на Windows проверен для обычной записи и контрольных копий.

Q2.12 · PARTIAL. Фокус после смены состава группы и зазор слева при 800×600 проверены в Chromium. Остальные экраны требуют отдельной проверки.

**Уточнения владельца 31.12.2026, 11:03–11:05 UTC+3:** главное меню с отдельным созданием героя (без быстрых кнопок механика/фельдшера), выбором района на глобусе и увеличением до конкретного здания, кнопкой входа и кодом группы для безопасного спавна рядом с другом. В игровом HUD основные разделы идут вертикальными иконками сверху слева, мудлеты справа. Реальные OSM-снимки явно отличать от процедурных моделей; не утверждать, что неподготовленный город имеет точные реальные дома. Группа использует существующую защиту профилей; новый герой может появиться рядом с участником, сохранённого героя не телепортировать; не менять сетевую оптимизацию/масштабирование.

**Уточнение владельца 31.12.2026, 10:30 UTC+3:** мудлеты сверху справа по принципу Project Zomboid, только реально активные состояния; переделать все окна GUI с профильными скиллами. Не ограничивать все экраны списками: инвентарь — сетка предметов и контекстные кнопки, ремесло — карточки рецептов, здоровье — схема тела, дневник — графическая прогрессия, остальные экраны — тематически ясная компоновка. Сохранять клавиатуру, мышь, реальные данные и доступность. Стилизовать всю семью, а не только палитру.

**Уточнение владельца 31.12.2026, 10:19 UTC+3: GUI и удобство управления — главная часть играбельной базы, перед новым сетевым кодом.** Все вновь реализуемые механики проверять через реальные игровые меню и управление мышью/клавиатурой; единая родная палитра тёмной эмали/латуни/зелёного радиотекста, понятный первичный выбор, короткие актуальные подсказки, реальные показатели, никаких декоративных фальшивых кнопок. Проверять минимум обычный 1280×720 и компактный 800×600 с крупным текстом для изменений GUI, без перекрытий и без потери управления; показывать реальные снимки. Не ждать финальной косметики: Q2.12 идёт параллельно каждой базовой механике.

**Ориентир №1: Project Zomboid.** Rotline должна ощущаться как самостоятельная изометрическая survival-игра с полноценным миром, глубокой взаимосвязью предметов, здоровья, транспорта, местности и заражённых; не как набор демонстрационных механик и прямоугольников. Управление должно быть современным, под реальное время браузера, сервер экономным. **Ориентир №2: Cataclysm: Dark Days Ahead — главный открытый технический репозиторий.** Перед каждой поставкой читать указанные исходники и сравнить с текущим Rotline. Использовать идеи, модели данных и алгоритмы, адаптируя к TypeScript/Node/Pixi/Canvas, не копировать защищённые изображения или закрытый код Zomboid. При прямой адаптации CDDA соблюдать CC BY-SA 3.0 и регистрировать атрибуцию/изменения; см. LICENSE. Не использовать непроверенные сторонние скрипты.

Изначальный порядок P0→P1→P2→P3 обновлён владельцем 10:15: **сейчас играбельная база Q1/Q2, затем новый сетевой код/масштабирование P0.** Существующие проверенные исправления сохраняются. **Уточнение владельца 31.12.2026, 10:15 UTC+3:** «Просто сделай сейчас базу, а потом уже сетевой код. Саму игру проработай по плану». Новая оптимизация сетевого протокола, prediction, масштабирование и load-ladder P0 приостанавливаются до играбельного фундаментального цикла. Не откатывать уже проверенную сеть/сохранение; точечно исправлять только критичный блокер фактической игры. Приоритет Q1/Q2: предметы и реальные взаимодействия, выживание/ремесло, хранение/убежище, транспорт, заражённые, города/комнаты, звук и UI. Короткая сборка, целевой сценарий, фактическая игра; полный регресс и сетевые замеры на отдельном крупном рубеже, не после мелочей. Владелец требует **push каждой завершённой механики в main** (проверка через существующую gdd/worldgen, обычный fast-forward; не force и не новые ветки). Владелец снял лимит четырёх игроков; 4 — базовый измерительный сценарий, не ограничение. Документы: [QUALITY_PLAN](QUALITY_PLAN.md), [SESSION_STATE](SESSION_STATE.md), [GDD_MATRIX](GDD_MATRIX.md), [TESTING](TESTING.md), [AGENTS.md](../../AGENTS.md). Сохранять предыдущий GDD и поправку №1; запрет расширения карманов/массы/сумок.

## Как работать по каждой карточке
1. Прочитать состояние, профильные skills и конкретные открытые источники. В DECISIONS зафиксировать pinned commit, файл, участок, вывод и соответствие GDD. Не выбирать framework заново.
2. Найти реальные исходники клиента/сервера и пробел, воспроизвести его; один помощник кодирует независимую часть, главный интегрирует и проверяет; затем перекрёстная проверка.
3. Реализовать цель целиком, не просто документировать: серверный авторитет, сетевые состояния, интерфейс, визуал/анимации, ошибки/отмена/reconnect, данные и баланс. Соблюдать общую архитектуру, не ломать Wispbyte и старые механики.
4. Максимум три содержательных сценария: целевой результат, интеграция/регрессия и реальная игра Chromium. Уточнение владельца 09:27: обычный блок — сборка, одна целевая проверка, один короткий реальный сценарий; полный общий регресс перед крупным рубежом и при фундаментальных изменениях, не после каждой мелочи. Сначала рабочая база, не бесконечные проверки. Для визуала реальные кадры, для производительности численные p95/max/CPU/RAM/wire. Не выдавать CI за ПК владельца.
5. Обновить статусы/цифры/ссылки и следующее действие по завершению, push, перейти к следующему незакрытому результату без ожидания. При блокере отметить точно и продолжить независимое. Не отмечать DONE до доказанного результата.

## Reuse-first: обязательный выбор готового кода
Перед каждой карточкой поиска выбрать минимум один открытый релевантный GitHub проект/библиотеку и CDDA, прочитать исходный файл и его тесты, проверить лицензию, адаптировать подходящий модуль, а не реализовывать повторно. В [REUSE_REGISTER](REUSE_REGISTER.md) фиксировать ссылку/SHA/путь/лицензию, что применено; если собственный код — почему существующий не подходит. Кандидаты: colyseus/schema (дельта-состояния), ws (сеть), rbush (пространственный индекс), Yuka (ИИ), rot.js (FOV/генерация), Matter.js (физика), PixiJS (рендер), Suroi (структура реальной 2D multiplayer-игры, GPL; до решения лицензии только анализ). CDDA — основной источник глубоких механик, Zomboid — главный референс пользовательского опыта.

## Источники и каталог навыков
- [CDDA, закреплённый commit 74a0eb1d](https://github.com/CleverRaven/Cataclysm-DDA/tree/74a0eb1dd613b602df297abce03901c023e20e56), [лицензия](https://github.com/CleverRaven/Cataclysm-DDA/blob/74a0eb1dd613b602df297abce03901c023e20e56/LICENSE.txt). Пути в карточках существуют на этой версии; перед использованием открыть именно указанный файл.
- [Project Zomboid — Zed Clients](https://projectzomboid.com/blog/news/2020/06/zed-clients/), [ZedLocation](https://projectzomboid.com/blog/news/2018/12/zedlocation/), [In'Sync](https://projectzomboid.com/blog/news/2020/10/insync/), [Do Open](https://projectzomboid.com/blog/news/2020/06/do-open/). Для игровых механик изучать официальные материалы и актуальную игру, не чужой код. [CDDA MAPGEN](https://docs.cataclysmdda.org/JSON/MAPGEN.html), [MONSTERS](https://docs.cataclysmdda.org/JSON/MONSTERS.html).
- [18 проектных skills](../../.agents/skills/SOURCES.md) из Apache-2.0 репозитория, открывать указанную папку `.agents/skills/<название>/SKILL.md` и нужные references. [Node perf_hooks](https://nodejs.org/api/perf_hooks.html), [PixiJS 8 performance](https://pixijs.com/8.x/guides/production/performance-tips/), [MDN rAF](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame).

## Очередь
| ID | Статус | Результат |
|---|---|---|
| Q0.1 | DONE | Серверный baseline |
| Q0.2 | DEFERRED (проверенные части сохранены) | Сервер и протокол под реальной нагрузкой |
| Q0.2a | DONE (допуск, масштабирование открыто) | Вместимость одного мира без фиксированного лимита 4 |
| Q0.3 | DEFERRED (сеть; UI продолжается в Q2.12) | Современное управление и визуальная синхронизация |
| Q0.4 | DEFERRED | Масштабирование симуляции и пределы |
| Q1.1 | PARTIAL (визуальная поставка подтверждена) | Заражённые: оригинальный визуал и движения |
| Q1.2 | PARTIAL (фургон подтверждён) | Транспорт: оригинальные модели и визуальная читаемость |
| Q1.3 | PARTIAL | Ощущения игрока, камеры, взаимодействия и действия (GDD-08/15) |
| Q2.1 | PARTIAL | Поведение заражённых и шум/путь (GDD-07) |
| Q2.2 | PARTIAL | Функциональный транспорт и мастерские (GDD-09) |
| Q2.3 | PARTIAL | Предметы, лут и осмысленная экономика (GDD-04) |
| Q2.4 | PARTIAL | Навыки, профессии, прогресс и персонажи (GDD-05) |
| Q2.5 | PARTIAL | Физиология, медицина, потребности и последствия (GDD-06) |
| Q2.6 | PARTIAL | Города, районы и живой мир (GDD-02/03/12) |
| Q2.7 | PARTIAL | Погода, календарь, свет и видимость (GDD-12) |
| Q2.8 | PARTIAL | Убежище, изготовление, бытовая инфраструктура (GDD-10) |
| Q2.9 | PARTIAL | NPC, события и сюжетные последствия (GDD-01/11) |
| Q2.10 | PARTIAL | Сессии, сеть и устойчивость (GDD-13) |
| Q2.11 | PARTIAL | Полный визуальный и аудиовизуальный слой (GDD-14) |
| Q2.12 | PARTIAL | Меню, HUD, обучение, доступность (GDD-15) |
| Q3 | TODO | Приёмка целого продукта |

## Карточки поставок — обязательные детали, а не общие пожелания

### Q0.1 · Серверный baseline · DONE

**Навыки:** performance-optimization, save-systems, web-game-playtest.

**Что исследовать:** Node perf_hooks; PZ Zed Clients (обновления по расстоянию); CDDA src/game.cpp, src/map_scale_constants.h (локальность).

**Реализация:** 4 живых клиента; idle и 120 заражённых, дождь, два очага, одна машина. Норматив 20 Гц; p95 35/50 мс; разнести simulation/checkpoint/serialize/write/network. Базовый CI 52880037233: p95 4,63–5,05 мс, max 26,65, 0/200 за 50 мс; raw 535 КБ/с/клиент. Реальный compressed wire и Wispbyte ещё не измерены.

**Приёмка/цифры:** Сценарии: build+426 тестов; живой сервер; маршрут+2 Chromium. p95 render 13,3/12,5 мс (720/1080p). Полный GDD-21 ещё открыт.

**Следующий блок:** Q0.2.

### Q0.2 · Сервер и протокол под реальной нагрузкой · IN PROGRESS

**Навыки:** performance-optimization, save-systems, pixijs-rendering.

**Что исследовать:** PZ ZedLocation/Zed Clients (приоритеты ближних и дальних); CDDA src/map.cpp, src/map_scale_constants.h (локальность); Node perf_hooks; ws.

**Реализация:** Измерено 52881709638: 4/16/32/64 получили кадры при 120 заражённых, но 32 и 64 вышли за бюджет; p95 2,45–3,27/20,29/37,49/71,61 мс; wire median 59/107/128/64 КБ/с (64 снижено пропуском снимков, min 30/100). Парный CPU A/B 52882523294 на одном runner после отсечения лишних проверок: 32 p95 45,49→28,54 мс (−37,3%), 64 69,52→57,38 (−17,5%); simulation64 46,15→34,65, 22→11 тиков >50. 64 ещё не соответствует нормативу. Повторный A/B RFC6902 delta 52884241680: 4 wire 59,1→8,7 КБ/с; 32 p95 40,89→18,58 мс, wire 124,9→61,1; 64 p95 64,42→36,72, network31,15→4,38, >50мс 23→2, minFrames42→49, 3106/3170 delta, resync0. Реальный браузер/Wispbyte PASS. 64 ещё за бюджетом и не все кадры. Обычный async checkpoint VERIFIED 52884903032 + 52885578176: 4 p95 main checkpoint 26,06→2,54мс, max tick 47,05→24; 64 p95 58,81→60,02, 11/100 overruns одинаково; критичные save/WAL сохранены, async generation barrier проверен. Не общий прирост #64. CPU2 exact verified CI 52885893345: 32 tick44,46→40,90; 64 69,55→65,16 p95 (вариативность, небольшая разница). Detailed profile 64: mobs48,09 inclusive, perception39,59, movement10,02, hearing3,4, players2,03, population0,01 (fixture без резерва); next точная геометрия/видимость. Процентили не складывать. измерить буфер, lag, p95/p99, GC, несколько комнат; тест движения, шумов, подбора и сохранения. Выделить долю sim, visible/audible, commonFrame/per-client и fsync. Оптимизировать главный источник: разовые снимки статической геометрии, revisions/dirty masks, локальные индексы, proximity interest, пакетные события; при необходимости последовательный async checkpoint с неизменным WAL и restart semantics. Не менять физику ради цифр и не сокращать число врагов.

**Приёмка/цифры:** 20 Гц, p95 ≤35 мс для базовой сцены, ≤100 КБ/с wire/client в обычном бою без стриминга геометрии; отсутствие потери подтверждённых действий. Замеры A/B на одной сцене; штатное сохранение/обрыв, два браузера. Wispbyte не объявлять проверенным по CI.

**Следующий блок:** Q0.2a.

**CPU3 VERIFIED (CI 52888314392):** exact static wall/plan candidate membership cache + dynamic blocker checks; 443/443. Same-runner 64 perception p95 32,52→29,20, simulation41,51→36,27, tick59,43→53,45; 32 tick34,34→36,01 despite sim reduction; min frames64 35→33, 9 ticks over 50 unchanged. Not stable 64 yet. No reduction in sight/AI rules; next exact optimization and representative load.

**AOI VERIFIED opt-in (CI 52893640189):** shared mob projection only for dispersed groups, clustered no projection; actual moving 32 wire48,87→30,13KB/s (−38,3%), tick7,57→8,99, 64 wire48,23→37,63 (−22,0%), tick16,72→23,71, minFrames38→43. 304/252 coverage checks, errors/resync0, 448/448 plus real two-cohort Chromium. Bandwidth tradeoff, CPU cost increases; default global remains and total stable scale not proven.

**CPU5 VERIFIED (CI 52894801866):** exact 24m broad phase only for dispersed players; same ordered progress/HP/dense fallback. 449/449. 64 scattered perception2,51→0,70ms (−72,1%), simulation7,22→5,73, full tick22,86→17,14; 32 perception1,73→0,55, tick11,96→10,26. Cluster simulation essentially unchanged due dense fallback, 64 dense target still open. CPU4 local interior grid rejected after measured cluster regression; no source in main.

**CPU6 VERIFIED (CI 52900318438):** 458/458. Shared root projection 64 armed /1073 roots median10,05→2,21мс (−78%, synthetic); actual 32 tick41,02→30,21, frame p99 2,58→2,38, min97→98; actual64 frame p99 4,63→3,99, min32→35, но tick51,41→56,94, over6→6. Exact snapshot/roster, no global stable64 claim.

**CPU7 REJECTED locally:** exact early reject preserved detection state, but real paired armed 32/64 on cloud perception p95 12,97→14,14 /19,53→21,07ms and tick26,50→27,15 /40,82→41,84. No measured gain; candidate not committed. Keep verified CPU5 + CPU6.

**CPU8 — VERIFIED exact stationary visibility:** source 0a09001a, CI52907647314, 475/475. Exact stationary body/player coordinates, floor/deck, scene/world and mutable geometry revision/map identity; 64-row bound, no change to progress/health/cone, moving and overflow paths unchanged. Real clustered32 perception17,38→15,52ms, simulation24,79→23,27, tick32,26→28,93; clustered64 perception29,03→22,67 (−21,9%), simulation36,40→31,55, tick53,26→41,57 (−21,9%), over50ms7→3, minFrames33→32. Scatter32 tick12,63→13,00,64 17,48→18,57, no gain there, 64 dense not yet stable. Exact opening/closing/movement/patch replacement, real Chromium/route/AOI/prediction/Wispbyte PASS. Native geometry invalidation documented in AGENTS. Next Q2.8a physical generator, Q0.4 multi-room cooperative scheduler candidate staged; Q2.9a and Q2.10a prepared by helper.

Exploratory transport changes rejected locally: native ws level1 no context 32/64 tick26,67→30,79 /37,24→45,00, heap134,74→169,43 /191,01→231,25 MiB, no reliable wire/frames gain; level1+context 64 tick45,96 heap240,64, no advantage. Custom shared compressed prefix worsened 64-client frame delivery and client ACK backlog in 3-room same-process WS diagnostic; no new binary protocol accepted, native ws defaults preserved. Multi-room yielding separate candidate: 72 real socket clients /160 infected in 3 worlds. Repeated steady-state CPU tick p95 38,91→24,03 and 43,93→23,48; forest/rural client gaps improved ~12–20ms, 40 clients no improvement. Multi-client diagnostic ACK backlog is still ~seconds under heavy co-located test client CPU, not accepted as stable; no claim real Wispbyte capacity. Candidate must pass CI and actual game before any push to main.


**Q0.2 — application frame flow, OPT-IN (source 5798b4e3):** First default-flow CI52913239430 failed the performance leg. Exact bounded RFC6902 composition CI52914791601 passed 486/486 + real Chromium (ack withholding, other peer, movement/release/resume). Same-runner 64 clustered tick p95 39.24→40.43 ms, network5.22→5.80, 3→2 over50, min40→41, wire32.90→24.23 KB/s; scattered64 tick19.14→23.76, network4.69→11.37, wire47.59→27.84. Cluster32 tick18.81→27.93, scatter32 9.14→11.59, no default improvement. 72 co-located socket clients/3 worlds/160 infected: observed client ACK p95 6154.92→532.31ms (−91.4%), other rooms5932.26→433.97 &5444.31→451.21, server arrival→queued ACK53.12→58.48ms, first server tick52.89→70.92, frames59→53; local exact final opt-in pair ACK4786.94→457.18, tick30.04→29.10, arrival→queued53.14→51.92, gap108.37→131.53. Mixed CPU/latency trade-off, not default, not a Wispbyte or individual browser RTT. Four outstanding parsed frames, monotonic ACK, explicit hidden frame ACK every 2 ticks, no input replay, reuses exact bounded patch chains (512KiB/8 ticks, fallback full); chains allocated only in room with opted-in readers; default unchanged, `?flow=1` experimental, host `ROTLINE_FRAME_FLOW=0` disables. No arbitrary player cap; Q0.2/Q0.4 still open.

Final opt-in source 5798b4e3, CI52915510852 all 3 groups PASS (486/486 + real opted-in/default profiles + route/baseline Chromium/AOI/prediction/Wispbyte).

### Q0.2a · Вместимость одного мира без фиксированного лимита 4 · DONE (допуск, масштабирование открыто)

**Навыки:** performance-optimization, save-systems, game-ui-ux.

**Что исследовать:** PZ multiplayer interest circles / dedicated server; CDDA src/game.cpp, src/map_scale_constants.h, src/map.cpp (локальные активные области, не пошаговый сетевой код).

**Реализация:** Убрать лимит inputs.size>=4, ввести опциональную конфигурацию хоста, корректные свободные безопасные позиции появления для больших групп, число игроков/доступность сессии, no duplicate IDs, reconnect, предметы/транспорт/взаимодействия авторитетны. 4 — только базовая сцена; 16/32/64 ступени, реальная ёмкость определяется ресурсами. При перегрузке обменивать дальнюю детализацию и частоту снимков, не уронить близкую игру.

**Приёмка/цифры:** 1: 5+ игроков, reconnect и конфликт id; 2: нагрузочная шкала 4/16/32/64 с wire, RTT, RAM, p95; 3: браузерный UI и реальные взаимодействия. Не обещать бесконечную производительность.

**Проверка 52881709638:** 16 живых клиентов, уникальные позиции, duplicate/reconnect PASS; все 427 тестов и Wispbyte PASS. 4–64 профилей допущены, но целевой бюджет при 32/64 ещё не достигнут. Q0.2 продолжает оптимизацию.

**Следующий блок:** Q0.3.

### Q0.3 · Современное управление и визуальная синхронизация · IN PROGRESS

**Навыки:** input-systems, game-feel, camera-systems, performance-optimization.

**Что исследовать:** PZ In'Sync, Do Open, Zed Clients; CDDA src/character.cpp только правила состояний; MDN requestAnimationFrame.

**Реализация:** Q0.3a VERIFIED: heartbeat 100мс, inputSeq, server ACK, watchdog 250мс, blur/visibility/menu release, дискретные команды не повторяются; WS и Chromium PASS 52883083348 (429 тестов). Q0.3b VERIFIED: 8 pose samples, remote100ms/local35ms confirmed, ≤150ms guarded extrapolation, hard snap и rAF active only; CI 52887172800 438/438, 9 intermediate actual Chromium paints, route/Wispbyte PASS, p95 draw 8,1/3,9мс. Q0.3c VERIFIED opt-in обычная открытая местность: shared exact movement, private motion grant, 100ms bounded preview, actual delayed 120ms outbound control; CI 52887762357 441/441, visual pre-ACK movement and authoritative release. По умолчанию confirmed smoothing; полное prediction/reconciliation остальных режимов ещё открыто. Клиентская визуальная реакция не отменяет серверную проверку. Локальное предсказание перемещения и replay неподтверждённых команд, ограниченная коррекция у стен, hard snap при двери/этаже; remote interpolation около 100мс, extrapolation ≤150мс. Отдельный render loop 60 Гц по возможности, не повторять расчёт HUD/мир при каждом кадре. WASD/hold, выбор контекста, доступность, камера плавно, колесо zoom, фокус не теряется.

**Приёмка/цифры:** Реальные клавиши down/up/blur, 150мс искусственная задержка и reconnect; нет залипания и повторной команды, лог ACK/коррекций; p95 render 20/33мс по GDD, серверный бюджет не ухудшается.

**Q0.3d — VERIFIED adaptive default:** source e9de7b81, CI52906868102, 474/474, actual Chromium ordinary outdoor visual movement before delayed 120ms outbound ACK (ack16/seq19), confirmed stop, explicit opt-out. Guard only optional grant: room start <24ms, deadline28ms, >=40ms room work triggers 200ms backoff, no simulation/input cuts. Prior unguarded candidate rejected (dense64 tick57,83→68,81, >50ms12→35). Adaptive paired live: cluster32 tick45,65→35,01, frames82→89; cluster64 63,39→65,27, over17→15, frames25→24; scatter32 14,71→16,96 with2643 grants, scatter64 26,75→21,86 with1190 grants, frames16→21. Mixed small costs/gains, no stable64 claim; default is narrow and optional, `?prediction=0`/server env off retains confirmed-only. Route, actual baseline Chromium, AOI, Wispbyte passed. Next CPU8 exact stationary visibility, Q2.8a generator and Q2.9a clinic local combined tsc+6 focused tests ready. Q0.2/Q0.3 remain IN PROGRESS.

**Следующий блок:** Q0.4.

### Q0.4 · Масштабирование симуляции и пределы · TODO

**Навыки:** performance-optimization, game-ai, procedural-gen.

**Что исследовать:** PZ ZedLocation/Zed Clients; CDDA src/game.cpp, src/map.cpp, src/monmove.cpp.

**Реализация:** Близкое активное окружение, дальние группы и локальные индексы, stagger решений, переиспользование маршрута/акустики, ревизии дверей/графа, offscreen состояние вместо исчезновения. Бюджет на тик/room и мониторинг event loop; при пике очередь контролируемая и нет freeze всех комнат. Приоритеты interest ближнее 10–20 Гц, дальнее 1–2 Гц, не терять дискретные события.

**Приёмка/цифры:** 4/16/32/64, 120 близких заражённых, 12 машин после GDD-09, дождь/2 очага. Зафиксировать CPU, RAM, p95, max, wire, деградацию и честный предел конкретного теста. Проверить невидимый спавн/лестницу/открытую дверь.

**Следующий блок:** Q1.1.

**Q0.4a diagnostic VERIFIED; cooperative scheduler REJECTED:** source 8bae2746 CI52912590953 482/482. Representative 3 actual worlds /72 WebSocket clients/160 infected, new opt-in profiler `inputToFrame` (arrival→queued authoritative frame ms) and `socketQueuedBytes` (bytes). CI steady tick p95 41,41ms, over1/100, server input→frame p95 56,47ms, socket queue p95 0/p99 31993/max202013 bytes; co-located single-process test-client ACK p95 7030/6306/5608ms and min58/60/60 frames, not a Wispbyte or individual browser RTT. Major downstream delivery/presentation backlog despite much shorter server-side ACK. Cooperative room yield CI52911906515 rejected: same-runner tick32,50→52,12, >50ms1→8, server ACK54,40→59,64, queued bytes p95 0→74324; local earlier pairs improved but variation/CI adverse. Runtime restored original synchronous scheduling, only diagnostic optional metrics and test fixture kept, all route/Chromium/AOI/prediction/Wispbyte checks passed. Next application-level bounded snapshot flow candidate local real A/B: cluster64 frames43→48, tick39,77→36,04, wire32974→28254; 72-client multiworld co-located observed ACK 5083,77→478,03ms (−90,6%) with server tick26,77→27,17, frame gaps increased 109→139ms, no stable capacity claim. Actual Chromium default/opt-out flow and 120ms prediction test pass locally; CI52916282384: build, 2/2 focused checks and actual two-profile Chromium PASS. Q0.2/Q0.4 remain open.

### Q1.1 · Заражённые: оригинальный визуал и движения · PARTIAL

**Навыки:** create-game-assets, game-visuals, pixijs-rendering, game-ai.

**Что исследовать:** PZ: читаемые формы/силуэты, движение/падение/захват; CDDA data/json/monsters, src/monster.cpp, src/mtype.h (различимые формы и состояние); исходные Rotline characters/rig.ts.

**Реализация:** Заменить fillRect/polygon-заглушки: 8 направлений, шесть форм с разными телами/одеждой, оригинальные пропорции, ступни, руки, тени, слои и правильный depth; походка, бег, поворот, ползанье, хват, реакция/падение/смерть, состояние повреждения. Не перекраска героя, не спрайты PZ, только свой вектор/Canvas/атлас. Клиентская поза и hit-test совпадают, состояние не срывается при сетевом кадре, кэш ограничен.

**Приёмка/цифры:** Наглядная таблица 8 направлений×формы, реальные кадры при zoom игры/720p, две вкладки с движением/состоянием; FPS не ухудшается. Визуал не менять физику самовольно.

**Проверка 52889523172:** 443/443, 48-view original atlas, реальные шесть форм, движение/поворот, два удара по видимой ноге → injury45/ползанье, privacy, два профиля Chromium p95 9,2/5,3ms, route/Wispbyte PASS. Арт просмотрен на реальном кадре. Q1.1b VERIFIED CI52896520785: 452/452, 120 actual corpse visual, correct original death/root/wounds, leave/reenter/restart; bounded private projection and static cache. Server 120 living+120 corpse roots 32/64 actual: 32 tick11,76→12,56,64 29,01→27,65 (variable), one initial corpse packet per client. Old non-stock/turned remains and 120 moving live sprite visual stress separate; not full DONE.

**Следующий блок:** Q1.2.

### Q1.2 · Транспорт: оригинальные модели и визуальная читаемость · PARTIAL

**Навыки:** create-game-assets, game-visuals, pixijs-rendering, physics-tuning.

**Что исследовать:** PZ: читаемые изометрические автомобили, повреждения, двери, багаж; CDDA data/json/vehicles, src/vehicle.cpp (компонентная структура).

**Реализация:** Не прямоугольники: фургон, легковая, пикап, рабочая техника; 8 направлений, кузов, стёкла, колёса, фары, двери, тени/правильная окклюзия, следы/износ, посадка/выход. Отдельная визуальная поза руля и пассажира, состояния разобранного/неисправного авто. Сохранить метры и физические bounds. Атлас, повторно используемые слои, достаточная детализация в игровом масштабе.

**Приёмка/цифры:** 1 рисунок видов и слоёв; 2 живое движение/поворот/посадка; 3 два клиента и кадры с исправными/повреждёнными транспортами. Нет клиппинга и визуального несоответствия столкновений.

**Проверка 52890192951:** 443/443, original 8×2 atlas, реальная посадка, езда/синхронизация второго клиента, четыре угла камеры, выход; p95 draw11,9/6,2ms, route/Wispbyte PASS. Native bounds 4.8×2.08m; существующий +X физический yaw. Другие типы автомобилей, рулевая физика, повреждения, пассажиры и следы не закрыты.

**Следующий блок:** Q1.3.

### Q1.3 · Ощущения игрока, камеры, взаимодействия и действия (GDD-08/15) · PARTIAL

**Навыки:** game-feel, input-systems, camera-systems, game-ui-ux.

**Что исследовать:** PZ: читаемость движения/контекстное меню/наведение; CDDA src/character.cpp, src/item.cpp (состояния и действия).

**Реализация:** Закрыть незавершённые ранее состояния GDD-08 из SESSION_STATE, добиваться ясности фаз действия и событий, современных подсказок, понятного выбора слотов/предмета/цели, без ложного обещания доступности. Поворот и движение плавные, камера изометрическая, приоритет E и интерактивного меню; отмена и повтор входа корректны. Не придумывать новый GDD, сначала проверить действующие ограничения.

**Приёмка/цифры:** 3 группы: целевое действие и прерывание; кооп/авторитетность/restart; камера/интерфейс в Chromium. Не считать старые PARTIAL закрытыми.

**Проверка 52891157835 / 52892209825:** 446/446; E stable target/revision, same-revision opposite radio action, actual 3-profile co-op context, focus + 960×600, pending cancel, timed action/cancel/retry and restart. Existing 4-profile interiors floor transitions, default browser p95 11,7/5,9ms, prediction, route/Wispbyte PASS. Контекстная поставка подтверждена; остальные незавершённые игровые действия главы сохраняются. Далее P0 AOI до перехода к Q2.

**Следующий блок:** Q2.1.

### Q2.1 · Поведение заражённых и шум/путь (GDD-07) · PARTIAL

**Навыки:** game-ai, ai-behavior-trees-utility-ai, performance-optimization, audio-design.

**Что исследовать:** PZ: слух, зрение, толпы, препятствия и миграция; CDDA src/monmove.cpp, src/monster.cpp, src/sounds.cpp, data/json/monsters.

**Реализация:** Различимые роли и темп/состояния, преследование по звуку/памяти, потеря цели, поиск, группы и резерв, выбор проёма/лестницы, прерывания, захват и ползание, не видеть сквозь стену; локальные кэши с ревизиями. Авторитетный сервер, без появления рядом под носом, дальнее состояние сохраняется. Добавлять разнообразие по данным, не сотни отдельный if.

**Приёмка/цифры:** Дверь/лестница/потеря контакта; 4+ клиента и много заражённых, no duplicated spawn; браузерный кадр и читабельные анимации. Полная стресс-сцена после транспорта.

**Q2.1a VERIFIED:** 454/454 CI 52898514923, действительные две двери и последний проход, повторная загрузка, distant members, отсутствие скрытого источника в кадре. Старый маршрут/лестница/AOI/prediction/Wispbyte CI 52897827881. 32/64 профиль повторён, не доказано ускорение (64 hearing +0,28–0,48мс p95). Полное поведение групп остаётся PARTIAL.

**Следующий блок:** Q2.2.

### Q2.2 · Функциональный транспорт и мастерские (GDD-09) · PARTIAL

**Навыки:** physics-tuning, survival-crafting, save-systems, game-ui-ux.

**Что исследовать:** PZ: ключи, двери, багажник, мотор и состояние деталей; CDDA src/vehicle.cpp, src/veh_interact.cpp, data/json/vehicles.

**Реализация:** Типы, запчасти, мотор, колёса, стекло, аккумулятор, топливо, багаж, кузов и сиденья, понятный осмотр, ремонт по подходящему навыку и ресурсу, состояние сохраняется, пассажиры видны. Дороги/внедорожье, торможение и инерция без скольжения и скачков. Серверный вход/выход, конфликты владения, разрыв управления тормозит транспорт; не выдавать повторно предметы. Доставки, эвакуация и полезность автомобиля.

**Приёмка/цифры:** CAR-01…03; реальная поездка/поворот/столкновение, кооп два клиента и restart ремонта/посадки, 12 машин в измерении GDD-21. Кадры в изометрии.

**Q2.2a VERIFIED:** 457/457 CI 52899720761; настоящий поворот, инерция, задний ход, sweep≤0,12 м, физическое препятствие с совпадением до 0,010 м, сохранение yaw и парковка после E/обрыва/restart. Два реальных клиента, 32 направления исходной модели, четыре угла камеры; p95 render 8,4/6,1мс. Legacy route/Wispbyte CI 52899002357. Пассажиры, другие типы и физика деталей остаются PARTIAL.

**Следующий блок:** Q2.3.

**Q2.2b — physical van resources:** source 05adc199. Existing van consumes integer gameplay ml by measured travel and idle with fractional remainder retained, zero fuel parks/clears held driving, actual fuel container transfers at reachable side of oriented hull, low tyre/oil/coolant condition constrains speed. Public coarse shared vehicle status only, no item IDs/no new packets; existing repair/service/authoritative driver and save rules retained. Local focused 2/2 and prior 8 related checks passed; actual local two profiles plus restart: exhausted driving stops, refill existing canister 1L, both see public fuel, real reverse moves/consumes, persisted resource condition. No new vehicle class or physical passenger seats yet; helper Q2.2c started. CI52916581189: build, focused 2/2 and actual two-profile Chromium fuel/refill/restart PASS.

**Q2.2c physical passenger seats and parked durability:** source 43582248. One actual driver + two actual passenger seats in existing van, safe boarding/exit only while stopped, fourth refused, seated characters follow physical hull, no independent movement/driver control; server roster/HUD reflect seats, roof/audio/perception and prediction guards shared. Restart clears seats and retains van yaw/fuel/position. Actual local combined two production Chromium: board, shared moving hull, stop, safe exit outside oriented box, reboard, restart PASS; 1 focused test. Integrated end-to-end two new protected profiles revealed immediate restart after stopping could lose last confirmed parked pose; fixed narrow rolling→stopped dirty/checkpoint before frame, not per-tick disk writes; helper actual end-to-end PASS after, script included for milestone. No belts/seat exchange/boarding animation or full auto class coverage. CI52921048559 build, 1 focused passenger/restore and actual two-profile production Chromium PASS; parked fix verified by separate actual foundation scenario, will rerun only at major milestone.

### Q2.3 · Предметы, лут и осмысленная экономика (GDD-04) · PARTIAL

**Навыки:** survival-crafting, save-systems, game-ui-ux.

**Что исследовать:** PZ: лут по магазинам и помещениям, склады/организация; CDDA data/json/items, data/json/itemgroups, src/item.cpp, src/item_group.cpp.

**Реализация:** Искать по назначению помещения, распределять дефицит и редкость, использовать предметы в конкретном цикле, перенос/разделение/обмен/контейнеры, еда и сроки, прочность, запчасти, инструменты, понятные карточки. Текущие масса/сумки и ограничения v11 не менять, карманы CDDA не переносить. Сервер проверяет ownership/revision и транзакции.

**Приёмка/цифры:** LOOT-01…03; поиск в 3 разных назначениях, два профиля конкурируют/обмен/reconnect, реальный инвентарь. Не дублировать предметы.

**Q2.3a VERIFIED:** 461/461 CI 52901571061; 7 тематических профилей, настоящие конечные вложенные грузы, глубокие секции с отдельным временем, двое из трёх клиентов конкурируют за один предмет, единственный владелец, прежние ID после restart, actual market transfer. Old contents/no reroll and physical capacity preserved. Baseline route/Chromium/AOI/prediction/Wispbyte CI52900865441. Остальные предметы/экономика PARTIAL.

**Следующий блок:** Q2.4.

**Q2.3b actual crafting tab:** source 3920c6d9, CI52919339075 build, one focused check and actual production Chromium two profiles PASS. Two concrete recipes: real existing curtain home_03 from three rags + thread (reusable needle), repair same-ID removed jacket +18% with existing max durability limits. UI recipe ingredients/available nearby count, exact chosen item/tool, time/noise and unavailable reason; current personal physical materials only, nearby first transfer. Native packing/ledger reservation & rev/count/owner, consume only on completion, cancel/repeat no loss or duplication, output physically on ground if cannot stow; restart and second profile unable to use other's stock. 2/12 recipes, remaining PARTIAL.

**Q2.3c survival recipes:** source bfd38344. Existing physical dirty-water container purified via proper in-game heat prerequisites (same 1500ml bottle, quality50→100), actual soup uses three eligible fresh vegetables and exactly 1L clean water to produce four physical cooked portions with native meal appearance; one consumed increases satiety and leaves three; stove/container/tools retained. Existing receiver serviced with board/wire, same ID repaired 0→100 without free charge. Removed food dismantling into fasteners both UI and authoritative service. No weight/capacity changes or free resources. Actual root combined production Chromium one profile PASS, 1 targeted unit. 4/12 GDD recipes plus exposed existing boiling; passive phase and remaining recipes PARTIAL. CI52921296766 build, one focused real ledger check and actual production Chromium PASS.

### Q2.4 · Навыки, профессии, прогресс и персонажи (GDD-05) · PARTIAL

**Навыки:** survival-crafting, game-ui-ux, game-docs.

**Что исследовать:** PZ: профессии и практическое развитие; CDDA data/json/skills.json, src/character.cpp (навыки, состояния).

**Реализация:** Профессии не косметика, 18 навыков и специализации дают реальные полезные отличия, понятное обучение практикой/чтением/наставничеством, кривые без бесконечного grind/эксплойтов, видимый прогресс и условия, разнообразные оригинальные скины/предпросмотр.

**Приёмка/цифры:** Новая профессия и 2 связанных действия; прирост, пороги и повторная загрузка; UI журнал/наставник двух профилей. Не считать XP без реального эффекта.

**Q2.4a VERIFIED:** 464/464 CI52902924528; 5 культур, реальный рост и расход, skill3 tomato seedling 25%, skill7 actual matching seed return, mentor/repeat, два реальных клиента и restart. Реальные действия каталога проходят при корректном prerequisite. Остальные профессии и навыки PARTIAL.

**Следующий блок:** Q2.5.

### Q2.5 · Физиология, медицина, потребности и последствия (GDD-06) · PARTIAL

**Навыки:** survival-crafting, game-ui-ux, save-systems.

**Что исследовать:** PZ: голод/жажда/усталость/раны/инфекция, помощь; CDDA src/character_body.cpp, src/character_health.cpp, data/json/items (структура состояний; механики вымышлены).

**Реализация:** 12 зон, состояние и последствия, расход ресурсов, отдых, температура, одежда, страховка от падения, использование и отмена помощи, риск заражения по правилам мира, осмысленные последствия смерти и восстановление. HUD не перегружен, health panel показывает что можно сделать, кооп помощь действительно действует. Никаких реальных медсоветов.

**Приёмка/цифры:** H/одиночная травма и уход; помощь другого игрока/отмена/restart; недельный цикл потребностей. Пояснить результат простым игровым языком.

**Q2.5a VERIFIED:** 467/467 CI52903832490, два реальных клиента: частная помощь в H, отказ только от своего конкретного действия, перемещение/новая травма прерывает до расхода, реально успешная помощь расходует один предмет, restart, предупреждение потребностей без раны. Третий не может отменить чужой job. Физиология/другие медицинские сценарии PARTIAL.

**Следующий блок:** Q2.6.

**Q2.5b thermal clothing:** source 05aa428e. Existing physical worn slots, distinct warmth/rain/wind ratings for garments; layers accumulate, wetness weakens insulation, colder ambient and wind increase fictional cold meter, roof/fire recover. Existing starter raincoat endpoint 4.2 vs 12 wet units/hour, no changed clock, weight/slots or new wire/schema. Actual inventory item shows warmth/rain/wind and H shows worn gear effects, equip from real backpack keeps same physical ID, authoritative slower cold gain vs other profile in same storm, same coat/condition after restart. Local focused 2/2 and 13 older weather/survival tests passed; actual production two profiles PASS. No medical realism claim, thermal body-zone simulation/item-specific damage effect still PARTIAL. CI52918900764: build, focused thermal 2/2 and actual production Chromium two profiles PASS.

### Q2.6 · Города, районы и живой мир (GDD-02/03/12) · PARTIAL

**Навыки:** procedural-gen, level-design, game-visuals, performance-optimization.

**Что исследовать:** PZ: реальные кварталы, улицы, дома и логика помещения; CDDA src/mapgen.cpp, src/map.cpp, data/json/mapgen, data/json/overmap, MAPGEN docs.

**Реализация:** OSM точные оболочки, размещение объектов и улиц, пресеты назначения зданий, палитры/вложенные комнаты, меблировка, коридоры, двери/окна, функциональный лут, лестницы, разные фасады, укрытия. Мир ощутимо разнообразен: город/пригород/лес/село; природные и индустриальные зоны, редкие места, тропы, местность/вода. Потоковая загрузка областей по интересу, дальняя миграция/экспедиция. Не строить просто комнаты-пустышки и квадраты.

**Приёмка/цифры:** GEO-04/GEN-01: воспроизводимое семя, 3 целевых здания в разных районах (проходимость, смысл, лут), без телепортации по лестнице; FPS и сеть при смене областей. Проверить реальные игровые кадры.

**Q2.6a VERIFIED:** 470/470 CI52904527346; 6 материалов крыш и реальные подходы (training12, city307, forest0 корректно), 3 настоящих профиля/2 поворота камеры. Paired render p95 home1,4→2,0, industry1,5→2,2, civic2,9→4,3ms. Дополнительная визуальная детализация, не ускорение; общий p95 16,4/8,3ms в бюджете. Мир/топография/содержательные интерьеры и флора PARTIAL.

**Следующий блок:** Q2.7.

**Q2.6c — room/facade junctions:** owner report 09:35. Source c86998a2. Actual sample: all 21 valid training floors +24 floors each of the two OSM maps; 113 partition-to-opening clearance conflicts before, 0 after (≥.145m to clear window/door/arch), 0 overlapping nonhall rooms, 109 true opaque facade piers. Exact SHA256 89238fe86fcccd04496fefbdd5c1ea2619bd8b992f870b0822678f0f0c86fbd3 of 69 pre/post room IDs and bounds, fixture IDs/bounds, door/arch IDs/positions and accepted attempt, all unchanged. Clip duplicate parallel backwall against real shell, extend short axis-aligned endpoints to facade, derive continuous opaque piers with angle-aware clearance, trim tiny pane fragments. Existing window ID persists for all panes of same assembly; solid jamb remains opaque even when old window opened/broken. Actual floor map and projected rendering share effective facade, real E opens adjacent pane; legacy raw map/OSM shell and save IDs preserved. Cached layout-only change, no new per-tick simulation or network packet; close visible floor uses derived facade, distant unseen roof uses raw low-detail until floor materialized. Focused 1/1 test + related eight acoustic checks PASS local; one actual Chromium profile real pane action + plan/render PASS, screenshots delivered. CI52917838869: build, focused 69-floor invariant+old fingerprint test, actual Chromium floor/clear pane action PASS. No claim every plan in every possible seed audited.

**Q2.6b native district vegetation:** source ccd5208f, CI52921499826 build, focused vegetation check and actual three district Chromium PASS. Original distinct silhouettes for grass, ferns, litter, stones and canopy variants per district, seeded placement, bounded 24m tiles/256 cache/220 active view tiles, incremental ≤8 builds/2.5ms target, max240 canopy visible. No road/building/water/approach/parking/spawn overlap; decorative tree fades around van/hero instead of blocking, no server collision/network/AI cost. Local actual three region views passed: combined render p95 training2.9/forest2.0/city3.2ms vs previous baseline3.1/3.7/4.6 (not isolated A/B). Door no glow, room facade and camera cut retained. Next physical window reinforcement, broad sound pass and integrated foundation checkpoint.

### Q2.7 · Погода, календарь, свет и видимость (GDD-12) · PARTIAL

**Навыки:** game-visuals, procedural-gen, performance-optimization, audio-design.

**Что исследовать:** PZ: смена суток, погодные эффекты и затемнение интерьеров; CDDA src/weather.cpp, src/map.cpp, data/json/furniture_and_terrain.

**Реализация:** Время/свет, дождь/снег/туман, слои видимости, естественная темнота и свет от приборов, температура/мокрая одежда/акустика, затраты на освещение. Сохранять информацию, которую игрок реально видит, а не всеведение через стены. Пакетное обновление климата, кэши статических слоёв.

**Приёмка/цифры:** День/ночь/дождь и открытая/закрытая дверь с реальными кадрами, сетевое совпадение, отсутствие провала кадра и некорректного света.

**Q2.7a VERIFIED:** 473/473 CI52905151870; actual 2 clients same gradual weather, actual wetness/shelter, restart and camera rotation; 112 world-space particles, no extra packets. Paired real exterior p95 1,7→1,7 and roof2,5→2,7ms, general8,6/7,7ms. Astronomical lighting, full climate/audio/accumulation remain PARTIAL.

**Следующий блок:** Q2.8.

### Q2.8 · Убежище, изготовление, бытовая инфраструктура (GDD-10) · PARTIAL

**Навыки:** survival-crafting, procedural-gen, game-ui-ux, save-systems.

**Что исследовать:** PZ: убежище, баррикады, крафт, фермерство; CDDA data/json/recipes, src/recipe.cpp, src/crafting.cpp, data/json/furniture_and_terrain.

**Реализация:** Собирание материала, ремонт, рецепты и инструмент, реальные местные запасы, энергия/генератор, вода, еда, огород, отопление, пожар, хранение и снабжение. Ясные длительности/условия и прогресс, прерывание, кооп разделение ролей. Восстановление после перезапуска, приватность и одна транзакция на ресурс.

**Приёмка/цифры:** BASE-01/02: «Окно до темноты» двумя путями; кооп производство/спор за ресурс; несколько циклов энергопитания/воды/огня и Chromium. Не вводить карманы CDDA.

**Следующий блок:** Q2.9.

**Q2.8a — VERIFIED:** source 554d9aee + test-only d1557b32, CI52908820326 478/478 incl all382 catalog uses. Actual two Chromium profiles: one real physical power_15 installed outdoors, 1L transferred from existing container, stopped generator can refill, running refill rejected, same installation/fuel/condition and charging after restart, stop lets reserve discharge, actual service consumes grease and repairs condition; ledger verified, no duplicated item. Existing fridge/radio/lamps draw from reserve, finite gameplay fuel and weather wear, no extra packets. Previous source CI52908317581 runtime/browser/route/AOI/prediction/Wispbyte passed; catalog old indoor and fake installed prerequisites corrected via real legal position and installation, no runtime changes. These are fictional game quantities, not instructions for real machines. Visual installed generator still item-sized; native projected machine art staged for Q2.11 polish. Other shelter/crafting/workshop loops remain PARTIAL. Next Q2.9a clinic, Q2.10a recovery; Q0.4 multi-room scheduler and Q2.6b flora prepared.

**Q2.8b installed generator art/placement:** source 8393bdbb. Installed physical generator is a native projected motor/frame/tank/vent assembly, not scaled inventory icon; existing running/off/condition label. Legal placement prefers safe reachable off-road position rather than middle of road, fallback only existing valid location; previous installed physical ID/location unchanged. Local 3 focused generator checks and actual two-profile physical 1L/refill/charging/restart/service run passed; off-road screenshot inspected. No additional item or server packet; existing Q2.8a power preserved. CI52918121868: build, focused generator check and two real Chromium profiles PASS.

**Q2.8c physical window reinforcement:** source 215dc19c, CI52922033029 build, one focused split-window resource/opacity/restore check and two production Chromium profiles PASS. Actual two reachable boards, nails, hammer, exact reservation IDs/revisions, other profile cannot double spend; one common original window ID/80HP over actual pane segments, solid facade pier unchanged; real opacity, hand/climb blocked, change() updates passageRevision on 0↔positive. Infected existing bash damages board, eight hits to zero; removal returns one physical board and prior window state, restart retains shared result. Original boards on existing pane geometry, no new mass/slots, no new protocol; ballistic damage to boards and infected window traversal remain open. Actual root combined test passed. Next broad world SFX; gameplay foundation priority per owner 10:15, further network optimization deferred.

### Q2.9 · NPC, события и сюжетные последствия (GDD-01/11) · PARTIAL

**Навыки:** game-ai, survival-crafting, level-design, game-docs.

**Что исследовать:** PZ: событийная атмосфера и переживание мира; CDDA src/npc.cpp, src/npcmove.cpp, src/mission.cpp, data/json/overmap.

**Реализация:** NPC со своими задачами, потребностями и понятным поведением, сервисы, риск/награда, уместные задания и последствия, доставка/поиск/спасение/убежище, экономика обмена, канонические диалоги. В свободной игре не навязывать линейную историю; разные пути и результат по GDD, не искусственные пустые маркеры. Кооп награда и состояние мира общие.

**Приёмка/цифры:** QUEST-01/02: эпизод соло, два профиля/обрыв доставки, свободная игра и восстановление состояния. При необходимости проверить всех участников без дублирования.

**Следующий блок:** Q2.10.

**Q2.9a — VERIFIED:** source 488134e9 CI52909385382 480/480. Actual two Chromium profiles after spoiled cold shipment and signal: reachable visible native clinician «Лампа», true physical shared water/dressing deliveries, opening once, one finite H visit consumes one physical set, depleted state prevents duplicate use, restart and resupply. Existing unspoiled/legacy branch preserved, relocation if one/all real cots destroyed uses reachable pharmacy post without duplicating root. Actual client UI and native sprite, one persistent bounded service state; no full resident AI, no new packet, no changed medical values. Route, baseline Chromium/AOI/prediction/Wispbyte PASS. Helper Q2.9b autonomous resident underway; Q2.10a actual WebSocket recovery next and local 3 groups ready, Q2.11 ambience, Q0.4 scheduler, Q2.6b flora and Q2.12 compact controls staged.

**Q2.9b — workshop resident:** source 7ff2b54c. One actual persistent civilian Лев in the existing workshop, three real stations and schedule (parts/workbench/table); native 8-direction rig, movement/gestures, shared one-time acquaintance and honest report of van/three supplies. Routes prepared once on scene load, no per-tick A*, player/zombie scan, new packet or teleport; native traversable, unlocked interior doors only, dialogue pauses at real 1.4m reach, door cannot close onto resident. Local focused 2/2 and actual two Chromium profiles with out-of-reach refusal, shared stock, doorway, real restart midroute PASS; measured resident route p95 .0182ms max .47ms in local isolated test, not host FPS. Limited social NPC, no full needs/combat/economy. CI52916752012: build, focused actual-bed assertion and real Chromium cot interaction/wake PASS.

### Q2.10 · Сессии, сеть и устойчивость (GDD-13) · PARTIAL

**Навыки:** save-systems, performance-optimization, input-systems.

**Что исследовать:** PZ dedicated server/co-op; CDDA src/savegame.cpp (устойчивые данные и версии); Node/WebSocket документация.

**Реализация:** Приглашения, профиль/идентификатор, загрузка, reconnect, отказ от устаревших команд, совместные операции и их результат, сохранение мира и личного состояния, privacy, управление сервером и хостинг Wispbyte. Избегать утечки приватного inventory/seed, проверять абсолютные и длительные пределы, опциональный лимит хоста без принуждения 4.

**Приёмка/цифры:** NET-01/02 SAVE-01: задержка 150мс/обрыв, конкурентная транзакция и рестарт, браузерный сценарий и Wispbyte; сжатый трафик/профиль на конкретном сервере.

**Следующий блок:** Q2.11.

**Q2.10a — VERIFIED:** source 6174d751, CI52911411107 482/482. Existing MIT ws native ping/pong matching nonce, single global timer, default 2,5s probe/7,5s timeout, event-loop-stall grace; actual accelerated half-open test 1110ms (250/750 test config), healthy legacy peer alive, duplicate refused, 250ms input watchdog neutral, same saved profile/door/bag/location, fresh inputSeq. Actual shipped static Chromium 2 profiles restart while holding movement, same document and profile, both returned, exact door revision and inventory, no replay, manual menu release and explicit cancel prevent further autojoin, no console/page exceptions. Local pinned Chrome161 exact official artifact SHA verified, actual same test PASS before CI; previous runs exposed Vite dev reload and zero-size HUD locator (fixed test), then unnecessary rules refresh when cancelling offline (fixed runtime). Bounded 8 retries exact URL, no auth claim, old protocol retained. Route/baseline Chromium/AOI/prediction/Wispbyte PASS. GDD13 authentication, permissions/queue and host deployment remain PARTIAL. Next Q0.4 multi-room CPU scheduling with diagnostic ACK wait and Q2.11 ambience, Q2.9b resident local actual Chromium passed, Q2.6b flora/Q2.2b fuel/Q2.12a compact controls local browser passed, visual art and final CI52918349689: build, focused input/lease check and real Chromium controls modal PASS.

**Q2.10b capability identity:** source 82428e25. New HTTPS/WSS/localhost browser profiles persist 256-bit random device proof before entry, separate first WS frame, server stores only domain-separated SHA256 digest, constant-time check, durable actor+digest before private receipt/public frame. Wrong/missing/other proof rejected before game state, private table excluded public frame; no secret in URL/log. Legacy UUID profiles remain legacy by default, claiming OFF, explicit host opt-in and user agreement only (not proof of old owner); remote unencrypted HTTP explicitly warns and never transmits capability. Loss of local key not recoverable by current system; no full accounts. Bounded handshake (6s/256 pending, no active-player cap), no crypto in tick. Root integrated focused 2/2 + actual WS and actual production Chromium 2 profiles restart same document/preserved key/neutral input PASS. CI52919171530: build, focused 2/2 + actual WS proof and two production Chromium profiles PASS.

### Q2.11 · Полный визуальный и аудиовизуальный слой (GDD-14) · PARTIAL

**Навыки:** create-game-assets, game-visuals, pixijs-rendering, audio-design.

**Что исследовать:** PZ: читаемость, перспектива, звук среды и предметов; CDDA data/json/items, data/json/furniture_and_terrain, src/sounds.cpp как классификация и контекст.

**Реализация:** Инвентарь и floor icons, окружение, интерьер, NPC и player rig, анимации, следы/ранения, транспорт, свет, UI; единая палитра и отступы, без примитивных заглушек. Полный каталог источников и лицензий; не использовать чужие защищённые спрайты. Оригинальные звуки шагов, дождя, движения, заражённых, меню, предметов и машин с расстоянием/стенами; динамические уровни, без десятков одинаковых перекрывающихся голосов. Возобновить звук после приоритетов P0/P1.

**Приёмка/цифры:** ART-01/02 SND-01 LIC-01: сравнить в кадре с утверждённым образцом, проверка дистанции и слоёв, реальные игровые кадры/звук; CI без физического аудиоустройства не является прослушиванием.

**Следующий блок:** Q2.12.

**Q2.11a — regional environmental ambience:** source 9a59c086, actual local Chromium 161 two real profiles: closed room LP1800/RMS .0041 vs outdoor6200/.0152, opened actual door2871/.0142, mute disconnected and RMS0, rejoin preserves slider35% (gain .1225). Nine original non-musical 12s mono textures, at most four loop sources, ≤4Hz local listener, weather/roof/coast/biome and door attenuation, source lifetime bounded, existing one-shots unchanged. No new server work/packets, no external recordings or music. Local 3/3 tests PASS, actual analyser not physical-device listening. CI52916042799 verified: build, focused 3/3 tests, and two actual Chromium profiles PASS. First shortened owner-approved gate; no full regression claimed for this block.  remaining full mix and cues PARTIAL.

**Q2.11b interior functionality and native furnishings:** source c75c4c62. Distinct projected cot/couch/rails/shower/cold storage/pharmacy/pallet/basket/pack, clipped role rugs/stripes/scuffs, same actual fixture collision/ID and room role. Local real Chromium three room profiles (p95 2.2/3.3/2.2ms in combined candidate; previous baseline 3.8/4.6/2.1, not isolated A/B). Found and fixed actual hospital cot prompt “Прочитать Кровать”: real contextual E/primary action uses authoritative shared beginSleep routine, existing T wake, non-readable fixtures inspected rather than fictitious reading. No new state or altered collision. Focused local test, real actual Chromium cot sleep/wake passed. CI52918540318: build, focused local progress check and actual two-profile five-step Chromium PASS.

**Q2.11c owner door-glow correction:** source 9a5fceef, CI52919656797 build, focused script check and actual Chromium unlocked door closed/open PASS. Remove permanent orange/green halo and luminous frame/threshold; doors now neutral wood/metal material with normal open leaf, context E retained, map legend unchanged. Legacy doorway glow removed too. No gameplay or collision change; actual local closed/open screenshots inspected. Owner 09:54 requests sounds for all interactions; helper broad world foley, root local UI cues, next work continues.

**Q2.11d UI sound feedback:** source 393767b4, CI52920044947 build, 1 focused bounded-cue test and actual Chromium PASS. Four original short non-musical mechanical cues (tap/open/receipt OK/conflict), one shared existing AudioContext, max two local voices reserved from total32, cache four buffers, no world event/packet/server load. Native trusted clicks and actual keyboard modal actions, bounded dedup receipt, local separate F4 interface mute persisted; actual WebAudio analyser nonzero on keyboard and receipt, mute no sources. Digital measurement only, not physical listening. Owner requests full gameplay sounds; helper doing broad SFX after real base save bug; next remove debug sound rings while preserving audible events and correct camera cuts at wall/clear pane.

**Q2.11e owner sound-wave correction:** source f44459be, CI52920577044 build, focused script check and real walking in Chromium PASS. Removed expanding debug ellipses for world sound events, not player identity ring, actual audio, damage/HUD, or AI hearing. Actual movement with live step event and zero sound-ring draw calls captured. No authority/network change. Owner 10:02 camera cut discontinuity priority next.

**Q2.11f coherent camera cutaway:** owner 10:02 reported wall ends/pane gap. Source c473014b. Exterior cut determined by true shell inward normal and camera foreground, not independent nearest point per glass/door/wall fragment. Interior height uses projection onto infinite supporting line, equal for all collinear sections; original floor geometry/IDs untouched. Broken/open window keeps sill and lintel instead of disappearing at cut height. Local one focused invariant on actual training walls passed in .23s (four camera directions), actual Chromium same room four rotations PASS, screenshots inspected. CI52920772829: build, one focused coherent-cut test and actual four-direction Chromium PASS. No new server work.

### Q2.12 · Меню, HUD, обучение, доступность (GDD-15) · PARTIAL

**Навыки:** game-ui-ux, input-systems, game-feel, web-game-playtest.

**Что исследовать:** PZ: контекстные подсказки, инвентарь, onboarding; CDDA: глубина вариантов действий/информация без копирования интерфейса.

**Реализация:** Удобная карта, ясный приоритет действий, подсказки рядом, удобные инвентарь/здоровье/навыки/транспорт, нормальные размеры и шрифты; клавиши переназначаются, HUD не закрывает мир, современный интерфейс без лишних панелей. Обучение учит действием (без отдельного инструктора), владелец входит/играет сам. Вход, выход, reconnect, разные разрешения/видимость.

**Приёмка/цифры:** WEB-01/02 UX-01: новый игрок соло, два браузера, 720p/1080p (и узкий экран); читаемость и полный базовый цикл без разработчика.

**Следующий блок:** Q3.

**Q2.12a compact control help:** source 6c760c22. Native F1 modal with compact three-column desktop and accessible scroll at 800×600 large font; F2/F4 existing, native button. Opening neutralizes held movement/action and disables accidental E while dialog open, world and other profiles continue; closing requires fresh input. Local actual Chromium two screen sizes, held movement release and new input, F2 and no overflow passed. Existing controls preserved. CI52918724390: build, focused 2/2 physical bindings and actual two-profile Chromium accessibility/persistence PASS.

**Q2.12b contextual onboarding:** source f7a2a51b. Five actual local-profile steps: real movement, actual door, inventory receipt/transfer, H and J; no artificial tutorial flags from mere menu display, no mutation or pause of server. Compact skippable/repeatable local card; each profile independent; 800×600/large readable. Local focused progress test and actual two-profile Chromium walkthrough passed; no new packet. CI pending.

**Q2.12c physical remapping:** source ffa0c022. Twelve main physical bindings (4 movement, run/slow/quiet, E interaction, I/H/J/M); local independent profile preferences, explicit conflict swap, invalid/duplicate storage falls back, reset defaults. Only canonical existing server input sent, neutralizes movement while modal/remapping, old key no longer acts, dynamic HUD/context/inventory/coach/map hints; fixed F1/F2/F4/R/Esc and secondary/weapon bindings not yet remapped. Actual local two Chromium at 1280×720 and 800×600 F2: arrows, three gaits, real E tap/hold, I/H/J/M toggles, independent settings and persistence/reset passed; 2/2 focused checks. CI pending.

### Q3 · Приёмка целого продукта · TODO

**Навыки:** game-docs, web-game-playtest, performance-optimization.

**Что исследовать:** Сверка всего GDD и DATA; PZ цикл выживания, CDDA взаимосвязь систем, все источники и лицензии.

**Реализация:** Повторный аудит по фактической матрице GDD, закрыть все обязательные строки, выявить блокеры и регрессии, не снижать критерии. Доиграть с нуля: старт → управление → лут → опасность → убежище/транспорт → развитие → сохранение/возврат. Сеть и производительность на представительной сцене, реальный браузер, визуальная последовательность. После каждой завершённой механики documented обычный push main.

**Приёмка/цифры:** Ровно 3 группы: одиночная кампания/свободная игра; кооп в большом мире при 150мс/reconnect; продолжительный стресс-нагрузочный цикл и UX. Отдельно пользовательская приёмка, не обещать релиз без поручения.

**Следующий блок:** завершено после фактического подтверждения.


## Историческая матрица поставок GDD (сохранена, её требования обязательны)
[Поправка № 1](GDD_AMENDMENT_01.md) от 29.12.2026 утверждает пункты 01–10 и 12–16. Пункт 11 отложен. При расхождениях с предложениями сохраняйте реализованное поведение v11 (834d88e). Не расширяйте расчёт массы, объёма предметов и вместимости сумок, не добавляйте карманы CDDA. Существующие ограничения, перегруз, обмен и доступ к старым вещам сохраняются.

Порядок следует заданию владельца. Исходные критерии этапов 0–8 остаются в [аудите](../AUDIT.md) и главе 23. Партия обозначает область работ. Статус всей области определяется оставшимися требованиями, в том числе после поставки самостоятельной части.

| ID | Зависит от | Состояние | Результат и ближайшая проверка |
|---|---|---|---|
| GDD-01 | Этап 2 | PARTIAL | Реальная сдача припасов, миграция v8 и возврат груза в d6677fc. Физическое уничтожение контейнера в 04/10, общие награды в 11 |
| GDD-02 | 01 | PARTIAL | Поставлены два района, проходимость и геометрия v9. GEO-04 и GEN-01 подтверждены в 03, приватное семя в 04, дальние экспедиции в 09/13 |
| GDD-03 | 02 | IMPLEMENTED | Комнаты, 36 программ, лестницы, интерактивная мебель, план этажа, v10. Подтверждены GEO-04 и GEN-01. Таблицы содержимого в 04, бывший дежурный в 07, сюжетные последствия в 11 |
| GDD-04 | 03 | PARTIAL | v11, 382 позиции, 764 SVG, массы, сроки, тара, общий запас и действия. LOOT-01…03 и QUEST-01 проверены. Исправлены заряд, передача и сброшенный груз в 05. Уточнить износ, баланс, цепочки производства и действия в группе |
| GDD-05 | 04 | PARTIAL | v12, редактор, 12 профессий, 18 навыков, опыт, 8 черт, наставник, журнал и предпросмотр. Медицинские эффекты в 06, оставшиеся пороги при разработке 07–12 |
| GDD-06 | 04, 05 | PARTIAL | v13, жизненный цикл, H, 12 зон, расход, погода для физиологии, обращение, наследование, спасение в группе и недельная проверка запасов. Захват и пробитие при укусе в 07, прицел в 08, медицинская служба в 11, климат в 12 |
| GDD-07 | 02, 03, 06 | PARTIAL | Есть слух, зрение, поиск, захват, роли, резерв, независимая миграция и цепочка услышанных дверей до лестницы. AI-01…03 проверены. Проверено продолжение после лестницы. В новых группах проверяются отдельные позиции, слуховые цели и межэтажные переходы резерва. Доработать одноэтажные проёмы и производительность, провести полную стресс-сцену и приёмку. |
| GDD-08 | 04–07 | PARTIAL | Линия выстрела, союзник, разбиваемое стекло, десять лучей дроби и полёт стрел и болтов; износ, заряд, замах и приближённая дуга ближнего оружия. Добавлены прицел, серверный разброс, предварительная отдача, ограниченный поворот при прицеливании, обслуживание изношенных предметов, ручное досылание «Ливня» и «Егеря», содержимое C12/C24/L20, обойма R5, предварительное прерываемое заряжание по одному патрону, выбор личного источника удержанием R, поштучное снаряжение магазинов в инвентаре и подготовка пустых C24/L20 и прерываемая смена магазинов с возобновлением через отдельную ячейку руки. Последние изменения не проверены. Доработать высоту и позу дула, быстрое действие от бедра, вертикальную траекторию, баланс и полные фазы перезарядки. COM-01…03 |
| GDD-09 | 02, 04, 05 | PARTIAL | Машины, дорога, пассажиры, узлы, мастерская, ремонт. CAR-01…03 |
| GDD-10 | 03–07, 09 | PARTIAL | Убежище, энергия, вода, огород, производство, пожар. BASE-01…02 |
| GDD-11 | 01–10 | PARTIAL | Службы, жители, задания, последствия и эпилог. QUEST-01…02 |
| GDD-12 | 02, 06–11 | PARTIAL | Местность, календарь, погода, освещение, обзор |
| GDD-13 | 01–12 | PARTIAL | Приглашения, роли, совместные действия, сохранение, сеть. NET-01…02, SAVE-01 |
| GDD-14 | 02–13 | PARTIAL | Исходники SVG, атласы, анимация и оригинальный звук. ART-01…02, SND-01, LIC-01 |
| GDD-15 | 01–14 | PARTIAL | Меню, панели, обучение, доступность, устойчивость. WEB-01…02, UX-01 |
| Повторный аудит | 01–15 | TODO | Повторить все главы и приёмку, закрывать найденные пробелы по приоритету. Отдельно провести проверки с людьми |

## Проверки поправки

Сохраняется порядок глав. В рамках работ над предметами, убежищем и производством первым идёт сценарий А «Окно до темноты» с двумя способами добыть материал. Для Б проверить его в магазине и доме, связать с событиями и выгрузкой областей. Для В проверить свободную игру и начало истории в том же мире. Обучение остаётся первым вариантом меню. Зависимости по номерам и состояние всех 16 пунктов перечислены в [матрице](GDD_MATRIX.md). Оценка с тремя парами игроков ожидается отдельно от проверок Chromium.


**Q2.11g contextual world Foley — VERIFIED:** source 380b7d6a, CI52922568157 build, focused coverage/contact tests and actual production Chromium PASS. 46 original non-musical profiles ×6 procedural variants (surfaces, doors, glass, searching, inventory, food/water, craft, care, equipment and infected), close visible infected observer bounded, actual single motor loop follows speed. Max 24 contact +1 motor +1 hum +4 ambience +2 UI voices, no new packet or server audio loop. Local actual post-gain RMS nonzero for infected .01659, pickup .02254, sew .01796, door .01731, steps .04243, motor start .10562, driving .02946 and stop .07099; loop rate .72067→1.01476, no console exceptions. Digital sample check, not physical listening or proof of every cue. Existing ambience and UI mute remain. Next gameplay foundation, GUI-first refinement and physical storage.


**Q2.12d field HUD — VERIFIED:** source 1d8bae28, CI52923032088 build, focused reserve and remap checks, real production Chromium PASS. Native enamel/brass/teal status field: five live reserves (HP, energy, water, food, alertness), numerical values and low/warning colours, compact clickable inventory/health/journal/map buttons with real remapped labels. Common actual panel transitions for mouse and keys release held movement and close conflicting panels while world continues; native Enter, click, Escape and map key return. Repeated actual 1280×720 desktop and 800×600 large text check, measured no status panel overlap; screenshots inspected and sent to owner. Smaller injury/coach cards, no extra server messages or protocol. Further inventory, crafting and world interaction usability remains explicit ongoing priority.


**Q2.12e owner HUD style correction — VERIFIED:** source e82491e3, CI52923642650 build, 3/3 focused and actual production Chromium PASS. Owner rejected first distributed HUD as unstylized/full-screen and requested HUD skill. Read project game-ui-ux, input-systems and create-game-assets; applied safe anchored containers, shared input and state-driven rendering, original native SVG pictograms (nine distinct, no external asset), own enamel/brass/cloth palette and bezels. Consolidated time, five reserves, alerts, 4 menu shortcuts and settings into single ~284×175 left-bottom field console; no permanent right-side status plate, no duplicated need/wound warning, objective small at top left and contextual actions shown only as needed. Actual 1280×720 and 800×600 large type, real mouse and keyboard open, held input stops, world continues, no overlap and no console errors, screenshots delivered. Owner visual acceptance not assumed. Further GUI refinement remains Q2.12 priority.


**Q2.8d physical shared storage — VERIFIED:** source 4d6ad5ab, CI52923953466 build, focused ledger/catalog and actual production two profiles PASS. Real crate 65L and anchored wall shelf 40L/25kg, 3+2 boards and exact fasteners/tool reservations, one concurrent order wins, no duplication or increased capacities; actual transfer of one item ID using keyboard and quick 'В ящик/на полку' buttons with measured free space. Loaded shelf cannot be unmounted, empty one removed with same ID; restart retains both containers and contents. Native low crate and shelf artwork in actual world; corrected shelf depth, disabled controls and stale feedback. Crate not collision and ghost/free placement/rotation/team carry remain open. Combined root Chromium 161 passed with compact HUD. No networking changes.


**Q2.12f situational moodles — VERIFIED:** source fe75e705, CI52924568560 build, 3/3 focused and actual Chrome PASS. Owner 10:30 asks PZ-style upper-right moodles and entire GUI, not lists everywhere. Official PZ modding docs https://projectzomboid.com/modding/zombie/characters/Moodles/Moodles.html support level/display/description/refresh pattern (reference only; no copied code or art). Original Rotline icon family, three severities with colour AND pips, only active conditions: health, thirst/hunger, energy/alertness, cold/wet, load, actual wound badge. Hover/focus shows actionable description/real value, click opens health. Healthy badges absent, dynamic order, actual compact HUD and nav preserved, no simulation or network changes. Production browser with actual low water, tooltip/click and normal/large screen, photos sent. Q2.12g card inventory and remaining windows next.


**Q2.12g visual inventory and crafting — VERIFIED:** source e5ddc252, CI52924921296 build, focused real storage and actual Chrome PASS. Replaced plain item rows with native atlas pictogram card grid grouped by true pockets, nearby containers and cargo. Recipe cards display actual result icons and ready/needs states, selected details/requirements/actions remain authoritative; direct storage transfers preserved. Four-direction spatial keyboard navigation (no fake keyboard controls), native Enter, scroll/selection, search and sorting, compact two rails with world visible. Actual card positions, correct atlas zoom/crop, 7 recipe icons and real available curtain action, 1280×720 and 800×600 large text; corrected card clipping and long tab label by visual review. Real two profiles storage and restart verified with reworked UI locally. No inventory rules or network change; remaining setup, health/journal and context windows underway.


**Q2.12h native setup and utility windows — VERIFIED:** source aee544b3, CI52925278849 build, focused input/context and actual production Chromium PASS. Distinct dispatch sheet with role pictograms, native compact entry and two-column controls; character fitting stage, world globe frame, actual rules cards, compact audio mixer, keyboard help cards and styled nearby action/reload menus. Shared enamel/brass palette, normal/compact large screenshots inspected. Replaced stale “1–4 игрока” map selection display with honest shared world wording, no server settings changed. Real creator, globe, rules, sound, control dialogs opened/closed and world entered; actual 1280×720 and 800×600 large text no overflow. Owner got screenshots; context menu shell styling has not independently been played in this exact scenario. Remaining map/health/journal polish, then base.


**Q2.8e actual rainwater collection — VERIFIED:** source bbaa7972, CI52925703060 build, focused and actual production two profiles PASS. Existing camp_07 10L bucket, legal uncovered outdoor location only; fictional rain collection ~384ml/game-hour in steady full rain, quality45 technical water, no dry/frost/offline accumulation or incompatible fuel mixing. Uses existing decay pass, accumulates fractional quantity, commits real ledger/revisions only in batches (300 ticks) or explicit transfer/pickup; no new per-tick global loop or protocol. Actual root integrated Chromium 161: 39ml naturally collected, same existing bottle got exactly 39ml by keyboard, existing filter quality100, exact item ID/placement/liquid after restart, no duplication/capacity increase. Native bucket depiction and clear button/quantity in visual inventory. Not a real-world water treatment instruction. Next gameplay base with GUI priority.


**Q2.12i native route and floor map — VERIFIED:** source 13e8f5d5 + ce3a1cfc, CI52926554958 build, focused map dimensions and actual production Chrome PASS. Replaced fixed canvas text list with native focusable destination cards, walk/vehicle selector, exact existing Route replies, reroute/reset, floor and close buttons, paper-style map frame/North/real scale, readable multiline room labels and two-row compact legend. Actual 1280×720 and 800×600 large screenshots inspected. First CI 52926073256 caught rapid click interval: original server accepts one request/3 simulation ticks; new local coalescing sends latest once eligible, cancels pending on reset/close, unchanged server/protocol, tests wait for actual car reply. No new network optimization. Old help smoke adjusted for compact panel. **Major local integrated gameplay checkpoint:** production actual Chromium 161 2 newly-created protected profiles; remapped controls, real physical pickup→curtain craft→same-ID transfer, actual door/foot travel, two-seat ride, confirmed parked pose, process restart retains profile+ownership+pose and explicit repeat entry. PASS after correct production run (dev/HMR run had restarted page while sources changed); no network load ladder and no claim of full GDD completion.


**Q2.12j medical chart and specialization tree — VERIFIED:** source 2d8ff300, CI52926820407 build, focused care/moodles and actual production two profiles PASS. Original paper body sheet, 12 actual interactive zones, total HP, real trauma/pain/function meters, condition cards, meaningful medical actions and readable status. Journal groups all 18 actual skills, 10-segment skill meter, five actual paired specialization tiers with currently chosen/available/locked cards, real practice journal. Actual Q/X area choice, helper treats patient and consumes real bandage, Enter selects server-confirmed branch and subsequent keyboard navigation works; fixed patient selection race and focus. Actual 1280×720/800×600 no horizontal overflow; integrated screenshots sent. No new perks, physiology or network protocol. Owner visual acceptance not assumed.


**Q2.12k graphical character creator — VERIFIED:** source 3008ebbc, CI52927380692 build, focused character and actual production two profiles PASS. Original item atlas cards for real 12 professions, 18 skills, 8 traits; true starter levels, gear pictograms, cost and point-budget sheet, incompatible/invalid choices remain enforced, native live rig and actual saved build code. Compact 800×600 layout with keyboard-accessible gear/return; ordinary 1280×720 inspected. Actual two game profiles created from real builds and starter kit/comfort weight verified, not cosmetic numbers. No original rig or gameplay/progression changes. Main major GUI family now covers HUD/moodles, inventory/crafting, context, map/world, setup/settings, health, specialization and creator; further owner feedback and long-term UX review remain possible.


**Q2.1b infected window passage — VERIFIED:** source 573f5b57, CI52927748778 build, focused actual ground-floor aperture/related barrier and production Chrome PASS. Infected can physically investigate the heard window or seen target across it; timed 20 ticks glass break and 29 ticks crossing with original reach pose, real correct aperture and clear legal landing, opaque split-window pier, boards, higher floors, immobile/crawling or both disabled arms excluded. Interruption cancels transient progress; no teleported through opaque wall, no new private targeting information; same infected ID and carried stock on actual inside landing, no new packet. Existing board bash remains. Actual game image of reach and inside, not a dedicated new climb animation (still open refinement). CDDA pinned monmove.cpp lines 370, 1329–1337, 1424,1473,1886–1913 as conceptual terrain/eligibility and bash before passage; reuse native Rotline scene, hearing, body and timed player climb, no copied code.


**Q2.12l additional situational moodles — VERIFIED:** source 43473df9, CI52928155833 build, focused and actual production Chrome PASS. Added pain, panic, low morale and dirt from real game stats to existing thirst/hunger/cold/etc badges; native original vector art, three severities, actual click opens health. Crowded valid states form a compact upper-right two-column stack only when >6; actual 800×600 large screen with eleven conditions, hover and click, no center occlusion or console errors. User subsequently requested vertical top-left action icons and entry workflow with group invitation and selectable globe-to-house spawn; those are the next GUI increments.


**Q2.8e door reinforcement — VERIFIED:** source 0252815b, CI52929306216 build, focused and actual Chromium PASS. Timed real metal door bolt +60 existing strength consumes exact scrap/bolt/four screws, concurrent order cancels by revision, reusable native render and contextual sound. No change to existing gameplay collision beyond door reinforcement.


**Q2.3 ration sharing — VERIFIED:** source 7168853b, CI52929863143 build/focused/Chromium PASS. Real jar retains ID, 720 ml capacity, and exact contents mass; two portions from real food, another player consumes final share, empty original jar remains. Filled-container mutation and salvage blocked while holding solid ration; visual recipe and portion state native.


**Q2.8f shared deployable shelter — VERIFIED:** source e11516c3, CI52930174299 build/focused/Chromium PASS. Physical 3.2kg tent with exact ID, shelter from natural rain only under actual roof, no magic +18 heat, shared roof and two-profile sleep/wake, occupied fold blocked, persisted and reclaimed original item.


**Q2.12m / Q0 entry and group — VERIFIED:** source d34e6c1c, CI52930656229 build/focused/actual Chromium PASS. Main menu has dedicated creation, globe (initial globe always, then city or district to house), friend code and enter. Rules settings moved into footer; vertical five-icon left rail, moodles unchanged right. Two protected profiles in real browser: create code, resolve, enter near living friend within 5 m, live roster, leave without disconnect; saved heroes never teleport. Actual browser selected specific generated Krasnodar footprint and spawned within 10m; prepared Vaduz/Schellenberg OSM true footprints; Krasnodar not real snapshot yet. Pending global OSM on-demand cached import: data sources official OSM extracts/Overpass, cloud direct attempts returned HTTP403; no false real maps. Next: held movement bug reproduced (inventory clears hold, native repeats discarded) fixed locally and real Chromium PASS, then global OSM provider/loader. Skills: game-ui-ux, input-systems, create-game-assets, worldgen; assistant helper handles OSM data layer, root integration. Reports must list plan item, actual skills/source, visible outcome, checked/pushed, next and helper. Max three focused groups, no full repetition.


**Q0.3b / Q2.12 held controls — VERIFIED:** source 0e5f43f1, CI52930945564 build/focused/Chromium PASS. Actual regression reproduced before change: after inventory neutralized a held W, native repeated keydowns ignored and hero stayed still. New held-movement repeats recover only in active gameplay, no repeat of action keys, no input in menu or after release. Confirmed movement fallback uses existing interpolation rather than 20Hz snap, authoritative rules unchanged. Real sustained walk, reverse, open menu neutral, continue same held key, release and blur all verified, no errors. Skill input-systems, native physical KeyboardEvent.repeat / existing rotline visual-history. Next: global actual OSM provider (one helper) plus bounded server worker and globe integration (root). 


**Q2.12n / GEO global OSM on-demand — IMPLEMENTED, live provider access PARTIAL:** source 8d4f2625, CI52931771366 build/focused/actual Chromium PASS. Any canonical land coordinate can select real `osm-…~map` mode; bounded ~2 km query and geographic generation in an isolated existing loader worker, exact node/way/relation geometry, pinned raw SHA/date/cache, concurrent max2, finite disk and payload limits, no arbitrary user-supplied endpoint or fake fallback. Existing actual Vaduz/Schellenberg packets still work offline. Browser using explicitly marked artificial loopback test fixture proved query→actual generated map/house→server spawn with one request, unit verified offline reuse, exact digest and rejected HTTP403; not real Krasnodar or real public service. Cloud direct Geo2day/OsmAnd/Geofabrik/VK Overpass all HTTP403; external provider must be configured on real host as documented WISPBYTE.md. OSM attribution and ODbL separate data from game-created interiors. Real map is default; optional model separate and labeled, no silent substitution. Next Q2 semantic facilities: OSM `amenity=hospital/police/fuel` and CDDA mapgen, hospital and police role-specific rooms/loot in actual prepared Vaduz confirmed; campus roles candidate, helper fuel finite shared supply/physical canister and parked van. Skills worldgen, game-ui-ux, save-systems.


**Q2 semantic facilities / GEO-03 — VERIFIED:** source 8a104c24, CI52932724008 build/focused/actual Chromium PASS. Actual OSM area-based campuses for police, schools, fire stations (hospital original preserved), no incorrectly assigned adjacent house; source-derived main role, auxiliary interpreted game layout with confidence. Distinct exterior signs: police shield, school book, fuel pump and fire symbol. Actual prepared Vaduz hospital treatment trolley and police duty desk with real contextual search and role-specific stock profiles, screenshots. Skills worldgen/game-ui-ux/create-game-assets; sources OSM building vs amenity, CDDA data-driven mapgen and open examination of finite fuel. Owner reported visual wall overlaps/adjacent panes; root fixed local (6 endpoint overshoots in real police, degenerate stub, stronger pier, render-only depth strips) actual Chromium PASS, pushing next. Owner also wants OSM levels; root provenance and stairs audit; helper fuel verified package ready.


**Q2.12o wall shell joins — VERIFIED:** source 673c6e81, CI52933597136 build/focused/actual Chromium PASS; earlier part 3ce7f031 corrected six overshoots/zero stub and window piers, final 673c6e81 fixes actual redundant back partition near skewed exterior: before 37 near-parallel overlaps at Vaduz hospital, after 0. Correct shell band up to .72m, actual projected overlap only, preserve all 69 prior room/fixture/door fingerprint. Actual same-camera hospital and police screenshots show single facade and coherent windows; geometry and render-only depth strip fix. User asked exact floors, locally done and actual 4-floor prepared hospital staircase; queued for push. User now prioritizes PZ two top inventory windows, actual wearable and nearby container tabs, real drag/drop; MySQL host/DB provided privately, TCP network unreachable and npm registry HTTP403. No credentials in Git/docs; future optional secure DB integration separate from current inventory. Helper functional ordinary clinic underway, fuel verified locally queued after necessary source dependencies.


**Q2 GEO floors — VERIFIED aboveground, legacy provenance/underground PARTIAL:** source 4c0e0d52, CI52934513181 build/focused/actual Chromium PASS. New OSM `building:levels` explicit integer (includes skipped min levels, excludes roof), height minus roof estimated labeled, high churches/warehouses not fabricated from height, absent defaults one, underground-only no false above-ground floor; planning cap128 noted as mixed. Globe selected house shows modeled count+source tag/height/default/snapshot/model. Actual prepared real OSM Vaduz hospital ascended levels 0→1→2→3 then down, legacy stored provenance explicitly unknown. Read-only audit: Vaduz 381/390 upper accessible, 9 no safe entry; Schellenberg 3/3; never claim unsupported basements. User now priority Q2 inventory PZ two compact upper windows, equipped/nearby icons, authoritative drag-drop, actual local Chromium two profiles PASS whole bag with exact child ID and peer visibility. Dependencies queued, main per block. Helper actual tagged ordinary clinic completed (real shared resources, permission, no free heal), now optional MySQL mirror design work without sensitive credentials. External DB TCP unavailable, registry 403, no live claim.


### 2026-12-31 · Q2 playable base / inventory (owner priority)
- Physical bedding: deploy actual item under a tent; shared blanket and pillow visibly increase comfort to 96%; sleep/recovery, occupancy, waking and persistence of all item IDs verified in two live Chromium profiles. Source ade98a66. Standalone CI browser hit hidden legacy inventory rail; local actual scenario passed, and subsequent fuel gate passed. No duplicate bedding resources.
- OSM fuel stations: source eeb151b4, CI52935512419 PASS, real prepared Vaduz venue, finite shared pump, 8 L→5 L canister→3 L van (10→13), second client/restart. Pushed main.
- Hygiene: source 3498a834. Shared exact finite water/soap/towel actions verified in live browser; 250 mL sink water, dirt 80→55, 100 mL soap, item water/drying; CI52935619276 passed in combined checkout. Main.
- Inventory UX correction after owner rejected card UI: source c8c35d60. Independent top-left and top-right collapsed strips open on pointer hover and close on leave (180ms), individual pins, I opens both; compact row icons, names and weights, vertical per-container tabs, equipped items, nearby sections and actual drag & drop including whole occupied backpack. No closed-source PZ code/asset. Live two-profile Chromium: collapsed/hover/pin/unpin, container switching, exact item and whole backpack ID preserved and visible to peer, 800×600 fits; 13 focused checks passed and build passed. Source pushed main https://github.com/Aledroc/Rotline/commit/c8c35d6061b2e665d1324798b08a7dd2e3b13acc. Dedicated final gate 52935680323 PASS (build, focused, actual Chromium). Skills game-ui-ux, input-systems, survival-crafting, create-game-assets. Next: integrate ordinary physical tagged clinic (not campaign), helper reviews refrigeration or next missing playable-base outcome. Optional SQL mirror prepared, no live DB connection and no credentials in repo.


### 2026-12-31 · Q2.5/Q2.6 tagged ordinary clinics, Q2.12 inventory search
- Q2.5/Q2.6 ordinary mapped clinic: source 9013ae02, CI52936229277 PASS, pushed main. A genuine tagged Vaduz clinic (not campaign doctor), same modeled room and existing unsealed open physical trolley, patient donated exact bandage. H groups shared supplies separately, existing consent preserved, refusal cost zero, accepted timed care consumes same ID, no free HP, after restart wound and empty store preserved. Reused existing care and ledger, no new stock creation. Actual production Chromium two users and restart; one focused scenario and build. Skills gameplay-system, survival-crafting, save-systems, game-ui-ux. CDDA hospital mapgen and item action reference; no copied assets.
- Q2.12 owner correction: source fc93f41b ordinary furniture searching and opening removed from E HUD/default option and E hold menu; right hover pane owns physical Search with same revision and reachable checks. Closing existing storage, locks, doors, stair use, vehicle/missions remain physical E interactions. In actual Chromium closed trolley remained unsearched on E and hold, selecting right panel opened exact section and item ID persisted; second profile E climbed stairs. Build/focused/actual browser PASS locally, CI52936245657 PASS, pushed main. Script tools/test-inventory-search-only.mjs.
- Owner 12:03 requested second helper GPT-6.2 Astra ultra. Now exactly two helpers, isolated patches; rotline_dev_62 Q2.8 finite refrigerator electricity/food freshness; rotline_vehicle_62 Q2.2 meaningful installed vehicle-component inspection/state/consequences. Root integrates and pushes; no simultaneous writes to shared files. Later network, first playable base.


### 2026-12-31 · Q2 building visibility / health UX / household power
- Q2.6 owner reported foreground house roof covering opened clinic. Source 5c316942, CI52937043868 PASS, main. Exact projected occupied floor Path2D with even-odd rings, broad phase only neighboring projected building bounds, respecting same-level plan and unchanged collision. Former opaque roof no longer covers active floor; actual mapped clinic Vaduz two camera angles, 4 quadrants focused and build PASS. No invented geometry; no additional network work. Screenshots delivered.
- Q2.12 compact H panel source d592b762, CI52937170848 PASS, main. Left anchored 516px×474px, actual scene not blacked out, tabs Injuries/Condition, original selectable body zones and authoritative patient aid preserved, automatic focus to incoming aid; confusing mode/transmission text removed. Actual 1280×720 and 800×600, Q/X body navigation and bandage consumed, 3 focused care/clinic checks and build. Existing PZ UI conceptual reference and game-ui-ux/input-systems. Career tree unchanged. Clinic test seed pinned (fixture only; no gameplay effect).
- Q2.8 ordinary household refrigerator: source c360bca4 ready in gdd/worldgen; genuine tagged residential Vaduz home, exact physical reserve block, finite charge, 48W/72W open fictional rates, residual cooling and ambient aging accounted piecewise without resetting freshness. Real two profiles transferred exact food, powered 4°C vs 20°C control, preserved charge/IDs after restart and removed same depleted block. Build/focused/actual Chromium locally PASS; CI52937387684 PASS, pushed main. Assistant rotline_dev_62 now working on physical stove/cooking in kitchen. Vehicle assistant rotline_vehicle_62 prepared starter diagnostics and next coolant/overheating block, root integrating prior. 

- Q2.2 starter diagnostics: source e50591ab, CI52937590453 PASS, main. Installed physical starter below 15% prevents launch, successful launch wears it by 0.4, ordinary inspection 3s, exact multimeter 6s, replacement with real spare/tools, old part remains on ground, legacy geo save gets one factory starter only. Two live Chromium sessions actual diagnosis 9%, installed 86%, start and restart preserve item ID; focused four checks and build. Skills physics-tuning, survival-crafting, save-systems, game-ui-ux. Helper now Q2.2 cooling as O(1) once per second, physical coolant and overheat. First fridge CI52937387684 PASS, main. Root next compact career tabs.


### 2026-12-31 · Q2.12 compact journal, Q2.6 intact neighboring silhouettes, Q2.2 cooling and Q2.8 stove
- Q2.12 career source a185f634, CI52937899391 PASS, main. Left field journal 680px × 540px, separate skill/practice tabs, real 18 skills and five specialization tiers, keyboard navigation and actual level-six choice persisted, 1280×720 / 800×600, no black overlay. Native Rotline/PZ concept, game-ui-ux/input-systems.
- Q2.6 owner reported hard-clipped neighboring building looked incomplete. Source c38126de, CI52938249367 PASS, main. Replaced hard floor mask with full neighboring translucent silhouette on true projected roof/facade intersection; near broad phase then exact polygon overlap, per-home/per-neighbor camera quadrant+zoom cached, no new server work, active floor visible behind full neighboring silhouette. Actual same Vaduz clinic two angles, focused four quadrants; user images sent. No collision/geometry change.
- Q2.2 cooling source fd9d53b6 staged; local build+six focused+actual Chromium PASS. Weak radiator drains exact finite coolant, heat influences traction and fictional heat lock/engine stop at 115°C, remove/replace actual radiator and refill physical 1L; restart preserved IDs. O(1) per game second for one modeled van, no claimed FPS measurement; CI52938491520 PASS and main. Skills physics-tuning, survival-crafting, save-systems, game-ui-ux; PZ/CDDA references. User now asks real PZ-like hood inspection panel and V radial quick actions: rotline_vehicle_62 makes hood schema, actual known installed components, private inventory and same UseItem; rotline_dev_62 makes V wheel, no auto-consumption/authoritative exact tickets, physical refueling and context. Coordinated callback, no broad overlapping writes. 
- Q2.8 kitchen stove source 85f67e76 staged; native existing realistic ordinary household stovetop with finite fuel/igniter. Same counter ID+geometry, shared heat/current exact timer, existing recipe cooking, consume one board/igniter, correct local room, restart and extinguish no refund. Actual two players in real prepared Vaduz kitchen use same water vessel 500mL quality50→100; unit/build/Chromium local PASS. CI52938613342 PASS and main.

Current next: vehicle hood and contextual V wheel as owner requested, both independent helpers active; root fixes overheating audio (loop must stop while driver still seated). All gameplay sources before this entry on main. No live external MySQL/OSM provider claim.


### 2026-12-31 · Q2.11 actual vehicle audio / Q2.2 hood interaction
- Q2.11 audio source 20f29f48 CI52939277880 PASS and main. Engine loop follows authoritative heatLocked even with driver seated; native short motor-stall Foley, one transition, no duplicate continuous sound, normal loop returns after actual repair and restart. Three focused (Foley bounded/transition) and actual real Chromium WebAudio buffer instrumentation: one loop while driving, zero while still seated stalled, distinct motorStall cue observed, one loop on repair, no extra server events. Actual sound output via browser analyser/buffer, not physical speaker assessment. 
- Q2.2 hood UI owner-requested source 83d913c1. E only actual front nose and visibility/stopped check opens compact native panel; exact underlying installed battery, starter, radiator, aggregate tire unknown when absent, liquids real, interactive schematic + same game vehicle render. No invented parts, private existing inventory subscription and exact UseItem/one shared command counter; existing side E seating remains. Actual integrated Chromium two players, measures 9%, real spare 89%, old item ground, side entry and 900×620. Build, focused, actual PASS locally, CI52939582310 PASS and main. 
- V contextual quick wheel agent implementing exact server-owned vehicle context and shared quick counter, no auto drinking, physical fuel. Other helper next genuine wheel condition/maintenance. 

- Q2.12 owner V wheel source a7b2520a, gdd/worldgen; actual integrated local build/focused/browser PASS. Native centered radial six sectors, exact disabled reasons, keyboard Home/End/arrows and click, V/Esc closes, no automatic drinking. Actual two profiles in prepared Vaduz: personal canister 1500→500mL, tank 10→11L, second player finite pump 8→3L and tank 11→16L, peer receives both; explicit vehicle seat and exit work even when default E is pump interaction. Actual 1280×720 and 800×600, no console errors. Shared same private inventory request counter and same exact native authoritative seat ticket; no new protocol or server physics. Agent V next inventory right-click contextual action menu, second agent four vehicle wheel physical items. User screenshots and honest pending CI/push sent. 
- Corrected old test prerequisite for 3 bedding items (camp_01 valid outdoors, camp_14/home_02 actual physical bed with exact other reference); no gameplay change, one catalog smoke scenario now 382/382 actions PASS. 

V wheel CI52940298966 PASS, main a7b2520a. Hood CI52939582310 PASS and main. Current assistants: inventory context popup (PKM) with exact existing actions and four physical wheels/maintenance, both use current V prerequisite.


### 2026-12-31 · Q2 clarity, individual wheels, contextual inventory, origin visuals, vehicle electricity
- Q2.12 settings labels clarity d8cf2299 CI52940834450 PASS main: names of rules explain rescue and infection, preserve exact mode/spread IDs and gameplay, actual existing saved world opens; native text/UI reuse. Corrected old setup screenshot test fixture expecting obsolete 5 buttons to current 3 (no production change); actual setup screens passed.
- Q2.2 individual wheels 7f715cbd staged. Four physical wheel slots/mounted IDs and independent durability, weakest speed factor, batched travel wear, exact replacement/repair requires real jack/wrench/one kit; intact other wheels, old part on floor, migration creates only previously implicit installed wheels with same resource, not spares. Build/focused (incl catalog 382/382) and actual Chromium 0→94%, 17→37%, other 55/81, restart PASS. CI52941053776 cancelled pending by GitHub concurrency queue, awaiting combined descendant CI; no direct CI success claim. Helper now engine electric/ oil. Skills physics-tuning/survival-crafting/save-systems/game-ui-ux.
- Q2.12 inventory PKM 12e9d0bf staged. Native small context menus both panes and equipped bags; existing exact details/queue, disabled reason, configured target flows to inspector, immediate simple explicit action, stale item and parent rev guard. Actual Chromium 2 profiles: dirty water disabled, clean 500→400 by explicit click, transfer and drag remain, 1280×720 & 800×600. Build+focused+actual local PASS, CI52941580121 pending. Skills game-ui-ux/input-systems/create-game-assets; PZ Road Ahead/Window Pains; no third-party art/code. Helper now Q2.3 real trolley repair 12th GDD work.
- Q2.11 role uniforms 882ff98c staged. Native existing infected origin (medical, patient, technician, officer, civilian shopper/visitor/resident) drives genuinely different head silhouettes, fabric cuts, sleeves, pockets, pants; same form rig and pose; origin persists in corpse look, no new server calculation/assets or unbounded cache. Actual Chromium 7 same-form roles and two camera views; focused original corpse tests PASS; no FPS measurement claim. CI52941904964 pending. Skills create-game-assets/performance-optimization. PZ Career Zeds and CDDA zed-classic role concept.
- Q2.2 electrical integrated local (source staged after queue advances): physical battery now controls launch even w.fixed, requires at least 15%, consumes 3 points successful, working belt charges under actual running fuel, broken physical belt drains/locks motor, booster consumes one charge, real component replace, saved IDs/charge. WebAudio respects electrical stall too. Actual 8% refused, physical booster, belt 0→96%, restart ID+charge. Build, focused ten tests incl V authority, catalog, wheels, foley, actual Chromium 3 profiles/joins PASS locally. Helper next Q2.2 oil/engine. No FPS claim; one check per game second.


### 31.12.2026 12:55 МСК — Q2.7 / Q2.9 / Q2.12
- Q2.12 PKM `12e9d0bf` main, CI52941580121 success; wheels `7f715cbd` direct run cancelled by queue, combined descendant CI52941580121 success; world rules `d8cf229` main, CI52940834450 success.
- Q2.11 role outfits `882ff98c` main, CI52941904964 success. Q2.2 electric system `1476bfc` main, CI52942586969 success. Battery/alternator and distinct origin appearances previously recorded above.
- Q2.9/Q2.12 optional campaign tracking `7c0a640` main, CI52943050794 success. Real mapped common sandbox defaults to free survival, optional per-region persistent local tracking, arrow and route calculation only if enabled, guidance remains default in training. Real Chromium reveal/hide; no new server work. Skills game-ui-ux; official PZ game overview.
- Q2.7 world shadows `45b3ad1` source staged, CI52943398500 pending. Replaced fixed detached building offset and tree screen ellipses with one world-space sun direction; ground footprint sweep joins cast to base, conifer crown vs deciduous canopy, single combined fill under floors/actors, static overscan cache keyed by 10 game-minutes and quantized precipitation; no per-actor/server computation. Narrowed interior contact strip. Build and 3 focused checks passed; actual Chromium three scenes city/forest/night, two camera angles each, 0 errors. Last sampled draw p95 6.5/2.7/19.9 ms local — no claim that FPS improved, night frame still warrants later profiling; full lighting/room propagation remains PARTIAL. Skills game-visuals, performance-optimization; PZ Play Your Cardz Right and WHATWG Canvas. User shown real frames.
- Next integration: helper 1 physical trolley repair complete local (383 items, physical donor wheel, cargo preserved) then helper develops food drying; helper 2 oil/engine complete in isolated copy, then develops physical brakes. Root merges narrowly, verifies actual game, pushes each block; no broad network performance work yet.

- Q2.3 physical cart repair: integrated production build, atlas 383/383, focused five tests and actual Chromium 2 profiles + restart (3 joins), zero errors. Donor 82% wheel, repair loaded 30→82%, consumes real wheel +2 fasteners, cargo/ID/owner unchanged, compact craft card wrapping fixed; preserve 70kg/90L, original indices. No new per-tick simulation. Source CDDA pinned recipe_vehicle.json, PZ Zleigh Ride/Crafting; skills survival-crafting, save-systems, game-ui-ux. Main publication pending CI.
- Q2.7 shadows `45b3ad1` promoted main, CI52943398500 success. Q2.3 trolley `9a31924` initially CI52943612951 failed because generic catalog fixture wrongly treated cart-part component as direct UseItem; real craft prerequisite added `3fa29ef`, actual catalog 383/383 PASS on integrated local. No gameplay workaround.
- Q2.2 oil engine integrated locally: physical damaged filter leaks finite ml, low pressure damages resource, protective stall prevents driving/heating/charging/audio. Filter 0→96%, independent real oil portions and partial maintenance +14 for gasket+grease+250ml, no free repair, preserved ID/restart. Build, focused 9 incl catalog-related state/cart/electrical/oil, Chromium 3 joins 0 errors; 383/383 catalog actual after fixture fix. Source CI pending. Skill physics-tuning/survival-crafting/save-systems/game-ui-ux; PZ Max Damage and CDDA pinned vehicle and veh_interact; one bounded update/second.
- Owner 12:57 requests authentic diverse interiors, not ubiquitous corridor. Q2.6 next priority: semantic open plan/home/retail/workshop, true corridor only ward/apartment, preserve old save layout identity; helper 1 assigned after completed preservation. Helper 2 physical brakes in verification. Root integrates existing deliverables, then reviews building layout.
- Q2.3/Q2.8 drying real existing food (apple/pear/tomato/carrot), actual cooking heat and pan wear .5; shelf life 96→240 game hours, fractional age preserved, spoilage not reversed, different item state prevents merging, no new calories/amount/physical server tick or catalog entry. Build + focused five including 383 catalog + live production Chromium actual Vaduz household stove (two players, fuel consumed, one of two tomatoes dried, same ID transferred, restored and consumed), no errors. Skills survival-crafting, save-systems, game-ui-ux; official project Zomboid preservation and CDDA food recipes concepts. Source staged / CI pending. Q2.6 open plan helper design v2, prior geo=1 separate shallow scene + caches; new nontraining v2, training v1. No user save deletion.
- Q2.3 cart `3fa29ef` main CI52943857704 success; oil `4a2ca88` main CI52944021226 success. Preservation `4aa80fe` source staged, CI52944290754 in progress. Q2.2 brakes integrated locally: physical auto_11 kit, condition-dependent braking strength and wear only on actual deceleration, exact jack/key, parked repair and old item returns, immediate swept collision stop unchanged. Production build, focused 7 tests including 383/383 catalog and preservation/oil, actual Chromium 2 joins PASS, no console errors. Worn vs replaced released at 8.8m/s; measured stopping path 3.496→1.210m, inferred 9.86→23.87m/s² (game stat, not real safety data); 12→96% part, persisted ID and wear. No FPS claim. Skills physics-tuning/survival-crafting/save-systems/game-ui-ux. PZ/ CDDA references per helper. Q2.2 still PARTIAL, next cargo/body helper. Q2.6 semantic plan generator helper active.
- Q2.3/Q2.8 preservation `4aa80fe` main CI52944290754 success, Q2.2 brakes `d1c2c78` main CI52944492682 success. Q2.7 actual clock-based ambience local: noon bright, gradual sunset/night/dawn and mild precipitation tint, real battery lamp relieves darkness inside current room/ground; outdoor clip excludes closed building footprint, existing vision authority unchanged. HUD/labels untinted; direct fill for darkness without emitters, reusable single mask for actual lights only, no server updates. Build, focused 1, two live Chromium district visits actual KeyF lamp consumption/toggle at 01:00, luminance near player 85.3 (day), 51.2 (night), 79.3 (lit), 0 console errors. Visual source pending CI. Still room light propagation/LOS PARTIAL; no claim exact shadow casting or GPU FPS change. Q2.6 builder agent now differentiates rooms plus exterior near-facade empty-cut issue discovered by actual frame; Q2.2 vehicle helper implements access to real finite trunk from rear contact.
- Q2.7 daylight `2c9e2ab` main CI52944969110 success. Q2.2 rear cargo integrated local: existing finite trunk 540L/500kg accessed with E at actual rear oriented hull (not center), timed Search and physical drag, open rear door model in native vehicle art; side glove distinct. Driver boarding closes container and revokes in-flight access, same physical item and stock after restart. V chooses exact rear trunk or side glove by authorized projection; actual Chromium side V label and opens correct inventory, 2 profiles + restart, 0 errors. Build and focused 6 with actual 383 catalog + separate updated cargo assertions passed; source CI pending. No new per-tick simulation, no separate door collision claimed. skills physics-tuning/survival-crafting/save-systems/game-ui-ux. Vehicle helper now body collision consequences and repair. Q2.6 top priority layout agent working, baseline real Vaduz 9 role sample all spine=true: office, detached, apartments, shop, house, garage, hospital, laundry, clinic. Need new semantic topology for residential/retail/production, open-plan laundry and small clinics; old saved version retained.
- Rear cargo `9ffdadb` promoted main, CI52945419073 success. Actual before-layout comparison photographed 4 selected Vaduz buildings (house, shop, garage, laundry) at fixed real entrance positions; all baseline had spine, screenshots retained. Q2.6 new geometry helper reports source v2 house/living+bed+kitchen+bath, shop/open sales+stock, garage/work+tools, office/clinic open, no fallback on samples; legacy six hashes exact; real mixed-use laundry needs two tenant refs retained. Do not mark as complete until Chromium and CI.

- Q2.2 front body integrated local: existing solid swept collision while moving forward ≥3m/s triggers one physical front body hit (not water/map/stream gate), installed radiator condition decreases, real top speed cap changes, no repeated damage if holding gas against stopped wall. Genuine resource repair with salvage metal/fastener and two tools, radiator unchanged by body repair, native dent art and saved condition. Build, focused 7 tests including 383 catalog, production Chromium two clients/3 joins: 100→70→88 front, radiator remains 82%, top speed 74→93%, exact resources spent and preserved after restart, 0 console errors. Wheels/brakes/cargo preserved. Skill physics-tuning/survival-crafting/save-systems/game-ui-ux. Source pending CI. Next helper checks physical door glass. Q2.6 new layouts source complete, 12 actual OSM validated (11 semantic open, hospital corridor; 6 old plan hashes exact); live 5 profiles PASS before density correction. QA of actual images required more furnishings; corrected laundry 41 fixtures incl 10 drums, shop 17 incl 12 shelves, final new visual pass pending package. Root integrates narrow after body staging.
- Q2.6 semantic architecture v2 integrated local: each new nontraining world stores geo.interiors=2; pre-existing saves and training remain v1. Version-separated shallow Scene/cache; tile version delivered before MapReady, no legacy fixture changes; complete old family fallback only if a v2 building loses playable floors. True open common room and compact private rooms for houses, shops, garage/industrial, office, clinic, laundry; hospital and appropriate apartment circulation retains corridors. Actual inferred architecture, not surveyed OSM plans. Facade/aperture/stair/door route verification preserved. Exterior close no empty cutaway. 12 actual Vaduz plans: 11 open semantic, one hospital spine, all reachable; 6 exact v1 SHA, restore and stream/cache checked. Final density review actual 169m² house 4 zones/24 fixtures, 682m² house 9/47, 281m² shop 2/17 (12 shelves), 34m² garage 2/7, 511m² laundry 7/41 (10 accessible drums, 2 tables, 2 benches, 3 baskets plus critical bindings and two real OSM tenant refs); no re-generated user save. Integrated build, focused five (incl collision/cargo), actual Chromium five profiles and 4 exact entrance captures + exterior, no errors. Source CI pending. Skill procedural-gen/game-visuals/save-systems. User shown before/new house, shop, laundry. Next helper infected AI Q2.1, vehicle helper physical side glass Q2.2. Root checks main and continues. 

- Q2.2 front body `24283c4` main CI52946514995 success; Q2.6 semantic architecture `c0d5109` main CI52946706727 success. User informed. Q2.5 heat stress implemented locally: optional validated saved scalar heat, existing one-sec clothing/metabolism, warmth/activity/wind/shade/hot weather determine rate; heat increases water consumption and reduces stamina recovery (fictional game balance, not real advice). Original stats state and world weather reused, no new per-tick scan or separate body simulation. Upper-right native hot moodle, click routes to matching stats row in H instead of wound pane; first tooltip below inventory docks and compact life label fixed. Build/focused one PASS, actual deterministic island weather 32.7C with two players exposed vs sheltered, real heat rose vs decreased, H row visible and retained through restart, 0 console errors. Source CI pending. Skill survival-crafting/game-ui-ux/save-systems; PZ thermal system overview, CDDA character_body.cpp. Helper 1 near-sound search after arrival in verification, helper 2 physical windows (narrow clothing exposure merge).
- Q2.5 heat `b7d99f3` main CI52947506258 success. Q2.1 ordinary audible target arrival integrated local: two to four accessible nearby points per direct sequence, deterministic individual UID order, 7.5–11.5s, at most eight candidate passage checks only on start, existing navigation and perception reused. A later real sound/visual acquisition interrupts; actual last-seen takes precedence; no new public target data, no omniscient movement or portal chain change, persisted private state. Build, 18 focused including older route/visual tests and actual Chromium: two existing bodies same group, ordinary seeded native event in disposable save (not browser-generated item sound), reach common cue, diverge, then end, no leaked AI fields, no actual pursuit of hidden observer. No FPS claim; protection of old group budget/loot. Skills game-ai/performance-optimization; PZ Camp GigaMart and CDDA SOUND/monmove. Source pending CI. Next helper soft local group body spacing via bounded spatial hash, vehicle helper finalizes physical side glass.
- Q2.2 individual door glass integrated local: two physical auto_20 windows, preserve prior aggregate actual ID left, separate right part, separate open/closed/shattered native rendering and side reach. Fictional ordinary melee and contextual smash damage only the relevant panel; actual replacement with personal glass/tools, old part on ground, right remains 100%. Existing one-second wet/cold and 4Hz ambient leak blend; root heat stress retained. No real-world instructions, no projectile/zombie/broad collision implementation claim. Build, focused eight including catalog 383, earlier body/cargo/heat and window tests, real Chromium 2 players + restart, left open/close/shatter, measured game wet driver .560 vs .408 across sides under controlled weather, 94% replacement and IDs survive, 0 console errors. Source CI pending. Skills physics-tuning/survival-crafting/save-systems/game-ui-ux. Vehicle helper now central lock/key with old saves default open; infected helper Q2.1 spatial body separation (bounded, no hard doorway block). Root continues.
- Q2.1 heard investigation `86c9e1b` main CI52947805025 success; Q2.2 individual door glass `31319ae` main CI52948020815 success.
- Direct owner 13:27: van overlaps house texture. Q2.6/Q2.2 visual depth/hull local fix: kept approved exterior/neighbor cut logic; van now depth-sorted by actual oriented ground hull, uses projected exact roof + facade complement clipped by hull foreground depth, only close opaque buildings (12m bounds and screen AABB). Avoid whole-building sort key that falsely hides van along far facade; preserve active ghost view and label if body visible. Physical guard checks actual hull corners and footprint vertices in addition to original exact walls, respecting courtyards. Build, focused 4 incl 69 historic room joints/real collision and actual Chromium 2 placements × reverse camera PASS, van physically outside in both, projected side/tyre pixels rear 74→833 on camera rotate, front 828→76 on rotate, visual partial roof occlusion and full front seen; 0 browser errors. No new per-server mob processing, no FPS claim. Skills camera-systems/game-visuals/physics-tuning/performance-optimization, PZ render depth reference, WHATWG Canvas clip. Source pending CI.
- Owner 13:28 requests PZ-style hood UI: vehicle helper prioritized real part list/side scheme and selected detail action, lock block postponed. 13:29–13:30 owner wants role-specific furnishing NOT too many duplicate machines/shelves, many distinct floors/walls/wallpaper. First helper finished crowd spacing, now Q2.6 version3 furnishing suite: true functional clusters, stable controlled palette detail, old v1/v2 physical fixture IDs unchanged, training v1. Root integrates crowd after vehicle occlusion then direct-layout and hood.

- Q2.1 soft crowd spacing integrated local: bounded ephemeral one-metre spatial hash, <=8 candidates per local bucket, at most 2 exact neighbor checks, bounded lateral steering forwards, existing swept geometry rejects lateral blocked path, narrow doors retain original movement; no hard collision, no AI target/public schema or persistent fields. Build, 16 focus tests incl previous search/acoustic, Chromium one observer 12 real same-group bodies on seeded ordinary cue: initial 34 close pairs and width .68m, later one close pair and spread2.87m; all 12 persist, no public AI fields/errors. Agent deterministic A/B t40 66→2 close pairs, soft forward delay trade-off not FPS benchmark. Source CI pending. Skills game-ai/performance-optimization, Reynolds steering, PZ organic groups and CDDA monmove concept. 
- Latest owner 13:30 requires many distinct room furnishings/floors/walls/wallpaper following purpose, no duplicates by room area. Helper v3 source sample 12 Vaduz plans valid, v2 12 hashes exact, new prairie laundry 3 drums + sink/sort/bench, store 3 shelves+cash/cold/storage, dwelling independent functional kits, 21 seed-stable native material combinations cached. Current live frames pending. Hood helper PZ-style list with selected part/actions in real compact 595px and scheme nodes, final QA pending. Root integrates each after actual check; do not mark as all done early.

### Q2.12 — капот: схема и список в духе Project Zomboid
- Q2.6 vehicle/building depth `cd9ce93`: CI 52949045641 success; fast-forward main verified. Q2.1 crowd `2d513ff`: CI 52949190426 success; fast-forward main verified. Earlier heard investigation `86c9e1b` and glass `31319ae` promoted with green CI.
- Hood changes: compact overlay, selectable 17 real components with sectioned condition list and schematic; synchronized selections, unknown rather than invented 100%, keyboard, right click, real selected contextual actions, case 1280 and compact 800 viewport; preserved game styling. Skills game-ui-ux, create-game-assets; PZ first-party reference https://projectzomboid.com/blog/news/2017/10/max-damage/ and https://projectzomboid.com/blog/news/2018/01/test-track/ (design reference, no copy).
- 3 groups: build PASS; 6 focused tests pass; live Chromium 2 profiles no errors, repair 9→89% and old part persists; E at side still drives, compact hood UI. Source staged, CI required before main. Next direct priority Q2.6 v3 role-based furnishings and materials, helper QA in progress, Q2.2 key/lock in parallel. No claim until integrated.


### Q2.12 — перемещаемые окна инвентаря
- Hood `3299621`: CI 52949633022 success; main FF verified. Следующий прямой запрос: две панели можно перемещать независимо за заголовок; свернутая панель остаётся на собственном месте; отдельное закрепление, отдельное сворачивание, двойной щелчок заголовка сбрасывает позицию; активная панель поверх другой. Хранение только клиентских нормализованных координат и явных pin flags через localStorage v1; clamp на resize, pointer capture/end/cancel; не меняет сетевой инвентарь и сохранения мира.
- Skills game-ui-ux, input-systems, save-systems read from repo; first-party docs https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture and https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage. Native implementation; no third-party code or UI assets.
- Three groups: production build PASS; 3 focused assertions PASS; Chromium 2 profiles PASS without errors, independent drag, collapsed anchor follow, one pinned pane restored after reload, narrow viewport clamp, actual drag of items and bag to physical container same IDs/peer. Source staged, main awaits CI. Next Q2.6 role-based furnishing and room materials plus larger spaces; helper Q2.2 keys/lock live test.


### Q2.2 — физический ключ и замок фургона
- Key is existing physical pocket_02, actual ownership checked, lock rev monotonic; closure of cargo/glove, cabin/hood denial; no new key, external service remains, already damaged window has separate game recovery action; legacy unlocked. Existing shared ledger/projected status/foley; no added per-tick scan. V wheel exact lock and reasons, actual owner can unlock via V while visitor sees blocked hood/cargo/seat. No ignition system claimed.
- Skills save-systems/survival-crafting; source PZ official https://projectzomboid.com/blog/news/2018/05/build-39-vehicles-released/ and https://projectzomboid.com/blog/news/2018/01/spiffospaced/ ; CDDA https://github.com/CleverRaven/Cataclysm-DDA/blob/master/doc/JSON/JSON_FLAGS.md (design only). Original code, existing item/sfx reused.
- Three groups: production build PASS; five targeted tests including all 383 catalog actions PASS; integrated real Chromium 3 profiles, V lock restrictions/owner unlock, guest denied, save reload persistence same physical key, zero error. Source stage pending CI; next Q2.6 furnishings; helpers project room-appearance variants and actual passenger seats.


### Q2.6 — мебель и отделка по функции помещения (v3)
- Inventory layout `12b52dd` main fast-forward verified, CI52950072251 success. Q2.6 now for new non-training v3: actual purpose-based fixtures grouped by role and area rather than duplicate multiplier. Large 281m² grocery 20 fixtures, 4 shelves (formerly 12), two different display groups, two commercial cold displays, checkout/service counter, supplies, passable aisles; laundry 3 dryers instead of 10 plus linen/sink/work/reception/storage; living/kitchen/bed/bath/workshop/garage realistic kits. 20 coherent deterministic floor/wall/wallpaper finishes; cache, muted native palette, trims/mats with real fixture groups; no texture loads or per-frame generation. Old v1/v2 exact physical geometry/stock, visual finishes only. Existing native cut/occlusion and fixture placement preserved.
- Skills procedural-gen/game-visuals/save-systems actually used by helper; CDDA https://docs.cataclysmdda.org/JSON/MAPGEN.html and https://github.com/CleverRaven/Cataclysm-DDA/blob/74a0eb1dd613b602df297abce03901c023e20e56/doc/JSON/JSON_Mapping_Guides/Guide_for_intermediate_mapgen.md role-based design, PZ https://projectzomboid.com/blog/news/2024/05/mod-spotlight-taylorsville/ world-purpose reference; no code/assets copied.
- Three groups root integrated: production build PASS; focused 2/2 covers 12 real OSM v3 and exact 12 v2 digests, 15 different themes exercised; actual Chromium 6 profiles 0 errors (living/kitchen/shop/laundry/garage and shop detail). Existing save intact; for physical changes generate new world. Stage source, CI gate before main. Next direct: helper visual furniture variations same role stable by fixture ID, no mutation; other helper passenger seat allocation/visuals. Root proceed first available ROADMAP base.


### Q2.12/Q0.3 — закреплённые панели не блокируют поле
- Q2.6 furnishing `06e96e2` main CI52950471415 confirmed, Q2.2 lock `3e1a1dc` main CI52950279820 confirmed. With idle pinned inventory windows and pointer outside active controls, real world context/keyboard commands, normal mouse action and the existing conservative outdoor prediction can run. Headers/items, text fields, popup, inspector, work/queue remain input-capturing; deliberate E context/reload menu z-index above rails. No new server protocol and no broad network optimization. Reuse existing control grants, exact E tickets and neutral input release.
- Skills game-ui-ux/input-systems, MDN pointer events; existing project field handling retained; PZ inspiration noncopied. Three groups: production build PASS; 5 focused tests PASS incl exact E stale and layout; live Chromium door opens via actual E hold menu while pinned, prediction genuinely renders before 120ms delayed input ACK (seq16>ack11), releases and stable x/y, pinned remained in place, three profiles/no errors. Initially uncovered z-layer overlap and fixed prior to passing same scenario. Source staged, CI required. Next direct: actual furniture silhouette variants and passenger slots from both helpers; other base tasks continue.


### Q2.6 — разные конструкции мебели одного назначения (visual only)
- Pinned field UI `f7fd3fb` CI52950903290 main. Original 16 families, 43 actually selected appearance models, e.g. 3 beds/chairs/dryers, different storage/display, counters/stoves/sinks, role-specific deterministic stable ID cache. No new physical geometry, IDs, loot, storage, protocol, no atlas, preserves states open/empty/power/water. Integrator build PASS, focused 2/2 (6 exact v3 physical fingerprints and legacy12 v2), actual Chromium 7 profiles 0 errors. Source stage pending CI.
- Skills create-game-assets/procedural-gen; CDDA TILESET https://github.com/CleverRaven/Cataclysm-DDA/blob/74a0eb1dd613b602df297abce03901c023e20e56/doc/TILESET.md and MAPGEN https://docs.cataclysmdda.org/JSON/MAPGEN.html; PZ Taylorsville design reference. Native shapes/colour only, no copied assets.
- Owner 13:52: layout not following building, large empty remainder. Prioritize Q2.6 v4 actual shape-conscious room topology, not decorative density; prior old v1/v2/v3 preserve. Helper dev suspended decoration and works v4, other helper read-only independent actual shell/room coverage audit. Root verifies each stage. Survivor remains visual draft deferred unverified, not included. Passenger package ready isolated, integration pending. Do not claim layout issue fixed from appearance-only changes.


### Q2.2 — три физические места фургона и пассажиры видны
- Actual driver/front passenger/rear seat by oriented correct door, can board passengers before driver, Z/hold E exact vacant seats and revision guards when parked, real battery start for takeover, exit prefers physical door, old save/restart parked and seats cleared, V mapped properly, existing lock/cargo/geometry/prediction preserved. Native real occupant head/shoulders clipped in existing windows, small fixed rear passenger glass, not a new physics glass. No new server per-tick systems.
- Skills game-ui-ux/create-game-assets/save-systems; PZ https://projectzomboid.com/blog/news/2018/03/sirenz/ and https://projectzomboid.com/blog/news/2017/02/v-for-victor-and-vehicles/ ; CDDA VEHICLES_JSON https://github.com/CleverRaven/Cataclysm-DDA/blob/master/doc/JSON/VEHICLES_JSON.md inspiration only. Original code/art, existing rig and seat state reused.
- Three integration groups: production build PASS; four targeted tests PASS incl lock/authority/quick wheel/seats; actual Chromium 4+2 profiles PASS, three correct occupants/driving/front/rear/occupied denial/Z swap/takeover/restart + explicit V station/canister/seat/exit and 800x600. Source staged, CI required. Q2.6 new direct request user 13:53: outside whole multilevel OSM building with actual upper facades and type-appropriate roof, only active occupied floor cut; helper vehicle handles stack plus shadow/occlusion. Helper dev Q2.6 v4 meaningful shape-conscious residential coverage first. Previous visual variations CI pending; no claim room topology or roof ready yet.


### Q2.12/Q2.2 — pinned UI and Z seat input bridge
- Furniture visuals `6200a72` CI52951758353 and passenger seats `9f58662` CI52951924410 fast-forward main confirmed. One key route conflict fixed: Z while in cabin and idle pinned inventory goes to the actual seat menu rather than stealth gait; outside unchanged, focused inventory remains guarded. 3 groups build PASS, focused3 PASS, actual four-profile seat script PASS incl pinned visible during rear seat swap, no console errors. Source stage pending. Skills input-systems/game-ui-ux, reuse existing exact seat and inventory input paths; PZ SirenZ as prior reference. Next direct: v4 room QA prototype reduced hall 58%→36.2% on 682m², 169m² irregular still pending, not published; other helper actual OSM whole visual facade and roof stack. Do not mix or claim finished.
