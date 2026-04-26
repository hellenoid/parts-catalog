'use client';

import React, { createContext, useContext, useState, ReactNode } from 'react';

interface ImportProgress {
  current: number;
  total: number;
  message: string;
  section?: string; // Назва розділу (part-names, part-references, тощо)
}

interface ImportContextType {
  isImporting: boolean;
  importProgress: ImportProgress | null;
  startImport: (section?: string) => void;
  stopImport: () => void;
  updateProgress: (progress: ImportProgress) => void;
}

const ImportContext = createContext<ImportContextType | undefined>(undefined);

export function ImportProvider({ children }: { children: ReactNode }) {
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);

  const startImport = (section?: string) => {
    setIsImporting(true);
    setImportProgress({ current: 0, total: 0, message: '', section });
  };

  const stopImport = () => {
    setIsImporting(false);
    // Не скидаємо прогрес відразу, щоб користувач міг побачити завершення
    setTimeout(() => {
      setImportProgress(null);
    }, 1000);
  };

  const updateProgress = (progress: ImportProgress) => {
    setImportProgress(progress);
  };

  return (
    <ImportContext.Provider value={{ isImporting, importProgress, startImport, stopImport, updateProgress }}>
      {children}
    </ImportContext.Provider>
  );
}

export function useImportContext() {
  const context = useContext(ImportContext);
  if (!context) {
    throw new Error('useImportContext must be used within ImportProvider');
  }
  return context;
}

