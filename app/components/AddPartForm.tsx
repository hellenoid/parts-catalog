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
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';

interface Brand {
  _id: string;
  name: string;
  models: {
    name: string;
    years: {
      from: number;
      to: number;
    };
  }[];
}

interface PartFormData {
  name: string;
  brand: string;
  model: string;
  year: string;
  engine: string;
  partNumber: string;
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
  partNumber: '',
  price: '',
  stock: '',
  manufacturer: '',
  crossNumber: '',
};

export default function AddPartForm({ onAdd }: { onAdd: () => void }) {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState<PartFormData>(initialFormData);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);

  useEffect(() => {
    fetchBrands();
  }, []);

  const fetchBrands = async () => {
    try {
      const response = await fetch('/api/brands');
      if (response.ok) {
        const data = await response.json();
        setBrands(data);
      }
    } catch (error) {
      console.error('Помилка при отриманні марок:', error);
    }
  };

  const handleOpen = () => setOpen(true);
  const handleClose = () => {
    setOpen(false);
    setFormData(initialFormData);
    setSelectedBrand(null);
  };

  const handleChange = (field: keyof PartFormData) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({
      ...prev,
      [field]: event.target.value,
    }));
  };

  const handleBrandChange = (event: any) => {
    const brandId = event.target.value;
    const brand = brands.find(b => b._id === brandId);
    setSelectedBrand(brand || null);
    setFormData(prev => ({
      ...prev,
      brand: brandId,
      model: '',
    }));
  };

  const handleSubmit = async () => {
    try {
      const response = await fetch('/api/parts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        onAdd();
        handleClose();
      } else {
        console.error('Помилка при створенні запчастини');
      }
    } catch (error) {
      console.error('Помилка:', error);
    }
  };

  return (
    <>
      <Button
        variant="contained"
        color="primary"
        onClick={handleOpen}
        startIcon={<AddIcon />}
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
                onChange={handleChange('name')}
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
                  onChange={handleChange('model')}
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
                onChange={handleChange('year')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Двигун"
                fullWidth
                value={formData.engine}
                onChange={handleChange('engine')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Номер запчастини"
                fullWidth
                value={formData.partNumber}
                onChange={handleChange('partNumber')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Ціна"
                fullWidth
                type="number"
                value={formData.price}
                onChange={handleChange('price')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Кількість"
                fullWidth
                type="number"
                value={formData.stock}
                onChange={handleChange('stock')}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                label="Виробник"
                fullWidth
                value={formData.manufacturer}
                onChange={handleChange('manufacturer')}
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                label="Кросс-номер"
                fullWidth
                value={formData.crossNumber}
                onChange={handleChange('crossNumber')}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Скасувати</Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={!formData.name || !formData.brand || !formData.model}
          >
            Зберегти
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
} 