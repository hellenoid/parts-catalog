'use client';

import React, { useMemo } from 'react';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Card,
  CardContent,
  Grid,
  Chip,
} from '@mui/material';

export interface PaymentInfoReport {
  types?: Array<'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment'>;
  prepaymentAmount?: number;
  prepaymentSource?: 'fop' | 'transfer';
  prepaymentSenderName?: string;
  controlAmount?: number;
  fopSenderName?: string;
  fopAmount?: number;
  cashAmountUAH?: number;
  cashAmountUSD?: number;
  transferAmount?: number;
  cashCurrency?: string;
  paidAt?: string;
  codSenderName?: string;
}

export interface PaymentReportSale {
  _id: string;
  saleNumber?: string;
  saleDate: string;
  customerName?: string;
  customerPhone?: string;
  declaredValue?: number;
  usdRate?: number;
  paymentInfo?: PaymentInfoReport | null;
}

interface PaymentsReportViewProps {
  sales: PaymentReportSale[];
}

interface PaymentLine {
  method: 'fop' | 'transfer' | 'cash' | 'codPrepayment' | 'codControl';
  methodLabel: string;
  amountUAH: number;
  amountText: string;
  recipient: string;
  detail?: string;
  saleId: string;
}

const METHOD_LABELS: Record<PaymentLine['method'], string> = {
  fop: 'Оплата на ФОП',
  transfer: 'Переказ',
  cash: 'Готівка',
  codPrepayment: 'Накладений платіж (передоплата)',
  codControl: 'Накладений платіж (контроль)',
};

function toUah(amount: number | undefined, currency: 'UAH' | 'USD' | undefined, usdRate: number | undefined): number {
  const value = amount || 0;
  if (!value) return 0;
  if (currency === 'USD') {
    const rate = usdRate && usdRate > 0 ? usdRate : 0;
    return rate > 0 ? value * rate : 0;
  }
  return value;
}

function formatUah(value: number): string {
  return `${value.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} грн`;
}

