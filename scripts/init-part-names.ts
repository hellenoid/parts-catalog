import connect from '../app/api/lib/mongodb';
import PartNameDirectory from '../app/api/models/PartNameDirectory';

const initialPartNames = [
  // Двигун та його компоненти
  {
    nameUA: 'Фільтр повітряний',
    alternativeNameUA: 'Повітряний фільтр',
    nameRU: 'Воздушный фильтр',
    alternativeNameRU: 'Фильтр воздушный',
    category: 'Двигун',
    group: 'Фільтри',
    mountingSide: 'Передня частина'
  },
  {
    nameUA: 'Фільтр масляний',
    alternativeNameUA: 'Масляний фільтр',
    nameRU: 'Масляный фильтр',
    alternativeNameRU: 'Фильтр масляный',
    category: 'Двигун',
    group: 'Фільтри',
    mountingSide: 'Нижня частина'
  },
  {
    nameUA: 'Фільтр паливний',
    alternativeNameUA: 'Паливний фільтр',
    nameRU: 'Топливный фильтр',
    alternativeNameRU: 'Фильтр топливный',
    category: 'Двигун',
    group: 'Фільтри',
    mountingSide: 'Під днищем'
  },
  {
    nameUA: 'Свічка запалювання',
    alternativeNameUA: 'Свічка',
    nameRU: 'Свеча зажигания',
    alternativeNameRU: 'Свеча',
    category: 'Двигун',
    group: 'Система запалювання',
    mountingSide: 'Верхня частина'
  },
  {
    nameUA: 'Ремінь ГРМ',
    alternativeNameUA: 'Ремінь газорозподільного валу',
    nameRU: 'Ремень ГРМ',
    alternativeNameRU: 'Ремень газораспределительного вала',
    category: 'Двигун',
    group: 'Привод',
    mountingSide: 'Передня частина'
  },

  // Гальмівна система
  {
    nameUA: 'Гальмівні колодки',
    alternativeNameUA: 'Колодки гальмівні',
    nameRU: 'Тормозные колодки',
    alternativeNameRU: 'Колодки тормозные',
    category: 'Гальмівна система',
    group: 'Гальмівні елементи',
    mountingSide: 'Колеса'
  },
  {
    nameUA: 'Гальмівний диск',
    alternativeNameUA: 'Диск гальмівний',
    nameRU: 'Тормозной диск',
    alternativeNameRU: 'Диск тормозной',
    category: 'Гальмівна система',
    group: 'Гальмівні елементи',
    mountingSide: 'Колеса'
  },
  {
    nameUA: 'Гальмівна рідина',
    alternativeNameUA: 'Рідина гальмівна',
    nameRU: 'Тормозная жидкость',
    alternativeNameRU: 'Жидкость тормозная',
    category: 'Гальмівна система',
    group: 'Рідини',
    mountingSide: 'Бачок'
  },

  // Підвіска
  {
    nameUA: 'Амортизатор',
    alternativeNameUA: 'Стійка амортизатора',
    nameRU: 'Амортизатор',
    alternativeNameRU: 'Стойка амортизатора',
    category: 'Підвіска',
    group: 'Амортизація',
    mountingSide: 'Колеса'
  },
  {
    nameUA: 'Пружина',
    alternativeNameUA: 'Пружина підвіски',
    nameRU: 'Пружина',
    alternativeNameRU: 'Пружина подвески',
    category: 'Підвіска',
    group: 'Амортизація',
    mountingSide: 'Колеса'
  },
  {
    nameUA: 'Стійка стабілізатора',
    alternativeNameUA: 'Лінк стабілізатора',
    nameRU: 'Стойка стабилизатора',
    alternativeNameRU: 'Линк стабилизатора',
    category: 'Підвіска',
    group: 'Стабілізація',
    mountingSide: 'Передня/Задня частина'
  },

  // Електрика
  {
    nameUA: 'Акумулятор',
    alternativeNameUA: 'Батарея',
    nameRU: 'Аккумулятор',
    alternativeNameRU: 'Батарея',
    category: 'Електрика',
    group: 'Живлення',
    mountingSide: 'Моторний відсік'
  },
  {
    nameUA: 'Генератор',
    alternativeNameUA: 'Альтернатор',
    nameRU: 'Генератор',
    alternativeNameRU: 'Альтернатор',
    category: 'Електрика',
    group: 'Живлення',
    mountingSide: 'Двигун'
  },
  {
    nameUA: 'Стартер',
    alternativeNameUA: 'Пусковий двигун',
    nameRU: 'Стартер',
    alternativeNameRU: 'Пусковой двигатель',
    category: 'Електрика',
    group: 'Запуск',
    mountingSide: 'Двигун'
  },

  // Освітлення
  {
    nameUA: 'Фара',
    alternativeNameUA: 'Передня фара',
    nameRU: 'Фара',
    alternativeNameRU: 'Передняя фара',
    category: 'Освітлення',
    group: 'Переднє освітлення',
    mountingSide: 'Передня частина'
  },
  {
    nameUA: 'Фонар задній',
    alternativeNameUA: 'Задній фонар',
    nameRU: 'Фонарь задний',
    alternativeNameRU: 'Задний фонарь',
    category: 'Освітлення',
    group: 'Заднє освітлення',
    mountingSide: 'Задня частина'
  },
  {
    nameUA: 'Лампа розжарювання',
    alternativeNameUA: 'Лампочка',
    nameRU: 'Лампа накаливания',
    alternativeNameRU: 'Лампочка',
    category: 'Освітлення',
    group: 'Лампи',
    mountingSide: 'Фари/Фонарі'
  },

  // Кузов
  {
    nameUA: 'Бампер',
    alternativeNameUA: 'Буфер',
    nameRU: 'Бампер',
    alternativeNameRU: 'Буфер',
    category: 'Кузов',
    group: 'Зовнішні елементи',
    mountingSide: 'Передня/Задня частина'
  },
  {
    nameUA: 'Крило',
    alternativeNameUA: 'Арка колеса',
    nameRU: 'Крыло',
    alternativeNameRU: 'Арка колеса',
    category: 'Кузов',
    group: 'Зовнішні елементи',
    mountingSide: 'Колеса'
  },
  {
    nameUA: 'Двері',
    alternativeNameUA: 'Дверцята',
    nameRU: 'Двери',
    alternativeNameRU: 'Дверцы',
    category: 'Кузов',
    group: 'Зовнішні елементи',
    mountingSide: 'Бічна частина'
  },

  // Салон
  {
    nameUA: 'Сидінь',
    alternativeNameUA: 'Крісло',
    nameRU: 'Сиденье',
    alternativeNameRU: 'Кресло',
    category: 'Салон',
    group: 'Меблі',
    mountingSide: 'Салон'
  },
  {
    nameUA: 'Кермо',
    alternativeNameUA: 'Руль',
    nameRU: 'Руль',
    alternativeNameRU: 'Колесо рулевое',
    category: 'Салон',
    group: 'Керування',
    mountingSide: 'Салон'
  },
  {
    nameUA: 'Приладова панель',
    alternativeNameUA: 'Панель приладів',
    nameRU: 'Приборная панель',
    alternativeNameRU: 'Панель приборов',
    category: 'Салон',
    group: 'Прилади',
    mountingSide: 'Салон'
  }
];

async function initPartNames() {
  try {
    await connect();
    
    console.log('Початок ініціалізації довідника найменувань...');
    
    // Очищуємо існуючі дані
    await PartNameDirectory.deleteMany({});
    console.log('Існуючі дані очищено');
    
    // Додаємо нові дані
    const createdNames = await PartNameDirectory.insertMany(initialPartNames);
    console.log(`Додано ${createdNames.length} найменувань до довідника`);
    
    console.log('Ініціалізація довідника найменувань завершена успішно!');
    
  } catch (error) {
    console.error('Помилка при ініціалізації довідника найменувань:', error);
  } finally {
    process.exit(0);
  }
}

initPartNames();
