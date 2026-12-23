'use client';
import ToolsQuickNav from '../../components/ToolsQuickNav';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { useTheme } from '../../contexts/ThemeContext';
import Papa from 'papaparse';
import { parseCSVLineSmart, parseCSVLineSmartWithMerge, parseCSVAlternative } from '../../lib/csv-parser';
import ContextMenu from '../../../components/ui/ContextMenu';
import { useImageUpload } from '../../../hooks/useImageUpload';
import { usePersistedState } from '../../../hooks/usePersistedState';
import ImageGallery, { ExistingImage, ImageGallery as ImageGalleryComponent } from '../../../components/ImageGallery';
import CompatibleCarsModal, { CompatibleCar } from '../../../components/CompatibleCarsModal';
import ImageModal from '../../../components/ImageModal';
import ToolGuard from '../../components/ToolGuard';
import CatalogDataTable, { type CatalogColumn } from '../../components/CatalogDataTable';
import ReportDialog, { type ReportUserData } from '../../components/ReportDialog';
import type { Filters, Part } from '../../catalog/page-client';

// Динамічний імпорт HTML редактора
const MDEditor = dynamic(
  () => import('@uiw/react-md-editor').then((mod) => mod.default),
  { ssr: false }
);

import {
  Box,
  Container,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  IconButton,
  Autocomplete,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Card,
  CardContent,
  CardActions,
  CircularProgress,
  InputAdornment,
  Tooltip,
  Divider,
  AppBar,
  Toolbar,
  LinearProgress,
  Skeleton,
  Checkbox,
  Alert
} from '@mui/material';
import { ADMIN_PAGE_CONFIG } from '../../lib/admin-page-config';
import {
  Close as CloseIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  Refresh as RefreshIcon,
  DeleteSweep as DeleteSweepIcon,
  FileDownload as FileDownloadIcon,
  FileUpload as FileUploadIcon,
  FilterList as FilterListIcon,
  Visibility as VisibilityIcon,
  Inventory as InventoryIcon,
  ListAlt as ListAltIcon,
  Folder as CategoryIcon,
  FolderOpen as GroupIcon,
  DirectionsCar as CarIcon,
  CalendarToday as CalendarIcon,
  Folder as FolderIcon,
  ContentCopy as CopyIcon,
  Image as ImageIcon,
  CloudUpload as CloudUploadIcon,
  ClearAll as ClearAllIcon,
  Clear as ClearIcon,
  CheckBox as CheckboxIcon
} from '@mui/icons-material';

// Copies cell text to clipboard silently (no visual feedback)
const copyCellText = async (text: string): Promise<void> => {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
};

// Кеш запитів фото каталогу за номером запчастини (undefined — ще не запитували)
const catalogImageCache = new Map<string, { images: string[]; itemNumber?: string | null; name?: string | null }>();

interface PartNumberPreviewProps {
  partNumber: string;
  onCopy?: (text: string) => void;
}

interface CatalogImageData {
  images: string[];
  itemNumber?: string | null;
  name?: string | null;
}

