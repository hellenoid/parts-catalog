/**
 * Спільні утиліти для роботи з календарем робочих днів
 * Уніфікована логіка для всіх модулів системи
 */

export type DayMark = 'worked' | 'absent' | 'half';

export interface MarkedDates {
  [date: string]: DayMark;
}

export interface DayCalculation {
  workedDays: number;
  absentDays: number;
  totalDays: number;
}

/**
 * Отримати колір для дня в календарі
 * Уніфікована логіка: відмітки мають пріоритет над вихідними
 */
export function getDateColor(day: number, month: number, year: number, markedDates: MarkedDates): string {
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(year, month - 1, day);
  const dayOfWeek = date.getDay();
  const mark = markedDates[dateStr];
  
  // Спочатку перевіряємо відмітки (пріоритет над вихідними)
  if (mark === 'worked') {
    return '#4caf50'; // Працював - зелений
  } else if (mark === 'half') {
    return '#ff9800'; // Пів дня - помаранчевий
  } else if (mark === 'absent') {
    return '#f44336'; // Не працював - червоний
  }
  
  // Якщо немає відміток, перевіряємо чи це вихідний
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return '#f5f5f5'; // Вихідні - сірий
  }
  
  return '#ffffff'; // Не відмічено - білий
}

/**
 * Отримати текст для дня в календарі
 */
export function getDateText(day: number, month: number, year: number, markedDates: MarkedDates): string | number {
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const mark = markedDates[dateStr];
  if (mark === 'half') return '½';
  return day;
}

/**
 * Розрахувати робочі та неробочі дні
 * Уніфікована логіка обчислення
 */
export function calculateDays(
  markedDates: MarkedDates, 
  year: number, 
  month: number, 
  includeUnmarkedAsAbsent: boolean = true
): DayCalculation {
  let workedDaysCount = 0;
  let absentDaysCount = 0;
  
  // Рахуємо відмічені дні
  Object.entries(markedDates).forEach(([dateKey, mark]) => {
    if (mark === 'worked') {
      workedDaysCount += 1;
    } else if (mark === 'half') {
      workedDaysCount += 0.5;
      absentDaysCount += 0.5;
    } else if (mark === 'absent') {
      absentDaysCount += 1;
    }
  });
  
  // Додаємо невідмічені робочі дні як absentDays (якщо треба)
  if (includeUnmarkedAsAbsent) {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1;
    const currentDay = currentDate.getDate();
    const daysInMonth = new Date(year, month, 0).getDate();
    
    // Визначаємо до якого дня рахувати
    let maxDayForCalc = daysInMonth;
    if (year === currentYear && month === currentMonth) {
      maxDayForCalc = currentDay;
    }
    
    for (let day = 1; day <= maxDayForCalc; day++) {
      const dateObj = new Date(year, month - 1, day);
      const dayOfWeekNum = dateObj.getDay();
      const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
      
      if (!isWeekend) {
        const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (!markedDates[dateKey]) {
          absentDaysCount += 1;
        }
      }
    }
  }
  
  // Розраховуємо загальну кількість робочих днів у періоді
  let totalWorkingDays = 0;
  const daysInMonth = new Date(year, month, 0).getDate();
  
  for (let day = 1; day <= daysInMonth; day++) {
    const dateObj = new Date(year, month - 1, day);
    const dayOfWeekNum = dateObj.getDay();
    const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
    
    if (!isWeekend) {
      totalWorkingDays += 1;
    }
  }
  
  return {
    workedDays: workedDaysCount,
    absentDays: absentDaysCount,
    totalDays: totalWorkingDays
  };
}

/**
 * Синхронізувати markedDates з workedDays/absentDays
 */
export function syncMarkedDatesWithDays(
  markedDates: MarkedDates,
  workedDays: number,
  absentDays: number,
  year: number,
  month: number
): MarkedDates {
  const newMarkedDates = { ...markedDates };
  const daysInMonth = new Date(year, month, 0).getDate();
  
  // Отримуємо список робочих днів
  const workingDays: number[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateObj = new Date(year, month - 1, day);
    const dayOfWeekNum = dateObj.getDay();
    const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
    
    if (!isWeekend) {
      workingDays.push(day);
    }
  }
  
  // Розподіляємо workedDays та absentDays
  let workedDaysToMark = workedDays;
  let absentDaysToMark = absentDays;
  
  // Спочатку відмічаємо дні як "worked"
  for (const day of workingDays) {
    if (workedDaysToMark <= 0) break;
    
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isAlreadyMarked = newMarkedDates[dateStr] !== undefined && newMarkedDates[dateStr] !== null;
    
    if (!isAlreadyMarked) {
      if (workedDaysToMark >= 1) {
        newMarkedDates[dateStr] = 'worked';
        workedDaysToMark -= 1;
      } else if (workedDaysToMark >= 0.5) {
        newMarkedDates[dateStr] = 'half';
        workedDaysToMark -= 0.5;
        absentDaysToMark -= 0.5;
      }
    }
  }
  
  // Потім відмічаємо дні як "absent"
  for (const day of workingDays) {
    if (absentDaysToMark <= 0) break;
    
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isAlreadyMarked = newMarkedDates[dateStr] !== undefined && newMarkedDates[dateStr] !== null;
    
    if (!isAlreadyMarked && !newMarkedDates[dateStr]) {
      if (absentDaysToMark >= 1) {
        newMarkedDates[dateStr] = 'absent';
        absentDaysToMark -= 1;
      }
    }
  }
  
  return newMarkedDates;
}
