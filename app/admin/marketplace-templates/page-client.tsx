'use client';

import React, { useState, useEffect } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
import ToolGuard from '../../components/ToolGuard';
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
  Chip
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Close as CloseIcon,
  Warning as WarningIcon,
  ArrowUpward as ArrowUpwardIcon,
  ArrowDownward as ArrowDownwardIcon,
} from '@mui/icons-material';

interface FieldMapping {
  targetField: string;
  targetLabel: string;
  targetDescription: string;
  sourceFields: string[];
  mergeStrategy: 'first' | 'concat' | 'concat-space' | 'priority';
  required: boolean;
  optional?: boolean; // Чи може бути порожнім у конфігурації
  allowedSources?: string[];
  parentField?: string;
  lockSources?: boolean; // Блокувати джерела в конфігурації
}

interface MarketplaceTemplate {
  _id?: string;
  id: string;
  name: string;
  description: string;
  rootElement: string;
  itemElement: string;
  fieldMappings: FieldMapping[];
  createdAt?: string;
  updatedAt?: string;
}

const FIELD_OPTIONS = [
  // Основні поля
  { value: 'manufacturerNumber', label: 'Номер запчастини', category: 'Основні' },
  { value: 'itemNumber', label: 'Номер товару', category: 'Основні' },
  { value: 'name', label: 'Назва російською', category: 'Основні' },
  { value: 'nameUA', label: 'Назва українською', category: 'Основні' },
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
  { value: 'modelName', label: 'Назва моделі', category: 'Донор' },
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

  // OE поля (з OE бази) - тільки специфічні поля без дублювання
  { value: 'oe_partNumber', label: 'Номер запчастини (з OE бази)', category: 'OE база' },
  { value: 'oe_group', label: 'Група (з OE бази)', category: 'OE база' },
  { value: 'oe_category', label: 'Категорія (з OE бази)', category: 'OE база' },
  { value: 'oe_subgroup', label: 'Підгрупа (з OE бази)', category: 'OE база' },
  { value: 'oe_crossNumbers', label: 'Крос-номери (з OE бази)', category: 'OE база' },
  { value: 'oe_price', label: 'Ціна (з OE бази)', category: 'OE база' },
  { value: 'oe_description', label: 'Опис (з OE бази)', category: 'OE база' },
  { value: 'oe_siteSection', label: 'Розділ сайту (з OE бази)', category: 'OE база' },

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

  // Додаткові поля з /catalog
  { value: 'equipment', label: 'Комплектація', category: 'Інше' },
  { value: 'position', label: 'Передн./Задн.', category: 'Інше' },
  { value: 'side', label: 'Лів./Прав.', category: 'Інше' },
  { value: 'supply', label: 'Поставка', category: 'Інше' },
  { value: 'color', label: 'Колір', category: 'Інше' },
];

