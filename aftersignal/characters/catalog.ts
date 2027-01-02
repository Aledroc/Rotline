/** Chapter 07. Key order is part of the R1 sharing code. Add new entries at the end. */
export const skills={
 strength:['Сила','Доставить нужный груз','Шкаф вдвоём быстрее','Лёгкий шкаф в одиночку'],
 endurance:['Выносливость','Пройти путь под нагрузкой','Восстановление стоя','Экономия сил на подъёме'],
 stealth:['Скрытность','Обойти угрозу незамеченным','Закрывать двери тихо','Груз тише при переносе'],
 sight:['Наблюдение','Распознать след или дефект','Давность следа','Размер группы'],
 melee:['Ближний бой','Отразить атаку','Быстрее в стойку','Меньше сил на толчок'],
 shooting:['Стрельба','Попасть по угрозе','Уверенный хват','Быстрее вернуть прицел'],
 medicine:['Медицина','Лечить свежие травмы','Прогноз повязки','Ускорить стабилизацию'],
 mechanics:['Механика','Вернуть узел в работу','Сравнение с донором','Восстановить ресурс узла'],
 driving:['Вождение','Доставить груз или пассажира','Тормозной путь','На 75% меньше добавочного износа подвески от груза'],
 electrical:['Электрика','Подать питание на прибор','Запас мощности','Отключение по приоритету'],
 building:['Строительство','Закончить полезную постройку','Усиленная дверь','Разобрать без потерь'],
 repair:['Ремонт','Восстановить изношенную вещь','Экономия фурнитуры','Перенос кармана'],
 cooking:['Кулинария','Приготовить новую партию','Равные порции','Большая партия с меньшим расходом'],
 nature:['Природа','Найти пригодный ресурс','Распознавание видов','Срок восстановления участка'],
 farming:['Земледелие','Позаботиться о посадках','Высадить рассаду томата · рост уже 25%','Сохранить семена от здорового урожая'],
 radio:['Связь','Проверить сообщение','Направление сигнала','Триангуляция'],
 talks:['Переговоры','Разрешить спор без драки','Главная потребность','Частичная предоплата'],
 trade:['Торговля','Обменяться с поселением','Сравнение цен','Бронь на следующий рейс']
} as const
export type Skill=keyof typeof skills
export const skillKeys=Object.keys(skills) as Skill[]
const job=(name:string,primary:Skill,second:Skill,kit:Record<string,number>,edge:string)=>({name,primary,second,kit,edge})
export const jobs={
 mechanic:job('Механик','mechanics','driving',{tools_04:1},'Различает классы автомобильных деталей'),
 medic:job('Фельдшер','medicine','sight',{med_01:2},'Видит скорость кровопотери'),
 electrician:job('Электрик','electrical','repair',{tools_16:1},'Видит нагрузку на линию'),
 carpenter:job('Плотник','building','strength',{tools_01:1},'Замечает ослабленные крепления'),
 courier:job('Курьер','endurance','driving',{carry_03:1},'Уже знает две улицы'),
 cook:job('Повар','cooking','sight',{kitchen_10:1},'Оценивает остаток срока годности'),
 ranger:job('Егерь','nature','stealth',{camp_04:1},'Отличает свежие следы'),
 guard:job('Охранник','melee','shooting',{power_13:1},'Устойчивее при толчке'),
 dispatcher:job('Диспетчер','radio','talks',{signal_01:1},'Узнаёт повторный сигнал'),
 tailor:job('Швея','repair','trade',{salvage_02:1,salvage_03:1},'Оценивает состояние ткани'),
 grower:job('Агроном','farming','nature',{farm_06:1},'Видит влажность почвы'),
 keeper:job('Смотритель','sight','stealth',{paper_01:1},'Слышит, насколько шумна дверь')
} as const
export type Role=keyof typeof jobs
export const roles=Object.keys(jobs) as Role[]
export const tutorial=roles.slice(0,2)
export const limited=(key:string)=>!key||key==='training'
export const traits={
 soft:['Мягкий шаг',2,'Шум шагов −15%'],
 organized:['Организатор',2,'Доступ к сумке −20%'],
 sleeper:['Крепкий сон',2,'Восстановление во сне +15%'],
 calm:['Хладнокровие',3,'Рост паники −25%'],
 chilly:['Зябкий',-2,'Потери тепла +20%'],
 nervous:['Нервный',-2,'Рост паники +25%'],
 clumsy:['Неуклюжий',-2,'Шум шагов +20%'],
 coffee:['Привычка к кофе',-1,'Усталость через сутки без кофе']
} as const
export type Trait=keyof typeof traits
export const traitKeys=Object.keys(traits) as Trait[]
export const opposites:Partial<Record<Trait,Trait>>={calm:'nervous',nervous:'calm',clumsy:'soft',soft:'clumsy'}
export function points(selected:Trait[]){
 const price=selected.map(t=>traits[t][1])
 const back=Math.min(4,price.reduce((n,x)=>n-Math.min(0,x),0))
 return 2+back-price.reduce((n,x)=>n+Math.max(0,x),0)
}

export const palette={
 skin:['#f4c8a9','#dfaa86','#c38a63','#ab7456','#87553e','#603d33','#462d2a'],
 hairColor:['#292729','#55392b','#814830','#b67540','#d1ab6c','#aba69a','#ebe3ce'],
 topColor:['#c47632','#587277','#709178','#9e4843','#54748f','#c3bb9d','#543c46','#353b44','#267c78'],
 pantsColor:['#38454a','#3e536a','#8e7c68','#54634a','#46404a','#92654b','#303239']
}
export const styles={
 build:['Стройный','Средний','Широкий'],
 face:['Овальное','Скуластое','Угловатое','Узкое'],
 hair:['Выбритые','Короткие','Чёлка','Пучок','До плеч','Кудри'],
 beard:['Нет','Щетина','Усы','Борода'],
 voice:['Низкий','Ровный','Звонкий','Хриплый'],
 hand:['Правая','Левая'],
 top:['Футболка','Рубашка','Толстовка','Свитер'],
 pants:['Джинсы','Брюки','Шорты'],
 footwear:['Кроссовки','Ботинки']
}
export const look={...styles,...palette}
export type Look=Record<keyof typeof look,number>
export const appearance=Object.keys(look) as (keyof Look)[]
export const defaultLook:Look={build:1,face:2,hair:1,beard:1,voice:0,hand:0,top:1,pants:0,footwear:0,skin:2,hairColor:0,topColor:0,pantsColor:1}
export const fields:Record<keyof Look,string>={
 build:'Силуэт',face:'Лицо',hair:'Волосы',beard:'На лице',voice:'Голос',hand:'Ведущая рука',top:'Верх',pants:'Низ',footwear:'Обувь',
 skin:'Тон кожи',hairColor:'Цвет волос',topColor:'Цвет верха',pantsColor:'Цвет низа'
}
export type Profile={name:string,call:string,role:Role,look:Look,bonus:Skill[],traits:Trait[]}
export type Clothing=Record<string,string>
export function outfit(a:Look):Clothing{
 const top=a.top>=2?'mid':'shirt'
 return {[top]:'wear_0'+(a.top+1),pants:'wear_'+(a.pants+11),feet:a.footwear?'guard_10':'guard_12',back:'carry_01'}
}
export function equipment(p:Profile){
 const bag:Record<string,number>={drink_01:1,pantry_07:1,...jobs[p.role].kit}
 for(const id of Object.values(outfit(p.look)))bag[id]=1
 return bag
}
