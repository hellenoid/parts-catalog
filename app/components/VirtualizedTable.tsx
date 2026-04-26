'use client';

import React, { useRef, useEffect, useMemo, useCallback, useState } from 'react';
import { TableRow, TableCell, Box, Skeleton, TableBody } from '@mui/material';
import { useTheme } from '@mui/material/styles';

interface VirtualizedTableProps {
  items: (any | null)[];
  totalCount: number;
  itemHeight: number;
  containerHeight: number;
  columns: readonly { field: string; label: string; minWidth: number }[];
  isSimpleView: boolean;
  isEditMode: boolean;
  isLoading: boolean;
  localChanges: Record<string, Record<string, any>>;
  activeCell: { partId: string; field: string } | null;
  activeCellValue: string;
  setActiveCell: (cell: { partId: string; field: string } | null) => void;
  setActiveCellValue: (value: string) => void;
  setLocalChanges: React.Dispatch<React.SetStateAction<Record<string, Record<string, any>>>>;
  savePartField: (partId: string, field: string, value: string) => Promise<void>;
  handleRowClick: (part: any) => void;
  handleNumberClick: (value: string, field: string) => (e: React.MouseEvent) => void;
  columnWidths: Record<string, number>;
  renderCell: (part: any | null, column: { field: string; label: string; minWidth: number }, colIndex: number, index: number) => React.ReactNode;
  onLoadRange: (startIndex: number, stopIndex: number) => void;
  itemsPerPage?: number;
  getRowStyle?: (item: any, index: number) => React.CSSProperties | undefined;
  onColumnResize?: (column: string, newWidth: number) => void;
}

