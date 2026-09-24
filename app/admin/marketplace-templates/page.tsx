'use client';

import React, { useState, useEffect } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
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
  MenuItem
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Close as CloseIcon
} from '@mui/icons-material';

interface FieldMapping {
  targetField: string;
  targetLabel: string;
  targetDescription: string;
  sourceFields: string[];
  mergeStrategy: 'first' | 'concat' | 'concat-space' | 'priority';
  required: boolean;
  dataType?: 'text' | 'number' | 'url' | 'image';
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
  { value: 'manufacturerNumber', label: 'Артикул запчастини', category: 'Основні' },
  { value: 'partNumber', label: 'Номер запчастини', category: 'Основні' },
  { value: 'name', label: 'Назва', category: 'Основні' },
  { value: 'nameUA', label: 'Назва українською', category: 'Основні' },
  { value: 'price', label: 'Ціна', category: 'Основні' },
  { value: 'description', label: 'Опис', category: 'Основні' },
  { value: 'images', label: 'Фото', category: 'Основні' },
  { value: 'availability.free', label: 'Кількість в наявності', category: 'Наявність' },
  { value: 'brand', label: 'Бренд', category: 'Донор' },
  { value: 'oe_brand', label: 'OE: Бренд', category: 'OE база' },
  { value: 'oe_nameUA', label: 'OE: Назва українською', category: 'OE база' },
  { value: 'oe_nameRU', label: 'OE: Назва російською', category: 'OE база' },
  { value: 'crossNumbers', label: 'Крос-номери', category: 'Крос-номери' },
  { value: 'oe_crossNumbers', label: 'OE: Крос-номери', category: 'OE база' },
];

export default function MarketplaceTemplatesPage() {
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
      setFieldMappings(template.fieldMappings || []);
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
      const templateData: MarketplaceTemplate = {
        id: templateId,
        name: templateName,
        description: templateDescription,
        rootElement,
        itemElement,
        fieldMappings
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

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('Ви впевнені, що хочете видалити цей шаблон?')) {
      return;
    }

    try {
      const response = await fetch(`/api/marketplace-templates/${id}`, {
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
                        <IconButton onClick={() => handleDeleteTemplate(template._id!)} color="error">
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
              <Box key={index} sx={{ display: 'flex', gap: 1, mb: 2, alignItems: 'center' }}>
                <TextField
                  label="Поле джерела"
                  fullWidth
                  variant="outlined"
                  select
                  value={(mapping.sourceFields && mapping.sourceFields.length > 0) ? mapping.sourceFields[0] : ''}
                  onChange={(e) => handleFieldMappingChange(index, 'sourceFields', [e.target.value])}
                >
                  {FIELD_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Поле призначення"
                  fullWidth
                  variant="outlined"
                  value={mapping.targetField}
                  onChange={(e) => handleFieldMappingChange(index, 'targetField', e.target.value)}
                />
                <IconButton onClick={() => handleRemoveFieldMapping(index)} color="error">
                  <DeleteIcon />
                </IconButton>
              </Box>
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
      </Box>
    </Container>
  );
}
