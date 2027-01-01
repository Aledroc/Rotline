# Матрица требований

GEO · Краснодар доступен без внешнего запроса. Для уже созданных миров приоритет у закреплённых данных. База ODbL доступна в источниках.

GEO · В ранее неиграбельном лесу сохранены маски и дорога OSM. Четыре постройки сценария проходят проверку маршрутов, стоянки, старта и пересечений.

GDD-15 · Мышь и клавиатура используют общий список разрешённых точек. При переходе между зданиями камера показывает выбранный вход.

GDD-15 · Правка текста сбрасывает временный выбор, сохранённый район остаётся до подтверждения.

GEO · Неверный ID отклоняется. Предпросмотр Вадуца сохраняет прежний выбор до подтверждения.

GEO / GDD-15 · Ошибочный ответ не открывает вход, повтор сохраняет координаты, контур дома выбирается после успешной загрузки.

GEO · Переход вода → берег и временный отказ воспроизведены с помеченным тестовым Overpass. Вход в реальный снимок Вадуца, две сессии, повторная загрузка прошли.

GEO-07 · Один доступный с двух входов запас по ID плана и одна выдача. В комнате у действия мебели приоритет. Q2.6 · В центральном стыке простенок 40 см, чистая ширина каждого стекла от 45 см. Наружные контуры и ID не меняются.

Вылазка · Запасы задания подписаны как обыск, расход и награды не менялись. Уточнена причина запрета повторной стабилизации. Условия спасения прежние.

GEO · Проверена загрузка нового снимка с настоящего Overpass и вход с тем же идентификатором района. Наличие пригодных контуров и доступность внешнего провайдера зависят от места и сети.

Сохранения · Только Windows EPERM, до четырёх повторов rename без удаления предыдущего мира. Формат прежний. Постоянная ошибка передаётся вызывающему коду.

GDD-15 / Q2.12 · PARTIAL. Клавиатурный вход по коду, возврат к созданию группы после выхода, навигация Tab и Shift+Tab между иконками и открытие Enter подтверждены автоматикой Chromium. Человеческая приёмка открыта.

[Поправка № 1](GDD_AMENDMENT_01.md) от 29.12.2026 утверждает пункты 01–10 и 12–16. Пункт 11 отложен. При расхождениях с предложениями сохраняйте реализованное поведение v11 (834d88e). Не расширяйте расчёт массы, объёма предметов и вместимости сумок, не добавляйте карманы CDDA. Существующие ограничения, перегруз, обмен и доступ к старым вещам сохраняются. Одобрение требований не меняет статусы реализации и тестирования. **Поправка владельца 31.12.2026:** фиксированный лимит 4 игроков отменён. Четыре остаются базовым сценарием измерения; вместимость определяется ресурсами, опциональным конфигом хоста и подтверждённым бюджетом. Не обещать безграничную производительность (R01.1, R16.1, R21.5).

Редакция 1.0, [полный оригинал](../../AfterSignal_Prompt.md). Норма каждой строки включает все пункты и числа указанного диапазона. Для таблиц подчинённый ID образуется из ID строки и ключа первой колонки, для операций каталога из стабильного id JSON. Например, R24.2/drink_01, R14.2/Хромая колонна. Связанные критерии главы 23 вынесены ниже. Эти критерии не заменяют главы.

TODO означает отсутствие работающего результата, IN_PROGRESS активную работу, PARTIAL частичное покрытие, IMPLEMENTED интеграцию до подтверждения, VERIFIED подтверждение в данном объёме, BLOCKED внешнюю зависимость. В колонке зависимости указана поставка GDD, обеспечивающая требование. Её предпосылки перечислены в [ROADMAP](ROADMAP.md). Пути от aftersignal. «—» в последней колонке означает отсутствие подтверждения. Сценарии с людьми описаны в [TESTING](TESTING.md).

