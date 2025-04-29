'use client';

import { useState, useEffect } from 'react';
import {
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Grid,
  SelectChangeEvent,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { Part } from '@/app/types';

interface Brand {
  _id: string;
  name: string;
  models: { name: string }[];
}

interface PartFormData {
  name: string;
  brand: string;
  model: string;
  year: string;
  engine: string;
  itemNumber: string;
  price: string;
  stock: string;
  manufacturer: string;
  crossNumber: string;
}

const initialFormData: PartFormData = {
  name: '',
  brand: '',
  model: '',
  year: '',
  engine: '',
  itemNumber: '',
  price: '',
  stock: '',
  manufacturer: '',
  crossNumber: '',
};

interface AddPartFormProps {
  onSubmit: (part: Part) => Promise<void>;
}

export default function AddPartForm({ onSubmit }: AddPartFormProps) {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState<PartFormData>(initialFormData);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchBrands();
  }, []);

  const fetchBrands = async () => {
    try {
      const response = await fetch('/api/brands');
      const data = await response.json();
      setBrands(data);
    } catch (error) {
      console.error('Error fetching brands:', error);
    }
  };

  const handleOpen = () => setOpen(true);
  const handleClose = () => {
    setOpen(false);
    setFormData(initialFormData);
    setError(null);
  };

  const handleTextChange = (field: keyof PartFormData) => (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    setFormData({ ...formData, [field]: event.target.value });
  };

  const handleBrandChange = (event: any) => {
    const brandId = event.target.value;
    setFormData({ ...formData, brand: brandId, model: '' });
    const brand = brands.find((b) => b._id === brandId);
    setSelectedBrand(brand || null);
  };

  const handleSelectChange = (field: keyof PartFormData) => (event: any) => {
    setFormData({ ...formData, [field]: event.target.value });
  };

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);

    try {
      const part: Part = {
        name: formData.name,
        brand: formData.brand,
        model: formData.model,
        year: formData.year,
        itemNumber: formData.itemNumber,
        price: parseFloat(formData.price) || 0,
        quantity: parseInt(formData.stock) || 0,
        manufacturer: formData.manufacturer,
        compatibility: formData.crossNumber ? [formData.crossNumber] : undefined
      };

      await onSubmit(part);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while adding the part');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        variant="contained"
        color="primary"
        startIcon={<AddIcon />}
        onClick={handleOpen}
      >
        Додати запчастину
      </Button>

      <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
        <DialogTitle>Додати нову запчастину</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                label="Назва запчастини"
                fullWidth
                value={formData.name}
                onChange={handleTextChange('name')}
              />
            </Grid>
            
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Марка авто</InputLabel>
                <Select
                  value={formData.brand}
                  onChange={handleBrandChange}
                  label="Марка авто"
                >
                  {brands.map((brand) => (
                    <MenuItem key={brand._id} value={brand._id}>
                      {brand.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Модель</InputLabel>
                <Select
                  value={formData.model}
                  onChange={handleSelectChange('model')}
                  label="Модель"
                  disabled={!selectedBrand}
                >
                  {selectedBrand?.models.map((model) => (
                    <MenuItem key={model.name} value={model.name}>
                      {model.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Рік випуску"
                fullWidth
                type="number"
                value={formData.year}
                onChange={handleTextChange('year')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Двигун"
                fullWidth
                value={formData.engine}
                onChange={handleTextChange('engine')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Номер запчастини"
                fullWidth
                value={formData.itemNumber}
                onChange={handleTextChange('itemNumber')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Ціна"
                fullWidth
                type="number"
                value={formData.price}
                onChange={handleTextChange('price')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Кількість на складі"
                fullWidth
                type="number"
                value={formData.stock}
                onChange={handleTextChange('stock')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Виробник"
                fullWidth
                value={formData.manufacturer}
                onChange={handleTextChange('manufacturer')}
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                label="Крос номер"
                fullWidth
                value={formData.crossNumber}
                onChange={handleTextChange('crossNumber')}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Скасувати</Button>
          <Button 
            onClick={handleSubmit}
            variant="contained"
            color="primary"
            disabled={loading}
          >
            {loading ? 'Додавання...' : 'Додати'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
} 