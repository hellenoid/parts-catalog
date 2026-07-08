/**
 * Утиліти для роботи з датами та часовими поясами
 * Автоматично визначає часовий пояс користувача на основі його місцезнаходження
 */

/**
 * Отримує часовий пояс користувача
 * Використовує Intl API для автоматичного визначення часового поясу
 * @returns Рядок з назвою часового поясу (наприклад, "Europe/Kyiv")
 */
export function getUserTimezone(): string {
  if (typeof window === 'undefined') {
    // На сервері повертаємо UTC за замовчуванням
    return 'UTC';
  }

  try {
    // Використовуємо Intl API для отримання часового поясу
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return timeZone || 'UTC';
  } catch (error) {
    console.warn('Не вдалося визначити часовий пояс, використовується UTC', error);
    return 'UTC';
  }
}

/**
 * Форматує дату з урахуванням часового поясу користувача
 * @param date - Дата для форматування (Date, string або number)
 * @param options - Опції форматування (як у Intl.DateTimeFormat)
 * @returns Відформатована дата
 */
export function formatDate(
  date: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return '';

  try {
    const dateObj = typeof date === 'string' || typeof date === 'number' 
      ? new Date(date) 
      : date;

    if (isNaN(dateObj.getTime())) {
      return '';
    }

    // Не використовуємо timeZone для уникнення зміщення дати на 1 день
    // Якщо дата приходить з API без часової зони, вона інтерпретується як локальна
    const defaultOptions: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      ...options
    };

    return dateObj.toLocaleDateString('uk-UA', defaultOptions);
  } catch (error) {
    console.warn('Помилка форматування дати', error);
    return '';
  }
}

/**
 * Форматує дату та час з урахуванням часового поясу користувача
 * @param date - Дата для форматування (Date, string або number)
 * @param options - Опції форматування (як у Intl.DateTimeFormat)
 * @returns Відформатована дата та час
 */
export function formatDateTime(
  date: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return '';

  try {
    const dateObj = typeof date === 'string' || typeof date === 'number' 
      ? new Date(date) 
      : date;

    if (isNaN(dateObj.getTime())) {
      return '';
    }

    const timeZone = getUserTimezone();
    const defaultOptions: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone,
      ...options
    };

    return dateObj.toLocaleString('uk-UA', defaultOptions);
  } catch (error) {
    console.warn('Помилка форматування дати та часу', error);
    return '';
  }
}

/**
 * Форматує тільки час з урахуванням часового поясу користувача
 * @param date - Дата для форматування (Date, string або number)
 * @param options - Опції форматування (як у Intl.DateTimeFormat)
 * @returns Відформатований час
 */
export function formatTime(
  date: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return '';

  try {
    const dateObj = typeof date === 'string' || typeof date === 'number' 
      ? new Date(date) 
      : date;

    if (isNaN(dateObj.getTime())) {
      return '';
    }

    const timeZone = getUserTimezone();
    const defaultOptions: Intl.DateTimeFormatOptions = {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone,
      ...options
    };

    return dateObj.toLocaleTimeString('uk-UA', defaultOptions);
  } catch (error) {
    console.warn('Помилка форматування часу', error);
    return '';
  }
}

/**
 * Конвертує дату в локальний часовий пояс користувача
 * @param date - Дата для конвертації (Date, string або number)
 * @returns Новий Date об'єкт в локальному часовому поясі
 */
export function toLocalDate(date: Date | string | number | null | undefined): Date | null {
  if (!date) return null;

  try {
    const dateObj = typeof date === 'string' || typeof date === 'number' 
      ? new Date(date) 
      : date;

    if (isNaN(dateObj.getTime())) {
      return null;
    }

    // Повертаємо дату як є, оскільки JavaScript Date завжди працює в локальному часовому поясі
    // при відображенні через toLocaleString
    return dateObj;
  } catch (error) {
    console.warn('Помилка конвертації дати', error);
    return null;
  }
}

/**
 * Отримує поточну дату в часовому поясі користувача
 * @returns Поточна дата
 */
export function getCurrentDate(): Date {
  return new Date();
}

/**
 * Форматує дату в формат YYYY-MM-DD з урахуванням часового поясу
 * @param date - Дата для форматування
 * @returns Рядок у форматі YYYY-MM-DD
 */
export function formatDateToYYYYMMDD(date: Date | string | number | null | undefined): string {
  if (!date) return '';

  try {
    const dateObj = typeof date === 'string' || typeof date === 'number' 
      ? new Date(date) 
      : date;

    if (isNaN(dateObj.getTime())) {
      return '';
    }

    const timeZone = getUserTimezone();
    const formatter = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone
    });

    return formatter.format(dateObj);
  } catch (error) {
    console.warn('Помилка форматування дати в YYYY-MM-DD', error);
    return '';
  }
}

/**
 * Форматує дату та час у формат YYYY-MM-DD HH:mm:ss з урахуванням часового поясу
 * @param date - Дата для форматування
 * @returns Рядок у форматі YYYY-MM-DD HH:mm:ss
 */
export function formatDateTimeToYYYYMMDDHHMMSS(
  date: Date | string | number | null | undefined
): string {
  if (!date) return '';

  try {
    const dateObj = typeof date === 'string' || typeof date === 'number' 
      ? new Date(date) 
      : date;

    if (isNaN(dateObj.getTime())) {
      return '';
    }

    const timeZone = getUserTimezone();
    const dateFormatter = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone
    });
    
    const timeFormatter = new Intl.DateTimeFormat('uk-UA', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone
    });

    const dateStr = dateFormatter.format(dateObj);
    const timeStr = timeFormatter.format(dateObj);

    return `${dateStr} ${timeStr}`;
  } catch (error) {
    console.warn('Помилка форматування дати та часу в YYYY-MM-DD HH:mm:ss', error);
    return '';
  }
}

