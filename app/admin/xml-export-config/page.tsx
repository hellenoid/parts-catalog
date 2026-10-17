'use client';

import React, { useState, useEffect } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { useRouter } from 'next/navigation';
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
  Grid,
  Card,
  CardContent,
  CardHeader,
  Divider,
  CircularProgress,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Chip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  InputAdornment
} from '@mui/material';
import {
  Add as AddIcon,
  Save as SaveIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Download as DownloadIcon,
  Close as CloseIcon,
  Link as LinkIcon,
  ExpandMore as ExpandMoreIcon,
  Info as InfoIcon,
  Refresh as RefreshIcon,
  OpenInNew as OpenInNewIcon
} from '@mui/icons-material';

interface FieldMapping {
  targetField: string;
  targetLabel: string; // Пояснення що це за поле
  targetDescription: string; // Детальніше пояснення
  sourceFields: string[]; // Можна обрати декілька джерел
  mergeStrategy: 'first' | 'concat' | 'concat-space' | 'priority'; // Як об'єднувати декілька джерел
  required: boolean; // Чи обов'язкове поле
  dataType?: 'text' | 'number' | 'url' | 'image'; // Тип даних для валідації
}

interface FieldOption {
  value: string;
  label: string;
  category: string;
}

interface MarketplaceTemplate {
  _id?: string;
  id: string;
  name: string;
  description: string;
  rootElement: string;
  itemElement: string;
  fieldMappings: FieldMapping[];
  // Предналаштовані поля XML з поясненнями
  xmlFields: {
    targetField: string;
    targetLabel: string;
    targetDescription: string;
    required: boolean;
    dataType?: 'text' | 'number' | 'url' | 'image';
  }[];
}

// Людяні назви для полів джерела з категоріями
const FIELD_OPTIONS: FieldOption[] = [
  // Основні поля
  { value: 'manufacturerNumber', label: 'Артикул запчастини', category: 'Основні' },
  { value: 'partNumber', label: 'Номер запчастини', category: 'Основні' },
  { value: 'catalogNumber', label: 'Номер у каталозі', category: 'Основні' },
  { value: 'itemNumber', label: 'Номер товару', category: 'Основні' },
  { value: 'name', label: 'Назва', category: 'Основні' },
  { value: 'nameUA', label: 'Назва українською', category: 'Основні' },
  { value: 'nameRU', label: 'Назва російською', category: 'Основні' },
  { value: 'price', label: 'Ціна', category: 'Основні' },
  { value: 'description', label: 'Опис', category: 'Основні' },
  { value: 'images', label: 'Фото', category: 'Основні' },
  
  // Наявність
  { value: 'availability.free', label: 'Кількість в наявності', category: 'Наявність' },
  { value: 'availability', label: 'Наявність', category: 'Наявність' },
  
  // Категорії
  { value: 'group', label: 'Група', category: 'Категорії' },
  { value: 'category', label: 'Категорія', category: 'Категорії' },
  { value: 'subgroup', label: 'Підгрупа', category: 'Категорії' },
  
  // Донор
  { value: 'donorNumber', label: 'Номер донора', category: 'Донор' },
  { value: 'brand', label: 'Виробник (Бренд)', category: 'Донор' },
  { value: 'make', label: 'Марка', category: 'Донор' },
  { value: 'model', label: 'Модель', category: 'Донор' },
  { value: 'modelName', label: 'Назва моделі', category: 'Донор' },
  { value: 'year', label: 'Рік', category: 'Донор' },
  { value: 'engine', label: 'Двигун', category: 'Донор' },
  { value: 'driveTrain', label: 'Привід', category: 'Донор' },
  { value: 'drive', label: 'Привід (старе поле)', category: 'Донор' },
  
  // Крос-номери
  { value: 'crossNumbers', label: 'Крос-номери', category: 'Крос-номери' },
  
  // Стан
  { value: 'condition', label: 'Стан', category: 'Стан' },
  
  // OE поля (з OE бази) - тільки специфічні поля без дублювання
  { value: 'oe_partNumber', label: 'OE: Номер запчастини', category: 'OE база' },
  { value: 'oe_group', label: 'OE: Група', category: 'OE база' },
  { value: 'oe_category', label: 'OE: Категорія', category: 'OE база' },
  { value: 'oe_subgroup', label: 'OE: Підгрупа', category: 'OE база' },
  { value: 'oe_crossNumbers', label: 'OE: Крос-номери', category: 'OE база' },
  { value: 'oe_price', label: 'OE: Ціна', category: 'OE база' },
  { value: 'oe_description', label: 'OE: Опис', category: 'OE база' },
  { value: 'oe_siteSection', label: 'OE: Розділ сайту', category: 'OE база' },
  
  // Дата створення
  { value: 'createdAt', label: 'Дата створення', category: 'Інше' },
  
  // Очищені версії
  { value: 'manufacturerNumberClean', label: 'Артикул без дефісів', category: 'Очищені' },
  { value: 'crossNumbersClean', label: 'Крос-номери без дефісів', category: 'Очищені' },
  { value: 'oe_partNumberClean', label: 'OE: Артикул без дефісів', category: 'Очищені' },
  { value: 'oe_crossNumbersClean', label: 'OE: Крос-номери без дефісів', category: 'Очищені' },
  
  // Стан (іконки)
  { value: 'condition_icon', label: 'Стан (іконка)', category: 'Стан' },
  { value: 'condition_2', label: 'Стан (скорочено)', category: 'Стан' },
  
  // Донор Plus
  { value: 'donorPlus', label: 'Донор (повна інформація)', category: 'Донор' },
];

// Словник для пошуку за технічним назвою
const FIELD_LABELS: Record<string, string> = {};
FIELD_OPTIONS.forEach(opt => {
  FIELD_LABELS[opt.value] = opt.label;
});

