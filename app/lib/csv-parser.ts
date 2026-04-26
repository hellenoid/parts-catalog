/**
 * Утиліта для розумного парсингу CSV файлів з підтримкою лапок, ком та нових рядків
 */

/**
 * Парсить рядок CSV з урахуванням лапок та ком всередині лапок
 * @param line - рядок CSV
 * @returns масив значень з CSV рядка
 */
export function parseCSVLineSmart(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  let i = 0;
  
  while (i < line.length) {
    const char = line[i];
    
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        // Подвійні лапки - екранована лапка
        current += '"';
        i += 2;
      } else {
        // Початок або кінець лапок
        inQuotes = !inQuotes;
        i++;
      }
    } else if (char === ',' && !inQuotes) {
      // Роздільник колонок
      result.push(current.trim());
      current = '';
      i++;
    } else {
      current += char;
      i++;
    }
  }
  
  // Додаємо останню колонку
  result.push(current.trim());
  
  return result;
}

/**
 * Парсить CSV з автоматичним склеюванням зайвих колонок
 * @param line - рядок CSV
 * @param expectedColumns - очікувана кількість колонок
 * @returns масив значень з CSV рядка
 */
export function parseCSVLineSmartWithMerge(line: string, expectedColumns: number): string[] {
  const result = parseCSVLineSmart(line);
  
  // Якщо кількість колонок не відповідає очікуваній, спробуємо "склеїти" зайві колонки
  if (result.length > expectedColumns) {
    console.log(`Too many columns (${result.length}), trying to merge...`);
    console.log('Original result:', result);
    
    // Більш розумний алгоритм склеювання
    const merged = [...result];
    
    // Знаходимо колонки, які виглядають як частини попередніх
    for (let j = expectedColumns; j < merged.length; j++) {
      const extraColumn = merged[j];
      if (extraColumn && extraColumn.length > 0) {
        // Шукаємо найкращу колонку для склеювання
        let bestMatchIndex = -1;
        let bestMatchScore = 0;
        
        // Перевіряємо останні кілька колонок
        for (let k = Math.max(0, j - 3); k < expectedColumns; k++) {
          const currentColumn = merged[k];
          if (currentColumn && currentColumn.length > 0) {
            // Якщо поточна колонка коротка, а зайва довша - це хороший кандидат
            if (currentColumn.length < extraColumn.length) {
              bestMatchIndex = k;
              bestMatchScore = extraColumn.length - currentColumn.length;
              break;
            }
          }
        }
        
        // Якщо знайшли хороший кандидат, склеюємо
        if (bestMatchIndex >= 0) {
          merged[bestMatchIndex] += ', ' + extraColumn;
          console.log(`Merged column ${j} into column ${bestMatchIndex}:`, merged[bestMatchIndex]);
        } else {
          // Інакше додаємо до останньої колонки
          const lastIndex = expectedColumns - 1;
          merged[lastIndex] += ', ' + extraColumn;
          console.log(`Merged column ${j} into last column:`, merged[lastIndex]);
        }
      }
    }
    
    console.log('Merged result:', merged.slice(0, expectedColumns));
    // Обрізаємо до очікуваної кількості
    return merged.slice(0, expectedColumns);
  }
  
  return result;
}

/**
 * Парсить CSV файл з підтримкою нових рядків всередині лапок
 * @param csv - вміст CSV файлу
 * @returns масив масивів значень
 */
export function parseCSVAlternative(csv: string): string[][] {
  console.log('Using alternative CSV parsing...');
  
  const lines: string[] = [];
  let currentLine = '';
  let inQuotes = false;
  let quoteCount = 0;
  
  // Розбиваємо CSV на символи для детального аналізу
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    
    if (char === '"') {
      quoteCount++;
      inQuotes = !inQuotes;
      currentLine += char;
    } else if (char === '\n' && !inQuotes) {
      // Новий рядок тільки якщо не в лапках
      if (currentLine.trim()) {
        lines.push(currentLine);
      }
      currentLine = '';
    } else {
      currentLine += char;
    }
  }
  
  // Додаємо останній рядок
  if (currentLine.trim()) {
    lines.push(currentLine);
  }
  
  console.log('Alternative parsing found', lines.length, 'lines');
  
  // Тепер парсимо кожен рядок
  const parsedLines: string[][] = [];
  for (const line of lines) {
    const parsedLine = parseCSVLineSmart(line);
    if (parsedLine.length > 0) {
      parsedLines.push(parsedLine);
    }
  }
  
  return parsedLines;
}