function MarketplaceTemplatesPage() {
  const { showNotification } = useNotificationContext();
  
  const [templates, setTemplates] = useState<MarketplaceTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<MarketplaceTemplate | null>(null);
  const [templateId, setTemplateId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [rootElement, setRootElement] = useState('products');
  const [itemElement, setItemElement] = useState('product');
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([]);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [templateToDelete, setTemplateToDelete] = useState<MarketplaceTemplate | null>(null);

  useEffect(() => {
    fetchTemplates();
    initializeDefaultTemplate();
  }, []);

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/marketplace-templates');
      if (response.ok) {
        const data = await response.json();
        setTemplates(data.templates || []);
      }
    } catch (error) {
      showNotification('Помилка завантаження шаблонів', 'error');
    } finally {
      setLoading(false);
    }
  };

  const initializeDefaultTemplate = async () => {
    try {
      const response = await fetch('/api/marketplace-templates/initialize', {
        method: 'POST'
      });
      if (response.ok) {
        await fetchTemplates();
      }
    } catch (error) {
      console.error('Error initializing default template:', error);
    }
  };

  const handleOpenDialog = (template?: MarketplaceTemplate) => {
    if (template) {
      setEditingTemplate(template);
      setTemplateId(template.id);
      setTemplateName(template.name);
      setTemplateDescription(template.description);
      setRootElement(template.rootElement);
      setItemElement(template.itemElement);
      // Переконуємося, що targetLabel заповнено для зворотної сумісності
      const normalizedMappings = (template.fieldMappings || []).map(m => ({
        ...m,
        targetLabel: m.targetLabel || m.targetField,
        targetDescription: m.targetDescription || '',
        required: m.required !== undefined ? m.required : true,
        lockSources: m.lockSources !== undefined ? m.lockSources : true,
        // Відновлюємо sourceFields з allowedSources для зворотної сумісності
        sourceFields: m.sourceFields || m.allowedSources || []
      }));
      setFieldMappings(normalizedMappings);
    } else {
      setEditingTemplate(null);
      setTemplateId('');
      setTemplateName('');
      setTemplateDescription('');
      setRootElement('products');
      setItemElement('product');
      setFieldMappings([]);
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingTemplate(null);
    setTemplateId('');
    setTemplateName('');
    setTemplateDescription('');
    setRootElement('products');
    setItemElement('product');
    setFieldMappings([]);
  };

  const handleSaveTemplate = async () => {
    if (!templateId.trim() || !templateName.trim()) {
      showNotification('Заповніть ID та назву шаблону', 'error');
      return;
    }

    setSaving(true);
    try {
      // Встановлюємо allowedSources тільки якщо lockSources = true
      const normalizedMappings = fieldMappings.map(m => ({
        ...m,
        allowedSources: m.lockSources && m.sourceFields && m.sourceFields.length > 0 ? m.sourceFields : undefined
      }));

      const templateData: MarketplaceTemplate = {
        id: templateId,
        name: templateName,
        description: templateDescription,
        rootElement,
        itemElement,
        fieldMappings: normalizedMappings
      };

      if (editingTemplate?._id) {
        templateData._id = editingTemplate._id;
        const response = await fetch(`/api/marketplace-templates/${editingTemplate._id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(templateData)
        });
        if (response.ok) {
          showNotification('Шаблон оновлено', 'success');
          fetchTemplates();
        } else {
          showNotification('Помилка оновлення шаблону', 'error');
        }
      } else {
        const response = await fetch('/api/marketplace-templates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(templateData)
        });
        if (response.ok) {
          showNotification('Шаблон створено', 'success');
          fetchTemplates();
        } else {
          showNotification('Помилка створення шаблону', 'error');
        }
      }
      handleCloseDialog();
    } catch (error) {
      showNotification('Помилка збереження шаблону', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async (template: MarketplaceTemplate) => {
    setTemplateToDelete(template);
    setDeleteDialogOpen(true);
  };

  const executeDeleteTemplate = async () => {
    if (!templateToDelete?._id) {
      setDeleteDialogOpen(false);
      setTemplateToDelete(null);
      return;
    }

    try {
      const response = await fetch(`/api/marketplace-templates/${templateToDelete._id}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        showNotification('Шаблон видалено', 'success');
        fetchTemplates();
      } else {
        showNotification('Помилка видалення шаблону', 'error');
      }
    } catch (error) {
      showNotification('Помилка видалення шаблону', 'error');
    } finally {
      setDeleteDialogOpen(false);
      setTemplateToDelete(null);
    }
  };

  const handleAddFieldMapping = () => {
    setFieldMappings([...fieldMappings, {
      targetField: '',
      targetLabel: '',
      targetDescription: '',
      sourceFields: [] as string[],
      mergeStrategy: 'first' as const,
      required: true, // Всі поля в шаблоні обов'язкові
      optional: false,
      lockSources: true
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
          <Typography variant="h4">Шаблони маркетплейсів</Typography>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
          >
            Створити шаблон
          </Button>
        </Box>

        <Grid container spacing={3}>
          {templates.map((template) => (
            <Grid item xs={12} md={6} key={template._id}>
              <Card>
                <CardHeader
                  title={template.name}
                  subheader={template.description}
                  action={
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Tooltip title="Редагувати">
                        <IconButton onClick={() => handleOpenDialog(template)}>
                          <EditIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Видалити">
                        <IconButton onClick={() => handleDeleteTemplate(template)} color="error">
                          <DeleteIcon />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  }
                />
                <CardContent>
                  <Typography variant="body2" color="text.secondary">
                    ID: {template.id}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Кореневий елемент: {template.rootElement}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Елемент товару: {template.itemElement}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Кількість полів: {template.fieldMappings?.length || 0}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>

        {/* Діалог створення/редагування шаблону */}
        <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
          <DialogTitle>
            {editingTemplate ? 'Редагувати шаблон' : 'Створити шаблон'}
          </DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              margin="dense"
              label="ID (унікальний ідентифікатор)"
              fullWidth
              variant="outlined"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              disabled={!!editingTemplate}
              sx={{ mb: 2 }}
              helperText="Латинські літери, без пробілів (наприклад: avtopro)"
            />
            <TextField
              margin="dense"
              label="Назва"
              fullWidth
              variant="outlined"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              sx={{ mb: 2 }}
            />
            <TextField
              margin="dense"
              label="Опис"
              fullWidth
              variant="outlined"
              multiline
              rows={2}
              value={templateDescription}
              onChange={(e) => setTemplateDescription(e.target.value)}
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
            />
            <TextField
              margin="dense"
              label="Елемент товару XML"
              fullWidth
              variant="outlined"
              value={itemElement}
              onChange={(e) => setItemElement(e.target.value)}
              sx={{ mb: 2 }}
            />

            <Divider sx={{ my: 2 }} />
            <Typography variant="h6" gutterBottom>
              Маппінг полів
            </Typography>
            
            {fieldMappings.map((mapping, index) => (
              <Paper key={index} sx={{ p: 2, mb: 2, border: 1, borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 2 }}>
                  <TextField
                    label="Назва поля"
                    fullWidth
                    variant="outlined"
                    value={mapping.targetLabel || ''}
                    onChange={(e) => handleFieldMappingChange(index, 'targetLabel', e.target.value)}
                    placeholder="Наприклад: Виробник"
                  />
                  <TextField
                    label="Поле призначення (XML тег)"
                    fullWidth
                    variant="outlined"
                    value={mapping.targetField}
                    onChange={(e) => handleFieldMappingChange(index, 'targetField', e.target.value)}
                    placeholder="Наприклад: brand"
                  />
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
                    <IconButton onClick={() => handleRemoveFieldMapping(index)} color="error" size="small">
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                  <TextField
                    label="Опис поля"
                    fullWidth
                    variant="outlined"
                    value={mapping.targetDescription || ''}
                    onChange={(e) => handleFieldMappingChange(index, 'targetDescription', e.target.value)}
                    placeholder="Додаткове пояснення"
                  />
                </Box>

                <Divider sx={{ my: 2 }} />

                <Typography variant="subtitle2" gutterBottom>
                  Джерела даних:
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

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 2 }}>
                  <Typography variant="body2">Блокувати джерела в конфігурації:</Typography>
                  <Chip
                    label={mapping.lockSources ? 'Так' : 'Ні'}
                    size="small"
                    color={mapping.lockSources ? 'primary' : 'default'}
                    onClick={() => handleFieldMappingChange(index, 'lockSources', !mapping.lockSources)}
                    sx={{ cursor: 'pointer' }}
                  />
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 2 }}>
                  <Typography variant="body2">Опціональне (можна залишити порожнім):</Typography>
                  <Chip
                    label={mapping.optional ? 'Так' : 'Ні'}
                    size="small"
                    color={mapping.optional ? 'info' : 'default'}
                    onClick={() => handleFieldMappingChange(index, 'optional', !mapping.optional)}
                    sx={{ cursor: 'pointer' }}
                  />
                </Box>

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
            <Button onClick={handleSaveTemplate} variant="contained" disabled={saving}>
              {saving ? <CircularProgress size={24} /> : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог підтвердження видалення */}
        <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
          <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <WarningIcon color="warning" />
            Підтвердження видалення
          </DialogTitle>
          <DialogContent>
            <Typography>
              Ви впевнені, що хочете видалити шаблон "{templateToDelete?.name}"?
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Цю дію неможливо скасувати.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleteDialogOpen(false)}>Скасувати</Button>
            <Button onClick={executeDeleteTemplate} color="error" variant="contained">
              Видалити
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Container>
  );
}

export default function MarketplaceTemplatesPageGuard() {
  return (
    <ToolGuard tool="marketplaceTemplates">
      <MarketplaceTemplatesPage />
    </ToolGuard>
  );
}
