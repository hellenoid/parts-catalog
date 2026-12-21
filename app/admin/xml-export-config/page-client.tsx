'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
import ToolGuard from '../../components/ToolGuard';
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
  InputAdornment,
  Menu,
  ListItemIcon,
  ListItemText,
  FormControlLabel,
  Checkbox,
  useMediaQuery,
  useTheme,
  Fab,
} from '@mui/material';
import {
  Add as AddIcon,
  Save as SaveIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Download as DownloadIcon,
  Close as CloseIcon,
  ContentCopy as ContentCopyIcon,
  Link as LinkIcon,
  ExpandMore as ExpandMoreIcon,
  Info as InfoIcon,
  Refresh as RefreshIcon,
  OpenInNew as OpenInNewIcon,
  Cancel as CancelIcon,
  Clear as ClearIcon,
  CloudUpload as CloudUploadIcon,
  ArrowUpward as ArrowUpwardIcon,
  ArrowDownward as ArrowDownwardIcon,
  ListAlt as ListAltIcon,
  Sync as SyncIcon,
  Description as DescriptionIcon,
} from '@mui/icons-material';

interface FieldMapping {
  targetField: string;
  targetLabel: string; // Пояснення що це за поле
  targetDescription: string; // Детальніше пояснення
  sourceFields: string[]; // Можна обрати декілька джерел
  mergeStrategy: 'first' | 'concat' | 'concat-space' | 'priority'; // Як об'єднувати декілька джерел
  required: boolean; // Чи обов'язкове поле
  dataType?: 'text' | 'number' | 'url' | 'image'; // Тип даних для валідації
  optional?: boolean; // Чи може бути порожнім у конфігурації
  skipField?: boolean; // Залишити порожнім у конфігурації
  allowedSources?: string[]; // Дозволені джерела для шаблонів (обмеження)
  parentField?: string; // Батьківський тег для вкладених структур (наприклад "details")
  lockSources?: boolean; // Блокувати джерела в конфігурації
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
  { value: 'manufacturerNumber', label: 'Номер запчастини', category: 'Основні' },
  { value: 'itemNumber', label: 'Номер товару', category: 'Основні' },
  { value: 'name', label: 'Назва російською', category: 'Основні' },
  { value: 'nameUa', label: 'Назва українською', category: 'Основні' },
  { value: 'oe_nameUA', label: 'Назва українською (з OE каталогу)', category: 'Основні' },
  { value: 'oe_nameRU', label: 'Назва російською (з OE каталогу)', category: 'Основні' },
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
  { value: 'manufacturer', label: 'Виробник', category: 'Донор' },
  { value: 'make', label: 'Марка', category: 'Донор' },
  { value: 'model', label: 'Модель', category: 'Донор' },
  { value: 'year', label: 'Рік', category: 'Донор' },
  { value: 'engine', label: 'Двигун', category: 'Донор' },
  { value: 'body', label: 'Кузов', category: 'Донор' },
  { value: 'driveTrain', label: 'Привід', category: 'Донор' },
  { value: 'drive', label: 'Привід (старе поле)', category: 'Донор' },

  // Крос-номери
  { value: 'crossNumbers', label: 'Крос-номери', category: 'Крос-номери' },

  // Стан
  { value: 'condition', label: 'Стан', category: 'Стан' },
  { value: 'conditionAssessment', label: 'Оцінка стану', category: 'Стан' },
  { value: 'condition_2', label: 'Стан (скорочено)', category: 'Стан' },

  // OE поля (з OE каталогу) - тільки специфічні поля без дублювання
  { value: 'oe_partNumber', label: 'Номер запчастини (з OE каталогу)', category: 'OE база' },
  { value: 'oe_group', label: 'Група (з OE каталогу)', category: 'OE база' },
  { value: 'oe_category', label: 'Категорія (з OE каталогу)', category: 'OE база' },
  { value: 'oe_subgroup', label: 'Підгрупа (з OE каталогу)', category: 'OE база' },
  { value: 'oe_crossNumbers', label: 'Крос-номери (з OE каталогу)', category: 'OE база' },
  { value: 'oe_price', label: 'Ціна (з OE каталогу)', category: 'OE база' },
  { value: 'oe_description', label: 'Опис (з OE каталогу)', category: 'OE база' },
  { value: 'oe_siteSection', label: 'Розділ сайту (з OE каталогу)', category: 'OE база' },

  // Дата створення
  { value: 'createdAt', label: 'Дата створення', category: 'Інше' },

  // Очищені версії
  { value: 'manufacturerNumberClean', label: 'Артикул без дефісів', category: 'Очищені' },
  { value: 'crossNumbersClean', label: 'Крос-номери без дефісів', category: 'Очищені' },
  { value: 'oe_partNumberClean', label: 'OE: Артикул без дефісів', category: 'Очищені' },
  { value: 'oe_crossNumbersClean', label: 'OE: Крос-номери без дефісів', category: 'Очищені' },

  // Донор Plus
  { value: 'donorPlus', label: 'Донор (повна інформація)', category: 'Донор' },

  // Додаткові поля з /catalog
  { value: 'equipment', label: 'Комплектація', category: 'Інше' },
  { value: 'position', label: 'Передн./Задн.', category: 'Інше' },
  { value: 'side', label: 'Лів./Прав.', category: 'Інше' },
  { value: 'supply', label: 'Поставка', category: 'Інше' },
  { value: 'color', label: 'Колір', category: 'Інше' },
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
  onlyInStock?: boolean; // Тільки товари в наявності (availability.free > 0)
  skipZeroPrice?: boolean; // Пропускати товари з ціною 0
  skipUnpricedOeDuplicates?: boolean; // Пропускати товари без ціни, якщо за OE є товар з ціною
  createdAt?: string;
  updatedAt?: string;
  fromTemplate?: string; // ID шаблону, з якого створено конфігурацію
}

interface ExportLink {
  _id?: string;
  configId: string;
  name: string;
  description: string;
  token?: string;
  customBaseUrl?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
  exportUrl?: string;
}

interface XmlRefreshJob {
  _id?: string;
  configId?: string;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled';
  createdAt?: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  error?: string | null;
  progress?: string | null;
  bytes?: number;
  linksRefreshed?: number;
  lastDataUpdate?: string | null;
  partsCount?: number;
  source?: 'github-actions' | 'admin-refresh' | 'admin-manual' | 'on-demand';
  previousFinishedAt?: string | null; // Попередній finishedAt для порівняння
}