function buildPaymentLines(sale: PaymentReportSale): PaymentLine[] {
  const info = sale.paymentInfo;
  if (!info?.types?.length) return [];
  const types = info.types.filter((t) => t !== 'noPayment');
  if (types.length === 0) return [];

  const lines: PaymentLine[] = [];
  const rate = sale.usdRate;

  if (types.includes('fop')) {
    const amount = info.fopAmount || 0;
    if (amount > 0) {
      lines.push({
        method: 'fop',
        methodLabel: METHOD_LABELS.fop,
        amountUAH: amount,
        amountText: formatUah(amount),
        recipient: info.fopSenderName?.trim() || '—',
        saleId: sale._id,
      });
    }
  }

  if (types.includes('cod')) {
    const sender = info.codSenderName?.trim() || '—';
    const prepayment = info.prepaymentAmount || 0;
    if (prepayment > 0) {
      const isFopSource = info.prepaymentSource === 'fop';
      lines.push({
        method: 'codPrepayment',
        methodLabel: METHOD_LABELS.codPrepayment,
        amountUAH: prepayment,
        amountText: formatUah(prepayment),
        recipient: isFopSource
          ? (info.prepaymentSenderName?.trim() || '—')
          : 'Переказ',
        detail: sender !== '—' ? `відправник накладної: ${sender}` : undefined,
        saleId: sale._id,
      });
    }
    const control = info.controlAmount || 0;
    if (control > 0) {
      lines.push({
        method: 'codControl',
        methodLabel: METHOD_LABELS.codControl,
        amountUAH: control,
        amountText: formatUah(control),
        recipient: sender,
        detail: sender !== '—' ? `відправник накладної: ${sender}` : undefined,
        saleId: sale._id,
      });
    }
  }

  if (types.includes('transfer')) {
    const amount = info.transferAmount || 0;
    if (amount > 0) {
      lines.push({
        method: 'transfer',
        methodLabel: METHOD_LABELS.transfer,
        amountUAH: amount,
        amountText: formatUah(amount),
        recipient: 'Переказ',
        saleId: sale._id,
      });
    }
  }

  if (types.includes('cash')) {
    const currency = info.cashCurrency === 'USD' ? 'USD' : 'UAH';
    if (currency === 'USD') {
      const usd = info.cashAmountUSD || 0;
      if (usd > 0) {
        lines.push({
          method: 'cash',
          methodLabel: `${METHOD_LABELS.cash} ($)`,
          amountUAH: toUah(usd, 'USD', rate),
          amountText: `$${usd.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          recipient: 'Готівка',
          saleId: sale._id,
        });
      }
    } else {
      const uah = info.cashAmountUAH || 0;
      if (uah > 0) {
        lines.push({
          method: 'cash',
          methodLabel: METHOD_LABELS.cash,
          amountUAH: uah,
          amountText: formatUah(uah),
          recipient: 'Готівка',
          saleId: sale._id,
        });
      }
    }
  }

  return lines;
}

interface PaymentRow {
  sale: PaymentReportSale;
  paymentDate: Date;
  lines: PaymentLine[];
  totalUAH: number;
}

interface RecipientSummary {
  recipient: string;
  methodLabel: string;
  ordersCount: number;
  totalUAH: number;
}

export default function PaymentsReportView({ sales }: PaymentsReportViewProps) {
  const rows = useMemo<PaymentRow[]>(() => {
    return sales
      .map((sale) => {
        const lines = buildPaymentLines(sale);
        if (lines.length === 0) return null;
        const paidAt = sale.paymentInfo?.paidAt ? new Date(sale.paymentInfo.paidAt) : null;
        const paymentDate = paidAt && !isNaN(paidAt.getTime()) ? paidAt : new Date(sale.saleDate);
        const totalUAH = lines.reduce((sum, l) => sum + l.amountUAH, 0);
        return { sale, paymentDate, lines, totalUAH };
      })
      .filter((r): r is PaymentRow => r !== null)
      .sort((a, b) => b.paymentDate.getTime() - a.paymentDate.getTime());
  }, [sales]);

  const recipientSummary = useMemo<RecipientSummary[]>(() => {
    const map = new Map<string, { orders: Set<string>; totalUAH: number }>();
    rows.forEach((row) => {
      row.lines.forEach((line) => {
        const key = `${line.recipient}|${line.methodLabel}`;
        const entry = map.get(key) || { orders: new Set<string>(), totalUAH: 0 };
        entry.orders.add(row.sale._id);
        entry.totalUAH += line.amountUAH;
        map.set(key, entry);
      });
    });
    return Array.from(map.entries())
      .map(([key, value]) => {
        const [recipient, methodLabel] = key.split('|');
        return {
          recipient,
          methodLabel,
          ordersCount: value.orders.size,
          totalUAH: value.totalUAH,
        };
      })
      .sort((a, b) => b.totalUAH - a.totalUAH);
  }, [rows]);

  const grandTotal = useMemo(() => {
    return rows.reduce(
      (acc, row) => ({
        ordersCount: acc.ordersCount + 1,
        totalUAH: acc.totalUAH + row.totalUAH,
      }),
      { ordersCount: 0, totalUAH: 0 }
    );
  }, [rows]);

  if (rows.length === 0) {
    return (
      <Paper sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="body1" color="text.secondary">
          Немає оплачених замовлень за вибраний період
        </Typography>
      </Paper>
    );
  }

  return (
    <>
      {/* Загальний підсумок */}
      <Card sx={{ mb: 3, bgcolor: 'primary.50', border: '2px solid', borderColor: 'primary.main' }}>
        <CardContent sx={{ p: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2, color: 'primary.main' }}>
            Загальний підсумок оплат
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <Box sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  Замовлень з оплатою
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                  {grandTotal.ordersCount}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} md={4}>
              <Box sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  Всього отримано
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'success.main' }}>
                  {formatUah(grandTotal.totalUAH)}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} md={4}>
              <Box sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  Отримувачів (ФОП/каналів)
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'info.main' }}>
                  {new Set(recipientSummary.map((r) => r.recipient)).size}
                </Typography>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Підсумки по отримувачах */}
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
        Надходження по отримувачах (ФОП / відправники накладних)
      </Typography>
      <TableContainer component={Paper} sx={{ mb: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>Отримувач</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Спосіб оплати</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>Замовлень</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>Сума</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {recipientSummary.map((row, idx) => (
              <TableRow key={`${row.recipient}-${row.methodLabel}-${idx}`} hover>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {row.recipient}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary">
                    {row.methodLabel}
                  </Typography>
                </TableCell>
                <TableCell align="right">{row.ordersCount}</TableCell>
                <TableCell align="right">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {formatUah(row.totalUAH)}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
            <TableRow sx={{ backgroundColor: 'action.hover' }}>
              <TableCell colSpan={2} sx={{ fontWeight: 600, color: '#1976d2' }}>
                Всього
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>
                {grandTotal.ordersCount}
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                {formatUah(grandTotal.totalUAH)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      {/* Деталізація по замовленнях */}
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
        Деталізація по замовленнях
      </Typography>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>Дата оплати</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Замовлення</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Клієнт</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Оплати</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>Сума угоди</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>Разом</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(({ sale, paymentDate, lines, totalUAH }) => (
              <TableRow key={sale._id} hover>
                <TableCell>
                  <Typography variant="body2">
                    {paymentDate.toLocaleDateString('uk-UA', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {sale.saleNumber || sale._id.slice(-6)}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">
                    {sale.customerName || '—'}
                    {sale.customerPhone ? ` (${sale.customerPhone})` : ''}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                    {lines.map((line, idx) => (
                      <Box key={idx} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                        <Chip
                          label={`${line.methodLabel}: ${line.amountText}`}
                          size="small"
                          variant="outlined"
                        />
                        <Typography variant="caption" color="text.secondary">
                          → {line.recipient}
                          {line.detail ? ` · ${line.detail}` : ''}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" color="text.secondary">
                    {sale.declaredValue && sale.declaredValue > 0 ? formatUah(sale.declaredValue) : '—'}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" sx={{ fontWeight: 600, color: 'success.main' }}>
                    {formatUah(totalUAH)}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        * Період фільтрується за датою замовлення. Колонка «Дата оплати» — фактична дата внесення оплати;
        для замовлень, оплачених до впровадження цієї функції, використовується дата замовлення.
        Готівка в USD конвертується в грн за курсом замовлення.
      </Typography>
    </>
  );
}