interface MarketplaceTemplate {
  _id?: string;
  id: string;
  name: string;
  description: string;
  rootElement: string;
  itemElement: string;
  fieldMappings: FieldMapping[];
}

interface XmlExportConfig {
  _id?: string;
  name: string;
  description: string;
  rootElement: string;
  itemElement: string;
  fieldMappings: FieldMapping[];
  createdAt?: string;
  updatedAt?: string;
}

interface ExportLink {
  _id?: string;
  configId: string;
  name: string;
  description: string;
  token: string;
  customBaseUrl?: string;
  filters?: {
    limit?: number;
    startFrom?: string;
    endTo?: string;
    filterBy?: string;
    filterValue?: string;
  };
  active: boolean;
  createdAt?: string;
  exportUrl?: string;
}

interface XmlRefreshJob {
  _id?: string;
  configId: string;
  status: 'queued' | 'running' | 'done' | 'error';
  createdAt?: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  error?: string | null;
  bytes?: number;
  linksRefreshed?: number;
  lastDataUpdate?: string | null;
  partsCount?: number;
}

export default function XmlExportConfigPage() {
  const { showNotification } = useNotificationContext();
  const router = useRouter();
  
  const [configs, setConfigs] = useState<XmlExportConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingConfig, setEditingConfig] = useState<XmlExportConfig | null>(null);
  const [availableColumns, setAvailableColumns] = useState<string[]>([]);
  const [configName, setConfigName] = useState('');
  const [configDescription, setConfigDescription] = useState('');
  const [rootElement, setRootElement] = useState('catalog');
  const [itemElement, setItemElement] = useState('item');
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([]);
  const [showXmlPreview, setShowXmlPreview] = useState(false);
  
  // Посилання
  const [links, setLinks] = useState<ExportLink[]>([]);
  const [openLinksDialog, setOpenLinksDialog] = useState(false);
  const [openCreateLinkDialog, setOpenCreateLinkDialog] = useState(false);
  const [currentConfigId, setCurrentConfigId] = useState<string | null>(null);
  const [linkName, setLinkName] = useState('');
  const [linkDescription, setLinkDescription] = useState('');
  const [linkCustomBaseUrl, setLinkCustomBaseUrl] = useState('');
  const [linkFilters, setLinkFilters] = useState({
    limit: '',
    startFrom: '',
    endTo: '',
    filterBy: '',
    filterValue: ''
  });
  
  // Шаблони маркетплейсів
  const [marketplaceTemplates, setMarketplaceTemplates] = useState<MarketplaceTemplate[]>([]);
  const [openTemplateDialog, setOpenTemplateDialog] = useState(false);
  const [downloadingXml, setDownloadingXml] = useState<string | null>(null);
  const [downloadProgressSec, setDownloadProgressSec] = useState(0);
  const [downloadingConfigName, setDownloadingConfigName] = useState('');
  const [refreshJobs, setRefreshJobs] = useState<Record<string, XmlRefreshJob | null>>({});

  // Діалоги підтвердження
  const [openDeleteConfigDialog, setOpenDeleteConfigDialog] = useState(false);
  const [deleteConfigId, setDeleteConfigId] = useState<string | null>(null);
  const [openDeleteLinkDialog, setOpenDeleteLinkDialog] = useState(false);
  const [deleteLinkId, setDeleteLinkId] = useState<string | null>(null);
  const [openSaveWarningDialog, setOpenSaveWarningDialog] = useState(false);
  const [saveWarningMessage, setSaveWarningMessage] = useState('');
  const [pendingSaveAction, setPendingSaveAction] = useState<(() => void) | null>(null);

  useEffect(() => {
    fetchConfigs();
    fetchAvailableColumns();
    fetchMarketplaceTemplates();
  }, []);

  // Статуси фонових оновлень
  useEffect(() => {
    if (configs.length === 0) return;

    let cancelled = false;

    const loadStatuses = async () => {
      const entries = await Promise.all(
        configs.map(async (config) => {
          if (!config._id) return null;
          try {
            const response = await fetch(`/api/xml-export-config/${config._id}/refresh`);
            if (!response.ok) return { id: config._id, job: null };
            const data = await response.json();
            return { id: config._id, job: (data.job as XmlRefreshJob | null) || null };
          } catch {
            return { id: config._id, job: null };
          }
        })
      );

      if (cancelled) return;
      const next: Record<string, XmlRefreshJob | null> = {};
      entries.forEach((entry) => {
        if (entry) next[entry.id] = entry.job;
      });
      setRefreshJobs(next);
    };

    void loadStatuses();
    const timer = window.setInterval(() => {
      void loadStatuses();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [configs]);

  // Прогрів кешу XML у фоні — наступне завантаження буде миттєвим
  useEffect(() => {
    if (configs.length === 0) return;
    configs.forEach((config) => {
      if (!config._id) return;
      void fetch(`/api/xml-export-config/${config._id}/export?warm=1`).catch(() => undefined);
    });
  }, [configs]);

  // Попередження при спробі залишити сторінку під час генерації XML
  useEffect(() => {
    if (!downloadingXml) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [downloadingXml]);

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/xml-export-config');
      if (response.ok) {
        const data = await response.json();
        setConfigs(data.configs || []);
      }
    } catch (error) {
      showNotification('Помилка завантаження конфігурацій', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableColumns = async () => {
    // Використовуємо наші визначені поля замість запиту до бази
    setAvailableColumns(FIELD_OPTIONS.map(opt => opt.value));
  };

  const fetchMarketplaceTemplates = async () => {
    try {
      const response = await fetch('/api/marketplace-templates');
      if (response.ok) {
        const data = await response.json();
        setMarketplaceTemplates(data.templates || []);
      }
    } catch (error) {
      console.error('Error fetching marketplace templates:', error);
    }
  };

  const handleOpenDialog = (config?: XmlExportConfig) => {
    if (config) {
      setEditingConfig(config);
      setConfigName(config.name);
      setConfigDescription(config.description);
      setRootElement(config.rootElement);
      setItemElement(config.itemElement);
      setFieldMappings(config.fieldMappings || []);
    } else {
      setEditingConfig(null);
      setConfigName('');
      setConfigDescription('');
      setRootElement('catalog');
      setItemElement('item');
      setFieldMappings([]);
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingConfig(null);
    setConfigName('');
    setConfigDescription('');
    setRootElement('catalog');
    setItemElement('item');
    setFieldMappings([]);
  };

  const handleSaveConfig = async () => {
    if (!configName.trim()) {
      showNotification('Введіть назву конфігурації', 'error');
      return;
    }

    // Перевіряємо обов'язкові поля
    const missingRequiredSources = fieldMappings.filter(m =>
      m.required && (!m.sourceFields || m.sourceFields.length === 0)
    );

    if (missingRequiredSources.length > 0) {
      setSaveWarningMessage(`Обов'язкові поля без джерел даних: ${missingRequiredSources.map(m => m.targetLabel || m.targetField).join(', ')}`);
      setPendingSaveAction(() => executeSaveConfig);
      setOpenSaveWarningDialog(true);
      return;
    }

    // Попередження про порожні необов'язкові поля
    const missingOptionalSources = fieldMappings.filter(m =>
      !m.required && (!m.sourceFields || m.sourceFields.length === 0)
    );

    if (missingOptionalSources.length > 0) {
      showNotification(`Поля без джерел (не вивантажуватимуться): ${missingOptionalSources.map(m => m.targetLabel || m.targetField).join(', ')}`, 'warning');
    }

    executeSaveConfig();
  };

  const executeSaveConfig = async () => {
    setSaving(true);
    try {
      const configData: XmlExportConfig = {
        name: configName,
        description: configDescription,
        rootElement,
        itemElement,
        fieldMappings
      };

      if (editingConfig?._id) {
        configData._id = editingConfig._id;
        const response = await fetch(`/api/xml-export-config/${editingConfig._id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(configData)
        });
        if (response.ok) {
          showNotification('Конфігурація оновлена', 'success');
          fetchConfigs();
        } else {
          showNotification('Помилка оновлення конфігурації', 'error');
        }
      } else {
        const response = await fetch('/api/xml-export-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(configData)
        });
        if (response.ok) {
          showNotification('Конфігурація створена', 'success');
          fetchConfigs();
        } else {
          showNotification('Помилка створення конфігурації', 'error');
        }
      }
      handleCloseDialog();
    } catch (error) {
      showNotification('Помилка збереження конфігурації', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfig = async (id: string) => {
    setDeleteConfigId(id);
    setOpenDeleteConfigDialog(true);
  };

  const confirmDeleteConfig = async () => {
    if (!deleteConfigId) return;

    try {
      const response = await fetch(`/api/xml-export-config/${deleteConfigId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        showNotification('Конфігурація видалена', 'success');
        fetchConfigs();
      } else {
        showNotification('Помилка видалення конфігурації', 'error');
      }
    } catch (error) {
      showNotification('Помилка видалення конфігурації', 'error');
    } finally {
      setOpenDeleteConfigDialog(false);
      setDeleteConfigId(null);
    }
  };

  const handleRefreshXml = async (id: string) => {
    try {
      const response = await fetch(`/api/xml-export-config/${id}/refresh`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showNotification(data.details || data.error || 'Не вдалося запустити оновлення', 'error');
        return;
      }

      if (data.job) {
        setRefreshJobs((prev) => ({ ...prev, [id]: data.job as XmlRefreshJob }));
      }

      showNotification(
        data.alreadyRunning
          ? 'Оновлення вже виконується на сервері — можна закрити сторінку'
          : 'Оновлення XML запущено на сервері. Можна закрити сторінку або вимкнути ПК (якщо сервер у хмарі).',
        'info'
      );
    } catch {
      showNotification('Не вдалося запустити оновлення XML', 'error');
    }
  };

  const formatJobStatus = (job: XmlRefreshJob | null | undefined) => {
    if (!job) return null;
    if (job.status === 'queued' || job.status === 'running') {
      return { label: 'Оновлюється на сервері…', color: 'warning' as const };
    }
    if (job.status === 'done') {
      const when = job.finishedAt ? new Date(job.finishedAt).toLocaleString('uk-UA') : '';
      const dataUpdate = job.lastDataUpdate ? new Date(job.lastDataUpdate).toLocaleString('uk-UA') : '';
      return {
        label: when ? `Ручне: ${when}` : 'Оновлено',
        dataUpdate: dataUpdate ? `Дані: ${dataUpdate}` : null,
        color: 'success' as const
      };
    }
    if (job.status === 'error') {
      return { label: `Помилка: ${job.error || 'невідома'}`, color: 'error' as const };
    }
    return null;
  };

  const handleDownloadXml = async (id: string, configName?: string) => {
    setDownloadingXml(id);
    setDownloadingConfigName(configName || 'export');
    setDownloadProgressSec(0);

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setDownloadProgressSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    try {
      const response = await fetch(`/api/xml-export-config/${id}/export`);
      if (!response.ok) {
        let details = '';
        try {
          const errorData = await response.json();
          details = errorData.details || errorData.error || '';
        } catch {
          // ignore
        }
        showNotification(
          details ? `Помилка завантаження XML: ${details}` : 'Помилка завантаження XML',
          'error'
        );
        return;
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const fileNameMatch = disposition.match(/filename="?([^"]+)"?/i);
      const fileName = fileNameMatch?.[1] || `${configName || 'export'}.xml`;

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      const fromCache = response.headers.get('X-XML-Cache') === 'HIT';
      showNotification(
        fromCache ? 'XML завантажено з кешу' : 'XML файл успішно завантажено',
        'success'
      );
    } catch {
      showNotification('Помилка завантаження XML', 'error');
    } finally {
      window.clearInterval(timer);
      setDownloadingXml(null);
      setDownloadProgressSec(0);
      setDownloadingConfigName('');
    }
  };

  const handleAddFieldMapping = () => {
    setFieldMappings([...fieldMappings, { 
      targetField: '', 
      targetLabel: '', 
      targetDescription: '', 
      sourceFields: [] as string[], 
      mergeStrategy: 'first' as const, 
      required: false,
      dataType: 'text' as const
    }]);
  };

  const handleRemoveFieldMapping = (index: number) => {
    setFieldMappings(fieldMappings.filter((_, i) => i !== index));
  };

  const handleFieldMappingChange = (index: number, field: keyof FieldMapping, value: string | string[] | boolean | 'first' | 'concat' | 'concat-space' | 'priority' | 'text' | 'number' | 'url' | 'image') => {
    const newMappings = [...fieldMappings];
    (newMappings[index] as any)[field] = value;
    setFieldMappings(newMappings);
  };

  const handleSourceFieldToggle = (index: number, sourceField: string) => {
    const newMappings = [...fieldMappings];
    const currentSources = newMappings[index].sourceFields || [];
    
    if (currentSources.includes(sourceField)) {
      newMappings[index].sourceFields = currentSources.filter(f => f !== sourceField);
    } else {
      newMappings[index].sourceFields = [...currentSources, sourceField];
    }
    
    setFieldMappings(newMappings);
  };

  // Функції для роботи з посиланнями
  const handleOpenLinksDialog = async (configId: string) => {
    setCurrentConfigId(configId);
    await fetchLinks(configId);
    setOpenLinksDialog(true);
  };

  const fetchLinks = async (configId: string) => {
    try {
      const response = await fetch(`/api/xml-export-config/${configId}/links`);
      if (response.ok) {
        const data = await response.json();
        setLinks(data.links || []);
      }
    } catch (error) {
      showNotification('Помилка завантаження посилань', 'error');
    }
  };

  const handleOpenCreateLinkDialog = () => {
    setLinkName('');
    setLinkDescription('');
    setLinkCustomBaseUrl('');
    setLinkFilters({
      limit: '',
      startFrom: '',
      endTo: '',
      filterBy: '',
      filterValue: ''
    });
    setOpenCreateLinkDialog(true);
  };

  const handleCloseCreateLinkDialog = () => {
    setOpenCreateLinkDialog(false);
    setLinkName('');
    setLinkDescription('');
    setLinkCustomBaseUrl('');
    setLinkFilters({
      limit: '',
      startFrom: '',
      endTo: '',
      filterBy: '',
      filterValue: ''
    });
  };

  const handleCreateLink = async () => {
    if (!linkName.trim()) {
      showNotification('Введіть назву посилання', 'error');
      return;
    }

    if (!currentConfigId) {
      showNotification('Конфігурація не вибрана', 'error');
      return;
    }

    try {
      const linkData = {
        name: linkName,
        description: linkDescription,
        customBaseUrl: linkCustomBaseUrl || undefined,
        filters: {
          limit: linkFilters.limit ? parseInt(linkFilters.limit) : undefined,
          startFrom: linkFilters.startFrom || undefined,
          endTo: linkFilters.endTo || undefined,
          filterBy: linkFilters.filterBy || undefined,
          filterValue: linkFilters.filterValue || undefined
        }
      };

      const response = await fetch(`/api/xml-export-config/${currentConfigId}/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(linkData)
      });

      if (response.ok) {
        const data = await response.json();
        showNotification(
          data.exportUrl
            ? `Посилання створено. Скопіюйте URL для маркетплейсу.`
            : 'Посилання створено',
          'success'
        );
        if (data.exportUrl) {
          try {
            await navigator.clipboard.writeText(data.exportUrl);
            showNotification('URL скопійовано в буфер обміну', 'success');
          } catch {
            // ignore clipboard errors
          }
        }
        handleCloseCreateLinkDialog();
        fetchLinks(currentConfigId);
      } else {
        showNotification('Помилка створення посилання', 'error');
      }
    } catch (error) {
      showNotification('Помилка створення посилання', 'error');
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    setDeleteLinkId(linkId);
    setOpenDeleteLinkDialog(true);
  };

  const confirmDeleteLink = async () => {
    if (!deleteLinkId || !currentConfigId) return;

    try {
      const response = await fetch(`/api/xml-export-config/${currentConfigId}/links/${deleteLinkId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        showNotification('Посилання видалено', 'success');
        fetchLinks(currentConfigId);
      } else {
        showNotification('Помилка видалення посилання', 'error');
      }
    } catch (error) {
      showNotification('Помилка видалення посилання', 'error');
    } finally {
      setOpenDeleteLinkDialog(false);
      setDeleteLinkId(null);
    }
  };

  const handleCopyLink = (exportUrl: string) => {
    navigator.clipboard.writeText(exportUrl);
    showNotification('Посилання скопійовано', 'success');
  };

  const handleDownloadXmlByUrl = async (exportUrl: string) => {
    try {
      const response = await fetch(exportUrl);
      if (!response.ok) {
        showNotification('Помилка завантаження XML', 'error');
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'export.xml';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showNotification('XML файл успішно завантажено', 'success');
    } catch {
      showNotification('Помилка завантаження XML', 'error');
    }
  };

  const handleApplyTemplate = (template: MarketplaceTemplate) => {
    setConfigName(template.name);
    setConfigDescription(`Конфігурація на основі шаблону: ${template.description}`);
    setRootElement(template.rootElement);
    setItemElement(template.itemElement);
    
    // Перетворюємо fieldMappings з новою структурою
    const convertedMappings = template.fieldMappings.map((mapping: any) => {
      // Перевіряємо чи це стара чи нова структура
      if (mapping.sourceFields && Array.isArray(mapping.sourceFields)) {
        return {
          targetField: mapping.targetField,
          targetLabel: mapping.targetLabel || mapping.targetField,
          targetDescription: mapping.targetDescription || '',
          sourceFields: mapping.sourceFields,
          mergeStrategy: (mapping.mergeStrategy || 'first') as 'first' | 'concat' | 'concat-space' | 'priority',
          required: mapping.required !== undefined ? mapping.required : true,
          dataType: (mapping.dataType || 'text') as 'text' | 'number' | 'url' | 'image'
        };
      } else {
        // Конвертуємо зі старої структури
        return {
          targetField: mapping.targetField,
          targetLabel: mapping.targetField,
          targetDescription: '',
          sourceFields: [mapping.sourceField || ''],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'text' as const
        };
      }
    });
    
    setFieldMappings(convertedMappings);
    setOpenTemplateDialog(false);
    setEditingConfig(null);
    setOpenDialog(true);
    showNotification(`Шаблон "${template.name}" застосовано - налаштуйте джерела даних`, 'success');
  };

  if (loading) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h4">Налаштування експорту XML</Typography>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => setOpenTemplateDialog(true)}
            >
              Створити за шаблоном
            </Button>
            <Button
              variant="outlined"
              onClick={() => router.push('/admin/marketplace-templates')}
            >
              Управління шаблонами
            </Button>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => handleOpenDialog()}
            >
              Створити конфігурацію
            </Button>
          </Box>
        </Box>

        <Grid container spacing={3}>
          {configs.map((config) => (
            <Grid item xs={12} md={6} key={config._id}>
              <Card>
                <CardHeader
                  title={config.name}
                  subheader={config.description}
                  action={
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Tooltip title="Оновити XML на сервері (можна закрити сторінку)">
                        <span>
                          <IconButton
                            onClick={() => handleRefreshXml(config._id!)}
                            disabled={
                              !!downloadingXml ||
                              refreshJobs[config._id!]?.status === 'queued' ||
                              refreshJobs[config._id!]?.status === 'running'
                            }
                            color="primary"
                          >
                            {refreshJobs[config._id!]?.status === 'queued' ||
                            refreshJobs[config._id!]?.status === 'running' ? (
                              <CircularProgress size={24} />
                            ) : (
                              <RefreshIcon />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Завантажити XML">
                        <span>
                          <IconButton 
                            onClick={() => handleDownloadXml(config._id!, config.name)}
                            disabled={!!downloadingXml}
                          >
                            {downloadingXml === config._id ? (
                              <CircularProgress size={24} />
                            ) : (
                              <DownloadIcon />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Посилання для маркетплейсів">
                        <IconButton onClick={() => handleOpenLinksDialog(config._id!)}>
                          <LinkIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Редагувати">
                        <IconButton onClick={() => handleOpenDialog(config)}>
                          <EditIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Видалити">
                        <IconButton onClick={() => handleDeleteConfig(config._id!)} color="error">
                          <DeleteIcon />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  }
                />
                <CardContent>
                  {(() => {
                    const status = formatJobStatus(refreshJobs[config._id!]);
                    if (!status) return null;
                    return (
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mb: 1.5 }}>
                        <Chip
                          label={status.label}
                          color={status.color}
                          size="small"
                        />
                        {status.dataUpdate && (
                          <Chip
                            label={status.dataUpdate}
                            color="info"
                            size="small"
                            variant="outlined"
                          />
                        )}
                      </Box>
                    );
                  })()}
                  <Typography variant="body2" color="text.secondary">
                    Кореневий елемент: {config.rootElement}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Елемент товару: {config.itemElement}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Кількість полів: {config.fieldMappings?.length || 0}
                  </Typography>
                  {config.fieldMappings && config.fieldMappings.length > 0 && (
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="caption" color="text.secondary">
                        Поля: {config.fieldMappings.slice(0, 3).map(m => {
                          const sourceFields = m.sourceFields || [];
                          if (sourceFields.length > 0) {
                            const fieldOption = FIELD_OPTIONS.find(opt => opt.value === sourceFields[0]);
                            return fieldOption ? fieldOption.label : sourceFields[0];
                          }
                          return m.targetField;
                        }).join(', ')}
                        {config.fieldMappings.length > 3 && ` та ще ${config.fieldMappings.length - 3}`}
                      </Typography>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>

        {/* Діалог створення/редагування конфігурації */}
        <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
          <DialogTitle>
            {editingConfig ? 'Редагувати конфігурацію' : 'Створити конфігурацію'}
          </DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              margin="dense"
              label="Назва"
              fullWidth
              variant="outlined"
              value={configName}
              onChange={(e) => setConfigName(e.target.value)}
              sx={{ mb: 2 }}
            />
            <TextField
              margin="dense"
              label="Опис"
              fullWidth
              variant="outlined"
              multiline
              rows={2}
              value={configDescription}
              onChange={(e) => setConfigDescription(e.target.value)}
              sx={{ mb: 2 }}
            />
            <TextField
              margin="dense"
              label="Кореневий елемент XML"
              fullWidth
              variant="outlined"
              value={rootElement}
              onChange={(e) => setRootElement(e.target.value)}
              sx={{ mb: 2 }}
              placeholder="наприклад: products, catalog, yml_catalog"
              helperText="Назва кореневого тегу (зазвичай products, catalog)"
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title="Назва зовнішнього тегу, що обгортає всі товари">
                      <InfoIcon color="action" fontSize="small" sx={{ cursor: 'help' }} />
                    </Tooltip>
                  </InputAdornment>
                )
              }}
            />
            <TextField
              margin="dense"
              label="Елемент товару XML"
              fullWidth
              variant="outlined"
              value={itemElement}
              onChange={(e) => setItemElement(e.target.value)}
              sx={{ mb: 2 }}
              placeholder="наприклад: product, offer, item"
              helperText="Назва тегу для кожного товару"
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title="Назва тегу, що обгортає дані кожного окремого товару">
                      <InfoIcon color="action" fontSize="small" sx={{ cursor: 'help' }} />
                    </Tooltip>
                  </InputAdornment>
                )
              }}
            />

            <Divider sx={{ my: 2 }} />
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="h6">
                  Маппінг полів
                </Typography>
                <Tooltip title={
                  <Box sx={{ p: 1 }}>
                    <Typography variant="body2" gutterBottom>
                      <strong>Поле джерела:</strong> звідки беремо дані з вашої бази
                    </Typography>
                    <Typography variant="body2" gutterBottom>
                      <strong>Поле призначення:</strong> назва XML тегу (як вимагає маркетплейс)
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      Приклад: якщо маркетплейс вимагає &lt;vendor&gt;, то поле призначення = "vendor"
                    </Typography>
                  </Box>
                }>
                  <InfoIcon color="info" fontSize="small" />
                </Tooltip>
              </Box>
              <Button
                size="small"
                onClick={() => setShowXmlPreview(!showXmlPreview)}
                startIcon={showXmlPreview ? <CloseIcon /> : <AddIcon />}
              >
                {showXmlPreview ? 'Сховати приклад' : 'Показати приклад XML'}
              </Button>
            </Box>

            {showXmlPreview && (
              <Paper sx={{ p: 2, mb: 2, bgcolor: 'grey.50' }}>
                <Typography variant="subtitle2" gutterBottom>
                  Приклад того, як буде виглядати ваш XML:
                </Typography>
                <Box sx={{ 
                  bgcolor: 'black', 
                  color: 'lime', 
                  p: 2, 
                  borderRadius: 1, 
                  fontFamily: 'monospace',
                  fontSize: '0.875rem',
                  overflow: 'auto'
                }}>
                  &lt;?xml version="1.0" encoding="UTF-8"?&gt;<br />
                  &lt;{rootElement}&gt;<br />
                  &nbsp;&nbsp;&lt;{itemElement}&gt;<br />
                  {fieldMappings.slice(0, 3).map(m => {
                    const sourceFields = m.sourceFields || [];
                    const previewValue = sourceFields.length > 0 ? sourceFields[0] : 'дані';
                    return (
                      <React.Fragment key={m.targetField}>
                        &nbsp;&nbsp;&nbsp;&nbsp;&lt;{m.targetField}&gt;{previewValue}&lt;/{m.targetField}&gt;<br />
                      </React.Fragment>
                    );
                  })}
                  {fieldMappings.length > 3 && (
                    <React.Fragment>
                      &nbsp;&nbsp;&nbsp;&nbsp;... та ще {fieldMappings.length - 3} полів<br />
                    </React.Fragment>
                  )}
                  &nbsp;&nbsp;&lt;/{itemElement}&gt;<br />
                  &lt;/{rootElement}&gt;
                </Box>
              </Paper>
            )}
            
            {fieldMappings.map((mapping, index) => (
              <Paper key={index} sx={{ p: 2, mb: 2, border: 1, borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="subtitle1" gutterBottom>
                      {mapping.targetLabel || mapping.targetField}
                      {mapping.required && <Chip label="Обов'язково" size="small" color="error" sx={{ ml: 1 }} />}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {mapping.targetDescription || `XML поле: ${mapping.targetField}`}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <Typography variant="caption" color="text.secondary">
                        XML тег: &lt;{mapping.targetField}&gt;
                      </Typography>
                      {mapping.dataType && (
                        <Chip 
                          label={mapping.dataType === 'text' ? 'Текст' : 
                                mapping.dataType === 'number' ? 'Число' : 
                                mapping.dataType === 'url' ? 'URL' : 'Фото'} 
                          size="small" 
                          variant="outlined"
                        />
                      )}
                    </Box>
                  </Box>
                  <IconButton onClick={() => handleRemoveFieldMapping(index)} color="error">
                    <DeleteIcon />
                  </IconButton>
                </Box>

                <Divider sx={{ my: 2 }} />
                
                <Typography variant="subtitle2" gutterBottom>
                  Оберіть джерела даних з бази:
                </Typography>
                
                <Grid container spacing={1} sx={{ mb: 2 }}>
                  {FIELD_OPTIONS.map((option) => (
                    <Grid item xs={6} md={4} key={option.value}>
                      <Chip
                        label={option.label}
                        size="small"
                        color={(mapping.sourceFields || []).includes(option.value) ? 'primary' : 'default'}
                        onClick={() => handleSourceFieldToggle(index, option.value)}
                        sx={{ 
                          cursor: 'pointer',
                          width: '100%',
                          justifyContent: 'flex-start'
                        }}
                      />
                    </Grid>
                  ))}
                </Grid>

                {(mapping.sourceFields || []).length > 1 && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Як об'єднувати декілька джерел:
                    </Typography>
                    <FormControl fullWidth size="small">
                      <Select
                        value={mapping.mergeStrategy || 'first'}
                        onChange={(e) => handleFieldMappingChange(index, 'mergeStrategy', e.target.value)}
                      >
                        <MenuItem value="first">Перше непорожнє значення</MenuItem>
                        <MenuItem value="concat">Об'єднати без пробілів</MenuItem>
                        <MenuItem value="concat-space">Об'єднати з пробілами</MenuItem>
                        <MenuItem value="priority">За пріоритетом (налаштується)</MenuItem>
                      </Select>
                    </FormControl>
                  </Box>
                )}

                {(mapping.sourceFields || []).length === 0 && (
                  <Typography variant="body2" color="warning.main" sx={{ mt: 1 }}>
                    ⚠️ Оберіть хоча б одне джерело даних
                  </Typography>
                )}
              </Paper>
            ))}
            
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleAddFieldMapping}
              fullWidth
            >
              Додати поле
            </Button>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseDialog}>Скасувати</Button>
            <Button onClick={handleSaveConfig} variant="contained" disabled={saving}>
              {saving ? <CircularProgress size={24} /> : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог посилань */}
        <Dialog open={openLinksDialog} onClose={() => setOpenLinksDialog(false)} maxWidth="lg" fullWidth>
          <DialogTitle>Посилання для маркетплейсів (автооновлення)</DialogTitle>
          <DialogContent>
            <Paper sx={{ p: 2, mb: 2, bgcolor: 'info.50', border: 1, borderColor: 'info.light' }}>
              <Typography variant="subtitle2" gutterBottom>
                Як підключити до маркетплейсу
              </Typography>
              <Typography variant="body2" color="text.secondary" component="div">
                1. Створіть посилання нижче і скопіюйте повний URL.<br />
                2. Вставте його в налаштуваннях маркетплейсу як «посилання на прайс / XML / автооновлення».<br />
                3. Маркетплейс сам періодично звертатиметься до цього URL і отримуватиме актуальний каталог.<br />
                4. Після синхронізації товарів фід оновлюється автоматично у фоні.
              </Typography>
            </Paper>

            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={handleOpenCreateLinkDialog}
              sx={{ mb: 2 }}
            >
              Створити посилання
            </Button>
            
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Назва</TableCell>
                    <TableCell>Опис</TableCell>
                    <TableCell sx={{ minWidth: 320 }}>URL для маркетплейсу</TableCell>
                    <TableCell>Статус</TableCell>
                    <TableCell>Дії</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {links.map((link) => (
                    <TableRow key={link._id}>
                      <TableCell>{link.name}</TableCell>
                      <TableCell>{link.description}</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                          <Typography
                            variant="body2"
                            sx={{
                              fontFamily: 'monospace',
                              fontSize: '0.75rem',
                              wordBreak: 'break-all',
                              bgcolor: 'grey.50',
                              p: 1,
                              borderRadius: 1,
                            }}
                          >
                            {link.exportUrl || '—'}
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Tooltip title="Копіювати URL">
                              <IconButton
                                size="small"
                                onClick={() => link.exportUrl && handleCopyLink(link.exportUrl)}
                                disabled={!link.exportUrl}
                              >
                                <LinkIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Відкрити XML у новій вкладці">
                              <IconButton
                                size="small"
                                onClick={() => link.exportUrl && window.open(link.exportUrl, '_blank')}
                                disabled={!link.exportUrl}
                              >
                                <OpenInNewIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Завантажити XML файл">
                              <IconButton
                                size="small"
                                onClick={() => link.exportUrl && handleDownloadXmlByUrl(link.exportUrl)}
                                disabled={!link.exportUrl}
                              >
                                <DownloadIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Chip label="Автооновлення" size="small" color="success" variant="outlined" />
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={link.active ? 'Активне' : 'Неактивне'}
                          color={link.active ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        <IconButton onClick={() => handleDeleteLink(link._id!)} color="error">
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                  {links.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                          Посилань ще немає. Створіть постійний URL для маркетплейсу.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenLinksDialog(false)}>Закрити</Button>
          </DialogActions>
        </Dialog>

        {/* Діалог створення посилання */}
        <Dialog open={openCreateLinkDialog} onClose={handleCloseCreateLinkDialog} maxWidth="md" fullWidth>
          <DialogTitle>Створити посилання для маркетплейсу</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Буде створено постійний URL. Його можна вказати в кабінеті маркетплейсу для автоматичного оновлення товарів.
            </Typography>
            <TextField
              autoFocus
              margin="dense"
              label="Назва"
              fullWidth
              variant="outlined"
              value={linkName}
              onChange={(e) => setLinkName(e.target.value)}
              placeholder="Наприклад: Avtopro.ua — повний каталог"
              sx={{ mb: 2 }}
            />
            <TextField
              margin="dense"
              label="Опис"
              fullWidth
              variant="outlined"
              multiline
              rows={2}
              value={linkDescription}
              onChange={(e) => setLinkDescription(e.target.value)}
              sx={{ mb: 2 }}
            />
            <TextField
              margin="dense"
              label="Базовий URL (опціонально)"
              fullWidth
              variant="outlined"
              value={linkCustomBaseUrl}
              onChange={(e) => setLinkCustomBaseUrl(e.target.value)}
              placeholder="https://at-ua.vercel.app"
              helperText="Якщо не заповнено, використовується поточний домен. Якщо посилання недоступні зовні - вкажіть ваш публічний домен."
              sx={{ mb: 2 }}
            />

            <Accordion>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography>Фільтри</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Grid container spacing={2}>
                  <Grid item xs={6}>
                    <TextField
                      label="Ліміт товарів"
                      fullWidth
                      variant="outlined"
                      type="number"
                      value={linkFilters.limit}
                      onChange={(e) => setLinkFilters({ ...linkFilters, limit: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={6}>
                    <TextField
                      label="Від номера"
                      fullWidth
                      variant="outlined"
                      value={linkFilters.startFrom}
                      onChange={(e) => setLinkFilters({ ...linkFilters, startFrom: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={6}>
                    <TextField
                      label="До номера"
                      fullWidth
                      variant="outlined"
                      value={linkFilters.endTo}
                      onChange={(e) => setLinkFilters({ ...linkFilters, endTo: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={6}>
                    <FormControl fullWidth>
                      <InputLabel>Тип фільтра</InputLabel>
                      <Select
                        value={linkFilters.filterBy}
                        onChange={(e) => setLinkFilters({ ...linkFilters, filterBy: e.target.value })}
                        label="Тип фільтра"
                      >
                        <MenuItem value="">Без фільтра</MenuItem>
                        <MenuItem value="partNumber">За номером запчастини</MenuItem>
                        <MenuItem value="crossNumber">За крос-номером</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      label="Значення фільтра"
                      fullWidth
                      variant="outlined"
                      value={linkFilters.filterValue}
                      onChange={(e) => setLinkFilters({ ...linkFilters, filterValue: e.target.value })}
                    />
                  </Grid>
                </Grid>
              </AccordionDetails>
            </Accordion>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseCreateLinkDialog}>Скасувати</Button>
            <Button onClick={handleCreateLink} variant="contained">
              Створити
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог вибору шаблону */}
        <Dialog open={openTemplateDialog} onClose={() => setOpenTemplateDialog(false)} maxWidth="lg" fullWidth>
          <DialogTitle>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography>Оберіть шаблон маркетплейсу</Typography>
              <Chip label="Все заповниться автоматично" size="small" color="success" />
            </Box>
          </DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Оберіть шаблон - всі налаштування заповняться автоматично. Вам залишиться тільки зберегти конфігурацію.
            </Typography>
            <Grid container spacing={2}>
              {marketplaceTemplates.map((template) => (
                <Grid item xs={12} md={6} key={template._id}>
                  <Card 
                    sx={{ 
                      cursor: 'pointer',
                      '&:hover': {
                        borderColor: 'primary.main',
                        borderWidth: 2,
                        transform: 'translateY(-2px)',
                        boxShadow: 3
                      },
                      border: 1,
                      borderColor: 'divider',
                      transition: 'all 0.2s ease-in-out'
                    }}
                    onClick={() => handleApplyTemplate(template)}
                  >
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <Typography variant="h6" gutterBottom>
                          {template.name}
                        </Typography>
                        <Chip label={`${template.fieldMappings.length} полів`} size="small" color="primary" />
                      </Box>
                      <Typography variant="body2" color="text.secondary" gutterBottom>
                        {template.description}
                      </Typography>
                      <Divider sx={{ my: 1 }} />
                      <Box sx={{ bgcolor: 'grey.50', p: 1, borderRadius: 1 }}>
                        <Typography variant="caption" color="text.secondary" display="block">
                          <strong>Структура XML:</strong>
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          &lt;{template.rootElement}&gt;
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ pl: 1 }}>
                          &lt;{template.itemElement}&gt;
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ pl: 2 }}>
                          {template.fieldMappings.slice(0, 2).map(m => `<${m.targetField}>`).join(' ')}
                          {template.fieldMappings.length > 2 && '...'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ pl: 1 }}>
                          &lt;/{template.itemElement}&gt;
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          &lt;/{template.rootElement}&gt;
                        </Typography>
                      </Box>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
            {marketplaceTemplates.length === 0 && (
              <Box sx={{ textAlign: 'center', py: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  Шаблони не знайдено. Створіть шаблони в розділі "Шаблони маркетплейсів"
                </Typography>
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenTemplateDialog(false)}>Скасувати</Button>
          </DialogActions>
        </Dialog>

        {/* Діалог очікування генерації/завантаження XML */}
        <Dialog
          open={!!downloadingXml}
          disableEscapeKeyDown
          PaperProps={{ sx: { minWidth: 360, textAlign: 'center', p: 1 } }}
        >
          <DialogTitle>Завантаження XML</DialogTitle>
          <DialogContent>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 2 }}>
              <CircularProgress size={48} />
              <Typography variant="body1">
                {downloadingConfigName
                  ? `Готуємо файл «${downloadingConfigName}»…`
                  : 'Готуємо XML файл…'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Не закривайте й не залишайте цю сторінку.
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {downloadProgressSec < 60
                  ? `Минуло ${downloadProgressSec} с`
                  : `Минуло ${Math.floor(downloadProgressSec / 60)} хв ${downloadProgressSec % 60} с`}
                {downloadProgressSec >= 15
                  ? ' — перша генерація може зайняти 1–2 хвилини'
                  : ''}
              </Typography>
            </Box>
          </DialogContent>
        </Dialog>

        {/* Діалог підтвердження видалення конфігурації */}
        <Dialog open={openDeleteConfigDialog} onClose={() => setOpenDeleteConfigDialog(false)}>
          <DialogTitle>Підтвердження видалення</DialogTitle>
          <DialogContent>
            <DialogContentText>
              Ви впевнені, що хочете видалити цю конфігурацію? Цю дію неможливо скасувати.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenDeleteConfigDialog(false)}>Скасувати</Button>
            <Button onClick={confirmDeleteConfig} color="error" variant="contained">
              Видалити
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог підтвердження видалення посилання */}
        <Dialog open={openDeleteLinkDialog} onClose={() => setOpenDeleteLinkDialog(false)}>
          <DialogTitle>Підтвердження видалення</DialogTitle>
          <DialogContent>
            <DialogContentText>
              Ви впевнені, що хочете видалити це посилання? Цю дію неможливо скасувати.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenDeleteLinkDialog(false)}>Скасувати</Button>
            <Button onClick={confirmDeleteLink} color="error" variant="contained">
              Видалити
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог попередження при збереженні */}
        <Dialog open={openSaveWarningDialog} onClose={() => setOpenSaveWarningDialog(false)}>
          <DialogTitle>Попередження</DialogTitle>
          <DialogContent>
            <DialogContentText>
              {saveWarningMessage}
            </DialogContentText>
            <DialogContentText sx={{ mt: 1 }}>
              Все одно зберегти?
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenSaveWarningDialog(false)}>Скасувати</Button>
            <Button onClick={() => {
              setOpenSaveWarningDialog(false);
              if (pendingSaveAction) {
                pendingSaveAction();
                setPendingSaveAction(null);
              }
            }} color="primary" variant="contained">
              Зберегти
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Container>
  );
}
