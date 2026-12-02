// Модуль для зручного пошуку за словами: кожне слово запиту має бути присутнє
// в тексті опції (порядок слів не важливий, регістр ігнорується).

export function getSearchTokens(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function matchesSearchTokens(text: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = text.toLowerCase();
  return tokens.every(token => haystack.includes(token));
}

// Фільтр для MUI Autocomplete: options фільтруються так, що всі слова
// з inputValue знаходяться в getText(option).
export function filterOptionsByTokens<T>(
  options: T[],
  inputValue: string,
  getText: (option: T) => string = (option) => String(option)
): T[] {
  const tokens = getSearchTokens(inputValue);
  if (tokens.length === 0) return options;
  return options.filter(option => matchesSearchTokens(getText(option), tokens));
}
