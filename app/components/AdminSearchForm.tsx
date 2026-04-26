'use client';

import React from 'react';
import {
  Box,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Grid
} from '@mui/material';
import { Search as SearchIcon, Refresh as RefreshIcon } from '@mui/icons-material';

interface AdminSearchFormProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit?: () => void;
  onRefresh?: () => void;
  categories?: Array<{ _id: string; nameUA: string; nameRU: string }>;
  groups?: Array<{ _id: string; nameUA: string; nameRU: string }>;
  selectedCategory?: string;
  selectedGroup?: string;
  onCategoryChange?: (value: string) => void;
  onGroupChange?: (value: string) => void;
  loading?: boolean;
  showCategories?: boolean;
  showGroups?: boolean;
}

const AdminSearchForm: React.FC<AdminSearchFormProps> = ({
  searchTerm,
  onSearchChange,
  onSearchSubmit,
  onRefresh,
  categories = [],
  groups = [],
  selectedCategory = '',
  selectedGroup = '',
  onCategoryChange,
  onGroupChange,
  loading = false,
  showCategories = true,
  showGroups = true
}) => {
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit();
    }
  };

  return (
    <Box component="form" onSubmit={handleSearchSubmit}>
      <Grid container spacing={2} alignItems="center">
        {/* Пошук */}
        <Grid item xs={12} md={4}>
          <TextField
            fullWidth
            label="Пошук"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            InputProps={{
              startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
            }}
            size="small"
          />
        </Grid>

        {/* Категорії */}
        {showCategories && (
          <Grid item xs={12} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Категорія</InputLabel>
              <Select
                value={selectedCategory}
                onChange={(e) => onCategoryChange?.(e.target.value)}
                label="Категорія"
              >
                <MenuItem value="">
                  <em>Всі категорії</em>
                </MenuItem>
                {categories.map((category) => (
                  <MenuItem key={category._id} value={category.nameUA}>
                    {category.nameUA}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        )}

        {/* Групи */}
        {showGroups && (
          <Grid item xs={12} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Група</InputLabel>
              <Select
                value={selectedGroup}
                onChange={(e) => onGroupChange?.(e.target.value)}
                label="Група"
              >
                <MenuItem value="">
                  <em>Всі групи</em>
                </MenuItem>
                {groups.map((group) => (
                  <MenuItem key={group._id} value={group.nameUA}>
                    {group.nameUA}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        )}

        {/* Кнопка оновлення */}
        <Grid item xs={12} md={2}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={onRefresh}
            disabled={loading}
            size="small"
          >
            Оновити
          </Button>
        </Grid>
      </Grid>
    </Box>
  );
};

export default AdminSearchForm;
