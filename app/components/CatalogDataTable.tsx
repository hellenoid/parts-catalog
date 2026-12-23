'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  CircularProgress,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from '@mui/material';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ColumnDef,
  ColumnSizingState,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { Filters, FilterField, Part } from '../catalog/page-client';

const ROW_HEIGHT = 56;
const OVERSCAN = 10;
const COLUMN_WIDTHS_STORAGE_KEY = 'catalogColumnWidths';

export interface CatalogColumn {
  field: string;
  label: string;
  minWidth: number;
}

interface CatalogColumnMeta {
  original: CatalogColumn;
}

interface CatalogDataTableProps {
  parts: (Part | null)[];
  totalCount: number;
  isLoading: boolean;
  page: number;
  columns: readonly CatalogColumn[];
  isEditMode: boolean;
  filters: Filters;
  activeFilter: FilterField | null;
  setActiveFilter: (field: FilterField | null) => void;
  setActiveCell: (cell: { partId: string; field: string } | null) => void;
  activeCell: { partId: string; field: string } | null;
  renderFilterComponent: (column: CatalogColumn) => React.ReactElement;
  renderCell: (
    part: Part | null,
    column: CatalogColumn,
    colIndex: number,
    index: number,
  ) => React.ReactNode;
  getRowStyle?: (part: Part | null, index: number) => React.CSSProperties | undefined;
  handleRowClick: (part: Part, event?: React.MouseEvent) => void;
  onVisibleRangeChange: (startIndex: number, stopIndex: number) => void;
  onScroll?: (event: React.UIEvent<HTMLDivElement>) => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  height?: string;
  columnWidthsStorageKey?: string;
  enableColumnResizing?: boolean;
  showFilters?: boolean;
}

