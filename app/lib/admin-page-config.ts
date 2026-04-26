import { CSSProperties } from 'react';
import { formatDate as formatDateWithTimezone } from './date-utils';

// Загальні параметри для адмін-сторінок з таблицями
export const ADMIN_PAGE_CONFIG = {
  // Висота сторінки - повний екран без прокрутки
  pageHeight: '100vh',
  
  // Стилі для основного контейнера
  containerStyles: {
    height: '100vh',
    display: 'flex',
    flexDirection: 'column' as const,
    overflow: 'hidden'
  },
  
  // Стилі для AppBar (заголовок)
  appBarStyles: {
    flexShrink: 0
  },
  
  // Стилі для основного контенту
  contentStyles: {
    flex: 1,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column' as const,
    py: 1, // Зменшено padding
    pt: 1 // paddingTop 8px
  },
  
  // Стилі для Paper (контейнер таблиці)
  paperStyles: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column' as const,
    overflow: 'hidden'
  },
  
  // Стилі для TableContainer
  tableContainerStyles: {
    flex: 1,
    maxHeight: 'calc(100vh - 320px)', // AppBar (64px) + pt (8px) + py (8px) + картки (120px) + фільтри (120px)
    overflow: 'auto',
    position: 'relative' as const
  },
  
  // Параметри пагінації
  pagination: {
    defaultLimit: 20,
    loadMoreThreshold: 100 // px від кінця для завантаження наступної сторінки
  },
  
  // Стилі для пошуку (приховується на мобільних)
  searchStyles: {
    display: { xs: 'none', md: 'flex' },
    flexDirection: 'column' as const,
    gap: 2,
    mb: 2
  },
  
  // Стилі для мобільного пошуку (кнопка розгортання)
  mobileSearchStyles: {
    display: { xs: 'flex', md: 'none' },
    mb: 2
  },
  
  // Стилі для розгорнутого пошуку на мобільних
  expandedSearchStyles: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 2,
    mb: 2,
    p: 2,
    backgroundColor: 'background.paper',
    borderRadius: 1,
    boxShadow: 1
  },
  
  // Стилі для кнопок дій
  actionButtonsStyles: {
    display: 'flex',
    gap: 1,
    mb: 2,
    flexWrap: 'wrap' as const
  },
  
  // Стилі для індикатора завантаження
  loadingStyles: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    py: 2
  },
  
  // Стилі для повідомлення "Немає даних"
  noDataStyles: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    py: 4,
    color: 'text.secondary'
  }
};

// Універсальні функції для адмін-сторінок
export const ADMIN_PAGE_UTILS = {
  // Створення унікального ключа для рядків таблиці
  createTableRowKey: (id: string, index: number) => `${id}-${index}`,
  
  // Обробка помилок API
  handleApiError: (error: any, setSnackbar: (snackbar: any) => void) => {
    setSnackbar({
      open: true,
      message: 'Помилка завантаження даних',
      severity: 'error'
    });
  },
  
  // Форматування дати для відображення (з урахуванням часового поясу)
  formatDate: formatDateWithTimezone,
  
  // Валідація обов'язкових полів
  validateRequiredFields: (fields: Record<string, any>, requiredFields: string[]) => {
    const missingFields = requiredFields.filter(field => !fields[field]);
    return {
      isValid: missingFields.length === 0,
      missingFields
    };
  },
  
  // Очищення форми
  resetForm: (setFormData: (data: any) => void, initialData: any) => {
    setFormData(initialData);
  }
};

// Типи для адмін-сторінок
export interface AdminPageProps {
  userPermissions?: any;
  permissionsLoading?: boolean;
}

export interface TableData {
  _id: string;
  [key: string]: any;
}

export interface PaginationState {
  page: number;
  hasMore: boolean;
  isLoadingMore: boolean;
  totalCount: number;
}

export interface SearchState {
  searchTerm: string;
  selectedCategory?: string;
  selectedGroup?: string;
  [key: string]: any;
}

// Хук для пагінації
export const usePagination = () => {
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  
  const loadMore = (fetchFunction: (pageNum: number, reset: boolean) => Promise<void>) => {
    if (!isLoadingMore && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchFunction(nextPage, false);
    }
  };
  
  const resetPagination = () => {
    setPage(1);
    setHasMore(true);
    setIsLoadingMore(false);
    setTotalCount(0);
  };
  
  return {
    page,
    setPage,
    hasMore,
    setHasMore,
    isLoadingMore,
    setIsLoadingMore,
    totalCount,
    setTotalCount,
    loadMore,
    resetPagination
  };
};

// Хук для пошуку
export const useSearch = (initialState: SearchState = { searchTerm: '' }) => {
  const [searchState, setSearchState] = useState<SearchState>(initialState);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  
  const updateSearch = (field: string, value: any) => {
    setSearchState(prev => ({ ...prev, [field]: value }));
  };
  
  const resetSearch = () => {
    setSearchState(initialState);
  };
  
  const toggleSearchExpansion = () => {
    setIsSearchExpanded(prev => !prev);
  };
  
  return {
    searchState,
    setSearchState,
    isSearchExpanded,
    setIsSearchExpanded,
    updateSearch,
    resetSearch,
    toggleSearchExpansion
  };
};

// Імпорт useState для хуків
import { useState } from 'react';
