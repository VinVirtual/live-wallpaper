// The few words the picture needs. A theme can replace any of them with "strings".
const KEYS = ['clear', 'cloudy', 'overcast', 'fog', 'rain', 'snow', 'storm', 'sunrise', 'sunset', 'polarDay', 'polarNight']
const LIST = {
  en: 'Clear|Partly cloudy|Overcast|Fog|Rain|Snow|Thunderstorm|Sunrise|Sunset|The sun stays up|The sun stays down',
  es: 'Despejado|Parcialmente nublado|Nublado|Niebla|Lluvia|Nieve|Tormenta|Amanecer|Atardecer|El sol no se pone|El sol no sale',
  fr: 'Ciel dégagé|Éclaircies|Couvert|Brouillard|Pluie|Neige|Orage|Lever|Coucher|Le soleil ne se couche pas|Le soleil ne se lève pas',
  de: 'Klar|Teils bewölkt|Bedeckt|Nebel|Regen|Schnee|Gewitter|Sonnenaufgang|Sonnenuntergang|Die Sonne geht nicht unter|Die Sonne geht nicht auf',
  pt: 'Céu limpo|Parcialmente nublado|Nublado|Nevoeiro|Chuva|Neve|Trovoada|Nascer do sol|Pôr do sol|O sol não se põe|O sol não nasce',
  it: 'Sereno|Parzialmente nuvoloso|Coperto|Nebbia|Pioggia|Neve|Temporale|Alba|Tramonto|Il sole non tramonta|Il sole non sorge',
  nl: 'Helder|Half bewolkt|Bewolkt|Mist|Regen|Sneeuw|Onweer|Zonsopkomst|Zonsondergang|De zon gaat niet onder|De zon komt niet op',
  id: 'Cerah|Cerah berawan|Berawan|Kabut|Hujan|Salju|Badai petir|Matahari terbit|Matahari terbenam|Matahari tidak terbenam|Matahari tidak terbit',
  ms: 'Cerah|Separa berawan|Mendung|Kabus|Hujan|Salji|Ribut petir|Matahari terbit|Matahari terbenam|Matahari tidak terbenam|Matahari tidak terbit',
  ja: '晴れ|晴れ時々曇り|曇り|霧|雨|雪|雷雨|日の出|日の入り|太陽は沈みません|太陽は昇りません',
  zh: '晴|多云|阴|雾|雨|雪|雷雨|日出|日落|太阳不落|太阳不升'
}
export const LANGUAGES = Object.keys(LIST)
export const STRING_KEYS = KEYS
export function wordsFor(language, own) {
  const list = (LIST[language] || LIST.en).split('|'), out = {}
  KEYS.forEach((k, i) => { out[k] = own && own[k] ? own[k] : list[i] })
  return out
}
