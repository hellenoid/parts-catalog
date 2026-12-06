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

function formatNumber(value: number): string {
  return value.toLocaleString('uk-UA', { maximumFractionDigits: 2 });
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

function formatDate(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('uk-UA');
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

  const handleShipmentInfoClick = async (shipmentId: string) => {
    setDetailsDialogOpen(true);
    setDetailsLoading(true);
    setShipmentDetails(null);

    try {
      const response = await fetch(`/api/shipments/${shipmentId}`, { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        setShipmentDetails(data);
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
          href={`tg://resolve?phone=${encodeURIComponent(normalized)}`}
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
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          cursor: 'pointer',
                          '&:hover': { textDecoration: 'underline' },
                        }}
                        onClick={() => handleCopyDocumentNumber(shipment.documentNumber)}
                        title="Натисніть, щоб скопіювати"
                      >
                        {shipment.documentNumber}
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
                      {shipment.reasons.includes('refusal') && (
                        <Chip label="Відмова" size="small" color="error" sx={{ height: 20, fontSize: '0.7rem' }} />
                      )}
                      {shipment.reasons.includes('paidStorage') && (
                        <Chip
                          label={formatPaidStorageText(shipment.daysUntilPaidStorage)}
                          size="small"
                          color={shipment.daysUntilPaidStorage !== null && shipment.daysUntilPaidStorage <= 0 ? 'error' : 'warning'}
                          sx={{ height: 20, fontSize: '0.7rem' }}
                        />
                      )}
                    </Box>
                  }
                  secondary={
                    <>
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
                            sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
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
                      <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>
                        {shipment.status}
                      </Typography>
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
                                '&:hover': { textDecoration: 'underline' },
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

      {/* Діалог детальної інформації про відправку */}
      <Dialog
        open={detailsDialogOpen}
        onClose={() => setDetailsDialogOpen(false)}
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
            Детальніше
          </Typography>
          <IconButton
            size="small"
            onClick={() => setDetailsDialogOpen(false)}
            sx={{ bgcolor: 'action.disabledBackground', '&:hover': { bgcolor: 'action.hover' } }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          {detailsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={32} />
            </Box>
          ) : shipmentDetails ? (
            <Box>
              {/* Заголовок з номером та статусом */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                <Typography
                  variant="h6"
                  sx={{ fontWeight: 600, cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
                  onClick={() => handleCopyDocumentNumber(shipmentDetails.documentNumber)}
                  title="Натисніть, щоб скопіювати"
                >
                  {shipmentDetails.documentNumber}
                </Typography>
                <Chip
                  label={shipmentDetails.status}
                  color={getStatusColor(shipmentDetails.statusCode, shipmentDetails.status)}
                  size="small"
                />
              </Box>

              {/* Нова накладна (для відмови) */}
              {shipmentDetails.status?.toLowerCase().includes('відмова') && shipmentDetails.lastCreatedOnTheBasisNumber && (
                <Typography variant="body2" sx={{ mb: 1 }}>
                  <strong>Нова накладна:</strong>{' '}
                  <Box
                    component="span"
                    sx={{ cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
                    onClick={() => handleCopyDocumentNumber(shipmentDetails.lastCreatedOnTheBasisNumber!)}
                  >
                    {shipmentDetails.lastCreatedOnTheBasisNumber}
                  </Box>
                </Typography>
              )}

              <Box sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2
              }}>
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Дата створення</Typography>
                  <Typography variant="body2">
                    {formatDate(shipmentDetails.dateCreated || shipmentDetails.createdAt)}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Відправник</Typography>
                  <Typography variant="body2">{shipmentDetails.senderName || '-'}</Typography>
                </Box>
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Отримувач</Typography>
                  <Typography variant="body2">{shipmentDetails.recipientFullName || '-'}</Typography>
                </Box>
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Телефон</Typography>
                  <Typography variant="body2" component="div">
                    {shipmentDetails.recipientPhone ? (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Box
                          component="a"
                          href={`tel:+${shipmentDetails.recipientPhone.replace(/\s/g, '').replace(/^\+/, '')}`}
                          sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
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
                        {renderMessengerButtons(shipmentDetails.recipientPhone!)}
                      </Box>
                    ) : '-'}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Місто та відділення</Typography>
                  <Typography variant="body2">
                    {shipmentDetails.cityRecipient || '-'}
                    {shipmentDetails.warehouseRecipientNumber ? `, ${shipmentDetails.warehouseRecipientNumber}` : ''}
                  </Typography>
                </Box>
                {shipmentDetails.announcedPrice !== undefined && shipmentDetails.announcedPrice !== null && (
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Оголошена вартість</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {formatNumber(shipmentDetails.announcedPrice)} грн
                    </Typography>
                  </Box>
                )}
                {(shipmentDetails.documentCost || shipmentDetails.cost) ? (
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Вартість доставки</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {formatNumber(shipmentDetails.documentCost ?? shipmentDetails.cost ?? 0)} грн
                    </Typography>
                  </Box>
                ) : null}
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Дата отримання</Typography>
                  <Typography variant="body2">{formatDate(shipmentDetails.recipientDateTime)}</Typography>
                </Box>
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Платне зберігання з</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {formatDate(shipmentDetails.datePayedKeeping)}
                  </Typography>
                </Box>
                {shipmentDetails.dateReturnCargo && (
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Дата повернення вантажу</Typography>
                    <Typography variant="body2">{formatDate(shipmentDetails.dateReturnCargo)}</Typography>
                  </Box>
                )}
                {shipmentDetails.responsibleUser && (
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>Відповідальний</Typography>
                    <Typography variant="body2">{shipmentDetails.responsibleUser.name}</Typography>
                  </Box>
                )}
              </Box>

              {/* Замовлення */}
              {shipmentDetails.orderNumbers && shipmentDetails.orderNumbers.length > 0 && (
                <Box sx={{ mt: 3 }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                    Замовлення:
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {shipmentDetails.orderNumbers.map((orderNumber) => (
                      <Box
                        key={orderNumber}
                        component="span"
                        onClick={() => {
                          setDetailsDialogOpen(false);
                          handleOrderNumberClick(orderNumber);
                        }}
                        sx={{
                          color: 'primary.main',
                          cursor: 'pointer',
                          '&:hover': { textDecoration: 'underline' },
                        }}
                      >
                        {orderNumber}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          ) : null}
        </DialogContent>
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
