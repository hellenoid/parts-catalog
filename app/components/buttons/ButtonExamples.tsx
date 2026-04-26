'use client';

import React, { useState } from 'react';
import { Box, Typography, Paper, Grid, Divider } from '@mui/material';
import {
  LoginButton,
  LogoutButton,
  SubmitButton,
  SaveButton,
  AddButton,
  EditButton,
  DeleteButton,
  DownloadButton,
  UploadButton,
  SearchButton,
  RefreshButton,
  ConfirmButton,
  CancelButton,
  CustomButton,
  Buttons,
} from './index';

export const ButtonExamples: React.FC = () => {
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  const handleButtonClick = (buttonType: string) => {
    setLoadingStates(prev => ({ ...prev, [buttonType]: true }));
    
    // Симуляція асинхронної операції
    setTimeout(() => {
      setLoadingStates(prev => ({ ...prev, [buttonType]: false }));
    }, 2000);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Приклади кнопок системи
      </Typography>
      
      <Grid container spacing={3}>
        {/* Основні кнопки */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Основні кнопки
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <LoginButton 
                loading={loadingStates.login}
                onClick={() => handleButtonClick('login')}
              />
              
              <LogoutButton 
                loading={loadingStates.logout}
                onClick={() => handleButtonClick('logout')}
              />
              
              <SubmitButton 
                text="Відправити форму"
                loading={loadingStates.submit}
                onClick={() => handleButtonClick('submit')}
              />
              
              <SaveButton 
                loading={loadingStates.save}
                onClick={() => handleButtonClick('save')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кнопки дій */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Кнопки дій
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <AddButton 
                loading={loadingStates.add}
                onClick={() => handleButtonClick('add')}
              />
              
              <EditButton 
                loading={loadingStates.edit}
                onClick={() => handleButtonClick('edit')}
              />
              
              <DeleteButton 
                loading={loadingStates.delete}
                onClick={() => handleButtonClick('delete')}
              />
              
              <SearchButton 
                loading={loadingStates.search}
                onClick={() => handleButtonClick('search')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кнопки файлів */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Кнопки файлів
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <DownloadButton 
                loading={loadingStates.download}
                onClick={() => handleButtonClick('download')}
              />
              
              <UploadButton 
                loading={loadingStates.upload}
                onClick={() => handleButtonClick('upload')}
              />
              
              <RefreshButton 
                loading={loadingStates.refresh}
                onClick={() => handleButtonClick('refresh')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кнопки підтвердження */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Кнопки підтвердження
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <ConfirmButton 
                loading={loadingStates.confirm}
                onClick={() => handleButtonClick('confirm')}
              />
              
              <CancelButton 
                loading={loadingStates.cancel}
                onClick={() => handleButtonClick('cancel')}
              />
            </Box>
          </Paper>
        </Grid>

        {/* Кастомні кнопки */}
        <Grid item xs={12}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Кастомні кнопки
            </Typography>
            
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <CustomButton
                type="primary"
                text="Кастомна кнопка 1"
                loading={loadingStates.custom1}
                onClick={() => handleButtonClick('custom1')}
              />
              
              <CustomButton
                type="success"
                text="Кастомна кнопка 2"
                loading={loadingStates.custom2}
                onClick={() => handleButtonClick('custom2')}
                size="large"
              />
              
              <CustomButton
                type="warning"
                text="Кастомна кнопка 3"
                loading={loadingStates.custom3}
                onClick={() => handleButtonClick('custom3')}
                variant="outlined"
              />
              
              <CustomButton
                type="error"
                text="Кастомна кнопка 4"
                loading={loadingStates.custom4}
                onClick={() => handleButtonClick('custom4')}
                variant="text"
              />
            </Box>
          </Paper>
        </Grid>

        {/* Використання через Buttons об'єкт */}
        <Grid item xs={12}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Використання через Buttons об'єкт
            </Typography>
            
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <Buttons.Login 
                loading={loadingStates.buttonsLogin}
                onClick={() => handleButtonClick('buttonsLogin')}
              />
              
              <Buttons.Save 
                loading={loadingStates.buttonsSave}
                onClick={() => handleButtonClick('buttonsSave')}
              />
              
              <Buttons.Delete 
                loading={loadingStates.buttonsDelete}
                onClick={() => handleButtonClick('buttonsDelete')}
                size="small"
              />
              
              <Buttons.Custom
                type="secondary"
                text="Через Buttons.Custom"
                loading={loadingStates.buttonsCustom}
                onClick={() => handleButtonClick('buttonsCustom')}
              />
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default ButtonExamples;