const CatalogDataTable: React.FC<CatalogDataTableProps> = ({
  parts,
  totalCount,
  isLoading,
  page,
  columns,
  isEditMode,
  filters,
  activeFilter,
  setActiveFilter,
  setActiveCell,
  activeCell,
  renderFilterComponent,
  renderCell,
  getRowStyle,
  handleRowClick,
  onVisibleRangeChange,
  onScroll,
  scrollContainerRef,
  height = 'calc(100vh - 200px)',
  columnWidthsStorageKey = COLUMN_WIDTHS_STORAGE_KEY,
  enableColumnResizing = true,
  showFilters = true,
}) => {
  const theme = useTheme();

  const columnDefs = useMemo<ColumnDef<Part | null, unknown>[]>(
    () =>
      columns.map((col) => ({
        id: col.field,
        header: col.label,
        size: col.minWidth,
        minSize: 20,
        meta: { original: col } as CatalogColumnMeta,
      })),
    [columns],
  );

  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>({});

  useLayoutEffect(() => {
    try {
      const saved = localStorage.getItem(columnWidthsStorageKey);
      const parsed = saved ? JSON.parse(saved) : {};
      setColumnSizing(parsed && typeof parsed === 'object' ? parsed : {});
    } catch {
      setColumnSizing({});
    }
  }, [columnWidthsStorageKey]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(columnWidthsStorageKey, JSON.stringify(columnSizing));
    }
  }, [columnSizing, columnWidthsStorageKey]);

  const table = useReactTable({
    data: parts,
    columns: columnDefs,
    state: { columnSizing },
    onColumnSizingChange: setColumnSizing,
    columnResizeMode: 'onChange',
    enableColumnResizing,
    getCoreRowModel: getCoreRowModel(),
  });

  const leafColumns = useMemo(() => table.getAllLeafColumns(), [table, columnDefs]);

  const getColumnMeta = (column: (typeof leafColumns)[number]): CatalogColumn =>
    (column.columnDef.meta as CatalogColumnMeta | undefined)?.original ?? {
      field: column.id,
      label: String(column.columnDef.header ?? ''),
      minWidth: column.columnDef.size ?? 100,
    };

  // Віртуалізація рядків: рендеримо лише видимий діапазон + overscan
  const rowVirtualizer = useVirtualizer({
    count: totalCount,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const visibleStart = virtualItems.length > 0 ? virtualItems[0].index : -1;
  const visibleEnd =
    virtualItems.length > 0 ? virtualItems[virtualItems.length - 1].index : -1;

  // Сповіщаємо батьківський компонент про видимий діапазон для підвантаження сторінок
  const lastRangeRef = useRef<{ start: number; end: number } | null>(null);
  useEffect(() => {
    if (visibleStart < 0 || visibleEnd < visibleStart) return;
    if (
      lastRangeRef.current?.start === visibleStart &&
      lastRangeRef.current?.end === visibleEnd
    ) {
      return;
    }
    lastRangeRef.current = { start: visibleStart, end: visibleEnd };
    onVisibleRangeChange(visibleStart, visibleEnd);
  }, [visibleStart, visibleEnd, onVisibleRangeChange]);

  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? rowVirtualizer.getTotalSize() -
        virtualItems[virtualItems.length - 1].end
      : 0;

  // Перетягування таблиці мишею (drag-to-scroll)
  const [isDragging, setIsDragging] = useState(false);
  // Після реального drag треба придушити наступний click, інакше відкриється картка товару
  const suppressClickRef = useRef(false);
  const [dragStart, setDragStart] = useState<{
    x: number;
    y: number;
    scrollTop: number;
    scrollLeft: number;
  }>({ x: 0, y: 0, scrollTop: 0, scrollLeft: 0 });

  const DRAG_CLICK_THRESHOLD = 4;

  const markDragIfMoved = (clientX: number, clientY: number) => {
    if (
      Math.abs(clientX - dragStart.x) > DRAG_CLICK_THRESHOLD ||
      Math.abs(clientY - dragStart.y) > DRAG_CLICK_THRESHOLD
    ) {
      suppressClickRef.current = true;
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0 && scrollContainerRef.current) {
      suppressClickRef.current = false;
      setIsDragging(true);
      setDragStart({
        x: e.clientX,
        y: e.clientY,
        scrollTop: scrollContainerRef.current.scrollTop,
        scrollLeft: scrollContainerRef.current.scrollLeft,
      });
      e.preventDefault();
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && scrollContainerRef.current) {
      markDragIfMoved(e.clientX, e.clientY);
      const deltaX = e.clientX - dragStart.x;
      const deltaY = e.clientY - dragStart.y;
      scrollContainerRef.current.scrollLeft = dragStart.scrollLeft - deltaX;
      scrollContainerRef.current.scrollTop = dragStart.scrollTop - deltaY;
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    // click спрацьовує одразу після mouseup — скидаємо прапорець із затримкою,
    // щоб встигнути його придушити, але не блокувати наступний клік
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
  };

  useEffect(() => {
    if (isDragging) {
      const handleGlobalMouseMove = (e: MouseEvent) => {
        if (scrollContainerRef.current) {
          markDragIfMoved(e.clientX, e.clientY);
          const deltaX = e.clientX - dragStart.x;
          const deltaY = e.clientY - dragStart.y;
          scrollContainerRef.current.scrollLeft = dragStart.scrollLeft - deltaX;
          scrollContainerRef.current.scrollTop = dragStart.scrollTop - deltaY;
        }
      };
      const handleGlobalMouseUp = () => {
        setIsDragging(false);
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      };
      document.addEventListener('mousemove', handleGlobalMouseMove);
      document.addEventListener('mouseup', handleGlobalMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleGlobalMouseMove);
        document.removeEventListener('mouseup', handleGlobalMouseUp);
      };
    }
  }, [isDragging, dragStart, scrollContainerRef]);

  const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'checkbox', 'supply'];
  // Транспортні поля редагуються лише для запчастин без прив'язки до донора
  const vehicleFields = ['brand', 'model', 'body', 'equipment', 'engine', 'year'];

  const renderBodyCell = (
    part: Part | null,
    column: CatalogColumn,
    colIndex: number,
    rowIndex: number,
    size: number,
  ) => {
    const isActiveCell = activeCell?.partId === part?._id && activeCell?.field === column.field;
    const isEditable = !nonEditableFields.includes(column.field)
      && !(!!part?.donorNumber && vehicleFields.includes(column.field));
    const isEditingCell = isEditMode && isActiveCell && isEditable;
    const stopForEdit = isEditMode && (isActiveCell || isEditable);
    const isOutOfStock = !!part?.availability && (part.availability.free ?? 0) === 0;
    const cellOpacity = isOutOfStock && column.field !== 'preview' ? 0.7 : 1;

    const isStickyColumn = column.field === 'itemNumber';

    return (
      <TableCell
        key={`cell-${part?._id ?? `loading-${rowIndex}`}-${column.field}-${colIndex}`}
        data-sticky-left={isStickyColumn ? 'true' : undefined}
        onMouseDown={(e) => {
          if (stopForEdit) {
            e.stopPropagation();
          }
        }}
        onClick={(e) => {
          if (stopForEdit) {
            e.stopPropagation();
          }
        }}
        sx={{
          p: 1,
          // Для sticky-стовпця фон має бути непрозорим, інакше контент "просвічуватиме"
          backgroundColor: isStickyColumn ? 'background.paper' : 'transparent',
          backgroundImage: isStickyColumn
            ? `linear-gradient(${theme.palette.action.hover}, ${theme.palette.action.hover})`
            : 'none',
          width: `${size}px !important`,
          minWidth: `${size}px !important`,
          maxWidth: `${size}px !important`,
          overflow: isEditMode || column.field === 'preview' ? 'visible' : 'hidden',
          position: isEditingCell ? 'relative' : 'static',
          zIndex: isEditingCell ? 30 : column.field === 'preview' ? 10 : 'auto',
          opacity: isEditingCell ? 1 : cellOpacity,
          transition: 'opacity 0.2s',
          '&:hover': {
            backgroundColor:
              column.field === 'itemNumber' ? 'action.hover' : 'transparent',
          },
        }}
      >
        {renderCell(part, column, colIndex, rowIndex)}
      </TableCell>
    );
  };

  const renderDataRow = (part: Part | null, rowIndex: number) => {
    const rowStyle = getRowStyle ? getRowStyle(part, rowIndex) : undefined;

    return (
      <TableRow
        ref={rowVirtualizer.measureElement}
        data-index={rowIndex}
        key={`row-${part?._id ?? `loading-${rowIndex}`}-${rowIndex}`}
        style={rowStyle}
        hover={true}
        onClick={() => {
          if (activeCell) return;
          if (part?._id) {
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
            cursor: part?._id ? 'pointer' : 'default',
          },
          cursor: part?._id ? 'pointer' : 'default',
          display: 'table-row',
        }}
      >
        {leafColumns.map((column, colIndex) => {
          const meta = getColumnMeta(column);
          return renderBodyCell(part, meta, colIndex, rowIndex, column.getSize());
        })}
      </TableRow>
    );
  };

  return (
    <Paper sx={{ width: '100%', overflow: 'visible' }}>
      <TableContainer
        ref={scrollContainerRef}
        sx={{
          height,
          position: 'relative',
          cursor: isDragging ? 'grabbing' : 'grab',
          userSelect: 'none',
          overflow: 'auto',
          '& .MuiTable-root': {
            thead: {
              '& tr': {
                th: {
                  position: 'sticky',
                  top: 0,
                  zIndex: 10,
                  backgroundColor: 'background.paper',
                  borderBottom: '2px solid',
                  borderBottomColor: 'divider',
                  // Нейтралізуємо синю рамку фокусу/hover на інпутах фільтрів
                  '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline, & .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderColor: theme.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.23)' : 'rgba(255, 255, 255, 0.23)',
                  },
                },
                // Кутова комірка: sticky і по вертикалі (top), і по горизонталі (left)
                'th[data-sticky-left]': {
                  left: 0,
                  zIndex: 12,
                },
              },
            },
            tbody: {
              // Закріплений стовпець itemNumber при горизонтальному скролі
              'td[data-sticky-left]': {
                position: 'sticky',
                left: 0,
                zIndex: 5,
              },
            },
          },
        }}
        onScroll={onScroll}
        onClickCapture={(e) => {
          // Після drag-to-scroll ігноруємо click, щоб не відкривалась картка товару
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            e.stopPropagation();
            e.preventDefault();
          }
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          const isEditingCellClick =
            target.closest('[data-editing-cell]') ||
            target.closest('[data-editing-actions]') ||
            target.closest('.MuiTextField-root') ||
            target.closest('.MuiInputBase-root') ||
            target.closest('.MuiInput-root') ||
            target.closest('.MuiSelect-root') ||
            target.closest('.MuiFormControl-root') ||
            target.closest('.MuiOutlinedInput-root') ||
            target.closest('input') ||
            target.closest('textarea');

          if (!isEditingCellClick) {
            setActiveCell(null);
          }

          const isFilterClick =
            target.closest('[data-filter-content]') ||
            target.closest('[data-filter-label]') ||
            target.closest('.MuiAutocomplete-root') ||
            target.closest('.MuiTextField-root') ||
            target.closest('button') ||
            target.closest('.MuiInputBase-root') ||
            target.closest('.MuiInput-root') ||
            target.closest('.MuiPopper-root') ||
            target.closest('[role="listbox"]');
          if (!isFilterClick) {
            setActiveFilter(null);
            setActiveCell(null);
          }
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <Table
          stickyHeader
          size="small"
          onClick={(e) => {
            const target = e.target as HTMLElement;
            const isEditingCellClick =
              target.closest('[data-editing-cell]') ||
              target.closest('[data-editing-actions]') ||
              target.closest('.MuiTextField-root') ||
              target.closest('.MuiInputBase-root') ||
              target.closest('.MuiInput-root') ||
              target.closest('.MuiSelect-root') ||
              target.closest('.MuiFormControl-root') ||
              target.closest('.MuiOutlinedInput-root') ||
              target.closest('input') ||
              target.closest('textarea') ||
              target.closest('tr') ||
              target.closest('td');

            if (!isEditingCellClick && activeCell) {
              if (target === e.currentTarget || target.tagName === 'TABLE') {
                setActiveCell(null);
              }
            }
          }}
          sx={{
            tableLayout: 'fixed',
            width: '100%',
            overflow: 'visible',
          }}
        >
          <TableHead sx={{ overflow: 'visible' }}>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow
                key={headerGroup.id}
                sx={{ backgroundColor: theme.palette.grey[200], overflow: 'visible' }}
              >
                {headerGroup.headers.map((header) => {
                  const column = header.column;
                  const meta = getColumnMeta(column);
                  const isFilterActive = activeFilter === meta.field;
                  const size = column.getSize();
                  const isResizing = column.getIsResizing();

                  return (
                    <TableCell
                      key={`header-${meta.field}`}
                      data-filter-cell={activeFilter === meta.field ? 'true' : 'false'}
                      data-sticky-left={meta.field === 'itemNumber' ? 'true' : undefined}
                      sx={{
                        width: `${size}px !important`,
                        minWidth: `${size}px !important`,
                        maxWidth: 'none',
                        p: 0.5,
                        minHeight: '64px',
                        height: '64px',
                        position: 'relative',
                        backgroundColor:
                          isFilterActive
                            ? 'background.paper !important'
                            : 'transparent',
                        fontWeight: 'normal',
                        borderBottom: '2px solid',
                        borderBottomColor: 'divider',
                        verticalAlign: 'middle',
                      }}
                      onClick={(e) => {
                        // Клік обробляє TableContainer (закриття фільтра/комірки)
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      {meta.field === 'preview' || meta.field === 'availability' || !showFilters ? (
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 'bold', fontSize: '1rem', whiteSpace: 'nowrap' }}
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          {meta.label}
                        </Typography>
                      ) : (
                        <Box
                          sx={{ display: 'flex', flexDirection: 'column', gap: isFilterActive ? 0.25 : 0.5 }}
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          <Typography
                            data-filter-label
                            variant="body2"
                            sx={{
                              fontWeight: isFilterActive ? 'normal' : 'bold',
                              fontSize: isFilterActive ? '0.7rem' : '1rem',
                              lineHeight: 1.2,
                              color: isFilterActive ? 'text.secondary' : undefined,
                              cursor: isFilterActive ? 'default' : 'pointer',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              transition: 'font-size 0.2s ease-in-out, line-height 0.2s ease-in-out, color 0.2s ease-in-out',
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isFilterActive) {
                                setActiveFilter(meta.field as FilterField);
                              }
                            }}
                          >
                            {meta.label}
                          </Typography>
                          {isFilterActive ? (
                            <Box
                              data-filter-content
                              sx={{
                                position: 'relative',
                                zIndex: 10,
                                // Комірки фільтрів без рамок і без тексту-підказки
                                '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
                                '& .MuiInputBase-input::placeholder': { color: 'transparent !important' },
                                // Уніфікована висота інпутів, щоб комірка не змінювала розмір
                                '& .MuiOutlinedInput-root': { height: '32px !important' },
                              }}
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {renderFilterComponent(meta)}
                            </Box>
                          ) : (
                            filters[meta.field as FilterField] && (
                              <Typography
                                variant="caption"
                                sx={{
                                  color: 'text.secondary',
                                  fontSize: '1.0rem',
                                  lineHeight: 1.2,
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  cursor: 'pointer',
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveFilter(meta.field as FilterField);
                                }}
                              >
                                {filters[meta.field as FilterField]}
                              </Typography>
                            )
                          )}
                        </Box>
                      )}
                      {enableColumnResizing && (
                      <Box
                        sx={{
                          position: 'absolute',
                          right: -5,
                          top: 0,
                          bottom: 0,
                          width: 10,
                          cursor: 'col-resize',
                          backgroundColor: 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          userSelect: 'none',
                          WebkitUserSelect: 'none',
                          '&:hover': {
                            backgroundColor: 'rgba(0, 0, 0, 0.1)',
                          },
                        }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          header.getResizeHandler()(e);
                        }}
                        onTouchStart={(e) => {
                          e.stopPropagation();
                          header.getResizeHandler()(e);
                        }}
                      >
                        <Box
                          sx={{
                            width: 2,
                            height: 20,
                            backgroundColor: isResizing ? 'primary.main' : '#ddd',
                            borderRadius: 1,
                          }}
                        />
                      </Box>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableHead>

          {parts.length === 0 && !isLoading ? (
            <TableBody>
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  sx={{
                    textAlign: 'center',
                    py: 8,
                    borderBottom: 'none',
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Typography variant="h6" color="text.secondary" sx={{ mb: 2 }}>
                      Нічого не знайдено
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Спробуйте змінити фільтри або пошуковий запит
                    </Typography>
                  </Box>
                </TableCell>
              </TableRow>
            </TableBody>
          ) : totalCount > 0 ? (
            <TableBody sx={{ overflow: 'visible' }}>
              {paddingTop > 0 && (
                <TableRow
                  aria-hidden
                  sx={{
                    height: paddingTop,
                    maxHeight: paddingTop,
                    visibility: 'hidden',
                    pointerEvents: 'none',
                  }}
                >
                  <TableCell
                    colSpan={leafColumns.length}
                    sx={{ p: 0, border: 'none', height: paddingTop, lineHeight: 0 }}
                  />
                </TableRow>
              )}
              {virtualItems.map((virtualItem) => {
                const rowIndex = virtualItem.index;
                const part = rowIndex < parts.length ? parts[rowIndex] : null;
                return renderDataRow(part, rowIndex);
              })}
              {paddingBottom > 0 && (
                <TableRow
                  aria-hidden
                  sx={{
                    height: paddingBottom,
                    maxHeight: paddingBottom,
                    visibility: 'hidden',
                    pointerEvents: 'none',
                  }}
                >
                  <TableCell
                    colSpan={leafColumns.length}
                    sx={{ p: 0, border: 'none', height: paddingBottom, lineHeight: 0 }}
                  />
                </TableRow>
              )}
            </TableBody>
          ) : (
            <TableBody sx={{ overflow: 'visible' }}>
              {isLoading && page === 0 ? (
                Array(25)
                  .fill({})
                  .map((_, index) => (
                    <TableRow
                      key={`loading-row-${index}`}
                      sx={{ backgroundColor: 'background.paper' }}
                    >
                      {columns.map((column) => {
                        const tableColumn = table.getColumn(column.field);
                        const size = tableColumn?.getSize() ?? column.minWidth;
                        const isStickyColumn = column.field === 'itemNumber';
                        return (
                          <TableCell
                            key={`loading-cell-${index}-${column.field}`}
                            data-sticky-left={isStickyColumn ? 'true' : undefined}
                            sx={{
                              p: 1,
                              backgroundColor: isStickyColumn ? 'background.paper' : 'transparent',
                              width: `${size}px !important`,
                              minWidth: `${size}px !important`,
                              maxWidth: 'none',
                            }}
                          >
                            <Skeleton animation="wave" />
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))
              ) : (
                parts
                  .filter((part) => part !== null)
                  .map((part, index) => {
                    return (
                      <TableRow
                        key={`row-${part!._id || `loading-${index}`}-${index}`}
                        hover={true}
                        onClick={() => part!._id && handleRowClick(part!)}
                        sx={{
                          backgroundColor: 'background.paper',
                          overflow: 'visible',
                          '&:hover': {
                            backgroundColor: `${theme.palette.action.hover} !important`,
                            cursor: part!._id ? 'pointer' : 'default',
                          },
                          cursor: part!._id ? 'pointer' : 'default',
                        }}
                      >
                        {columns.map((column, colIndex) => {
                          const tableColumn = table.getColumn(column.field);
                          const size = tableColumn?.getSize() ?? column.minWidth;
                          return renderBodyCell(part, column, colIndex, index, size);
                        })}
                      </TableRow>
                    );
                  })
              )}
            </TableBody>
          )}
        </Table>
      </TableContainer>

      {/* Overlay індикація завантаження */}
      {isLoading && page > 0 && (
        <Box
          sx={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: 'background.paper',
            borderTop: 1,
            borderColor: 'divider',
            py: 1,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 2,
          }}
        >
          <CircularProgress size={20} sx={{ mr: 1 }} />
          <Typography color="text.secondary" variant="body2">
            Завантаження...
          </Typography>
        </Box>
      )}
    </Paper>
  );
};

export default CatalogDataTable;
