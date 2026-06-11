'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { useRouter } from 'next/navigation';
import { formatDate } from '../../lib/date-utils';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy, rectSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Box,
  Container,
  Typography,
  Button,
  Paper,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Autocomplete,
  Chip,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Divider,
  CircularProgress,
  RadioGroup,
  Radio,
  Checkbox,
  FormControlLabel
} from '@mui/material';
import {
  Add as AddIcon,
  Save as SaveIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Settings as SettingsIcon,
  Help as HelpIcon,
  Download as DownloadIcon,
  Close as CloseIcon,
  TableView as TableViewIcon,
  ContentCopy as ContentCopyIcon
} from '@mui/icons-material';

interface ColumnMapping {
  _id?: string;
  name: string; // Назва маппінгу (наприклад, "Export для Site A")
  targetColumn: string; // Назва стовпця в цільовому CSV
  sourceColumns: string[]; // Масив колонок з нашої бази
  mergeStrategy?: 'concat' | 'concat-space' | 'concat-comma' | 'first' | 'last' | 'custom' | 'or'; // Як об'єднувати
  customSeparator?: string; // Власний роздільник для стратегії custom
  orPriority?: string; // Пріоритет джерел для стратегії OR
  staticValue?: string; // Статичне значення для всіх рядків
  valueReplacements?: Record<string, string>; // Заміни значень (China=Китай)
  _inputValue?: string; // Тимчасове значення для поля замін
  transform?: string; // JS функція для трансформації (опціонально)
  description?: string;
  excludeRowIfValue?: boolean; // Чи виключати рядок, якщо значення цього маппінгу дорівнює excludeRowValue
  excludeRowValue?: string; // Значення для виключення (за замовчуванням "0")
}

interface ExportConfig {
  _id?: string;
  name: string;
  description: string;
  columnMappings: ColumnMapping[];
  createdAt?: string;
  updatedAt?: string;
}

// Компонент для сортування чипів
function SortableChip({ 
  id, 
  label, 
  title, 
  sx,
  onDelete
}: { 
  id: string; 
  label: string; 
  title: string; 
  sx?: any;
  onDelete?: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || undefined,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <Chip
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      label={label}
      size="small"
      title={title}
      onDelete={onDelete}
      deleteIcon={<CloseIcon fontSize="small" />}
      sx={{ ...sx, cursor: 'grab', '&:active': { cursor: 'grabbing' }, pointerEvents: isDragging ? 'none' : 'auto' }}
    />
  );
}

// Компонент для сортування маппінгів
function SortableMappingItem({ 
  id, 
  children,
  index,
  onDelete
}: { 
  id: string; 
  children: React.ReactNode;
  index: number;
  onDelete?: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || undefined,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <Paper sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: isDragging ? 'grabbing' : 'grab' }} {...attributes} {...listeners}>
            <Typography variant="subtitle2">Маппінг {index}</Typography>
          </Box>
          <IconButton
            size="small"
            color="error"
            onClick={onDelete}
          >
            <DeleteIcon />
          </IconButton>
        </Box>
        {children}
      </Paper>
    </div>
  );
}

