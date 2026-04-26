'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  AppBar,
  Toolbar,
  Paper,
  TableContainer,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  CircularProgress,
  IconButton,
  Collapse,
  Snackbar,
  Alert
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon
} from '@mui/icons-material';
import { ADMIN_PAGE_CONFIG, ADMIN_PAGE_UTILS, usePagination, useSearch } from '../lib/admin-page-config';

interface AdminTablePageProps {
  title: string;
  userPermissions?: any;
  permissionsLoading?: boolean;
  children: React.ReactNode;
  searchComponent?: React.ReactNode;
  actionButtons?: React.ReactNode;
  tableHeaders: string[];
  data: any[];
  loading: boolean;
  onLoadMore?: () => void;
  renderTableRow: (item: any, index: number) => React.ReactNode;
  noDataMessage?: string;
}

const AdminTablePage: React.FC<AdminTablePageProps> = ({
  title,
  userPermissions,
  permissionsLoading = false,
  children,
  searchComponent,
  actionButtons,
  tableHeaders,
  data,
  loading,
  onLoadMore,
  renderTableRow,
  noDataMessage = 'Немає даних'
}) => {
  const { isSearchExpanded, toggleSearchExpansion } = useSearch();
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' | 'info' });

  // Перевірка дозволів
  if (permissionsLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!userPermissions?.tools) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Typography variant="h6" color="error">
          Доступ заборонено. Необхідний дозвіл "Інструменти".
        </Typography>
      </Box>
    );
  }

  // Infinite scroll
  useEffect(() => {
    const handleScroll = () => {
      const tableContainer = document.getElementById('admin-table-container');
      if (tableContainer && onLoadMore) {
        const { scrollTop, scrollHeight, clientHeight } = tableContainer;
        if (scrollHeight - scrollTop <= clientHeight + ADMIN_PAGE_CONFIG.pagination.loadMoreThreshold) {
          onLoadMore();
        }
      }
    };

    const tableContainer = document.getElementById('admin-table-container');
    if (tableContainer) {
      tableContainer.addEventListener('scroll', handleScroll);
      return () => tableContainer.removeEventListener('scroll', handleScroll);
    }
  }, [onLoadMore]);

  return (
    <Box sx={ADMIN_PAGE_CONFIG.containerStyles}>
      {/* Заголовок */}
      <AppBar position="static" sx={ADMIN_PAGE_CONFIG.appBarStyles}>
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            {title}
          </Typography>
        </Toolbar>
      </AppBar>

      {/* Основний контент */}
      <Container maxWidth="xl" sx={ADMIN_PAGE_CONFIG.contentStyles}>
        <Paper sx={ADMIN_PAGE_CONFIG.paperStyles}>
          {/* Пошук - десктопна версія */}
          {searchComponent && (
            <Box sx={ADMIN_PAGE_CONFIG.searchStyles}>
              {searchComponent}
            </Box>
          )}

          {/* Кнопка розгортання пошуку - мобільна версія */}
          {searchComponent && (
            <Box sx={ADMIN_PAGE_CONFIG.mobileSearchStyles}>
              <IconButton onClick={toggleSearchExpansion} size="small">
                {isSearchExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                <Typography variant="body2" sx={{ ml: 1 }}>
                  {isSearchExpanded ? 'Приховати пошук' : 'Показати пошук'}
                </Typography>
              </IconButton>
            </Box>
          )}

          {/* Розгорнутий пошук - мобільна версія */}
          {searchComponent && (
            <Collapse in={isSearchExpanded}>
              <Box sx={ADMIN_PAGE_CONFIG.expandedSearchStyles}>
                {searchComponent}
              </Box>
            </Collapse>
          )}

          {/* Кнопки дій */}
          {actionButtons && (
            <Box sx={ADMIN_PAGE_CONFIG.actionButtonsStyles}>
              {actionButtons}
            </Box>
          )}

          {/* Таблиця */}
          <TableContainer 
            id="admin-table-container"
            sx={ADMIN_PAGE_CONFIG.tableContainerStyles}
          >
            <Table stickyHeader>
              <TableHead>
                <TableRow>
                  {tableHeaders.map((header, index) => (
                    <TableCell key={index}>{header}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={tableHeaders.length} align="center">
                      <Box sx={ADMIN_PAGE_CONFIG.loadingStyles}>
                        <CircularProgress />
                      </Box>
                    </TableCell>
                  </TableRow>
                ) : data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={tableHeaders.length} align="center">
                      <Box sx={ADMIN_PAGE_CONFIG.noDataStyles}>
                        <Typography variant="body2" color="text.secondary">
                          {noDataMessage}
                        </Typography>
                      </Box>
                    </TableCell>
                  </TableRow>
                ) : (
                  data.map((item, index) => 
                    renderTableRow(item, index)
                  )
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      </Container>

      {/* Додатковий контент (форми, діалоги тощо) */}
      {children}

      {/* Snackbar для повідомлень */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        sx={{ top: 16 }}
      >
        <Alert severity={snackbar.severity}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default AdminTablePage;
