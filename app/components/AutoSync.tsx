'use client';

import { useEffect, useState } from 'react';
import { formatDateTime } from '../lib/date-utils';

export default function AutoSync() {
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [nextSync, setNextSync] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('Очікування...');

  useEffect(() => {
    // Функція для виконання синхронізації
    async function performSync() {
      try {
        const response = await fetch('/api/auto-sync');
        const data = await response.json();

        if (data.error) {
          setStatus(`Помилка: ${data.error}`);
        } else {
          setStatus(data.message);
          if (data.timestamp) setLastSync(data.timestamp);
          if (data.nextSync) setNextSync(data.nextSync);
        }
      } catch (error) {
        setStatus("Помилка з'єднання");
      }
    }

    // Запускаємо синхронізацію кожні 30 секунд
    performSync();
    const interval = setInterval(performSync, 30000);

    // Прибираємо інтервал при розмонтуванні компонента
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed bottom-4 right-4 bg-white p-4 rounded-lg shadow-lg">
      <h3 className="text-lg font-semibold mb-2">Статус синхронізації</h3>
      <p className="text-sm text-gray-600">{status}</p>
      {lastSync && (
        <p className="text-xs text-gray-500">
          Остання синхронізація: {formatDateTime(lastSync)}
        </p>
      )}
      {nextSync && (
        <p className="text-xs text-gray-500">
          Наступна синхронізація: {formatDateTime(nextSync)}
        </p>
      )}
    </div>
  );
} 
