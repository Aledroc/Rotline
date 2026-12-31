# Прогресс ROADMAP — 31.12.2026
Источник: ROADMAP.md, QUALITY_PLAN.md, SESSION_STATE.md; актуальная проверенная база main c1e80c8, CI 53031121777. DONE — вся карточка принята; PARTIAL — приняты только названные части; DEFERRED — ранее отложено владельцем, остаётся незакрытым. Новое распоряжение: пройти список с Q0 по порядку, не переделывать принятые пункты; выбирать первый фактически незакрытый результат, обновлять эту таблицу и SESSION_STATE после каждого CI и fast-forward main.

| Карточка | Статус | Подтверждено | Осталось |
|---|---|---|---|
| Q0.1 | DONE | baseline 20 Hz, измерения, живой сервер | — |
| Q0.2 | PARTIAL / IN PROGRESS | RFC6902 deltas, AOI, CPU-кеши, повторный baseline 4/32/64 CI53030247997, CPU9 exact verified CI53031121777 | hearing correctness/paired A/B, стабильный p95 ≤35ms на целевой нагрузке, bandwidth, повторный реальный сервер |
| Q0.2a | DONE (допуск) | нет жесткого лимита 4, сценарии 4/16/32/64 | масштабирование отдельно Q0.4 |
| Q0.3 | PARTIAL / DEFERRED | удержание клавиш, watchdog, интерполяция, guarded prediction | полный проход задержки/reconnect, подтверждение режима по умолчанию |
| Q0.4 | TODO / DEFERRED | отдельные замеры уже есть | полная сцена 120 заражённых, 12 машин, дождь/огонь, 4/16/32/64 |
| Q1.1 | PARTIAL | 6 форм×8 направлений, травмы, трупы | все переходы и визуальное качество в живой игре |
| Q1.2 | PARTIAL | оригинальный фургон, повороты, пассажиры | остальные транспортные типы и состояния |
| Q1.3 | PARTIAL | контекстное управление и прерывание, камера | полный игровой маршрут управления/взаимодействий |
| Q2.1 | PARTIAL | слух, двери, исследование звука, разведение толпы | путь и уровни под нагрузкой |
| Q2.2 | PARTIAL | детали ван, ключ, топливо, ремонт, V, капот, места | все типы транспорта/мастерские, 12 машин |
| Q2.3 | PARTIAL | реальные конечные контейнеры, лут, тележка | остальная экономика/предметы |
| Q2.4 | PARTIAL | агрономия, навыки и наставник | остальные навыки/профессии и эффекты |
| Q2.5 | PARTIAL | лечение, тепловой стресс | недельный цикл потребностей, полный охват травм |
| Q2.6 | PARTIAL | OSM-глобус, настоящий Краснодар offline, серверный импорт, здания/комнаты/мебель, жилой v4 принят CI 53029903031 | настоящий Волгоград online, этажи/крыши с улицы, глобальная география |
| Q2.7 | PARTIAL | погода, солнце, свет, тени | полный визуальный цикл и разные регионы |
| Q2.8 | PARTIAL | плита, холодильник, консервация | полный цикл убежища/воды/энергии/ремесла |
| Q2.9 | PARTIAL | опциональная кампания и журнал | NPC, события и последствия целиком |
| Q2.10 | PARTIAL | часть сохранений и групп | полный реальный сетевой цикл, масштабирование |
| Q2.11 | PARTIAL | отдельные арты/звук транспорта | цельный художественный и звуковой слой |
| Q2.12 | PARTIAL | HUD, инвентарь, группы, глобус, V, капот | весь UX, обучение и доступность |
| Q3 | TODO | — | три полных финальных сценария |

