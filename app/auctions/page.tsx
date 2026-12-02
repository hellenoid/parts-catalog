'use client';

import React, { useState, useEffect } from 'react';
import ToolGuard from '../components/ToolGuard';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Chip,
  Alert,
  Skeleton,
  useTheme,
  useMediaQuery,
  Tooltip,
  Autocomplete
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CloseIcon from '@mui/icons-material/Close';
import SaveIcon from '@mui/icons-material/Save';
import AssessmentIcon from '@mui/icons-material/Assessment';
import { formatDate } from '../lib/date-utils';
import { useNotificationContext } from '../contexts/NotificationContext';
import ErrorBoundary from '../components/ErrorBoundary';

interface Auction {
  _id: string;
  carMake: string;
  carModel: string;
  carYear: number;
  carVin: string;
  auctionName: string;
  lotNumber: string;
  winDate: string;
  winPrice: number;
  userId: any; // Використовуємо any для уникнення проблем з типами
  userName: string;
  rewardAmount: number;
  rewardCurrency: string;
  rewardStatus: 'pending' | 'paid';
  paidDate?: string;
  containerNumber?: string;
  engineVolume?: string;
  createdAt: string;
  updatedAt: string;
}

interface User {
  _id: string;
  name: string;
  email: string;
}

interface ReportData {
  userId: string;
  userName: string;
  totalRewardUSD: number;
  totalRewardUAH: number;
  totalCars: number;
  auctions: Auction[];
}