export default function ExportConfigPage() {
  const { showNotification } = useNotificationContext();
  const router = useRouter();
  
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  
  const [configs, setConfigs] = useState<ExportConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [sortBy, setSortBy] = useState<'createdAt' | 'updatedAt'>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [downloadingConfigId, setDownloadingConfigId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [openDialog, setOpenDialog] = useState(false);
  const [openHelpDialog, setOpenHelpDialog] = useState(false);
  const [showCloseWarning, setShowCloseWarning] = useState(false);
  const [showDeleteWarning, setShowDeleteWarning] = useState(false);
  const [configToDelete, setConfigToDelete] = useState<string | null>(null);
  const [editingConfig, setEditingConfig] = useState<ExportConfig | null>(null);
  const [originalConfig, setOriginalConfig] = useState<ExportConfig | null>(null);
  const [availableColumns, setAvailableColumns] = useState<string[]>([]);
  const [columnsWithDescriptions, setColumnsWithDescriptions] = useState<Array<{name: string, description: string}>>([]);
  const [sampleDataFromDB, setSampleDataFromDB] = useState<any[]>([]);
  const [startFromItemNumber, setStartFromItemNumber] = useState<string>('');
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [exportSettings, setExportSettings] = useState<Record<string, { exportAll: boolean; limit?: number | null; startFrom?: string; endTo?: string; filterBy?: 'partNumber' | 'crossNumber'; filterValue?: string | string[]; includeSamePartNumber?: boolean; includeSameCrossNumber?: boolean }>>({});
  const [openExportSettingsDialog, setOpenExportSettingsDialog] = useState(false);
  const [currentConfigId, setCurrentConfigId] = useState<string | null>(null);
  const [exportOption, setExportOption] = useState<'all' | 'first' | 'byNumber' | 'byRange' | 'byPartNumber' | 'byCrossNumber'>('all');
  const [exportStartNumber, setExportStartNumber] = useState<string>('');
  const [exportEndNumber, setExportEndNumber] = useState<string>('');
  const [exportQuantity, setExportQuantity] = useState<string>('');
  const [rangeStartNumber, setRangeStartNumber] = useState<string>('');
  const [rangeEndNumber, setRangeEndNumber] = useState<string>('');
  const [filterValuePartNumber, setFilterValuePartNumber] = useState<string>('');
  const [filterValueCrossNumber, setFilterValueCrossNumber] = useState<string>('');
  const [partNumberList, setPartNumberList] = useState<string[]>(['']);
  const [crossNumberList, setCrossNumberList] = useState<string[]>(['']);
  const [itemNumberList, setItemNumberList] = useState<string[]>(['']);
  const [includeSamePartNumber, setIncludeSamePartNumber] = useState<boolean>(false);
  const [includeSameCrossNumber, setIncludeSameCrossNumber] = useState<boolean>(false);

  // Загружаємо доступні колонки з Каталогу запчастин
  const loadAvailableColumns = async () => {
    try {
      const response = await fetch('/api/catalog/columns');
      if (response.ok) {
        const data = await response.json();
        setAvailableColumns(data.columns || []);
        setColumnsWithDescriptions(data.columnsWithDescriptions || []);
      }
    } catch (error) {
      console.error('Error loading columns:', error);
    }
  };

  // Загружаємо приклад даних з бази
  const loadSampleData = async (startFrom?: string) => {
    try {
      // Якщо вказано стартовий номер, додаємо його як query параметр
      const url = startFrom && startFrom.trim() !== '' 
        ? `/api/catalog/sample?startFrom=${encodeURIComponent(startFrom.trim())}`
        : '/api/catalog/sample';
      
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setSampleDataFromDB(data.sampleData);
      }
    } catch (error) {
      console.error('Error loading sample data:', error);
    }
  };

  // Загружаємо конфігурації
  const loadConfigs = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/export-config');
      if (response.ok) {
        const data = await response.json();
        setConfigs(data.configs || []);
      }
    } catch (error) {
      console.error('Error loading configs:', error);
      showNotification('Помилка завантаження конфігурацій', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfigs();
    loadAvailableColumns();
    loadSampleData();
  }, []);

  const handleSave = async () => {
    if (!editingConfig) return;
    
    setSaving(true);
    try {
      const url = editingConfig._id ? `/api/export-config/${editingConfig._id}` : '/api/export-config';
      const method = editingConfig._id ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingConfig)
      });

      const responseData = await response.json();

      if (response.ok) {
        showNotification('Конфігурацію збережено', 'success');
        setJustSaved(true);
        // Оновлюємо оригінальну конфігурацію після збереження з нормалізованими даними
        if (responseData.config) {
          const savedConfig = {
            _id: responseData.config._id,
            name: responseData.config.name || '',
            description: responseData.config.description || '',
            columnMappings: JSON.parse(JSON.stringify(responseData.config.columnMappings || []))
          };
          setOriginalConfig(savedConfig);
          setEditingConfig(savedConfig);
        }
        // НЕ закриваємо діалог і НЕ очищаємо конфігурацію
        loadConfigs();
      } else {
        console.error('Save failed:', responseData);
        showNotification(`Помилка збереження: ${responseData.error || 'Невідома помилка'}`, 'error');
      }
    } catch (error) {
      console.error('Error saving config:', error);
      showNotification(`Помилка збереження: ${error instanceof Error ? error.message : 'Невідома помилка'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = (id: string) => {
    setConfigToDelete(id);
    setShowDeleteWarning(true);
  };

  const confirmDelete = async () => {
    if (!configToDelete) return;

    try {
      const response = await fetch(`/api/export-config/${configToDelete}`, { method: 'DELETE' });
      if (response.ok) {
        showNotification('Конфігурацію видалено', 'success');
        loadConfigs();
      } else {
        showNotification('Помилка видалення', 'error');
      }
    } catch (error) {
      console.error('Error deleting config:', error);
      showNotification('Помилка видалення', 'error');
    } finally {
      setShowDeleteWarning(false);
      setConfigToDelete(null);
    }
  };

  const cancelDelete = () => {
    setShowDeleteWarning(false);
    setConfigToDelete(null);
  };

  const handleExport = async (configId: string) => {
    const settings = exportSettings[configId] || { exportAll: true, limit: null };
    
    setDownloadingConfigId(configId);
    setDownloadProgress(0);
    
    // Знаходимо конфігурацію для отримання назви
    const config = configs.find(c => c._id === configId);
    const configName = config?.name || 'export';
    const sanitizedConfigName = configName.replace(/[^a-zA-Z0-9а-яА-ЯІіЇїЄє\s-]/g, '').replace(/\s+/g, '_');
    
    // Додаємо дату і час з секундами
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const dateTime = `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
    
    const filename = `${sanitizedConfigName}_${dateTime}.csv`;
    
    // Формуємо URL з параметрами
    const params = new URLSearchParams();
    if (settings.exportAll) {
      // Всі товари - без параметрів
    } else if (settings.limit !== null && settings.limit !== undefined) {
      params.append('limit', String(settings.limit));
    }
    if (settings.startFrom) {
      params.append('startFrom', settings.startFrom);
    }
    if (settings.endTo) {
      params.append('endTo', settings.endTo);
    }
    // Перевіряємо чи є itemNumbers для byNumber
    if ((settings as any).itemNumbers && Array.isArray((settings as any).itemNumbers)) {
      (settings as any).itemNumbers.forEach((num: string) => {
        params.append('itemNumber[]', num);
      });
    }
    if (settings.filterBy && settings.filterValue) {
      params.append('filterBy', settings.filterBy);
      // Якщо filterValue - масив, передаємо його як масив параметрів
      if (Array.isArray(settings.filterValue)) {
        settings.filterValue.forEach(value => {
          params.append('filterValue[]', value);
        });
      } else {
        params.append('filterValue', settings.filterValue);
      }
    }
    
    // Додаємо прапорці для включення аналогічних товарів
    if (settings.includeSamePartNumber) {
      params.append('includeSamePartNumber', 'true');
    }
    if (settings.includeSameCrossNumber) {
      params.append('includeSameCrossNumber', 'true');
    }
    
    return new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      const url = `/api/export-config/${configId}/export${params.toString() ? '?' + params.toString() : ''}`;
      xhr.open('GET', url, true);
      xhr.responseType = 'blob';
      
      xhr.onprogress = (e) => {
        if (e.lengthComputable) {
          const percentComplete = (e.loaded / e.total) * 100;
          setDownloadProgress(Math.round(percentComplete));
        }
      };
      
      xhr.onload = function() {
        if (xhr.status === 200) {
          const blob = xhr.response;
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          link.click();
          window.URL.revokeObjectURL(url);
          
          // Фінальний прогрес
          setDownloadProgress(100);
          showNotification('Файл завантажено', 'success');
          
          setTimeout(() => {
            setDownloadingConfigId(null);
            setDownloadProgress(0);
          }, 500);
          
          resolve();
        } else {
          showNotification('Помилка завантаження', 'error');
          setDownloadingConfigId(null);
          setDownloadProgress(0);
          reject(new Error('Failed to download'));
        }
      };
      
      xhr.onerror = function() {
        showNotification('Помилка завантаження', 'error');
        setDownloadingConfigId(null);
        setDownloadProgress(0);
        reject(new Error('Request failed'));
      };
      
      xhr.send();
    });
  };

  const addColumnMapping = () => {
    if (!editingConfig) return;
    const newMapping: ColumnMapping = {
      name: '',
      targetColumn: '',
      sourceColumns: [],
      mergeStrategy: 'concat'
    };
    setEditingConfig({
      ...editingConfig,
      columnMappings: [...editingConfig.columnMappings, newMapping]
    });
    setJustSaved(false);
  };

  const updateColumnMapping = (index: number, mapping: ColumnMapping) => {
    if (!editingConfig) return;
    const updated = [...editingConfig.columnMappings];
    updated[index] = mapping;
    setEditingConfig({ ...editingConfig, columnMappings: updated });
    setJustSaved(false); // Скидаємо прапорець збереження при зміні
  };

  const removeColumnMapping = (index: number) => {
    if (!editingConfig) return;
    const updated = editingConfig.columnMappings.filter((_, i) => i !== index);
    setEditingConfig({ ...editingConfig, columnMappings: updated });
    setJustSaved(false);
  };

  // Функція для перевірки чи є незбережені зміни
  const hasUnsavedChanges = () => {
    if (!editingConfig || !originalConfig) return false;
    
    // Нормалізуємо об'єкти для порівняння (без _id та інших системних полів)
    const normalizeConfig = (config: any) => {
      const normalized = {
        name: config.name || '',
        description: config.description || '',
        columnMappings: config.columnMappings || []
      };
      // Нормалізуємо маппінги (БЕЗ сортування sourceColumns, щоб зберегти порядок)
      normalized.columnMappings = normalized.columnMappings.map((m: any) => ({
        name: m.name || '',
        targetColumn: m.targetColumn || '',
        sourceColumns: JSON.parse(JSON.stringify(m.sourceColumns || [])),
        mergeStrategy: m.mergeStrategy || 'concat-space',
        orPriority: m.orPriority || '',
        staticValue: m.staticValue || '',
        description: m.description || '',
        excludeRowIfValue: m.excludeRowIfValue || false,
        excludeRowValue: m.excludeRowValue || '0'
      }));
      return normalized;
    };
    
    const normalizedEditing = normalizeConfig(editingConfig);
    const normalizedOriginal = normalizeConfig(originalConfig);
    
    return JSON.stringify(normalizedEditing) !== JSON.stringify(normalizedOriginal);
  };

  // Функція для відкриття діалогу зі збереженням оригіналу
  const handleOpenDialog = (config?: ExportConfig) => {
    const newConfig = config || { name: '', description: '', columnMappings: [] };
    // Нормалізуємо конфігурацію, видаляючи системні поля та впорядковуючи
    const normalized: ExportConfig = {
      _id: config?._id, // Зберігаємо _id для редагування
      name: newConfig.name || '',
      description: newConfig.description || '',
      columnMappings: (newConfig.columnMappings || []).map((m: any): ColumnMapping => ({
        name: m.name || '',
        targetColumn: m.targetColumn || '',
        sourceColumns: (m.sourceColumns || []).slice(),
        mergeStrategy: m.mergeStrategy || 'concat-space',
        orPriority: m.orPriority || '',
        staticValue: m.staticValue || '',
        valueReplacements: m.valueReplacements || undefined,
        description: m.description || '',
        excludeRowIfValue: m.excludeRowIfValue || false,
        excludeRowValue: m.excludeRowValue || '0'
      }))
    };
    
    setEditingConfig(normalized);
    setOriginalConfig(JSON.parse(JSON.stringify(normalized))); // Глибока копія
    setStartFromItemNumber(''); // Очищаємо поле при відкритті діалогу
    setOpenDialog(true);
  };

  const handleCopy = (config: ExportConfig) => {
    // Створюємо копію конфігурації з оновленою назвою
    const copiedConfig: ExportConfig = {
      name: `${config.name} (копія)`,
      description: config.description,
      columnMappings: (config.columnMappings || []).map((m: any): ColumnMapping => ({
        name: m.name || '',
        targetColumn: m.targetColumn || '',
        sourceColumns: (m.sourceColumns || []).slice(),
        mergeStrategy: m.mergeStrategy || 'concat-space',
        orPriority: m.orPriority || '',
        staticValue: m.staticValue || '',
        valueReplacements: m.valueReplacements || undefined,
        description: m.description || '',
        excludeRowIfValue: m.excludeRowIfValue || false,
        excludeRowValue: m.excludeRowValue || '0'
      }))
    };
    
    handleOpenDialog(copiedConfig);
  };

  // Функція для закриття діалогу з перевіркою змін
  const handleCloseDialog = () => {
    // Якщо щойно збережено, не показуємо попередження
    if (justSaved) {
      setJustSaved(false);
      setOpenDialog(false);
      setEditingConfig(null);
      setOriginalConfig(null);
    } else if (hasUnsavedChanges()) {
      setShowCloseWarning(true);
    } else {
      setOpenDialog(false);
      setEditingConfig(null);
      setOriginalConfig(null);
    }
  };

  // Підтвердження закриття без збереження
  const handleConfirmClose = () => {
    setShowCloseWarning(false);
    setOpenDialog(false);
    setEditingConfig(null);
    setOriginalConfig(null);
  };

  // Скасування закриття
  const handleCancelClose = () => {
    setShowCloseWarning(false);
  };

  // Допоміжна функція для застосування замін значень
  const applyValueReplacements = (value: string, replacements?: Record<string, string>) => {
    if (!replacements || Object.keys(replacements).length === 0) {
      return value;
    }

    const originalValue = String(value);
    const trimmedValue = originalValue.trim();
    
    // Спочатку перевіряємо, чи значення порожнє або дорівнює "—"
    if (!trimmedValue || trimmedValue === '—') {
      const emptyReplacement = replacements[''];
      if (emptyReplacement !== undefined) {
        return emptyReplacement;
      }
    }
    
    // Перевіряємо точний збіг (спочатку з trim, потім без trim)
    let replacedValue = replacements[trimmedValue];
    if (replacedValue !== undefined) {
      return replacedValue;
    }
    
    // Перевіряємо точний збіг без trim (для збереження форматування)
    replacedValue = replacements[originalValue];
    if (replacedValue !== undefined) {
      return replacedValue;
    }
    
    // Діагностика: логуємо, якщо заміна не знайдена
    if (process.env.NODE_ENV === 'development') {
      console.log('🔍 Value replacement check:', {
        originalValue,
        trimmedValue,
        availableKeys: Object.keys(replacements),
        found: false
      });
    }
    
    return originalValue;
  };

  // Допоміжна функція для отримання прикладу значення для колонки
  const getExampleValueForColumn = (columnName: string) => {
    // Fallback дані для всіх полів
    const fallbackData = {
      // Дані з каталогу
      itemNumber: '55444',
      partNumber: '06E-906-051-AC',
      catalogNumber: 'TZ-001234',
      name: 'Датчик абсолютного тиску',
      nameUA: 'Датчик абсолютного тиску (MAP)',
      nameUa: 'Датчик абсолютного тиску (MAP)',
      nameRU: 'Датчик абсолютного давления (MAP)',
      brand: 'Audi',
      model: 'A6',
      carModel: 'A6',
      body: '4A2',
      year: '2019',
      equipment: '3.0L DLZA',
      crossNumbers: ['06E-906-051-AA', '06E-906-051-AB'],
      crossNumbersClean: ['06E906051AA', '06E906051AB'],
      donorNumber: '3329',
      price: 2150,
      condition: 'БУ',
      section: 'Контейнер 21',
      brandModel: 'Audi A6',
      engineCode: '3.0 TDI',
      transmissionCode: '8HP',
      manufacturerNumber: '06E-906-051-AC',
      manufacturerNumberClean: '06E906051AC',
      category: 'Фільтри',
      subgroup: 'Фільтри',
      group: 'Датчики',
      descriptionHTMLUA: '<p>Датчик абсолютного тиску</p>',
      descriptionHTMLRU: '<p>Датчик абсолютного давления</p>',
      mountingSide: 'Зверху',
      siteSection: 'Двигун',
      translated_ua: 'Датчик абсолютного тиску',
      translated_ru: 'Датчик абсолютного давления',
      // OE поля
      oe_partNumber: '06E-906-051-AC',
      oe_partNumberClean: '06E906051AC',
      // oe_crossNumbers залишаємо порожнім для демонстрації fallback на crossNumbers
      oe_crossNumbers: '',
      oe_crossNumbersClean: '06E906051AA, 06E906051AB',
      oe_catalogNumber: 'TZ-001234',
      oe_catalogNumberClean: 'TZ001234',
      oe_nameUA: 'Датчик абсолютного тиску (MAP)',
      oe_nameRU: 'Датчик абсолютного давления (MAP)',
      oe_subgroup: 'Датчики',
      oe_group: 'Двигун',
      oe_descriptionHTMLUA: '<p>Датчик абсолютного тиску</p>',
      oe_descriptionHTMLRU: '<p>Датчик абсолютного давления</p>',
      oe_brand: 'Audi',
      oe_carModel: 'A6',
      oe_year: '2019',
      oe_siteSection: 'Всі запчастини/Двигун; Audi/A6 2016-2018',
      oe_brandSection: 'Audi/A6',
      oe_mountingSide: 'Зверху',
      oe_engineCode: '3.0 TDI',
      oe_transmissionCode: '8HP',
      images: ['http://export-content.baz-on.net/pub/c1181/productphoto/0002/17/0002_17_388.jpg']
    };

    // Використовуємо реальні дані або fallback
    const exampleData = sampleDataFromDB.length > 0 ? sampleDataFromDB[0] : fallbackData;
    
    // Обробка полів наявності
    if (columnName === 'availability_status') {
      const free = exampleData?.availability?.free ?? 0;
      return free > 0 ? 'В наявності' : 'Немає в наявності';
    }
    if (columnName === 'availability_quantity') {
      return exampleData?.availability?.free ?? 0;
    }
    if (columnName.startsWith('availability.')) {
      const field = columnName.replace('availability.', '');
      const value = exampleData?.availability?.[field];
      return value !== undefined && value !== null ? String(value) : '';
    }
    
    // Обробка manufacturerNumberClean
    if (columnName === 'manufacturerNumberClean') {
      if (exampleData?.manufacturerNumber) {
        return exampleData.manufacturerNumber.replace(/[-\s]/g, '');
      }
      return fallbackData.manufacturerNumberClean;
    }
    
    // Обробка HTML описів
    if (columnName === 'oe_descriptionHTMLUA' || columnName === 'oe_descriptionHTMLRU' || 
        columnName === 'descriptionHTMLUA' || columnName === 'descriptionHTMLRU') {
      const htmlValue = exampleData?.[columnName] || fallbackData[columnName as keyof typeof fallbackData];
      const plainText = String(htmlValue).replace(/<[^>]*>/g, '').trim();
      return plainText.length > 100 ? plainText.substring(0, 100) + '...' : plainText;
    }
    
    // Обробка crossNumbers
    if (columnName === 'crossNumbers') {
      const value = exampleData?.[columnName] || fallbackData.crossNumbers;
      if (Array.isArray(value)) {
        return value.join(', ');
      }
      return String(value || '');
    }
    
    if (columnName === 'crossNumbersClean') {
      const value = exampleData?.[columnName] || fallbackData.crossNumbersClean;
      if (Array.isArray(value)) {
        return value.join(', ');
      }
      return String(value || '');
    }
    
    // Обробка images
    if (columnName === 'images') {
      const images = exampleData?.[columnName] || fallbackData.images;
      if (Array.isArray(images) && images.length > 0) {
        return images[0];
      }
      return 'Немає зображень';
    }
    
    // Обробка OE полів
    if (columnName.startsWith('oe_')) {
      // Спеціальна обробка для oe_crossNumbers - якщо немає в OE, використовуємо crossNumbers
      if (columnName === 'oe_crossNumbers') {
        const oeValue = exampleData?.[columnName];
        if (oeValue !== undefined && oeValue !== null && oeValue !== '') {
          // Якщо це масив, об'єднуємо через кому
          if (Array.isArray(oeValue) && oeValue.length > 0) {
            return oeValue.join(', ');
          }
          // Якщо це рядок
          if (typeof oeValue === 'string' && oeValue.trim() !== '') {
            return oeValue;
          }
        }
        // Якщо немає в OE, використовуємо crossNumbers з каталогу
        const crossNumbers = exampleData?.crossNumbers || fallbackData.crossNumbers;
        if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
          return crossNumbers.join(', ');
        }
        return '';
      }
      
      const value = exampleData?.[columnName];
      if (value !== undefined && value !== null && value !== '') {
        return String(value);
      }
      // Якщо немає в реальних даних, використовуємо fallback
      const fallbackValue = fallbackData[columnName as keyof typeof fallbackData];
      if (fallbackValue !== undefined && fallbackValue !== null) {
        return String(fallbackValue);
      }
      return '';
    }
    
    // Обробка інших полів
    const value = exampleData?.[columnName];
    if (value !== undefined && value !== null) {
      if (typeof value === 'object' && !Array.isArray(value)) {
        return '';
      }
      if (Array.isArray(value)) {
        return value.join(', ');
      }
      return String(value);
    }
    
    // Якщо немає в реальних даних, використовуємо fallback
    const fallbackValue = fallbackData[columnName as keyof typeof fallbackData];
    if (fallbackValue !== undefined && fallbackValue !== null) {
      if (Array.isArray(fallbackValue)) {
        return fallbackValue.join(', ');
      }
      return String(fallbackValue);
    }
    
    return '';
  };

  // Функція для генерації прикладу на основі маппінгів
  const generateExampleData = () => {
    if (!editingConfig || !editingConfig.columnMappings.length) return null;

    // Fallback дані якщо немає реальних
    const fallbackData = {
      // Дані з каталогу
      itemNumber: '55444',
      partNumber: '06E-906-051-AC',
      catalogNumber: 'TZ-001234',
      name: 'Датчик абсолютного тиску',
      nameUA: 'Датчик абсолютного тиску (MAP)',
      nameUa: 'Датчик абсолютного тиску (MAP)',
      nameRU: 'Датчик абсолютного давления (MAP)',
      brand: 'Audi',
      model: 'A6',
      carModel: 'A6',
      body: '4A2',
      year: '2019',
      equipment: '3.0L DLZA',
      crossNumbers: ['06E-906-051-AA', '06E-906-051-AB'],
      donorNumber: '3329',
      price: 2150,
      condition: 'БУ',
      section: 'Контейнер 21',
      brandModel: 'Audi A6',
      engineCode: '3.0 TDI',
      transmissionCode: '8HP',
      manufacturerNumber: '06E-906-051-AC',
      manufacturerNumberClean: '06E906051AC',
      category: 'Фільтри',
      subgroup: 'Фільтри',
      group: 'Датчики',
      descriptionHTMLUA: '<p>Датчик абсолютного тиску</p>',
      descriptionHTMLRU: '<p>Датчик абсолютного давления</p>',
      mountingSide: 'Зверху',
      siteSection: 'Двигун',
      // Перекладені поля з translations (з великої літери)
      translated_ua: 'Датчик абсолютного тиску',
      translated_ru: 'Датчик абсолютного давления',
      // OE поля
      oe_partNumber: '06E-906-051-AC',
      oe_partNumberClean: '06E906051AC',
      // oe_crossNumbers залишаємо порожнім для демонстрації fallback на crossNumbers
      oe_crossNumbers: '',
      oe_crossNumbersClean: '06E906051AA, 06E906051AB',
      oe_catalogNumber: 'TZ-001234',
      oe_catalogNumberClean: 'TZ001234',
      oe_nameUA: 'Датчик абсолютного тиску (MAP)',
      oe_nameRU: 'Датчик абсолютного давления (MAP)',
      oe_subgroup: 'Датчики',
      oe_group: 'Двигун',
      oe_descriptionHTMLUA: '<p>Датчик абсолютного тиску</p>',
      oe_descriptionHTMLRU: '<p>Датчик абсолютного давления</p>',
      oe_brand: 'Audi',
      oe_carModel: 'A6',
      oe_year: '2019',
      oe_siteSection: 'Всі запчастини/Двигун; Audi/A6 2016-2018',
      oe_brandSection: 'Audi/A6',
      oe_mountingSide: 'Зверху',
      oe_engineCode: '3.0 TDI',
      oe_transmissionCode: '8HP',
      // Додаємо images для прикладу
      images: ['http://export-content.baz-on.net/pub/c1181/productphoto/0002/17/0002_17_388.jpg', 'http://export-content.baz-on.net/pub/c1181/productphoto/0002/17/0002_17_389.jpg']
    };

    // Використовуємо реальні дані з бази або fallback
    // Дані вже прийшли відфільтровані з API, якщо був вказаний startFromItemNumber
    const sampleDataArray = sampleDataFromDB.length > 0 ? sampleDataFromDB : [fallbackData];

    // Генеруємо заголовки з маппінгів (з номерами)
    const headersWithMappings = editingConfig.columnMappings
      .map((m, idx) => ({ mapping: m, index: idx + 1 }))
      .filter(item => item.mapping.targetColumn); // Тільки з назвою цільового стовпця
    
    const headers = headersWithMappings.map(item => `${item.index}. ${item.mapping.targetColumn}`);

    if (headers.length === 0) return null;

    // Генеруємо рядки для кожного товару
    const rows = sampleDataArray.map(sampleData => {
      return headersWithMappings.map(({ mapping }) => {
        if (!mapping || !mapping.sourceColumns.length) return '';

        // Перевіряємо, чи обрано статичне значення
        const hasStaticOption = mapping.sourceColumns.includes('_static');
        const otherColumns = hasStaticOption ? mapping.sourceColumns.filter(col => col !== '_static') : mapping.sourceColumns;

        // Отримуємо значення з прикладу даних
        let values: string[] = [];
        
        // Якщо обрано статичне значення і воно введено
        if (hasStaticOption && mapping.staticValue && mapping.staticValue.trim() !== '') {
          const staticValueWithReplacements = applyValueReplacements(mapping.staticValue, mapping.valueReplacements);
          values.push(staticValueWithReplacements);
        }
        
        // Додаємо значення з інших колонок
        for (const col of otherColumns) {
          let valueToAdd: string;
          
          // Обробка availability_status
          if (col === 'availability_status') {
            const free = sampleData.availability?.free ?? 0;
            const status = free > 0 ? 'В наявності' : 'Немає в наявності';
            valueToAdd = status;
          } else if (col === 'availability_quantity') {
            // Обробка availability_quantity
            const free = sampleData.availability?.free ?? 0;
            valueToAdd = String(free);
          } else if (col.startsWith('availability.')) {
            // Обробка полів наявності (availability.free, availability.reserved, availability.expected)
            const field = col.replace('availability.', '');
            const value = sampleData.availability?.[field];
            if (value !== undefined && value !== null) {
              valueToAdd = String(value);
            } else {
              valueToAdd = '0';
            }
          } else if (col === 'crossNumbers' && Array.isArray(sampleData[col])) {
            valueToAdd = (sampleData[col] as string[]).join(', ');
          } else if (col === 'condition_icon' || col === 'condition_2') {
            // Обробка condition_icon або condition_2
            const oeValue = sampleData[col as keyof typeof sampleData];
            if (oeValue && oeValue !== '') {
              valueToAdd = String(oeValue);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (col === 'donorPlus') {
            // Обробка donorPlus
            const oeValue = sampleData[col as keyof typeof sampleData];
            if (oeValue && oeValue !== '') {
              valueToAdd = String(oeValue);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (col === 'oe_siteSection') {
            // Спеціальна обробка для oe_siteSection - використовуємо значення з sampleData
            const oeValue = sampleData[col as keyof typeof sampleData];
            if (oeValue && oeValue !== '') {
              // Значення вже правильно сформоване в sampleData (з "; " якщо є збіг в OE)
              valueToAdd = String(oeValue);
            } else {
              // Якщо немає OE даних, показуємо стандартне значення
              valueToAdd = 'Всі запчастини';
            }
          } else if (col === 'images') {
            // Обробка зображень - масив URL
            const images = sampleData[col as keyof typeof sampleData];
            if (Array.isArray(images) && images.length > 0) {
              // Показуємо тільки перше зображення
              valueToAdd = images[0];
            } else if (images) {
              valueToAdd = String(images);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (col === 'oe_crossNumbers') {
            // Спеціальна обробка для oe_crossNumbers - якщо немає в OE, використовуємо crossNumbers
            const oeValue = sampleData[col as keyof typeof sampleData];
            if (oeValue !== undefined && oeValue !== null && oeValue !== '') {
              // Якщо це масив, об'єднуємо через кому
              if (Array.isArray(oeValue) && oeValue.length > 0) {
                valueToAdd = oeValue.join(', ');
              } else if (typeof oeValue === 'string' && oeValue.trim() !== '') {
                // Якщо це рядок
                valueToAdd = oeValue;
              } else {
                // Якщо порожній, використовуємо crossNumbers з каталогу
                const crossNumbers = sampleData.crossNumbers;
                if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
                  valueToAdd = crossNumbers.join(', ');
                } else if (crossNumbers) {
                  valueToAdd = String(crossNumbers);
                } else {
                  continue; // Пропускаємо порожні значення
                }
              }
            } else {
              // Якщо немає в OE, використовуємо crossNumbers з каталогу
              const crossNumbers = sampleData.crossNumbers;
              if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
                valueToAdd = crossNumbers.join(', ');
              } else if (crossNumbers) {
                valueToAdd = String(crossNumbers);
              } else {
                continue; // Пропускаємо порожні значення
              }
            }
          } else if (col === 'oe_group') {
            // oe_group має показувати Групу
            const oeGroupValue = sampleData.oe_group || sampleData.oe_category;
            if (oeGroupValue !== undefined && oeGroupValue !== null) {
              valueToAdd = String(oeGroupValue);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (col === 'oe_category' || col === 'oe_subgroup') {
            // oe_category/oe_subgroup має показувати Підгрупу
            const oeSubgroupValue = sampleData.oe_subgroup || sampleData.oe_category;
            if (oeSubgroupValue !== undefined && oeSubgroupValue !== null) {
              valueToAdd = String(oeSubgroupValue);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (col.startsWith('oe_')) {
            // Обробка інших OE полів
            const oeValue = sampleData[col as keyof typeof sampleData];
            if (oeValue !== undefined && oeValue !== null) {
              valueToAdd = String(oeValue);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (col === 'group') {
            // group має показувати Групу
            const groupValue = sampleData.group;
            if (groupValue !== undefined && groupValue !== null) {
              valueToAdd = String(groupValue);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (col === 'category' || col === 'subgroup') {
            // category/subgroup має показувати Підгрупу (але в базі це поле subgroup)
            const subgroupValue = sampleData.subgroup || sampleData.category;
            if (subgroupValue !== undefined && subgroupValue !== null) {
              valueToAdd = String(subgroupValue);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else if (sampleData.hasOwnProperty(col)) {
            const value = sampleData[col as keyof typeof sampleData];
            // Додаємо значення, включаючи 0, false та інші "falsy" значення
            if (value !== undefined && value !== null) {
              valueToAdd = String(value);
            } else {
              continue; // Пропускаємо порожні значення
            }
          } else {
            continue; // Пропускаємо невідомі колонки
          }
          
          // Застосовуємо заміни значень до кожного окремого значення перед об'єднанням
          valueToAdd = applyValueReplacements(valueToAdd, mapping.valueReplacements);
          
          values.push(valueToAdd);
        }

        // Застосовуємо стратегію об'єднання
        if (values.length === 0) return '';
        
        let result: string = '';
        switch (mapping.mergeStrategy) {
          case 'concat':
            result = values.join('');
            break;
          case 'concat-space':
            // Фільтруємо порожні значення перед об'єднанням з пробілом
            result = values.filter(v => v && v.trim() !== '').join(' ');
            break;
          case 'concat-comma':
            // Фільтруємо порожні значення перед об'єднанням з комою
            result = values.filter(v => v && v.trim() !== '').join(', ');
            break;
          case 'first':
            result = values[0] || '';
            break;
          case 'last':
            result = values[values.length - 1] || '';
            break;
          case 'or':
            // Використовуємо пріоритети або порядок з sourceColumns
            const priorityFields = mapping.orPriority 
              ? mapping.orPriority.split(',').map(f => f.trim()).filter(f => f)
              : mapping.sourceColumns;
            
            // Шукаємо перше непорожнє значення згідно з пріоритетами
            let foundResult = '';
            for (const field of priorityFields) {
              const value = values[mapping.sourceColumns.indexOf(field)];
              if (value && value.trim() !== '') {
                foundResult = value;
                break;
              }
            }
            result = foundResult;
            break;
          case 'custom':
            // Фільтруємо порожні значення перед об'єднанням з кастомним роздільником
            result = values.filter(v => v && v.trim() !== '').join(mapping.customSeparator || ' ');
            break;
          default:
            result = values.join(' ');
        }
        
        // Застосовуємо заміни значень, якщо вони вказані
        if (mapping.valueReplacements && Object.keys(mapping.valueReplacements).length > 0) {
          const originalValue = String(result);
          
          // Спочатку перевіряємо, чи значення порожнє або дорівнює "—"
          if (!originalValue || originalValue.trim() === '' || originalValue === '—') {
            const emptyReplacement = mapping.valueReplacements[''];
            if (emptyReplacement !== undefined) {
              result = emptyReplacement;
              return result;
            }
          }
          
          // Перевіряємо точний збіг
          const replacedValue = mapping.valueReplacements[originalValue];
          if (replacedValue !== undefined) {
            result = replacedValue;
          }
        }
        
        return result;
      });
    });

    return { headers, rows };
  };

  const exampleData = generateExampleData();

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h4" gutterBottom>
              Налаштування експорту CSV
            </Typography>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Налаштуйте структуру експорту для зовнішніх систем
            </Typography>
          </Box>
          <Tooltip title="Довідка">
            <IconButton onClick={() => setOpenHelpDialog(true)}>
              <HelpIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Створити конфігурацію
        </Button>
        
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Сортувати за:
          </Typography>
          <Button
            variant={sortBy === 'createdAt' ? 'contained' : 'outlined'}
            size="small"
            onClick={() => {
              if (sortBy === 'createdAt') {
                setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
              } else {
                setSortBy('createdAt');
                setSortOrder('desc');
              }
            }}
          >
            Дата створення {sortBy === 'createdAt' && (sortOrder === 'asc' ? '↑' : '↓')}
          </Button>
          <Button
            variant={sortBy === 'updatedAt' ? 'contained' : 'outlined'}
            size="small"
            onClick={() => {
              if (sortBy === 'updatedAt') {
                setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
              } else {
                setSortBy('updatedAt');
                setSortOrder('desc');
              }
            }}
          >
            Дата редагування {sortBy === 'updatedAt' && (sortOrder === 'asc' ? '↑' : '↓')}
          </Button>
        </Box>
      </Box>

      {/* Сортуємо конфігурації */}
      {(() => {
        const sortedConfigs = [...configs].sort((a, b) => {
          const dateA = sortBy === 'createdAt' ? new Date(a.createdAt || '').getTime() : new Date(a.updatedAt || '').getTime();
          const dateB = sortBy === 'createdAt' ? new Date(b.createdAt || '').getTime() : new Date(b.updatedAt || '').getTime();
          return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
        });
        
        return (
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold' }}>Назва</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Опис</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Маппінгів</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Створено</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Оновлено</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }} align="right">Дії</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedConfigs.map((config) => (
                  <TableRow key={config._id} hover>
                    <TableCell>{config.name}</TableCell>
                    <TableCell>{config.description || '-'}</TableCell>
                    <TableCell>{config.columnMappings.length}</TableCell>
                    <TableCell>{config.createdAt ? formatDate(config.createdAt) : 'Невідомо'}</TableCell>
                    <TableCell>{config.updatedAt ? formatDate(config.updatedAt) : 'Невідомо'}</TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1 }}>
                          {/* Чіп з обраним варіантом */}
                          {(() => {
                            const settings = exportSettings[config._id!] || { exportAll: true, limit: null };
                            if (settings.exportAll) {
                              return <Chip label="Всі товари" size="small" color="primary" variant="outlined" />;
                            } else if (settings.filterBy === 'partNumber' && settings.filterValue) {
                              const values = Array.isArray(settings.filterValue) ? settings.filterValue : [settings.filterValue];
                              const label = values.length > 1 
                                ? `За номером: ${values.length} номерів` 
                                : `За номером: ${values[0]}`;
                              return <Chip label={label} size="small" color="primary" variant="outlined" />;
                            } else if (settings.filterBy === 'crossNumber' && settings.filterValue) {
                              const values = Array.isArray(settings.filterValue) ? settings.filterValue : [settings.filterValue];
                              const label = values.length > 1 
                                ? `За крос-номером: ${values.length} номерів` 
                                : `За крос-номером: ${values[0]}`;
                              return <Chip label={label} size="small" color="primary" variant="outlined" />;
                            } else if (settings.startFrom && settings.endTo) {
                              return <Chip label={`Діапазон: ${settings.startFrom}-${settings.endTo}`} size="small" color="primary" variant="outlined" />;
                            } else if (settings.startFrom) {
                              // Перевіряємо чи є itemNumbers
                              if ((settings as any).itemNumbers && Array.isArray((settings as any).itemNumbers) && (settings as any).itemNumbers.length > 1) {
                                return <Chip label={`№${(settings as any).itemNumbers.length} товарів`} size="small" color="primary" variant="outlined" />;
                              }
                              return <Chip label={`№${settings.startFrom}`} size="small" color="primary" variant="outlined" />;
                            } else if (settings.limit) {
                              return <Chip label={`Перші ${settings.limit}`} size="small" color="primary" variant="outlined" />;
                            }
                            return null;
                          })()}
                          
                          <Tooltip title="Налаштування експорту">
                            <IconButton
                              size="small"
                              onClick={() => {
                                setCurrentConfigId(config._id!);
                                const settings = exportSettings[config._id!] || { exportAll: true, limit: null };
                                
                                // Визначаємо яка опція вибрана залежно від наявних параметрів
                                if (settings.exportAll) {
                                  setExportOption('all');
                                  setExportStartNumber('');
                                  setExportEndNumber('');
                                  setFilterValuePartNumber('');
                                  setFilterValueCrossNumber('');
                                  setPartNumberList(['']);
                                  setCrossNumberList(['']);
                                  setItemNumberList(['']);
                                } else if (settings.startFrom && settings.endTo) {
                                  setExportOption('byRange');
                                  setRangeStartNumber(settings.startFrom || '');
                                  setRangeEndNumber(settings.endTo || '');
                                  setFilterValuePartNumber('');
                                  setFilterValueCrossNumber('');
                                  setPartNumberList(['']);
                                  setCrossNumberList(['']);
                                  setItemNumberList(['']);
                                } else if (settings.startFrom) {
                                  setExportOption('byNumber');
                                  setExportStartNumber(settings.startFrom || '');
                                  setExportEndNumber('');
                                  setFilterValuePartNumber('');
                                  setFilterValueCrossNumber('');
                                  setPartNumberList(['']);
                                  setCrossNumberList(['']);
                                  // Перевіряємо чи є itemNumbers або startFrom
                                  if ((settings as any).itemNumbers && Array.isArray((settings as any).itemNumbers)) {
                                    setItemNumberList((settings as any).itemNumbers);
                                  } else {
                                    setItemNumberList([settings.startFrom || '']);
                                  }
                                } else if (settings.filterBy === 'partNumber' && settings.filterValue) {
                                  setExportOption('byPartNumber');
                                  setExportStartNumber('');
                                  setExportEndNumber('');
                                  // Перевіряємо чи filterValue - масив
                                  if (Array.isArray(settings.filterValue)) {
                                    setPartNumberList(settings.filterValue.length > 0 ? settings.filterValue : ['']);
                                  } else {
                                    setPartNumberList([settings.filterValue]);
                                  }
                                  setFilterValuePartNumber('');
                                  setFilterValueCrossNumber('');
                                  setCrossNumberList(['']);
                                } else if (settings.filterBy === 'crossNumber' && settings.filterValue) {
                                  setExportOption('byCrossNumber');
                                  setExportStartNumber('');
                                  setExportEndNumber('');
                                  // Перевіряємо чи filterValue - масив
                                  if (Array.isArray(settings.filterValue)) {
                                    setCrossNumberList(settings.filterValue.length > 0 ? settings.filterValue : ['']);
                                  } else {
                                    setCrossNumberList([settings.filterValue]);
                                  }
                                  setFilterValueCrossNumber('');
                                  setFilterValuePartNumber('');
                                  setPartNumberList(['']);
                                } else {
                                  setExportOption('first');
                                  setExportQuantity(settings.limit?.toString() || '');
                                  setExportStartNumber('');
                                  setExportEndNumber('');
                                  setFilterValuePartNumber('');
                                  setFilterValueCrossNumber('');
                                  setPartNumberList(['']);
                                  setCrossNumberList(['']);
                                  setItemNumberList(['']);
                                  setIncludeSamePartNumber(settings.includeSamePartNumber || false);
                                  setIncludeSameCrossNumber(settings.includeSameCrossNumber || false);
                                }
                                
                                setOpenExportSettingsDialog(true);
                              }}
                            >
                              <SettingsIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Завантажити CSV">
                            <IconButton
                              size="small"
                              onClick={() => handleExport(config._id!)}
                              disabled={downloadingConfigId === config._id}
                            >
                              {downloadingConfigId === config._id ? (
                                <CircularProgress size={20} />
                              ) : (
                                <DownloadIcon />
                              )}
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Редагувати">
                            <IconButton
                              size="small"
                              onClick={() => handleOpenDialog(config)}
                            >
                              <EditIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Копіювати">
                            <IconButton
                              size="small"
                              onClick={() => handleCopy(config)}
                            >
                              <ContentCopyIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Видалити">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDeleteClick(config._id!)}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </Tooltip>
                        </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        );
      })()}

      <Grid container spacing={3} sx={{ display: 'none' }}>
        {configs.map((config) => (
          <Grid item xs={12} md={6} lg={4} key={config._id}>
            <Card>
              <CardHeader
                title={config.name}
                subheader={config.description}
                action={
                  <Box>
                    <Tooltip title="Завантажити CSV">
                      <IconButton
                        size="small"
                        onClick={() => handleExport(config._id!)}
                        disabled={downloadingConfigId === config._id}
                        sx={{ mr: 1 }}
                      >
                        {downloadingConfigId === config._id ? (
                          <CircularProgress size={20} />
                        ) : (
                          <DownloadIcon />
                        )}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Редагувати">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenDialog(config)}
                        sx={{ mr: 1 }}
                      >
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Копіювати">
                      <IconButton
                        size="small"
                        onClick={() => handleCopy(config)}
                        sx={{ mr: 1 }}
                      >
                        <ContentCopyIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Видалити">
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleDeleteClick(config._id!)}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  </Box>
                }
              />
              <CardContent>
                <Typography variant="caption" color="text.secondary">
                  Створив: {config.createdAt ? formatDate(config.createdAt) : 'Невідомо'}
                </Typography>
                <Box sx={{ mt: 2 }}>
                  <Typography variant="caption" color="text.secondary">
                    Маппінгів: {config.columnMappings.length}
                  </Typography>
                </Box>
                <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                    Експорт:
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexGrow: 1 }}>
                    <Button
                      variant={(exportSettings[config._id!] || { exportAll: true }).exportAll ? 'contained' : 'outlined'}
                      size="small"
                      onClick={() => setExportSettings(prev => ({ ...prev, [config._id!]: { exportAll: true, limit: null } }))}
                      sx={{ minWidth: 'auto', px: 2 }}
                    >
                      Всі
                    </Button>
                    <TextField
                      type="number"
                      size="small"
                      value={exportSettings[config._id!]?.limit || ''}
                      onChange={(e) => {
                        const limit = parseInt(e.target.value) || null;
                        setExportSettings(prev => ({ ...prev, [config._id!]: { exportAll: false, limit } }));
                      }}
                      placeholder="N"
                      inputProps={{ min: 1 }}
                      disabled={(exportSettings[config._id!] || { exportAll: true }).exportAll}
                      sx={{ width: 80 }}
                    />
                    <Button
                      variant={!(exportSettings[config._id!] || { exportAll: true }).exportAll ? 'contained' : 'outlined'}
                      size="small"
                      onClick={() => setExportSettings(prev => ({ ...prev, [config._id!]: { exportAll: false, limit: prev[config._id!]?.limit || 100 } }))}
                      sx={{ minWidth: 'auto', px: 2 }}
                    >
                      Перші
                    </Button>
                  </Box>
                </Box>
              </CardContent>
              {downloadingConfigId === config._id && downloadProgress > 0 && (
                <Box sx={{ p: 2, pt: 0 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      Завантаження...
                    </Typography>
                    <Typography variant="caption" fontWeight="bold">
                      {downloadProgress}%
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      height: 3,
                      bgcolor: 'grey.200',
                      borderRadius: 2,
                      overflow: 'hidden',
                      position: 'relative'
                    }}
                  >
                    <Box
                      sx={{
                        height: '100%',
                        bgcolor: 'primary.main',
                        width: `${downloadProgress}%`,
                        transition: 'width 0.3s ease',
                        borderRadius: 2
                      }}
                    />
                  </Box>
                </Box>
              )}
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Діалог редагування конфігурації */}
      <Dialog
        open={openDialog}
        onClose={handleCloseDialog}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {editingConfig?._id ? 'Редагувати конфігурацію' : 'Створити конфігурацію'}
          <IconButton 
            onClick={handleCloseDialog}
            size="small"
            sx={{ ml: 'auto' }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {editingConfig && (
            <Box sx={{ mt: 2 }}>
              <TextField
                fullWidth
                label="Назва"
                value={editingConfig.name}
                onChange={(e) => {
                  setEditingConfig({ ...editingConfig, name: e.target.value });
                  setJustSaved(false);
                }}
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                label="Опис"
                value={editingConfig.description}
                onChange={(e) => {
                  setEditingConfig({ ...editingConfig, description: e.target.value });
                  setJustSaved(false);
                }}
                multiline
                rows={2}
                sx={{ mb: 3 }}
              />

              {/* Візуальний приклад результату */}
              {exampleData && exampleData.headers.length > 0 && (
                <Box sx={{ mb: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <TableViewIcon color="primary" />
                      <Typography variant="h6" gutterBottom sx={{ mb: 0 }}>
                        Приклад результату:
                      </Typography>
                    </Box>
                    <TextField
                      label="Почати з номера товару"
                      value={startFromItemNumber}
                      onChange={(e) => {
                        const newValue = e.target.value;
                        setStartFromItemNumber(newValue);
                        
                        // Очищаємо попередній таймер
                        if (debounceTimeoutRef.current) {
                          clearTimeout(debounceTimeoutRef.current);
                        }
                        
                        // Затримка перед завантаженням
                        debounceTimeoutRef.current = setTimeout(() => {
                          if (newValue.trim() !== '') {
                            loadSampleData(newValue);
                          } else {
                            loadSampleData();
                          }
                        }, 200); // час затримки в мілісекундах
                      }}
                      onPaste={(e) => {
                        // Обробка вставки - запускаємо завантаження
                        setTimeout(() => {
                          const pastedValue = e.clipboardData.getData('text');
                          if (pastedValue.trim() !== '') {
                            // Очищаємо попередній таймер
                            if (debounceTimeoutRef.current) {
                              clearTimeout(debounceTimeoutRef.current);
                            }
                            // Запускаємо завантаження з невеликою затримкою
                            debounceTimeoutRef.current = setTimeout(() => {
                              loadSampleData(pastedValue);
                            }, 300);
                          }
                        }, 10);
                      }}
                      size="small"
                      sx={{ width: 200 }}
                      placeholder=""
                    />
                  </Box>
                  <Paper sx={{ p: 0, overflow: 'hidden', border: '1px solid', borderColor: 'primary.main' }}>
                    <TableContainer sx={{ maxHeight: '400px', overflowX: 'auto' }}>
                      <Table size="small" stickyHeader>
                        <TableHead>
                          <TableRow>
                            {exampleData.headers.map((header, idx) => (
                              <TableCell 
                                key={idx} 
                                sx={{ 
                                  bgcolor: 'primary.main', 
                                  color: 'white', 
                                  fontWeight: 'bold',
                                  minWidth: 120,
                                  maxWidth: 200,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap'
                                }}
                                title={header}
                              >
                                {header}
                              </TableCell>
                            ))}
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {exampleData.rows.map((row, rowIdx) => (
                            <TableRow key={rowIdx}>
                              {row.map((value, cellIdx) => (
                              <TableCell 
                                key={cellIdx} 
                                sx={{ 
                                  bgcolor: rowIdx % 2 === 0 ? 'grey.50' : 'white',
                                  minWidth: 120,
                                  maxWidth: 200,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap'
                                }}
                                title={String(value || '—')}
                              >
                                {value || '—'}
                              </TableCell>
                              ))}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </Paper>
                  <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                    * Це як виглядатиме вибірка з {exampleData.rows.length} останніх товарів у вашому CSV файлі
                  </Typography>
                </Box>
              )}

              <Divider sx={{ mb: 2 }} />

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">Налаштування стовпців</Typography>
                <Button
                  startIcon={<AddIcon />}
                  onClick={addColumnMapping}
                  size="small"
                >
                  Додати стовпець
                </Button>
              </Box>

              <Box sx={{ maxHeight: '400px', overflowY: 'auto', pr: 1 }}>
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={(event: DragEndEvent) => {
                    const { active, over } = event;
                    if (over && active.id !== over.id && editingConfig) {
                      const oldIndex = Number(active.id);
                      const newIndex = Number(over.id);
                      const newMappings = arrayMove(editingConfig.columnMappings, oldIndex, newIndex);
                      setEditingConfig({ ...editingConfig, columnMappings: newMappings });
                      setJustSaved(false);
                    }
                  }}
                >
                  <SortableContext
                    items={editingConfig.columnMappings.map((_, index) => String(index))}
                    strategy={verticalListSortingStrategy}
                  >
                    {editingConfig.columnMappings.map((mapping, index) => (
                    <SortableMappingItem key={index} id={String(index)} index={index + 1} onDelete={() => removeColumnMapping(index)}>
                  <Grid container spacing={2}>
                    <Grid item xs={12}>
                      <Tooltip title="Назва колонки у фінальному CSV файлі. Наприклад: 'Артикул', 'Назва товару'">
                        <TextField
                          fullWidth
                          label="Назва цільового стовпця"
                          value={mapping.targetColumn}
                          onChange={(e) => updateColumnMapping(index, { ...mapping, targetColumn: e.target.value })}
                          size="small"
                          placeholder="Наприклад: Артикул"
                        />
                      </Tooltip>
                    </Grid>
                    <Grid item xs={12}>
                      <Autocomplete
                        multiple
                        options={[...columnsWithDescriptions, { name: '_static', description: 'Власне значення (введіть самостійно)' }]}
                        getOptionLabel={(option) => {
                          if (typeof option === 'string') return option;
                          if (option.name === '_static') return option.description;
                          return `${option.description} (${option.name})`;
                        }}
                        value={mapping.sourceColumns.map(col => 
                          col === '_static' 
                            ? { name: '_static', description: 'Власне значення (введіть самостійно)' }
                            : columnsWithDescriptions.find(c => c.name === col) || col
                        )}
                        onChange={(_, newValue) => updateColumnMapping(index, { ...mapping, sourceColumns: newValue.map(item => typeof item === 'string' ? item : item.name) })}
                        renderInput={(params) => <TextField {...params} label="Вихідні стовпці" size="small" />}
                        isOptionEqualToValue={(option, value) => {
                          const optionName = typeof option === 'string' ? option : option.name;
                          const valueName = typeof value === 'string' ? value : value.name;
                          return optionName === valueName;
                        }}
                        renderOption={(props, option) => {
                          const { key, ...otherProps } = props;
                          const columnName = typeof option === 'string' ? option : option.name;
                          const isStatic = columnName === '_static';
                          
                          // Отримуємо приклад значення через допоміжну функцію
                          let exampleValue = getExampleValueForColumn(columnName);
                          
                          // Застосовуємо заміни значень, якщо вони вказані
                          exampleValue = applyValueReplacements(exampleValue, mapping.valueReplacements);
                          
                          return (
                            <li key={key} {...otherProps}>
                              <Box>
                                <Typography variant="body2" fontWeight="medium">
                                  {typeof option === 'string' ? option : option.description}
                                </Typography>
                                {!isStatic && (
                                  <Typography variant="caption" color="text.secondary">
                                    {typeof option === 'string' ? '' : option.name}
                                  </Typography>
                                )}
                                {isStatic ? (
                                  <Typography variant="caption" color="success.main" sx={{ display: 'block', mt: 0.5, fontStyle: 'italic' }}>
                                    Введіть значення в полі нижче
                                  </Typography>
                                ) : exampleValue && (
                                  <Typography variant="caption" color="primary.main" sx={{ display: 'block', mt: 0.5, fontStyle: 'italic' }}>
                                    Приклад: {String(exampleValue)}
                                  </Typography>
                                )}
                              </Box>
                            </li>
                          );
                        }}
                        renderTags={(value, getTagProps) => {
                          const columnIds = value.map((_, idx) => `chip-${index}-${idx}`);
                          
                          return (
                            <DndContext 
                              sensors={sensors}
                              collisionDetection={closestCenter}
                              onDragEnd={(event: DragEndEvent) => {
                                const { active, over } = event;
                                if (over && active.id !== over.id) {
                                  const oldIndex = columnIds.indexOf(active.id as string);
                                  const newIndex = columnIds.indexOf(over.id as string);
                                  
                                  if (oldIndex !== -1 && newIndex !== -1) {
                                    const newColumns = arrayMove(mapping.sourceColumns, oldIndex, newIndex);
                                    updateColumnMapping(index, { ...mapping, sourceColumns: newColumns });
                                  }
                                }
                              }}
                            >
                              <SortableContext items={columnIds} strategy={rectSortingStrategy}>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                  {value.map((option, chipIndex) => {
                                    const columnName = typeof option === 'string' ? option : option.name;
                                    const isStatic = columnName === '_static';
                                    
                                    if (isStatic) {
                                      const staticLabel = mapping.staticValue || (typeof option === 'string' ? 'Власне значення' : option.description) || 'Власне значення';
                                      return (
                                        <SortableChip
                                          key={chipIndex}
                                          id={`chip-${index}-${chipIndex}`}
                                          label={staticLabel}
                                          title="Введіть значення в полі нижче"
                                          sx={{ maxWidth: '100%' }}
                                          onDelete={() => {
                                            const newColumns = mapping.sourceColumns.filter((_, i) => i !== chipIndex);
                                            updateColumnMapping(index, { ...mapping, sourceColumns: newColumns });
                                          }}
                                        />
                                      );
                                    }
                                    
                                    // Отримуємо приклад через допоміжну функцію
                                    let exampleValue = getExampleValueForColumn(columnName);
                                    
                                    // Застосовуємо заміни значень, якщо вони вказані
                                    exampleValue = applyValueReplacements(exampleValue, mapping.valueReplacements);
                                    
                                    // Додаткова обробка для чипів: обрізаємо HTML описи до 50 символів
                                    if (columnName === 'oe_descriptionHTMLUA' || columnName === 'oe_descriptionHTMLRU' || 
                                        columnName === 'descriptionHTMLUA' || columnName === 'descriptionHTMLRU') {
                                      const plainText = String(exampleValue).replace(/<[^>]*>/g, '').trim();
                                      exampleValue = plainText.length > 50 ? plainText.substring(0, 50) + '...' : plainText;
                                    } else if (columnName === 'images') {
                                      // Для чипів обрізаємо URL до 100 символів
                                      const imageValue = String(exampleValue);
                                      if (imageValue !== 'Немає зображень' && imageValue.length > 100) {
                                        exampleValue = imageValue.substring(0, 100) + '...';
                                      }
                                    }
                                    
                                    const label = typeof option === 'string' 
                                      ? option 
                                      : `${option.description} (${option.name})`;
                                    
                                    const displayLabel = exampleValue 
                                      ? (typeof option === 'string' ? `${option}: ${exampleValue}` : `${option.description || option.name}: ${exampleValue}`)
                                      : label;
                                    
                                    return (
                                      <SortableChip
                                        key={chipIndex}
                                        id={`chip-${index}-${chipIndex}`}
                                        label={displayLabel}
                                        title={exampleValue ? `Приклад: ${exampleValue}` : (typeof option === 'string' ? option : option.name)}
                                        sx={{ maxWidth: '100%' }}
                                        onDelete={() => {
                                          const newColumns = mapping.sourceColumns.filter((_, i) => i !== chipIndex);
                                          updateColumnMapping(index, { ...mapping, sourceColumns: newColumns });
                                        }}
                                      />
                                    );
                                  })}
                                </Box>
                              </SortableContext>
                            </DndContext>
                          );
                        }}
                      />
                    </Grid>
                    <Grid item xs={12}>
                      <TextField
                        select
                        fullWidth
                        label="Стратегія обєднання"
                        value={mapping.mergeStrategy || 'concat'}
                        onChange={(e) => updateColumnMapping(index, { ...mapping, mergeStrategy: e.target.value as any })}
                        size="small"
                        SelectProps={{ native: true }}
                      >
                        <option value="concat">Обєднати без роздільника</option>
                        <option value="concat-space">Обєднати з пробілом</option>
                        <option value="concat-comma">Обєднати з комою</option>
                        <option value="first">Використати перше значення</option>
                        <option value="last">Використати останнє значення</option>
                        <option value="or">Резервне значення</option>
                        <option value="custom">Власний варіант</option>
                      </TextField>
                    </Grid>
                    {mapping.mergeStrategy === 'custom' && (
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          label="Власний роздільник"
                          value={mapping.customSeparator || ''}
                          onChange={(e) => updateColumnMapping(index, { ...mapping, customSeparator: e.target.value })}
                          size="small"
                          placeholder="Наприклад: |, -, /, або будь-який інший символ"
                          helperText="Введіть символ або рядок, який буде використовуватися для об'єднання значень"
                        />
                      </Grid>
                    )}
                    {mapping.mergeStrategy === 'or' && (
                      <Grid item xs={12}>
                        <Autocomplete
                          multiple
                          options={columnsWithDescriptions}
                          getOptionLabel={(option) => {
                            if (typeof option === 'string') return option;
                            return `${option.description} (${option.name})`;
                          }}
                          value={mapping.orPriority 
                            ? mapping.orPriority.split(',').map(f => f.trim()).filter(f => f)
                                .map(col => columnsWithDescriptions.find(c => c.name === col) || col)
                            : []
                          }
                          onChange={(_, newValue) => updateColumnMapping(index, { 
                            ...mapping, 
                            orPriority: newValue.map(item => typeof item === 'string' ? item : item.name).join(', ')
                          })}
                          renderInput={(params) => <TextField {...params} label="Пріоритет джерел" size="small" />}
                          isOptionEqualToValue={(option, value) => {
                            const optionName = typeof option === 'string' ? option : option.name;
                            const valueName = typeof value === 'string' ? value : value.name;
                            return optionName === valueName;
                          }}
                          renderOption={(props, option) => {
                            const { key, ...otherProps } = props;
                            const columnName = typeof option === 'string' ? option : option.name;
                            
                            // Отримуємо приклад значення через допоміжну функцію
                            let exampleValue = getExampleValueForColumn(columnName);
                            
                            // Застосовуємо заміни значень, якщо вони вказані
                            exampleValue = applyValueReplacements(exampleValue, mapping.valueReplacements);
                            
                            return (
                              <li key={key} {...otherProps}>
                                <Box>
                                  <Typography variant="body2" fontWeight="medium">
                                    {typeof option === 'string' ? option : option.description}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {typeof option === 'string' ? '' : option.name}
                                  </Typography>
                                  {exampleValue && (
                                    <Typography variant="caption" color="primary.main" sx={{ display: 'block', mt: 0.5, fontStyle: 'italic' }}>
                                      Приклад: {String(exampleValue)}
                                    </Typography>
                                  )}
                                </Box>
                              </li>
                            );
                          }}
                          renderTags={(value, getTagProps) => {
                            const priorityIds = value.map((_, idx) => `priority-${index}-${idx}`);
                            
                            return (
                              <DndContext 
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragEnd={(event: DragEndEvent) => {
                                  const { active, over } = event;
                                  if (over && active.id !== over.id) {
                                    const oldIndex = priorityIds.indexOf(active.id as string);
                                    const newIndex = priorityIds.indexOf(over.id as string);
                                    
                                    if (oldIndex !== -1 && newIndex !== -1) {
                                      const priorityFields = mapping.orPriority 
                                        ? mapping.orPriority.split(',').map(f => f.trim()).filter(f => f)
                                        : [];
                                      const newPriorityFields = arrayMove(priorityFields, oldIndex, newIndex);
                                      updateColumnMapping(index, { ...mapping, orPriority: newPriorityFields.join(', ') });
                                    }
                                  }
                                }}
                              >
                                <SortableContext items={priorityIds} strategy={rectSortingStrategy}>
                                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {value.map((option, chipIndex) => {
                                      const columnName = typeof option === 'string' ? option : option.name;
                                      const description = typeof option === 'string' ? option : option.description;
                                      
                                      // Отримуємо приклад через допоміжну функцію
                                      let exampleValue = getExampleValueForColumn(columnName);
                                      
                                      // Застосовуємо заміни значень, якщо вони вказані
                                      exampleValue = applyValueReplacements(exampleValue, mapping.valueReplacements);
                                      
                                      // Додаткова обробка для чипів: обрізаємо HTML описи до 50 символів
                                      if (columnName === 'oe_descriptionHTMLUA' || columnName === 'oe_descriptionHTMLRU' || 
                                          columnName === 'descriptionHTMLUA' || columnName === 'descriptionHTMLRU') {
                                        const plainText = String(exampleValue).replace(/<[^>]*>/g, '').trim();
                                        exampleValue = plainText.length > 50 ? plainText.substring(0, 50) + '...' : plainText;
                                      } else if (columnName === 'images') {
                                        // Для чипів обрізаємо URL до 100 символів
                                        const imageValue = String(exampleValue);
                                        if (imageValue !== 'Немає зображень' && imageValue.length > 100) {
                                          exampleValue = imageValue.substring(0, 100) + '...';
                                        }
                                      }
                                      
                                      const label = typeof option === 'string' 
                                        ? option 
                                        : `${option.description} (${option.name})`;
                                      
                                      const displayLabel = exampleValue 
                                        ? (typeof option === 'string' ? `${option}: ${exampleValue}` : `${option.description || option.name}: ${exampleValue}`)
                                        : label;
                                      
                                      return (
                                        <SortableChip
                                          key={chipIndex}
                                          id={`priority-${index}-${chipIndex}`}
                                          label={displayLabel}
                                          title={exampleValue ? `Приклад: ${exampleValue}` : (typeof option === 'string' ? option : option.name)}
                                          sx={{ maxWidth: '100%' }}
                                          onDelete={() => {
                                            const priorityFields = mapping.orPriority 
                                              ? mapping.orPriority.split(',').map(f => f.trim()).filter(f => f)
                                              : [];
                                            const newPriorityFields = priorityFields.filter((_, i) => i !== chipIndex);
                                            updateColumnMapping(index, { ...mapping, orPriority: newPriorityFields.join(', ') });
                                          }}
                                        />
                                      );
                                    })}
                                  </Box>
                                </SortableContext>
                              </DndContext>
                            );
                          }}
                        />
                      </Grid>
                    )}
                    <Grid item xs={12}>
                      <TextField
                        fullWidth
                        label="Заміни значень (необов'язково)"
                        value={mapping._inputValue !== undefined ? mapping._inputValue : (mapping.valueReplacements ? Object.entries(mapping.valueReplacements).map(([k, v]) => `${k}=${v}`).join(', ') : '')}
                        onChange={(e) => {
                          let inputValue = e.target.value;
                          
                          // Автоматично додаємо кому після пробілу, якщо є вже знак =
                          if (inputValue.endsWith(' ') && !inputValue.endsWith(', ')) {
                            const textBeforeSpace = inputValue.slice(0, -1);
                            // Перевіряємо, чи є знак = і чи не закінчується вже на кому
                            if (textBeforeSpace.includes('=') && !textBeforeSpace.trim().endsWith(',')) {
                              inputValue = inputValue.slice(0, -1) + ', ';
                            }
                          }
                          
                          // Оновлюємо mapping тільки якщо введено правильний формат
                          if (!inputValue.trim()) {
                            updateColumnMapping(index, { ...mapping, valueReplacements: undefined, _inputValue: undefined });
                            return;
                          }
                          
                          // Парсимо формат "China=Китай, USA=США, =(Пусте значення)"
                          const replacements: Record<string, string> = {};
                          inputValue.split(',').forEach(pair => {
                            const trimmed = pair.trim();
                            if (trimmed && trimmed.includes('=')) {
                              const [key, ...valueParts] = trimmed.split('=');
                              const trimmedKey = key.trim();
                              const trimmedValue = valueParts.join('=').trim();
                              
                              // Дозволяємо порожній ключ для заміни порожніх значень
                              // Розділяємо логіку для порожніх ключів та звичайних
                              if (trimmedKey === '' && valueParts.length > 0) {
                                // Порожній ключ (для заміни порожніх комірок)
                                replacements[''] = trimmedValue;
                              } else if (trimmedKey !== undefined && key !== '' && valueParts.length > 0 && trimmedValue) {
                                // Звичайний ключ
                                replacements[trimmedKey] = trimmedValue;
                              }
                            }
                          });
                          
                          // Зберігаємо input значення навіть якщо воно не повністю валідне
                          updateColumnMapping(index, { 
                            ...mapping, 
                            valueReplacements: Object.keys(replacements).length > 0 ? replacements : undefined,
                            _inputValue: inputValue // Тимчасово зберігаємо input для відображення
                          });
                        }}
                        size="small"
                        placeholder="Наприклад: БУ=Вживана, =Нова, China=Китай, USA=США"
                        helperText="Формат: оригінал=заміна (розділено комами). =(Значення) для порожніх комірок"
                      />
                    </Grid>
                    {mapping.sourceColumns.includes('_static') && (
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          label="Власне значення (для всіх рядків)"
                          value={mapping.staticValue || ''}
                          onChange={(e) => updateColumnMapping(index, { ...mapping, staticValue: e.target.value })}
                          size="small"
                          placeholder="Наприклад: В наявності"
                          helperText="Це значення буде однаковим для всіх рядків у CSV"
                        />
                      </Grid>
                    )}
                    <Grid item xs={12}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={mapping.excludeRowIfValue || false}
                            onChange={(e) => updateColumnMapping(index, { ...mapping, excludeRowIfValue: e.target.checked })}
                            size="small"
                          />
                        }
                        label="Виключати рядок, якщо значення дорівнює"
                      />
                    </Grid>
                    {mapping.excludeRowIfValue && (
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          label="Значення для виключення"
                          value={mapping.excludeRowValue || '0'}
                          onChange={(e) => updateColumnMapping(index, { ...mapping, excludeRowValue: e.target.value })}
                          size="small"
                          placeholder="Наприклад: 0"
                          helperText="Рядок буде виключено, якщо значення в цьому стовпці дорівнює вказаному значенню"
                        />
                      </Grid>
                    )}
                  </Grid>
                    </SortableMappingItem>
                    ))}
                  </SortableContext>
                </DndContext>
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>
            Скасувати
          </Button>
          <Button onClick={handleSave} variant="contained" disabled={saving}>
            {saving ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CircularProgress size={16} color="inherit" />
                Збереження...
              </Box>
            ) : (
              'Зберегти'
            )}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог попередження при закритті з незбереженими змінами */}
      <Dialog open={showCloseWarning} onClose={handleCancelClose}>
        <DialogTitle>Є незбережені зміни</DialogTitle>
        <DialogContent>
          <DialogContentText>
            У вас є незбережені зміни. Ви впевнені, що хочете закрити діалог без збереження?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelClose}>Відмінити</Button>
          <Button onClick={handleConfirmClose} variant="contained" color="error">
            Закрити без збереження
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження видалення */}
      <Dialog open={showDeleteWarning} onClose={cancelDelete}>
        <DialogTitle>Видалити конфігурацію?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Ви впевнені, що хочете видалити цю конфігурацію? Це незворотній процес.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={cancelDelete}>Відмінити</Button>
          <Button onClick={confirmDelete} variant="contained" color="error">
            Видалити
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалогове вікно довідки */}
      <Dialog open={openHelpDialog} onClose={() => setOpenHelpDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          Довідка з налаштування експорту
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 2 }}>
            <Box>
              <Typography variant="h6" gutterBottom>
                1. Назва цільового стовпця
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                Це назва колонки, яка буде у вашому фінальному CSV файлі.
              </Typography>
              <Typography variant="body2" component="div" sx={{ bgcolor: 'grey.100', p: 1, borderRadius: 1, fontFamily: 'monospace' }}>
                Приклади: "Артикул", "Назва товару", "Категорія"
              </Typography>
            </Box>

            <Divider />

            <Box>
              <Typography variant="h6" gutterBottom>
                2. Вихідні стовпці
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                Виберіть поля з бази даних, які ви хочете експортувати. У списку ви побачите назву поля (українською) та її технічне ім'я (у дужках).
              </Typography>
               <Typography variant="body2" component="div" sx={{ bgcolor: 'grey.100', p: 1, borderRadius: 1 }}>
                 • <strong>Номер товару</strong> (catalogNumber)<br/>
                 • <strong>Номер на запчастині</strong> (partNumber)<br/>
                 • <strong>Назва українською</strong> (nameUA)<br/>
                 • <strong>Марка та модель</strong> (brandModel)
               </Typography>
            </Box>

            <Divider />

            <Box>
              <Typography variant="h6" gutterBottom>
                3. Стратегія об'єднання
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                Якщо ви обрали кілька полів, оберіть спосіб їх об'єднання:
              </Typography>
              <Typography variant="body2" component="div">
                • <strong>Об'єднати з пробілом:</strong> "Audi Q7 2020"<br/>
                • <strong>Об'єднати з комою:</strong> "Audi Q7 2020"<br/>
                • <strong>Використати перше значення:</strong> "Audi Q7"<br/>
                • <strong>Резервне значення:</strong> Використовує наступне джерело, якщо попереднє порожнє
              </Typography>
            </Box>

            <Divider />

            <Box>
              <Typography variant="h6" gutterBottom>
                Приклад налаштування
              </Typography>
              <Paper sx={{ p: 2, bgcolor: 'grey.50' }}>
                <Typography variant="body2" gutterBottom>
                  <strong>Номер товару</strong> → catalogNumber (без об'єднання)
                </Typography>
                <Typography variant="body2" gutterBottom>
                  <strong>Назва</strong> → nameUA (без об'єднання)
                </Typography>
                <Typography variant="body2" gutterBottom>
                  <strong>Повна назва</strong> → nameUA + alternativeNameUA (з пробілом)
                </Typography>
                <Typography variant="body2" gutterBottom>
                  <strong>Автомобіль</strong> → brandModel + year (з пробілом)
                </Typography>
              </Paper>
            </Box>

            <Divider />

            <Box>
              <Typography variant="h6" gutterBottom>
                Як виглядатиме CSV файл
              </Typography>
              <Paper sx={{ p: 0, overflow: 'hidden' }}>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ bgcolor: 'primary.main', color: 'white', fontWeight: 'bold' }}>Номер товару</TableCell>
                        <TableCell sx={{ bgcolor: 'primary.main', color: 'white', fontWeight: 'bold' }}>Назва</TableCell>
                        <TableCell sx={{ bgcolor: 'primary.main', color: 'white', fontWeight: 'bold' }}>Повна назва</TableCell>
                        <TableCell sx={{ bgcolor: 'primary.main', color: 'white', fontWeight: 'bold' }}>Автомобіль</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      <TableRow>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>TZ-001234</TableCell>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>Оливний фільтр</TableCell>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>Оливний фільтр Фільтр двигуна</TableCell>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>Audi Q7 2020</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell sx={{ bgcolor: 'white' }}>TZ-005678</TableCell>
                        <TableCell sx={{ bgcolor: 'white' }}>Повітряний фільтр</TableCell>
                        <TableCell sx={{ bgcolor: 'white' }}>Повітряний фільтр Фільтр повітря</TableCell>
                        <TableCell sx={{ bgcolor: 'white' }}>Volkswagen Golf 2019</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>TZ-009012</TableCell>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>Гальмівні колодки</TableCell>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>Гальмівні колодки Передні</TableCell>
                        <TableCell sx={{ bgcolor: 'grey.50' }}>BMW X5 2021</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                * Це приклад того, як будуть виглядати дані у експортованому CSV файлі
              </Typography>
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenHelpDialog(false)} variant="contained">
            Зрозуміло
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалогове вікно налаштувань експорту */}
      <Dialog 
        open={openExportSettingsDialog} 
        onClose={() => {}} 
        maxWidth="sm" 
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0,0,0,0.12)'
          }
        }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 2, fontWeight: 'bold' }}>
          Налаштування експорту
          <IconButton
            size="small"
            onClick={() => {
              setOpenExportSettingsDialog(false);
              setExportStartNumber('');
              setExportEndNumber('');
              setExportQuantity('');
              setFilterValuePartNumber('');
              setFilterValueCrossNumber('');
              setPartNumberList(['']);
              setCrossNumberList(['']);
              setItemNumberList(['']);
              setRangeStartNumber('');
              setRangeEndNumber('');
              setIncludeSamePartNumber(false);
              setIncludeSameCrossNumber(false);
            }}
            sx={{ 
              '&:hover': { 
                bgcolor: 'action.hover' 
              } 
            }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <RadioGroup value={exportOption} onChange={(e) => setExportOption(e.target.value as any)}>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', mb: 3, p: 2, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Radio value="all" />
                <Box sx={{ flex: 1 }}>
                  <Typography variant="body1" fontWeight="medium">Всі товари</Typography>
                  <Typography variant="caption" color="text.secondary">Експортує всі товари з бази</Typography>
                </Box>
              </Box>
              
              <Box sx={{ display: 'flex', alignItems: 'flex-start', mb: 3, p: 2, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Radio value="first" sx={{ mt: 0.5 }} />
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Box>
                    <Typography variant="body1" fontWeight="medium">Перші N товарів</Typography>
                    <Typography variant="caption" color="text.secondary">Експортує перші N товарів від найбільшого номера</Typography>
                  </Box>
                  <TextField
                    type="text"
                    size="small"
                    value={exportQuantity}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === '' || /^\d+$/.test(value)) {
                        setExportQuantity(value);
                      }
                    }}
                    placeholder="Кількість"
                    disabled={exportOption !== 'first'}
                    sx={{ width: 200 }}
                  />
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={includeSamePartNumber}
                          onChange={(e) => setIncludeSamePartNumber(e.target.checked)}
                          disabled={exportOption !== 'first'}
                        />
                      }
                      label="Включити товари з таким самим partNumber"
                    />
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={includeSameCrossNumber}
                          onChange={(e) => setIncludeSameCrossNumber(e.target.checked)}
                          disabled={exportOption !== 'first'}
                        />
                      }
                      label="Включити товари з такими самими crossNumbers"
                    />
                  </Box>
                </Box>
              </Box>
              
              <Box sx={{ display: 'flex', alignItems: 'flex-start', mb: 3, p: 2, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Radio value="byNumber" sx={{ mt: 0.5 }} />
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Box>
                    <Typography variant="body1" fontWeight="medium">За номером товару</Typography>
                    <Typography variant="caption" color="text.secondary">Експортує тільки товар з зазначеним номером</Typography>
                  </Box>
                  {exportOption === 'byNumber' && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {itemNumberList.map((number, index) => (
                        <Box key={index} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                          <TextField
                            type="text"
                            size="small"
                            value={number}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === '' || /^\d+$/.test(value)) {
                                const newList = [...itemNumberList];
                                newList[index] = value;
                                setItemNumberList(newList);
                              }
                            }}
                            placeholder="Номер товару"
                            sx={{ width: 250 }}
                          />
                          {itemNumberList.length > 1 && (
                            <IconButton
                              size="small"
                              onClick={() => {
                                const newList = itemNumberList.filter((_, i) => i !== index);
                                setItemNumberList(newList);
                              }}
                            >
                              <DeleteIcon />
                            </IconButton>
                          )}
                        </Box>
                      ))}
                      <Button
                        size="small"
                        startIcon={<AddIcon />}
                        onClick={() => setItemNumberList([...itemNumberList, ''])}
                        sx={{ width: 'fit-content' }}
                      >
                        Додати ще номер товару
                      </Button>
                    </Box>
                  )}
                </Box>
              </Box>
              
              <Box sx={{ display: 'flex', alignItems: 'flex-start', mb: 2, p: 2, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Radio value="byRange" sx={{ mt: 0.5 }} />
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Box>
                    <Typography variant="body1" fontWeight="medium">За діапазоном</Typography>
                    <Typography variant="caption" color="text.secondary">Експортує товари в діапазоні між двома номерами</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                      type="text"
                      size="small"
                      value={rangeStartNumber}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === '' || /^\d+$/.test(value)) {
                          setRangeStartNumber(value);
                        }
                      }}
                      placeholder="Від"
                      disabled={exportOption !== 'byRange'}
                      sx={{ width: 120 }}
                    />
                    <TextField
                      type="text"
                      size="small"
                      value={rangeEndNumber}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === '' || /^\d+$/.test(value)) {
                          setRangeEndNumber(value);
                        }
                      }}
                      placeholder="До"
                      disabled={exportOption !== 'byRange'}
                      sx={{ width: 120 }}
                    />
                  </Box>
                </Box>
              </Box>
              
              {/* За номером запчастини */}
              <Box sx={{ display: 'flex', alignItems: 'flex-start', mb: 3, p: 2, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Radio value="byPartNumber" sx={{ mt: 0.5 }} />
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Box>
                    <Typography variant="body1" fontWeight="medium">За номером запчастини</Typography>
                    <Typography variant="caption" color="text.secondary">Експортує товари за номером запчастини (partNumber)</Typography>
                  </Box>
                  {exportOption === 'byPartNumber' && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {partNumberList.map((number, index) => (
                        <Box key={index} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                          <TextField
                            type="text"
                            size="small"
                            value={number}
                            onChange={(e) => {
                              const newList = [...partNumberList];
                              newList[index] = e.target.value;
                              setPartNumberList(newList);
                            }}
                            placeholder="Номер запчастини"
                            sx={{ width: 250 }}
                          />
                          {partNumberList.length > 1 && (
                            <IconButton
                              size="small"
                              onClick={() => {
                                const newList = partNumberList.filter((_, i) => i !== index);
                                setPartNumberList(newList);
                              }}
                            >
                              <DeleteIcon />
                            </IconButton>
                          )}
                        </Box>
                      ))}
                      <Button
                        size="small"
                        startIcon={<AddIcon />}
                        onClick={() => setPartNumberList([...partNumberList, ''])}
                        sx={{ width: 'fit-content' }}
                      >
                        Додати ще номер
                      </Button>
                    </Box>
                  )}
                </Box>
              </Box>
              
              {/* За крос-номером */}
              <Box sx={{ display: 'flex', alignItems: 'flex-start', mb: 2, p: 2, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Radio value="byCrossNumber" sx={{ mt: 0.5 }} />
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Box>
                    <Typography variant="body1" fontWeight="medium">За крос-номером</Typography>
                    <Typography variant="caption" color="text.secondary">Експортує товари за крос-номером (crossNumbers)</Typography>
                  </Box>
                  {exportOption === 'byCrossNumber' && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {crossNumberList.map((number, index) => (
                        <Box key={index} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                          <TextField
                            type="text"
                            size="small"
                            value={number}
                            onChange={(e) => {
                              const newList = [...crossNumberList];
                              newList[index] = e.target.value;
                              setCrossNumberList(newList);
                            }}
                            placeholder="Крос-номер"
                            sx={{ width: 250 }}
                          />
                          {crossNumberList.length > 1 && (
                            <IconButton
                              size="small"
                              onClick={() => {
                                const newList = crossNumberList.filter((_, i) => i !== index);
                                setCrossNumberList(newList);
                              }}
                            >
                              <DeleteIcon />
                            </IconButton>
                          )}
                        </Box>
                      ))}
                      <Button
                        size="small"
                        startIcon={<AddIcon />}
                        onClick={() => setCrossNumberList([...crossNumberList, ''])}
                        sx={{ width: 'fit-content' }}
                      >
                        Додати ще крос-номер
                      </Button>
                    </Box>
                  )}
                </Box>
              </Box>
            </RadioGroup>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, pt: 1, justifyContent: 'flex-end' }}>
          <Button
            variant="contained"
            onClick={() => {
              if (currentConfigId) {
                const newSettings: any = { exportAll: true, limit: null };
                
                if (exportOption === 'all') {
                  newSettings.exportAll = true;
                } else if (exportOption === 'first') {
                  newSettings.exportAll = false;
                  newSettings.limit = exportQuantity ? parseInt(exportQuantity) : 100;
                  newSettings.includeSamePartNumber = includeSamePartNumber;
                  newSettings.includeSameCrossNumber = includeSameCrossNumber;
                } else if (exportOption === 'byNumber') {
                  newSettings.exportAll = false;
                  // Збираємо всі номери зі списку, які не порожні
                  const numbers = itemNumberList.filter(num => num.trim() !== '');
                  // Зберігаємо перший номер для зворотної сумісності
                  newSettings.startFrom = numbers.length > 0 ? numbers[0] : exportStartNumber;
                  // Якщо є кілька номерів, зберігаємо їх як додаткові
                  if (numbers.length > 1) {
                    newSettings.itemNumbers = numbers;
                  }
                } else if (exportOption === 'byRange') {
                  newSettings.exportAll = false;
                  newSettings.startFrom = rangeStartNumber;
                  newSettings.endTo = rangeEndNumber;
                } else if (exportOption === 'byPartNumber') {
                  newSettings.exportAll = false;
                  newSettings.filterBy = 'partNumber';
                  // Збираємо всі номери зі списку, які не порожні
                  const numbers = partNumberList.filter(num => num.trim() !== '');
                  newSettings.filterValue = numbers.length > 0 ? numbers : (filterValuePartNumber || '');
                } else if (exportOption === 'byCrossNumber') {
                  newSettings.exportAll = false;
                  newSettings.filterBy = 'crossNumber';
                  // Збираємо всі крос-номери зі списку, які не порожні
                  const numbers = crossNumberList.filter(num => num.trim() !== '');
                  newSettings.filterValue = numbers.length > 0 ? numbers : (filterValueCrossNumber || '');
                }
                
                setExportSettings(prev => ({ ...prev, [currentConfigId]: newSettings }));
              }
              setOpenExportSettingsDialog(false);
            }}
          >
            Застосувати
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

