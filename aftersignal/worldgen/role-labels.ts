export const labels:Record<string,string>={
 hospital:'Больница',police:'Полицейский участок',laundry:'Прачечная',garage:'Гараж',car_repair:'Мастерская',clinic:'Клиника',
 pharmacy:'Аптека',fire_station:'Пожарная часть',house:'Дом',detached:'Дом',apartments:'Жилой дом',terrace:'Ряд домов',
 hotel:'Отель',supermarket:'Супермаркет',convenience:'Продукты',fuel:'АЗС',warehouse:'Склад',industrial:'Цех',
 school:'Школа',library:'Библиотека',restaurant:'Кафе',office:'Офис',station:'Станция',farm:'Ферма',barn:'Сарай',
 place_of_worship:'Храм',sports_centre:'Спортзал',hardware:'Инструменты',post_office:'Почта',shop:'Магазин',
 unknown:'Здание',abandoned:'Заброшено',diagnostics:'Диагностика',ward:'Палаты',camp:'Лагерь',pier:'Причал'
}
export const roleName=(kind:string)=>labels[kind]??labels.unknown
