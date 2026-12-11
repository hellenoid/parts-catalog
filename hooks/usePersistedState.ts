'use client';

import { useEffect, useState } from 'react';

/**
 * useState, який персистить значення в sessionStorage.
 * Стан зберігається в межах вкладки браузера і відновлюється
 * після навігації між сторінками.
 */
export function usePersistedState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initialValue;
    try {
      const saved = window.sessionStorage.getItem(key);
      return saved !== null ? (JSON.parse(saved) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage errors (quota, privacy mode)
    }
  }, [key, value]);

  return [value, setValue] as const;
}