Текущая проверка карты: CI 53028521054 подтверждает реальный импорт Краснодара при выключенном провайдере; Волгоград через маркированный synthetic fixture, не географическое подтверждение; live запрос cloud 403. Q2.6 v4: CI 53029903031 — build PASS, focused PASS, настоящий Chromium 2 профиля, открытая гостиная и проход через дверь спальни, 0 ошибок; main 76a811b. 33 полных SHA прямого prepareBuilding + 36 полных SHA floorOf старых версий совпали с актуальным main до v4; три прежних устаревших SHA восстанавливались только заменой junctions.ts на прежнюю оконную правку. Наружный стек и крыши остаются открыты. В соответствии с просьбой начать с начала текущий незакрытый блок Q0.2: сначала профиль фактического сервера на main 76a811b, без изменений runtime; после результата оптимизация по самому тяжёлому этапу. 4/32/64 сокета, 120 начальных заражённых, дождь и два огня, только одна реализованная машина. 12 машин и Wispbyte этим диагностическим запуском не подтверждаются. Сохранять честные статусы и не менять архитектуру без измерений.


Q0.2 baseline VERIFIED main 48377b9 / CI 53030247997: реальный локальный 20Hz Node сервер, 4/32/64 WebSocket, delta/armed/detail ON, 120 начальных заражённых, дождь, два огня, только 1 автомобиль (не GDD 12 авто). 4: tick p95/p99 3.02/6.06 и steady 1.55/2.75 ms, wire 6.731 KB/s, 199/200 min frames; разовый холодный checkpoint max224.74ms. 32: tick30.56/57.12, sim23.54/51.26, perception15.45/17.62, mobMove5.93/12.90, network2.89/3.35, wire46.937 KB/s, min98/100, 3 >50ms. 64: tick49.76/68.94, sim37.86/57.12, perception25.78/31.68, mobMove7.35/19.24, network7.23/8.10, hearing p99 23.61/max55.54, wire30.589 KB/s но min33/100, 5 >50ms, socket queue p95 40.4KB/p99 251.75KB; сниженный wire не является выигрышем. All armed 4/32/64, maxMobs120, delta resync0, реальный Chromium 2 profiles frame-flow, 0 ошибок. Процентили стадий не складывать; 64 за бюджетом p95≤35ms. Wispbyte/12 авто не подтверждены.

CPU9 принят в main c1e80c8. **Q0.2 CPU9 — VERIFIED main c1e80c8 / CI53031121777.** Same-runner exact baseline SHA48377b9, identical flags/real sockets, 4/32/64 AB and32/64 BA; static geometry ray parity and real two-profile AOI Chromium native door/reconnect PASS, no console errors. 32 AB tick p95 23.30→22.27ms, perception10.99→9.31; BA tick24.12→20.51, perception10.04→9.08. 64 AB tick p95/p99 75.03/108.68→40.40/72.02, perception22.63→16.66 (−26.4%), sim34.11→23.94, >50 ticks9→3, minFrames41=41; BA tick42.06/72.22→38.94/69.22, perception22.46→17.93 (−20.2%), sim30.59→27.26, >50 ticks3=3, min39=39. 64 wire AB30.835→33.079KB/s, BA32.837→32.838; no improvement in delivered frame counts. 4 AB p95 2.45→2.34 and1.28→1.69, minFrames201=201, within budget. Real 120 initial infected, one vehicle, rain/two fires, armed and delta/resync0. Benefit reproducible in perception and both tick orders; huge AB magnitude affected by hearing/startup variance, BA conservative. p95≤35ms not met at64; Q0.2 still PARTIAL, no 12-car or Wispbyte acceptance.

**Q0.2/Q2.6 correctness — acoustic Section candidate, not an optimization.** Isolated reproduction using actual Vaduz OSM build 1056616220 and fixed day/no rain: independently prepared v4 sound cost16.572/loss0, v3 cost20.231/loss7/partition4. The same v4 evaluated *after v3 on shared Plan* incorrectly returned v3 path because sound geometry Section cache was keyed only by Plan. Candidate keys cache by Scene→Plan, preserving door/shutter state and all route/AI behaviour. Local diagnostic with exact fixed-day condition branch verified original bug and after change both orderings v3→v4, v4→v3 match independent preparations. No change to acoustics/A*/CPU yet, no claim of performance benefit. CI build, focused formal actual buildScene/district propagation regression + existing routes/stairs, actual Chromium two doors+staircase pending. After acceptance, separately measure exact `SpatialIndex.some`/early radius candidate for hearing spikes.
