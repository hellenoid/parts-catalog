'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Box,
  Typography,
  Autocomplete,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  CircularProgress,
  Alert,
  Grid,
  Divider,
  IconButton,
  Stack,
} from '@mui/material';
import { Add as AddIcon, Search as SearchIcon, CameraAlt as CameraIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { IncomingPart, OEPartData } from '../types';
import CameraCapture from './CameraCapture';

interface AddPartDialogProps {
  open: boolean;
  onClose: () => void;
  onAdd: (partData: Omit<IncomingPart, 'id' | 'createdAt'>) => void;
  initialData?: IncomingPart | null;
}

export default function AddPartDialog({
  open,
  onClose,
  onAdd,
  initialData
}: AddPartDialogProps) {
  const [partNumber, setPartNumber] = useState('');
  const [oeSuggestions, setOeSuggestions] = useState<OEPartData[]>([]);
  const [selectedOEPart, setSelectedOEPart] = useState<OEPartData | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [partFound, setPartFound] = useState(false);
  const [isUserEditing, setIsUserEditing] = useState(false);
  const [fieldsLocked, setFieldsLocked] = useState(false);

  // Поля форми
  const [formData, setFormData] = useState({
    partNumber: '',
    name: '',
    catalogNumber: '',
    crossNumbers: [] as string[],
    mountingSide: '',
    engineCode: '',
    gearboxCode: '',
    category: '',
    group: '',
    paintCode: '',
    donorNumber: '',
    condition: 'used' as 'used' | 'new',
    conditionAssessment: '',
    quantity: 1,
    price: '',
    description: '',
    notes: '',
    images: [] as string[] // Додаємо масив зображень
  });
  const [assessmentOptions, setAssessmentOptions] = useState<string[]>([]);

  // Стан для камери
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [donorOptions, setDonorOptions] = useState<Array<{ value: string; label: string }>>([]);

  // Очищення форми при закритті або заповнення при редагуванні
  useEffect(() => {
    if (!open) {
      // Очищення форми при закритті
      setFormData({
        partNumber: '',
        name: '',
        catalogNumber: '',
        crossNumbers: [],
        mountingSide: '',
        engineCode: '',
        gearboxCode: '',
        category: '',
        group: '',
        paintCode: '',
        donorNumber: '',
        condition: 'used' as 'used' | 'new',
        conditionAssessment: '',
        quantity: 1,
        price: '',
        description: '',
        notes: '',
        images: []
      });
      setPartNumber('');
      setOeSuggestions([]);
      setSelectedOEPart(null);
      setSearchError('');
      setPartFound(false);
      setIsUserEditing(false);
      setFieldsLocked(false);
    } else if (initialData) {
      // Заповнення форми при редагуванні
      setFormData({
        partNumber: initialData.partNumber,
        name: initialData.name,
        catalogNumber: initialData.catalogNumber || '',
        crossNumbers: initialData.crossNumbers || [],
        mountingSide: initialData.mountingSide || '',
        engineCode: initialData.engineCode || '',
        gearboxCode: initialData.gearboxCode || '',
        category: initialData.category || '',
        group: initialData.group || '',
        paintCode: initialData.paintCode || '',
        donorNumber: (initialData as any).donorNumber || '',
        condition: initialData.condition || 'used',
        conditionAssessment: (initialData as any).conditionAssessment || '',
        quantity: initialData.quantity,
        price: initialData.price != null ? String(initialData.price) : '',
        description: initialData.description || '',
        notes: initialData.notes || '',
        images: (initialData as any).images || []
      });
      setPartNumber(initialData.partNumber);
      setOeSuggestions([]);
      setSelectedOEPart(null);
      setSearchError('');
      setPartFound(false);
      setIsUserEditing(false);
      setFieldsLocked(false);
    }
  }, [open, initialData]);

  // Завантаження списку номерів донорів при відкритті діалогу
  useEffect(() => {
    if (!open) return;

    const loadDonors = async () => {
      try {
        const response = await fetch('/api/donors/numbers', {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json();
          setDonorOptions(data.data || []);
        }
      } catch (error) {
        console.error('Помилка завантаження списку донорів:', error);
      }
    };

    loadDonors();
  }, [open]);

  // Завантаження довідника оцінок стану для випадаючого списку
  useEffect(() => {
    if (!open) return;

    const loadAssessments = async () => {
      try {
        const response = await fetch('/api/condition-assessments/options', {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json();
          const names = (data.items || [])
            .map((item: { nameUA?: string }) => item.nameUA?.trim())
            .filter(Boolean) as string[];
          // Дедуплікація без урахування регістру + сортування за алфавітом,
          // значення з initialData додається, якщо його немає в довіднику
          const seen = new Set(names.map((n) => n.toLowerCase()));
          const current = String((initialData as any)?.conditionAssessment || '').trim();
          const all = [...names];
          if (current && !seen.has(current.toLowerCase())) {
            all.push(current);
          }
          all.sort((a, b) => a.localeCompare(b, 'uk'));
          setAssessmentOptions(all);
          // Приводимо formData до точної форми опції (як у довіднику)
          if (current) {
            const match = all.find((o) => o.toLowerCase() === current.toLowerCase());
            if (match && match !== current) {
              setFormData((prev) => ({ ...prev, conditionAssessment: match }));
            }
          }
        }
      } catch (error) {
        console.error('Помилка завантаження оцінок стану:', error);
      }
    };

    loadAssessments();
  }, [open, initialData]);

  // Пошук в OE базі
  const searchOEParts = async (query: string) => {
    if (query.length < 2) {
      setOeSuggestions([]);
      return;
    }

    setIsSearching(true);
    setSearchError('');

    try {
      const response = await fetch(`/api/oe-parts?q=${encodeURIComponent(query)}&limit=10`, {
        credentials: 'include'
      });
      
      
      if (!response.ok) {
        throw new Error('Помилка пошуку');
      }
      
      const data = await response.json();
      
      if (data.success) {
        setOeSuggestions(data.data);
      } else {
        setSearchError(data.error || 'Помилка пошуку');
      }
    } catch (error) {
      setSearchError('Помилка пошуку в OE базі');
    } finally {
      setIsSearching(false);
    }
  };

  // Нормалізація номера запчастини (тільки латинські букви та цифри)
  const normalizePartNumber = (input: string): string => {
    return input.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  };

  // Обробка зміни номера запчастини
  const handlePartNumberChange = (value: string) => {
    setPartNumber(value);
    handleFieldChange('partNumber', value); // Синхронізуємо з формою
    setIsUserEditing(true); // Позначаємо, що користувач редагує
    setFieldsLocked(false); // Розблоковуємо поля при редагуванні
    
    // Очищуємо автоматично заповнені поля при редагуванні номера
    if (selectedOEPart) {
      setFormData(prev => ({
        ...prev,
        partNumber: value,
        name: '',
        catalogNumber: '',
        crossNumbers: [],
        mountingSide: '',
        engineCode: '',
        gearboxCode: '',
        category: '',
        group: ''
      }));
      setPartFound(false);
      setSelectedOEPart(null);
    }
    
    // Нормалізуємо номер для пошуку
    const normalizedValue = normalizePartNumber(value);
    
    // Пошук тільки якщо користувач вводить новий текст
    if (normalizedValue.length >= 2) {
      searchOEParts(normalizedValue);
    } else {
      setOeSuggestions([]);
      setPartFound(false);
      setSelectedOEPart(null);
    }
  };


  // Вибір запчастини з OE бази
  const handleOEPartSelect = (oePart: OEPartData) => {
    setSelectedOEPart(oePart);
    setPartFound(true);
    setIsUserEditing(false); // Скидаємо прапор редагування
    setFieldsLocked(true); // Блокуємо автоматично заповнені поля
    
    // Оновлюємо номер запчастини на оригінальний з бази
    setPartNumber(oePart.partNumber);
    setFormData(prev => ({
      ...prev,
      partNumber: oePart.partNumber, // Оригінальний номер з бази (з дефісами)
      name: oePart.name,
      catalogNumber: oePart.catalogNumber || '',
      crossNumbers: oePart.crossNumbers || [],
      mountingSide: oePart.mountingSide || '',
      engineCode: oePart.engineCode || '',
      gearboxCode: oePart.gearboxCode || '',
      category: oePart.category || '',
      group: oePart.group || ''
    }));
    setOeSuggestions([]);
  };

  // Обробка зміни полів форми
  const handleFieldChange = (field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Стиснення зображення перед завантаженням (макс. 1920px, JPEG)
  const compressImage = async (file: File, maxSize = 1920, quality = 0.85): Promise<File> => {
    return new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          resolve(blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file);
        }, 'image/jpeg', quality);
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };

      img.src = objectUrl;
    });
  };

  // Обробка фотографування
  const handleCapture = async (file: File, dataUrl: string) => {
    const compressedFile = await compressImage(file);

    setUploadingImages(true);
    try {
      // Завантажуємо зображення на сервер
      const uploadFormData = new FormData();
      uploadFormData.append('image', compressedFile);

      const response = await fetch('/api/upload/image', {
        method: 'POST',
        credentials: 'include',
        body: uploadFormData,
      });

      if (!response.ok) {
        throw new Error('Помилка завантаження зображення');
      }

      const result = await response.json();
      
      // Додаємо URL зображення до форми
      setFormData(prev => ({
        ...prev,
        images: [...prev.images, result.url]
      }));
    } catch (error) {
      console.error('Помилка завантаження зображення:', error);
      // Якщо завантаження не вдалося, використовуємо base64 стиснутого файлу
      const reader = new FileReader();
      reader.onload = () => {
        setFormData(prev => ({
          ...prev,
          images: [...prev.images, reader.result as string]
        }));
      };
      reader.readAsDataURL(compressedFile);
    } finally {
      setUploadingImages(false);
    }
  };

  // Видалення зображення
  const handleRemoveImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  // Додавання запчастини
  const handleAdd = () => {
    if (!formData.partNumber.trim() || !formData.name.trim() || !formData.condition) {
      return;
    }

    const partData = {
      ...formData,
      price: formData.price.trim() === '' ? 0 : parseFloat(formData.price) || 0,
      crossNumbers: formData.crossNumbers.filter(num => num.trim())
    };

    onAdd(partData);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
        }
      }}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AddIcon color="primary" />
          <Typography variant="h6">
            {initialData ? 'Редагувати запчастину' : 'Додати запчастину'}
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 1 }}>
          {/* Пошук номера запчастини */}
          <Box>
            <Typography variant="subtitle2" gutterBottom>
              Номер запчастини (OE) *
            </Typography>
            <Box sx={{ position: 'relative' }}>
              <TextField
                value={partNumber}
                onChange={(e) => handlePartNumberChange(e.target.value)}
                placeholder="Введіть номер запчастини"
                fullWidth
                InputProps={{
                  endAdornment: isSearching ? <CircularProgress size={20} /> : <SearchIcon />
                }}
              />
              
              {/* Список пропозицій */}
              {oeSuggestions.length > 0 && (
                <Box sx={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  zIndex: 9999,
                  backgroundColor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 1,
                  mt: 0.5,
                  maxHeight: 200,
                  overflow: 'auto',
                  boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
                }}>
                  {oeSuggestions.map((suggestion, index) => (
                    <Box
                      key={index}
                      onClick={() => handleOEPartSelect(suggestion)}
                      sx={{
                        p: 2,
                        cursor: 'pointer',
                        '&:hover': {
                          backgroundColor: 'action.hover'
                        },
                        borderBottom: index < oeSuggestions.length - 1 ? '1px solid' : 'none',
                        borderColor: 'divider'
                      }}
                    >
                      <Typography variant="body2" fontWeight="bold">
                        {suggestion.partNumber}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {suggestion.name}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
            
            {searchError && (
              <Alert severity="error" sx={{ mt: 1 }}>
                {searchError}
              </Alert>
            )}
            
            {oeSuggestions.length > 0 && !partFound && (
              <Alert severity="info" sx={{ mt: 1 }}>
                🔍 Знайдено {oeSuggestions.length} запчастин(и)
              </Alert>
            )}
          </Box>

          <Divider />

          {/* Автоматично заповнені поля */}
          <Box>
            <Typography variant="subtitle2" gutterBottom color="primary">
              Автоматично заповнені поля з OE бази
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  label="Назва запчастини"
                  value={formData.name}
                  onChange={(e) => handleFieldChange('name', e.target.value)}
                  fullWidth
                  required
                  disabled={fieldsLocked}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Каталожний номер"
                  value={formData.catalogNumber}
                  onChange={(e) => handleFieldChange('catalogNumber', e.target.value)}
                  fullWidth
                  disabled={fieldsLocked}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Сторона монтажу"
                  value={formData.mountingSide}
                  onChange={(e) => handleFieldChange('mountingSide', e.target.value)}
                  fullWidth
                  disabled={fieldsLocked}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Код двигуна"
                  value={formData.engineCode}
                  onChange={(e) => handleFieldChange('engineCode', e.target.value)}
                  fullWidth
                  disabled={fieldsLocked}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Код коробки передач"
                  value={formData.gearboxCode}
                  onChange={(e) => handleFieldChange('gearboxCode', e.target.value)}
                  fullWidth
                  disabled={fieldsLocked}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Група"
                  value={formData.group}
                  onChange={(e) => handleFieldChange('group', e.target.value)}
                  fullWidth
                  disabled={fieldsLocked}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Підгрупа"
                  value={formData.category}
                  onChange={(e) => handleFieldChange('category', e.target.value)}
                  fullWidth
                  disabled={fieldsLocked}
                />
              </Grid>
              
              <Grid item xs={12}>
                <TextField
                  label="Крос-номери"
                  value={formData.crossNumbers.join(', ')}
                  onChange={(e) => handleFieldChange('crossNumbers', e.target.value.split(',').map(n => n.trim()).filter(n => n))}
                  fullWidth
                  placeholder="Введіть крос-номери через кому"
                  disabled={fieldsLocked}
                />
              </Grid>
            </Grid>
          </Box>

          <Divider />

          {/* Основні параметри */}
          <Box>
            <Typography variant="subtitle2" gutterBottom color="primary">
              Основні параметри
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Кількість"
                  type="number"
                  value={formData.quantity}
                  onChange={(e) => handleFieldChange('quantity', parseInt(e.target.value) || 1)}
                  fullWidth
                  required
                  inputProps={{
                    min: 1
                  }}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Ціна ($)"
                  type="number"
                  value={formData.price}
                  onChange={(e) => handleFieldChange('price', e.target.value)}
                  fullWidth
                  inputProps={{
                    min: 0,
                    step: 0.01
                  }}
                />
              </Grid>
              
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth required>
                  <InputLabel>Стан</InputLabel>
                  <Select
                    value={formData.condition}
                    onChange={(e) => handleFieldChange('condition', e.target.value)}
                    label="Стан"
                  >
                    <MenuItem value="used">Б/В</MenuItem>
                    <MenuItem value="new">Нова</MenuItem>
                  </Select>
                </FormControl>
              </Grid>

              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel>Оцінка стану</InputLabel>
                  <Select
                    value={formData.conditionAssessment}
                    onChange={(e) => handleFieldChange('conditionAssessment', e.target.value)}
                    label="Оцінка стану"
                  >
                    <MenuItem value="">
                      <em>Не вказано</em>
                    </MenuItem>
                    {assessmentOptions.map((name) => (
                      <MenuItem key={name} value={name}>
                        {name}
                      </MenuItem>
                    ))}
                    {formData.conditionAssessment &&
                      !assessmentOptions.includes(formData.conditionAssessment) && (
                        <MenuItem value={formData.conditionAssessment}>
                          {formData.conditionAssessment}
                        </MenuItem>
                      )}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
          </Box>

          <Divider />

          {/* Додаткові поля */}
          <Box>
            <Typography variant="subtitle2" gutterBottom>
              Додаткові поля
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Код фарби"
                  value={formData.paintCode}
                  onChange={(e) => handleFieldChange('paintCode', e.target.value)}
                  fullWidth
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Autocomplete
                  freeSolo
                  options={donorOptions}
                  value={formData.donorNumber}
                  onChange={(_, newValue) => {
                    if (typeof newValue === 'string') {
                      handleFieldChange('donorNumber', newValue);
                    } else {
                      handleFieldChange('donorNumber', newValue?.value || '');
                    }
                  }}
                  onInputChange={(_, newInputValue) => {
                    handleFieldChange('donorNumber', newInputValue);
                  }}
                  getOptionLabel={(option) => (typeof option === 'string' ? option : option.value)}
                  isOptionEqualToValue={(option, value) => {
                    const optionValue = typeof option === 'string' ? option : option.value;
                    const val = typeof value === 'string' ? value : value?.value || '';
                    return optionValue === val;
                  }}
                  renderOption={(props, option) => (
                    <li {...props} key={option.value}>
                      <Typography variant="body2">{option.label}</Typography>
                    </li>
                  )}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Номер донора"
                      placeholder="Оберіть донора зі списку (необов'язково)"
                      fullWidth
                    />
                  )}
                />
              </Grid>
              
              <Grid item xs={12}>
                <TextField
                  label="Опис"
                  multiline
                  rows={2}
                  value={formData.description}
                  onChange={(e) => handleFieldChange('description', e.target.value)}
                  fullWidth
                />
              </Grid>
              
              <Grid item xs={12}>
                <TextField
                  label="Примітки"
                  multiline
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => handleFieldChange('notes', e.target.value)}
                  fullWidth
                />
              </Grid>
            </Grid>
          </Box>

          {/* Секція зображень */}
          <Divider />
          <Box>
            <Typography variant="subtitle2" gutterBottom>
              Зображення запчастини
            </Typography>
            <Stack spacing={2}>
              {/* Кнопка відкриття камери */}
              <Button
                variant="outlined"
                startIcon={<CameraIcon />}
                onClick={() => setCameraOpen(true)}
                disabled={uploadingImages}
                fullWidth
                sx={{ mt: 1 }}
              >
                {uploadingImages ? 'Завантаження...' : 'Зробити фото'}
              </Button>

              {/* Галерея зображень */}
              {formData.images.length > 0 && (
                <Grid container spacing={1}>
                  {formData.images.map((imageUrl, index) => (
                    <Grid item xs={6} sm={4} key={index}>
                      <Box
                        sx={{
                          position: 'relative',
                          width: '100%',
                          paddingTop: '100%', // Квадратне співвідношення
                          borderRadius: 1,
                          overflow: 'hidden',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <img
                          src={imageUrl}
                          alt={`Зображення ${index + 1}`}
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                        <IconButton
                          size="small"
                          onClick={() => handleRemoveImage(index)}
                          sx={{
                            position: 'absolute',
                            top: 4,
                            right: 4,
                            bgcolor: 'rgba(0,0,0,0.5)',
                            color: 'white',
                            '&:hover': { bgcolor: 'rgba(0,0,0,0.7)' },
                          }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              )}
            </Stack>
          </Box>
        </Box>
      </DialogContent>
      
      <DialogActions sx={{ p: 3, pt: 1 }}>
        <Button
          onClick={onClose}
          color="inherit"
        >
          Скасувати
        </Button>
        <Button
          onClick={handleAdd}
          variant="contained"
          disabled={(() => {
            return !formData.partNumber.trim() || !formData.name.trim() || !formData.condition;
          })()}
          startIcon={<AddIcon />}
        >
          {initialData ? 'Зберегти зміни' : 'Додати запчастину'}
        </Button>
      </DialogActions>

      {/* Діалог камери */}
      <CameraCapture
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCapture}
        multiple={true}
        maxImages={10}
      />
    </Dialog>
  );
}
