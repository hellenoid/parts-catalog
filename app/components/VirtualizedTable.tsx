'use client';

import React, { useRef, useEffect, useMemo, useCallback, useState } from 'react';
import { TableRow, TableCell, Box, Skeleton, TableBody, Collapse } from '@mui/material';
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
  onLoadRange: (startIndex: number, stopIndex: number) => void | Promise<void>;
  itemsPerPage?: number;
  getRowStyle?: (item: any, index: number) => React.CSSProperties | undefined;
  onColumnResize?: (column: string, newWidth: number) => void;
  getRowHeight?: (item: any, index: number) => number;
  renderExpandedContent?: (item: any, index: number) => React.ReactNode;
  isRowExpanded?: (item: any, index: number) => boolean;
  disableRowClick?: boolean;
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
  getRowHeight,
  renderExpandedContent,
  isRowExpanded,
  disableRowClick = false,
}) => {
  const theme = useTheme();
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const lastScrollTopRef = useRef(0); // Для відстеження змін скролу
  
  // Ініціалізуємо з мінімальним діапазоном, щоб уникнути проблем при великих totalCount
  const [visibleRange, setVisibleRange] = useState(() => {
    if (totalCount === 0) return { start: 0, end: 0 };
    const initialEnd = Math.min(totalCount - 1, 100); // Збільшено до 100 рядків на початку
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
    loadingPagesRef.current = new Set(
      [...loadingPagesRef.current].filter((pageNum) => !loadedPages.has(pageNum))
    );
  }, [items, itemsPerPage]);

  // Зберігаємо останню версію onLoadRange в ref
  const onLoadRangeRef = useRef(onLoadRange);
  useEffect(() => {
    onLoadRangeRef.current = onLoadRange;
  }, [onLoadRange]);

  // Функція для завантаження діапазону рядків
  const loadRange = useCallback((startIndex: number, stopIndex: number) => {
    if (totalCount <= 0) return;

    const startPage = Math.floor(startIndex / itemsPerPage);
    const stopPage = Math.floor(stopIndex / itemsPerPage);
    const lastPage = Math.floor((totalCount - 1) / itemsPerPage);

    // Завантажуємо сторінки, які ще не завантажені
    const pagesToLoad: number[] = [];
    for (let p = Math.max(0, startPage - 1); p <= Math.min(stopPage + 1, lastPage); p++) {
      if (!loadedPagesRef.current.has(p) && !loadingPagesRef.current.has(p)) {
        pagesToLoad.push(p);
        loadingPagesRef.current.add(p);
      }
    }

    if (pagesToLoad.length > 0) {
      // Завантажуємо сторінки з затримкою для зменшення "смикання"
      requestAnimationFrame(() => {
        pagesToLoad.forEach((pageNum) => {
          const pageStart = pageNum * itemsPerPage;
          const pageStop = Math.min((pageNum + 1) * itemsPerPage - 1, totalCount - 1);
          try {
            Promise.resolve(onLoadRangeRef.current(pageStart, pageStop)).finally(() => {
              loadingPagesRef.current.delete(pageNum);
            });
          } catch {
            loadingPagesRef.current.delete(pageNum);
          }
        });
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
                maxWidth: `${width}px !important`,
                overflow: 'hidden',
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
    const isExpanded = isRowExpanded ? isRowExpanded(part, index) : false;

    return (
      <>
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
            if (!disableRowClick && part && part._id) {
              handleRowClick(part);
            }
          }}
          sx={{
            backgroundColor: rowStyle?.backgroundColor || 'background.paper',
            overflow: 'visible',
            borderLeft: rowStyle?.borderLeft || 'none',
            '&:hover': {
              backgroundColor: rowStyle?.backgroundColor
                ? `${rowStyle.backgroundColor} !important`
                : `${theme.palette.action.hover} !important`,
              cursor: part && part._id && !disableRowClick ? 'pointer' : 'default',
            },
            cursor: part && part._id && !disableRowClick ? 'pointer' : 'default',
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
                  // або для редагованих полів в режимі редагування, щоб активувати редагування
                  const isActiveCell = activeCell?.partId === part._id && activeCell?.field === column.field;
                  const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'checkbox'];
                  const isEditable = !nonEditableFields.includes(column.field);
                  if (isEditMode && (isActiveCell || isEditable)) {
                    e.stopPropagation();
                  }
                  // Для preview не зупиняємо події, щоб hover працював
                }}
                onClick={(e) => {
                  // Зупиняємо поширення для активної комірки (яка містить TextField/Select)
                  // або для редагованих полів в режимі редагування, щоб активувати редагування
                  const isActiveCell = activeCell?.partId === part._id && activeCell?.field === column.field;
                  const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'checkbox'];
                  const isEditable = !nonEditableFields.includes(column.field);
                  if (isEditMode && (isActiveCell || isEditable)) {
                    e.stopPropagation();
                  }
                  // Для preview не зупиняємо події, щоб hover працював
                }}
                sx={{
                  p: 1,
                  backgroundColor: column.field === 'itemNumber' ? 'action.hover' : 'transparent',
                  width: `${width}px !important`,
                  minWidth: `${width}px !important`,
                  maxWidth: `${width}px !important`,                  
                  overflow: (isEditMode || column.field === 'preview') ? 'visible' : 'hidden',
                  position: 'static',
                  zIndex: column.field === 'preview' ? 10 : 'auto',
                  '&:hover': {
                    backgroundColor: column.field === 'itemNumber' ? 'action.hover' : 'transparent',
                  },
                }}
              >
                {renderCell(part, column, colIndex, index)}
              </TableCell>
            );
          })}
        </TableRow>
        {isExpanded && renderExpandedContent && (
          <TableRow>
            <TableCell colSpan={columns.length} sx={{ p: 0, border: 'none' }}>
              <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                <Box sx={{ p: 2, bgcolor: 'background.default' }}>
                  {renderExpandedContent(part, index)}
                </Box>
              </Collapse>
            </TableCell>
          </TableRow>
        )}
      </>
    );
  }, [items, columns, isEditMode, columnWidths, theme, handleRowClick, activeCell, activeCellValue, localChanges, renderCell, getRowStyle, isRowExpanded, renderExpandedContent]);

  // Ініціалізуємо видимий діапазон при монтуванні та зміні totalCount
  useEffect(() => {
    if (totalCount === 0) return;
    
    // Обмежуємо початковий діапазон до розумного розміру (не більше 50 рядків)
    const visibleRowsCount = Math.ceil(containerHeight / itemHeight);
    const initialEnd = Math.min(totalCount - 1, visibleRowsCount + 5); // Тільки трохи більше видимих
    setVisibleRange({ start: 0, end: initialEnd });
    // Викликаємо loadRange через requestAnimationFrame для кращої продуктивності
    requestAnimationFrame(() => {
      loadRange(0, initialEnd);
    });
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

      // Перевіряємо, чи зміна скролу значна (щоб уникнути дрібних оновлень)
      const scrollDelta = Math.abs(scrollTop - lastScrollTopRef.current);
      if (scrollDelta < 5) { // Поріг 5px для ігнорування дрібних змін
        return;
      }
      lastScrollTopRef.current = scrollTop;

      // Зменшуємо буфер для меншого "смикання"
      const buffer = 20;

      // Обчислюємо видимий діапазон на основі scrollTop (приблизно, з фіксованою висотою)
      const start = Math.max(0, Math.floor(scrollTop / itemHeight) - buffer);
      const end = Math.min(totalCount - 1, Math.ceil((scrollTop + clientHeight) / itemHeight) + buffer);

      // Перевіряємо чи діапазон валідний
      if (start < 0 || end < start || end >= totalCount) return;

      setVisibleRange(prev => {
        // Оновлюємо тільки якщо діапазон змінився значно (щоб уникнути дрібних оновлень)
        const threshold = 5; // Поріг для ігнорування дрібних змін
        if (Math.abs(prev.start - start) > threshold || Math.abs(prev.end - end) > threshold) {
          return { start, end };
        }
        return prev;
      });
    };

    const tableContainer = tbody.closest('.MuiTableContainer-root');
    if (tableContainer) {
      // Використовуємо простий throttle за допомогою requestAnimationFrame
      let rafId: number | null = null;

      const throttledHandleScroll = () => {
        if (rafId === null) {
          rafId = requestAnimationFrame(() => {
            handleScroll();
            rafId = null;
          });
        }
      };

      tableContainer.addEventListener('scroll', throttledHandleScroll, { passive: true });
      // Викликаємо одразу для початкового завантаження
      handleScroll();

      return () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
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

  // Ширини стовпців для table-layout: fixed.
  // Важливо: перший рядок таблиці задає ширини; spacer без width ламає розкладку при скролі.
  const getColumnWidth = useCallback((column: { field: string; minWidth: number }) => {
    const savedWidth = column.field in columnWidths ? columnWidths[column.field] : undefined;
    return savedWidth && savedWidth >= 20 ? savedWidth : (column.minWidth ?? 100);
  }, [columnWidths]);

  const renderWidthCells = useCallback((keyPrefix: string) => (
    columns.map((column) => {
      const width = getColumnWidth(column);
      return (
        <TableCell
          key={`${keyPrefix}-${column.field}`}
          sx={{
            width: `${width}px !important`,
            minWidth: `${width}px !important`,
            maxWidth: `${width}px !important`,
            p: 0,
            border: 'none',
            height: 0,
            lineHeight: 0,
            overflow: 'hidden',
          }}
        />
      );
    })
  ), [columns, getColumnWidth]);

  // Рендер видимих рядків
  // Додаємо activeCell, activeCellValue, localChanges до залежностей, щоб рядки ре-рендерилися при редагуванні
  const visibleRows = useMemo(() => {
    const rows: React.ReactNode[] = [];

    // Завжди перший рядок — фіксує ширини стовпців незалежно від скролу
    rows.push(
      <TableRow
        key="col-widths"
        aria-hidden
        sx={{
          height: 0,
          maxHeight: 0,
          visibility: 'collapse',
          pointerEvents: 'none',
        }}
      >
        {renderWidthCells('col-width')}
      </TableRow>
    );

    // Розраховуємо висоту верхнього spacer з урахуванням динамічної висоти
    let topSpacerHeight = 0;
    for (let i = 0; i < visibleRange.start; i++) {
      const item = items[i];
      if (getRowHeight) {
        topSpacerHeight += getRowHeight(item, i);
      } else {
        topSpacerHeight += itemHeight;
      }
    }

    if (topSpacerHeight > 0) {
      rows.push(
        <TableRow key="spacer-top" style={{ height: topSpacerHeight, visibility: 'hidden', pointerEvents: 'none' }}>
          {renderWidthCells('spacer-top')}
        </TableRow>
      );
    }

    // Додаємо видимі рядки
    for (let i = visibleRange.start; i <= visibleRange.end && i < totalCount; i++) {
      rows.push(
        <Row key={`row-${i}`} index={i} style={{}} />
      );
    }

    // Розраховуємо висоту нижнього spacer з урахуванням динамічної висоти
    let bottomSpacerHeight = 0;
    for (let i = visibleRange.end + 1; i < totalCount; i++) {
      const item = items[i];
      if (getRowHeight) {
        bottomSpacerHeight += getRowHeight(item, i);
      } else {
        bottomSpacerHeight += itemHeight;
      }
    }

    if (bottomSpacerHeight > 0) {
      rows.push(
        <TableRow key="spacer-bottom" style={{ height: bottomSpacerHeight, visibility: 'hidden', pointerEvents: 'none' }}>
          {renderWidthCells('spacer-bottom')}
        </TableRow>
      );
    }

    return rows;
  }, [visibleRange, items, totalCount, itemHeight, columns, Row, activeCell, activeCellValue, localChanges, isEditMode, renderCell, getRowHeight, renderWidthCells]);

  return (
    <TableBody ref={tbodyRef}>
      {visibleRows}
    </TableBody>
  );
};

export default VirtualizedTable;