const VirtualizedTable: React.FC<VirtualizedTableProps> = ({
  items,
  totalCount,
  itemHeight,
  containerHeight,
  columns,
  isSimpleView,
  isEditMode,
  isLoading,
  localChanges,
  activeCell,
  activeCellValue,
  setActiveCell,
  setActiveCellValue,
  setLocalChanges,
  savePartField,
  handleRowClick,
  handleNumberClick,
  columnWidths,
  renderCell,
  onLoadRange,
  itemsPerPage = 20,
  getRowStyle,
}) => {
  const theme = useTheme();
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  
  // Ініціалізуємо з мінімальним діапазоном, щоб уникнути проблем при великих totalCount
  const [visibleRange, setVisibleRange] = useState(() => {
    if (totalCount === 0) return { start: 0, end: 0 };
    const initialEnd = Math.min(totalCount - 1, 50); // Збільшено до 50 рядків на початку
    return { start: 0, end: initialEnd };
  });
  const loadedPagesRef = useRef<Set<number>>(new Set());
  const loadingPagesRef = useRef<Set<number>>(new Set());

  // Визначаємо які сторінки вже завантажені
  useEffect(() => {
    const loadedPages = new Set<number>();
    for (let i = 0; i < items.length; i += itemsPerPage) {
      const pageNum = Math.floor(i / itemsPerPage);
      const pageStart = pageNum * itemsPerPage;
      const pageEnd = Math.min((pageNum + 1) * itemsPerPage, items.length);
      const isPageLoaded = pageStart < items.length && 
        items.slice(pageStart, pageEnd).every(item => item !== null && item !== undefined);
      if (isPageLoaded) {
        loadedPages.add(pageNum);
      }
    }
    loadedPagesRef.current = loadedPages;
  }, [items, itemsPerPage]);

  // Зберігаємо останню версію onLoadRange в ref
  const onLoadRangeRef = useRef(onLoadRange);
  useEffect(() => {
    onLoadRangeRef.current = onLoadRange;
  }, [onLoadRange]);

  // Зберігаємо останню версію renderCell в ref, щоб уникнути ре-рендерів при зміні activeCell
  const renderCellRef = useRef(renderCell);
  // Оновлюємо ref синхронно при зміні renderCell або isEditMode
  renderCellRef.current = renderCell;

  // Функція для завантаження діапазону рядків
  const loadRange = useCallback((startIndex: number, stopIndex: number) => {
    const startPage = Math.floor(startIndex / itemsPerPage);
    const stopPage = Math.floor(stopIndex / itemsPerPage);

    // Завантажуємо сторінки, які ще не завантажені
    const pagesToLoad: number[] = [];
    for (let p = Math.max(0, startPage - 1); p <= Math.min(stopPage + 1, Math.floor(totalCount / itemsPerPage)); p++) {
      if (!loadedPagesRef.current.has(p) && !loadingPagesRef.current.has(p)) {
        pagesToLoad.push(p);
        loadingPagesRef.current.add(p);
      }
    }

    if (pagesToLoad.length > 0) {
      // Завантажуємо всі сторінки паралельно без затримок для швидшого завантаження
      pagesToLoad.forEach((pageNum) => {
        onLoadRangeRef.current(pageNum * itemsPerPage, Math.min((pageNum + 1) * itemsPerPage - 1, totalCount - 1));
      });
    }
  }, [itemsPerPage, totalCount]);

  // Рендер рядка
  const Row = useCallback(({ index, style }: { index: number; style: React.CSSProperties }) => {
    const part = items[index];

    // Якщо рядок ще не завантажений, показуємо скелетон
    if (!part) {
      return (
              <TableRow
                style={style}
                sx={{
                  backgroundColor: 'background.paper',
                  display: 'table-row',
                }}
              >
          {columns.map((column, colIndex) => {
            const savedWidth = column.field in columnWidths ? columnWidths[column.field] : undefined;
            // Перевіряємо, чи ширина не занадто мала (менше 20px), якщо так - використовуємо minWidth
            const width = savedWidth && savedWidth >= 20 ? savedWidth : (column.minWidth ?? 100);
            return (
            <TableCell
              key={`loading-cell-${index}-${column.field}-${colIndex}`}
              sx={{
                p: 1,
                backgroundColor: 'transparent',
                width: `${width}px !important`,
                minWidth: `${width}px !important`,
                maxWidth: 'none',
              }}
            >
              <Skeleton animation="wave" />
            </TableCell>
            );
          })}
        </TableRow>
      );
    }

    const rowStyle = getRowStyle ? getRowStyle(part, index) : undefined;
    
    return (
      <TableRow
        style={rowStyle}
        hover={true}
        onClick={(e) => {
          // Не викликаємо handleRowClick, якщо є активна комірка (клік обробить TableContainer або document)
          // Але не зупиняємо поширення, щоб подія могла дійти до TableContainer
          if (activeCell) {
            // Не викликаємо handleRowClick, але дозволяємо події поширюватися далі
            return;
          }
          if (part && part._id) {
            handleRowClick(part);
          }
        }}
        sx={{
          backgroundColor: rowStyle?.backgroundColor || 'background.paper',
          borderLeft: rowStyle?.borderLeft || 'none',
          '&:hover': {
            backgroundColor: rowStyle?.backgroundColor 
              ? `${rowStyle.backgroundColor} !important` 
              : `${theme.palette.action.hover} !important`,
            cursor: part && part._id ? 'pointer' : 'default',
          },
          cursor: part && part._id ? 'pointer' : 'default',
          display: 'table-row',
        }}
      >
        {columns.map((column, colIndex) => {
          const savedWidth = column.field in columnWidths ? columnWidths[column.field] : undefined;
          // Перевіряємо, чи ширина не занадто мала (менше 20px), якщо так - використовуємо minWidth
          const width = savedWidth && savedWidth >= 20 ? savedWidth : (column.minWidth ?? 100);
          return (
          <TableCell
            key={`cell-${part._id || `loading-${index}`}-${column.field}-${colIndex}`}
            onMouseDown={(e) => {
              // Зупиняємо поширення для активної комірки (яка містить TextField/Select) 
              // або для редагованих полів, щоб активувати редагування
              const isActiveCell = activeCell?.partId === part._id && activeCell?.field === column.field;
              const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview'];
              const isEditable = !nonEditableFields.includes(column.field);
              if (isActiveCell || isEditable) {
                e.stopPropagation();
              }
              // Для preview не зупиняємо події, щоб hover працював
            }}
            onClick={(e) => {
              // Зупиняємо поширення для активної комірки (яка містить TextField/Select)
              // або для редагованих полів, щоб активувати редагування
              const isActiveCell = activeCell?.partId === part._id && activeCell?.field === column.field;
              const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview'];
              const isEditable = !nonEditableFields.includes(column.field);
              if (isActiveCell || isEditable) {
                e.stopPropagation();
              }
              // Для preview не зупиняємо події, щоб hover працював
            }}
            sx={{
              p: 1,
              backgroundColor: column.field === 'itemNumber' ? 'grey.200' : 'transparent',
              width: `${width}px !important`,
              minWidth: `${width}px !important`,
              maxWidth: 'none',
              '&:hover': {
                backgroundColor: column.field === 'itemNumber' ? 'grey.200' : 'transparent',
              },
            }}
          >
            {renderCellRef.current(part, column, colIndex, index)}
          </TableCell>
          );
        })}
      </TableRow>
    );
  }, [items, columns, isEditMode, columnWidths, theme, handleRowClick, activeCell, activeCellValue, localChanges]);

  // Ініціалізуємо видимий діапазон при монтуванні та зміні totalCount
  useEffect(() => {
    if (totalCount === 0) return;
    
    // Обмежуємо початковий діапазон до розумного розміру (не більше 50 рядків)
    const visibleRowsCount = Math.ceil(containerHeight / itemHeight);
    const initialEnd = Math.min(totalCount - 1, visibleRowsCount + 5); // Тільки трохи більше видимих
    setVisibleRange({ start: 0, end: initialEnd });
    // Викликаємо loadRange через setTimeout, щоб уникнути проблем з залежностями
    setTimeout(() => {
      loadRange(0, initialEnd);
    }, 0);
  }, [totalCount, containerHeight, itemHeight, loadRange]); // Додаємо loadRange

  // Зберігаємо останню версію loadRange в ref
  const loadRangeRef = useRef(loadRange);
  useEffect(() => {
    loadRangeRef.current = loadRange;
  }, [loadRange]);

  // Обробка прокрутки
  useEffect(() => {
    const tbody = tbodyRef.current;
    if (!tbody || totalCount === 0) return;

    const handleScroll = () => {
      const tableContainer = tbody.closest('.MuiTableContainer-root');
      if (!tableContainer) return;

      const scrollTop = (tableContainer as HTMLElement).scrollTop || 0;
      const clientHeight = (tableContainer as HTMLElement).clientHeight || containerHeight;
      const scrollHeight = (tableContainer as HTMLElement).scrollHeight || 0;
      
      // Збільшуємо буфер для кращого завантаження при прокрутці
      const buffer = 20; // Збільшено з 10 до 20 для кращої продуктивності
      
      // Обчислюємо видимий діапазон на основі scrollTop
      const start = Math.max(0, Math.floor(scrollTop / itemHeight) - buffer);
      const end = Math.min(totalCount - 1, Math.ceil((scrollTop + clientHeight) / itemHeight) + buffer);
      
      // Перевіряємо чи діапазон валідний
      if (start < 0 || end < start || end >= totalCount) return;
      
      setVisibleRange(prev => {
        // Оновлюємо тільки якщо діапазон змінився
        if (prev.start !== start || prev.end !== end) {
          return { start, end };
        }
        return prev;
      });
    };

    const tableContainer = tbody.closest('.MuiTableContainer-root');
    if (tableContainer) {
      // Використовуємо простий throttle для оптимізації
      let lastScrollTime = 0;
      let timeoutId: NodeJS.Timeout | null = null;
      const throttleDelay = 50; // Зменшено до 50мс для швидшого реагування
      
      const throttledHandleScroll = () => {
        const now = Date.now();
        if (now - lastScrollTime >= throttleDelay) {
          lastScrollTime = now;
          handleScroll();
          // Очищаємо timeout якщо він був встановлений
          if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
        } else {
          // Якщо не пройшло достатньо часу, викликаємо через setTimeout
          if (!timeoutId) {
            timeoutId = setTimeout(() => {
              handleScroll();
              timeoutId = null;
              lastScrollTime = Date.now();
            }, throttleDelay - (now - lastScrollTime));
          }
        }
      };

      tableContainer.addEventListener('scroll', throttledHandleScroll, { passive: true });
      // Викликаємо одразу для початкового завантаження
      handleScroll();
      
      return () => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        tableContainer.removeEventListener('scroll', throttledHandleScroll);
      };
    }
  }, [itemHeight, containerHeight, totalCount]);

  // Завантажуємо дані при зміні видимого діапазону
  useEffect(() => {
    if (visibleRange.start >= 0 && visibleRange.end >= visibleRange.start && totalCount > 0) {
      // Викликаємо loadRange після оновлення стану
      loadRangeRef.current(visibleRange.start, visibleRange.end);
    }
  }, [visibleRange.start, visibleRange.end, totalCount]);

  // Рендер видимих рядків
  // Додаємо activeCell, activeCellValue, localChanges до залежностей, щоб рядки ре-рендерилися при редагуванні
  const visibleRows = useMemo(() => {
    const rows: React.ReactNode[] = [];
    
    // Додаємо один великий spacer перед видимими для правильного скролу
    if (visibleRange.start > 0) {
      const spacerHeight = visibleRange.start * itemHeight;
      rows.push(
        <TableRow key="spacer-top" style={{ height: spacerHeight, visibility: 'hidden', pointerEvents: 'none' }}>
          {columns.map((column) => (
            <TableCell key={`spacer-top-${column.field}`} />
          ))}
        </TableRow>
      );
    }
    
    // Додаємо видимі рядки
    for (let i = visibleRange.start; i <= visibleRange.end && i < totalCount; i++) {
      rows.push(
        <Row key={`row-${i}`} index={i} style={{}} />
      );
    }
    
    // Додаємо один великий spacer після видимих для правильного скролу
    const remainingRows = totalCount - visibleRange.end - 1;
    if (remainingRows > 0) {
      const spacerHeight = remainingRows * itemHeight;
      rows.push(
        <TableRow key="spacer-bottom" style={{ height: spacerHeight, visibility: 'hidden', pointerEvents: 'none' }}>
          {columns.map((column) => (
            <TableCell key={`spacer-bottom-${column.field}`} />
          ))}
        </TableRow>
      );
    }
    
    return rows;
  }, [visibleRange, items, totalCount, itemHeight, columns, Row, activeCell, activeCellValue, localChanges, isEditMode, renderCell]);

  return (
    <TableBody ref={tbodyRef}>
      {visibleRows}
    </TableBody>
  );
};

export default VirtualizedTable;