| ID | Строки | Поставка | Статус | Требование и условие зачёта | Модуль | Проверка и наблюдение |
|---|---|---|---|---|---|---|
| R01.1 | 19–38 | 02,13,14 | PARTIAL | Мир 2048 м, проекция, без фиксированного лимита (4 baseline), сутки 60 мин, потери и пауза | client.ts, district-view.ts, sim.ts, server.ts | Четыре ракурса, 2 048 м, два и четыре подключения, перезаход на втором этаже. Закрытый доступ и расширение впереди. Q0.2a: 16 живых профилей/уникальные спавны/reconnect; 32/64 нагрузка измеряется, фиксированный лимит снят. Q0.3b/c/d реальные плавные кадры и 120 мс задержка. CI52881709638,52906868102. |
| R01.2 | 39–54 | 03–11 | PARTIAL | Все семь шагов вылазки, альтернативы и сохранённые последствия | sim.ts, campaign.ts, worldgen/training.ts, interiors/ | route.mjs и expedition.test.ts. Путь до эфира на четырёх планах. Тележка пока только габарит и сервисная точка. |
| R01.3 | 55–58 | 15 | BLOCKED | Четверо из пяти справляются без подсказок | client.ts | TESTING, нужны люди |
| R02.1 | 59–76 | 11 | PARTIAL | Узлы с реальными ресурсами, отказы по дням, два пункта, рейс и последствия | campaign.ts | QUEST-02. Упрощённые флаги служб |
| R02.2 | 77–80 | 13 | PARTIAL | Три режима и журнал настраиваемых правил | survival/rules.ts, server.ts | test:health, health-network.test.ts. Выбор режима и заражения, согласование до входа. Прочие свойства и права впереди. |
| R02.3 | 81–84 | 02,10,11 | PARTIAL | Замены воды, холода, транспорта и медпункта остаются достижимы | campaign.ts | test.ts, доступна ветка нагрева |
| R03.1 | 85–92 | 02 | VERIFIED | Глобус, поиск, карточка, сохранение, режимы заполнения и код | globe.ts, cartography.ts, worldgen/places.ts, directory.ts | browser-test.mjs и district.test.ts. Подсказки рек приблизительные по слою Natural Earth. |
| R03.2 | 93–102 | 02 | PARTIAL | Старт по типу места, океан, полюса, отдельное сохранение до импорта | earth.ts, worldgen/terrain.ts, scenario.ts, sim.ts | GEO-06, district.test.ts. Профиль выбирается вручную. Полярное утепление пока предметами, тепловой баланс впереди. |
| R03.3 | 103–112 | 02,13 | PARTIAL | Семь стадий PBF, WGS84, маски, индексы, скрытые данные | tools/import-geography.mjs, worldgen/osm.ts, geo.ts, pack.ts | Пройден импорт двух районов, байтовое повторение GEO_VERIFY. Выделение закрытого содержимого на сервере предстоит. |
| R03.4 | 113–118 | 02,13 | PARTIAL | Кольца 5/9, объединение, упреждение, остановка, расширение и экспедиции | worldgen/spatial.ts, sync.ts, sim.ts, server.ts | GEO-07. Нет живого расширения за границы пакета и межрегиональной экспедиции. |
| R04.1 | 119–126 | 02 | PARTIAL | Версии, независимые потоки случайности, один владелец, ссылки всех ячеек | worldgen/spatial.ts, solids.ts, doors.ts | GEO-07, GEN-02. Независимое закрытое семя для вещей в GDD-04. |
| R04.2 | 127–143 | 02 | PARTIAL | Все случаи отсечения, отверстий, высот и свободных участков | worldgen/solids.ts, terrain.ts, roads.ts, doors.ts | GEO-01…06 и test:seeds. Рядовые дома на общей резервируемой полосе ещё не генерируются. |
| R04.3 | 144–164 | 02,03 | VERIFIED | До публикации проверить точные пересечения, входы, ключи, габариты, диагностику | worldgen/generate.ts, scene.ts, route.ts, interiors/layout.ts, navigation.ts | GEN-01…03, два режима каждого снимка, test:seeds, debug:regions и debug:interiors. Всё повторно сверяется после упаковки. |
| R05.1 | 165–174 | 02 | VERIFIED | POI, уровни, кампусы, арендаторы, уверенность, исключение неразмещённых | worldgen/roles.ts, doors.ts, interiors/rooms.ts, furniture.ts, tools/plan-interiors.mjs | GEO-03, GEO-04, два арендатора у своих входов. В тесном магазине служба информации пользуется кассой. Отдельная несовместимая секция остаётся в отчёте. |
| R05.2 | 175–185 | 03 | VERIFIED | Метрика стен, связь комнат, проёмы, площадки, восьмикратная попытка и запасной план | interiors/design.ts, rooms.ts, furniture.ts, layout.ts, navigation.ts | interiors.test.ts, test:seeds. Проверены габариты, независимые пути без питания, лестницы, неправильный ключ, шум, упрощения и контроль отказа на реальном плане. |
| R05.3 | 186–203 | 03 | VERIFIED | Больница 36 × 18, девять зон, два пути, лестницы и компактная версия | worldgen/training.ts, interiors/rooms.ts, furniture.ts, map.ts | Два выхода, девять зон, две шахты, 3 койки в палате. Контроль компактного корпуса, доступ к узлам, переход 1 → 2 → вход → 1 в Chromium. |
| R05.4 | 204–209 | 03,04 | PARTIAL | Участок, секция по размеру, ключ текущей смены, шумная альтернатива | interiors/presets.ts, furniture.ts, actions.ts, supplies.ts | 6 990 и 2 460 защищённых шкафов на 10 000 пресетов каждого размера. Ключ текущего замка и длительное открытие. Персональный бывший дежурный и подбор боеприпасов впереди. |
| R05.5 | 210–238 | 03,04 | PARTIAL | Пространство, находки и локальная история всех 24 ролей | interiors/buildings.json, presets.ts, furniture.ts, actions.ts | Есть 36 ролей, вложенные комнаты и локальные свидетельства. Нужна полная привязка групп предметов и событий к состояниям здания. |
| R06.1 | 239–258 | 03,04 | PARTIAL | Контекст, секции, очередь и действия каждого класса объектов с видимым изменением | inventory/access.ts, commands.ts, interiors/actions.ts | test:inventory, test:interiors, очередь и разбор. Остались классы объектов главы 10 и 12. Q1.3 точный контекст E с серверной ревизией; Q2.3a физические секции лута и 7 профилей, 3 реальных клиента CI52901571061. |
| R06.2 | 259–281 | 04 | IMPLEMENTED | Профили, истории, гарантии, совместимость и единственная материализация | inventory/profiles.ts, interiors/supplies.ts | LOOT-01…02, 10 таблиц, 240 секций, независимое семя, гарантия обучения. Сезоны пока по местности. Q2.3a физический конечный пакет, одна выдача, точные вложенные ID и рестарт, CI52901571061. |
| R06.3 | 282–299 | 04 | PARTIAL | Экземпляр, вес, объём, руки, ёмкости, жидкости и состояния | inventory/ledger.ts, actors.ts, commands.ts, climate.ts | LOOT-03, 5000 операций, заряд, тара, очередь, открытый кейс и возврат предметов. Остался совместный перенос. |
| R06.4 | 300–303 | 04,11 | PARTIAL | Источник восполнения, цена с однократным округлением, общий запас и выкуп | inventory/market.ts, field.ts | tests/inventory.test.ts, обмен, общий запас, цена, выкуп. Дождь и огород в 10, 12. |
| R07.1 | 304–309 | 05 | IMPLEMENTED | Выбор внешности и сборки, предпросмотр, бонусы, воспроизводимый код | characters/creation.ts, editor.ts, rig.ts, portrait.ts | test:characters, test:hero, 2500 сборок, код R1, предпросмотр, правая и левая рука, смена одежды. Проверка полного набора слоёв в R18.2. |
| R07.2 | 310–328 | 05 | IMPLEMENTED | Все профессии, совместимость черт и бюджет сборки | characters/catalog.ts, growth.ts, expertise.ts, defence.ts, survival/conditions.ts | 12 профессий, черты, бюджет, 2500 сборок, tests/characters.test.ts, professions.test.ts, survival.test.ts. |
| R07.3 | 329–355 | 05 | PARTIAL | 18 навыков, опыт, наставник, повторы, пороги и выбор улучшений | characters/growth.ts, journal.ts, motion.ts, work.ts | tests/characters-network.test.ts, test:characters, практика, наставник, цена каждого уровня, бонусы. Некоторые пороги ждут машин, производства и переговоров. Q2.4a пять культур, реальный навык/наставник/семена, 2 Chromium профиля, CI52902924528. |
| R08.1 | 356–374 | 06 | PARTIAL | Восемь показателей, прогноз воды, покой, работа, сон | survival/conditions.ts, sim.ts, survival/summary.ts | tests/survival.test.ts, test:week. Расход воды на группу, еда, сон, холод, дождь, мораль, помехи и отдых. Остаются прицел и климат. Q2.7a реальные общие погодные фронты, осадки/укрытие и повторная загрузка, CI52905151870; Q2.11b real E cot sleep/T wake; Q2.5b actual wearable warmth/rain/wind ratings, cold gain comparison and restoration. |
| R08.2 | 375–388 | 06 | IMPLEMENTED | 12 независимых зон, броня по одежде, функциональность, травмы и лечение | survival/trauma.ts, inventory/care.ts, survival/panel.ts | tests/survival.test.ts и interiors.test.ts, test:health. Расчёт с перекрытием, местные травмы, стекло, огонь, повязки, поддержка конечности, реальная помощь через H. Q2.5a приватная H помощь/отказ/прерывание новым повреждением и точный один расходник, CI52903832490. |
| R08.3 | 389–393 | 06 | PARTIAL | Раздельные осложнения и синдром, однократная проверка, режим и сроки | survival/trauma.ts, aid.ts, lifecycle.ts, rules.ts, infected/grapple.ts | Сроки, расходник, приёмник, повторная загрузка, скрытая фаза и обращение. Проверка проникновения укуса и режимов передачи в tests/infected-grapple.test.ts. Q2.9a испорченная холодовая партия ведёт к конечному физическому медпункту, а не бесплатной кнопке, CI52909385382. |
| R08.4 | 394–399 | 06 | IMPLEMENTED | Падение, помощь, спасение, новый герой, тело, обращение, знания и дневник | survival/lifecycle.ts, aid.ts, characters/growth.ts, editor.ts | tests/rescue.test.ts, health-network.test.ts, test:health. Два помощника, обрыв, перезапуск, 4 безопасных входа в каждом из 4 миров, дневник и выдача один раз. |
| R09.1 | 400–418 | 07 | PARTIAL | Шесть состояний тела, роли по месту, карманы и реальные ключи | infected/forms.ts, infected/origin.ts, infected/population.ts | Проверены состояния и личные вещи стартовых и новых обитателей, резерв и сохранение ключа. Остались окончательные анимации и полный охват контекстов зданий. Q1.1 шесть оригинальных форм ×8 направлений, реальные визуальные и функциональные проверки, CI52889523172; Q1.1b 120 сохранённых исходных тел, CI52896520785. |
| R09.2 | 419–426 | 07 | PARTIAL | Цикл поиска, два луча, накопление, обход препятствий и стоимость звука | infected/perception.ts, search.ts, alert.ts, navigation.ts, barrier.ts, sound-route.ts, stairs.ts, sound/propagation.ts | Проверены поиск, несколько слышимых дверей, лестница, повторное обнаружение, групповая тревога и рестарт. Ограниченный кэш расстояний проверен; стоимость, последний проём и прежняя часть маршрута совпали с e858783 на 960 случаях. В v18 проверен переход после лестницы к следующим проёмам, в том числе для выгруженного тела. Полный учёт укрытий и нагрузочные пики остаются открытыми. Q2.1a реальные два одноэтажных проёма и наследуемый слух; CPU8 точный видимость-кэш, dense64 perception29.03→22.67ms, CI52907647314. |
| R09.3 | 427–434 | 07 | PARTIAL | Контакт в окне, захваты, укус, конечности, переход на ползание | sim.ts, infected/grapple.ts, body.ts, aim.ts, characters/defence.ts | AI-02, tests/infected-grapple.test.ts, infected-body.test.ts, infected-body-network.test.ts, test:grapple, test:infected-body. Полная серверная реконструкция попаданий и окончательные анимации остаются в 08 и 14. |
| R09.4 | 435–440 | 07 | PARTIAL | Резерв популяции, группы, миграция, постоянство и давление | infected/origin.ts, infected/population.ts, tests/infected-population-sound.test.ts, tests/infected-pressure-network.test.ts | Проверены сохранение тел и вещей, независимое движение и переход через открытый проём и лестницу вне экрана. Новые группы хранят отдельные позиции и слуховые цели; в рабочем v20 проверяются открытые проёмы и лестницы в межэтажной цепочке. Одиночные одноэтажные проёмы и взлом вне экрана остаются ограничениями. Q2.1a два одноэтажных проёма, дальние pending/dormant и сохранение точного перехода CI52898514923; остаток взлома вне экрана открыт. |
| R10.1 | 441–450 | 08 | PARTIAL | Направление корпуса и ствола, препятствия, конус, отдача | combat/accuracy.ts, sim.ts, client.ts, server.ts | ПКМ, конус, формула и серверное отклонение: tests/combat-accuracy*.test.ts, tools/test-combat-accuracy.mjs. Прицельный поворот по тикам, два индикатора и блокировка дула: tests/combat-turning*.test.ts, tools/test-combat-turning.mjs. Поза дула, быстрый выстрел и баланс открыты. Решения 025–026. |
| R10.2 | 451–473 | 08 | PARTIAL | Все дальние модели, лучи и снаряды, пробитие, совместимость, союзники | sim.ts, combat/raycast.ts, combat/projectiles.ts, server.ts, reload.ts, inventory/loadout.ts | Порядок контактов, союзник, непрозрачная преграда и разбиваемое стекло с 75% урона: tests/combat-glass*.test.ts и tools/test-combat-glass.mjs. Пустой спуск и предел заряда десяти моделей: tests/combat-ammo*.test.ts; содержимое и смена C12/C24/L20: tests/combat-magazine-*.test.ts, tests/combat-long-magazines*.test.ts и сценарии Chromium. Обойма R5 и одиночные патроны «Егеря»: tests/combat-rifle-clip*.test.ts, tools/test-combat-rifle-clip.mjs. Ручное досылание «Ливня» и «Егеря»: tests/combat-manual-cycle*.test.ts, tools/test-combat-manual-cycle.mjs. Луч начинается у персонажа, высота и силуэты приближены; десять лучей дроби с динамическим разбросом: tests/combat-pellets*.test.ts. Отдельный полёт стрелы и болта, мебель и проверка отрезка: tests/combat-projectiles*.test.ts. Часть стрел становится физическими предметами: tests/combat-arrow-recovery*.test.ts. Прерываемая зарядка внутренних магазинов, выбор источника и смена заряженных C24/L20 через отдельную ячейку руки добавлены, но по просьбе пользователя не проверены. Вертикальная траектория, баланс и полные фазы перезарядки остаются открытыми. Решения 021–025, 028–040. |
| R10.3 | 474–492 | 08 | PARTIAL | Все модели ближнего боя, активная дуга, силы, толчок | combat/melee.ts, characters/defence.ts | 12 предметов: замах, два активных тика, длина, стоимость сил, возврат, преграда, однократное попадание и вторая цель для широких предметов. tests/combat-melee*.test.ts, tools/test-combat-melee.mjs. Дуга и силуэты пока приближены, анимация предварительная; решение 020. |
| R10.4 | 493–498 | 08 | PARTIAL | Износ, задержки, ремонт, дуга броска, приманка, дым и свет | sim.ts, combat/weapon-condition.ts, combat/melee.ts | Огнестрельное теряет 0,12 за выстрел, задержка устраняется через R; ближнее оружие теряет 0,8 за попадание и 1,6 за стену. tests/combat-condition*.test.ts, tests/combat-melee*.test.ts. Предел прочности, очистка и совместный ремонт: tests/item-maintenance*.test.ts, tools/test-item-maintenance.mjs. Баланс и специальные средства не завершены. Решение 027. |
| R11.1 | 499–518 | 09 | PARTIAL | Девять классов, места, груз, путь, роли и смена мест | sim.ts | 12/12 native distinct independently drivable bodies, physical per-ID cargo, defined seats and exact driver authority; original van driver+2 passengers with seat switching/exit/restart. CI53049528410. Exact GDD roster capacity, bicycles, role passengers and seat switching on all classes still partial. |
| R11.2 | 519–545 | 09 | PARTIAL | Генерация, 16 групп узлов, диагностика, заряд и пуск | worldgen/van-*.ts, worldgen/road-*.ts, inventory/*-service.ts | Actual battery/starter/belt, separate tyres, brake kits, radiator/coolant, oil/filter, engine/body repair, private mechanic workshop, side/front/rear panes, locks/keys/doors and all22 road lamps verified CI53087095887; all24 physical headlamps across12 models verified CI53088598372. Physical plugs/pump all12, actual no-start/stall/service/compact V and restart verified CI53090706650. Exact GDD starter4, explicit failed2, alternator6 per quarter and lamps4 verified CI53091509216, actual 80→78/40→36/78→74. Fan/filter candidate; fuel line, muffler, chassis, towing and remaining diagnostics open. |
| R11.3 | 546–555 | 09 | PARTIAL | Скорости, сцепление, вращаемый кузов, тормоза и локальные удары | sim.ts | 12 native bodies, per-kind handling, actual swept hull and independent body/radiator impacts, real wheel wear/flat, brakes, steering and signed reverse, ground traces. Actual Q0.4 12 models on sockets CI53051308391, capacity partial. Full traction/weight/impact occupant damage remains. |
| R11.4 | 556–563 | 09 | PARTIAL | Топливо, поэтапный ремонт, помощник, сохранение и буксировка | sim.ts, worldgen/van-resources.ts | Actual per-ID fuel, charge, finite physical replacement/fluids/body repairs and cargo/seat/pose restart, original van and 11 road bodies. Physical towing, helpers and remaining component diagnostics open. |
| R12.1 | 564–571 | 10 | TODO | Любой дом, лагерь, выходы, права, основная база и посты | sim.ts | — |
| R12.2 | 572–594 | 10 | PARTIAL | Двенадцать типов объектов, граф мощности, лимиты и обслуживание | sim.ts | BASE-01, фиксированный контур Q2.8a физическая установка генератора, топливо/нагрузка/обслуживание/сохранение и 2 Chromium профиля, CI52908820326. |
| R12.3 | 595–602 | 10 | PARTIAL | Сроки и тепловая история, огород, уборка, пауза | sim.ts | Q2.4a пять культур, семена, навыки и сохранение CI52902924528; Q2.7a погода/shelter CI52905151870. Остальные циклы открыты. |
| R12.4 | 603–608 | 10 | TODO | Внимание, реальные группы и фронты повреждений вне экрана | sim.ts | — |
| R13.1 | 609–626 | 10 | PARTIAL | Двенадцать рецептов, резервы, фазы, отмена и результат | inventory/craft.ts, inventory/recipes.ts | Q2.3b + Q2.3c 4/12 real recipes plus existing boiling; physical materials, actual water/meal/receiver, cancel/restart and no edible salvage; remaining recipes open |
| R13.2 | 627–631 | 10 | TODO | Проекция, опора, выход, конфликт установки и разбор без дубликатов | client.ts, sim.ts | — |
| R13.3 | 632–633 | 10 | TODO | Пожар 0,5 м, ветер, дым, тушение, последствия для заданий | sim.ts | — |
| R14.1 | 634–645 | 11 | PARTIAL | Факты, достижимость, рейтинг, лимиты, сроки, альтернативы и награды | campaign.ts | QUEST-01 и QUEST-02, один рейс Q2.9a реальная развилка испорченного холодового груза и служба помощи CI52909385382. |
| R14.2 | 646–668 | 11 | PARTIAL | Все 18 историй меняют состояние реальных мест и людей | campaign.ts | Доступны части двух цепочек Q2.9a видимый фельдшер Лампа, конечные реальные вода/повязки, общий одноразовый запуск и исчерпание/пополнение CI52909385382. |
| R14.3 | 669–674 | 11 | TODO | V17 и G4, шесть коробок, улучшение выплаты только разницей | campaign.ts | — |
| R14.4 | 675–682 | 11 | PARTIAL | Память жителей, три поселения, пороги доверия, работа, сопровождение | campaign.ts | Q2.9a один постоянный видимый NPC службы, фактические ответы/перемещение пункта при утрате коек, ограниченная память; Q2.9b persistent workshop resident with schedule, physical routes, doors, dialogue and shared state, actual two Chromium+restart; full population/needs/trust open. |
| R15.1 | 683–701 | 12 | PARTIAL | Астрономия, климат, восемь местностей, фронты, переходы и крыши | survival/conditions.ts, inventory/climate.ts | tests/survival.test.ts. Ограниченная температура и дождь, сушка под крышей. Астрономия и климат в 12. Q2.7a deterministic shared seed/time fronts, 2 actual Chromium, реальные дождь/снег/влажность и укрытие, restart, CI52905151870. |
| R15.2 | 702–709 | 12 | PARTIAL | Дальность и память, фонарь, фары, тени и локальное скрытие перекрытий | district-view.ts, interiors/render.ts, sim.ts | Крыша, ближние стены, закрытые помещения, лучи и перекрытия. Нет памяти местности и динамического освещения. |
| R16.1 | 710–716 | 13 | PARTIAL | Приглашение, срок, очередь, безопасный вход и возврат | server.ts | network.mjs, лимит и возврат Q0.2a без фиксированного лимита; Q2.10a native WS lease, безопасный same-document повторный вход, ручной выход/cancel, CI52911411107. Q2.10b proof for new HTTPS/local browser profiles, protected UUID, actual restart, legacy migration off; invitations/roles/account recovery open. |
| R16.2 | 717–729 | 13 | TODO | Проверка матрицы прав, выход, опечатанные вещи и смена координатора | server.ts | — |
| R16.3 | 730–737 | 13 | PARTIAL | Согласие на перенос, обмен, ремонт, помощь, метки, чат и сон | sim.ts, server.ts, survival/aid.ts | trade.mjs и health-network.test.ts. Помощь, метка и сон с ускорением. Остались общий груз, права и связь. |
| R17.1 | 738–762 | 15 | PARTIAL | HUD, все привязки и режимы, переназначение, потеря фокуса | client.ts, index.html, survival/panel.ts | browser-test.mjs, test:health, выбор зон, клавиши и скрытие крови, ещё не все функции клавиш Q0.3a/b/c/d heartbeat100ms/watchdog250ms, подтверждённая интерполяция и узкое предсказание под бюджетом, реальный 120ms outbound, CI52906868102. Q2.12a compact accessible F1; Q2.12c 12 remappable physical keys, separate profile and reset, actual real interaction/H/I/J/M and screen sizes; secondary keys/controller still open. |
| R17.2 | 763–768 | 15 | PARTIAL | Две панели инвентаря, история карты, база, машина | client.ts, cartography.ts, interiors/map.ts, inventory/panel.ts | test:inventory, test:interiors, рюкзак и поиск, план этажа, маршрут. Остались панели базы и машины. |
| R17.3 | 769–772 | 15 | PARTIAL | Обучение и справка, варианты ввода, доступность, масштаб и разрешения | client.ts, index.html | Q2.12a compact native control help actual 1280×720 and 800×600 F2; Q2.12b actual five-step local onboarding, Q2.12c 12 physical remaps and dynamic hints, actual narrow profile; complete secondary/controller remains. |
| R18.1 | 773–793 | 14 | PARTIAL | Изометрия, палитра и материалы, обжитой район | client.ts, art.mjs | Визуальный просмотр исходной сцены Q2.6a роль-специфичные крыши/фасады/реальные подходы, реальные 3 вида CI52904527346; Q1.2 оригинальная модель фургона; Q2.8b installed generator projected machine and off-road placement; Q2.11b native role-specific furnishings; Q2.6b bounded native regional vegetation; Q2.6c 69 floors 113→0 conflicts, exact room/fixture/door fingerprint; Q2.11f shared wall cut plane and preserved window sill/lintel, actual 4 camera directions. |
| R18.2 | 794–814 | 14 | PARTIAL | Слои SVG каждого семейства, стилистика и ракурсы | assets/svg/items, assets/svg/hero, characters/shapes.ts, rig.ts | test:items и test:hero, предметы и герой. Остальные семейства ещё в работе. Q1.1 48 исходных ракурсов заражённых; Q1.2 32 ракурса фургона, Q1.1b сохраняет форму/раны на телах. CI52899720761,52896520785. |
| R18.3 | 815–822 | 14 | PARTIAL | Санитарная проверка, геометрия, привязки, атласы, контрольная сцена | assets.mjs, tools/item-sheets.mjs, tools/check-items.mjs | Реестр и растеризация 764 рисунков, непустые уникальные кадры. Боевые привязки ещё в работе. |
| R19.1 | 823–851 | 14 | PARTIAL | Время событий, опоры, смешивание, все клипы | client.ts, reload.ts, characters/rig.ts, motion.ts, defence.ts | COM-03, тест шага, контакта на 200 мс, смены поз. Ползание героя. Остались боевые и предметные клипы. Q0.3b локальная и удалённая визуальная интерполяция, actual intermediate paints; Q1.1 original movement/crawl and corpse persistence. Остальные клипы открыты. |
| R19.2 | 852–872 | 14 | TODO | Таймлайн выстрела, общая поза, обратная кинематика и отличия моделей | client.ts | — |
| R19.3 | 873–886 | 08,14 | PARTIAL | Фазы смены магазина, руки и размещение вещей при отмене | reload.ts | COM-03, численный баланс |
| R19.4 | 887–890 | 14 | TODO | 144 позы и переходы на разных частотах с сетевой задержкой | client.ts | — |
| R20.1 | 891–911 | 14 | PARTIAL | Десять групп оригинальных вариаций с источником | sound/contact.ts, characters/portrait.ts | tests/contact.test.ts, 13 вариантов материала и действия по 6 импульсов, 4 синтезированных тембра. Q2.11a original 9 regional/weather ambient textures and bounded local sources; остальные группы в 14. |
| R20.2 | 912–919 | 14 | PARTIAL | Мастера и Opus, микшер, пространственный звук и контрольная запись | sound/events.ts, sound/contact.ts, client.ts | tests/contact.test.ts, события одного тика, повторный кадр, перезапуск, стереопанорама. Q2.11a actual ambient analyser; Q2.11d native UI feedback/receipt, actual digital signal and local mute; full SND-01, mixer, masters and reference recording remain. |
| R21.1 | 920–937 | 13,14 | PARTIAL | Разделение модулей, PixiJS, HTML, единая симуляция | server.ts, sim.ts, client.ts | build, Canvas и Matrix |
| R21.2 | 938–956 | 13 | PARTIAL | Порядок событий, идемпотентность, ревизии и история выстрела | server.ts | LOOT-02, SAVE-01 для одной операции RFC6902 MIT delta, exact state and resync/legacy fallback, CI52884241680, реальный ledger и private own fields. |
| R21.3 | 957–964 | 13 | PARTIAL | Частоты, предсказание, очередь, нейтральный ввод, разрыв и восстановление | server.ts | network.mjs, 20 Гц и перезаход Q0.3a/d exact input and responsive preview, Q2.10a actual recovery, safe no replay and bounded native lease, CI52911411107; Q0.2 experimental parsed frame flow, exact bounded chain, opt-in only CI52914791601. |
| R21.4 | 965–983 | 13 | PARTIAL | Десять сущностей, транзакции, три снимка, экспорт и миграция | server.ts, persistence.ts, inventory/state.ts, survival/lifecycle.ts | Миграции до v17, повторная загрузка, сохранение имущества, состояния, правил и журнала. Резервные снимки и экспорт в 13. Async checkpoint обычного состояния без ослабления critical WAL/fsync, generation barrier/restart CI52884903032; Q2.10a сохранение при обрыве. |
| R21.5 | 984–1002 | 13,15 | PARTIAL | Шесть бюджетов, нагрузка, отказоустойчивость, приватность и доступ | tools/benchmark.mjs, browser-test.mjs | Обычные сцены с четырьмя персонажами и кадры двух окон. Стресс-сценарий, WebGL и полный приватный доступ ещё впереди; Q2.10b native protected new profiles with no public digest, legacy explicitly unprotected. Парные 4/16/32/64, RFC6902 delta, CPU2/3/5/6/8 exact, dense64 tick53.26→41.57ms CI52907647314; ещё вне full budget, no Wispbyte host FPS claim; 72 clients/3 realms Q0.4a diagnostic, Q0.2 opt-in ACK p95 6154.92→532.31ms (co-located) with mixed server tick/CPU, CI52914791601. |
| R22.1 | 1003–1031 | 02,14 | PARTIAL | Происхождение данных и условия каждого применённого компонента | LICENSES.md, geo/manifest.json, tools/package-data.mjs | Проверка контрольных сумм и клиентских уведомлений. Итоговый аудит лицензий ожидается. |
| R22.2 | 1032–1039 | 14,15 | PARTIAL | Отдельный геослой, разрешения, атрибуция, публикация уведомлений и отчётов | assets.mjs, tools/package-data.mjs, index.html | LIC-01, экран авторов, манифест и отчёт. Внешние художественные ассеты не включались. |
| R23.1 | 1040–1057 | 15 | PARTIAL | Этапы 0–8 по отдельным условиям перехода | AUDIT.md | audit.mjs проверяет состав, статусы этапов в AUDIT |
| R23.2 | 1058–1098 | 15 | PARTIAL | 36 проверок, каждая с собственным ID ниже | AUDIT.md | audit.mjs сверяет формулировки |
| R23.3 | 1099–1104 | 15 | PARTIAL | 40 вещей, встроенные объекты, чистый запуск, тестовый мир, видео и отчёт | README.md, tools/test-world.mjs, browser-test.mjs | Проверены создание, запуск и очистка выделенного тестового мира. Видео и встроенные объекты впереди. |
| R24.1 | 1105–1153 | 04,14 | PARTIAL | 40 точных параметров, на каждую запись два SVG, звук и действие | inventory/catalog.ts, assets/svg/items, inventory/use.ts | Автопроверка данных, изменений и рисунков. Пока общий звук действия. |
| R24.2 | 1154–1269 | 04,14 | IMPLEMENTED | 28 групп, 382 стабильных ID с применением и проверкой | inventory/catalog.ts, inventory/use.ts, inventory/balance.json | tests/catalog.test.ts, 382 позиции, 85 действий. Подробные смежные системы в работе. Q2.8a актуальные предусловия каталога: все 382 позиции, 85 действий, CI52908820326. |
| R24.3 | 1270–1287 | 03,04,09 | PARTIAL | Гарантии пяти мест и пять профилей, заряд, топливо, тележка и рюкзаки | inventory/state.ts, interiors/supplies.ts, inventory/profiles.ts | tests/economy.test.ts, физический запас и гарантии пути. Системы машины в 09. |
| R24.4 | 1288–1483 | 04 | IMPLEMENTED | Импорт, все единицы и ссылки, стабильное определение экземпляра | inventory/schema.ts, import.mjs, inventory/model.ts | Сверка с JSON, параметры, дерево экземпляров и валидация при загрузке. |
| R24.5 | 1484–1486 | 15 | BLOCKED | Новая группа, первая ночь и смена места | README.md | TESTING, нужны люди |

## Критерии главы 23

Точный сценарий, границы подтверждения и ожидаемый результат для каждого кода — в [таблице регрессий](../AUDIT.md#регрессии). Статус одной строки не переносится на главу.

| Критерий | Требование | Статус | Реализация и проверка |
|---|---|---|---|
| GEO-01 | R04.2 | VERIFIED | worldgen/solids.ts, tests/geometry.test.ts, test.ts |
| GEO-02 | R04.2 | VERIFIED | worldgen/shape.ts, district-view.ts, geometry.test.ts, district.test.ts |
| GEO-03 | R05.1 | VERIFIED | worldgen/roles.ts, tests/geometry.test.ts |
| GEO-04 | R05.1 | VERIFIED | tests/geometry.test.ts, interiors.test.ts, tools/test-interiors.mjs |
| GEO-05 | R04.2 | VERIFIED | worldgen/roads.ts, transport.ts, tests/geometry.test.ts, browser-test.mjs |
| GEO-06 | R03.3 | VERIFIED | worldgen/geo.ts, earth.ts, tests/geometry.test.ts, district.test.ts |
| GEO-07 | R04.1 | VERIFIED | worldgen/sync.ts, tests/district.test.ts, geo-network.test.ts |
| GEN-01 | R04.3 | VERIFIED | tools/validate-seeds.mjs, plan-interiors.mjs, tests/expedition.test.ts, interiors.test.ts |
| GEN-02 | R04.1 | VERIFIED | worldgen/spatial.ts, tests/geometry.test.ts, district.test.ts |
| GEN-03 | R04.3 | VERIFIED | worldgen/roads.ts, generate.ts, tests/geometry.test.ts |
| LOOT-01 | R06.2 | VERIFIED | inventory/profiles.ts, tests/economy.test.ts, test.ts |
| LOOT-02 | R06.1 | VERIFIED | server.ts, tests/inventory-network.test.ts, tools/test-inventory.mjs |
| LOOT-03 | R06.3 | VERIFIED | inventory/ledger.ts, tests/ledger.test.ts, test:inventory |
| AI-01 | R09.2 | VERIFIED | tests/infected-barrier.test.ts, propagation.test.ts. Новый выстрел после открытия боковой двери меняет выбранный проём и маршрут заражённого. |
| AI-02 | R09.3 | VERIFIED | sim.ts, test.ts |
| AI-03 | R09.4 | VERIFIED | tests/infected-origin.test.ts, infected-network.test.ts. Преследование через границу, роль, ранение и ключ после перезапуска, сетевой спор за предмет. |
| COM-01 | R10.2 | VERIFIED | sim.ts, test.ts |
| COM-02 | R10.1 | VERIFIED | sim.ts, test.ts |
| COM-03 | R19.3 | VERIFIED | sim.ts, test.ts |
| ART-01 | R19.4 | TODO | — |
| ART-02 | R18.3 | TODO | — |
| SND-01 | R20.2 | PARTIAL | Q2.11a actual WebAudio analyser, regional ambience; complete mix remains |
| CAR-01 | R11.3 | PARTIAL | 12 distinct bodies, native swept movement, tire/brake/body damage, visible steering; full GDD traction/impact and stress capacity remain |
| CAR-02 | R11.4 | PARTIAL | actual per-ID fuel, replacement, fluids, body repair and exact restart; real towing/helpers and complete component service remain |
| CAR-03 | R11.2 | PARTIAL | actual starting/electrical/cooling/oil/brakes/tyres/body/glazing/doors/locks and 24 actual headlamps all12 models verified; physical plugs/pump all12 verified CI53090706650; GDD charge verified CI53091509216; fan/filter candidate; full 16-group component coverage open |
| BASE-01 | R12.2 | VERIFIED | sim.ts, test.ts |
| BASE-02 | R12.3 | PARTIAL | sim.ts, test.ts |
| QUEST-01 | R14.1 | VERIFIED | campaign.ts, tests/inventory.test.ts, test.ts |
| QUEST-02 | R14.1 | VERIFIED | sim.ts, test.ts |
| NET-01 | R21.3 | PARTIAL | server.ts, network.mjs |
| NET-02 | R16.2 | PARTIAL | server.ts, network.mjs |
| SAVE-01 | R21.4 | VERIFIED | server.ts, trade.mjs |
| WEB-01 | R17.1 | PARTIAL | client.ts, проверка ожидается |
| WEB-02 | R21.5 | TODO | — |
| UX-01 | R17.3 | PARTIAL | browser-test.mjs, test:inventory, test:characters, test:health, оставшиеся панели и люди |
| LIC-01 | R22.2 | VERIFIED | assets.mjs |

## Поправка № 1 · пилотные проверки

Источник — [утверждённая поправка](GDD_AMENDMENT_01.md). Каждый пункт включает полный текст его раздела, риски, проверку и условия приёмки. Для 11 проверяется только сохранность действующего поведения. Перенос карманов отложен.

| Пункт | Очередь | Статус | Условие | Код и проверка |
|---|---|---|---|---|
| A01 | В | PARTIAL | Начать кампанию после обустройства базы без сброса | campaign.ts, первый рейс. Свободный старт предстоит |
| A02 | В | TODO | Дома и у фургона доступны разные одиночные маршруты | Требуется проверка места до первого входа |
| A03 | А | PARTIAL | Режущий инструмент из данных работает в двух операциях | inventory/catalog.ts, tests/catalog.test.ts. Нужны общие свойства |
| A04 | А | TODO | Два инструмента, разная цена работы, отказ при потере | Требуются выбор замены и оценка результата |
| A05 | Б | PARTIAL | Обязательные зоны трёх форм здания и совпадение коллизии | interiors/layout.ts, test:seeds, test:interiors. Нужны точные проверки смешанной функции |
| A06 | Б | PARTIAL | Зависимые и независимые находки, пустая секция после входа | interiors/supplies.ts, tests/economy.test.ts. Расширить вложенные группы |
| A07 | Б | TODO | Объезд аварии и сохранение последствий | Нужен сценарий происшествия |
| A08 | Б | PARTIAL | Расходы вне ячейки, один ключ и заряд на интервал | worldgen/sync.ts, inventory/climate.ts. Сравнить два режима обновления |
| A09 | А | PARTIAL | Материалы по стадиям шкафа и стола без повторной выдачи | inventory/access.ts, tests/inventory.test.ts. Пока один этап |
| A10 | А | PARTIAL | Перехват прерванной работы без удвоения | inventory/commands.ts, tests/inventory-network.test.ts. Нужны длительные стадии объекта |
| A11 | v11 | VERIFIED | Сохранены размеры, масса, пороги и доступ v11 | tools/compare-loadout.mjs, 18 миров из 834d88e с передачей и возвратом |
| A12 | В | PARTIAL | Разница знаний по книге и навыку, альтернативный маршрут | inventory/field.ts, characters/work.ts. Нужна отдельная операция по руководству |
| A13 | В | TODO | Сменный отсек фургона, расход энергии и безопасное снятие | Нужна проверка холодильника в движении |
| A14 | В | TODO | Две зоны, реальный перенос, отмена на пути | Нужен маршрут разгрузки с правами и занятыми местами |
| A15 | В | PARTIAL | После отключения два убежища с разными запасами | sim.ts, BASE-01. Открыта проверка второго убежища |
| A16 | В | PARTIAL | Запас поселения и однократное закрытие заявки | campaign.ts, QUEST-01. Нужны резерв до просьбы и новый заказ |


### Уточнение владельца 31.12.2026 · Q0.2a
Фиксированного ограничения 4 игроков в одном мире быть не должно. Четыре — базовая нагрузочная сцена R21.3; вместимость сервера измеряется при 4/16/32/64, далее зависит от ресурсов. Опциональный администраторский лимит разрешён; адаптация спавна, UI, протестированного reconnect и authority обязательна. Состояние Q0.2a: исходный фиксированный лимит снят, тест 16 профилей и диагностика 4/16/32/64 PASS (CI 52881709638), производительность 32/64 превышает норматив и остаётся PARTIAL в Q0.2/Q0.4. Проверена опциональная конфигурация 4 в существующих сетевых тестах.