// Комірка номера запчастини: при наведенні показує фото з каталогу (/catalog)
// праворуч і нижче курсора
const PartNumberPreview = ({ partNumber, onCopy }: PartNumberPreviewProps) => {
  const [imageData, setImageData] = useState<CatalogImageData | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const requestedRef = useRef(false);
  const partNumberRef = useRef(partNumber);
  partNumberRef.current = partNumber;

  // Скидаємо стан при зміні номера (компонент може перевикористовуватись
  // віртуалізованою таблицею для іншого рядка)
  useEffect(() => {
    requestedRef.current = false;
    setImageData(null);
    setIsHovering(false);
    setCursorPos(null);

    const cached = catalogImageCache.get(partNumber);
    if (cached !== undefined) {
      setImageData(cached);
    }
  }, [partNumber]);

  const handleMouseEnter = () => {
    setIsHovering(true);
    if (requestedRef.current || !partNumber) return;
    requestedRef.current = true;

    const cached = catalogImageCache.get(partNumber);
    if (cached !== undefined) {
      setImageData(cached);
      return;
    }

    const requestedNumber = partNumber;
    fetch(`/api/part-references/catalog-image?number=${encodeURIComponent(requestedNumber)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const result: CatalogImageData = data || { images: [] };
        catalogImageCache.set(requestedNumber, result);
        // Ігноруємо відповідь, якщо за цей час номер уже змінився
        if (partNumberRef.current === requestedNumber) {
          setImageData(result);
        }
      })
      .catch(() => {
        const result: CatalogImageData = { images: [] };
        catalogImageCache.set(requestedNumber, result);
        if (partNumberRef.current === requestedNumber) {
          setImageData(result);
        }
      });
  };

  const handleMouseMove = (event: React.MouseEvent) => {
    setCursorPos({ x: event.clientX, y: event.clientY });
  };

  const handleMouseLeave = () => {
    setIsHovering(false);
    setCursorPos(null);
  };

  const cellContent = (
    <Typography
      variant="body2"
      onClick={() => (onCopy ? onCopy(partNumber) : copyCellText(partNumber))}
      sx={{
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        display: 'block'
      }}
    >
      {partNumber || '-'}
    </Typography>
  );

  // Позиція preview: праворуч і нижче курсора, з урахуванням меж viewport
  const previewLeft = cursorPos
    ? Math.min(cursorPos.x + 12, typeof window !== 'undefined' ? window.innerWidth - 580 : cursorPos.x + 12)
    : 0;
  const previewTop = cursorPos ? cursorPos.y + 12 : 0;

  return (
    <span
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ display: 'block', position: 'relative' }}
    >
      {imageData && imageData.images.length > 0 ? (
        cellContent
      ) : (
        <Tooltip
          title={partNumber || '-'}
          placement="top"
          arrow
          enterDelay={300}
        >
          {cellContent}
        </Tooltip>
      )}

      {isHovering && imageData && imageData.images.length > 0 && cursorPos && (
        <Box
          sx={{
            position: 'fixed',
            left: previewLeft,
            top: previewTop,
            zIndex: 1500,
            pointerEvents: 'none',
            p: 1,
            borderRadius: 2,
            bgcolor: 'background.paper',
            boxShadow: 6,
            border: '1px solid',
            borderColor: 'divider',
            maxWidth: 560
          }}
        >
          <Box sx={{ display: 'flex', gap: 1 }}>
            {imageData.images.map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <Box
                key={src}
                component="img"
                src={src}
                alt={partNumber}
                sx={{
                  display: 'block',
                  maxWidth: 270,
                  maxHeight: 360,
                  objectFit: 'contain',
                  borderRadius: 1
                }}
              />
            ))}
          </Box>
          {(imageData.name || imageData.itemNumber) && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              {[imageData.name, imageData.itemNumber].filter(Boolean).join(' • ')}
            </Typography>
          )}
        </Box>
      )}
    </span>
  );
};

interface PartReference {
  _id: string;
  partNumber: string;
  crossNumbers: string[];
  catalogNumber: string;
  nameUA: string;
  alternativeNameUA: string;
  nameRU: string;
  alternativeNameRU: string;
  partNameId?: string;
  groupId?: string;
  subgroupId?: string;
  componentId?: string;
  category: string;
  group: string;
  component: string;
  descriptionHTMLUA: string;
  descriptionHTMLRU: string;
  brand: string;
  carModel: string;
  brandModel?: string; // Додаємо опціональне поле
  year: string;
  siteSection: string;
  brandSection: string;
  mountingSide: string;
  engineCode: string;
  transmissionCode: string;
  compatibleCars?: string;
  additionalInfoUA: string;
  additionalInfoRU: string;
  images?: Array<{
    url: string;
    publicId: string;
    width: number;
    height: number;
    size: number;
    format?: string;
    isMain?: boolean;
  }>;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  createdByName?: string;
}

interface PartNameDirectory {
  _id: string;
  nameUA: string;
  alternativeNameUA: string;
  nameRU: string;
  alternativeNameRU: string;
  category: string;
  group: string;
  component?: string;
  groupId?: string;
  subgroupId?: string;
  componentId?: string;
  mountingSide: string;
}

interface MissingNumberItem {
  manufacturerNumber: string;
  nameRu: string;
  nameUa: string;
  inStock: boolean;
}

interface ReportItem {
  _id: string;
  partNumber: string;
  nameUA?: string;
  nameRU?: string;
  component?: string;
  createdAt: string;
  createdBy?: string;
  createdByName?: string;
  isCopy?: boolean;
  copiedFromPartNumber?: string;
}

// Токени сторін для автовизначення протилежної сторони в назві запчастини
const LEFT_SIDE_PATTERN = /(лівий|ліве|ліві|лівих|лів\.|левый|левое|левих|лев\.|\bleft\b|\blh\b)/i;
const RIGHT_SIDE_PATTERN = /(правий|праве|праві|правих|прав\.|правый|правое|правых|прав\.|\bright\b|\brh\b)/i;
const LEFT_SIDE_GLOBAL = /(лівий|ліве|ліві|лівих|лів\.|левый|левое|левих|лев\.|\bleft\b|\blh\b)/gi;
const RIGHT_SIDE_GLOBAL = /(правий|праве|праві|правих|прав\.|правый|правое|правых|\bright\b|\brh\b)/gi;

const LEFT_TO_RIGHT: Record<string, string> = {
  'лівий': 'правий', 'ліве': 'праве', 'ліві': 'праві', 'лівих': 'правих', 'лів.': 'прав.',
  'левый': 'правый', 'левое': 'правое', 'левих': 'правых', 'лев.': 'прав.',
  'left': 'right', 'lh': 'rh'
};
const RIGHT_TO_LEFT: Record<string, string> = {
  'правий': 'лівий', 'праве': 'ліве', 'праві': 'ліві', 'правих': 'лівих', 'прав.': 'лів.',
  'правый': 'левый', 'правое': 'левое', 'правых': 'левих',
  'right': 'left', 'rh': 'lh'
};

const replaceSideTokens = (value: string, pattern: RegExp, mapping: Record<string, string>) =>
  value.replace(pattern, (match) => {
    const replacement = mapping[match.toLowerCase()];
    if (!replacement) return match;
    return match[0] !== match[0].toLowerCase()
      ? replacement[0].toUpperCase() + replacement.slice(1)
      : replacement;
  });

/**
 * Повертає назву з протилежною стороною (лівий ↔ правий тощо).
 * Якщо в назві є обидві сторони ("лівий/правий") або жодної — повертає ''.
 */
const swapSideInName = (name: string): string => {
  if (!name) return '';
  const hasLeft = LEFT_SIDE_PATTERN.test(name);
  const hasRight = RIGHT_SIDE_PATTERN.test(name);
  if (hasLeft === hasRight) return '';
  return hasLeft
    ? replaceSideTokens(name, LEFT_SIDE_GLOBAL, LEFT_TO_RIGHT)
    : replaceSideTokens(name, RIGHT_SIDE_GLOBAL, RIGHT_TO_LEFT);
};

const PartReferencesPage = () => {
  const { showNotification } = useNotificationContext();
  const { mode } = useTheme();
  
  // Додаємо глобальні стилі для іконок щоб уникнути їх збільшення перед завантаженням стилів
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const style = document.createElement('style');
      style.textContent = `
        .MuiSvgIcon-root {
          font-size: 20px !important;
        }
      `;
      document.head.appendChild(style);
      
      return () => {
        document.head.removeChild(style);
      };
    }
  }, []);
  
  const [partReferences, setPartReferences] = useState<PartReference[]>([]);
  const [partNames, setPartNames] = useState<PartNameDirectory[]>([]);
  const [loading, setLoading] = useState(false);
  const [nameUASearch, setNameUASearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<PartReference | null>(null);
  const [searchTerm, setSearchTerm] = usePersistedState('admin-filters:part-references:search', '');
  const [selectedCategory, setSelectedCategory] = usePersistedState('admin-filters:part-references:category', '');
  const [selectedBrand, setSelectedBrand] = usePersistedState('admin-filters:part-references:brand', '');
  const [selectedSubgroup, setSelectedSubgroup] = usePersistedState('admin-filters:part-references:subgroup', '');
  const [selectedComponent, setSelectedComponent] = usePersistedState('admin-filters:part-references:component', '');
  const [showFilters, setShowFilters] = usePersistedState('admin-filters:part-references:showFilters', false);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [bulkDeleteDialog, setBulkDeleteDialog] = useState(false);
  const [selectedPartIds, setSelectedPartIds] = useState<Set<string>>(new Set());
  const [bulkEditDialog, setBulkEditDialog] = useState(false);
  const [linkedParts, setLinkedParts] = useState<PartReference[]>([]);
  const [cleanupDialog, setCleanupDialog] = useState(false);
  const [viewDialog, setViewDialog] = useState(false);
  const [viewPart, setViewPart] = useState<PartReference | null>(null);
  const [closeWarningDialog, setCloseWarningDialog] = useState(false);
  const formSnapshotRef = useRef<string | null>(null);

  // Стан для діалогу звіту по внесених номерах
  const [reportDialog, setReportDialog] = useState(false);
  const [reportTypeCounts, setReportTypeCounts] = useState<{ entered: number; copy: number } | null>(null);
  const [partNumberCheck, setPartNumberCheck] = useState<{
    status: 'idle' | 'checking' | 'exists' | 'free';
    message: string;
  }>({ status: 'idle', message: '' });
  const partNumberCheckRef = useRef(0);
  const [brandModels, setBrandModels] = useState<string[]>([]);
  const [years, setYears] = useState<string[]>([]);
  const [siteSections, setSiteSections] = useState<string[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [subgroups, setSubgroups] = useState<string[]>([]);
  const [componentDirectory, setComponentDirectory] = useState<Array<{ nameUA?: string; group?: string; subgroup?: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [copying, setCopying] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' });
  const [importCancelled, setImportCancelled] = useState(false);
  const [showProgressBar, setShowProgressBar] = useState(false);
  const importCancelledRef = useRef(false);
  const [brandInputValue, setBrandInputValue] = useState('');
  
  // Стан для модального вікна відсутніх номерів
  const [missingNumbersDialog, setMissingNumbersDialog] = useState(false);
  const [missingNumbers, setMissingNumbers] = useState<MissingNumberItem[]>([]);
  const [missingNumbersSearch, setMissingNumbersSearch] = useState('');
  const [loadingMissingNumbers, setLoadingMissingNumbers] = useState(false);
  const [activeTab, setActiveTab] = useState<'inStock' | 'outOfStock'>('inStock');
  const [addPartConfirmDialog, setAddPartConfirmDialog] = useState(false);
  const [selectedMissingPart, setSelectedMissingPart] = useState<{manufacturerNumber: string} | null>(null);

  // Мемоізовані розділені масиви для швидкого перемикання
  const inStockNumbers = useMemo(() => {
    return missingNumbers.filter(item => item.inStock);
  }, [missingNumbers]);

  const outOfStockNumbers = useMemo(() => {
    return missingNumbers.filter(item => !item.inStock);
  }, [missingNumbers]);

  // Мемоізовані фільтровані дані для вкладок (використовуємо готові масиви)
  const filteredMissingNumbers = useMemo(() => {
    const tabItems = activeTab === 'inStock' ? inStockNumbers : outOfStockNumbers;
    const query = missingNumbersSearch.trim().toLowerCase();
    if (!query) return tabItems;
    return tabItems.filter(item =>
      (item.nameUa ?? '').toLowerCase().includes(query) ||
      (item.nameRu ?? '').toLowerCase().includes(query)
    );
  }, [activeTab, inStockNumbers, outOfStockNumbers, missingNumbersSearch]);

  // Мемоізовані лічильники для вкладок
  const inStockCount = useMemo(() => {
    return inStockNumbers.length;
  }, [inStockNumbers]);

  const outOfStockCount = useMemo(() => {
    return outOfStockNumbers.length;
  }, [outOfStockNumbers]);

  // Мемоізовані опції та індекс для пошуку назв запчастин (пошук за всіма словами,
  // включно з альтернативними назвами та назвами російською мовою)
  // Опції містять _id, бо однакова назва може існувати в різних компонентах класифікації
  const partNameOptions = useMemo(() => {
    return partNames.map(name => ({ label: name.nameUA, id: name._id }));
  }, [partNames]);

  const partNameSearchIndex = useMemo(() => {
    const map = new Map<string, string>();
    partNames.forEach(name => {
      map.set(name._id, `${name.nameUA} ${name.alternativeNameUA ?? ''} ${name.nameRU ?? ''} ${name.alternativeNameRU ?? ''}`.toLowerCase());
    });
    return map;
  }, [partNames]);

  // Мемоізовані обробники для вкладок
  const handleTabChange = useCallback((tab: 'inStock' | 'outOfStock') => {
    setActiveTab(tab);
  }, []);

  // Стан для віртуальної таблиці
  const [totalCount, setTotalCount] = useState(0);
  const [itemsPerPage] = useState(20);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  // Функція скасування імпорту
  const handleCancelImport = () => {
    setImportCancelled(true);
    importCancelledRef.current = true;
    setImportProgress({ current: 0, total: 0, message: 'Скасування імпорту...' });
  };

  // Функція нормалізації номерів запчастин (прибирає дефіси для порівняння)
  const normalizePartNumber = (partNumber: string): string => {
    return partNumber.replace(/-/g, '').toUpperCase();
  };

  // Функція для оновлення HTML опису на основі змінених полів
  const updateHTMLDescription = (fieldName: string, newValue: string, language: 'UA' | 'RU' = 'UA') => {
    const currentDescription = language === 'UA' ? (formData.descriptionHTMLUA || '') : (formData.descriptionHTMLRU || '');
    
    // Створюємо регулярний вираз для пошуку та заміни значення поля
    const fieldPatterns = {
      engineCode: /<td[^>]*>Код двигуна<\/td>\s*<td[^>]*>([^<]*)<\/td>/gi,
      transmissionCode: /<td[^>]*>Код коробки передач<\/td>\s*<td[^>]*>([^<]*)<\/td>/gi,
      additionalInfoUA: /<td[^>]*>Додаткова інформація UA<\/td>\s*<td[^>]*>([^<]*)<\/td>/gi,
      additionalInfoRU: /<td[^>]*>Додаткова інформація RU<\/td>\s*<td[^>]*>([^<]*)<\/td>/gi,
      siteSection: /<td[^>]*>Розділи сайту<\/td>\s*<td[^>]*>([^<]*)<\/td>/gi,
      brandModel: /<td[^>]*>Марка та модель<\/td>\s*<td[^>]*>([^<]*)<\/td>/gi,
      year: /<td[^>]*>Рік<\/td>\s*<td[^>]*>([^<]*)<\/td>/gi
    };

    let updatedDescription = currentDescription;
    
    if (fieldPatterns[fieldName as keyof typeof fieldPatterns]) {
      const pattern = fieldPatterns[fieldName as keyof typeof fieldPatterns];
      updatedDescription = currentDescription.replace(pattern, (match, oldValue) => {
        return match.replace(oldValue, newValue || '-');
      });
    }

    // Якщо поле не знайдено в описі, не додаємо його автоматично
    // Це запобігає створенню некоректного HTML коду

    return updatedDescription;
  };

  
  const [formData, setFormData] = useState({
    partNumber: '',
    crossNumbers: [] as string[],
    crossNumbersString: '', // Додаємо окремий рядок для відображення
    nameUA: '',
    alternativeNameUA: '',
    nameRU: '',
    alternativeNameRU: '',
    partNameId: '',
    groupId: '',
    subgroupId: '',
    componentId: '',
    category: '',
    group: '',
    component: '',
    descriptionHTMLUA: '',
    descriptionHTMLRU: '',
    brandModel: '', // Об'єднане поле марка та модель
    year: '',
    brand: '', // Нове поле бренд
    siteSection: '', // Нове поле розділи сайту
    brandSection: '',
    mountingSide: '',
    engineCode: '',
    transmissionCode: '',
    compatibleCars: '',
    additionalInfoUA: '',
    additionalInfoRU: '',
    images: [] as Array<{
      url: string;
      publicId: string;
      width: number;
      height: number;
      size: number;
      format?: string;
      isMain?: boolean;
    }>
  });

  // Hook для завантаження зображень
  const { images, uploading, error, uploadImages, deleteImage, setMainImage, clearError, canUploadMore } = useImageUpload(
    editingPart?._id || 'new',
    {
      maxImages: 5,
      currentImages: formData.images,
      onImagesChange: (newImages) => {
        setFormData(prev => ({ ...prev, images: newImages }));
      }
    }
  );

  // Стан для галереї існуючих зображень
  const [galleryOpen, setGalleryOpen] = useState(false);

  // Стан для модального вікна сумісних автомобілів
  const [compatibleCarsModalOpen, setCompatibleCarsModalOpen] = useState(false);
  const [compatibleCars, setCompatibleCars] = useState<CompatibleCar[]>([]);

  // Актуальні значення для відкладеного знімка форми (після автоефектів)
  const formDataRef = useRef(formData);
  formDataRef.current = formData;
  const compatibleCarsRef = useRef(compatibleCars);
  compatibleCarsRef.current = compatibleCars;

  // Стан для модального вікна перегляду зображення
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<{
    url: string;
    title: string;
    size?: number;
    format?: string;
    index?: number;
    partNameUA?: string;
    partNumber?: string;
  } | null>(null);

  // Жива перевірка номера запчастини на дублікат (з дебаунсом)
  useEffect(() => {
    const value = formData.partNumber.trim();
    if (!open || !value) {
      setPartNumberCheck({ status: 'idle', message: '' });
      return;
    }

    const requestId = ++partNumberCheckRef.current;
    setPartNumberCheck({ status: 'checking', message: '' });

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          partNumber: value,
          duplicateCheck: 'true'
        });
        if (editingPart?._id) {
          params.append('excludeId', editingPart._id);
          // При редагуванні перевіряємо дублікат лише по полю partNumber,
          // щоб не блокувати збереження через перетин з crossNumbers пов'язаних записів
          params.append('includeCrossNumbers', 'false');
        }

        const response = await fetch(`/api/part-references?${params}`);
        const data = await response.json();

        if (requestId !== partNumberCheckRef.current) return;

        if (data.conflict) {
          setPartNumberCheck({
            status: 'exists',
            message: 'Номер вже існує'
          });
        } else {
          setPartNumberCheck({ status: 'free', message: '' });
        }
      } catch {
        if (requestId === partNumberCheckRef.current) {
          setPartNumberCheck({ status: 'idle', message: '' });
        }
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [formData.partNumber, editingPart?._id, open]);

  // Обробка вибору з галереї існуючих зображень
  const handleGallerySelect = (selectedImages: any[]) => {
    // Додаємо вибрані зображення до поточних
    const updatedImages = [...formData.images];
    
    selectedImages.forEach(selectedImg => {
      // Перевіряємо чи зображення вже не додано
      const exists = updatedImages.some(img => img.publicId === selectedImg.publicId);
      if (!exists && updatedImages.length < 5) {
        updatedImages.push({
          ...selectedImg,
          isMain: updatedImages.length === 0 // Перше зображення робимо головним
        });
      }
    });
    
    setFormData(prev => ({ ...prev, images: updatedImages }));
  };

  // Обробка відкриття модального вікна зображення
  const handleImageClick = (image: any, index: number) => {
    setSelectedImage({
      url: image.url,
      title: `Зображення ${index + 1}`,
      size: image.size,
      format: image.format,
      index: index + 1,
      partNameUA: viewPart?.nameUA || '',
      partNumber: viewPart?.partNumber || ''
    });
    setImageModalOpen(true);
  };

  // Чи були дані вже завантажені (для тихого оновлення без спінера)
  const dataLoadedRef = useRef(false);

  // Завантаження даних з підтримкою пагінації
  const fetchPartReferences = async (page: number = 0, append: boolean = false, silent: boolean = false) => {
    if (!append && !silent) {
      setLoading(true);
    }
    
    try {
      const params = new URLSearchParams();
      params.append('page', page.toString());
      params.append('limit', itemsPerPage.toString());
      if (searchTerm) params.append('search', searchTerm);
      // Поле group в БД = "Група", поле category = "Підгрупа"
      if (selectedCategory) params.append('subgroup', selectedCategory);
      if (selectedBrand) params.append('brand', selectedBrand);
      if (selectedSubgroup) params.append('category', selectedSubgroup);
      if (selectedComponent) params.append('component', selectedComponent);
      
      const response = await fetch(`/api/part-references?${params}`);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (append) {
        // Додаємо нові дані до існуючих
        setPartReferences(prev => {
          const newItems = [...prev];
          // Заповнюємо null значення для сторінки
          data.parts.forEach((part: PartReference, index: number) => {
            const itemIndex = page * itemsPerPage + index;
            newItems[itemIndex] = part;
          });
          return newItems;
        });
      } else {
        // Створюємо масив з правильним розміром та додаємо дані
        const newItems = new Array(data.totalCount || 0).fill(null);
        data.parts.forEach((part: PartReference, index: number) => {
          newItems[page * itemsPerPage + index] = part;
        });
        setPartReferences(newItems);
      }
      
      setTotalCount(data.totalCount || 0);
      setHasLoadedOnce(true);
      dataLoadedRef.current = true;
      
      // Очищаємо вибрані запчастини при завантаженні нових даних
      // (тихе оновлення при поверненні на вкладку вибір не скидає)
      if (!silent) {
        setSelectedPartIds(new Set());
      }
      
    } catch (error) {
      console.error('Error fetching part references:', error);
      showNotification('Помилка завантаження даних', 'error');
    } finally {
      if (!append) {
        setLoading(false);
      }
    }
  };

  // Довантаження сторінок основної таблиці при скролі (віртуалізація CatalogDataTable)
  // Звичайна функція (не useCallback), щоб завжди мати актуальне замикання fetchPartReferences з поточними фільтрами
  const handleTableVisibleRange = (startIndex: number, stopIndex: number) => {
    const startPage = Math.floor(startIndex / itemsPerPage);
    const stopPage = Math.floor(stopIndex / itemsPerPage);

    // Завантажуємо сторінки, які ще не завантажені
    for (let p = Math.max(0, startPage - 1); p <= Math.min(stopPage + 1, Math.floor(totalCount / itemsPerPage)); p++) {
      const pageStart = p * itemsPerPage;
      const pageEnd = Math.min((p + 1) * itemsPerPage, totalCount);

      // Перевіряємо чи сторінка вже завантажена (усі комірки діапазону заповнені)
      const isPageLoaded = pageEnd <= partReferences.filter(part => part != null).length &&
        partReferences.slice(pageStart, pageEnd).every(part => part !== null && part !== undefined);

      if (!isPageLoaded) {
        fetchPartReferences(p, true).catch(() => {
          // Помилка завантаження сторінки
        });
      }
    }
  };

  // Визначення колонок для віртуальної таблиці
  const columns = useMemo<CatalogColumn[]>(() => [
    { field: 'select', label: '', minWidth: 40 },
    { field: 'partNumber', label: 'Номер на запчастині', minWidth: 80 },
    { field: 'crossNumbers', label: 'Крос-номери', minWidth: 100 },
    { field: 'nameUA', label: 'Назва UA', minWidth: 200 },
    { field: 'group', label: 'Група', minWidth: 100 },
    { field: 'category', label: 'Підгрупа', minWidth: 100 },
    { field: 'component', label: 'Запчастина', minWidth: 100 },
    { field: 'brandModel', label: 'Марка та модель', minWidth: 150 },
    { field: 'actions', label: 'Дії', minWidth: 40 }
  ], []);

  // Обробники подій - визначені раніше для використання в renderCell
  const handleView = (part: PartReference) => {
    setViewPart(part);
    setViewDialog(true);
  };

  const handleEdit = (part: PartReference) => {
    setEditingPart(part);

    // Парсимо існуючі сумісні автомобілі з поля compatibleCars (зберігає всі комплектації)
    // Якщо поле порожнє, парсимо з HTML для зворотної сумісності
    const existingCars = part.compatibleCars
      ? parseCompatibleCarsFromString(part.compatibleCars)
      : parseCompatibleCarsFromHTML(part.descriptionHTMLUA || '');
    setCompatibleCars(existingCars);

    // Обробляємо siteSection - додаємо "Всі запчастини/{group}" якщо потрібно
    let siteSectionValue = part.siteSection || '';
    let descriptionHTMLUAValue = part.descriptionHTMLUA || '';

    if (part.group) {
      const allPartsSection = `Всі запчастини/${part.group}`;
      // Додаємо на початку, якщо ще не існує
      if (!siteSectionValue.includes(allPartsSection)) {
        siteSectionValue = siteSectionValue ? `${allPartsSection}; ${siteSectionValue}` : allPartsSection;
        // Оновлюємо HTML опис
        descriptionHTMLUAValue = updateHTMLDescription('siteSection', siteSectionValue, 'UA');
      }
    }

    // Нормалізуємо crossNumbers - переконуємося, що це масив
    let normalizedCrossNumbers: string[] = [];
    if (part.crossNumbers) {
      if (Array.isArray(part.crossNumbers)) {
        normalizedCrossNumbers = part.crossNumbers;
      } else if (typeof (part.crossNumbers as any) === 'string') {
        // Якщо це рядок, розділяємо по комі
        normalizedCrossNumbers = (part.crossNumbers as string).split(',').map(n => n.trim()).filter(n => n);
      }
    }

    const newFormData = {
      partNumber: part.partNumber || '',
      crossNumbers: normalizedCrossNumbers,
      crossNumbersString: normalizedCrossNumbers.join(', '),
      nameUA: part.nameUA || '',
      alternativeNameUA: part.alternativeNameUA || '',
      nameRU: part.nameRU || '',
      alternativeNameRU: part.alternativeNameRU || '',
      partNameId: part.partNameId || '',
      groupId: part.groupId || '',
      subgroupId: part.subgroupId || '',
      componentId: part.componentId || '',
      category: part.category || '',
      group: part.group || '',
      component: part.component || '',
      descriptionHTMLUA: descriptionHTMLUAValue,
      descriptionHTMLRU: part.descriptionHTMLRU || '',
      brandModel: part.brandModel || '',
      year: part.year || '',
      brand: part.brand || '',
      siteSection: siteSectionValue,
      brandSection: part.brandSection || '',
      mountingSide: part.mountingSide || '',
      engineCode: part.engineCode || '',
      transmissionCode: part.transmissionCode || '',
      compatibleCars: part?.compatibleCars || '',
      additionalInfoUA: part?.additionalInfoUA || '',
      additionalInfoRU: part?.additionalInfoRU || '',
      images: part?.images || []
    };
    setFormData(newFormData);
    setNameUASearch(part.nameUA || '');
    scheduleFormSnapshot();

    // Знаходимо пов'язані запчастини з повним збігом крос-номерів
    const linked = findLinkedParts(part);
    setLinkedParts(linked);

    setOpen(true);
  };

  const handleDelete = (id: string) => {
    setDeleteId(id);
    // ...
    setDeleteDialog(true);
  };

  // Функція для вибору/зняття вибору запчастини
  const handleSelectPart = (id: string) => {
    setSelectedPartIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  // Функція для вибору всіх запчастин
  const handleSelectAll = () => {
    const allIds = partReferences.filter(p => p != null).map(p => p._id);
    if (selectedPartIds.size === allIds.length) {
      setSelectedPartIds(new Set());
    } else {
      setSelectedPartIds(new Set(allIds));
    }
  };

  // Функція для відкриття діалогу видалення обраних запчастин
  const handleBulkDelete = () => {
    if (selectedPartIds.size === 0) {
      showNotification('Оберіть хоча б одну запчастину для видалення', 'warning');
      return;
    }
    setBulkDeleteDialog(true);
  };

  // Функція для підтвердження видалення обраних запчастин
  const handleConfirmBulkDelete = async () => {
    try {
      const ids = Array.from(selectedPartIds);
      
      for (const id of ids) {
        const response = await fetch(`/api/part-references/${id}`, {
          method: 'DELETE',
        });
        
        if (!response.ok) {
          throw new Error(`Failed to delete part with id ${id}`);
        }
      }
      
      showNotification(`Видалено ${ids.length} запчастин`, 'success');
      setSelectedPartIds(new Set());
      setBulkDeleteDialog(false);
      await fetchPartReferences();
    } catch (error) {
      console.error('Помилка видалення запчастин:', error);
      showNotification('Помилка видалення запчастин', 'error');
    }
  };

  // Функція для пошуку запчастин з повним збігом крос-номерів
  const findLinkedParts = (part: PartReference): PartReference[] => {
    // Нормалізуємо крос-номери поточної запчастини
    let currentCrossNumbers: string[] = [];
    if (part.crossNumbers) {
      if (Array.isArray(part.crossNumbers)) {
        currentCrossNumbers = part.crossNumbers.map(n => n.trim()).filter(n => n);
      } else if (typeof (part.crossNumbers as any) === 'string') {
        currentCrossNumbers = (part.crossNumbers as string).split(',').map(n => n.trim()).filter(n => n);
      }
    }

    // Якщо крос-номерів немає, повертаємо тільки поточну запчастину
    if (currentCrossNumbers.length === 0) {
      return [part];
    }

    // Нормалізуємо крос-номери для порівняння
    const normalizedCurrent = currentCrossNumbers.map(n => normalizePartNumber(n)).sort();

    // Знаходимо всі запчастини з повним збігом крос-номерів
    const linked = partReferences.filter(p => {
      if (!p || p._id === part._id) return false;

      let partCrossNumbers: string[] = [];
      if (p.crossNumbers) {
        if (Array.isArray(p.crossNumbers)) {
          partCrossNumbers = p.crossNumbers.map(n => n.trim()).filter(n => n);
        } else if (typeof (p.crossNumbers as any) === 'string') {
          partCrossNumbers = (p.crossNumbers as string).split(',').map(n => n.trim()).filter(n => n);
        }
      }

      if (partCrossNumbers.length === 0) return false;

      const normalizedPart = partCrossNumbers.map(n => normalizePartNumber(n)).sort();

      // Перевіряємо повний збіг
      if (normalizedCurrent.length !== normalizedPart.length) return false;

      return normalizedCurrent.every((num, i) => num === normalizedPart[i]);
    });

    return [part, ...linked];
  };

  // Функція для групового оновлення пов'язаних запчастин
  const updateLinkedParts = async (dataToSave: any, originalCrossNumbers: string[]): Promise<void> => {
    if (linkedParts.length <= 1) return; // Якщо тільки одна запчастина, нічого оновлювати

    const newCrossNumbers = dataToSave.crossNumbers || [];
    const addedNumbers = newCrossNumbers.filter((n: string) => !originalCrossNumbers.includes(n));

    // Оновлюємо всі пов'язані запчастини
    for (const part of linkedParts) {
      if (part._id === editingPart?._id) continue; // Пропускаємо поточну запчастину

      const updateData = {
        ...dataToSave,
        partNumber: part.partNumber, // Зберігаємо оригінальний номер
        crossNumbers: newCrossNumbers // Оновлюємо крос-номери для всіх
      };

      await fetch(`/api/part-references/${part._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData)
      });
    }

    // Створюємо нові запчастини для доданих крос-номерів
    // Виключаємо пов'язані запчастини з перевірки дублікатів, бо новий номер
    // вже є в їхніх crossNumbers після PUT-оновлення вище
    const duplicateCheckExcludeIds = linkedParts.map(p => p._id);
    for (const newNumber of addedNumbers) {
      const copyData = {
        ...dataToSave,
        partNumber: newNumber,
        crossNumbers: newCrossNumbers,
        duplicateCheckExcludeIds
      };

      await fetch('/api/part-references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(copyData)
      });
    }
  };

  // Серіалізація стану форми для порівняння незбережених змін
  const buildFormSnapshot = (fd: unknown, cars: unknown) =>
    JSON.stringify({ formData: fd, compatibleCars: cars });

  const isEditFormDirty = () =>
    formSnapshotRef.current !== null &&
    formSnapshotRef.current !== buildFormSnapshot(formData, compatibleCars);

  // Відкладений знімок форми: useEffect-автозаповнення (описи, brandModel/year/siteSection)
  // перезаписує formData після setState, тому снапшот знімаємо після їх завершення
  const scheduleFormSnapshot = () => {
    window.setTimeout(() => {
      formSnapshotRef.current = buildFormSnapshot(formDataRef.current, compatibleCarsRef.current);
    }, 0);
  };

  const performCloseEditDialog = () => {
    setOpen(false);
    setLinkedParts([]);
    formSnapshotRef.current = null;
  };

  const handleRequestCloseEditDialog = () => {
    if (isEditFormDirty()) {
      setCloseWarningDialog(true);
      return;
    }
    performCloseEditDialog();
  };

  const handleConfirmCloseWithoutSave = () => {
    setCloseWarningDialog(false);
    performCloseEditDialog();
  };

  const handleOpen = () => {
    resetForm();
    setNameUASearch('');
    scheduleFormSnapshot();
    setEditingPart(null);
    setLinkedParts([]);
    setOpen(true);
  };

  // Функція для відкриття діалогу додавання запчастини з попередньо заповненими даними
  const handleOpenWithData = useCallback((manufacturerNumber: string) => {
    setSelectedMissingPart({ manufacturerNumber });
    setAddPartConfirmDialog(true);
  }, []);

  // Віртуалізована таблиця для діалогу відсутніх номерів (CatalogDataTable)
  const missingNumbersScrollRef = useRef<HTMLDivElement | null>(null);

  const missingNumbersColumns = useMemo<CatalogColumn[]>(() => [
    { field: 'manufacturerNumber', label: 'Номер виробника', minWidth: 150 },
    { field: 'nameUa', label: 'Назва UA', minWidth: 200 },
    { field: 'nameRu', label: 'Назва RU', minWidth: 200 },
  ], []);

  const renderMissingNumberCell = useCallback((
    part: Part | null,
    column: CatalogColumn,
  ) => {
    const item = part as unknown as MissingNumberItem | null;
    if (!item) return null;
    if (column.field === 'manufacturerNumber') {
      return (
        <Typography
          variant="body2"
          onClick={() => handleOpenWithData(item.manufacturerNumber)}
          sx={{
            fontFamily: 'monospace',
            color: 'primary.main',
            cursor: 'pointer',
            '&:hover': {
              textDecoration: 'underline'
            }
          }}
        >
          {item.manufacturerNumber}
        </Typography>
      );
    }
    const value = column.field === 'nameUa' ? item.nameUa : item.nameRu;
    return <Typography variant="body2">{value}</Typography>;
  }, [handleOpenWithData]);

  // Функція для закриття діалогу відсутніх номерів з очищенням даних
  const handleCloseMissingNumbersDialog = () => {
    setMissingNumbersDialog(false);
    setMissingNumbers([]);
    setMissingNumbersSearch('');
    setActiveTab('inStock');
    setAddPartConfirmDialog(false);
    setSelectedMissingPart(null);
  };

  // Функція для підтвердження додавання запчастини
  const handleConfirmAddPart = async () => {
    if (selectedMissingPart) {
      // Спочатку закриваємо діалоги та очищуємо дані
      handleCloseMissingNumbersDialog();
      setAddPartConfirmDialog(false);
      setSelectedMissingPart(null);
      
      // Невелика затримка для завершення анімації закриття діалогів
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Тепер готуємо форму та відкриваємо діалог додавання
      const emptyForm = resetForm();
      setEditingPart(null);
      setLinkedParts([]);

      // Заповнюємо тільки поле partNumber номером виробника
      const filledForm = {
        ...emptyForm,
        partNumber: selectedMissingPart.manufacturerNumber
      };
      setFormData(filledForm);
      scheduleFormSnapshot();

      // Відкриваємо діалог додавання
      setOpen(true);
    }
  };

  // Відкриває діалог "Додати запчастину" на основі існуючої:
  // копіює лише сумісні автомобілі, бренд та розділи сайту
  const handleCreateFromPart = (part: PartReference) => {
    const emptyForm = resetForm();
    setEditingPart(null);
    setLinkedParts([]);
    setNameUASearch('');

    // Парсимо сумісні автомобілі з поля compatibleCars (як в handleEdit)
    const existingCars = part.compatibleCars
      ? parseCompatibleCarsFromString(part.compatibleCars)
      : parseCompatibleCarsFromHTML(part.descriptionHTMLUA || '');
    setCompatibleCars(existingCars);

    const filledForm = {
      ...emptyForm,
      brand: part.brand || '',
      siteSection: part.siteSection || '',
      compatibleCars: part.compatibleCars || ''
    };
    setFormData(filledForm);
    setBrandInputValue(part.brand || '');

    // Якщо назва містить сторону — генеруємо назву з протилежною стороною.
    // Через handleNameUASelect підтягуються альтернативна назва, назва RU,
    // група/підгрупа/компонент та mountingSide з довідника (за точним збігом)
    // або назва зберігається як вільний ввід без ID-зв'язків.
    const swappedName = swapSideInName(part.nameUA || '');
    if (swappedName) {
      const directoryMatch = partNames.find(name => name.nameUA === swappedName);
      handleNameUASelect(
        directoryMatch
          ? { label: swappedName, id: directoryMatch._id || '' }
          : swappedName
      );
      setNameUASearch(swappedName);
    }

    // Якщо немає сумісних автомобілів, siteSection не генерується автоматично -
    // відновлюємо його після useEffect-автозаповнення (setTimeout виконується пізніше)
    if (existingCars.length === 0 && part.siteSection) {
      window.setTimeout(() => {
        setFormData(prev => ({ ...prev, siteSection: part.siteSection || '' }));
      }, 0);
    }

    scheduleFormSnapshot();
    setOpen(true);
  };

  // Функція для очищення пошуку
  const handleClearSearch = () => {
    setSearchTerm('');
    setSelectedPartIds(new Set());
  };

  const handleCopy = async (part: PartReference, extraExistingParts: PartReference[] = []) => {
    setCopying(part._id);
    
    try {
      // Отримуємо всі існуючі основні номери для перевірки
      const existingPartNumbers = new Set<string>();
      [...partReferences.filter(p => p != null), ...extraExistingParts].forEach(p => {
        existingPartNumbers.add(normalizePartNumber(p.partNumber));
      });
      
      // Нормалізуємо crossNumbers - переконуємося, що це масив
      let crossNumbersArray: string[] = [];
      if (part.crossNumbers) {
        if (Array.isArray(part.crossNumbers)) {
          // Якщо це масив, об'єднуємо всі елементи в один рядок і розділяємо по комі
          crossNumbersArray = part.crossNumbers.join(', ').split(',').map(n => n.trim()).filter(n => n);
        } else if (typeof (part.crossNumbers as any) === 'string') {
          // Якщо це рядок, розділяємо по комі
          crossNumbersArray = (part.crossNumbers as string).split(',').map(n => n.trim()).filter(n => n);
        }
      }
      
      console.log('📋 Cross numbers processing:', {
        original: part.crossNumbers,
        type: typeof part.crossNumbers,
        isArray: Array.isArray(part.crossNumbers),
        result: crossNumbersArray
      });
      
      // Функція для створення копії з конкретним номером
      const createCopy = async (newPartNumber: string) => {
        // Створюємо глибоку копію об'єкта
        const copyData = JSON.parse(JSON.stringify(part));
        
        // Оновлюємо необхідні поля
        copyData.partNumber = newPartNumber;
        copyData.isCopy = true; // Флаг, що це копія для обходу перевірки унікальности
        copyData.copiedFromPartNumber = part.partNumber; // Номер запчастини, з якої скопійовано
        
        // Копіюємо зображення (посилання, а не файли)
        if (part.images && part.images.length > 0) {
          copyData.images = part.images.map(img => ({
            ...img,
            // Скидаємо isMain, щоб перше зображення стало головним
            isMain: false
          }));
          
          // Робимо перше зображення головним
          if (copyData.images.length > 0) {
            copyData.images[0].isMain = true;
          }
        } else {
          copyData.images = [];
        }
        
        // Видаляємо поля, які не повинні передаватися
        delete copyData._id;
        delete copyData.createdAt;
        delete copyData.updatedAt;
        
        const response = await fetch('/api/part-references', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(copyData),
        });

        if (response.ok) {
          return await response.json();
        } else {
          throw new Error('Failed to create copy');
        }
      };

      // Основний номер запчастини
      const mainPartNumber = part.partNumber;
      
      // Якщо основний номер ще не існує, створюємо копію з ним
      if (!existingPartNumbers.has(normalizePartNumber(mainPartNumber))) {
        await createCopy(mainPartNumber);
        showNotification(`Запчастину ${mainPartNumber} скопійовано успішно`, 'success');
      } else {
        showNotification(`Основний номер ${mainPartNumber} вже існує`, 'warning');
      }

      // Крос-номери
      if (crossNumbersArray.length > 0) {
        const skippedNumbers = [];
        
        for (const crossNumber of crossNumbersArray) {
          const normalizedCrossNumber = normalizePartNumber(crossNumber);
          
          // Перевіряємо чи крос-номер не існує як основний номер
          if (!existingPartNumbers.has(normalizedCrossNumber)) {
            try {
              await createCopy(crossNumber);
              await new Promise(resolve => setTimeout(resolve, 100));
            } catch (error) {
              console.error(`Error copying cross number ${crossNumber}:`, error);
            }
          } else {
            // Номер вже існує як основний - пропускаємо
            skippedNumbers.push(crossNumber);
          }
        }
        
        if (skippedNumbers.length > 0) {
          showNotification(`Пропущено існуючі номери: ${skippedNumbers.join(', ')}`, 'warning');
        }
      }
      
      // Перезавантажуємо дані
      await fetchPartReferences();
      
    } catch (error) {
      console.error('Помилка копіювання запчастини:', error);
      showNotification('Помилка копіювання запчастини', 'error');
    } finally {
      setCopying(null);
    }
  };

  // Copies cell text to clipboard and shows a notification
  const handleCopyCellText = useCallback(async (text: string) => {
    if (!text) return;
    await copyCellText(text);
    showNotification('Скопійовано в буфер обміну', 'success');
  }, [showNotification]);

  // Функція рендерингу комірки
  const renderCell = useCallback((part: PartReference | null, column: { field: string; label: string; minWidth: number }, colIndex: number, index: number) => {
    if (!part) {
      return <Skeleton animation="wave" />;
    }

    switch (column.field) {
      case 'select':
        return (
          <Checkbox
            checked={selectedPartIds.has(part._id)}
            onChange={() => handleSelectPart(part._id)}
            size="small"
            sx={{ padding: '4px' }}
          />
        );

      case 'partNumber':
        return <PartNumberPreview key={part?._id ?? part?.partNumber} partNumber={part?.partNumber || ''} onCopy={handleCopyCellText} />;

      case 'crossNumbers':
        // Нормалізуємо crossNumbers для відображення
        let crossNumbersDisplay = '-';
        if (part?.crossNumbers) {
          if (Array.isArray(part.crossNumbers)) {
            crossNumbersDisplay = part.crossNumbers.join('; ');
          } else if (typeof part.crossNumbers === 'string') {
            crossNumbersDisplay = part.crossNumbers;
          }
        }
        
        return (
          <Tooltip 
            title={crossNumbersDisplay}
            placement="top"
            arrow
            enterDelay={300}
          >
            <Typography
              variant="body2"
              onClick={() => handleCopyCellText(crossNumbersDisplay === '-' ? '' : crossNumbersDisplay)}
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block'
              }}
            >
              {crossNumbersDisplay}
            </Typography>
          </Tooltip>
        );

      case 'nameUA':
        return (
          <Tooltip 
            title={part?.nameUA || '-'}
            placement="top"
            arrow
            enterDelay={300}
          >
            <Typography
              variant="body2"
              onClick={() => handleCopyCellText(part?.nameUA ?? '')}
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block'
              }}
            >
              {part?.nameUA || '-'}
            </Typography>
          </Tooltip>
        );

      case 'group':
        return (
          <Tooltip 
            title={part?.group || '-'}
            placement="top"
            arrow
            enterDelay={300}
          >
            <Typography
              variant="body2"
              onClick={() => handleCopyCellText(part?.group ?? '')}
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block'
              }}
            >
              {part?.group || '-'}
            </Typography>
          </Tooltip>
        );

      case 'category':
        return (
          <Tooltip 
            title={part?.category || '-'}
            placement="top"
            arrow
            enterDelay={300}
          >
            <Typography
              variant="body2"
              onClick={() => handleCopyCellText(part?.category ?? '')}
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block'
              }}
            >
              {part?.category || '-'}
            </Typography>
          </Tooltip>
        );

      case 'component':
        return (
          <Tooltip
            title={part?.component || '-'}
            placement="top"
            arrow
            enterDelay={300}
          >
            <Typography
              variant="body2"
              onClick={() => handleCopyCellText(part?.component ?? '')}
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block'
              }}
            >
              {part?.component || '-'}
            </Typography>
          </Tooltip>
        );

      case 'brandModel':
        return (
          <Tooltip 
            title={
              <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                {part?.brandModel || '-'}
              </Typography>
            }
            placement="top"
            arrow
            enterDelay={300}
            leaveDelay={100}
          >
            <Typography
              variant="body2"
              onClick={() => handleCopyCellText(part?.brandModel ?? '')}
              sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block'
              }}
            >
              {part?.brandModel || '-'}
            </Typography>
          </Tooltip>
        );

      case 'actions':
        return (
          <ContextMenu
            actions={[
              {
                id: 'view',
                label: 'Переглянути',
                icon: <VisibilityIcon />,
                onClick: () => handleView(part!),
                color: 'primary'
              },
              {
                id: 'edit',
                label: 'Редагувати',
                icon: <EditIcon />,
                onClick: () => handleEdit(part!),
                color: 'info'
              },
              {
                id: 'create-from',
                label: 'Створити на основі',
                icon: <AddIcon />,
                onClick: () => handleCreateFromPart(part!),
                color: 'primary'
              },
              {
                id: 'copy',
                label: copying === part?._id ? 'Копіювання...' : 'Копіювати',
                icon: copying === part?._id ? null : <CopyIcon />,
                onClick: () => handleCopy(part!),
                loading: copying === part?._id,
                disabled: copying === part?._id,
                color: 'success'
              },
              {
                id: 'delete',
                label: deleting === part?._id ? 'Видалення...' : 'Видалити',
                icon: deleting === part?._id ? null : <DeleteIcon />,
                onClick: () => handleDelete(part!._id),
                loading: deleting === part?._id,
                disabled: deleting === part?._id,
                color: 'error',
                danger: true,
                divider: true
              }
            ]}
            menuId={`row-menu-${part?._id}`}
            tooltip=""
          />
        );

      default:
        return null;
    }
  }, [copying, deleting, handleView, handleEdit, handleCopy, handleCreateFromPart, handleDelete, selectedPartIds, handleSelectPart, handleCopyCellText]);

  // Функція для обробки кліку на рядок
  const handleRowClick = useCallback((part: PartReference) => {
    // Можна додати логіку для обробки кліку на рядок
  }, []);

  // Адаптери для CatalogDataTable (він працює з типом Part з /catalog)
  const emptyCatalogFilters = useMemo(() => ({}) as Filters, []);

  const renderCatalogCell = useCallback((
    part: Part | null,
    column: CatalogColumn,
    colIndex: number,
    index: number
  ) => renderCell(part as unknown as PartReference | null, column, colIndex, index), [renderCell]);

  const handleCatalogRowClick = useCallback((part: Part) => {
    handleRowClick(part as unknown as PartReference);
  }, [handleRowClick]);

  // Колонки та рендер комірок для діалогу звіту (ReportDialog)
  const reportColumns = useMemo<CatalogColumn[]>(() => [
    { field: 'createdAt', label: 'Дата', minWidth: 150 },
    { field: 'partNumber', label: 'Номер', minWidth: 130 },
    { field: 'name', label: 'Назва', minWidth: 220 },
    { field: 'component', label: 'Запчастина', minWidth: 150 },
    { field: 'createdByName', label: 'Хто вніс', minWidth: 120 },
    { field: 'creationType', label: 'Тип', minWidth: 90 },
  ], []);

  const renderReportCell = useCallback((
    item: ReportItem | null,
    column: CatalogColumn,
  ) => {
    if (!item) return <Skeleton animation="wave" />;

    switch (column.field) {
      case 'createdAt':
        return (
          <Typography variant="body2">
            {item.createdAt ? new Date(item.createdAt).toLocaleString('uk-UA') : '-'}
          </Typography>
        );
      case 'partNumber':
        return (
          <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
            {item.partNumber}
          </Typography>
        );
      case 'name':
        return <Typography variant="body2">{item.nameUA || item.nameRU || '-'}</Typography>;
      case 'component':
        return <Typography variant="body2">{item.component || '-'}</Typography>;
      case 'createdByName':
        return <Typography variant="body2">{item.createdByName || 'Невідомо'}</Typography>;
      case 'creationType':
        return item.isCopy ? (
          <Typography variant="body2" color="warning.main">Копія</Typography>
        ) : (
          <Typography variant="body2" color="success.main">Внесено</Typography>
        );
      default:
        return null;
    }
  }, []);

  // Обробник відповіді report API — зберігаємо розбивку за типами для зведення
  const handleReportData = useCallback((data: Record<string, any>) => {
    const entered = data.enteredCount || 0;
    const copy = data.copyCount || 0;
    setReportTypeCounts(prev =>
      prev && prev.entered === entered && prev.copy === copy ? prev : { entered, copy }
    );
  }, []);

  // Підпис опції «Хто вніс»: цифри в порядку колонки «Тип» — внесено/копій
  const formatReportUserLabel = useCallback((user: ReportUserData) => {
    return `${user.userName} (${user.enteredCount ?? 0}/${user.copyCount ?? 0})`;
  }, []);

  // Кольори в опціях «Хто вніс» відповідають колонці «Тип»: внесено — зелений, копія — жовтий
  const renderReportUserOption = useCallback((user: ReportUserData) => (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <Typography component="span" variant="body2">{user.userName}</Typography>
      <Typography component="span" variant="body2" sx={{ color: 'success.main' }}>
        {user.enteredCount ?? 0}
      </Typography>
      <Typography component="span" variant="body2">/</Typography>
      <Typography component="span" variant="body2" sx={{ color: 'warning.main' }}>
        {user.copyCount ?? 0}
      </Typography>
    </Box>
  ), []);

  const fetchPartNames = async () => {
    try {
      const response = await fetch('/api/part-names', { cache: 'no-store' });
      const data = await response.json();
      setPartNames(data.names || []);
    } catch (error) {
      console.error('Error fetching part names:', error);
    }
  };

  const fetchPartNamesDirectory = async () => {
    try {
      const response = await fetch('/api/part-names', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setPartNames(data.names || []);
    } catch (error) {
      console.error('Error fetching part names directory:', error);
    }
  };

  // Завантаження марок та моделей
  const fetchBrandModels = async () => {
    try {
      // Використовуємо правильний API для отримання всіх марок та моделей
      const response = await fetch('/api/brand-models');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      // Отримуємо всі назви моделей з brand-models API
      const models = data.brandModels?.map((item: any) => item.name).filter(Boolean) as string[];
      setBrandModels(models.sort());
    } catch (error) {
      console.error('Error fetching brand models:', error);
      // Встановлюємо порожній масив при помилці
      setBrandModels([]);
    }
  };

  // Завантаження років
  const fetchYears = async () => {
    try {
      // Використовуємо правильний API для отримання всіх років
      const response = await fetch('/api/years');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      // Отримуємо всі назви років з years API
      const years = data.years?.map((item: any) => item.name).filter(Boolean) as string[];
      setYears(years.sort());
    } catch (error) {
      console.error('Error fetching years:', error);
      // Встановлюємо порожній масив при помилці
      setYears([]);
    }
  };

  // Завантаження розділів сайту
  const fetchSiteSections = async () => {
    try {
      // Використовуємо правильний site-sections API
      const response = await fetch('/api/site-sections');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      const sectionNames = data.siteSections?.map((section: any) => section.name) || [];
      setSiteSections(sectionNames);
    } catch (error) {
      console.error('Error fetching site sections:', error);
      // Встановлюємо порожній масив при помилці
      setSiteSections([]);
    }
  };

  // Завантаження груп
  // Дедуплікація назв з урахуванням регістру та зайвих пробілів
  const dedupeNames = (names: Array<string | undefined | null>): string[] => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of names) {
      const name = (raw ?? '').replace(/\s+/g, ' ').trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        result.push(name);
      }
    }
    return result;
  };

  const fetchGroups = async () => {
    try {
      const response = await fetch('/api/groups');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      // Сортуємо за sequenceNumber - порядок як на сторінці /admin/groups
      const sortedGroups = ((data.groups ?? []) as Array<{ nameUA?: string; sequenceNumber?: number }>)
        .slice()
        .sort((a, b) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0));
      const groupNames = dedupeNames(sortedGroups.map(group => group.nameUA));
      setGroups(groupNames);
    } catch (error) {
      console.error('Error fetching groups:', error);
      // Встановлюємо порожній масив при помилці
      setGroups([]);
    }
  };

  // Завантаження підгруп
  const fetchSubgroups = async () => {
    try {
      const response = await fetch('/api/subgroups');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      const subgroupNames = dedupeNames(
        ((data.subgroups ?? []) as Array<{ nameUA?: string }>).map(subgroup => subgroup.nameUA)
      );
      setSubgroups(subgroupNames.sort());
    } catch (error) {
      console.error('Error fetching subgroups:', error);
      // Встановлюємо порожній масив при помилці
      setSubgroups([]);
    }
  };

  // Завантаження запчастин (деталей) для фільтра "Запчастина"
  const fetchComponents = async () => {
    try {
      const response = await fetch('/api/part-components');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setComponentDirectory(
        ((data.components ?? []) as Array<{ nameUA?: string; group?: string; subgroup?: string }>)
          .map(component => ({
            nameUA: component.nameUA,
            group: component.group,
            subgroup: component.subgroup
          }))
      );
    } catch (error) {
      console.error('Error fetching components:', error);
      setComponentDirectory([]);
    }
  };

  // Формування списку брендів з марки та моделі
  const generateBrandsFromBrandModels = () => {
    const brandSet = new Set<string>();
    
    brandModels.forEach(brandModel => {
      if (typeof brandModel !== 'string') return;
      // Розділяємо кожну марку/модель по крапці з комою
      const entries = brandModel.split('; ').filter(Boolean);
      entries.forEach(entry => {
        // Беремо тільки перше слово (бренд)
        const firstWord = entry.trim().split(' ')[0];
        if (firstWord && firstWord.length > 0) {
          brandSet.add(firstWord);
        }
      });
    });
    
    const uniqueBrands = Array.from(brandSet).sort();
    setAvailableBrands(uniqueBrands);
  };

  useEffect(() => {
    fetchPartReferences();
  }, [searchTerm, selectedCategory, selectedBrand, selectedSubgroup, selectedComponent]);

  // Оновлення даних при поверненні на вкладку (наприклад, після перейменування підгрупи в іншій вкладці)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Тихе оновлення: не показуємо спінер, якщо дані вже на екрані
        fetchPartReferences(0, false, dataLoadedRef.current);
        fetchSubgroups();
        fetchGroups();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [searchTerm, selectedCategory, selectedBrand, selectedSubgroup, selectedComponent]);

  // Завантаження даних для фільтрів при першому рендері
  useEffect(() => {
    fetchPartNamesDirectory();
    fetchBrandModels();
    fetchYears();
    fetchSiteSections();
    fetchGroups();
    fetchSubgroups();
    fetchComponents();
  }, []);

  // Додатковий useEffect для початкового завантаження даних
  useEffect(() => {
    // Якщо дані ще не завантажені, завантажуємо їх
    if (partReferences.filter(p => p != null).length === 0 && !loading && !hasLoadedOnce) {
      fetchPartReferences();
    }
  }, [partReferences.filter(p => p != null).length, loading, hasLoadedOnce]);

  // Оновлюємо список назв запчастин при поверненні фокусу на вкладку
  // (назви могли бути додані/змінені на сторінці /admin/part-names в іншій вкладці)
  useEffect(() => {
    const refreshPartNames = () => {
      if (open) {
        fetchPartNamesDirectory();
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshPartNames();
      }
    };
    window.addEventListener('focus', refreshPartNames);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', refreshPartNames);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open]);

  // Робимо функції глобальними для доступу з хедера
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
      (window as any).handleImportClick = () => {
        document.getElementById('import-file-parts')?.click();
      };
      (window as any).handleFetchMissingNumbers = handleFetchMissingNumbers;
    }

    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).handleExport;
        delete (window as any).handleImportClick;
        delete (window as any).handleFetchMissingNumbers;
      }
    };
  }, []);

  // Генеруємо бренди після завантаження марки та моделі
  useEffect(() => {
    if (brandModels.length > 0) {
      generateBrandsFromBrandModels();
    }
  }, [brandModels]);

  // Обробка збереження
  const handleSave = async (options?: { andCopy?: boolean }) => {
    const andCopy = options?.andCopy === true;
    setSaving(true);
    try {
      // Перевіряємо тільки наявність номера запчастини
      if (!formData.partNumber.trim()) {
        showNotification('Номер запчастини є обов\'язковим полем', 'error');
        return;
      }

      // Перевіряємо наявність поля component (Запчастина)
      if (!formData.component || String(formData.component).trim() === '') {
        showNotification('Оберіть найменування з довідника: поле «Запчастина» є обов\'язковим', 'error');
        return;
      }

      // Якщо жива перевірка вже виявила дублікат - не відправляємо запит
      if (partNumberCheck.status === 'exists') {
        showNotification(partNumberCheck.message, 'error');
        return;
      }

      // Перевіряємо унікальність номера запчастини проти всіх існуючих номерів
      const normalizedPartNumber = normalizePartNumber(formData.partNumber);
      
      // Отримуємо всі існуючі номери (основні + крос-номери) для повної перевірки
      // При редагуванні виключаємо поточну запчастину та її крос-номери,
      // щоб не блокувати збереження через перетин номерів у пов'язаних записах
      const allExistingNumbers = new Set<string>();
      partReferences
        .filter(p => p != null && p._id !== editingPart?._id)
        .forEach(p => {
          // Додаємо основний номер (нормалізований)
          allExistingNumbers.add(normalizePartNumber(p.partNumber));
          // Додаємо всі крос-номери (нормалізовані) - тільки при додаванні нової запчастини
          if (!editingPart && p.crossNumbers) {
          let crossNumbersToCheck: string[] = [];
          if (Array.isArray(p.crossNumbers)) {
            crossNumbersToCheck = p.crossNumbers;
          } else if (typeof (p.crossNumbers as any) === 'string') {
            crossNumbersToCheck = (p.crossNumbers as string).split(',').map(n => n.trim()).filter(n => n);
          }
          crossNumbersToCheck.forEach(cn => {
            allExistingNumbers.add(normalizePartNumber(cn));
          });
        }
      });
      
      // Перевіряємо чи новий номер існує (як основний або в крос-номерах)
      // Але ігноруємо, якщо це та сама запчастина, яку ми редагуємо
      const existingMain = partReferences.filter(p => p != null).find(p => 
        normalizePartNumber(p.partNumber) === normalizedPartNumber && p._id !== editingPart?._id
      );
      
      if (allExistingNumbers.has(normalizedPartNumber)) {
        // Якщо це редагування і номер належить поточній запчастині - дозволяємо
        if (editingPart && normalizePartNumber(editingPart.partNumber) === normalizedPartNumber) {
          // Це редагування тієї ж запчастини з тим самим номером - дозволено
        } else {
          // Знаходимо, де саме існує цей номер
          let existingLocation = '';
          if (existingMain) {
            existingLocation = `як основний номер (${existingMain.partNumber})`;
          } else {
            // Шукаємо в крос-номерах
            for (const p of partReferences) {
              if (p._id !== editingPart?._id && p.crossNumbers) {
                let crossNumbersToSearch: string[] = [];
                if (Array.isArray(p.crossNumbers)) {
                  crossNumbersToSearch = p.crossNumbers;
                } else if (typeof (p.crossNumbers as any) === 'string') {
                  crossNumbersToSearch = (p.crossNumbers as string).split(',').map(n => n.trim()).filter(n => n);
                }
                const foundInCross = crossNumbersToSearch.find(cn => normalizePartNumber(cn) === normalizedPartNumber);
                if (foundInCross) {
                  existingLocation = `в крос-номерах запчастини ${p.partNumber}`;
                  break;
                }
              }
            }
          }
          
          showNotification(`Номер запчастини "${formData.partNumber}" вже існує ${existingLocation}`, 'error');
          return;
        }
      }

      const url = editingPart ? `/api/part-references/${editingPart._id}` : '/api/part-references';
      const method = editingPart ? 'PUT' : 'POST';
      
      // Валідація brandModel - перевіряємо, чи всі значення є в списку brandModels
      if (formData.brandModel && brandModels.length > 0) {
        const selectedBrandModels = formData.brandModel.split('; ').filter(Boolean);
        const missingBrandModels = selectedBrandModels.filter(bm => !brandModels.includes(bm));
        
        if (missingBrandModels.length > 0) {
          showNotification(`Відсутні в списку марки/моделі: ${missingBrandModels.join(', ')}. Натисніть "Оновити списки" або додайте їх в розділ "Марки та Моделі".`, 'warning');
          // Не блокуємо збереження - користувач може продовжити
        }
      }
      
      // Валідація year - перевіряємо, чи всі значення є в списку years
      if (formData.year && years.length > 0) {
        const selectedYears = formData.year.split('; ').filter(Boolean);
        const missingYears = selectedYears.filter(y => !years.includes(y));
        
        if (missingYears.length > 0) {
          showNotification(`Відсутні в списку роки: ${missingYears.join(', ')}. Натисніть "Оновити списки" або додайте їх в розділ "Роки випуску".`, 'warning');
          // Не блокуємо збереження - користувач може продовжити
        }
      }
      
      // Очищаємо крос-номери від зайвих ком в кінці
      const cleanCrossNumbers = formData.crossNumbers.filter(num => num.trim() !== '');
      
      // Обробляємо brandModel та year як рядки з розділенням через '; '
      const brandModelString = formData.brandModel;
      const yearString = formData.year;
      
      // Обробляємо siteSection - гарантуємо наявність "Всі запчастини/{group}"
      let siteSectionValue = formData.siteSection;
      if (!siteSectionValue && brandModelString) {
        // Якщо siteSection порожнє, використовуємо brandModel
        siteSectionValue = brandModelString;
      }
      
      // Додаємо розділ "Всі запчастини/{group}" на початку
      if (formData.group) {
        const allPartsSection = `Всі запчастини/${formData.group}`;
        // Додаємо на початку, якщо ще не існує
        if (!siteSectionValue.includes(allPartsSection)) {
          siteSectionValue = siteSectionValue ? `${allPartsSection}; ${siteSectionValue}` : allPartsSection;
        }
      }
      
      // Оновлюємо HTML опис, якщо siteSection змінився
      let descriptionHTMLUAValue = formData.descriptionHTMLUA;
      if (siteSectionValue !== formData.siteSection) {
        descriptionHTMLUAValue = updateHTMLDescription('siteSection', siteSectionValue, 'UA');
      }
      
      const dataToSave = {
        ...formData,
        crossNumbers: cleanCrossNumbers,
        brandModel: brandModelString,
        year: yearString,
        siteSection: siteSectionValue,
        descriptionHTMLUA: descriptionHTMLUAValue,
        compatibleCars: compatibleCars.length > 0 
          ? compatibleCars.map(car => {
              const parts = [car.year, car.make, car.model];
              if (car.trim) parts.push(car.trim);
              if (car.engine) parts.push(car.engine);
              return parts.join('|'); // Використовуємо | як роздільник
            }).join('\n')
          : ''
      };
      
      // Saving data with compatibleCars logging removed
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dataToSave)
      });

      if (response.ok) {
        const responseData = await response.json();
        // API response logging removed

        // Якщо це редагування і є пов'язані запчастини, оновлюємо їх
        if (editingPart && linkedParts.length > 1) {
          const originalCrossNumbers: string[] = [];
          if (editingPart.crossNumbers) {
            if (Array.isArray(editingPart.crossNumbers)) {
              originalCrossNumbers.push(...editingPart.crossNumbers.map(n => n.trim()).filter(n => n));
            } else if (typeof (editingPart.crossNumbers as any) === 'string') {
              originalCrossNumbers.push(...(editingPart.crossNumbers as string).split(',').map(n => n.trim()).filter(n => n));
            }
          }

          await updateLinkedParts(dataToSave, originalCrossNumbers);
          showNotification(`Дані збережено успішно. Оновлено ${linkedParts.length} запчастин`, 'success');
        } else {
          showNotification('Дані збережено успішно', 'success');
        }

        setOpen(false);
        setEditingPart(null);
        setLinkedParts([]);
        formSnapshotRef.current = null;
        resetForm();
        // Перезавантажуємо дані з урахуванням поточних фільтрів
        fetchPartReferences();

        // Якщо потрібно — одразу копіюємо щойно збережену запчастину
        // (та сама логіка, що й дія "Копіювати" в розширеному меню рядка)
        if (andCopy && responseData?._id) {
          await handleCopy(responseData as PartReference, [responseData as PartReference]);
        }
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to save');
      }
    } catch (error) {
      console.error('Error saving part reference:', error);
      const errorMessage = error instanceof Error ? error.message : 'Помилка збереження';
      showNotification(errorMessage, 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    
    setDeleting(deleteId);
    try {
      const response = await fetch(`/api/part-references/${deleteId}`, { method: 'DELETE' });
      
      if (response.ok) {
        showNotification('Запис видалено успішно', 'success');
        // Перезавантажуємо дані з урахуванням поточних фільтрів
        fetchPartReferences();
      } else {
        throw new Error('Failed to delete');
      }
    } catch (error) {
      console.error('Error deleting part reference:', error);
      showNotification('Помилка видалення', 'error');
    } finally {
      setDeleteDialog(false);
      setDeleteId(null);
      setDeleting(null);
    }
  };

  // Скидання форми
  const resetForm = (): typeof formData => {
    const emptyFormData: typeof formData = {
      partNumber: '',
      crossNumbers: [] as string[],
      crossNumbersString: '',
      nameUA: '',
      alternativeNameUA: '',
      nameRU: '',
      alternativeNameRU: '',
      partNameId: '',
      groupId: '',
      subgroupId: '',
      componentId: '',
      category: '',
      group: '',
      component: '',
      descriptionHTMLUA: '',
      descriptionHTMLRU: '',
      brandModel: '',
      year: '',
      brand: '',
      siteSection: '',
      brandSection: '',
      mountingSide: '',
      engineCode: '',
      transmissionCode: '',
      compatibleCars: '',
      additionalInfoUA: '',
      additionalInfoRU: '',
      images: []
    };
    setFormData(emptyFormData);
    // Очищаємо також стани вводу
    setBrandInputValue('');
    setCompatibleCars([]);
    setEditingCompatibleCar(null);
    return emptyFormData;
  };

  // Функції для роботи з сумісними автомобілями
  const [editingCompatibleCar, setEditingCompatibleCar] = useState<CompatibleCar | null>(null);

  // Інтелектуальне розпізнавання розділів на основі сумісних автомобілів
  const detectSiteSections = useCallback((cars: CompatibleCar[]) => {
    if (!cars || cars.length === 0) return { brandModels: [], years: [], siteSections: [] };

    // Список модифікаторів, які потрібно ігнорувати
    const modelModifiers = ['Quattro', 'S', 'RS', 'Sport', 'Line', 'Edition', 'Ultra', 'e-tron', 'TFSI', 'TDI', 'FSI'];
    
    // Функція для очищення моделі від модифікаторів
    const cleanModel = (model: string) => {
      return model
        .replace(new RegExp(`\\b(${modelModifiers.join('|')})\\b`, 'gi'), '') // Видаляємо модифікатори
        .replace(/\s+/g, ' ') // Замінюємо множинні пробіли на один
        .trim();
    };

    // Збираємо унікальні марки та моделі
    const brandModelSet = new Set<string>();
    const yearSet = new Set<string>();
    const siteSectionMatches = new Set<string>();

    cars.forEach(car => {
      if (car.make && car.model) {
        const cleanCarModel = cleanModel(car.model);
        if (cleanCarModel) { // Додаємо тільки якщо після очищення щось залишилось
          const brandModel = `${car.make} ${cleanCarModel}`;
          brandModelSet.add(brandModel);
        }
        
        if (car.year) {
          yearSet.add(car.year);
          
          // Шукаємо відповідні розділи сайту
          const matchingSections = siteSections.filter(section => {
            const sectionLower = section.toLowerCase();
            const carMakeLower = car.make.toLowerCase();
            const cleanCarModelLower = cleanModel(car.model).toLowerCase();
            const carYear = car.year;
            
            // Перевіряємо чи розділ містить марку та очищену модель (підтримуємо обидва формати)
            const hasMakeAndModel = 
              (sectionLower.includes(carMakeLower) && sectionLower.includes(cleanCarModelLower)) ||
              (sectionLower.includes(`${carMakeLower}/${cleanCarModelLower}`)) || // для формату Audi/A4
              (sectionLower.includes(`${carMakeLower} ${cleanCarModelLower}`));   // для формату Audi A4
            
            if (!hasMakeAndModel) {
              return false;
            }
            
            // Перевіряємо чи рік автомобіля входить в діапазон розділу
            const yearRangeMatch = section.match(/(\d{4})-(\d{4})/);
            if (yearRangeMatch) {
              const startYear = parseInt(yearRangeMatch[1]);
              const endYear = parseInt(yearRangeMatch[2]);
              const carYearNum = parseInt(carYear);
              return carYearNum >= startYear && carYearNum <= endYear;
            }
            
            // Якщо є конкретний рік в розділі
            const singleYearMatch = section.match(/\b(\d{4})\b/);
            if (singleYearMatch) {
              return singleYearMatch[1] === carYear;
            }
            
            return false;
          });
          
          matchingSections.forEach(section => siteSectionMatches.add(section));
        }
      }
    });

    return {
      brandModels: Array.from(brandModelSet),
      years: Array.from(yearSet).sort((a, b) => parseInt(b) - parseInt(a)), // Сортуємо роки за спаданням
      siteSections: Array.from(siteSectionMatches)
    };
  }, [siteSections]);

  // Автоматичне заповнення розділів на основі сумісних автомобілів
  const autoFillSiteSections = useCallback(() => {
    const detected = detectSiteSections(compatibleCars);
    
    // Оновлюємо "Марка та модель"
    const brandModelValue = detected.brandModels.join('; ');
    const updatedBrandModelDescription = updateHTMLDescription('brandModel', brandModelValue, 'UA');
    
    // Оновлюємо "Рік"
    const yearValue = detected.years.join('; ');
    const updatedYearDescription = updateHTMLDescription('year', yearValue, 'UA');
    
    // Оновлюємо "Розділи сайту"
    let siteSectionValue = detected.siteSections.join('; ');
    
    // Додаємо розділ "Всі запчастини/{group}" на початку
    if (formData.group) {
      const allPartsSection = `Всі запчастини/${formData.group}`;
      // Додаємо на початку, якщо ще не існує
      if (!siteSectionValue.includes(allPartsSection)) {
        siteSectionValue = siteSectionValue ? `${allPartsSection}; ${siteSectionValue}` : allPartsSection;
      }
    }
    
    const updatedSiteSectionDescription = updateHTMLDescription('siteSection', siteSectionValue, 'UA');
    
    setFormData(prev => ({
      ...prev,
      brandModel: brandModelValue,
      year: yearValue,
      siteSection: siteSectionValue,
      descriptionHTMLUA: updatedBrandModelDescription || updatedYearDescription || updatedSiteSectionDescription || prev.descriptionHTMLUA
    }));
  }, [compatibleCars, detectSiteSections, formData.group]);

  // Функція для перекладу типів двигунів
  const translateEngineType = (engineType: string, language: 'UA' | 'RU') => {
    const translations = {
      UA: {
        'Diesel': 'Дизель',
        'Electric/Gas': 'Електричний/Бензин',
        'Flex': 'Бензин/Етанол',
        'Gas': 'Бензин',
        'Electric': 'Електричний',
        'FULL HYBRID EV-GAS (FHEV)': 'FHEV',
        'PLUG-IN HYBRID EV-GAS (PH': 'PHEV',
        'MILD HYBRID EV-GAS (MHEV)': 'MHEV'
      },
      RU: {
        'Diesel': 'Дизель',
        'Electric/Gas': 'Электрический/Бензин',
        'Flex': 'Бензин/Этанол',
        'Gas': 'Бензин',
        'Electric': 'Электрический',
        'FULL HYBRID EV-GAS (FHEV)': 'FHEV',
        'PLUG-IN HYBRID EV-GAS (PH': 'PHEV',
        'MILD HYBRID EV-GAS (MHEV)': 'MHEV'
      }
    };

    const langTranslations = translations[language];
    
    // Розбиваємо двигун на частини (якщо є кілька через кому)
    const engines = engineType.split(',').map(e => e.trim());
    const translatedEngines = engines.map(engine => {
      // Шукаємо точний збіг
      if ((langTranslations as Record<string, string>)[engine]) {
        return (langTranslations as Record<string, string>)[engine];
      }
      
      // Шукаємо частковий збіг (для складних типів)
      for (const [key, value] of Object.entries(langTranslations)) {
        if (engine.includes(key)) {
          return engine.replace(key, value);
        }
      }
      
      // Повертаємо оригінал якщо не знайдено переклад
      return engine;
    });
    
    return translatedEngines.join(', ');
  };

  // Функція для парсингу сумісних автомобілів з поля compatibleCars (зберігає всі комплектації)
  const parseCompatibleCarsFromString = (compatibleCarsString: string): CompatibleCar[] => {
    if (!compatibleCarsString) return [];

    const cars: CompatibleCar[] = [];
    const lines = compatibleCarsString.trim().split('\n').filter(line => line.trim());

    lines.forEach((line, index) => {
      const values = line.split('|').map(v => v.trim());
      if (values.length >= 3) {
        const car: CompatibleCar = {
          id: (Date.now() + index).toString(),
          year: values[0] || '',
          make: values[1] || '',
          model: values[2] || '',
          trim: values[3] || '',
          engine: values[4] || ''
        };

        // Пропускаємо порожні рядки
        if (car.year && car.make && car.model) {
          cars.push(car);
        }
      }
    });

    return cars;
  };

  // Функція для парсингу сумісних автомобілів з HTML таблиці
  const parseCompatibleCarsFromHTML = (html: string): CompatibleCar[] => {
    if (!html) return [];

    const cars: CompatibleCar[] = [];

    // Створюємо DOM елемент для парсингу HTML
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // Знаходимо всі рядки таблиці
    const rows = doc.querySelectorAll('table tbody tr');

    rows.forEach((row, index) => {
      const cells = row.querySelectorAll('td');
      if (cells.length >= 4) { // Мінімум 4 клітинки (Рік, Марка, Модель, Двигун)
        const car: CompatibleCar = {
          id: (Date.now() + index).toString(),
          year: cells[0]?.textContent?.trim() || '',
          make: cells[1]?.textContent?.trim() || '',
          model: cells[2]?.textContent?.trim() || '',
          trim: cells.length > 4 ? cells[3]?.textContent?.trim() || '' : '', // Якщо 5 колонок
          engine: cells.length > 4 ? cells[4]?.textContent?.trim() || '' : (cells[3]?.textContent?.trim() || '') // Якщо 5 колонок
        };

        // Пропускаємо порожні рядки
        if (car.year && car.make && car.model) {
          cars.push(car);
        }
      }
    });

    // Дедуплікація на основі Рік+Марка+Модель+Двигун (без комплектації)
    const uniqueCarsMap = new Map<string, CompatibleCar>();
    cars.forEach(car => {
      const key = `${car.year}|${car.make}|${car.model}|${car.engine}`;
      if (!uniqueCarsMap.has(key)) {
        uniqueCarsMap.set(key, car);
      }
    });

    return Array.from(uniqueCarsMap.values());
  };

  // Функція для генерації HTML таблиці сумісних автомобілів
  const generateCompatibleCarsTable = (cars: CompatibleCar[], language: 'UA' | 'RU', includeTrim: boolean = false) => {
    if (!cars || cars.length === 0) return '';

    const headers = includeTrim
      ? (language === 'UA'
        ? ['Рік', 'Марка', 'Модель', 'Комплектація', 'Двигун']
        : ['Год', 'Марка', 'Модель', 'Комплектация', 'Двигатель'])
      : (language === 'UA'
        ? ['Рік', 'Марка', 'Модель', 'Двигун']
        : ['Год', 'Марка', 'Модель', 'Двигатель']);

    // Дедуплікація автомобілів на основі Рік+Марка+Модель+Двигун (без комплектації)
    // Це потрібно, оскільки комплектація не потрапляє в HTML описи
    const uniqueCarsMap = new Map<string, CompatibleCar>();
    cars.forEach(car => {
      const key = `${car.year}|${car.make}|${car.model}|${car.engine}`;
      // Зберігаємо перший знайдений запис
      if (!uniqueCarsMap.has(key)) {
        uniqueCarsMap.set(key, car);
      }
    });
    const uniqueCars = Array.from(uniqueCarsMap.values());

    // Сортуємо автомобілі за маркою, роком (за спаданням), моделлю
    const sortedCars = [...uniqueCars].sort((a, b) => {
      const makeA = a.make.toLowerCase();
      const makeB = b.make.toLowerCase();
      if (makeA !== makeB) return makeA.localeCompare(makeB); // Спочатку марка

      const yearA = parseInt(a.year) || 0;
      const yearB = parseInt(b.year) || 0;
      if (yearA !== yearB) return yearB - yearA; // Потім рік за спаданням

      const modelA = a.model.toLowerCase();
      const modelB = b.model.toLowerCase();
      return modelA.localeCompare(modelB); // В кінці модель
    });

    // Генеруємо HTML таблицю
    let tableHTML = `<table>\n<thead>\n<tr>`;
    headers.forEach(header => {
      tableHTML += `<th scope='col'>${header}</th>`;
    });
    tableHTML += `</tr>\n</thead>\n<tbody>\n`;

    sortedCars.forEach(car => {
      const translatedEngine = translateEngineType(car.engine, language);
      tableHTML += `<tr>`;
      tableHTML += `<td>${car.year}</td>`;
      tableHTML += `<td>${car.make}</td>`;
      tableHTML += `<td>${car.model}</td>`;
      if (includeTrim) {
        tableHTML += `<td>${car.trim || '-'}</td>`;
      }
      tableHTML += `<td>${translatedEngine}</td>`;
      tableHTML += `</tr>\n`;
    });

    tableHTML += `</tbody>\n</table>`;
    return tableHTML;
  };

  // Автоматичне оновлення HTML описів при зміні сумісних автомобілів
  const updateHTMLDescriptions = useCallback(() => {
    if (compatibleCars.length > 0) {
      // Генеруємо таблиці без колонки комплектації для нових записів
      const tableUA = generateCompatibleCarsTable(compatibleCars, 'UA', false);
      const tableRU = generateCompatibleCarsTable(compatibleCars, 'RU', false);
      
      setFormData(prev => ({
        ...prev,
        descriptionHTMLUA: tableUA,
        descriptionHTMLRU: tableRU
      }));
    } else {
      // Очищуємо таблиці коли немає автомобілів
      setFormData(prev => ({
        ...prev,
        descriptionHTMLUA: '',
        descriptionHTMLRU: ''
      }));
    }
  }, [compatibleCars]);

  // Автоматично заповнюємо розділи при зміні сумісних автомобілів
  useEffect(() => {
    if (compatibleCars.length > 0) {
      autoFillSiteSections();
    } else if (compatibleCars.length === 0) {
      // Очищуємо розділи коли немає автомобілів
      setFormData(prev => ({
        ...prev,
        brandModel: '',
        year: '',
        siteSection: ''
      }));
    }
  }, [compatibleCars, autoFillSiteSections]); // Змінено з compatibleCars.length на compatibleCars

  // Автоматично оновлюємо HTML таблиці при зміні сумісних автомобілів
  useEffect(() => {
    updateHTMLDescriptions();
  }, [updateHTMLDescriptions]);

  const handleEditCompatibleCar = (carToEdit: CompatibleCar) => {
    setEditingCompatibleCar(carToEdit);
    setCompatibleCarsModalOpen(true);
  };

  const handleDeleteCompatibleCar = (carId: string) => {
    const updatedCars = compatibleCars.filter(car => car.id !== carId);
    setCompatibleCars(updatedCars);
    
    // Оновлюємо текстове поле
    const formattedCars = updatedCars.map(car => {
      const parts = [car.year, car.make, car.model];
      if (car.trim) parts.push(car.trim);
      if (car.engine) parts.push(car.engine);
      return parts.join('|'); // Використовуємо | як роздільник
    }).join('\n');
    
    setFormData({ ...formData, compatibleCars: formattedCars });
  };

  const handleClearAllCompatibleCars = () => {
    setCompatibleCars([]);
    setFormData({ ...formData, compatibleCars: '' });
    setEditingCompatibleCar(null);
  };

  const handleCompatibleCarsModalClose = () => {
    setCompatibleCarsModalOpen(false);
    setEditingCompatibleCar(null);
  };

  // Валідація номера запчастини (тільки цифри, латинські букви та дефіс)
  const validatePartNumber = (value: string) => {
    return /^[A-Za-z0-9-]*$/.test(value);
  };

  // Обробка номера запчастини
  const handlePartNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.toUpperCase();
    if (validatePartNumber(value)) {
      setFormData({ ...formData, partNumber: value });
    }
  };


  // Обробка крос-номерів
  const handleCrossNumbersChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.toUpperCase();
    
    // Спочатку видаляємо всі недопустимі символи (тільки латинські букви, цифри, дефіс, кома, пробіл)
    value = value.replace(/[^A-Z0-9\-, ]/g, '');
    
    // Замінюємо пробіли на коми з пробілом, але тільки якщо перед пробілом є валідний номер
    value = value.replace(/([A-Z0-9-]+)\s+/g, '$1, ');
    
    // Видаляємо зайві коми (більше однієї підряд)
    value = value.replace(/,+/g, ',');
    
    // Видаляємо коми в початку рядка
    value = value.replace(/^,+\s*/, '');
    
    // Перевіряємо кожен номер окремо
    const numbers = value.split(', ').map(num => num.trim());
    const validNumbers = numbers.filter(num => {
      if (num === '') return true; // Дозволяємо порожні номери (для останнього)
      return validatePartNumber(num);
    });
    
    // Оновлюємо і рядок для відображення, і масив для збереження
    const filteredNumbers = validNumbers.filter(num => num !== '');
    setFormData({ 
      ...formData, 
      crossNumbers: filteredNumbers,
      crossNumbersString: value
    });
  };

  // Очищення з автоматичним експортом
  const handleCleanup = () => {
    if (partReferences.filter(p => p != null).length === 0) {
      showNotification('База даних вже порожня', 'info');
      return;
    }

    setCleanupDialog(true);
  };

  const confirmCleanup = async () => {
    setCleaning(true);
    // Спочатку експортуємо дані
    handleExport();
    
    // Потім очищаємо базу
    setTimeout(async () => {
      try {
        const response = await fetch('/api/admin/cleanup-part-references', { method: 'POST' });
        const data = await response.json();
        
        if (response.ok) {
          showNotification(`База очищена. Експортовано ${data.exportedCount || partReferences.filter(p => p != null).length} запчастин`, 'success');
          // Перезавантажуємо дані з урахуванням поточних фільтрів
          fetchPartReferences();
        } else {
          showNotification(data.error || 'Помилка при очищенні бази', 'error');
        }
      } catch (error) {
        console.error('Error cleaning up part references:', error);
        showNotification('Помилка при очищенні бази', 'error');
      } finally {
        setCleaning(false);
      }
    }, 1000); // Затримка для завершення експорту
    
    setCleanupDialog(false);
  };

  // Автоматичне заповнення відсутніх даних
  const handleAutoFill = async () => {
    try {
      const response = await fetch('/api/part-references/auto-fill', { method: 'POST' });
      const data = await response.json();
      
      if (response.ok) {
        showNotification(`Автозаповнення завершено. Перевірено: ${data.totalChecked}, заповнено: ${data.filled}`, 'success');
        fetchPartReferences(); // Оновлюємо список
      } else {
        throw new Error(data.error || 'Failed to auto-fill');
      }
    } catch (error) {
      console.error('Error auto-filling part references:', error);
      showNotification('Помилка автозаповнення', 'error');
    }
  };

  // Функція для завантаження відсутніх номерів
  const handleFetchMissingNumbers = async () => {
    setLoadingMissingNumbers(true);
    setMissingNumbersDialog(true); // Відкриваємо діалог одразу для показу індикатора завантаження
    try {
      const response = await fetch('/api/part-references/missing-numbers');
      const data = await response.json();
      
      if (response.ok) {
        setMissingNumbers(data.missingNumbers || []);
        if (data.missingNumbers.length > 0) {
          showNotification(`Знайдено ${data.missingNumbers.length} відсутніх номерів запчастин`, 'info');
        } else {
          showNotification('Всі номери запчастин вже є в OE базі', 'success');
        }
      } else {
        throw new Error(data.error || 'Failed to fetch missing numbers');
      }
    } catch (error) {
      console.error('Error fetching missing numbers:', error);
      showNotification('Помилка завантаження відсутніх номерів запчастин', 'error');
    } finally {
      setLoadingMissingNumbers(false);
    }
  };

  // Експорт OE бази запчастин
  const handleExport = async () => {
    setExporting(true);
    try {
      // Отримуємо всі дані для експорту (без фільтрів)
      const response = await fetch('/api/part-references/export');
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch data for export');
      }
      
      const allParts = data.parts || [];
      
      const csvRows = [
        ['Номер на запчастині', 'Крос-номери', 'Назва UA', 'Альтернативна назва UA', 'Назва RU', 'Альтернативна назва RU', 'Група', 'Підгрупа', 'Бренд', 'Марка та модель', 'Рік', 'Розділи сайту', 'Код двигуна', 'Код коробки передач', 'Сторона встановлення', 'Опис HTML UA', 'Опис HTML RU', 'Додаткова інформація UA', 'Додаткова інформація RU', 'Запчастина', 'Каталожний номер', 'Сумісні автомобілі'],
        ...allParts.map((part: PartReference) => {
          // Нормалізуємо crossNumbers для експорту
          let crossNumbersExport = '';
          if (part.crossNumbers) {
            if (Array.isArray(part.crossNumbers)) {
              crossNumbersExport = part.crossNumbers.join('; ');
            } else if (typeof part.crossNumbers === 'string') {
              crossNumbersExport = part.crossNumbers;
            }
          }
          
          return [
            part.partNumber || '',
            crossNumbersExport,
            part.nameUA || '',
          part.alternativeNameUA || '',
          part.nameRU || '',
          part.alternativeNameRU || '',
          part.group || '',
          part.category || '',
          part.brand || '',
          part.brandModel || '',
          part.year || '',
          part.siteSection || '',
          part.engineCode || '',
          part.transmissionCode || '',
          part.mountingSide || '',
          part.descriptionHTMLUA || '',
          part.descriptionHTMLRU || '',
          part.additionalInfoUA || '',
          part.additionalInfoRU || '',
          part.component || '',
          part.catalogNumber || '',
          part.compatibleCars || ''
        ];
        })
      ];
      
      const csvContent = csvRows.map(row => row.map((cell: any) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
      const exportedCount = csvRows.length - 1; // Мінус заголовок

      // Додаємо BOM для правильної кодування UTF-8 в Excel
      const BOM = '\uFEFF';
      const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `oe_base_part_catalog_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      showNotification(`Експортовано ${exportedCount} запчастин`, 'success');
      
    } catch (error) {
      console.error('Export error:', error);
      showNotification('Помилка експорту', 'error');
    } finally {
      // Завершуємо індикацію завантаження після невеликої затримки
      setTimeout(() => {
        setExporting(false);
      }, 500);
    }
  };

  // Функція для правильного парсингу CSV з підтримкою HTML та нових рядків
  const parseCSVWithPapaParse = (csv: string): string[][] => {
    return parseCSVAlternative(csv);
  };

  // Альтернативний метод парсингу для складних випадків
  const parseCSVAlternative = (csv: string): string[][] => {
    
    const lines = [];
    let currentLine = '';
    let inQuotes = false;
    let quoteCount = 0;
    
    // Розбиваємо CSV на символи для детального аналізу
    for (let i = 0; i < csv.length; i++) {
      const char = csv[i];
      
      if (char === '"') {
        quoteCount++;
        inQuotes = !inQuotes;
        currentLine += char;
      } else if (char === '\n' && !inQuotes) {
        // Новий рядок тільки якщо не в лапках
        if (currentLine.trim()) {
          lines.push(currentLine);
        }
        currentLine = '';
      } else {
        currentLine += char;
      }
    }
    
    // Додаємо останній рядок
    if (currentLine.trim()) {
      lines.push(currentLine);
    }
    
    // Тепер парсимо кожен рядок
    const parsedLines = [];
    for (const line of lines) {
      const parsedLine = parseCSVLineSmartWithMerge(line, 22); // 22 колонки для part-references
      if (parsedLine.length > 0) {
        parsedLines.push(parsedLine);
      }
    }
    
    return parsedLines;
  };


  // Імпорт OE бази запчастин
  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    setImporting(true);
    setImportCancelled(false);
    importCancelledRef.current = false;
    setImportProgress({ current: 0, total: 0, message: 'Читання файлу...' });

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        let csv = e.target?.result as string;
        
        // Видаляємо BOM якщо він є
        if (csv.charCodeAt(0) === 0xFEFF) {
          csv = csv.slice(1);
        }
        
        // Використовуємо покращений парсинг з підтримкою HTML
        const lines = parseCSVWithPapaParse(csv);
        
        if (lines.length < 2) {
          throw new Error('Файл повинен містити заголовки та принаймні один рядок даних');
        }
        
        const headers = lines[0];
        
        // Валідація заголовків - 19 базових колонок + 3 опціональні (новий формат)
        const expectedHeaders = [
          'Номер на запчастині',
          'Крос-номери',
          'Назва UA',
          'Альтернативна назва UA',
          'Назва RU',
          'Альтернативна назва RU',
          'Група',
          'Підгрупа',
          'Бренд',
          'Марка та модель',
          'Рік',
          'Розділи сайту',
          'Код двигуна',
          'Код коробки передач',
          'Сторона встановлення',
          'Опис HTML UA',
          'Опис HTML RU',
          'Додаткова інформація UA',
          'Додаткова інформація RU'
        ];
        const extendedHeaders = ['Запчастина', 'Каталожний номер', 'Сумісні автомобілі'];

        // Підтримуємо старий формат (19 колонок) і новий (22 колонки)
        const hasExtendedColumns = headers.length === expectedHeaders.length + extendedHeaders.length;
        if (headers.length !== expectedHeaders.length && !hasExtendedColumns) {
          throw new Error(`Невірний формат файлу. Очікується 19 або 22 колонки, знайдено: ${headers.length}`);
        }

        // Перевіряємо всі базові колонки
        for (let i = 0; i < expectedHeaders.length; i++) {
          if (headers[i] !== expectedHeaders[i]) {
            throw new Error(`Невірний формат файлу. Очікується колонка "${expectedHeaders[i]}", знайдено: "${headers[i]}"`);
          }
        }

        // Якщо є розширені колонки, перевіряємо їх назви
        if (hasExtendedColumns) {
          for (let i = 0; i < extendedHeaders.length; i++) {
            if (headers[expectedHeaders.length + i] !== extendedHeaders[i]) {
              throw new Error(`Невірний формат файлу. Очікується колонка "${extendedHeaders[i]}", знайдено: "${headers[expectedHeaders.length + i]}"`);
            }
          }
        }
        
        setImportProgress({ current: 0, total: lines.length - 1, message: 'Обробка даних...' });

        const importedParts = [];
        const totalRows = lines.length - 1;
        
        for (let i = 1; i < lines.length; i++) {
          // Перевіряємо чи скасовано імпорт
          if (importCancelledRef.current) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }
          
          if (lines[i].length > 0) {
            const values = lines[i];
            
            // Перевіряємо, чи рядок має правильну кількість колонок
            if (values.length !== 19 && values.length !== 22) {
              console.warn(`Row ${i} has ${values.length} columns instead of 19 or 22. Skipping...`);
              continue;
            }
            
            if (values[0] && values[0].trim()) {
              // Безпечно отримуємо значення з масиву
              const getValue = (index: number) => values[index]?.trim() || '';
              
              const partData: any = {
                partNumber: getValue(0),           // Номер на запчастині
                crossNumbers: getValue(1) ? getValue(1).split(';').map(n => n.trim()).filter(n => n) : [], // Крос-номери
                nameUA: getValue(2),               // Назва UA
                alternativeNameUA: getValue(3),    // Альтернативна назва UA
                nameRU: getValue(4),               // Назва RU
                alternativeNameRU: getValue(5),    // Альтернативна назва RU
                group: getValue(6),                // Група
                category: getValue(7),             // Підгрупа
                brand: getValue(8),                // Бренд
                brandModel: getValue(9),           // Марка та модель
                year: getValue(10),                // Рік
                siteSection: getValue(11),         // Розділи сайту
                engineCode: getValue(12),          // Код двигуна
                transmissionCode: getValue(13),   // Код коробки передач
                mountingSide: getValue(14),       // Сторона встановлення
                descriptionHTMLUA: getValue(15),   // Опис HTML UA
                descriptionHTMLRU: getValue(16),   // Опис HTML RU
                additionalInfoUA: getValue(17),    // Додаткова інформація UA
                additionalInfoRU: getValue(18)     // Додаткова інформація RU
              };

              // Розширені колонки передаємо лише в новому форматі (22 колонки),
              // щоб старі файли не затирали componentId/compatibleCars/catalogNumber
              if (hasExtendedColumns && values.length === 22) {
                partData.component = getValue(19);        // Запчастина
                partData.catalogNumber = getValue(20);    // Каталожний номер
                partData.compatibleCars = getValue(21);   // Сумісні автомобілі
              }

              importedParts.push(partData);
            }
          }
          
          // Оновлюємо прогрес для кожного рядка з невеликою затримкою для візуального ефекту
          const progress = i;
          const percentage = Math.round((progress / totalRows) * 100);
          
          setImportProgress({ 
            current: progress, 
            total: totalRows, 
            message: `Оброблено ${progress} з ${totalRows} рядків (${percentage}%)` 
          });
          
          // Додаємо невелику затримку для кожного оновлення прогресу, щоб React встиг відобразити зміни
          await new Promise(resolve => setTimeout(resolve, 10));
        }

        if (importedParts.length === 0) {
          throw new Error('Файл не містить валідних даних');
        }

        // Відправляємо на сервер з покроковим прогресом
        setImportProgress({ 
          current: totalRows, 
          total: totalRows, 
          message: 'Підготовка до відправки...' 
        });
        
        // Перевіряємо чи скасовано імпорт перед відправкою
        if (importCancelledRef.current) {
          setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
          return;
        }
        
        // Невелика затримка для візуального ефекту
        await new Promise(resolve => setTimeout(resolve, 200));
        
        setImportProgress({ 
          current: totalRows, 
          total: totalRows, 
          message: 'Відправка на сервер...' 
        });
        
        // Додаткова затримка для візуального ефекту
        await new Promise(resolve => setTimeout(resolve, 300));
        
        const response = await fetch('/api/part-references/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ partReferences: importedParts })
        });

        const responseData = await response.json();

        if (response.ok) {
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Обробка відповіді сервера...' 
          });
          
          // Перевіряємо чи скасовано імпорт після успішної відповіді
          if (importCancelledRef.current) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }
          
          // Невелика затримка перед завершенням
          await new Promise(resolve => setTimeout(resolve, 200));
          
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершення імпорту...' 
          });
          
          // Додаткова затримка для візуального ефекту
          await new Promise(resolve => setTimeout(resolve, 300));
          
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершено!' 
          });
          
          const message = `Імпортовано ${responseData.imported || 0} запчастин${responseData.updated ? `, оновлено ${responseData.updated}` : ''}${responseData.skipped ? `, пропущено ${responseData.skipped}` : ''}`;
          if (responseData.errors && responseData.errors.length > 0) {
            const shown = responseData.errors.slice(0, 3).join(' | ');
            const rest = responseData.errors.length > 3 ? ` та ще ${responseData.errors.length - 3}` : '';
            showNotification(`${message}. Помилки: ${shown}${rest}`, 'error');
          } else {
            showNotification(message, 'success');
          }
          // Перезавантажуємо дані з урахуванням поточних фільтрів
          fetchPartReferences();
        } else {
          throw new Error(responseData.error || 'Помилка імпорту');
        }
      } catch (error) {
        console.error('Import error:', error);
        showNotification(error instanceof Error ? error.message : 'Помилка імпорту файлу', 'error');
      } finally {
        setImporting(false);
        setImportCancelled(false);
        importCancelledRef.current = false;
        setImportProgress({ current: 0, total: 0, message: '' });
        setShowProgressBar(false); // Ховаємо індикатор прогресу після завершення імпорту
        // Очищаємо input
        event.target.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  // Обробка вибору назви з довідника (за _id, щоб уникнути неоднозначності однойменних записів)
  const handleNameUASelect = (selected: { label: string; id: string } | string | null) => {
    const selectedPartName = typeof selected === 'object' && selected !== null
      ? partNames.find(name => name._id === selected.id)
      : partNames.find(name => name.nameUA === selected);
    if (selectedPartName) {
      setFormData(prev => ({
        ...prev,
        nameUA: selectedPartName.nameUA,
        alternativeNameUA: selectedPartName.alternativeNameUA,
        nameRU: selectedPartName.nameRU,
        alternativeNameRU: selectedPartName.alternativeNameRU,
        partNameId: selectedPartName._id || '',
        groupId: selectedPartName.groupId || '',
        subgroupId: selectedPartName.subgroupId || '',
        componentId: selectedPartName.componentId || '',
        category: selectedPartName.category,
        group: selectedPartName.group,
        component: selectedPartName.component || '',
        mountingSide: selectedPartName.mountingSide
      }));
    } else if (typeof selected === 'string') {
      // Вільний ввід назви, якої немає в довіднику: скидаємо ID-зв'язки,
      // щоб сервер не прив'язав запис до застарілої класифікації
      // Але зберігаємо component, якщо він вже був заповнений
      setFormData(prev => ({
        ...prev,
        nameUA: selected,
        partNameId: '',
        groupId: '',
        subgroupId: '',
        componentId: '',
        component: prev.component || ''
      }));
    } else if (selected === null) {
      setFormData(prev => ({
        ...prev,
        partNameId: '',
        groupId: '',
        subgroupId: '',
        componentId: '',
        component: prev.component || ''
      }));
    }
  };

  // Отримання унікальних значень для фільтрів
  const categories = useMemo(() => 
    Array.from(new Set(partReferences.filter(p => p != null).map(p => p.category).filter(Boolean))), 
    [partReferences]
  );
  const brands = useMemo(() =>
    Array.from(new Set(partReferences.filter(p => p != null).map(p => p.brand).filter(Boolean)))
      .sort((a, b) => String(a).localeCompare(String(b), 'uk')),
    [partReferences]
  );

  // Опції фільтра "Запчастина" — залежать від обраних "Група" та "Підгрупа"
  const componentOptions = useMemo(() => {
    const filtered = componentDirectory.filter(component => {
      if (selectedCategory && (component.group || '') !== selectedCategory) return false;
      if (selectedSubgroup && (component.subgroup || '') !== selectedSubgroup) return false;
      return true;
    });
    const names = dedupeNames(filtered.map(component => component.nameUA));
    // Якщо поточне значення не входить у відфільтрований список — додаємо його, щоб Autocomplete коректно його відображав
    if (selectedComponent && !names.includes(selectedComponent)) {
      names.unshift(selectedComponent);
    }
    return names;
  }, [componentDirectory, selectedCategory, selectedSubgroup, selectedComponent]);

  return (
    <Box sx={ADMIN_PAGE_CONFIG.containerStyles}>
      <Container maxWidth="xl" sx={ADMIN_PAGE_CONFIG.contentStyles}>
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ 
          display: 'flex', 
          flexDirection: { xs: 'column', md: 'row' },
          justifyContent: 'space-between', 
          alignItems: { xs: 'stretch', md: 'center' }, 
          gap: 2,
          mb: 2 
        }}>
          {/* Навігація між сторінками */}
            <ToolsQuickNav />
          
          {/* Кнопки дій */}
          <Box sx={{ 
            display: 'flex', 
            gap: 1,
            justifyContent: 'flex-end',
            alignItems: 'center'
          }}>
            {/* Кнопка вибору всіх */}
            <Tooltip title={selectedPartIds.size === partReferences.filter(p => p != null).length ? 'Зняти вибір усіх' : 'Вибрати всі'}>
              <IconButton
                sx={{ 
                  backgroundColor: selectedPartIds.size > 0
                    ? 'primary.main'
                    : (theme) => (theme.palette.mode === 'dark' ? 'grey.700' : 'grey.300'),
                  color: 'white',
                  '&:hover': {
                    backgroundColor: selectedPartIds.size > 0
                      ? 'primary.dark'
                      : (theme) => (theme.palette.mode === 'dark' ? 'grey.600' : 'grey.400'),
                    transform: 'scale(1.05)'
                  },
                  transition: 'all 0.2s ease-in-out',
                  width: 40,
                  height: 40
                }}
                onClick={handleSelectAll}
              >
                <CheckboxIcon />
              </IconButton>
            </Tooltip>
            
            {/* Кнопка видалення обраних */}
            {selectedPartIds.size > 0 && (
              <Tooltip title={`Видалити обрані (${selectedPartIds.size})`}>
                <IconButton
                  sx={{ 
                    backgroundColor: 'error.main',
                    color: 'white',
                    '&:hover': {
                      backgroundColor: 'error.dark',
                      transform: 'scale(1.05)'
                    },
                    transition: 'all 0.2s ease-in-out',
                    width: 40,
                    height: 40
                  }}
                  onClick={handleBulkDelete}
                >
                  <DeleteIcon />
                </IconButton>
              </Tooltip>
            )}
            
            {/* Кнопка звіту */}
            <Tooltip title="Звіт по внесених номерах">
              <IconButton
                sx={{
                  backgroundColor: 'info.main',
                  color: 'white',
                  '&:hover': {
                    backgroundColor: 'info.dark',
                    transform: 'scale(1.05)'
                  },
                  transition: 'all 0.2s ease-in-out',
                  width: 48,
                  height: 48
                }}
                onClick={() => setReportDialog(true)}
              >
                <ListAltIcon />
              </IconButton>
            </Tooltip>

            <IconButton
              sx={{ 
                backgroundColor: 'error.main',
                color: 'white',
                '&:hover': {
                  backgroundColor: 'error.dark',
                  transform: 'scale(1.05)'
                },
                transition: 'all 0.2s ease-in-out',
                width: 48,
                height: 48
              }}
              onClick={handleCleanup}
            >
              <DeleteSweepIcon />
            </IconButton>
            
            <IconButton
              sx={{ 
                backgroundColor: 'primary.main',
                color: 'white',
                '&:hover': {
                  backgroundColor: 'primary.dark',
                  transform: 'scale(1.05)'
                },
                transition: 'all 0.2s ease-in-out',
                width: 48,
                height: 48
              }}
              onClick={handleOpen}
            >
              <AddIcon />
            </IconButton>
          </Box>
        </Box>

        {/* Фільтри */}
        <Card sx={{ mb: 1 }}>
          <CardContent>
            {/* Кнопка розгортання фільтрів на мобільних */}
            <Box sx={{ 
              display: { xs: 'flex', md: 'none' }, 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              mb: 2 
            }}>
              <Typography variant="h6">Фільтри</Typography>
              <Button
                variant="outlined"
                startIcon={<FilterListIcon />}
                onClick={() => setShowFilters(!showFilters)}
                sx={{
                  fontWeight: 'medium',
                  textTransform: 'none',
                  fontSize: '0.875rem'
                }}
              >
                {showFilters ? 'Приховати' : 'Показати'}
              </Button>
            </Box>

            {/* Поля фільтрів */}
            <Box sx={{ 
              display: { xs: showFilters ? 'block' : 'none', md: 'block' }
            }}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} md={3}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Пошук"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon />
                        </InputAdornment>
                      ),
                      endAdornment: searchTerm ? (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            onClick={handleClearSearch}
                            sx={{ 
                              '&:hover': { 
                                backgroundColor: 'action.hover' 
                              } 
                            }}
                          >
                            <ClearIcon fontSize="small" />
                          </IconButton>
                        </InputAdornment>
                      ) : null
                    }}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <Autocomplete
                    size="small"
                    options={groups}
                    value={selectedCategory || null}
                    onChange={(_, newValue) => setSelectedCategory(newValue || '')}
                    renderInput={(params) => <TextField {...params} label="Група" />}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <Autocomplete
                    size="small"
                    options={subgroups}
                    value={selectedSubgroup || null}
                    onChange={(_, newValue) => setSelectedSubgroup(newValue || '')}
                    renderInput={(params) => <TextField {...params} label="Підгрупа" />}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <Autocomplete
                    size="small"
                    options={componentOptions}
                    value={selectedComponent || null}
                    onChange={(_, newValue) => setSelectedComponent(newValue || '')}
                    renderInput={(params) => <TextField {...params} label="Запчастина" />}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <Autocomplete
                    size="small"
                    options={brands}
                    value={selectedBrand || null}
                    onChange={(_, newValue) => setSelectedBrand(newValue || '')}
                    renderInput={(params) => <TextField {...params} label="Марка" />}
                  />
                </Grid>
                <Grid item xs={12} md={2}>
                  <Button
                    fullWidth
                    size="small"
                    variant="outlined"
                    startIcon={<RefreshIcon />}
                    onClick={() => fetchPartReferences()}
                    disabled={loading}
                  >
                    Оновити
                  </Button>
                </Grid>
              </Grid>
            </Box>
          </CardContent>
        </Card>

        {/* Таблиця */}
        <Paper sx={ADMIN_PAGE_CONFIG.paperStyles}>
          <CatalogDataTable
            parts={partReferences as unknown as Part[]}
            totalCount={totalCount}
            isLoading={loading}
            page={0}
            columns={columns}
            isEditMode={false}
            filters={emptyCatalogFilters}
            activeFilter={null}
            setActiveFilter={() => {}}
            setActiveCell={() => {}}
            activeCell={null}
            renderFilterComponent={() => <></>}
            renderCell={renderCatalogCell}
            handleRowClick={handleCatalogRowClick}
            onVisibleRangeChange={handleTableVisibleRange}
            scrollContainerRef={tableScrollRef}
            height="calc(100vh - 300px)"
            columnWidthsStorageKey="partReferencesColumnWidths"
            showFilters={false}
          />
        </Paper>
        </Box>

        {/* Діалог редагування */}
        <Dialog
          open={open}
          onClose={(_, reason) => {
            // Клік поза вікном (backdropClick) не закриває діалог
            if (reason === 'escapeKeyDown') {
              handleRequestCloseEditDialog();
            }
          }}
          maxWidth="lg"
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {editingPart ? 'Редагувати запчастину' : 'Додати запчастину'}
            <IconButton
              onClick={handleRequestCloseEditDialog}
              size="small"
              sx={{ color: 'text.secondary' }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            {editingPart && linkedParts.length > 1 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  Знайдено <strong>{linkedParts.length}</strong> запчастин з повним збігом крос-номерів.
                  Зміни будуть застосовані до всіх цих запчастин.
                </Typography>
                <Box sx={{ mt: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    Пов'язані номери: {linkedParts.map(p => p.partNumber).join(', ')}
                  </Typography>
                </Box>
              </Alert>
            )}
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Номер на запчастині"
                  value={formData.partNumber}
                  onChange={handlePartNumberChange}
                  error={partNumberCheck.status === 'exists'}
                  helperText={
                    partNumberCheck.status === 'exists'
                      ? partNumberCheck.message
                      : partNumberCheck.status === 'checking'
                        ? 'Перевірка номера...'
                        : 'Тільки цифри, латинські букви та дефіс'
                  }
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Крос-номери"
                  value={formData.crossNumbersString}
                  onChange={handleCrossNumbersChange}
                  helperText="Номери через кому з пробілом. Пробіл автоматично замінюється на ', '"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  freeSolo
                  options={partNameOptions}
                  onOpen={fetchPartNamesDirectory}
                  value={partNameOptions.find(o => o.label === formData.nameUA)
                    ?? partNameOptions.find(o => o.id === formData.partNameId)
                    ?? null}
                  inputValue={nameUASearch}
                  onInputChange={(_, newInputValue) => setNameUASearch(newInputValue)}
                  onChange={(_, newValue) => {
                    handleNameUASelect(newValue);
                    setNameUASearch(typeof newValue === 'object' && newValue !== null ? newValue.label : (newValue || ''));
                  }}
                  filterOptions={(options, { inputValue }) => {
                    const query = inputValue.trim().toLowerCase();
                    if (!query) return options;
                    const tokens = query.split(/\s+/);
                    return options
                      .filter(option => {
                        const haystack = (partNameSearchIndex.get(option.id) ?? option.label).toLowerCase();
                        return tokens.every(token => haystack.includes(token));
                      })
                      .sort((a, b) => {
                        const aIndex = (partNameSearchIndex.get(a.id) ?? a.label).toLowerCase().indexOf(tokens[0]);
                        const bIndex = (partNameSearchIndex.get(b.id) ?? b.label).toLowerCase().indexOf(tokens[0]);
                        return aIndex - bIndex;
                      });
                  }}
                  renderInput={(params) => (
                    <TextField {...params} label="Назва UA" />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Альтернативна назва UA"
                  value={formData.alternativeNameUA}
                  disabled
                  helperText="Заповнюється автоматично з довідника"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Назва RU"
                  value={formData.nameRU}
                  disabled
                  helperText="Заповнюється автоматично з довідника"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Альтернативна назва RU"
                  value={formData.alternativeNameRU}
                  disabled
                  helperText="Заповнюється автоматично з довідника"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Група"
                  value={formData.group}
                  disabled
                  helperText="Заповнюється автоматично з довідника"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Підгрупа"
                  value={formData.category}
                  disabled
                  helperText="Заповнюється автоматично з довідника"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Запчастина"
                  value={formData.component}
                  disabled
                  required
                  helperText="Заповнюється автоматично з довідника"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Сторона монтажу"
                  value={formData.mountingSide}
                  disabled
                  helperText="Заповнюється автоматично з довідника"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Код двигуна"
                  value={formData.engineCode}
                  onChange={(e) => {
                    const newValue = e.target.value;
                    const updatedDescription = updateHTMLDescription('engineCode', newValue, 'UA');
                    setFormData({ 
                      ...formData, 
                      engineCode: newValue,
                      descriptionHTMLUA: updatedDescription
                    });
                  }}
                  helperText="Введіть код двигуна (автоматично оновлює опис)"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Код коробки передач"
                  value={formData.transmissionCode}
                  onChange={(e) => {
                    const newValue = e.target.value;
                    const updatedDescription = updateHTMLDescription('transmissionCode', newValue, 'UA');
                    setFormData({ 
                      ...formData, 
                      transmissionCode: newValue,
                      descriptionHTMLUA: updatedDescription
                    });
                  }}
                  helperText="Введіть код коробки передач (автоматично оновлює опис)"
                />
              </Grid>
              
              {/* Секція завантаження зображень */}
              <Grid item xs={12}>
                <Typography variant="h6" sx={{ mt: 3, mb: 2, color: 'primary.main' }}>
                  <ImageIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                  Зображення запчастини
                </Typography>
                
                {error && (
                  <Box sx={{ mb: 2 }}>
                    <Typography color="error" variant="body2">
                      {error}
                    </Typography>
                    <Button size="small" onClick={clearError}>
                      Очистити помилку
                    </Button>
                  </Box>
                )}
                
                {/* Кнопка завантаження */}
                <Box sx={{ mb: 2, display: 'flex', gap: 2, alignItems: 'center' }}>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        uploadImages(e.target.files);
                      }
                    }}
                    disabled={uploading || !canUploadMore}
                    style={{ display: 'none' }}
                    id="image-upload-input"
                  />
                  <label htmlFor="image-upload-input">
                    <Button
                      variant="outlined"
                      component="span"
                      startIcon={<CloudUploadIcon />}
                      disabled={uploading || !canUploadMore}
                    >
                      {uploading ? 'Завантаження...' : `Додати (${formData.images.length}/5)`}
                    </Button>
                  </label>
                  
                  <Button
                    variant="outlined"
                    startIcon={<ImageIcon />}
                    onClick={() => setGalleryOpen(true)}
                    disabled={formData.images.length >= 5}
                  >
                    Галерея
                  </Button>
                </Box>
                
                <Typography variant="caption" color="textSecondary">
                  Максимальний розмір файлу: 10MB. Формати: JPEG, PNG, GIF, WebP
                </Typography>
                
                {/* Список завантажених зображень */}
                {formData.images.length > 0 && (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2 }}>
                    {formData.images.map((image, index) => (
                      <Box
                        key={image.publicId}
                        sx={{
                          position: 'relative',
                          width: 120,
                          height: 120,
                          border: '1px solid #ddd',
                          borderRadius: 1,
                          overflow: 'hidden',
                          '&:hover .image-actions': {
                            opacity: 1
                          }
                        }}
                      >
                        <img
                          src={image.url}
                          alt={`Зображення ${index + 1}`}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover'
                          }}
                          loading="lazy"
                        />
                        
                        {/* Бейдж головного зображення */}
                        {image.isMain && (
                          <Box
                            sx={{
                              position: 'absolute',
                              top: 4,
                              left: 4,
                              backgroundColor: 'primary.main',
                              color: 'white',
                              fontSize: '10px',
                              padding: '2px 6px',
                              borderRadius: 1
                            }}
                          >
                            Головне
                          </Box>
                        )}
                        
                        {/* Кнопки дій */}
                        <Box
                          className="image-actions"
                          sx={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: 'rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 1,
                            opacity: 0,
                            transition: 'opacity 0.2s'
                          }}
                        >
                          {!image.isMain && (
                            <Button
                              size="small"
                              onClick={() => setMainImage(image.publicId)}
                              sx={{
                                minWidth: 'auto',
                                p: 0.5,
                                backgroundColor: 'background.paper',
                                '&:hover': {
                                  backgroundColor: 'action.hover'
                                }
                              }}
                              title="Зробити головним"
                            >
                              <SaveIcon sx={{ fontSize: 16 }} />
                            </Button>
                          )}
                          <Button
                            size="small"
                            onClick={() => deleteImage(image.publicId)}
                            sx={{
                              minWidth: 'auto',
                              p: 0.5,
                              backgroundColor: 'error.main',
                              color: 'white',
                              '&:hover': {
                                backgroundColor: 'error.dark'
                              }
                            }}
                            title="Видалити"
                          >
                            <DeleteIcon sx={{ fontSize: 16 }} />
                          </Button>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                )}
                
                {/* Порожній стан */}
                {formData.images.length === 0 && (
                  <Box
                    sx={{
                      border: '2px dashed #ccc',
                      borderRadius: 1,
                      p: 3,
                      textAlign: 'center',
                      backgroundColor: (theme) =>
                        theme.palette.mode === 'dark' ? 'action.hover' : '#fafafa'
                    }}
                  >
                    <ImageIcon sx={{ fontSize: 48, color: '#ccc', mb: 1 }} />
                    <Typography color="textSecondary" gutterBottom>
                      Немає завантажених зображень
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                      Натисніть "Додати" для завантаження фотографій запчастини
                    </Typography>
                  </Box>
                )}
              </Grid>
              {/* Сумісні автомобілі */}
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Typography variant="h6" sx={{ color: 'primary.main' }}>
                    Сумісні автомобілі
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12}>
                <Button
                  variant="outlined"
                  startIcon={<CarIcon />}
                  onClick={() => {
    // При відкритті модального вікна використовуємо існуючий стан compatibleCars
    // Якщо стан порожній, парсимо з поля compatibleCars у formData для зворотної сумісності
    if (compatibleCars.length === 0 && formData.compatibleCars) {
      const parsedCars = parseCompatibleCarsFromString(formData.compatibleCars);
      setCompatibleCars(parsedCars);
    }
    setCompatibleCarsModalOpen(true);
  }}
                  sx={{ mr: 2, mb: 2 }}
                >
                  Додати/Редагувати ({compatibleCars.length})
                </Button>
                
                {/* Таблиця сумісних автомобілів */}
                {compatibleCars.length > 0 && (
                  <TableContainer sx={{
                    border: '1px solid',
                    borderColor: (theme) => (theme.palette.mode === 'dark' ? 'grey.700' : 'grey.300'),
                    borderRadius: 2,
                    maxHeight: 300
                  }}>
                    <Table stickyHeader sx={{ tableLayout: 'fixed' }}>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 'bold', py: 1, bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#0f172a' : 'grey.200'), width: '20px' }}>Рік</TableCell>
                          <TableCell sx={{ fontWeight: 'bold', py: 1, bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#0f172a' : 'grey.200'), width: '130px' }}>Марка</TableCell>
                          <TableCell sx={{ fontWeight: 'bold', py: 1, bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#0f172a' : 'grey.200'), width: '140px' }}>Модель</TableCell>
                          <TableCell sx={{ fontWeight: 'bold', py: 1, bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#0f172a' : 'grey.200'), width: '180px' }}>Комплектація</TableCell>
                          <TableCell sx={{ fontWeight: 'bold', py: 1, bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#0f172a' : 'grey.200'), width: '230px' }}>Двигун</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {compatibleCars.map((car, index) => (
                          <TableRow 
                            key={car.id}
                            sx={{ 
                              '&:hover': { bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50') },
                              '&:last-child td, &:last-child th': { border: 0 },
                              py: 0.5
                            }}
                          >
                            <TableCell sx={{ py: 1 }}>{car.year}</TableCell>
                            <TableCell sx={{ py: 1, wordBreak: 'break-word' }} title={car.make}>{car.make}</TableCell>
                            <TableCell sx={{ py: 1, wordBreak: 'break-word' }} title={car.model}>{car.model}</TableCell>
                            <TableCell sx={{ py: 1, wordBreak: 'break-word' }} title={car.trim || ''}>{car.trim || '-'}</TableCell>
                            <TableCell sx={{ py: 1, wordBreak: 'break-word' }} title={car.engine || ''}>{car.engine || '-'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
                
                {compatibleCars.length === 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Немає доданих сумісних автомобілів
                  </Typography>
                )}
              </Grid>
              {/* Розділи для сайту */}
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 3, mb: 2 }}>
                  <Typography variant="h6" sx={{ color: 'primary.main' }}>
                    Розділи для сайту
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Button
                      size="small"
                      startIcon={<RefreshIcon />}
                      onClick={() => {
                        fetchBrandModels();
                        fetchYears();
                        showNotification('Списки марок/моделей та років оновлено', 'success');
                      }}
                      sx={{ fontSize: '0.8rem' }}
                    >
                      Оновити списки
                    </Button>
                    <Typography variant="caption" color="text.secondary">
                      Генеруються автоматично - редагування заборонено
                    </Typography>
                  </Box>
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Марка та модель"
                  value={formData.brandModel}
                  disabled
                  helperText="Автоматично генерується з сумісних автомобілів"
                  InputProps={{ readOnly: true }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      backgroundColor: (theme) =>
                        theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : '#f5f5f5'
                    }
                  }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Рік"
                  value={formData.year}
                  disabled
                  helperText="Автоматично генерується з сумісних автомобілів"
                  InputProps={{ readOnly: true }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      backgroundColor: (theme) =>
                        theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : '#f5f5f5'
                    }
                  }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  freeSolo
                  fullWidth
                  options={availableBrands}
                  value={formData.brand || null}
                  inputValue={brandInputValue}
                  onChange={(event, newValue) => {
                    setFormData({ 
                      ...formData, 
                      brand: newValue || ''
                    });
                    setBrandInputValue('');
                  }}
                  onInputChange={(event, newInputValue) => {
                    setBrandInputValue(newInputValue);
                  }}
                  onBlur={() => {
                    // Додаємо одиночне значення при втраті фокусу
                    if (brandInputValue.trim() && !formData.brand) {
                      setFormData({ 
                        ...formData, 
                        brand: brandInputValue.trim()
                      });
                      setBrandInputValue('');
                    }
                  }}
                  renderInput={(params) => (
                    <TextField 
                      {...params} 
                      label="Бренд"
                      helperText="Оберіть бренд зі списку або введіть вручну"
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Розділи сайту"
                  value={formData.siteSection}
                  disabled
                  helperText="Автоматично генеруються на основі сумісних автомобілів"
                  InputProps={{ readOnly: true }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      backgroundColor: (theme) =>
                        theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : '#f5f5f5'
                    }
                  }}
                />
              </Grid>
              <Grid item xs={12}>
                <Box sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="subtitle2">
                      Опис HTML UA
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Автоматично генерується з сумісних автомобілів
                    </Typography>
                  </Box>
                  <MDEditor
                    value={formData.descriptionHTMLUA}
                    onChange={(value) => setFormData({ ...formData, descriptionHTMLUA: value || '' })}
                    preview="preview"
                    hideToolbar={false}
                    data-color-mode={mode === 'dark' ? 'dark' : 'light'}
                  />
                </Box>
              </Grid>
              <Grid item xs={12}>
                <Box sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="subtitle2">
                      Опис HTML RU
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Автоматично генерується з сумісних автомобілів
                    </Typography>
                  </Box>
                  <MDEditor
                    value={formData.descriptionHTMLRU}
                    onChange={(value) => setFormData({ ...formData, descriptionHTMLRU: value || '' })}
                    preview="preview"
                    hideToolbar={false}
                    data-color-mode={mode === 'dark' ? 'dark' : 'light'}
                  />
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  label="Додаткова інформація UA"
                  value={formData.additionalInfoUA}
                  onChange={(e) => {
                    const newValue = e.target.value;
                    const updatedDescription = updateHTMLDescription('additionalInfoUA', newValue, 'UA');
                    setFormData({ 
                      ...formData, 
                      additionalInfoUA: newValue,
                      descriptionHTMLUA: updatedDescription
                    });
                  }}
                  helperText="Додаткова інформація українською мовою (автоматично оновлює опис)"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  label="Додаткова інформація RU"
                  value={formData.additionalInfoRU}
                  onChange={(e) => {
                    const newValue = e.target.value;
                    const updatedDescription = updateHTMLDescription('additionalInfoRU', newValue, 'RU');
                    setFormData({ 
                      ...formData, 
                      additionalInfoRU: newValue,
                      descriptionHTMLRU: updatedDescription
                    });
                  }}
                  helperText="Додаткова інформація російською мовою (автоматично оновлює опис)"
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleRequestCloseEditDialog} startIcon={<CancelIcon />}>
              Скасувати
            </Button>
            <Button
              onClick={() => handleSave()}
              variant="contained"
              startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <SaveIcon />}
              disabled={saving || uploading}
            >
              {saving ? 'Збереження...' : 'Зберегти'}
            </Button>
            <Button
              onClick={() => handleSave({ andCopy: true })}
              variant="outlined"
              startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <CopyIcon />}
              disabled={saving || uploading}
            >
              {saving ? 'Збереження...' : 'Зберегти і копіювати'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог попередження при закритті з незбереженими змінами */}
        <Dialog open={closeWarningDialog} onClose={() => setCloseWarningDialog(false)}>
          <DialogTitle>Є незбережені зміни</DialogTitle>
          <DialogContent>
            <DialogContentText>
              У вас є незбережені зміни. Ви впевнені, що хочете закрити вікно без збереження?
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCloseWarningDialog(false)} startIcon={<CancelIcon />}>
              Відмінити
            </Button>
            <Button
              onClick={handleConfirmCloseWithoutSave}
              variant="contained"
              color="error"
              startIcon={<CloseIcon />}
            >
              Закрити без збереження
            </Button>
          </DialogActions>
        </Dialog>

        {/* Індикатор прогресу імпорту */}
        {importing && (
          <Dialog 
            open={importing} 
            maxWidth="sm" 
            fullWidth
            onClose={() => {
              if (!importCancelled) {
                // Закриваємо діалог, але показуємо індикатор прогресу у статус-барі
                setImporting(false);
                setShowProgressBar(true);
              }
            }}
          >
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              Імпорт OE запчастин
              <IconButton
                onClick={() => {
                  if (!importCancelled) {
                    setImporting(false);
                    setShowProgressBar(true);
                  }
                }}
                size="small"
                sx={{ color: 'text.secondary' }}
              >
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <DialogContent>
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  {importProgress.message}
                </Typography>
                <LinearProgress 
                  variant={importProgress.total > 0 ? "determinate" : "indeterminate"}
                  value={importProgress.total > 0 ? (importProgress.current / importProgress.total) * 100 : 0}
                  sx={{ mb: 1 }}
                />
                {importProgress.total > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    {importProgress.current} з {importProgress.total} ({Math.round((importProgress.current / importProgress.total) * 100)}%)
                  </Typography>
                )}
              </Box>
            </DialogContent>
            <DialogActions>
              <Button 
                onClick={handleCancelImport} 
                color="error"
                disabled={importCancelled}
              >
                Скасувати
              </Button>
            </DialogActions>
          </Dialog>
        )}

        {/* Індикатор прогресу імпорту після закриття діалогу */}
        {showProgressBar && importProgress.total > 0 && !importCancelled && (
          <Box sx={{ 
            position: 'fixed', 
            top: 16, 
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            backgroundColor: 'rgba(255, 255, 255, 0.98)',
            backdropFilter: 'blur(8px)',
            p: 1.5,
            borderRadius: 2,
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 300,
            maxWidth: 500
          }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 500 }}>
                Імпорт OE запчастин...
              </Typography>
              <IconButton
                onClick={handleCancelImport}
                size="small"
                color="error"
                disabled={importCancelled}
                sx={{ ml: 'auto' }}
              >
                <CloseIcon />
              </IconButton>
            </Box>
            <LinearProgress 
              variant="determinate" 
              value={(importProgress.current / importProgress.total) * 100}
              sx={{ mb: 0.5, height: 6, borderRadius: 3 }}
            />
            <Typography variant="caption" sx={{ textAlign: 'center', color: 'text.secondary', display: 'block' }}>
              {importProgress.current} з {importProgress.total} ({Math.round((importProgress.current / importProgress.total) * 100)}%)
            </Typography>
          </Box>
        )}

        {/* Прихований input для імпорту */}
        <input
          type="file"
          accept=".csv"
          onChange={handleImport}
          style={{ display: 'none' }}
          id="import-file-parts"
        />


        {/* Діалог підтвердження видалення */}
        <Dialog open={deleteDialog} onClose={() => setDeleteDialog(false)}>
          <DialogTitle>Видалення запчастини</DialogTitle>
          <DialogContent>
            <Typography>
              Ви впевнені, що хочете видалити цей запис? Цю дію неможливо скасувати.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleteDialog(false)} startIcon={<CancelIcon />}>
              Скасувати
            </Button>
            <Button onClick={confirmDelete} color="error" startIcon={<DeleteIcon />}>
              Видалити
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог підтвердження видалення декількох запчастин */}
        <Dialog open={bulkDeleteDialog} onClose={() => setBulkDeleteDialog(false)}>
          <DialogTitle>Видалення обраних запчастин</DialogTitle>
          <DialogContent>
            <Typography>
              Ви впевнені, що хочете видалити {selectedPartIds.size} обраних запчастин? Цю дію неможливо скасувати.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setBulkDeleteDialog(false)} startIcon={<CancelIcon />}>
              Скасувати
            </Button>
            <Button onClick={handleConfirmBulkDelete} color="error" startIcon={<DeleteIcon />}>
              Видалити
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог підтвердження очищення */}
        <Dialog open={cleanupDialog} onClose={() => setCleanupDialog(false)}>
          <DialogTitle>Очищення бази даних</DialogTitle>
          <DialogContent>
            <Typography>
              Ви впевнені, що хочете очистити всю базу даних? Це видалить всі запчастини. 
              Перед очищенням буде виконано автоматичний експорт даних. Цю дію неможливо скасувати.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCleanupDialog(false)} startIcon={<CancelIcon />}>
              Скасувати
            </Button>
            <Button 
              onClick={confirmCleanup} 
              color="error" 
              startIcon={cleaning ? <CircularProgress size={20} color="inherit" /> : <DeleteIcon />}
              disabled={cleaning}
            >
              {cleaning ? 'Очищення...' : 'Очистити всі запчастини'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Модальне вікно для перегляду запчастини */}
        <Dialog
          open={viewDialog}
          onClose={() => setViewDialog(false)}
          maxWidth="lg"
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            Перегляд
            <IconButton
              onClick={() => setViewDialog(false)}
              size="small"
              sx={{ color: 'text.secondary' }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent sx={{ p: 0 }}>
            {viewPart && (
              <Box sx={{ p: 3 }}>
                {/* Інформація про запис */}
                <Grid container spacing={3} sx={{ mb: 4 }}>
                  <Grid item xs={12} md={4}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Дата внесення
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.createdAt ? new Date(viewPart.createdAt).toLocaleString('uk-UA') : '-'}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={4}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Хто вніс
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.createdByName || 'Невідомо'}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={4}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Дата оновлення
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.updatedAt ? new Date(viewPart.updatedAt).toLocaleString('uk-UA') : '-'}
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>

                {/* Секція зображень */}
                {viewPart.images && viewPart.images.length > 0 ? (
                  <Box sx={{ mb: 4 }}>
                    <Typography variant="h6" sx={{ mb: 2, color: 'primary.main', display: 'flex', alignItems: 'center' }}>
                      <ImageIcon sx={{ mr: 1 }} />
                      Зображення ({viewPart.images.length})
                    </Typography>
                    
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                      {viewPart.images.map((image, index) => (
                        <Box
                          key={image.publicId}
                          sx={{
                            position: 'relative',
                            width: 150,
                            height: 150,
                            border: '2px solid',
                            borderColor: (theme) =>
                              image.isMain ? 'primary.main' : (theme.palette.mode === 'dark' ? 'grey.700' : 'grey.300'),
                            borderRadius: 2,
                            overflow: 'hidden',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            '&:hover': {
                              transform: 'scale(1.05)',
                              boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
                            }
                          }}
                          onClick={() => {
                            // Відкрити зображення в модальному вікні
                            handleImageClick(image, index);
                          }}
                        >
                          <img
                            src={image.url}
                            alt={`Зображення ${index + 1}`}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover'
                            }}
                            loading="lazy"
                          />
                          
                          {/* Бейдж головного зображення */}
                          {image.isMain && (
                            <Box
                              sx={{
                                position: 'absolute',
                                top: 4,
                                left: 4,
                                backgroundColor: 'primary.main',
                                color: 'white',
                                fontSize: '10px',
                                padding: '2px 6px',
                                borderRadius: 1,
                                fontWeight: 'bold'
                              }}
                            >
                              Головне
                            </Box>
                          )}
                          
                          {/* Інформація про зображення */}
                          <Box
                            sx={{
                              position: 'absolute',
                              bottom: 0,
                              left: 0,
                              right: 0,
                              background: 'linear-gradient(to top, rgba(0,0,0,0.7), transparent)',
                              color: 'white',
                              padding: '4px 8px',
                              fontSize: '10px'
                            }}
                          >
                            {(image.size / 1024).toFixed(1)} KB
                            {image.format && ` • ${image.format.toUpperCase()}`}
                          </Box>
                        </Box>
                      ))}
                    </Box>
                    
                    <Typography variant="caption" color="textSecondary" sx={{ mt: 1, display: 'block' }}>
                      Натисніть на зображення для відкриття в повному розмірі
                    </Typography>
                  </Box>
                ) : (
                  <Box sx={{ mb: 4 }}>
                    <Typography variant="h6" sx={{ mb: 2, color: 'text.secondary', display: 'flex', alignItems: 'center' }}>
                      <ImageIcon sx={{ mr: 1 }} />
                      Зображення відсутні
                    </Typography>
                    
                    <Box
                      sx={{
                        border: '2px dashed #ccc',
                        borderRadius: 2,
                        p: 3,
                        textAlign: 'center',
                        backgroundColor: (theme) =>
                          theme.palette.mode === 'dark' ? 'action.hover' : '#fafafa'
                      }}
                    >
                      <ImageIcon sx={{ fontSize: 48, color: '#ccc', mb: 1 }} />
                      <Typography color="textSecondary" gutterBottom>
                        Немає завантажених зображень
                      </Typography>
                      <Typography variant="caption" color="textSecondary">
                        Для цієї запчастини ще не додано фотографій
                      </Typography>
                    </Box>
                  </Box>
                )}

                <Grid container spacing={3}>
                  {/* Номер на запчастині */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Номер на запчастині
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.partNumber}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Каталожний номер */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Каталожний номер
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.catalogNumber || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Крос-номери */}
                  <Grid item xs={12}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Крос-номери
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.crossNumbers && viewPart.crossNumbers.length > 0 
                          ? viewPart.crossNumbers.join(', ') 
                          : '-'
                        }
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Назва UA */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Назва UA
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.nameUA}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Альтернативна назва UA */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Альтернативна назва UA
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.alternativeNameUA || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Назва RU */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Назва RU
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.nameRU || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Альтернативна назва RU */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Альтернативна назва RU
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.alternativeNameRU || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Група */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Група
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.group}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Підгрупа */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Підгрупа
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.category}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Запчастина */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{
                      p: 2,
                      borderRadius: 2,
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Запчастина
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.component}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Сторона монтажу */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Сторона монтажу
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.mountingSide || '-'}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Код двигуна
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.engineCode || '-'}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Код коробки передач
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.transmissionCode || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Розділи для сайту - заголовок */}
                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 3, mb: 2 }}>
                      <Typography variant="h6" sx={{ color: 'primary.main' }}>
                        Розділи для сайту
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Заповнені на основі сумісних автомобілів
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Марка та модель */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Марка та модель
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.brandModel || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Рік */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Рік
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.year || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Бренд */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Бренд
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.brand || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Розділи сайту */}
                  <Grid item xs={12} md={6}>
                    <Box sx={{ 
                      p: 2, 
                      borderRadius: 2, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Розділи сайту
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {viewPart.siteSection || '-'}
                      </Typography>
                    </Box>
                  </Grid>

                  {/* Опис HTML UA */}
                  <Grid item xs={12}>
                    <Box sx={{ 
                      p: 3, 
                      borderRadius: 3, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                    }}>
                      <Typography variant="h6" sx={{ 
                        mb: 3, 
                        color: 'primary.main', 
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1
                      }}>
                        <Box sx={{ 
                          width: 4, 
                          height: 20, 
                          bgcolor: 'primary.main', 
                          borderRadius: 1 
                        }} />
                        Опис HTML UA
                      </Typography>
                      <Box sx={{ 
                        p: 3, 
                        bgcolor: 'background.paper', 
                        borderRadius: 2, 
                        border: '1px solid',
                        borderColor: (theme) => (theme.palette.mode === 'dark' ? 'grey.700' : 'grey.300'),
                        minHeight: 150,
                        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.1)',
                        '& table': {
                          width: '100%',
                          borderCollapse: 'collapse',
                          '& th, & td': {
                            border: '1px solid divider',
                            padding: '8px 12px',
                            textAlign: 'left'
                          },
                          '& th': {
                            backgroundColor: (theme) =>
                              theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5',
                            fontWeight: 600,
                            color: (theme) => theme.palette.text.primary
                          }
                        },
                        '& p': {
                          margin: '0 0 12px 0',
                          lineHeight: 1.6
                        },
                        '& ul, & ol': {
                          margin: '0 0 12px 0',
                          paddingLeft: '20px'
                        },
                        '& li': {
                          marginBottom: '4px',
                          lineHeight: 1.5
                        },
                        '& h1, & h2, & h3, & h4, & h5, & h6': {
                          margin: '0 0 12px 0',
                          fontWeight: 600,
                          color: (theme) => theme.palette.text.primary
                        },
                        '& strong, & b': {
                          fontWeight: 600,
                          color: (theme) => theme.palette.text.primary
                        },
                        '& em, & i': {
                          fontStyle: 'italic'
                        },
                        '& code': {
                          backgroundColor: (theme) =>
                            theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5',
                          padding: '2px 4px',
                          borderRadius: '3px',
                          fontFamily: 'monospace',
                          fontSize: '0.9em'
                        },
                        '& blockquote': {
                          margin: '0 0 12px 0',
                          padding: '12px 16px',
                          backgroundColor: (theme) =>
                            theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : '#f9f9f9',
                          borderLeft: '4px solid #1976d2',
                          borderRadius: '0 4px 4px 0'
                        }
                      }}>
                        {viewPart.descriptionHTMLUA ? (
                          <div dangerouslySetInnerHTML={{ __html: viewPart.descriptionHTMLUA }} />
                        ) : (
                          <Typography variant="body2" color="text.secondary" sx={{ 
                            fontStyle: 'italic',
                            textAlign: 'center',
                            py: 4
                          }}>
                            Опис відсутній
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </Grid>

                  {/* Опис HTML RU */}
                  <Grid item xs={12}>
                    <Box sx={{ 
                      p: 3, 
                      borderRadius: 3, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                      border: '1px solid',
                      borderColor: 'action.hover',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                    }}>
                      <Typography variant="h6" sx={{ 
                        mb: 3, 
                        color: 'primary.main', 
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1
                      }}>
                        <Box sx={{ 
                          width: 4, 
                          height: 20, 
                          bgcolor: 'primary.main', 
                          borderRadius: 1 
                        }} />
                        Опис HTML RU
                      </Typography>
                      <Box sx={{ 
                        p: 3, 
                        bgcolor: 'background.paper', 
                        borderRadius: 2, 
                        border: '1px solid',
                        borderColor: (theme) => (theme.palette.mode === 'dark' ? 'grey.700' : 'grey.300'),
                        minHeight: 150,
                        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.1)',
                        '& table': {
                          width: '100%',
                          borderCollapse: 'collapse',
                          '& th, & td': {
                            border: '1px solid divider',
                            padding: '8px 12px',
                            textAlign: 'left'
                          },
                          '& th': {
                            backgroundColor: (theme) =>
                              theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5',
                            fontWeight: 600,
                            color: (theme) => theme.palette.text.primary
                          }
                        },
                        '& p': {
                          margin: '0 0 12px 0',
                          lineHeight: 1.6
                        },
                        '& ul, & ol': {
                          margin: '0 0 12px 0',
                          paddingLeft: '20px'
                        },
                        '& li': {
                          marginBottom: '4px',
                          lineHeight: 1.5
                        },
                        '& h1, & h2, & h3, & h4, & h5, & h6': {
                          margin: '0 0 12px 0',
                          fontWeight: 600,
                          color: (theme) => theme.palette.text.primary
                        },
                        '& strong, & b': {
                          fontWeight: 600,
                          color: (theme) => theme.palette.text.primary
                        },
                        '& em, & i': {
                          fontStyle: 'italic'
                        },
                        '& code': {
                          backgroundColor: (theme) =>
                            theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5',
                          padding: '2px 4px',
                          borderRadius: '3px',
                          fontFamily: 'monospace',
                          fontSize: '0.9em'
                        },
                        '& blockquote': {
                          margin: '0 0 12px 0',
                          padding: '12px 16px',
                          backgroundColor: (theme) =>
                            theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : '#f9f9f9',
                          borderLeft: '4px solid #1976d2',
                          borderRadius: '0 4px 4px 0'
                        }
                      }}>
                        {viewPart.descriptionHTMLRU ? (
                          <div dangerouslySetInnerHTML={{ __html: viewPart.descriptionHTMLRU }} />
                        ) : (
                          <Typography variant="body2" color="text.secondary" sx={{ 
                            fontStyle: 'italic',
                            textAlign: 'center',
                            py: 4
                          }}>
                            Опис відсутній
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </Grid>

                  {/* Додаткова інформація */}
                  {(viewPart.additionalInfoUA || viewPart.additionalInfoRU) && (
                    <>
                      <Grid item xs={12}>
                        <Typography variant="h6" sx={{ mt: 3, mb: 2, color: 'primary.main' }}>
                          Додаткова інформація
                        </Typography>
                      </Grid>
                      {viewPart.additionalInfoUA && (
                        <Grid item xs={12} md={6}>
                          <Box sx={{ 
                            p: 3, 
                            borderRadius: 3, 
                            bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                            border: '1px solid',
                            borderColor: 'action.hover',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                          }}>
                            <Typography variant="h6" sx={{ 
                              mb: 2, 
                              display: 'flex', 
                              alignItems: 'center',
                              color: 'primary.main'
                            }}>
                              <Box sx={{ 
                                mr: 1, 
                                width: 4, 
                                height: 20, 
                                bgcolor: 'primary.main', 
                                borderRadius: 1 
                              }} />
                              Додаткова інформація UA
                            </Typography>
                            <Typography variant="body1" sx={{ 
                              whiteSpace: 'pre-wrap',
                              lineHeight: 1.6
                            }}>
                              {viewPart.additionalInfoUA}
                            </Typography>
                          </Box>
                        </Grid>
                      )}
                      {viewPart.additionalInfoRU && (
                        <Grid item xs={12} md={6}>
                          <Box sx={{ 
                            p: 3, 
                            borderRadius: 3, 
                            bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                            border: '1px solid',
                            borderColor: 'action.hover',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                          }}>
                            <Typography variant="h6" sx={{ 
                              mb: 2, 
                              display: 'flex', 
                              alignItems: 'center',
                              color: 'primary.main'
                            }}>
                              <Box sx={{ 
                                mr: 1, 
                                width: 4, 
                                height: 20, 
                                bgcolor: 'primary.main', 
                                borderRadius: 1 
                              }} />
                              Додаткова інформація RU
                            </Typography>
                            <Typography variant="body1" sx={{ 
                              whiteSpace: 'pre-wrap',
                              lineHeight: 1.6
                            }}>
                              {viewPart.additionalInfoRU}
                            </Typography>
                          </Box>
                        </Grid>
                      )}
                    </>
                  )}

                </Grid>
              </Box>
            )}
          </DialogContent>
        </Dialog>

        {/* Галерея існуючих зображень */}
        <ImageGalleryComponent
          open={galleryOpen}
          onClose={() => setGalleryOpen(false)}
          onSelectImages={handleGallerySelect}
          maxSelection={5 - formData.images.length}
        />

        {/* Модальне вікно перегляду зображення */}
        <ImageModal
          open={imageModalOpen}
          onClose={() => setImageModalOpen(false)}
          imageUrl={selectedImage?.url || ''}
          title={selectedImage?.title || ''}
          size={selectedImage?.size}
          format={selectedImage?.format}
          index={selectedImage?.index || 1}
          partNameUA={selectedImage?.partNameUA || ''}
          partNumber={selectedImage?.partNumber || ''}
        />

        {/* Модальне вікно сумісних автомобілів */}
        <CompatibleCarsModal
          open={compatibleCarsModalOpen}
          onClose={handleCompatibleCarsModalClose}
          onSave={(cars) => {
            setCompatibleCars(cars);
            // Форматуємо дані для відображення в полі
            const formattedCars = cars.map(car => {
              const parts = [car.year, car.make, car.model];
              if (car.trim) parts.push(car.trim);
              if (car.engine) parts.push(car.engine);
              return parts.join('|'); // Використовуємо | як роздільник
            }).join('\n');
            
            setFormData({ ...formData, compatibleCars: formattedCars });
          }}
          initialCars={compatibleCars}
          editingCar={editingCompatibleCar}
        />

        {/* Діалог відсутніх номерів */}
        <Dialog
          open={missingNumbersDialog || loadingMissingNumbers}
          onClose={(event, reason) => {
            // Закриваємо тільки по кнопці X або кнопці Закрити, не по кліку поза вікном
            if (reason === 'backdropClick' || reason === 'escapeKeyDown') {
              return;
            }
            if (!loadingMissingNumbers) {
              handleCloseMissingNumbersDialog();
            }
          }}
          maxWidth="lg"
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {loadingMissingNumbers ? 'Завантаження відсутніх номерів...' : `Відсутні номери запчастин (${missingNumbers.length})`}
            <IconButton 
              onClick={handleCloseMissingNumbersDialog} 
              size="small" 
              disabled={loadingMissingNumbers}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            {loadingMissingNumbers ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 4 }}>
                <CircularProgress />
                <Typography variant="body1" sx={{ ml: 2 }}>
                  Завантаження даних...
                </Typography>
              </Box>
            ) : missingNumbers.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <Typography variant="h6" color="success.main">
                  Всі номери запчастин вже є в OE базі!
                </Typography>
              </Box>
            ) : (
              <>
                {/* Пошук за назвою */}
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Пошук за назвою..."
                  value={missingNumbersSearch}
                  onChange={(e) => setMissingNumbersSearch(e.target.value)}
                  sx={{ mb: 2 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon />
                      </InputAdornment>
                    ),
                  }}
                />

                {/* Перемикач вкладок */}
                <Box sx={{ mb: 2, display: 'flex', gap: 1 }}>
                  <Button
                    variant={activeTab === 'inStock' ? 'contained' : 'outlined'}
                    onClick={() => handleTabChange('inStock')}
                    size="small"
                  >
                    У наявності ({inStockCount})
                  </Button>
                  <Button
                    variant={activeTab === 'outOfStock' ? 'contained' : 'outlined'}
                    onClick={() => handleTabChange('outOfStock')}
                    size="small"
                  >
                    Немає у наявності ({outOfStockCount})
                  </Button>
                </Box>

                <CatalogDataTable
                  parts={filteredMissingNumbers as unknown as Part[]}
                  totalCount={filteredMissingNumbers.length}
                  isLoading={false}
                  page={0}
                  columns={missingNumbersColumns}
                  isEditMode={false}
                  filters={{} as Filters}
                  activeFilter={null}
                  setActiveFilter={() => {}}
                  setActiveCell={() => {}}
                  activeCell={null}
                  renderFilterComponent={() => <></>}
                  renderCell={renderMissingNumberCell}
                  handleRowClick={() => {}}
                  onVisibleRangeChange={() => {}}
                  scrollContainerRef={missingNumbersScrollRef}
                  height="60vh"
                  columnWidthsStorageKey="missingNumbersColumnWidths"
                  enableColumnResizing={false}
                  showFilters={false}
                />
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Діалог підтвердження додавання запчастини */}
        <Dialog
          open={addPartConfirmDialog}
          onClose={() => setAddPartConfirmDialog(false)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>Додати запчастину?</DialogTitle>
          <DialogContent>
            <Typography variant="body1" sx={{ mb: 2 }}>
              Ви хочете додати запчастину з номером:
            </Typography>
            <Typography variant="h6" sx={{ fontFamily: 'monospace', mb: 2, color: 'primary.main' }}>
              {selectedMissingPart?.manufacturerNumber}
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAddPartConfirmDialog(false)} startIcon={<CancelIcon />}>
              Скасувати
            </Button>
            <Button onClick={handleConfirmAddPart} variant="contained" startIcon={<AddIcon />}>
              Додати запчастину
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог звіту по внесених номерах */}
        <ReportDialog
          open={reportDialog}
          onClose={() => {
            setReportDialog(false);
            setReportTypeCounts(null);
          }}
          apiPath="/api/part-references/report"
          title="Звіт по внесених номерах"
          summaryLabel="Всього внесено номерів"
          summaryExtra={reportTypeCounts ? (
            <>
              {' '}
              (внесено: <strong>{reportTypeCounts.entered}</strong>, скопійовано:{' '}
              <strong>{reportTypeCounts.copy}</strong>)
            </>
          ) : null}
          columns={reportColumns}
          renderCell={renderReportCell}
          searchPlaceholder="Пошук (номер або назва)"
          columnWidthsStorageKey="partReferencesReportColumnWidths"
          onReportData={handleReportData}
          formatUserOptionLabel={formatReportUserLabel}
          renderUserOption={renderReportUserOption}
        />
      </Container>
    </Box>
  );
};

export default function PartReferencesPageGuard() {
  return (
    <ToolGuard tool="partReferences">
      <PartReferencesPage />
    </ToolGuard>
  );
}