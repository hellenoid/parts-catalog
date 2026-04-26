'use client';

import React, { useState } from 'react';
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
  MenuItem
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';

interface CreateIncomingDialogProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: { name: string; comment?: string }) => void;
  existingNames: string[];
}

export default function CreateIncomingDialog({
  open,
  onClose,
  onCreate,
  existingNames
}: CreateIncomingDialogProps) {
  const [name, setName] = useState('');
  const [comment, setComment] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleClose = () => {
    setName('');
    setComment('');
    setIsCreating(false);
    onClose();
  };

  const handleCreate = async () => {
    if (!name.trim()) return;

    setIsCreating(true);
    try {
      await onCreate({
        name: name.trim(),
        comment: comment.trim() || undefined
      });
      handleClose();
    } catch (error) {
    } finally {
      setIsCreating(false);
    }
  };

  const handleNameChange = (event: any, newValue: string | null) => {
    if (typeof newValue === 'string') {
      setName(newValue);
    } else {
      setName('');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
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
            Створити нове надходження
          </Typography>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 1 }}>
          <Autocomplete
            freeSolo
            options={existingNames}
            value={name}
            onChange={handleNameChange}
            onInputChange={(event, newInputValue) => {
              setName(newInputValue);
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Назва надходження"
                placeholder="Введіть назву або оберіть зі списку"
                required
                fullWidth
                helperText="Можете ввести нову назву або обрати з існуючих"
              />
            )}
            renderOption={(props, option) => (
              <li {...props}>
                <Typography variant="body2">
                  {option}
                </Typography>
              </li>
            )}
          />

          <TextField
            label="Коментар (необов'язково)"
            placeholder="Додайте коментар до надходження"
            multiline
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            fullWidth
          />
        </Box>
      </DialogContent>
      
      <DialogActions sx={{ p: 3, pt: 1 }}>
        <Button
          onClick={handleClose}
          disabled={isCreating}
          color="inherit"
        >
          Скасувати
        </Button>
        <Button
          onClick={handleCreate}
          variant="contained"
          disabled={!name.trim() || isCreating}
          startIcon={<AddIcon />}
        >
          {isCreating ? 'Створення...' : 'Створити'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
