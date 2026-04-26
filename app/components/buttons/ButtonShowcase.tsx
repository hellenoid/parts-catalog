'use client';

import React, { useState } from 'react';
import { Box, Typography, Paper, Grid, Divider, Container } from '@mui/material';
import { Buttons } from './index';

export const ButtonShowcase: React.FC = () => {
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  const handleButtonClick = (buttonType: string) => {
    setLoadingStates(prev => ({ ...prev, [buttonType]: true }));
    
    // Симуляція асинхронної операції
    setTimeout(() => {
      setLoadingStates(prev => ({ ...prev, [buttonType]: false }));
    }, 2000);
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h3" gutterBottom align="center">
        🎨 Система кнопок з анімаціями
      </Typography>
      
      <Typography variant="h6" color="text.secondary" align="center" sx={{ mb: 4 }}>
        Централізована система кнопок з унікальними тригерами та анімаціями
      </Typography>
      
      <Grid container spacing={4}>
        {/* Основні кнопки */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              🔐 Основні кнопки
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Buttons.Login 
                loading={loadingStates.login}
                onClick={() => handleButtonClick('login')}
              />
              
              <Buttons.Logout 
                loading={loadingStates.logout}
                onClick={() => handleButtonClick('logout')}
              />
              
              <Buttons.Submit 
                text="Відправити форму"
                loading={loadingStates.submit}
                onClick={() => handleButtonClick('submit')}
              />
              
              <Buttons.Save 
                loading={loadingStates.save}
                onClick={() => handleButtonClick('save')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кнопки дій */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              ⚡ Кнопки дій
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Buttons.Add 
                loading={loadingStates.add}
                onClick={() => handleButtonClick('add')}
              />
              
              <Buttons.Edit 
                loading={loadingStates.edit}
                onClick={() => handleButtonClick('edit')}
              />
              
              <Buttons.Delete 
                loading={loadingStates.delete}
                onClick={() => handleButtonClick('delete')}
              />
              
              <Buttons.Search 
                loading={loadingStates.search}
                onClick={() => handleButtonClick('search')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кнопки файлів */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              📁 Кнопки файлів
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Buttons.Download 
                loading={loadingStates.download}
                onClick={() => handleButtonClick('download')}
              />
              
              <Buttons.Upload 
                loading={loadingStates.upload}
                onClick={() => handleButtonClick('upload')}
              />
              
              <Buttons.Refresh 
                loading={loadingStates.refresh}
                onClick={() => handleButtonClick('refresh')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кнопки підтвердження */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              ✅ Кнопки підтвердження
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Buttons.Confirm 
                loading={loadingStates.confirm}
                onClick={() => handleButtonClick('confirm')}
              />
              
              <Buttons.Cancel 
                loading={loadingStates.cancel}
                onClick={() => handleButtonClick('cancel')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кастомні кнопки */}
        <Grid item xs={12}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              🎨 Кастомні кнопки
            </Typography>
            
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 3 }}>
              <Buttons.Custom
                type="primary"
                text="Основна кнопка"
                loading={loadingStates.custom1}
                onClick={() => handleButtonClick('custom1')}
              />
              
              <Buttons.Custom
                type="secondary"
                text="Другорядна кнопка"
                loading={loadingStates.custom2}
                onClick={() => handleButtonClick('custom2')}
              />
              
              <Buttons.Custom
                type="success"
                text="Успіх"
                loading={loadingStates.custom3}
                onClick={() => handleButtonClick('custom3')}
              />
              
              <Buttons.Custom
                type="warning"
                text="Попередження"
                loading={loadingStates.custom4}
                onClick={() => handleButtonClick('custom4')}
              />
              
              <Buttons.Custom
                type="error"
                text="Помилка"
                loading={loadingStates.custom5}
                onClick={() => handleButtonClick('custom5')}
              />
            </Box>

            <Divider sx={{ my: 3 }} />

            <Typography variant="h6" gutterBottom>
              Різні розміри та варіанти
            </Typography>
            
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
              <Buttons.Custom
                type="primary"
                text="Маленька"
                size="small"
                onClick={() => handleButtonClick('small')}
              />
              
              <Buttons.Custom
                type="primary"
                text="Середня"
                size="medium"
                onClick={() => handleButtonClick('medium')}
              />
              
              <Buttons.Custom
                type="primary"
                text="Велика"
                size="large"
                onClick={() => handleButtonClick('large')}
              />
              
              <Buttons.Custom
                type="primary"
                text="Contained"
                variant="contained"
                onClick={() => handleButtonClick('contained')}
              />
              
              <Buttons.Custom
                type="primary"
                text="Outlined"
                variant="outlined"
                onClick={() => handleButtonClick('outlined')}
              />
              
              <Buttons.Custom
                type="primary"
                text="Text"
                variant="text"
                onClick={() => handleButtonClick('text')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Інформація про систему */}
        <Grid item xs={12}>
          <Paper sx={{ p: 3, bgcolor: 'primary.light', color: 'primary.contrastText' }}>
            <Typography variant="h5" gutterBottom>
              🚀 Переваги системи
            </Typography>
            
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ Консистентний дизайн по всьому проекту
                </Typography>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ Вбудовані анімації та переходи
                </Typography>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ Автоматична індикація завантаження
                </Typography>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ TypeScript підтримка
                </Typography>
              </Grid>
              
              <Grid item xs={12} md={6}>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ Легка кастомізація
                </Typography>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ Готові компоненти для різних сценаріїв
                </Typography>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ Оптимізована продуктивність
                </Typography>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  ✅ Повна сумісність з Material-UI
                </Typography>
              </Grid>
            </Grid>
          </Paper>
        </Grid>
      </Grid>
    </Container>
  );
};

export default ButtonShowcase;
