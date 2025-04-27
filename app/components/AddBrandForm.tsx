'use client';

import { useState } from 'react';
import {
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  IconButton,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';

interface Model {
  name: string;
  years: {
    from: number;
    to: number;
  };
}

interface BrandFormData {
  name: string;
  models: Model[];
}

export default function AddBrandForm({ onAdd }: { onAdd: () => void }) {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState<BrandFormData>({
    name: '',
    models: [],
  });
  const [modelName, setModelName] = useState('');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');

  const handleOpen = () => setOpen(true);
  const handleClose = () => {
    setOpen(false);
    setFormData({ name: '', models: [] });
  };

  const handleAddModel = () => {
    if (modelName && yearFrom && yearTo) {
      setFormData(prev => ({
        ...prev,
        models: [
          ...prev.models,
          {
            name: modelName,
            years: {
              from: parseInt(yearFrom),
              to: parseInt(yearTo),
            },
          },
        ],
      }));
      setModelName('');
      setYearFrom('');
      setYearTo('');
    }
  };

  const handleRemoveModel = (index: number) => {
    setFormData(prev => ({
      ...prev,
      models: prev.models.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async () => {
    try {
      const response = await fetch('/api/brands', {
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
        console.error('Помилка при створенні марки');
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
        Додати марку
      </Button>

      <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
        <DialogTitle>Додати нову марку автомобіля</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Назва марки"
            fullWidth
            value={formData.name}
            onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
          />

          <div style={{ marginTop: '20px' }}>
            <TextField
              label="Назва моделі"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              size="small"
              style={{ marginRight: '10px' }}
            />
            <TextField
              label="Рік від"
              type="number"
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
              size="small"
              style={{ width: '100px', marginRight: '10px' }}
            />
            <TextField
              label="Рік до"
              type="number"
              value={yearTo}
              onChange={(e) => setYearTo(e.target.value)}
              size="small"
              style={{ width: '100px', marginRight: '10px' }}
            />
            <Button
              variant="outlined"
              onClick={handleAddModel}
              disabled={!modelName || !yearFrom || !yearTo}
            >
              Додати модель
            </Button>
          </div>

          <List>
            {formData.models.map((model, index) => (
              <ListItem key={index}>
                <ListItemText
                  primary={model.name}
                  secondary={`${model.years.from} - ${model.years.to}`}
                />
                <ListItemSecondaryAction>
                  <IconButton
                    edge="end"
                    aria-label="delete"
                    onClick={() => handleRemoveModel(index)}
                  >
                    <DeleteIcon />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Скасувати</Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={!formData.name || formData.models.length === 0}
          >
            Зберегти
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
} 