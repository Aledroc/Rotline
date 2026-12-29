import url from 'world-atlas/countries-50m.json?url'

const response=await fetch(url)
if(!response.ok)throw Error('Не удалось загрузить локальную карту Земли')
const atlas=await response.json()
export default atlas
