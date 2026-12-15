'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  Fab,
  Badge,
  Popover,
  Box,
  Typography,
  List,
  ListItem,
  ListItemText,
  Chip,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  CircularProgress,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
} from '@mui/material';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CloseIcon from '@mui/icons-material/Close';
import InfoIcon from '@mui/icons-material/Info';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import TelegramIcon from '@mui/icons-material/Telegram';
import SyncIcon from '@mui/icons-material/Sync';
import ImportExportIcon from '@mui/icons-material/ImportExport';
import { formatDate } from '../lib/date-utils';
import ViberIcon from './ViberIcon';
import { useNotificationContext } from '../contexts/NotificationContext';

interface AttentionShipment {
  _id: string;
  documentNumber: string;
  status: string;
  recipientFullName?: string;
  recipientPhone?: string;
  datePayedKeeping?: string;
  daysUntilPaidStorage: number | null;
  orderNumbers: string[];
  reasons: ('refusal' | 'paidStorage')[];
}

interface ShipmentDetails {
  _id: string;
  documentNumber: string;
  status: string;
  statusCode?: number;
  senderName?: string;
  recipientFullName?: string;
  recipientPhone?: string;
  cityRecipient?: string;
  warehouseRecipientNumber?: string;
  announcedPrice?: number;
  documentCost?: number;
  cost?: number;
  dateCreated?: string;
  createdAt?: string;
  recipientDateTime?: string;
  datePayedKeeping?: string;
  dateReturnCargo?: string;
  lastCreatedOnTheBasisNumber?: string;
  orderNumbers?: string[];
  responsibleUser?: { _id: string; name: string };
  [key: string]: any;
}

interface OrderItem {
  itemNumber?: string;
  name?: string;
  brandModel?: string;
  quantity?: number;
  price?: number;
  price1?: number;
  price2?: number;
}

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 хвилин

function formatPaidStorageText(days: number | null): string {
  if (days === null) return '';
  if (days < 0) return `Платне зберігання вже йде (${Math.abs(days)} дн.)`;
  if (days === 0) return 'Платне зберігання сьогодні';
  if (days === 1) return 'Платне зберігання завтра';
  return `Платне зберігання через ${days} дн.`;
}

// Форматування чисел з пробілами — як на сторінці /shipments
function formatNumber(value: number): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

// Форматування номера ЕН у формат XX XXXX XXXX XXXX — як на сторінці /shipments
function formatDocumentNumber(docNumber: string): string {
  if (!docNumber) return '';
  const cleaned = docNumber.replace(/\D/g, '');
  if (cleaned.length <= 2) {
    return cleaned;
  } else if (cleaned.length <= 6) {
    return `${cleaned.slice(0, 2)} ${cleaned.slice(2)}`;
  } else if (cleaned.length <= 10) {
    return `${cleaned.slice(0, 2)} ${cleaned.slice(2, 6)} ${cleaned.slice(6)}`;
  } else {
    return `${cleaned.slice(0, 2)} ${cleaned.slice(2, 6)} ${cleaned.slice(6, 10)} ${cleaned.slice(10, 14)}`;
  }
}

