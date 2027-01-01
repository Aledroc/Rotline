import {needsWashWater} from './hygiene.ts'
import {isBedBase,isBedAccessory} from './bedding-shape.ts'
import {definition} from './catalog.ts'
import type {Thing} from './model.ts'

export const verbs:Record<string,string>={
 drink:'Выпить 100 мл',cook:'Приготовить порцию',eat:'Съесть',season:'Приправить еду',brew:'Заварить',
 mix:'Развести в воде',bake:'Замесить тесто',openCan:'Открыть и съесть',cookTool:'Подготовить порцию',fill:'Выпить или заправить',
 opener:'Открыть консервы',boil:'Вскипятить воду',dress:'Перевязать',wipe:'Очистить ссадину',patch:'Заклеить',
 splint:'Наложить шину',clean:'Обработать',coolWound:'Охладить ушиб',compress:'Остановить потерю крови',
 pain:'Снизить боль',fever:'Снизить жар',rehydrate:'Восстановить воду',burn:'Обработать ожог',diagnose:'Проверить состояние',
 cleanTool:'Обработать рану',insulate:'Открыть или закрыть',cool:'Уложить в кейс',stabilize:'Стабилизировать',
 wear:'Надеть',equip:'Надеть или взять',deliver:'Уложить в кейс',wash:'Отмыть',dry:'Высушить',wipeTool:'Почистить снаряжение',
 haul:'Катить',repair:'Починить предмет',measure:'Измерить',dismantle:'Разобрать выбранное',brace:'Укрепить вход',
 fasten:'Усилить крепления',glaze:'Застеклить окно',mend:'Залатать',supplyCharge:'Установить питание',
 connect:'Подключить к контуру',wire:'Смонтировать в узле',light:'Переключить свет',receive:'Принять сигнал',
 transmit:'Выйти на связь',record:'Сделать запись',alarm:'Поставить сигнал',time:'Сверить время',install:'Установить в машину',
 service:'Обслужить фургон',tow:'Закрепить трос',refuel:'Заправить',boost:'Подать заряд',shelter:'Развернуть на земле',
 compass:'Определить направление',spot:'Осмотреть окрестности',filter:'Очистить воду',rest:'Отдохнуть',ignite:'Разжечь очаг',
 till:'Подготовить землю',irrigate:'Полить',sow:'Посеять',fertilize:'Внести компост',fish:'Закинуть снасть',
 read:'Прочесть',unlock:'Открыть замок',barter:'Продать',remember:'Рассмотреть',play:'Отвлечься',pry:'Взять рычаг',
 strike:'Взять для боя',shoot:'Взять для стрельбы',chamber:'Зарядить',load:'Вставить магазин',whistle:'Подать свист',
 mark:'Пометить место',smoke:'Поставить дым',throw:'Бросить приманку',flare:'Зажечь сигнал',curtain:'Повесить штору',
 place:'Поставить на пол',coolRoom:'Проветрить',part:'Запчасть для ремесла'
}
export function actionName(v:Thing){
 const d=definition(v.definitionId)
 if(isBedBase(d.id))return 'Разложить постель'
 if(isBedAccessory(d.id))return 'Добавить к постели'
 if(d.id==='camp_01')return 'Развернуть палатку'
 if(d.id==='camp_08')return 'Фильтровать воду'
 if(d.id==='camp_09')return 'Заменить картридж'
 if(v.ration)return 'Съесть порцию набора'
 if(v.preserved==='dried')return 'Съесть сушёную порцию'
 if(d.id==='power_15')return 'Смонтировать генератор снаружи'
 if(d.action==='fill'&&v.fluid?.type==='garage_09')return 'Заправить генератор'
 if(d.id==='ammo_11')return 'Зарядить обоймой'
 if(v.cooked)return 'Съесть приготовленное'
 if(d.action==='insulate')return v.sealed?'Открыть кейс':'Защёлкнуть кейс'
 if(['equip','wear','haul'].includes(d.action)&&v.slot!==v.id)return 'Снять'
 if(d.action==='fill'&&v.fluid?.type.startsWith('garage_'))return verbs.refuel
 if(d.action==='fill'&&v.fluid?.type.startsWith('drink_'))return verbs.drink
 if(d.action==='drink'&&!v.fluid)return 'Набрать воды'
 return verbs[d.action]
}
export const actionMs=(v:Thing)=>v.cooked||v.ration?1250:isBedBase(v.definitionId)?2600:v.definitionId==='camp_01'?4200:v.definitionId==='power_15'?3600:v.fluid?.type==='garage_09'?1800:definition(v.definitionId).durationMs