function AuctionsPageContent() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAuction, setEditingAuction] = useState<Auction | null>(null);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [reportData, setReportData] = useState<ReportData[]>([]);
  const { showNotification } = useNotificationContext();

  const [formData, setFormData] = useState({
    carMake: '',
    carModel: '',
    carYear: '',
    carVin: '',
    auctionName: '',
    lotNumber: '',
    winDate: '',
    winPrice: 0,
    userId: '',
    rewardAmount: 0,
    rewardCurrency: 'USD',
    containerNumber: '',
    engineVolume: ''
  });

  // Стани для автодоповнення
  const [carMakes, setCarMakes] = useState<string[]>([]);
  const [carModels, setCarModels] = useState<string[]>([]);
  const [engineVolumes, setEngineVolumes] = useState<string[]>([]);
  const [carYears, setCarYears] = useState<string[]>([]);
  const [auctionNames, setAuctionNames] = useState<string[]>([]);

  useEffect(() => {
    document.title = 'Аукціони - Каталог AT';
    fetchAuctions();
    fetchUsers();
  }, []);

  // Додатковий useEffect для початкового завантаження даних
  useEffect(() => {
    // Якщо дані ще не завантажені, завантажуємо їх
    if (auctions.length === 0 && !loading) {
      fetchAuctions();
    }
  }, [auctions.length, loading]);

  const fetchAuctions = async () => {
    try {
      const response = await fetch('/api/auctions', { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        const auctionsData = data.auctions || [];
        // Сортуємо за датою аукціону (свіжіші зверху)
        const sortedAuctions = auctionsData.sort((a: Auction, b: Auction) => {
          const dateA = a.winDate ? new Date(a.winDate).getTime() : 0;
          const dateB = b.winDate ? new Date(b.winDate).getTime() : 0;
          return dateB - dateA; // Спадаючий порядок
        });
        setAuctions(sortedAuctions);
        
        // Заповнюємо масиви для автодоповнення з відсортованих даних
        const makes = [...new Set(sortedAuctions.map((a: Auction) => a.carMake).filter(Boolean))] as string[];
        const models = [...new Set(sortedAuctions.map((a: Auction) => a.carModel).filter(Boolean))] as string[];
        const volumes = [...new Set(sortedAuctions.map((a: Auction) => a.engineVolume).filter(Boolean))] as string[];
        const years = [...new Set(sortedAuctions.map((a: Auction) => String(a.carYear)).filter(Boolean))] as string[];
        const auctionNamesList = [...new Set(sortedAuctions.map((a: Auction) => a.auctionName).filter(Boolean))] as string[];
        
        setCarMakes(makes.sort());
        setCarModels(models.sort());
        setEngineVolumes(volumes.sort());
        setCarYears(years.sort());
        setAuctionNames(auctionNamesList.sort());
      } else {
        showNotification('Помилка завантаження даних аукціонів', 'error');
      }
    } catch (error) {
      console.error('Fetch auctions error:', error);
      showNotification('Помилка з\'єднання з сервером', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch('/api/auction-users', { 
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        }
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      } else {
        console.error('Failed to load users:', response.status);
        const errorData = await response.json();
        console.error('Error response:', errorData);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      carMake: '',
      carModel: '',
      carYear: '',
      carVin: '',
      auctionName: '',
      lotNumber: '',
      winDate: '',
      winPrice: 0,
      userId: '',
      rewardAmount: 0,
      rewardCurrency: 'USD',
      containerNumber: '',
      engineVolume: ''
    });
  };

  const handleSave = async () => {
    try {
      // Перевірка на порожнього користувача
      if (!formData.userId) {
        showNotification('Будь ласка, оберіть користувача', 'warning');
        return;
      }
      
      // Перевірка VIN - має бути порожнім або рівно 17 символів
      if (formData.carVin !== '' && formData.carVin.length !== 17) {
        showNotification('VIN має містити рівно 17 символів або бути порожнім', 'warning');
        return;
      }
      
      // Перетворюємо carYear в число для MongoDB
      const dataToSave = {
        ...formData,
        carYear: formData.carYear ? parseInt(formData.carYear, 10) : new Date().getFullYear()
      };
      
      // Створюємо фінальний об'єкт для відправки
      let finalData: any = dataToSave;
      
      // Додаємо ID для PUT запиту
      if (editingAuction) {
        finalData = {
          ...dataToSave,
          id: editingAuction._id
        };
      }
      
      const url = editingAuction ? '/api/auctions' : '/api/auctions';
      const method = editingAuction ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(finalData),
      });

      if (response.ok) {
        showNotification(editingAuction ? 'Аукціон оновлено успішно' : 'Аукціон додано успішно', 'success');
        setDialogOpen(false);
        setEditingAuction(null);
        resetForm();
        fetchAuctions();
      } else {
        const errorData = await response.json();
        console.error('Save error response:', errorData);
        showNotification('Помилка збереження аукціону', 'error');
      }
    } catch (error) {
      console.error('Save error:', error);
      showNotification('Помилка з\'єднання з сервером', 'error');
    }
  };

  const handleEdit = (auction: Auction) => {
    // Універсальний спосіб отримання ID користувача
    const getUserId = (userId: any): string => {
      if (typeof userId === 'string') {
        return userId;
      }
      if (userId && typeof userId === 'object' && userId._id) {
        return userId._id.toString();
      }
      return '';
    };
    
    setEditingAuction(auction);
    const formDataForEdit = {
      carMake: auction.carMake,
      carModel: auction.carModel,
      carYear: String(auction.carYear), // Перетворюємо число в рядок для форми
      carVin: auction.carVin,
      auctionName: auction.auctionName,
      lotNumber: auction.lotNumber,
      winDate: auction.winDate ? new Date(auction.winDate).toISOString().split('T')[0] : '',
      winPrice: auction.winPrice,
      userId: getUserId(auction.userId),
      rewardAmount: auction.rewardAmount,
      rewardCurrency: auction.rewardCurrency,
      containerNumber: auction.containerNumber || '',
      engineVolume: auction.engineVolume || ''
    };
    
    setFormData(formDataForEdit);
    
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Ви впевнені, що хочете видалити цей аукціон?')) {
      try {
        const response = await fetch(`/api/auctions/${id}`, {
          method: 'DELETE',
          credentials: 'include',
        });

        if (response.ok) {
          showNotification('Аукціон видалено успішно', 'success');
          fetchAuctions();
        } else {
          showNotification('Помилка видалення аукціону', 'error');
        }
      } catch (error) {
        showNotification('Помилка з\'єднання з сервером', 'error');
      }
    }
  };

  const getPriceTooltip = (auction: Auction) => {
    return `Оплата ${auction.carMake} ${auction.carModel} ${auction.engineVolume || ''} ${auction.carYear} ${auction.carVin}, контейнер ${auction.containerNumber || ''}`;
  };

  const generateReport = () => {
    if (!reportStartDate || !reportEndDate) {
      showNotification('Будь ласка, оберіть початкову та кінцеву дату', 'warning');
      return;
    }

    const start = new Date(reportStartDate);
    const end = new Date(reportEndDate);
    end.setHours(23, 59, 59, 999);

    // Фільтруємо аукціони за періодом
    const filteredAuctions = auctions.filter(auction => {
      if (!auction.winDate) return false;
      const winDate = new Date(auction.winDate);
      return winDate >= start && winDate <= end;
    });

    // Групуємо за відповідальними
    const groupedByUser = new Map<string, ReportData>();

    filteredAuctions.forEach(auction => {
      const getUserId = (userId: any): string => {
        if (typeof userId === 'string') return userId;
        if (userId && typeof userId === 'object' && userId._id) return userId._id.toString();
        return 'unknown';
      };

      const userId = getUserId(auction.userId);
      const userName = auction.userName || 'Не вказано';

      if (!groupedByUser.has(userId)) {
        groupedByUser.set(userId, {
          userId,
          userName,
          totalRewardUSD: 0,
          totalRewardUAH: 0,
          totalCars: 0,
          auctions: []
        });
      }

      const userData = groupedByUser.get(userId)!;
      userData.totalCars += 1;
      userData.auctions.push(auction);

      if (auction.rewardCurrency === 'USD') {
        userData.totalRewardUSD += auction.rewardAmount;
      } else if (auction.rewardCurrency === 'UAH') {
        userData.totalRewardUAH += auction.rewardAmount;
      }
    });

    setReportData(Array.from(groupedByUser.values()));
  };

  const handleOpenReportDialog = () => {
    // Встановлюємо поточний місяць за замовчуванням
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    setReportStartDate(firstDay.toISOString().split('T')[0]);
    setReportEndDate(lastDay.toISOString().split('T')[0]);
    setReportData([]);
    setReportDialogOpen(true);
  };

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Skeleton variant="rectangular" width="100%" height={400} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Typography variant="h4" component="h1">
          Аукціони (виграні машини)
        </Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<AssessmentIcon />}
            onClick={handleOpenReportDialog}
          >
            Звіт
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setEditingAuction(null);
              resetForm();
              setDialogOpen(true);
            }}
          >
            Додати аукціон
          </Button>
        </Box>
      </Box>

      <Paper sx={{ width: '100%', overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 800 }}>
          <Table stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Дата аукціону</TableCell>
                <TableCell>Автомобіль</TableCell>
                <TableCell>Aукціон</TableCell>
                <TableCell>Поставка</TableCell>
                <TableCell>Ціна виграшу</TableCell>
                <TableCell>Винагорода</TableCell>
                <TableCell>Дії</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {auctions.map((auction) => (
                <TableRow key={auction._id}>
                  <TableCell>
                    {formatDate(auction.winDate)}
                  </TableCell>
                  <TableCell>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                        {auction.carMake} {auction.carModel} {auction.engineVolume || ''} {auction.carYear}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {auction.carVin}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box>
                      <Typography variant="body2">
                        {auction.auctionName}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Lot: {auction.lotNumber}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    {auction.containerNumber ? `Контейнер ${auction.containerNumber}` : '-'}
                  </TableCell>
                  <TableCell>
                    <Tooltip title={getPriceTooltip(auction)}>
                      <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                        ${auction.winPrice.toLocaleString('uk-UA')}
                      </Typography>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                        {auction.rewardCurrency === 'USD' 
                          ? `$${auction.rewardAmount.toLocaleString('uk-UA')}` 
                          : `${auction.rewardAmount.toLocaleString('uk-UA')} ${auction.rewardCurrency}`
                        }
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {auction.userName}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <IconButton
                        size="small"
                        onClick={() => handleEdit(auction)}
                        title="Редагувати"
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleDelete(auction._id)}
                        title="Видалити"
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Dialog
        open={dialogOpen}
        onClose={() => {}}
        maxWidth="md"
        fullWidth
        disableEscapeKeyDown
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {editingAuction ? 'Редагувати аукціон' : 'Додати аукціон'}
          <IconButton
            onClick={() => setDialogOpen(false)}
            sx={{ ml: 2 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
            <Typography variant="h6">Інформація про автомобіль</Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} md={3}>
                <Autocomplete
                  freeSolo
                  options={carMakes}
                  value={formData.carMake || null}
                  onChange={(_, newValue) => {
                    setFormData(prev => ({
                      ...prev,
                      carMake: newValue || ''
                    }));
                  }}
                  onInputChange={(_, newInputValue) => {
                    setFormData(prev => ({
                      ...prev,
                      carMake: newInputValue || ''
                    }));
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      label="Марка"
                      autoComplete="off"
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <Autocomplete
                  freeSolo
                  options={carModels}
                  value={formData.carModel || null}
                  onChange={(_, newValue) => {
                    setFormData(prev => ({
                      ...prev,
                      carModel: newValue || ''
                    }));
                  }}
                  onInputChange={(_, newInputValue) => {
                    setFormData(prev => ({
                      ...prev,
                      carModel: newInputValue || ''
                    }));
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      label="Модель"
                      autoComplete="off"
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <Autocomplete
                  freeSolo
                  options={engineVolumes}
                  value={formData.engineVolume || null}
                  onChange={(_, newValue) => {
                    setFormData(prev => ({
                      ...prev,
                      engineVolume: newValue || ''
                    }));
                  }}
                  onInputChange={(_, newInputValue) => {
                    setFormData(prev => ({
                      ...prev,
                      engineVolume: newInputValue || ''
                    }));
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      label="Об'єм двигуна"
                      autoComplete="off"
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <Autocomplete
                  freeSolo
                  options={carYears}
                  value={formData.carYear || null}
                  onChange={(_, newValue) => {
                    setFormData(prev => ({
                      ...prev,
                      carYear: newValue ? String(newValue) : ''
                    }));
                  }}
                  onInputChange={(_, newInputValue) => {
                    setFormData(prev => ({
                      ...prev,
                      carYear: newInputValue || ''
                    }));
                  }}
                  getOptionLabel={(option) => String(option)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      label="Рік"
                      autoComplete="off"
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={8}>
                <TextField
                  fullWidth
                  label="VIN"
                  value={formData.carVin}
                  onChange={(e) => {
                    const value = e.target.value;
                    // Дозволяємо тільки порожнє значення або рівно 17 символів
                    if (value === '' || value.length === 17) {
                      setFormData(prev => ({
                        ...prev,
                        carVin: value
                      }));
                    }
                  }}
                  inputProps={{
                    maxLength: 17,
                    style: { textTransform: 'uppercase' }
                  }}
                  error={formData.carVin !== '' && formData.carVin.length !== 17}
                  helperText={formData.carVin !== '' && formData.carVin.length !== 17 ? 'VIN має містити рівно 17 символів' : ''}
                  autoComplete="off"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  freeSolo
                  options={auctionNames}
                  value={formData.auctionName || null}
                  onChange={(_, newValue) => {
                    setFormData(prev => ({
                      ...prev,
                      auctionName: newValue || ''
                    }));
                  }}
                  onInputChange={(_, newInputValue) => {
                    setFormData(prev => ({
                      ...prev,
                      auctionName: newInputValue || ''
                    }));
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      label="Назва аукціону"
                      autoComplete="off"
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Номер лоту"
                  value={formData.lotNumber}
                  onChange={(e) => setFormData(prev => ({
                    ...prev,
                    lotNumber: e.target.value
                  }))}
                  autoComplete="off"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Дата виграшу"
                  type="date"
                  value={formData.winDate}
                  onChange={(e) => setFormData(prev => ({
                    ...prev,
                    winDate: e.target.value
                  }))}
                  InputLabelProps={{ shrink: true }}
                  autoComplete="off"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Ціна виграшу ($)"
                  type="number"
                  value={formData.winPrice}
                  onChange={(e) => setFormData(prev => ({
                    ...prev,
                    winPrice: parseFloat(e.target.value) || 0
                  }))}
                  autoComplete="off"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Номер контейнера"
                  value={formData.containerNumber}
                  onChange={(e) => setFormData(prev => ({
                    ...prev,
                    containerNumber: e.target.value
                  }))}
                  autoComplete="off"
                />
              </Grid>
            </Grid>

            <Typography variant="h6" sx={{ mt: 2 }}>Інформація про винагороду</Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Відповідальний</InputLabel>
                  <Select
                    value={formData.userId}
                    label="Відповідальний"
                    onChange={(e) => {
                      setFormData(prev => ({
                        ...prev,
                        userId: e.target.value
                      }));
                    }}
                  >
                    <MenuItem value="">
                      Не вказано
                    </MenuItem>
                    {users.length === 0 ? (
                      <MenuItem disabled>Користувачі не завантажені</MenuItem>
                    ) : (
                      users.map((user) => (
                        <MenuItem key={user._id} value={user._id}>
                          {user.name}
                        </MenuItem>
                      ))
                    )}
                  </Select>
                  {users.length === 0 && (
                    <Typography variant="caption" color="error" sx={{ mt: 1, display: 'block' }}>
                      Помилка: список користувачів порожній
                    </Typography>
                  )}
                </FormControl>
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField
                  fullWidth
                  label="Сума винагороди"
                  type="number"
                  value={formData.rewardAmount}
                  onChange={(e) => setFormData(prev => ({
                    ...prev,
                    rewardAmount: parseFloat(e.target.value) || 0
                  }))}
                  autoComplete="off"
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Валюта</InputLabel>
                  <Select
                    value={formData.rewardCurrency}
                    label="Валюта"
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      rewardCurrency: e.target.value
                    }))}
                  >
                    <MenuItem value="USD">USD</MenuItem>
                    <MenuItem value="UAH">UAH</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
            </Grid>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
              <Button
                variant="contained"
                startIcon={<SaveIcon />}
                onClick={handleSave}
              >
                Зберегти
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      <Dialog
        open={reportDialogOpen}
        onClose={() => setReportDialogOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Звіт по виграним авто
          <IconButton
            onClick={() => setReportDialogOpen(false)}
            sx={{ ml: 2 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 2 }}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-end' }}>
              <TextField
                label="Дата початку"
                type="date"
                value={reportStartDate}
                onChange={(e) => setReportStartDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ flex: 1 }}
              />
              <TextField
                label="Дата кінця"
                type="date"
                value={reportEndDate}
                onChange={(e) => setReportEndDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ flex: 1 }}
              />
              <Button
                variant="contained"
                onClick={generateReport}
              >
                Сформувати звіт
              </Button>
            </Box>

            {reportData.length > 0 && (
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Відповідальний</TableCell>
                      <TableCell align="right">Кількість авто</TableCell>
                      <TableCell align="right">Винагорода USD</TableCell>
                      <TableCell align="right">Винагорода UAH</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reportData.map((data) => (
                      <TableRow key={data.userId}>
                        <TableCell sx={{ fontWeight: 'bold' }}>
                          {data.userName}
                        </TableCell>
                        <TableCell align="right">
                          {data.totalCars}
                        </TableCell>
                        <TableCell align="right">
                          {data.totalRewardUSD > 0 ? `$${data.totalRewardUSD.toLocaleString('uk-UA')}` : '-'}
                        </TableCell>
                        <TableCell align="right">
                          {data.totalRewardUAH > 0 ? `${data.totalRewardUAH.toLocaleString('uk-UA')} UAH` : '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ backgroundColor: 'action.disabledBackground' }}>
                      <TableCell sx={{ fontWeight: 'bold' }}>
                        Всього
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                        {reportData.reduce((sum, data) => sum + data.totalCars, 0)}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                        {reportData.reduce((sum, data) => sum + data.totalRewardUSD, 0) > 0
                          ? `$${reportData.reduce((sum, data) => sum + data.totalRewardUSD, 0).toLocaleString('uk-UA')}`
                          : '-'}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                        {reportData.reduce((sum, data) => sum + data.totalRewardUAH, 0) > 0
                          ? `${reportData.reduce((sum, data) => sum + data.totalRewardUAH, 0).toLocaleString('uk-UA')} UAH`
                          : '-'}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {reportData.length === 0 && reportStartDate && reportEndDate && (
              <Alert severity="info">
                Нажаль, за обраний період не знайдено виграних авто
              </Alert>
            )}
          </Box>
        </DialogContent>
      </Dialog>
    </Box>
  );
}

export default function AuctionsPage() {
  return (
    <ToolGuard tool="auctions">
      <ErrorBoundary>
        <AuctionsPageContent />
      </ErrorBoundary>
    </ToolGuard>
  );
}