function XmlExportConfigPage() {
  const { showNotification } = useNotificationContext();
  const router = useRouter();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isTablet = useMediaQuery(theme.breakpoints.down('md'));
  
  const [configs, setConfigs] = useState<XmlExportConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingConfig, setEditingConfig] = useState<XmlExportConfig | null>(null);
  const [fromTemplateId, setFromTemplateId] = useState<string | null>(null);
  const [availableColumns, setAvailableColumns] = useState<string[]>([]);
  const [configName, setConfigName] = useState('');
  const [configDescription, setConfigDescription] = useState('');
  const [rootElement, setRootElement] = useState('catalog');
  const [itemElement, setItemElement] = useState('item');
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([]);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [skipZeroPrice, setSkipZeroPrice] = useState(false);
  const [skipUnpricedOeDuplicates, setSkipUnpricedOeDuplicates] = useState(false);
  const [showXmlPreview, setShowXmlPreview] = useState(false);
  
  // Посилання
  const [links, setLinks] = useState<ExportLink[]>([]);
  const [openLinksDialog, setOpenLinksDialog] = useState(false);
  const [openCreateLinkDialog, setOpenCreateLinkDialog] = useState(false);
  const [openEditLinkDialog, setOpenEditLinkDialog] = useState(false);
  const [currentConfigId, setCurrentConfigId] = useState<string | null>(null);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [linkName, setLinkName] = useState('');
  const [linkDescription, setLinkDescription] = useState('');
  const [linkCustomBaseUrl, setLinkCustomBaseUrl] = useState('');
  
  // Шаблони маркетплейсів
  const [marketplaceTemplates, setMarketplaceTemplates] = useState<MarketplaceTemplate[]>([]);
  const [openTemplateDialog, setOpenTemplateDialog] = useState(false);
  const [downloadingXml, setDownloadingXml] = useState<string | null>(null);
  const [downloadingConfigName, setDownloadingConfigName] = useState('');
  const [refreshJobs, setRefreshJobs] = useState<Record<string, XmlRefreshJob | null>>({});
  /** null = легка перевірка всіх; інакше полімо лише ці id (активне оновлення) */
  const pollOnlyIdsRef = useRef<string[] | null>(null);
  const bumpStatusPollRef = useRef<() => void>(() => undefined);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [downloadMenu, setDownloadMenu] = useState<{
    anchor: HTMLElement;
    id: string;
    name: string;
  } | null>(null);
  const [generatingAllFeeds, setGeneratingAllFeeds] = useState(false);
  const [isAllFeedsGenerating, setIsAllFeedsGenerating] = useState(false); // Стан для відстеження генерації всіх фідів

  // Діалоги підтвердження
  const [openDeleteConfigDialog, setOpenDeleteConfigDialog] = useState(false);
  const [deleteConfigId, setDeleteConfigId] = useState<string | null>(null);
  const [openDeleteLinkDialog, setOpenDeleteLinkDialog] = useState(false);
  const [deleteLinkId, setDeleteLinkId] = useState<string | null>(null);
  const [openSaveWarningDialog, setOpenSaveWarningDialog] = useState(false);
  const [saveWarningMessage, setSaveWarningMessage] = useState('');
  const [pendingSaveAction, setPendingSaveAction] = useState<(() => void) | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    fetchConfigs();
    fetchAvailableColumns();
    fetchMarketplaceTemplates();
  }, []);

  const configIdsKey = configs.map((c) => c._id).filter(Boolean).join(',');

  // Статуси refresh: при відкритті, при фокусі вікна, і полінг якщо є активний джоб.
  useEffect(() => {
    if (!configIdsKey) return;

    let cancelled = false;
    let timer: number | null = null;
    let visibilityTimer: number | null = null;
    let forceRefreshTimer: number | null = null;

    const isActive = (job: XmlRefreshJob | null | undefined) =>
      job?.status === 'queued' || job?.status === 'running';

    const scheduleNext = (ms: number) => {
      if (cancelled) return;
      timer = window.setTimeout(() => {
        void loadStatuses({ onlyActive: true });
      }, ms);
    };

    const loadStatuses = async (opts?: { onlyActive?: boolean }) => {
      const onlyIds = pollOnlyIdsRef.current;
      const targets =
        opts?.onlyActive && onlyIds && onlyIds.length > 0
          ? configs.filter((c) => c._id && onlyIds.includes(c._id))
          : configs;

      console.log(`[xml-status] Loading statuses for ${targets.length} configs, onlyActive=${opts?.onlyActive}`);

      const entries = await Promise.all(
        targets.map(async (config) => {
          if (!config._id) return null;
          try {
            // Використовуємо refresh endpoint для отримання статусу конкретної конфігурації
            const response = await fetch(
              `/api/xml-export-config/${config._id}/refresh?light=1`
            );
            if (!response.ok) return { id: config._id, job: null };
            const data = await response.json();
            const job = (data.job as XmlRefreshJob | null) || null;
            console.log(`[xml-status] Config ${config._id}: job=${job ? job.status : 'null'}, finishedAt=${job?.finishedAt}`);
            return { id: config._id, job };
          } catch {
            return { id: config._id, job: null };
          }
        })
      );

      if (cancelled) return;

      // Перевіряємо, чи змінилися джоби
      let hasChanges = false;
      let jobBecameInactive = false;
      setRefreshJobs((prev) => {
        const next = { ...prev };
        entries.forEach((entry) => {
          if (entry) {
            const prevJob = prev[entry.id];
            const newJob = entry.job;

            // Якщо поточний джоб - оптимістичний (починається з temp-), не перезаписуємо його старим джобом з БД
            // Оновлюємо тільки коли отримаємо реальний активний джоб (queued/running) або коли новий джоб відрізняється від попереднього
            if (prevJob && prevJob._id?.startsWith('temp-') && prevJob.status === 'queued') {
              // Якщо новий джоб активний - оновлюємо
              if (newJob && (newJob.status === 'queued' || newJob.status === 'running')) {
                next[entry.id] = newJob;
                hasChanges = true;
                console.log(`[xml-status] Config ${entry.id}: optimistic job synced with real active job`);
              }
              // Якщо новий джоб завершено (done/error) - оновлюємо, щоб показати статус і дату
              else if (newJob && (newJob.status === 'done' || newJob.status === 'error')) {
                next[entry.id] = newJob;
                hasChanges = true;
                console.log(`[xml-status] Config ${entry.id}: optimistic job replaced with real ${newJob.status} job`);
              }
              // Якщо новий джоб відрізняється від попереднього (інший finishedAt або _id) - оновлюємо
              else if (newJob && prevJob.previousFinishedAt !== newJob.finishedAt) {
                next[entry.id] = newJob;
                hasChanges = true;
                console.log(`[xml-status] Config ${entry.id}: job finishedAt changed from previous, updating`);
              }
              // Інакше залишаємо оптимістичний стан (ігноруємо старі done/error джоби)
              else {
                next[entry.id] = prevJob;
              }
              return;
            }

            // Порівнюємо по _id або finishedAt
            if (!prevJob && newJob) {
              hasChanges = true;
              console.log(`[xml-status] Config ${entry.id}: new job added`);
            } else if (prevJob && newJob && prevJob._id !== newJob._id) {
              hasChanges = true;
              console.log(`[xml-status] Config ${entry.id}: job changed (${prevJob._id} -> ${newJob._id})`);
            } else if (prevJob && newJob && prevJob.finishedAt !== newJob.finishedAt) {
              hasChanges = true;
              console.log(`[xml-status] Config ${entry.id}: finishedAt changed`);
            }
            // Перевіряємо, чи джоб перейшов з активного в неактивний
            if (prevJob && newJob && isActive(prevJob) && !isActive(newJob)) {
              jobBecameInactive = true;
              console.log(`[xml-status] Config ${entry.id}: job became inactive (${prevJob.status} -> ${newJob.status})`);
            }
            // Оновлюємо тільки якщо це не оптимістичний джоб
            if (!prevJob || !prevJob._id?.startsWith('temp-')) {
              next[entry.id] = entry.job;
            }
          }
        });
        return next;
      });

      const activeIds = entries.filter((e) => isActive(e?.job)).map((e) => e!.id);
      if (activeIds.length > 0) {
        pollOnlyIdsRef.current = activeIds;
        scheduleNext(1000); // Оновлюємо кожну секунду для плавного таймера
        // Якщо активних джобів більше одного, це ймовірно генерація всіх фідів
        if (activeIds.length > 1) {
          setIsAllFeedsGenerating(true);
        }
      } else {
        pollOnlyIdsRef.current = null;
        setIsAllFeedsGenerating(false);
        // Якщо джоб щойно завершився, оновлюємо одразу для показу дати
        if (jobBecameInactive) {
          console.log('[xml-status] Job just finished, updating UI immediately');
          scheduleNext(0); // Оновлюємо одразу
        } else {
          // Немає активного оновлення — оновлюємо кожні 30 секунд при видимості вікна
          if (!document.hidden) {
            visibilityTimer = window.setTimeout(() => {
              console.log('[xml-status] Periodic refresh (30s)');
              void loadStatuses({ onlyActive: false });
            }, 30000);
          }
        }
      }
    };

    bumpStatusPollRef.current = () => {
      if (timer) window.clearTimeout(timer);
      if (visibilityTimer) window.clearTimeout(visibilityTimer);
      void loadStatuses({ onlyActive: false });
    };

    // Оновлюємо при фокусі вікна
    const handleVisibilityChange = () => {
      if (!document.hidden && !cancelled) {
        if (timer) window.clearTimeout(timer);
        if (visibilityTimer) window.clearTimeout(visibilityTimer);
        console.log('[xml-status] Window focused, refreshing statuses');
        void loadStatuses({ onlyActive: false });
      }
    };

    // Оновлюємо при поверненні фокусу на вікно
    const handleFocus = () => {
      if (!cancelled) {
        if (timer) window.clearTimeout(timer);
        if (visibilityTimer) window.clearTimeout(visibilityTimer);
        console.log('[xml-status] Window focused, refreshing statuses');
        void loadStatuses({ onlyActive: false });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    // Примусове оновлення кожні 60 секунд для отримання джобів від GitHub Actions
    forceRefreshTimer = window.setInterval(() => {
      if (!cancelled && !document.hidden) {
        console.log('[xml-status] Force refresh (60s)');
        void loadStatuses({ onlyActive: false });
      }
    }, 60000);

    console.log('[xml-status] Initial load of statuses');
    void loadStatuses({ onlyActive: false });

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      if (visibilityTimer) window.clearTimeout(visibilityTimer);
      if (forceRefreshTimer) window.clearInterval(forceRefreshTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
    // configs у closure оновлюється разом із configIdsKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configIdsKey]);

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
        const configs = data.configs || [];
        // Сортуємо від дати створення (перша свіжіша), стабільне сортування за _id
        configs.sort((a: XmlExportConfig, b: XmlExportConfig) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          if (dateB !== dateA) {
            return dateB - dateA;
          }
          // Якщо дати однакові, сортуємо за _id для стабільності
          return String(a._id || '').localeCompare(String(b._id || ''));
        });
        setConfigs(configs);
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
      setFromTemplateId(config.fromTemplate || null);
      setConfigName(config.name);
      setConfigDescription(config.description);
      setRootElement(config.rootElement);
      setItemElement(config.itemElement);
      setFieldMappings(config.fieldMappings || []);
      setOnlyInStock(config.onlyInStock || false);
      setSkipZeroPrice(config.skipZeroPrice || false);
      setSkipUnpricedOeDuplicates(config.skipUnpricedOeDuplicates || false);
    } else {
      setEditingConfig(null);
      setFromTemplateId(null);
      setConfigName('');
      setConfigDescription('');
      setRootElement('catalog');
      setItemElement('item');
      setFieldMappings([]);
      setOnlyInStock(false);
      setSkipZeroPrice(false);
      setSkipUnpricedOeDuplicates(false);
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingConfig(null);
    setFromTemplateId(null);
    setConfigName('');
    setConfigDescription('');
    setRootElement('catalog');
    setItemElement('item');
    setFieldMappings([]);
    setOnlyInStock(false);
    setSkipZeroPrice(false);
    setSkipUnpricedOeDuplicates(false);
  };

  const handleSaveConfig = async () => {
    if (!configName.trim()) {
      showNotification('Введіть назву конфігурації', 'error');
      return;
    }

    // Перевіряємо обов'язкові поля
    const missingRequiredSources = fieldMappings.filter(m =>
      m.required && !m.optional && (!m.sourceFields || m.sourceFields.length === 0)
    );

    if (missingRequiredSources.length > 0) {
      setSaveWarningMessage(`Обов'язкові поля без джерел даних: ${missingRequiredSources.map(m => m.targetLabel || m.targetField).join(', ')}`);
      setPendingSaveAction(() => executeSaveConfig);
      setOpenSaveWarningDialog(true);
      return;
    }

    // Попередження про порожні необов'язкові поля
    const missingOptionalSources = fieldMappings.filter(m =>
      (!m.required || m.optional) && (!m.sourceFields || m.sourceFields.length === 0)
    );

    if (missingOptionalSources.length > 0) {
      showNotification(`Опціональні поля без джерел (вивантажуватимуться як порожні теги): ${missingOptionalSources.map(m => m.targetLabel || m.targetField).join(', ')}`, 'warning');
    }

    executeSaveConfig();
  };

  const executeSaveConfig = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const configData: XmlExportConfig = {
        name: configName,
        description: configDescription,
        rootElement,
        itemElement,
        fieldMappings,
        onlyInStock,
        skipZeroPrice,
        skipUnpricedOeDuplicates,
        fromTemplate: fromTemplateId || undefined
      };

      if (editingConfig?._id) {
        configData._id = editingConfig._id;
        configData.fromTemplate = editingConfig.fromTemplate || fromTemplateId || undefined;
        const response = await fetch(`/api/xml-export-config/${editingConfig._id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(configData)
        });
        if (response.ok) {
          showNotification('Конфігурація оновлена', 'success');
          // Оновлюємо тільки локальний стан, не перезавантажуємо весь список
          setConfigs(prevConfigs =>
            prevConfigs.map(c => c._id === editingConfig._id ? { ...configData, _id: editingConfig._id } : c)
          );
          // Скидаємо статус оновлення XML для цієї конфігурації
          setRefreshJobs(prev => ({ ...prev, [editingConfig._id!]: null }));
          // Кеш автоматично очищається на бекенді при оновленні конфігурації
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
          const data = await response.json();
          showNotification('Конфігурація створена', 'success');
          // Додаємо нову конфігурацію до локального стану
          const newId = data?._id || data?.config?._id;
          const now = new Date().toISOString();
          setConfigs(prevConfigs => [{ ...configData, _id: newId, createdAt: now, updatedAt: now }, ...prevConfigs]);
        } else {
          showNotification('Помилка створення конфігурації', 'error');
        }
      }
      handleCloseDialog();
    } catch (error) {
      showNotification('Помилка збереження конфігурації', 'error');
    } finally {
      savingRef.current = false;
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
    // Оптимістично оновлюємо стан одразу для показу чіпа
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const prevJob = refreshJobs[id];
    setRefreshJobs((prev) => ({
      ...prev,
      [id]: {
        _id: tempId,
        configId: id,
        status: 'queued',
        createdAt: new Date().toISOString(),
        startedAt: null,
        finishedAt: null,
        progress: null,
        error: null,
        source: 'admin-refresh',
        previousFinishedAt: prevJob?.finishedAt || null,
      },
    }));

    try {
      // Використовуємо спеціальний ендпоінт для оновлення конкретної конфігурації
      const response = await fetch(`/api/xml-export-config/${id}/refresh`, {
        method: 'POST',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        // Скидаємо оптимістичний стан при помилці
        setRefreshJobs((prev) => ({
          ...prev,
          [id]: prev[id] && prev[id]?.status === 'queued' && prev[id]?._id?.startsWith('temp-') ? null : prev[id],
        }));
        // Спеціальна обробка для помилки відсутності посилань
        if (data.error === 'NO_ACTIVE_LINKS') {
          showNotification(data.message || 'Створіть посилання для маркетплейсів перед генерацією XML', 'warning', 8000);
          // Автоматично відкриваємо діалог посилань
          handleOpenLinksDialog(id);
          return;
        }
        showNotification(data.details || data.error || 'Не вдалося запустити оновлення', 'error');
        return;
      }

      showNotification(
        data.alreadyRunning
          ? 'Оновлення вже виконується на сервері — можна закрити сторінку'
          : 'Повне оновлення XML запущено на сервері. Можна закрити сторінку.',
        'info'
      );

      // Якщо сервер повернув джоб, оновлюємо його
      if (data.job) {
        setRefreshJobs((prev) => ({
          ...prev,
          [id]: data.job as XmlRefreshJob,
        }));
      }

      // Додаємо ID в полінг для оновлення кожну секунду
      pollOnlyIdsRef.current = [id];
      // Негайно оновлюємо статус конфігурації
      bumpStatusPollRef.current();
    } catch {
      setRefreshJobs((prev) => ({
        ...prev,
        [id]: prev[id] && prev[id]?.status === 'queued' && prev[id]?._id?.startsWith('temp-') ? null : prev[id],
      }));
      showNotification('Не вдалося запустити оновлення XML', 'error');
    }
  };

  const handleCancelRefresh = async (id: string) => {
    try {
      // Оптимістично ховаємо «Оновлюється…», щоб кнопка одразу реагувала
      setRefreshJobs((prev) => ({
        ...prev,
        [id]: prev[id]
          ? { ...prev[id]!, status: 'cancelled', finishedAt: new Date().toISOString(), progress: null }
          : { status: 'cancelled' },
      }));
      pollOnlyIdsRef.current = null;

      const response = await fetch(`/api/xml-export-config/${id}/refresh`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showNotification(data.details || data.error || 'Не вдалося скасувати оновлення', 'error');
        pollOnlyIdsRef.current = [id];
        bumpStatusPollRef.current();
        return;
      }

      if (data.job) {
        setRefreshJobs((prev) => ({ ...prev, [id]: data.job as XmlRefreshJob }));
      }
      bumpStatusPollRef.current();
      showNotification('Оновлення скасовано', 'success');
    } catch {
      showNotification('Не вдалося скасувати оновлення', 'error');
    }
  };

  const handleGenerateAllFeeds = async () => {
    setGeneratingAllFeeds(true);
    setIsAllFeedsGenerating(true);

    // Оптимістично оновлюємо стан для всіх конфігурацій одразу
    const allConfigIds = configs.map(c => c._id).filter((id): id is string => Boolean(id));
    const now = new Date().toISOString();
    const optimisticJobs: Record<string, XmlRefreshJob> = {};
    allConfigIds.forEach((id, index) => {
      const prevJob = refreshJobs[id];
      optimisticJobs[id] = {
        _id: `temp-${Date.now()}-${index}`,
        configId: id,
        status: 'queued',
        createdAt: now,
        startedAt: null,
        finishedAt: null,
        progress: null,
        error: null,
        source: 'admin-manual',
        previousFinishedAt: prevJob?.finishedAt || null,
      };
    });
    setRefreshJobs((prev) => ({ ...prev, ...optimisticJobs }));

    try {
      const response = await fetch('/api/xml-feed-generator/manual', {
        method: 'POST',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        // Скидаємо оптимістичний стан при помилці
        setRefreshJobs((prev) => {
          const next = { ...prev };
          allConfigIds.forEach(id => {
            if (prev[id]?.status === 'queued' && prev[id]?._id?.startsWith('temp-')) {
              next[id] = null;
            }
          });
          return next;
        });
        showNotification(data.details || data.error || 'Не вдалося запустити генерацію', 'error');
        setIsAllFeedsGenerating(false);
        return;
      }

      showNotification(
        `Генерація запущена для ${data.processed || 0} конфігурацій. Статус оновиться автоматично.`,
        'success'
      );

      // Додаємо всі ID конфігурацій в полінг
      pollOnlyIdsRef.current = allConfigIds;
      // Негайно оновлюємо статуси всіх конфігурацій
      bumpStatusPollRef.current();
    } catch {
      // Скидаємо оптимістичний стан при помилці
      setRefreshJobs((prev) => {
        const next = { ...prev };
        allConfigIds.forEach(id => {
          if (prev[id]?.status === 'queued' && prev[id]?._id?.startsWith('temp-')) {
            next[id] = null;
          }
        });
        return next;
      });
      showNotification('Не вдалося запустити генерацію фідів', 'error');
      setIsAllFeedsGenerating(false);
    } finally {
      setGeneratingAllFeeds(false);
    }
  };

  const handleCancelManualJob = async (id: string) => {
    try {
      // Оптимістично ховаємо «Оновлюється…», щоб кнопка одразу реагувала
      setRefreshJobs((prev) => ({
        ...prev,
        [id]: prev[id]
          ? { ...prev[id]!, status: 'cancelled', finishedAt: new Date().toISOString(), progress: null }
          : { status: 'cancelled' },
      }));
      pollOnlyIdsRef.current = null;

      // Спочатку пробуємо скасувати через manual trigger endpoint
      const manualResponse = await fetch(`/api/xml-feed-generator/manual?configId=${id}`, { method: 'DELETE' });
      if (manualResponse.ok) {
        showNotification('Оновлення скасовано', 'success');
        bumpStatusPollRef.current();
        return;
      }

      // Якщо manual endpoint не спрацював, пробуємо старий refresh endpoint
      const response = await fetch(`/api/xml-export-config/${id}/refresh`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showNotification(data.details || data.error || 'Не вдалося скасувати оновлення', 'error');
        pollOnlyIdsRef.current = [id];
        bumpStatusPollRef.current();
        return;
      }

      if (data.job) {
        setRefreshJobs((prev) => ({ ...prev, [id]: data.job as XmlRefreshJob }));
      }
      bumpStatusPollRef.current();
      showNotification('Оновлення скасовано', 'success');
    } catch {
      showNotification('Не вдалося скасувати оновлення', 'error');
    }
  };

  const formatJobStatus = (job: XmlRefreshJob | null | undefined) => {
    if (!job) return null;
    if (job.status === 'queued' || job.status === 'running') {
      const progress = job.progress ? `: ${job.progress}` : '';
      const elapsed = job.startedAt
        ? Math.floor((Date.now() - new Date(job.startedAt).getTime()) / 1000)
        : 0;

      // Форматування часу в хвилини/години
      const formatDuration = (seconds: number): string => {
        if (seconds < 60) return `${seconds} сек`;
        if (seconds < 3600) {
          const minutes = Math.floor(seconds / 60);
          const remainingSeconds = seconds % 60;
          return remainingSeconds > 0 ? `${minutes} хв ${remainingSeconds} сек` : `${minutes} хв`;
        }
        const hours = Math.floor(seconds / 3600);
        const remainingMinutes = Math.floor((seconds % 3600) / 60);
        return remainingMinutes > 0 ? `${hours} год ${remainingMinutes} хв` : `${hours} год`;
      };

      const elapsedText = elapsed > 0 ? ` (${formatDuration(elapsed)})` : '';
      return {
        label: progress ? `Генерація${progress}${elapsedText}` : `Оновлюється на сервері${elapsedText}`,
        color: 'warning' as const,
        canCancel: true,
        elapsed,
      };
    }
    if (job.status === 'cancelled') {
      return { label: 'Скасовано', color: 'default' as const, canCancel: false };
    }
    if (job.status === 'done') {
      const when = job.finishedAt ? new Date(job.finishedAt).toLocaleString('uk-UA') : '';
      const duration = job.startedAt && job.finishedAt
        ? Math.floor((new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime()) / 1000)
        : 0;

      // Форматування часу в хвилини/години
      const formatDuration = (seconds: number): string => {
        if (seconds < 60) return `${seconds} сек`;
        if (seconds < 3600) {
          const minutes = Math.floor(seconds / 60);
          const remainingSeconds = seconds % 60;
          return remainingSeconds > 0 ? `${minutes} хв ${remainingSeconds} сек` : `${minutes} хв`;
        }
        const hours = Math.floor(seconds / 3600);
        const remainingMinutes = Math.floor((seconds % 3600) / 60);
        return remainingMinutes > 0 ? `${hours} год ${remainingMinutes} хв` : `${hours} год`;
      };

      const durationText = duration > 0 ? ` (${formatDuration(duration)})` : '';
      const bytesText = job.bytes ? ` | ${(job.bytes / 1024 / 1024).toFixed(1)} MB` : '';
      return {
        label: when ? `Фід згенеровано: ${when}${durationText}${bytesText}` : 'Фід згенеровано',
        color: 'success' as const,
        canCancel: false
      };
    }
    if (job.status === 'error') {
      return { label: `Помилка: ${job.error || 'невідома'}`, color: 'error' as const, canCancel: false };
    }
    return null;
  };

  const handleDownloadXml = async (id: string, configName?: string) => {
    setDownloadMenu(null);
    setDownloadingXml(id);
    setDownloadingConfigName(configName || 'export');

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch(`/api/xml-export-config/${id}/export`, {
        signal: abortControllerRef.current.signal
      });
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

      showNotification('XML файл успішно завантажено', 'success');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        showNotification('Завантаження скасовано', 'info');
      } else {
        showNotification('Помилка завантаження XML', 'error');
      }
    } finally {
      setDownloadingXml(null);
      setDownloadingConfigName('');
      abortControllerRef.current = null;
    }
  };

  const handleCancelDownload = () => {
    setDownloadingXml(null);
    setDownloadingConfigName('');
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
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

  const handleMoveFieldMapping = (index: number, direction: 'up' | 'down') => {
    setFieldMappings((prev) => {
      const newMappings = [...prev];
      if (direction === 'up' && index > 0) {
        [newMappings[index - 1], newMappings[index]] = [newMappings[index], newMappings[index - 1]];
      } else if (direction === 'down' && index < newMappings.length - 1) {
        [newMappings[index], newMappings[index + 1]] = [newMappings[index + 1], newMappings[index]];
      }
      return newMappings;
    });
  };

  const handleFieldMappingChange = (index: number, field: keyof FieldMapping, value: string | string[] | boolean | 'first' | 'concat' | 'concat-space' | 'priority' | 'text' | 'number' | 'url' | 'image') => {
    setFieldMappings((prev) =>
      prev.map((m, i) => (i === index ? { ...m, [field]: value } : m))
    );
  };

  const handleSourceFieldToggle = (index: number, sourceField: string) => {
    setFieldMappings((prev) =>
      prev.map((m, i) => {
        if (i !== index) return m;
        const currentSources = m.sourceFields || [];
        const sourceFields = currentSources.includes(sourceField)
          ? currentSources.filter((f) => f !== sourceField)
          : [...currentSources, sourceField];
        return { ...m, sourceFields };
      })
    );
  };

  // Функції для роботи з посиланнями
  const handleOpenLinksDialog = async (configId: string) => {
    setCurrentConfigId(configId);
    await fetchLinks(configId);
    setOpenLinksDialog(true);
  };

  const handleCloseLinksDialog = () => {
    setOpenLinksDialog(false);
    setCurrentConfigId(null);
  };

  const resolveLinkUrl = (link: ExportLink): string => {
    if (link.exportUrl && String(link.exportUrl).trim()) {
      return String(link.exportUrl).trim();
    }
    if (link.token && typeof window !== 'undefined') {
      return `${window.location.origin}/api/xml-export-public/${link.token}`;
    }
    return '';
  };

  const fetchLinks = async (configId: string) => {
    try {
      const response = await fetch(`/api/xml-export-config/${configId}/links`);
      if (response.ok) {
        const data = await response.json();
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const nextLinks: ExportLink[] = (data.links || []).map((link: ExportLink) => {
          const token = link.token || '';
          const exportUrl =
            (link.exportUrl && String(link.exportUrl).trim()) ||
            (token && origin ? `${origin}/api/xml-export-public/${token}` : '');
          return { ...link, token, exportUrl };
        });
        setLinks(nextLinks);
      }
    } catch (error) {
      showNotification('Помилка завантаження посилань', 'error');
    }
  };

  const handleOpenCreateLinkDialog = (configId?: string) => {
    const targetConfigId = configId || currentConfigId;
    if (!targetConfigId) {
      showNotification('Конфігурація не вибрана', 'error');
      return;
    }
    setCurrentConfigId(targetConfigId);
    setLinkName('');
    setLinkDescription('');
    setLinkCustomBaseUrl(typeof window !== 'undefined' ? window.location.origin : '');
    setOpenCreateLinkDialog(true);
  };

  const handleCloseCreateLinkDialog = () => {
    setOpenCreateLinkDialog(false);
    setLinkName('');
    setLinkDescription('');
    setLinkCustomBaseUrl('');
  };

  const handleOpenEditLinkDialog = (link: ExportLink) => {
    setEditingLinkId(link._id || null);
    setLinkName(link.name);
    setLinkDescription(link.description || '');
    setLinkCustomBaseUrl(link.customBaseUrl || '');
    setOpenEditLinkDialog(true);
  };

  const handleCloseEditLinkDialog = () => {
    setOpenEditLinkDialog(false);
    setEditingLinkId(null);
    setLinkName('');
    setLinkDescription('');
    setLinkCustomBaseUrl('');
  };

  const handleUpdateLink = async () => {
    if (!linkName.trim()) {
      showNotification('Введіть назву посилання', 'error');
      return;
    }

    if (!currentConfigId || !editingLinkId) {
      showNotification('Помилка оновлення посилання', 'error');
      return;
    }

    try {
      const linkData = {
        name: linkName,
        description: linkDescription,
        customBaseUrl: linkCustomBaseUrl || undefined
      };

      const response = await fetch(`/api/xml-export-config/${currentConfigId}/links/${editingLinkId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(linkData)
      });

      if (response.ok) {
        showNotification('Посилання оновлено', 'success');
        handleCloseEditLinkDialog();
        fetchLinks(currentConfigId);
        // Очищаємо кеш конфігурації при зміні посилання
        await fetch(`/api/xml-export-config/${currentConfigId}/clear-cache`, { method: 'POST' });
      } else {
        showNotification('Помилка оновлення посилання', 'error');
      }
    } catch (error) {
      showNotification('Помилка оновлення посилання', 'error');
    }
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
        customBaseUrl: linkCustomBaseUrl || undefined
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
    if (!exportUrl) {
      showNotification('URL посилання відсутній', 'error');
      return;
    }
    navigator.clipboard.writeText(exportUrl);
    showNotification('Посилання скопійовано', 'success');
  };

  const handleDownloadXmlByUrl = async (exportUrl: string, linkName?: string) => {
    try {
      const response = await fetch(exportUrl);
      if (response.status === 503) {
        showNotification(
          "XML ще не готовий. Зачекайте завершення генерації або натисніть «Оновити XML цього фіда».",
          'info'
        );
        return;
      }
      if (!response.ok) {
        showNotification('Помилка завантаження XML', 'error');
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;

      // Транслітерація українських літер для імені файлу
      const transliterate = (text: string): string => {
        const ukToEn: Record<string, string> = {
          'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ґ': 'g',
          'д': 'd', 'е': 'e', 'є': 'ye', 'ж': 'zh', 'з': 'z',
          'и': 'y', 'і': 'i', 'ї': 'yi', 'й': 'y', 'к': 'k',
          'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p',
          'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f',
          'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
          'ь': '', 'ю': 'yu', 'я': 'ya',
          'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Ґ': 'G',
          'Д': 'D', 'Е': 'E', 'Є': 'Ye', 'Ж': 'Zh', 'З': 'Z',
          'И': 'Y', 'І': 'I', 'Ї': 'Yi', 'Й': 'Y', 'К': 'K',
          'Л': 'L', 'М': 'M', 'Н': 'N', 'О': 'O', 'П': 'P',
          'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U', 'Ф': 'F',
          'Х': 'Kh', 'Ц': 'Ts', 'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Shch',
          'Ь': '', 'Ю': 'Yu', 'Я': 'Ya'
        };
        return text.split('').map(char => ukToEn[char] || char).join('');
      };

      const safeName = linkName
        ? transliterate(linkName)
            .replace(/[^a-zA-Z0-9_\-\s]/g, '_')
            .replace(/\s+/g, '_')
            .trim()
        : 'export';
      const fileName = `${safeName}.xml`;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showNotification('XML файл успішно завантажено', 'success');
    } catch (error) {
      console.error('Download error:', error);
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
        // Якщо є allowedSources і sourceFields порожній, беремо перший дозволений
        const sourceFields = mapping.sourceFields.length > 0
          ? mapping.sourceFields
          : (mapping.allowedSources && mapping.allowedSources.length > 0 ? [mapping.allowedSources[0]] : []);

        return {
          targetField: mapping.targetField,
          // Якщо targetLabel є і не порожній, використовуємо його, інакше targetField
          targetLabel: mapping.targetLabel && mapping.targetLabel.trim() ? mapping.targetLabel : mapping.targetField,
          targetDescription: mapping.targetDescription || '',
          sourceFields,
          mergeStrategy: (mapping.mergeStrategy || 'first') as 'first' | 'concat' | 'concat-space' | 'priority',
          required: mapping.required !== undefined ? mapping.required : true,
          dataType: (mapping.dataType || 'text') as 'text' | 'number' | 'url' | 'image',
          // optional: можна «залишити порожнім» лише для цього поля (не чіпає sibling-маппінги)
          optional:
            mapping.optional !== undefined
              ? mapping.optional
              : mapping.required === false && mapping.dataType === 'image',
          skipField: false,
          allowedSources: mapping.allowedSources,
          parentField: mapping.parentField,
          lockSources: mapping.lockSources !== undefined ? mapping.lockSources : true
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
          dataType: 'text' as const,
          optional: false,
          allowedSources: undefined,
          parentField: undefined,
          lockSources: true
        };
      }
    });

    setFieldMappings(convertedMappings);
    setOpenTemplateDialog(false);
    setEditingConfig(null);
    setFromTemplateId(template.id);
    setOpenDialog(true);
    showNotification(`Шаблон "${template.name}" застосовано - назви полів перенесено зі шаблону`, 'success');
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
        <Box sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: isMobile ? 'flex-start' : 'center',
          flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? 2 : 0,
          mb: 3 
        }}>
          <Typography variant={isMobile ? 'h5' : 'h4'}>Налаштування експорту XML</Typography>
          <Box sx={{ 
            display: 'flex', 
            gap: isMobile ? 1 : 2, 
            flexWrap: 'wrap',
            flexDirection: isMobile ? 'row' : 'row',
            width: isMobile ? '100%' : 'auto',
            justifyContent: isMobile ? 'space-between' : 'flex-start'
          }}>
            <Tooltip title="Конфігурація за шаблоном">
              <Fab
                size="small"
                color="primary"
                onClick={() => setOpenTemplateDialog(true)}
                sx={{ width: 40, height: 40 }}
              >
                <DescriptionIcon />
              </Fab>
            </Tooltip>
            <Tooltip title="Управління шаблонами">
              <Fab
                size="small"
                color="secondary"
                onClick={() => router.push('/admin/marketplace-templates')}
                sx={{ width: 40, height: 40 }}
              >
                <ListAltIcon />
              </Fab>
            </Tooltip>
            <Tooltip title="Генерувати всі фіди">
              <Fab
                size="small"
                color="primary"
                onClick={handleGenerateAllFeeds}
                disabled={generatingAllFeeds}
                sx={{ width: 40, height: 40 }}
              >
                {generatingAllFeeds ? <CircularProgress size={20} /> : <SyncIcon />}
              </Fab>
            </Tooltip>
            <Tooltip title="Створити конфігурацію">
              <Fab
                size="small"
                color="primary"
                onClick={() => handleOpenDialog()}
                sx={{ width: 40, height: 40 }}
              >
                <AddIcon />
              </Fab>
            </Tooltip>
          </Box>
        </Box>

        <Grid container spacing={isMobile ? 2 : 3}>
          {configs.map((config, index) => (
            <Grid item xs={12} md={6} key={config._id || index}>
              <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <CardHeader
                  title={config.name}
                  subheader={config.description}
                  action={
                    <Box sx={{ display: 'flex', gap: isMobile ? 0.5 : 1, flexWrap: 'wrap' }}>
                      {isMobile ? (
                        <Grid container spacing={0.5} justifyContent="flex-end">
                          <Grid item>
                            <Tooltip title="Оновити XML цього фіда">
                              <span>
                                <IconButton
                                  onClick={() => handleRefreshXml(config._id!)}
                                  disabled={
                                    !!downloadingXml ||
                                    isAllFeedsGenerating ||
                                    (refreshJobs[config._id!]?.status === 'queued' ||
                                      refreshJobs[config._id!]?.status === 'running')
                                  }
                                  color="primary"
                                  size="small"
                                >
                                  <RefreshIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Grid>
                          {(() => {
                            const status = formatJobStatus(refreshJobs[config._id!]);
                            if (status?.canCancel) {
                              return (
                                <Grid item>
                                  <Tooltip title="Скасувати оновлення">
                                    <IconButton
                                      onClick={() => handleCancelManualJob(config._id!)}
                                      color="error"
                                      size="small"
                                    >
                                      <CancelIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                </Grid>
                              );
                            }
                            return null;
                          })()}
                          <Grid item>
                            <Tooltip title="Завантажити XML (повністю або прев'ю)">
                              <span>
                                <IconButton
                                  onClick={(e) =>
                                    setDownloadMenu({
                                      anchor: e.currentTarget,
                                      id: config._id!,
                                      name: config.name,
                                    })
                                  }
                                  disabled={!!downloadingXml}
                                  size="small"
                                >
                                  {downloadingXml === config._id ? (
                                    <CircularProgress size={20} />
                                  ) : (
                                    <DownloadIcon fontSize="small" />
                                  )}
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Grid>
                          <Grid item>
                            <Tooltip title="Посилання для маркетплейсів">
                              <IconButton onClick={() => handleOpenLinksDialog(config._id!)} size="small">
                                <LinkIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Grid>
                          <Grid item>
                            <Tooltip title="Редагувати">
                              <IconButton onClick={() => handleOpenDialog(config)} size="small">
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Grid>
                          <Grid item>
                            <Tooltip title="Видалити">
                              <IconButton onClick={() => handleDeleteConfig(config._id!)} color="error" size="small">
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Grid>
                        </Grid>
                      ) : (
                        <>
                          <Tooltip title="Оновити XML цього фіда">
                            <span>
                              <IconButton
                                onClick={() => handleRefreshXml(config._id!)}
                                disabled={
                                  !!downloadingXml ||
                                  isAllFeedsGenerating ||
                                  (refreshJobs[config._id!]?.status === 'queued' ||
                                    refreshJobs[config._id!]?.status === 'running')
                                }
                                color="primary"
                              >
                                <RefreshIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
                          {(() => {
                            const status = formatJobStatus(refreshJobs[config._id!]);
                            if (status?.canCancel) {
                              return (
                                <Tooltip title="Скасувати оновлення">
                                  <IconButton
                                    onClick={() => handleCancelManualJob(config._id!)}
                                    color="error"
                                  >
                                    <CancelIcon />
                                  </IconButton>
                                </Tooltip>
                              );
                            }
                            return null;
                          })()}
                          <Tooltip title="Завантажити XML (повністю або прев'ю)">
                            <span>
                              <IconButton
                                onClick={(e) =>
                                  setDownloadMenu({
                                    anchor: e.currentTarget,
                                    id: config._id!,
                                    name: config.name,
                                  })
                                }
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
                        </>
                      )}
                    </Box>
                  }
                />
                <CardContent sx={{ flexGrow: 1 }}>
                  {(() => {
                    const status = formatJobStatus(refreshJobs[config._id!]);
                    if (!status) return null;
                    const inProgress = status.canCancel;
                    return (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mb: 1.5 }}>
                        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                          <Chip
                            label={status.label}
                            color={status.color}
                            size="small"
                            variant="filled"
                          />
                          {inProgress && (
                            <CircularProgress size={16} thickness={2} />
                          )}
                        </Box>
                      </Box>
                    );
                  })()}
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Створено: {config.createdAt ? new Date(config.createdAt).toLocaleString('uk-UA') : 'Невідомо'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Останнє редагування: {config.updatedAt ? new Date(config.updatedAt).toLocaleString('uk-UA') : 'Невідомо'}
                  </Typography>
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
        <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth={isMobile ? 'sm' : 'md'} fullWidth>
          <DialogTitle>
            {editingConfig ? 'Редагувати конфігурацію' : 'Створити конфігурацію'}
          </DialogTitle>
          <DialogContent sx={{ p: isMobile ? 1 : 2 }}>
            <Box component="form" onSubmit={(e) => { e.preventDefault(); handleSaveConfig(); }}>
            <TextField
              autoFocus
              margin="dense"
              label="Назва"
              fullWidth
              variant="outlined"
              value={configName}
              onChange={(e) => setConfigName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveConfig();
                }
              }}
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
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
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                }
              }}
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
            />
            <TextField
              margin="dense"
              label="Кореневий елемент XML"
              fullWidth
              variant="outlined"
              value={rootElement}
              onChange={(e) => setRootElement(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveConfig();
                }
              }}
              sx={{ mb: isMobile ? 1.5 : 2 }}
              placeholder="наприклад: products, catalog, yml_catalog"
              helperText="Назва кореневого тегу (зазвичай products, catalog)"
              size={isMobile ? 'small' : 'medium'}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title="Назва зовнішнього тегу, що обгортає всі товари">
                      <InfoIcon color="action" fontSize={isMobile ? 'small' : 'small'} sx={{ cursor: 'help' }} />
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
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveConfig();
                }
              }}
              sx={{ mb: isMobile ? 1.5 : 2 }}
              placeholder="наприклад: product, offer, item"
              helperText="Назва тегу для кожного товару"
              size={isMobile ? 'small' : 'medium'}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title="Назва тегу, що обгортає дані кожного окремого товару">
                      <InfoIcon color="action" fontSize={isMobile ? 'small' : 'small'} sx={{ cursor: 'help' }} />
                    </Tooltip>
                  </InputAdornment>
                )
              }}
            />

            <Box sx={{ mb: 2 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={onlyInStock}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOnlyInStock(e.target.checked)}
                    size="small"
                  />
                }
                label="Пропустити відсутні товари"
                sx={{ display: 'flex', alignItems: 'center' }}
              />

              <FormControlLabel
                control={
                  <Checkbox
                    checked={skipZeroPrice}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      setSkipZeroPrice(e.target.checked);
                      if (e.target.checked) setSkipUnpricedOeDuplicates(false);
                    }}
                    size="small"
                  />
                }
                label="Пропускати товари з ціною 0"
                sx={{ display: 'flex', alignItems: 'center' }}
              />

              <FormControlLabel
                control={
                  <Checkbox
                    checked={skipUnpricedOeDuplicates}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSkipUnpricedOeDuplicates(e.target.checked)}
                    disabled={skipZeroPrice}
                    size="small"
                  />
                }
                label="Пропускати товари з ціною 0, якщо за OE-номером є товар з ціною"
                sx={{ display: 'flex', alignItems: 'center' }}
              />
            </Box>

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
              <Paper sx={{ p: 2, mb: 2, bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50') }}>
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
                  {(() => {
                    const previewFields = fieldMappings.slice(0, 4);
                    return (
                      <>
                        {previewFields.map((m) => {
                          const previewValue = (m.sourceFields || [])[0] || 'дані';
                          return (
                            <React.Fragment key={m.targetField}>
                              &nbsp;&nbsp;&nbsp;&nbsp;&lt;{m.targetField}&gt;{previewValue}&lt;/{m.targetField}&gt;<br />
                            </React.Fragment>
                          );
                        })}
                        {fieldMappings.length > 4 && (
                          <React.Fragment>
                            &nbsp;&nbsp;&nbsp;&nbsp;... та ще {fieldMappings.length - 4} полів<br />
                          </React.Fragment>
                        )}
                      </>
                    );
                  })()}
                  &nbsp;&nbsp;&lt;/{itemElement}&gt;<br />
                  &lt;/{rootElement}&gt;
                </Box>
              </Paper>
            )}
            
            {fieldMappings.map((mapping, index) => (
              <Paper key={index} sx={{ p: 2, mb: 2, border: 1, borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                  <Box sx={{ flex: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                      <Typography variant="h6" sx={{ flex: 1 }}>
                        {mapping.targetLabel || mapping.targetField}
                      </Typography>
                      {mapping.optional && !mapping.skipField && <Chip label="Опціональне" size="small" color="info" />}
                      {mapping.optional && mapping.skipField && <Chip label="Залишити порожнім" size="small" color="warning" />}
                    </Box>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {mapping.targetDescription || `XML поле: ${mapping.targetField}`}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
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
                  <Box sx={{ display: 'flex', gap: 0.5 }}>
                    <IconButton
                      onClick={() => handleMoveFieldMapping(index, 'up')}
                      disabled={index === 0}
                      size="small"
                      title="Перемістити вгору"
                    >
                      <ArrowUpwardIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      onClick={() => handleMoveFieldMapping(index, 'down')}
                      disabled={index === fieldMappings.length - 1}
                      size="small"
                      title="Перемістити вниз"
                    >
                      <ArrowDownwardIcon fontSize="small" />
                    </IconButton>
                    {!fromTemplateId && (
                      <IconButton onClick={() => handleRemoveFieldMapping(index)} color="error" size="small">
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                </Box>

                <Divider sx={{ my: 2 }} />
                
                <Typography variant="subtitle2" gutterBottom>
                  Джерела даних:
                  {mapping.allowedSources !== undefined && mapping.allowedSources.length === 1 && (
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      (Автоматично: {FIELD_OPTIONS.find(opt => opt.value === mapping.allowedSources![0])?.label})
                    </Typography>
                  )}
                  {mapping.allowedSources !== undefined && mapping.allowedSources.length > 1 && (
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      (Тільки дозволені джерела для цього шаблону)
                    </Typography>
                  )}
                </Typography>

                {fromTemplateId && mapping.lockSources !== false ? (
                  // Джерела зафіксовані шаблоном — показуємо лише обрані, без вибору
                  <Box sx={{ mb: 2, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {(mapping.sourceFields || []).map((sourceField) => (
                      <Chip
                        key={sourceField}
                        label={FIELD_OPTIONS.find(opt => opt.value === sourceField)?.label || sourceField}
                        size="small"
                        color="primary"
                        sx={{ justifyContent: 'flex-start' }}
                      />
                    ))}
                    {(mapping.sourceFields || []).length === 0 && (
                      <Typography variant="body2" color="warning.main">
                        Джерело не задано в шаблоні
                      </Typography>
                    )}
                  </Box>
                ) : mapping.allowedSources !== undefined && mapping.allowedSources.length === 1 ? (
                  <Box sx={{ mb: 2 }}>
                    <Chip
                      label={FIELD_OPTIONS.find(opt => opt.value === mapping.allowedSources![0])?.label}
                      size="small"
                      color={(mapping.sourceFields || []).includes(mapping.allowedSources![0]) ? 'primary' : 'default'}
                      sx={{ justifyContent: 'flex-start' }}
                    />
                  </Box>
                ) : (
                  <Grid container spacing={1} sx={{ mb: 2 }}>
                    {(() => {
                      // Фільтруємо доступні чіпи для поточного маппінгу
                      const availableOptions = FIELD_OPTIONS.filter(
                        option => mapping.lockSources === false || mapping.allowedSources === undefined || mapping.allowedSources.includes(option.value)
                      );

                      // Сортуємо: спочатку обрані (в порядку sourceFields), потім необрані
                      const sortedOptions = [...availableOptions].sort((a, b) => {
                        const aSelected = (mapping.sourceFields || []).includes(a.value);
                        const bSelected = (mapping.sourceFields || []).includes(b.value);
                        const aIndex = (mapping.sourceFields || []).indexOf(a.value);
                        const bIndex = (mapping.sourceFields || []).indexOf(b.value);

                        if (aSelected && !bSelected) return -1;
                        if (!aSelected && bSelected) return 1;
                        if (aSelected && bSelected) return aIndex - bIndex;
                        return 0;
                      });

                      // Обчислюємо фактичний порядковий номер обраних чіпів
                      const selectedSources = (mapping.sourceFields || []).filter(s =>
                        availableOptions.some(opt => opt.value === s)
                      );

                      return sortedOptions.map((option) => {
                        const isSelected = (mapping.sourceFields || []).includes(option.value);
                        // Фактичний порядковий номер серед обраних чіпів
                        const selectedIndex = selectedSources.indexOf(option.value);
                        const showNumber = selectedSources.length > 1 && isSelected;
                        const label = showNumber ? `${selectedIndex + 1}. ${option.label}` : option.label;

                        return (
                          <Grid item xs={6} md={4} key={option.value}>
                            <Chip
                              label={label}
                              size="small"
                              color={isSelected ? 'primary' : 'default'}
                              onClick={() => {
                                // Блокуємо зміну джерел якщо встановлено lockSources в шаблоні
                                if (fromTemplateId && mapping.lockSources) {
                                  return;
                                }
                                handleSourceFieldToggle(index, option.value);
                              }}
                              sx={{
                                cursor: (fromTemplateId && mapping.lockSources)
                                  ? 'default'
                                  : 'pointer',
                                opacity: (fromTemplateId && mapping.lockSources)
                                  ? 0.6
                                  : 1,
                                width: '100%',
                                justifyContent: 'flex-start'
                              }}
                            />
                          </Grid>
                        );
                      });
                    })()}
                  </Grid>
                )}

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

                {mapping.optional && (
                  <Box sx={{ mt: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2">Залишити порожнім:</Typography>
                      <Chip
                        label={mapping.skipField ? 'Так' : 'Ні'}
                        size="small"
                        color={mapping.skipField ? 'warning' : 'default'}
                        onClick={() => handleFieldMappingChange(index, 'skipField', !mapping.skipField)}
                        sx={{ cursor: 'pointer' }}
                      />
                    </Box>
                  </Box>
                )}
              </Paper>
            ))}

            {!fromTemplateId && (
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={handleAddFieldMapping}
                fullWidth
              >
                Додати поле
              </Button>
            )}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseDialog}>Скасувати</Button>
            <Button onClick={handleSaveConfig} variant="contained" disabled={saving}>
              {saving ? <CircularProgress size={24} /> : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог посилань */}
        <Dialog open={openLinksDialog} onClose={handleCloseLinksDialog} maxWidth={isMobile ? 'sm' : 'lg'} fullWidth>
          <DialogTitle>Посилання для маркетплейсів (автооновлення)</DialogTitle>
          <DialogContent>
            <Paper sx={{ p: isMobile ? 1.5 : 2, mb: 2, bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'rgba(2, 136, 209, 0.15)' : 'info.50'), border: 1, borderColor: 'info.light' }}>
              <Typography variant={isMobile ? 'body2' : 'subtitle2'} gutterBottom>
                Як підключити до маркетплейсу
              </Typography>
              <Typography variant={isMobile ? 'caption' : 'body2'} color="text.secondary" component="div">
                1. Створіть посилання нижче і скопіюйте повний URL.<br />
                2. <strong>Важливо:</strong> спочатку натисніть «Оновити XML цього фіда» на плитці конфігурації для генерації повного фіду.<br />
                3. Вставте URL в налаштуваннях маркетплейсу як «посилання на прайс / XML / автооновлення».<br />
                4. Маркетплейс сам періодично звертатиметься до цього URL і отримуватиме актуальний каталог.<br />
                5. Після синхронізації товарів фід оновлюється автоматично у фоні.<br />
                <Typography variant={isMobile ? 'caption' : 'body2'} color="warning.main" sx={{ mt: 1 }}>
                  ⚠️ <strong>Увага:</strong> Без генерації посилання повертає помилку 503 і не працюватиме на маркетплейсах.
                </Typography>
              </Typography>
            </Paper>

            <Button
              variant="contained"
              startIcon={!isMobile && <AddIcon />}
              onClick={() => handleOpenCreateLinkDialog(currentConfigId || undefined)}
              sx={{ mb: 2 }}
              size={isMobile ? 'small' : 'medium'}
              fullWidth={isMobile}
            >
              Створити посилання
            </Button>
            
            {isMobile ? (
              <Grid container spacing={2}>
                {links.map((link, index) => {
                  const url = resolveLinkUrl(link);
                  return (
                    <Grid item xs={12} key={link._id || index}>
                      <Card sx={{ border: 1, borderColor: 'divider' }}>
                        <CardContent sx={{ p: 2 }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                            <Box sx={{ flex: 1 }}>
                              <Typography variant="subtitle2" gutterBottom>
                                {link.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                                {link.description}
                              </Typography>
                            </Box>
                            <IconButton
                              size="small"
                              onClick={() => handleOpenEditLinkDialog(link)}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Box>
                          <Typography
                            variant="caption"
                            sx={{
                              fontFamily: 'monospace',
                              wordBreak: 'break-all',
                              bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                              p: 1,
                              borderRadius: 1,
                              display: 'block',
                              mb: 1,
                            }}
                          >
                            {url || '—'}
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                            <Tooltip title="Копіювати URL">
                              <IconButton
                                size="small"
                                onClick={() => handleCopyLink(url)}
                                disabled={!url}
                              >
                                <ContentCopyIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Відкрити XML фід">
                              <IconButton
                                size="small"
                                component="a"
                                href={url || undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                disabled={!url}
                              >
                                <OpenInNewIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Завантажити XML файл">
                              <IconButton
                                size="small"
                                onClick={() => handleDownloadXmlByUrl(url, link.name)}
                                disabled={!url}
                              >
                                <DownloadIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Chip label="Автооновлення" size="small" color="success" variant="outlined" />
                            <Chip
                              label={link.active ? 'Активне' : 'Неактивне'}
                              color={link.active ? 'success' : 'default'}
                              size="small"
                            />
                            <IconButton onClick={() => handleDeleteLink(link._id!)} color="error" size="small">
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        </CardContent>
                      </Card>
                    </Grid>
                  );
                })}
                {links.length === 0 && (
                  <Grid item xs={12}>
                    <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                      Посилань ще немає. Створіть постійний URL для маркетплейсу.
                    </Typography>
                  </Grid>
                )}
              </Grid>
            ) : (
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
                    {links.map((link, index) => {
                      const url = resolveLinkUrl(link);
                      return (
                      <TableRow key={link._id || index}>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            {link.name}
                            <Tooltip title="Редагувати назву">
                              <IconButton
                                size="small"
                                onClick={() => handleOpenEditLinkDialog(link)}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                        <TableCell>{link.description}</TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            <Typography
                              variant="body2"
                              sx={{
                                fontFamily: 'monospace',
                                fontSize: '0.75rem',
                                wordBreak: 'break-all',
                                bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                                p: 1,
                                borderRadius: 1,
                              }}
                            >
                              {url || '—'}
                            </Typography>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <Tooltip title="Копіювати URL">
                                <IconButton
                                  size="small"
                                  onClick={() => handleCopyLink(url)}
                                  disabled={!url}
                                >
                                  <ContentCopyIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Відкрити XML фід">
                                <IconButton
                                  size="small"
                                  component="a"
                                  href={url || undefined}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  disabled={!url}
                                >
                                  <OpenInNewIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Завантажити XML файл">
                                <IconButton
                                  size="small"
                                  onClick={() => handleDownloadXmlByUrl(url, link.name)}
                                  disabled={!url}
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
                      );
                    })}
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
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenLinksDialog(false)}>Закрити</Button>
          </DialogActions>
        </Dialog>

        {/* Діалог створення посилання */}
        <Dialog open={openCreateLinkDialog} onClose={handleCloseCreateLinkDialog} maxWidth={isMobile ? 'sm' : 'md'} fullWidth>
          <DialogTitle>Створити посилання для маркетплейсу</DialogTitle>
          <DialogContent sx={{ p: isMobile ? 1 : 2 }}>
            <Typography variant={isMobile ? 'caption' : 'body2'} color="text.secondary" sx={{ mb: 2 }}>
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
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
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
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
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
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseCreateLinkDialog}>Скасувати</Button>
            <Button onClick={handleCreateLink} variant="contained">
              Створити
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог редагування посилання */}
        <Dialog open={openEditLinkDialog} onClose={handleCloseEditLinkDialog} maxWidth={isMobile ? 'sm' : 'md'} fullWidth>
          <DialogTitle>Редагувати посилання для маркетплейсу</DialogTitle>
          <DialogContent sx={{ p: isMobile ? 1 : 2 }}>
            <TextField
              autoFocus
              margin="dense"
              label="Назва"
              fullWidth
              variant="outlined"
              value={linkName}
              onChange={(e) => setLinkName(e.target.value)}
              placeholder="Наприклад: Avtopro.ua — повний каталог"
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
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
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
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
              sx={{ mb: isMobile ? 1.5 : 2 }}
              size={isMobile ? 'small' : 'medium'}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseEditLinkDialog}>Скасувати</Button>
            <Button onClick={handleUpdateLink} variant="contained">
              Зберегти
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог вибору шаблону */}
        <Dialog open={openTemplateDialog} onClose={() => setOpenTemplateDialog(false)} maxWidth={isMobile ? 'sm' : 'lg'} fullWidth>
          <DialogTitle>
            <Box sx={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', gap: 1, flexDirection: isMobile ? 'column' : 'row' }}>
              <Typography variant={isMobile ? 'h6' : 'body1'}>Оберіть шаблон маркетплейсу</Typography>
              <Chip label="Все заповниться автоматично" size="small" color="success" />
            </Box>
          </DialogTitle>
          <DialogContent sx={{ p: isMobile ? 1 : 2 }}>
            <Typography variant={isMobile ? 'caption' : 'body2'} color="text.secondary" sx={{ mb: 2 }}>
              Оберіть шаблон - всі налаштування заповняться автоматично. Вам залишиться тільки зберегти конфігурацію.
            </Typography>
            <Grid container spacing={isMobile ? 1 : 2}>
              {marketplaceTemplates.map((template, index) => (
                <Grid item xs={12} md={6} key={template._id || index}>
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
                    <CardContent sx={{ p: isMobile ? 1.5 : 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 0.5 : 0 }}>
                        <Typography variant={isMobile ? 'subtitle1' : 'h6'} gutterBottom>
                          {template.name}
                        </Typography>
                        <Chip label={`${template.fieldMappings.length} полів`} size="small" color="primary" />
                      </Box>
                      <Typography variant={isMobile ? 'caption' : 'body2'} color="text.secondary" gutterBottom>
                        {template.description}
                      </Typography>
                      <Divider sx={{ my: 1 }} />
                      <Box sx={{ bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), p: isMobile ? 0.75 : 1, borderRadius: 1 }}>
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

        {/* Діалог завантаження XML */}
        <Dialog
          open={!!downloadingXml}
          PaperProps={{ sx: { minWidth: 360, textAlign: 'center', p: 1 } }}
        >
          <DialogTitle>Завантаження XML</DialogTitle>
          <DialogContent>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 2 }}>
              <CircularProgress size={48} />
              <Typography variant="body1">
                {downloadingConfigName
                  ? `Завантажуємо файл «${downloadingConfigName}»…`
                  : 'Завантажуємо XML файл…'}
              </Typography>
            </Box>
          </DialogContent>
          <DialogActions sx={{ justifyContent: 'center', pb: 2 }}>
            <Button onClick={handleCancelDownload} color="error">
              Скасувати
            </Button>
          </DialogActions>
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

        <Menu
          anchorEl={downloadMenu?.anchor ?? null}
          open={Boolean(downloadMenu)}
          onClose={() => setDownloadMenu(null)}
        >
          <MenuItem
            onClick={() =>
              downloadMenu && handleDownloadXml(downloadMenu.id, downloadMenu.name)
            }
          >
            <ListItemIcon>
              <DownloadIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Завантажити XML" secondary={downloadMenu?.name} />
          </MenuItem>
        </Menu>
      </Box>
    </Container>
  );
}

export default function XmlExportConfigPageGuard() {
  return (
    <ToolGuard tool="xmlExportConfig">
      <XmlExportConfigPage />
    </ToolGuard>
  );
}