function formatPhoneNumber(phone: string): string {
  if (!phone) return '';
  const cleaned = phone.replace(/\s/g, '').replace(/^\+/, '');
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length <= 2) {
    return digits;
  } else if (digits.length <= 5) {
    return `${digits.slice(0, 2)} ${digits.slice(2)}`;
  } else if (digits.length <= 8) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
  } else {
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 12)}`;
  }
}

function getItemTotal(item: OrderItem): number {
  const price1 = item.price1 ?? item.price ?? 0;
  const price2 = item.price2 ?? 0;
  return (price1 + price2) * (item.quantity || 0);
}

// Та сама логіка, що getStatusColor на сторінці /shipments
function getStatusColor(statusCode?: number, status?: string): 'error' | 'warning' | 'success' | 'info' | 'default' {
  const statusLower = status?.toLowerCase() || '';

  if (statusLower.includes('відмова')) return 'error';
  if (statusLower.includes('повернено') || statusLower.includes('відміна')) return 'error';
  if (statusLower.includes('прибув') || statusLower.includes('у відділенні') || statusLower.includes('на відділенні')) return 'warning';
  if (statusLower.includes('отримано') || statusLower.includes('доставлено') || statusLower.includes('видано')) return 'success';
  if (statusLower.includes('в дорозі') || statusLower.includes('прямує') || statusLower.includes('очікуйте') || statusLower.includes('у м.')) return 'info';

  if (statusCode === 7 || statusCode === 8) return 'success';
  if (statusCode === 9) return 'error';
  if (statusCode !== undefined && statusCode >= 2 && statusCode <= 6) return 'info';

  return 'default';
}

export default function ShipmentAttentionBadge() {
  const pathname = usePathname();
  const { showNotification } = useNotificationContext();
  const [shipments, setShipments] = useState<AttentionShipment[]>([]);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  // Чи потрібно зміщуватись вгору (напр., видима кнопка відмічених запчастин на /catalog)
  const [needsOffset, setNeedsOffset] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Діалог товарів замовлення
  const [orderItemsDialogOpen, setOrderItemsDialogOpen] = useState(false);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState('');
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loadingOrderItems, setLoadingOrderItems] = useState(false);

  // Діалог детальної інформації про відправку
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [shipmentDetails, setShipmentDetails] = useState<ShipmentDetails | null>(null);
  const [syncingDetails, setSyncingDetails] = useState(false);
  const [newShipmentStatus, setNewShipmentStatus] = useState<{ status: string; statusCode: number } | null>(null);

  const fetchAttentionShipments = useCallback(async () => {
    try {
      const response = await fetch('/api/shipments/attention', { credentials: 'include' });
      if (!response.ok) {
        setShipments([]);
        setLoaded(true);
        return;
      }
      const data = await response.json();
      setShipments(Array.isArray(data.shipments) ? data.shipments : []);
      setLoaded(true);
    } catch (error) {
      // Тиха помилка - не показуємо іконку при збої мережі
    }
  }, []);

  // Слухаємо подію видимості FAB «Відмічені запчастини» зі сторінки каталогу
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setNeedsOffset(!!detail?.visible);
    };
    window.addEventListener('catalog-parts-fab-visibility', handler);
    return () => window.removeEventListener('catalog-parts-fab-visibility', handler);
  }, []);

  useEffect(() => {
    if (pathname === '/login') {
      setShipments([]);
      setLoaded(false);
      return;
    }

    fetchAttentionShipments();

    intervalRef.current = setInterval(fetchAttentionShipments, POLL_INTERVAL_MS);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [pathname, fetchAttentionShipments]);

  const handleCopyDocumentNumber = async (documentNumber: string) => {
    try {
      await navigator.clipboard.writeText(documentNumber);
      showNotification(`Номер ${documentNumber} скопійовано`, 'success');
    } catch (error) {
      showNotification('Не вдалося скопіювати номер', 'error');
    }
  };

  const fetchNewShipmentStatus = async (docNumber: string) => {
    try {
      const params = new URLSearchParams({
        documentNumber: docNumber,
        includeAll: 'true',
        limit: '10',
      });
      const response = await fetch(`/api/shipments?${params}`, { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        const found = (data.shipments || []).find(
          (s: any) => s.documentNumber === docNumber
        );
        if (found) {
          setNewShipmentStatus({ status: found.status, statusCode: found.statusCode });
          return;
        }
      }
    } catch (error) {
      // Індикатор просто не відображатиметься
    }
    setNewShipmentStatus(null);
  };

  const handleShipmentInfoClick = async (shipmentId: string) => {
    setDetailsDialogOpen(true);
    setDetailsLoading(true);
    setShipmentDetails(null);
    setNewShipmentStatus(null);

    try {
      const response = await fetch(`/api/shipments/${shipmentId}`, { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        setShipmentDetails(data);
        if (data.lastCreatedOnTheBasisNumber) {
          fetchNewShipmentStatus(data.lastCreatedOnTheBasisNumber);
        }
      } else {
        setDetailsDialogOpen(false);
        showNotification('Не вдалося завантажити інформацію про відправку', 'error');
      }
    } catch (error) {
      setDetailsDialogOpen(false);
      showNotification('Помилка завантаження інформації про відправку', 'error');
    } finally {
      setDetailsLoading(false);
    }
  };

  // Синхронізація даних відправки — як «Оновити дані» на сторінці /shipments
  const handleSyncDetailsShipment = async () => {
    if (!shipmentDetails || syncingDetails) return;
    const senderId = shipmentDetails.senderId;
    if (!senderId) {
      showNotification('Не вдалося визначити відправника', 'error');
      return;
    }

    setSyncingDetails(true);
    try {
      const response = await fetch('/api/np-shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId, documentNumbers: [shipmentDetails.documentNumber] })
      });

      if (response.ok) {
        await response.json();
        await new Promise(resolve => setTimeout(resolve, 500));

        const updateResponse = await fetch(`/api/shipments/${shipmentDetails._id}?includeAll=true`, { credentials: 'include' });
        if (updateResponse.ok) {
          const updated = await updateResponse.json();
          setShipmentDetails(updated);
          if (updated.lastCreatedOnTheBasisNumber) {
            fetchNewShipmentStatus(updated.lastCreatedOnTheBasisNumber);
          }
          showNotification(`Відправку оновлено: ${updated.status}`, 'success');
          fetchAttentionShipments();
        }
      } else {
        showNotification('Помилка синхронізації відправки', 'error');
      }
    } catch (error) {
      showNotification('Помилка синхронізації відправки', 'error');
    } finally {
      setSyncingDetails(false);
    }
  };

  const normalizePhone = (phone: string) => `+${phone.replace(/\s/g, '').replace(/^\+/, '')}`;

  const handleCopyPhone = async (phone: string) => {
    const normalized = normalizePhone(phone);
    try {
      await navigator.clipboard.writeText(normalized);
      showNotification(`Номер ${normalized} скопійовано`, 'success');
    } catch (error) {
      showNotification('Не вдалося скопіювати номер', 'error');
    }
  };

  const renderMessengerButtons = (phone: string, iconSize: number = 16) => {
    const normalized = normalizePhone(phone);
    const telegramPhone = normalized.replace(/^\+/, '');
    return (
      <>
        <IconButton
          size="small"
          component="a"
          href={`viber://chat?number=${encodeURIComponent(normalized)}`}
          title="Viber"
          sx={{ p: 0.25 }}
        >
          <ViberIcon sx={{ fontSize: iconSize }} />
        </IconButton>
        <IconButton
          size="small"
          component="a"
          href={`tg://resolve?phone=${encodeURIComponent(telegramPhone)}`}
          title="Telegram"
          sx={{ p: 0.25 }}
        >
          <TelegramIcon sx={{ fontSize: iconSize }} />
        </IconButton>
      </>
    );
  };

  const handleOrderNumberClick = async (orderNumber: string) => {
    setAnchorEl(null);
    setSelectedOrderNumber(orderNumber);
    setOrderItemsDialogOpen(true);
    setLoadingOrderItems(true);
    setOrderItems([]);

    try {
      const response = await fetch(
        `/api/shipments/order-items?saleNumber=${encodeURIComponent(orderNumber)}`,
        { credentials: 'include' }
      );

      if (response.ok) {
        const data = await response.json();
        setOrderItems(Array.isArray(data.items) ? data.items : []);
      } else {
        setOrderItemsDialogOpen(false);
      }
    } catch (error) {
      setOrderItemsDialogOpen(false);
    } finally {
      setLoadingOrderItems(false);
    }
  };

  if (!loaded || shipments.length === 0 || pathname === '/login') {
    return null;
  }

  const hasUrgent = shipments.some(s => s.daysUntilPaidStorage !== null && s.daysUntilPaidStorage <= 0);

  return (
    <>
      <Fab
        color={hasUrgent ? 'error' : 'warning'}
        size="small"
        aria-label="Відправки, що потребують уваги"
        onClick={(e) => setAnchorEl(e.currentTarget)}
        sx={{
          position: 'fixed',
          // Звичайна позиція — як ScrollToTop та інші FAB; при потребі
          // (видима кнопка «Відмічені запчастини» на /catalog) зміщується вище
          bottom: needsOffset ? 140 : 80,
          right: 16,
          zIndex: 1290,
          opacity: 0.9,
          transition: 'bottom 0.2s ease-in-out',
        }}
      >
        <Badge badgeContent={shipments.length} color="error">
          {hasUrgent ? <WarningAmberIcon /> : <LocalShippingIcon />}
        </Badge>
      </Fab>

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        disableScrollLock
        slotProps={{ paper: { sx: { maxWidth: 420, maxHeight: 420 } } }}
      >
        <Box sx={{ p: 2, minWidth: 320 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
            Відправки, що потребують уваги
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Відмова або наближення платного зберігання
          </Typography>
          <Divider sx={{ mb: 1 }} />
          <List dense disablePadding sx={{ overflow: 'auto' }}>
            {shipments.map((shipment) => (
              <ListItem key={shipment._id} sx={{ borderRadius: 1, mb: 0.5 }}>
                <ListItemText
                  secondaryTypographyProps={{ component: 'div' }}
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        onClick={() => handleCopyDocumentNumber(shipment.documentNumber)}
                        title="Натисніть, щоб скопіювати"
                      >
                        {formatDocumentNumber(shipment.documentNumber)}
                      </Typography>
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleShipmentInfoClick(shipment._id);
                        }}
                        title="Детальна інформація про відправку"
                        sx={{ p: 0.25 }}
                      >
                        <InfoIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  }
                  secondary={
                    <>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center', mb: 0.5 }}>
                        <Chip
                          label={shipment.status}
                          size="small"
                          color={getStatusColor(undefined, shipment.status)}
                          sx={{ height: 20, fontSize: '0.7rem' }}
                        />
                        {shipment.reasons.includes('refusal') && (
                          <Chip label="Відмова" size="small" color="error" sx={{ height: 20, fontSize: '0.7rem' }} />
                        )}
                      </Box>
                      {shipment.reasons.includes('paidStorage') && shipment.daysUntilPaidStorage !== null && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                          <Typography variant="caption" color="text.secondary">
                            {shipment.daysUntilPaidStorage < 0 ? 'Платне зберігання' : 'Платне зберігання через'}
                          </Typography>
                          <Chip
                            label={
                              shipment.daysUntilPaidStorage < 0
                                ? `${Math.abs(shipment.daysUntilPaidStorage)} дн.`
                                : shipment.daysUntilPaidStorage === 0
                                  ? 'сьогодні'
                                  : `${shipment.daysUntilPaidStorage} дн.`
                            }
                            size="small"
                            color={shipment.daysUntilPaidStorage <= 0 ? 'error' : 'warning'}
                            title={formatPaidStorageText(shipment.daysUntilPaidStorage)}
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        </Box>
                      )}
                      {shipment.recipientFullName && (
                        <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>
                          {shipment.recipientFullName}
                        </Typography>
                      )}
                      {shipment.recipientPhone && (
                        <Typography variant="caption" component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Box
                            component="a"
                            href={`tel:+${shipment.recipientPhone.replace(/\s/g, '').replace(/^\+/, '')}`}
                            sx={{ color: 'primary.main', textDecoration: 'none' }}
                          >
                            {formatPhoneNumber(shipment.recipientPhone)}
                          </Box>
                          <IconButton
                            size="small"
                            onClick={() => handleCopyPhone(shipment.recipientPhone!)}
                            title="Скопіювати номер телефону"
                            sx={{ p: 0.25 }}
                          >
                            <ContentCopyIcon sx={{ fontSize: 14 }} />
                          </IconButton>
                          {renderMessengerButtons(shipment.recipientPhone!)}
                        </Typography>
                      )}
                      {shipment.orderNumbers.length > 0 && (
                        <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>
                          Замовлення:{' '}
                          {shipment.orderNumbers.map((orderNumber, index) => (
                            <Box
                              key={orderNumber}
                              component="span"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOrderNumberClick(orderNumber);
                              }}
                              sx={{
                                color: 'primary.main',
                                cursor: 'pointer',
                              }}
                            >
                              {orderNumber}
                              {index < shipment.orderNumbers.length - 1 && ','}
                            </Box>
                          ))}
                        </Typography>
                      )}
                    </>
                  }
                />
              </ListItem>
            ))}
          </List>
        </Box>
      </Popover>

      {/* Діалог детальної інформації про відправку — ідентичний /shipments */}
      <Dialog
        open={detailsDialogOpen}
        onClose={(event, reason) => {
          if (reason === 'backdropClick') {
            return;
          }
          setDetailsDialogOpen(false);
        }}
        maxWidth="md"
        PaperProps={{
          sx: {
            width: { xs: '95vw', sm: '700px' },
            maxWidth: { xs: '95vw', sm: '800px' },
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
            mx: { xs: 2, sm: 'auto' }
          }
        }}
      >
        <DialogTitle sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          pb: 2,
          borderBottom: '1px solid',
          borderColor: 'divider'
        }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <Typography variant="h5" component="div" sx={{ fontWeight: 600 }}>
              Детальніше
            </Typography>
            <IconButton
              size="small"
              onClick={() => setDetailsDialogOpen(false)}
              sx={{
                bgcolor: 'action.disabledBackground',
                '&:hover': { bgcolor: 'action.hover' }
              }}
            >
              <CloseIcon />
            </IconButton>
          </Box>
          {shipmentDetails && (
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography
                  variant="h6"
                  sx={{ fontWeight: 500, cursor: 'pointer' }}
                  onClick={() => handleCopyDocumentNumber(shipmentDetails.documentNumber)}
                >
                  {formatDocumentNumber(shipmentDetails.documentNumber)}
                </Typography>
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    bgcolor: (theme) => {
                      const statusColor = getStatusColor(shipmentDetails.statusCode, shipmentDetails.status);
                      if (statusColor === 'error') return theme.palette.error.main;
                      if (statusColor === 'warning') return theme.palette.warning.main;
                      if (statusColor === 'success') return theme.palette.success.main;
                      if (statusColor === 'info') return theme.palette.info.main;
                      return theme.palette.grey[500];
                    }
                  }}
                />
              </Box>

              {/* Нова накладка (тільки для "Відмова від отримання") */}
              {shipmentDetails.status && shipmentDetails.status.toLowerCase().includes('відмова від отримання') && shipmentDetails.lastCreatedOnTheBasisNumber && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                  <ImportExportIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                  <Typography
                    variant="body2"
                    sx={{ cursor: 'pointer', color: 'inherit' }}
                    onClick={() => handleCopyDocumentNumber(shipmentDetails.lastCreatedOnTheBasisNumber!)}
                  >
                    {formatDocumentNumber(shipmentDetails.lastCreatedOnTheBasisNumber)}
                  </Typography>
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      bgcolor: (theme) => {
                        const statusColor = newShipmentStatus
                          ? getStatusColor(newShipmentStatus.statusCode, newShipmentStatus.status)
                          : 'default';
                        if (statusColor === 'error') return theme.palette.error.main;
                        if (statusColor === 'warning') return theme.palette.warning.main;
                        if (statusColor === 'success') return theme.palette.success.main;
                        if (statusColor === 'info') return theme.palette.info.main;
                        return theme.palette.grey[400];
                      },
                      flexShrink: 0
                    }}
                  />
                </Box>
              )}
            </Box>
          )}
        </DialogTitle>
        <DialogContent sx={{ pt: 3, pb: 3, px: { xs: 2, sm: 3 } }}>
          {detailsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          ) : shipmentDetails ? (
            <Box>
              {/* Основна інформація */}
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
                  Основна інформація
                </Typography>
                <Box sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 2
                }}>
                  {/* Статус */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Статус
                    </Typography>
                    <Chip
                      label={shipmentDetails.status}
                      color={getStatusColor(shipmentDetails.statusCode, shipmentDetails.status)}
                      size="small"
                    />
                  </Box>

                  {/* Дата створення */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Дата створення
                    </Typography>
                    <Typography variant="body2">
                      {shipmentDetails.dateCreated && shipmentDetails.dateCreated !== null
                        ? formatDate(shipmentDetails.dateCreated)
                        : shipmentDetails.createdAt
                          ? formatDate(shipmentDetails.createdAt)
                          : '-'}
                    </Typography>
                  </Box>

                  {/* Оголошена вартість */}
                  {shipmentDetails.announcedPrice !== undefined && shipmentDetails.announcedPrice !== null && (
                    <Box>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                        Оголошена вартість
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        <span
                          data-original-value={shipmentDetails.announcedPrice}
                          onCopy={(e) => {
                            const originalValue = e.currentTarget.getAttribute('data-original-value');
                            if (originalValue) {
                              e.clipboardData.setData('text/plain', `${originalValue} грн`);
                              e.preventDefault();
                            }
                          }}
                        >
                          {formatNumber(shipmentDetails.announcedPrice)} грн
                        </span>
                      </Typography>
                    </Box>
                  )}

                  {/* Грошовий переказ */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Грошовий переказ
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      <span
                        data-original-value={
                          shipmentDetails.redeliverySum !== undefined && shipmentDetails.redeliverySum !== null && shipmentDetails.redeliverySum !== 0
                            ? shipmentDetails.redeliverySum
                            : shipmentDetails.afterpaymentOnGoodsCost !== undefined && shipmentDetails.afterpaymentOnGoodsCost !== null && shipmentDetails.afterpaymentOnGoodsCost !== 0
                              ? shipmentDetails.afterpaymentOnGoodsCost
                              : 0
                        }
                        onCopy={(e) => {
                          const originalValue = e.currentTarget.getAttribute('data-original-value');
                          if (originalValue) {
                            e.clipboardData.setData('text/plain', `${originalValue} грн`);
                            e.preventDefault();
                          }
                        }}
                      >
                        {shipmentDetails.redeliverySum !== undefined && shipmentDetails.redeliverySum !== null && shipmentDetails.redeliverySum !== 0
                          ? `${formatNumber(shipmentDetails.redeliverySum)} грн`
                          : shipmentDetails.afterpaymentOnGoodsCost !== undefined && shipmentDetails.afterpaymentOnGoodsCost !== null && shipmentDetails.afterpaymentOnGoodsCost !== 0
                            ? `${formatNumber(shipmentDetails.afterpaymentOnGoodsCost)} грн`
                            : '0 грн'}
                      </span>
                    </Typography>
                  </Box>

                  {/* Вартість доставки */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Вартість доставки
                    </Typography>
                    <Typography variant="body2">
                      {shipmentDetails.documentCost !== undefined && shipmentDetails.documentCost !== null ? (
                        <span
                          data-original-value={shipmentDetails.documentCost}
                          onCopy={(e) => {
                            const originalValue = e.currentTarget.getAttribute('data-original-value');
                            if (originalValue) {
                              e.clipboardData.setData('text/plain', `${originalValue} грн`);
                              e.preventDefault();
                            }
                          }}
                        >
                          {formatNumber(shipmentDetails.documentCost)} грн
                        </span>
                      ) : '0 грн'}
                    </Typography>
                  </Box>

                  {/* Платне зберігання з */}
                  {shipmentDetails.datePayedKeeping && (
                    <Box>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                        Платне зберігання з
                      </Typography>
                      <Typography variant="body2">
                        {formatDate(shipmentDetails.datePayedKeeping)}
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>

              {/* Інформація про отримувача та відправника */}
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
                  Інформація про отримувача та відправника
                </Typography>
                <Box sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: { xs: 2, sm: 3 }
                }}>
                  {/* Отримувач */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                      Отримувач
                    </Typography>
                    <Box sx={{ bgcolor: 'action.disabledBackground', p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        {shipmentDetails.recipientFullName || '-'}
                      </Typography>
                      {shipmentDetails.recipientPhone && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Box
                            component="a"
                            href={`tel:+${shipmentDetails.recipientPhone.replace(/\s/g, '').replace(/^\+/, '')}`}
                            onClick={(e) => e.stopPropagation()}
                            sx={{
                              color: 'inherit',
                              textDecoration: 'none',
                              fontSize: '0.875rem'
                            }}
                          >
                            {formatPhoneNumber(shipmentDetails.recipientPhone)}
                          </Box>
                          <IconButton
                            size="small"
                            onClick={() => handleCopyPhone(shipmentDetails.recipientPhone!)}
                            title="Скопіювати номер телефону"
                            sx={{ p: 0.25 }}
                          >
                            <ContentCopyIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                          {renderMessengerButtons(shipmentDetails.recipientPhone!, 16)}
                        </Box>
                      )}
                    </Box>
                  </Box>

                  {/* Відправник */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                      Відправник
                    </Typography>
                    <Box sx={{ bgcolor: 'action.disabledBackground', p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        {shipmentDetails.senderName || '-'}
                      </Typography>
                      {shipmentDetails.senderAddress && (
                        <Typography variant="body2" color="text.secondary">
                          {shipmentDetails.senderAddress}
                        </Typography>
                      )}
                    </Box>
                  </Box>
                </Box>

                {/* Місце доставки */}
                {shipmentDetails.recipientAddress && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Місце доставки
                    </Typography>
                    <Box sx={{ bgcolor: 'action.disabledBackground', p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2">
                        {shipmentDetails.recipientAddress}
                      </Typography>
                    </Box>
                  </Box>
                )}
              </Box>
            </Box>
          ) : null}
        </DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 3, pt: 0 }}>
          {shipmentDetails && (
            <Button
              onClick={handleSyncDetailsShipment}
              variant="outlined"
              startIcon={syncingDetails ? <CircularProgress size={16} /> : <SyncIcon />}
              disabled={syncingDetails}
              sx={{
                minWidth: { xs: '100%', sm: 120 },
                py: { xs: 1.5, sm: 1 },
                width: { xs: '100%', sm: 'auto' }
              }}
            >
              {syncingDetails ? 'Оновлення...' : 'Оновити дані'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Діалог товарів замовлення */}
      <Dialog
        open={orderItemsDialogOpen}
        onClose={() => setOrderItemsDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{
          pb: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <Typography variant="h6" component="div">
            Замовлення {selectedOrderNumber}
          </Typography>
          <IconButton
            size="small"
            onClick={() => setOrderItemsDialogOpen(false)}
            sx={{ bgcolor: 'action.disabledBackground', '&:hover': { bgcolor: 'action.hover' } }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          {loadingOrderItems ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={32} />
            </Box>
          ) : orderItems.length > 0 ? (
            <Box>
              <Table size="small" sx={{ mt: 1 }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.disabledBackground' }}>
                    <TableCell sx={{ fontWeight: 'bold' }}>Назва</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 'bold' }}>Сума</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {orderItems.map((item, index) => {
                    const itemName = item.itemNumber
                      ? `${item.itemNumber} ${item.name || ''}`.trim()
                      : (item.name || '-');

                    return (
                      <TableRow
                        key={index}
                        sx={{ '&:hover': { bgcolor: 'action.hover' }, '&:last-child td': { borderBottom: 0 } }}
                      >
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 'medium', fontSize: '0.875rem', mb: 0.5 }}>
                            {itemName}
                          </Typography>
                          {item.brandModel && (
                            <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                              {item.brandModel}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold', color: 'primary.main', fontSize: '0.875rem' }}>
                          {formatNumber(getItemTotal(item))} $
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
                <Box sx={{
                  p: 1.5,
                  bgcolor: 'grey.50',
                  borderRadius: 1,
                  border: '2px solid',
                  borderColor: 'primary.main',
                  display: 'inline-flex',
                  gap: 2,
                  alignItems: 'center'
                }}>
                  <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '0.875rem' }}>
                    Сума:
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 'bold', color: 'primary.main', fontSize: '1rem' }}>
                    {formatNumber(orderItems.reduce((sum, item) => sum + getItemTotal(item), 0))} $
                  </Typography>
                </Box>
              </Box>
            </Box>
          ) : (
            <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              Товари замовлення не знайдено
            </Typography>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
