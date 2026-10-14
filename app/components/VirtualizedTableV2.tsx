'use client';

import React, { useRef, useEffect, useMemo, useCallback, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { TableRow, TableCell, Box, Skeleton, TableBody, Collapse, IconButton } from '@mui/material';
import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';

interface VirtualizedTableV2Props {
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
  getRowHeight?: (item: any, index: number) => number;
  renderExpandedContent?: (item: any, index: number) => React.ReactNode;
  isRowExpanded?: (item: any, index: number) => boolean;
  handleExpandClick?: (item: any) => void;
  tableContainerRef?: React.RefObject<HTMLDivElement>;
}

const VirtualizedTableV2: React.FC<VirtualizedTableV2Props> = ({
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
  columnWidths,
  renderCell,
  onLoadRange,
  itemsPerPage = 20,
  getRowStyle,
  getRowHeight,
  renderExpandedContent,
  isRowExpanded,
  handleExpandClick,
  tableContainerRef: externalTableContainerRef,
}) => {
  const theme = useTheme();
  const internalTableContainerRef = useRef<HTMLDivElement>(null);
  const tableContainerRef = externalTableContainerRef || internalTableContainerRef;
  const loadedPagesRef = useRef<Set<number>>(new Set());
  const loadingPagesRef = useRef<Set<number>>(new Set>();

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

  // Функція для завантаження діапазону рядків
  const loadRange = useCallback((startIndex: number, stopIndex: number) => {
    const startPage = Math.floor(startIndex / itemsPerPage);
    const stopPage = Math.floor(stopIndex / itemsPerPage);

    const pagesToLoad: number[] = [];
    for (let p = Math.max(0, startPage - 1); p <= Math.min(stopPage + 1, Math.floor(totalCount / itemsPerPage)); p++) {
      if (!loadedPagesRef.current.has(p) && !loadingPagesRef.current.has(p)) {
        pagesToLoad.push(p);
        loadingPagesRef.current.add(p);
      }
    }

    if (pagesToLoad.length > 0) {
      requestAnimationFrame(() => {
        pagesToLoad.forEach((pageNum) => {
          onLoadRangeRef.current(pageNum * itemsPerPage, Math.min((pageNum + 1) * itemsPerPage - 1, totalCount - 1));
        });
      });
    }
  }, [itemsPerPage, totalCount]);

  // Визначаємо висоту рядка
  const rowVirtualizer = useVirtualizer({
    count: totalCount,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: useCallback((index: number) => {
      const item = items[index];
      if (getRowHeight) {
        return getRowHeight(item, index);
      }
      if (isRowExpanded && renderExpandedContent && item && isRowExpanded(item, index)) {
        return itemHeight + 100; // Базова висота + висота розкритого контенту
      }
      return itemHeight;
    }, [getRowHeight, isRowExpanded, renderExpandedContent, items, itemHeight]),
    overscan: 10,
  });

  // Завантажуємо дані при зміні видимого діапазону
  useEffect(() => {
    const range = rowVirtualizer.getVirtualItems();
    if (range.length > 0) {
      const start = range[0].index;
      const end = range[range.length - 1].index;
      loadRange(start, end);
    }
  }, [rowVirtualizer.getVirtualItems(), loadRange]);

  // Рендер рядка
  const Row = useCallback(({ index, item }: { index: number; item: any | null }) => {
    if (!item) {
      return (
        <TableRow
          sx={{
            backgroundColor: 'background.paper',
            display: 'table-row',
          }}
        >
          {columns.map((column, colIndex) => {
            const savedWidth = column.field in columnWidths ? columnWidths[column.field] : undefined;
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

    const rowStyle = getRowStyle ? getRowStyle(item, index) : undefined;
    const isExpanded = isRowExpanded ? isRowExpanded(item, index) : false;

    return (
      <>
        <TableRow
          style={rowStyle}
          hover={true}
          onClick={(e) => {
            if (activeCell) {
              return;
            }
            if (item && item._id) {
              handleRowClick(item);
            }
          }}
          sx={{
            backgroundColor: rowStyle?.backgroundColor || 'background.paper',
            borderLeft: rowStyle?.borderLeft || 'none',
            '&:hover': {
              backgroundColor: rowStyle?.backgroundColor 
                ? `${rowStyle.backgroundColor} !important` 
                : `${theme.palette.action.hover} !important`,
              cursor: item && item._id ? 'pointer' : 'default',
            },
            cursor: item && item._id ? 'pointer' : 'default',
            display: 'table-row',
          }}
        >
          {columns.map((column, colIndex) => {
            const savedWidth = column.field in columnWidths ? columnWidths[column.field] : undefined;
            const width = savedWidth && savedWidth >= 20 ? savedWidth : (column.minWidth ?? 100);
            
            // Додаємо кнопку розкриття в першу колонку
            if (colIndex === 0 && renderExpandedContent) {
              return (
                <TableCell
                  key={`cell-${item._id || `loading-${index}`}-${column.field}-${colIndex}`}
                  onMouseDown={(e) => {
                    const isActiveCell = activeCell?.partId === item._id && activeCell?.field === column.field;
                    const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'checkbox'];
                    const isEditable = !nonEditableFields.includes(column.field);
                    if (isActiveCell || isEditable) {
                      e.stopPropagation();
                    }
                  }}
                  onClick={(e) => {
                    const isActiveCell = activeCell?.partId === item._id && activeCell?.field === column.field;
                    const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'checkbox'];
                    const isEditable = !nonEditableFields.includes(column.field);
                    if (isActiveCell || isEditable) {
                      e.stopPropagation();
                    }
                  }}
                  sx={{
                    p: 1,
                    backgroundColor: column.field === 'itemNumber' ? 'action.hover' : 'transparent',
                    width: `${width}px !important`,
                    minWidth: `${width}px !important`,
                    maxWidth: 'none',
                    '&:hover': {
                      backgroundColor: column.field === 'itemNumber' ? 'action.hover' : 'transparent',
                    },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (handleExpandClick) {
                          handleExpandClick(item);
                        }
                      }}
                      sx={{
                        transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s',
                      }}
                    >
                      <ExpandMoreIcon fontSize="small" />
                    </IconButton>
                    {renderCell(item, column, colIndex, index)}
                  </Box>
                </TableCell>
              );
            }

            return (
              <TableCell
                key={`cell-${item._id || `loading-${index}`}-${column.field}-${colIndex}`}
                onMouseDown={(e) => {
                  const isActiveCell = activeCell?.partId === item._id && activeCell?.field === column.field;
                  const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'checkbox'];
                  const isEditable = !nonEditableFields.includes(column.field);
                  if (isActiveCell || isEditable) {
                    e.stopPropagation();
                  }
                }}
                onClick={(e) => {
                  const isActiveCell = activeCell?.partId === item._id && activeCell?.field === column.field;
                  const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'checkbox'];
                  const isEditable = !nonEditableFields.includes(column.field);
                  if (isActiveCell || isEditable) {
                    e.stopPropagation();
                  }
                }}
                sx={{
                  p: 1,
                  backgroundColor: column.field === 'itemNumber' ? 'action.hover' : 'transparent',
                  width: `${width}px !important`,
                  minWidth: `${width}px !important`,
                  maxWidth: 'none',
                  '&:hover': {
                    backgroundColor: column.field === 'itemNumber' ? 'action.hover' : 'transparent',
                  },
                }}
              >
                {renderCell(item, column, colIndex, index)}
              </TableCell>
            );
          })}
        </TableRow>
        {isExpanded && renderExpandedContent && (
          <TableRow>
            <TableCell colSpan={columns.length} sx={{ p: 0, border: 'none' }}>
              <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                <Box sx={{ p: 2, bgcolor: 'background.default' }}>
                  {renderExpandedContent(item, index)}
                </Box>
              </Collapse>
            </TableCell>
          </TableRow>
        )}
      </>
    );
  }, [items, columns, isEditMode, columnWidths, theme, handleRowClick, activeCell, activeCellValue, localChanges, renderCell, getRowStyle, isRowExpanded, renderExpandedContent]);

  const virtualItems = rowVirtualizer.getVirtualItems();

  return (
    <>
      {virtualItems.map((virtualRow) => {
        const item = items[virtualRow.index];
        return (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={rowVirtualizer.measureElement}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              transform: `translateY(${virtualRow.start}px)`,
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                <Row index={virtualRow.index} item={item} />
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
};

export default VirtualizedTableV2;
