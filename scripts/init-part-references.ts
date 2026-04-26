import connect from '../app/api/lib/mongodb';
import PartReference from '../app/api/models/PartReference';

const initialPartReferences = [
  // Фільтри
  {
    partNumber: '1K0-129-620-A',
    crossNumbers: ['1K0129620A', '1K0-129-620', 'MANN-FILTER C 25 001'],
    catalogNumber: 'VW-1K0-129-620-A',
    nameUA: 'Фільтр повітряний',
    alternativeNameUA: 'Повітряний фільтр',
    nameRU: 'Воздушный фильтр',
    alternativeNameRU: 'Фильтр воздушный',
    category: 'Двигун',
    group: 'Фільтри',
    descriptionHTMLUA: '<p>Повітряний фільтр для двигуна 1.6 TDI</p>',
    descriptionHTMLRU: '<p>Воздушный фильтр для двигателя 1.6 TDI</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2009-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Фільтри', 'Двигун'],
    mountingSide: 'Передня частина',
    engineCode: 'CAYC',
    transmissionCode: 'MQ250',
    additionalInfoUA: 'Оригінальний фільтр VW',
    additionalInfoRU: 'Оригинальный фильтр VW'
  },
  {
    partNumber: '06H-115-562',
    crossNumbers: ['06H115562', 'MANN-FILTER HU 6002 z'],
    catalogNumber: 'VW-06H-115-562',
    nameUA: 'Фільтр масляний',
    alternativeNameUA: 'Масляний фільтр',
    nameRU: 'Масляный фильтр',
    alternativeNameRU: 'Фильтр масляный',
    category: 'Двигун',
    group: 'Фільтри',
    descriptionHTMLUA: '<p>Масляний фільтр з клапаном зворотного тиску</p>',
    descriptionHTMLRU: '<p>Масляный фильтр с клапаном обратного давления</p>',
    brand: 'Volkswagen',
    carModel: 'Passat',
    year: '2015-2020',
    brandSection: 'Volkswagen',
    additionalSections: ['Фільтри', 'Двигун'],
    mountingSide: 'Нижня частина',
    engineCode: 'EA888',
    transmissionCode: 'DQ200',
    additionalInfoUA: 'З клапаном зворотного тиску',
    additionalInfoRU: 'С клапаном обратного давления'
  },
  {
    partNumber: '1J0-201-511',
    crossNumbers: ['1J0201511', 'BOSCH 0 450 905 001'],
    catalogNumber: 'VW-1J0-201-511',
    nameUA: 'Свічка запалювання',
    alternativeNameUA: 'Свічка',
    nameRU: 'Свеча зажигания',
    alternativeNameRU: 'Свеча',
    category: 'Двигун',
    group: 'Система запалювання',
    descriptionHTMLUA: '<p>Іридієва свічка запалювання</p>',
    descriptionHTMLRU: '<p>Иридиевая свеча зажигания</p>',
    brand: 'Volkswagen',
    carModel: 'Jetta',
    year: '2010-2015',
    brandSection: 'Volkswagen',
    additionalSections: ['Запалювання', 'Двигун'],
    mountingSide: 'Верхня частина',
    engineCode: 'CBTA',
    transmissionCode: 'MQ200',
    additionalInfoUA: 'Іридієва свічка',
    additionalInfoRU: 'Иридиевая свеча'
  },

  // Гальмівна система
  {
    partNumber: '1K0-698-151-A',
    crossNumbers: ['1K0698151A', 'BREMBO P 85 001'],
    catalogNumber: 'VW-1K0-698-151-A',
    nameUA: 'Гальмівні колодки',
    alternativeNameUA: 'Колодки гальмівні',
    nameRU: 'Тормозные колодки',
    alternativeNameRU: 'Колодки тормозные',
    category: 'Гальмівна система',
    group: 'Гальмівні елементи',
    descriptionHTMLUA: '<p>Гальмівні колодки для передніх коліс</p>',
    descriptionHTMLRU: '<p>Тормозные колодки для передних колес</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2008-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Гальма', 'Колеса'],
    mountingSide: 'Колеса',
    engineCode: 'CAXA',
    transmissionCode: 'MQ250',
    additionalInfoUA: 'Передні колодки',
    additionalInfoRU: 'Передние колодки'
  },
  {
    partNumber: '1K0-615-301-A',
    crossNumbers: ['1K0615301A', 'ZIMMERMANN 150.0801.20'],
    catalogNumber: 'VW-1K0-615-301-A',
    nameUA: 'Гальмівний диск',
    alternativeNameUA: 'Диск гальмівний',
    nameRU: 'Тормозной диск',
    alternativeNameRU: 'Диск тормозной',
    category: 'Гальмівна система',
    group: 'Гальмівні елементи',
    descriptionHTMLUA: '<p>Вентильований гальмівний диск</p>',
    descriptionHTMLRU: '<p>Вентилируемый тормозной диск</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2008-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Гальма', 'Колеса'],
    mountingSide: 'Колеса',
    engineCode: 'CAXA',
    transmissionCode: 'MQ250',
    additionalInfoUA: 'Вентильований диск',
    additionalInfoRU: 'Вентилируемый диск'
  },

  // Підвіска
  {
    partNumber: '1K0-413-031-AG',
    crossNumbers: ['1K0413031AG', 'BILSTEIN 19-051844'],
    catalogNumber: 'VW-1K0-413-031-AG',
    nameUA: 'Амортизатор',
    alternativeNameUA: 'Стійка амортизатора',
    nameRU: 'Амортизатор',
    alternativeNameRU: 'Стойка амортизатора',
    category: 'Підвіска',
    group: 'Амортизація',
    descriptionHTMLUA: '<p>Передній амортизатор з газовим наповненням</p>',
    descriptionHTMLRU: '<p>Передний амортизатор с газовым наполнением</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2008-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Підвіска', 'Амортизація'],
    mountingSide: 'Колеса',
    engineCode: 'CAXA',
    transmissionCode: 'MQ250',
    additionalInfoUA: 'Передній амортизатор',
    additionalInfoRU: 'Передний амортизатор'
  },
  {
    partNumber: '1K0-411-105-B',
    crossNumbers: ['1K0411105B', 'SACHS 312 001'],
    catalogNumber: 'VW-1K0-411-105-B',
    nameUA: 'Пружина',
    alternativeNameUA: 'Пружина підвіски',
    nameRU: 'Пружина',
    alternativeNameRU: 'Пружина подвески',
    category: 'Підвіска',
    group: 'Амортизація',
    descriptionHTMLUA: '<p>Передня пружина підвіски</p>',
    descriptionHTMLRU: '<p>Передняя пружина подвески</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2008-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Підвіска', 'Амортизація'],
    mountingSide: 'Колеса',
    engineCode: 'CAXA',
    transmissionCode: 'MQ250',
    additionalInfoUA: 'Передня пружина',
    additionalInfoRU: 'Передняя пружина'
  },

  // Електрика
  {
    partNumber: '000-915-105-A',
    crossNumbers: ['000915105A', 'VARTA 570 012 068'],
    catalogNumber: 'VW-000-915-105-A',
    nameUA: 'Акумулятор',
    alternativeNameUA: 'Батарея',
    nameRU: 'Аккумулятор',
    alternativeNameRU: 'Батарея',
    category: 'Електрика',
    group: 'Живлення',
    descriptionHTMLUA: '<p>Акумулятор 12V 60Ah</p>',
    descriptionHTMLRU: '<p>Аккумулятор 12V 60Ah</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2008-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Електрика', 'Живлення'],
    mountingSide: 'Моторний відсік',
    engineCode: 'CAXA',
    transmissionCode: 'MQ250',
    additionalInfoUA: '12V 60Ah',
    additionalInfoRU: '12V 60Ah'
  },
  {
    partNumber: '06H-903-025-A',
    crossNumbers: ['06H903025A', 'BOSCH 0 986 041 020'],
    catalogNumber: 'VW-06H-903-025-A',
    nameUA: 'Генератор',
    alternativeNameUA: 'Альтернатор',
    nameRU: 'Генератор',
    alternativeNameRU: 'Альтернатор',
    category: 'Електрика',
    group: 'Живлення',
    descriptionHTMLUA: '<p>Генератор 140A</p>',
    descriptionHTMLRU: '<p>Генератор 140A</p>',
    brand: 'Volkswagen',
    carModel: 'Passat',
    year: '2015-2020',
    brandSection: 'Volkswagen',
    additionalSections: ['Електрика', 'Живлення'],
    mountingSide: 'Двигун',
    engineCode: 'EA888',
    transmissionCode: 'DQ200',
    additionalInfoUA: '140A',
    additionalInfoRU: '140A'
  },

  // Освітлення
  {
    partNumber: '1K0-941-004-A',
    crossNumbers: ['1K0941004A', 'HELLA 1KO 941 004 A'],
    catalogNumber: 'VW-1K0-941-004-A',
    nameUA: 'Фара',
    alternativeNameUA: 'Передня фара',
    nameRU: 'Фара',
    alternativeNameRU: 'Передняя фара',
    category: 'Освітлення',
    group: 'Переднє освітлення',
    descriptionHTMLUA: '<p>Ліва передня фара з галогенними лампами</p>',
    descriptionHTMLRU: '<p>Левая передняя фара с галогенными лампами</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2008-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Освітлення', 'Кузов'],
    mountingSide: 'Передня частина',
    engineCode: 'CAXA',
    transmissionCode: 'MQ250',
    additionalInfoUA: 'Ліва фара',
    additionalInfoRU: 'Левая фара'
  },
  {
    partNumber: '1K0-945-205-A',
    crossNumbers: ['1K0945205A', 'HELLA 1KO 945 205 A'],
    catalogNumber: 'VW-1K0-945-205-A',
    nameUA: 'Фонар задній',
    alternativeNameUA: 'Задній фонар',
    nameRU: 'Фонарь задний',
    alternativeNameRU: 'Задний фонарь',
    category: 'Освітлення',
    group: 'Заднє освітлення',
    descriptionHTMLUA: '<p>Лівий задній фонар</p>',
    descriptionHTMLRU: '<p>Левый задний фонарь</p>',
    brand: 'Volkswagen',
    carModel: 'Golf',
    year: '2008-2012',
    brandSection: 'Volkswagen',
    additionalSections: ['Освітлення', 'Кузов'],
    mountingSide: 'Задня частина',
    engineCode: 'CAXA',
    transmissionCode: 'MQ250',
    additionalInfoUA: 'Лівий фонар',
    additionalInfoRU: 'Левый фонарь'
  }
];

async function initPartReferences() {
  try {
    await connect();
    
    console.log('Початок ініціалізації референсної БД...');
    
    // Очищуємо існуючі дані
    await PartReference.deleteMany({});
    console.log('Існуючі дані очищено');
    
    // Додаємо нові дані
    const createdReferences = await PartReference.insertMany(initialPartReferences);
    console.log(`Додано ${createdReferences.length} записів до референсної БД`);
    
    console.log('Ініціалізація референсної БД завершена успішно!');
    
  } catch (error) {
    console.error('Помилка при ініціалізації референсної БД:', error);
  } finally {
    process.exit(0);
  }
}

initPartReferences();
