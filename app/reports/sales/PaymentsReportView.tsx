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

type PayeeKind = 'fop' | 'cod' | 'transfer' | 'cash';

const PAYEE_KIND_ORDER: PayeeKind[] = ['fop', 'cod', 'transfer', 'cash'];

interface PaymentLine {
  method: 'fop' | 'transfer' | 'cash' | 'codPrepayment' | 'codControl';
  methodLabel: string;
  amountUAH: number;
  amountText: string;
  amountUSD?: number;
  recipient: string;
  payeeKind: PayeeKind;
  detail?: string;
  saleId: string;
}

const METHOD_LABELS: Record<PaymentLine['method'], string> = {
  fop: 'Оплата на захунок ФОП',
  transfer: 'Переказ',
  cash: 'Готівка',
  codPrepayment: 'Передоплата',
  codControl: 'Контроль оплати',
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

function formatBreakdownAmount(item: BreakdownItem): string {
  if (item.amountUSD && item.amountUSD > 0) {
    return `$${item.amountUSD.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return formatUah(item.amountUAH);
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatTotalAmount(totalUAH: number, totalUSD?: number): string {
  const parts: string[] = [];
  if (totalUAH > 0) parts.push(formatUah(totalUAH));
  if (totalUSD && totalUSD > 0) parts.push(formatUsd(totalUSD));
  return parts.length > 0 ? parts.join(' + ') : '—';
}

function formatDayLabel(date: Date): string {
  return date.toLocaleDateString('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function buildPaymentLines(sale: PaymentReportSale): PaymentLine[] {
  const info = sale.paymentInfo;
  if (!info?.types?.length) return [];
  const types = info.types.filter((t) => t !== 'noPayment');
  if (types.length === 0) return [];

  const lines: PaymentLine[] = [];
  const rate = sale.usdRate;
  // Якщо обрано і накладений платіж, і ФОП — сума ФОП є передоплатою за НП, що надійшла на ФОП
  const isCodActive = types.includes('cod');
  const hasFop = types.includes('fop');
  const fopSenderName = info.fopSenderName?.trim() || '';

  if (hasFop) {
    // Якщо fopAmount не збережений (legacy-дані), але є передоплата з джерелом ФОП
    // від того самого відправника — це і є сума оплати на ФОП
    const prepaymentSender = info.prepaymentSenderName?.trim() || '';
    const fopAmountFallback =
      isCodActive && info.prepaymentSource === 'fop' &&
      (!prepaymentSender || !fopSenderName || prepaymentSender === fopSenderName)
        ? info.prepaymentAmount || 0
        : 0;
    // Повна оплата на ФОП без збереженої суми (legacy) — це оголошена вартість накладної
    const declaredFallback = !isCodActive ? (sale.declaredValue || 0) : 0;
    const amount = (info.fopAmount || 0) > 0
      ? info.fopAmount!
      : fopAmountFallback > 0
        ? fopAmountFallback
        : declaredFallback;
    if (amount > 0) {
      lines.push({
        method: 'fop',
        methodLabel: METHOD_LABELS.fop,
        amountUAH: amount,
        amountText: formatUah(amount),
        recipient: fopSenderName || '—',
        payeeKind: 'fop',
        saleId: sale._id,
      });
    }
  }

  if (types.includes('cod')) {
    const sender = info.codSenderName?.trim() || '—';
    const prepayment = info.prepaymentAmount || 0;
    if (prepayment > 0) {
      const isFopSource = info.prepaymentSource === 'fop';
      const prepaymentSenderName = info.prepaymentSenderName?.trim() || '';
      // У режимі ФОП + НП передоплата вже врахована в сумі ФОП — не дублюємо її,
      // якщо це той самий ФОП-отримувач (legacy-дані могли зберегти обидві суми)
      const isDuplicateOfFop = isCodActive && hasFop && isFopSource &&
        (!prepaymentSenderName || !fopSenderName || prepaymentSenderName === fopSenderName);
      if (!isDuplicateOfFop) {
        lines.push({
          method: 'codPrepayment',
          methodLabel: isFopSource
            ? METHOD_LABELS.fop
            : `${METHOD_LABELS.codPrepayment} (переказ)`,
          amountUAH: prepayment,
          amountText: formatUah(prepayment),
          recipient: isFopSource
            ? (prepaymentSenderName || '—')
            : 'Переказ',
          payeeKind: isFopSource ? 'fop' : 'transfer',
          detail: sender !== '—' ? `відправник накладної: ${sender}` : undefined,
          saleId: sale._id,
        });
      }
    }
    const control = info.controlAmount || 0;
    if (control > 0) {
      lines.push({
        method: 'codControl',
        methodLabel: METHOD_LABELS.codControl,
        amountUAH: control,
        amountText: formatUah(control),
        recipient: sender,
        // Контроль оплати надходить на рахунок відправника накладної (ФОП) —
        // групуємо його разом із відповідним ФОП, а не окремим "Накладна"
        payeeKind: sender !== '—' ? 'fop' : 'cod',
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
        payeeKind: 'transfer',
        saleId: sale._id,
      });
    }
  }

  if (types.includes('cash')) {
    // Показуємо готівку в тій валюті, в якій вона записана
    const usd = info.cashAmountUSD || 0;
    const uah = info.cashAmountUAH || 0;
    if (usd > 0) {
      lines.push({
        method: 'cash',
        methodLabel: `${METHOD_LABELS.cash} ($)`,
        amountUAH: toUah(usd, 'USD', rate),
        amountText: `$${usd.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        amountUSD: usd,
        recipient: 'Готівка',
        payeeKind: 'cash',
        saleId: sale._id,
      });
    }
    if (uah > 0) {
      lines.push({
        method: 'cash',
        methodLabel: METHOD_LABELS.cash,
        amountUAH: uah,
        amountText: formatUah(uah),
        recipient: 'Готівка',
        payeeKind: 'cash',
        saleId: sale._id,
      });
    }
  }

  return lines;
}

interface PaymentRow {
  sale: PaymentReportSale;
  paymentDate: Date;
  lines: PaymentLine[];
  totalUAH: number;
  totalUSD: number;
}

interface BreakdownItem {
  label: string;
  kind: PayeeKind;
  amountUAH: number;
  amountUSD?: number;
}

interface RecipientSummary {
  recipient: string;
  kinds: PayeeKind[];
  isFop: boolean;
  ordersCount: number;
  totalUAH: number;
  totalUSD: number;
  breakdown: BreakdownItem[];
}

interface DayRecipientRow {
  recipient: string;
  kinds: PayeeKind[];
  isFop: boolean;
  ordersCount: number;
  totalUAH: number;
  totalUSD: number;
  breakdown: BreakdownItem[];
}

interface DayGroup {
  dayKey: string;
  label: string;
  rows: DayRecipientRow[];
  ordersCount: number;
  totalUAH: number;
  totalUSD: number;
}

interface AggEntry {
  orders: Set<string>;
  totalUAH: number;
  totalUSD: number;
  kinds: Set<PayeeKind>;
  breakdown: Map<string, { kind: PayeeKind; amountUAH: number; amountUSD?: number }>;
}

function createAggEntry(): AggEntry {
  return { orders: new Set<string>(), totalUAH: 0, totalUSD: 0, kinds: new Set<PayeeKind>(), breakdown: new Map() };
}

function addLineToAgg(entry: AggEntry, line: PaymentLine, saleId: string): void {
  entry.orders.add(saleId);
  entry.kinds.add(line.payeeKind);
  // Суми в USD рахуються окремо, щоб колонка "Сума" показувала обидві валюти
  if (line.amountUSD && line.amountUSD > 0) {
    entry.totalUSD += line.amountUSD;
  } else {
    entry.totalUAH += line.amountUAH;
  }
  const item = entry.breakdown.get(line.methodLabel) || { kind: line.payeeKind, amountUAH: 0, amountUSD: 0 };
  item.amountUAH += line.amountUAH;
  item.amountUSD = (item.amountUSD || 0) + (line.amountUSD || 0);
  entry.breakdown.set(line.methodLabel, item);
}

function finalizeAgg(entry: AggEntry) {
  const kinds = PAYEE_KIND_ORDER.filter((k) => entry.kinds.has(k));
  const breakdown = Array.from(entry.breakdown.entries())
    .map(([label, value]) => ({ label, kind: value.kind, amountUAH: value.amountUAH, amountUSD: value.amountUSD }))
    .sort((a, b) => {
      // «Оплата на захунок ФОП» — завжди першою в розбивці
      const fopFirst = (item: BreakdownItem) => (item.label === METHOD_LABELS.fop ? 0 : 1);
      const fopDiff = fopFirst(a) - fopFirst(b);
      if (fopDiff !== 0) return fopDiff;
      const kindDiff = PAYEE_KIND_ORDER.indexOf(a.kind) - PAYEE_KIND_ORDER.indexOf(b.kind);
      return kindDiff !== 0 ? kindDiff : a.label.localeCompare(b.label, 'uk');
    });
  return {
    kinds,
    isFop: kinds.includes('fop'),
    ordersCount: entry.orders.size,
    totalUAH: entry.totalUAH,
    totalUSD: entry.totalUSD,
    breakdown,
  };
}

// ФОПи — першими, далі всі отримувачі за алфавітом
function compareRecipients(
  a: { recipient: string; isFop: boolean },
  b: { recipient: string; isFop: boolean }
): number {
  if (a.isFop !== b.isFop) return a.isFop ? -1 : 1;
  return a.recipient.localeCompare(b.recipient, 'uk');
}

export default function PaymentsReportView({ sales }: PaymentsReportViewProps) {
  const rows = useMemo<PaymentRow[]>(() => {
    return sales
      .map((sale) => {
        const lines = buildPaymentLines(sale);
        if (lines.length === 0) return null;
        // Оплати групуються за датою замовлення — paidAt не враховується,
        // бо він перезаписується при кожному редагуванні оплати
        const paymentDate = new Date(sale.saleDate);
        const totalUAH = lines.reduce((sum, l) => sum + (l.amountUSD && l.amountUSD > 0 ? 0 : l.amountUAH), 0);
        const totalUSD = lines.reduce((sum, l) => sum + (l.amountUSD || 0), 0);
        return { sale, paymentDate, lines, totalUAH, totalUSD };
      })
      .filter((r): r is PaymentRow => r !== null)
      .sort((a, b) => b.paymentDate.getTime() - a.paymentDate.getTime());
  }, [sales]);

  const recipientSummary = useMemo<RecipientSummary[]>(() => {
    const map = new Map<string, AggEntry>();
    rows.forEach((row) => {
      row.lines.forEach((line) => {
        const entry = map.get(line.recipient) || createAggEntry();
        addLineToAgg(entry, line, row.sale._id);
        map.set(line.recipient, entry);
      });
    });
    return Array.from(map.entries())
      .map(([recipient, entry]) => ({ recipient, ...finalizeAgg(entry) }))
      .sort(compareRecipients);
  }, [rows]);

  const dayGroups = useMemo<DayGroup[]>(() => {
    const days = new Map<string, { date: Date; recipients: Map<string, AggEntry>; orders: Set<string> }>();

    rows.forEach((row) => {
      const dayKey = `${row.paymentDate.getFullYear()}-${String(row.paymentDate.getMonth() + 1).padStart(2, '0')}-${String(row.paymentDate.getDate()).padStart(2, '0')}`;
      let day = days.get(dayKey);
      if (!day) {
        day = { date: row.paymentDate, recipients: new Map(), orders: new Set() };
        days.set(dayKey, day);
      }
      day.orders.add(row.sale._id);

      const linesByRecipient = new Map<string, PaymentLine[]>();
      row.lines.forEach((line) => {
        const list = linesByRecipient.get(line.recipient) || [];
        list.push(line);
        linesByRecipient.set(line.recipient, list);
      });

      linesByRecipient.forEach((lines, recipient) => {
        const entry = day!.recipients.get(recipient) || createAggEntry();
        lines.forEach((line) => addLineToAgg(entry, line, row.sale._id));
        day!.recipients.set(recipient, entry);
      });
    });

    return Array.from(days.entries())
      .map(([dayKey, day]) => {
        const groupRows: DayRecipientRow[] = Array.from(day.recipients.entries())
          .map(([recipient, entry]) => ({ recipient, ...finalizeAgg(entry) }))
          .sort(compareRecipients);
        const totalUAH = groupRows.reduce((sum, r) => sum + r.totalUAH, 0);
        const totalUSD = groupRows.reduce((sum, r) => sum + r.totalUSD, 0);
        return {
          dayKey,
          label: formatDayLabel(day.date),
          rows: groupRows,
          ordersCount: day.orders.size,
          totalUAH,
          totalUSD,
        };
      })
      .sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  }, [rows]);

  const grandTotal = useMemo(() => {
    return rows.reduce(
      (acc, row) => ({
        ordersCount: acc.ordersCount + 1,
        totalUAH: acc.totalUAH + row.totalUAH,
        totalUSD: acc.totalUSD + row.totalUSD,
      }),
      { ordersCount: 0, totalUAH: 0, totalUSD: 0 }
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
                  {formatTotalAmount(grandTotal.totalUAH, grandTotal.totalUSD)}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} md={4}>
              <Box sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  Отримувачів (ФОП/каналів)
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'info.main' }}>
                  {recipientSummary.length}
                </Typography>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Надходження по отримувачах */}
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
        Надходження по отримувачах (ФОП / відправники накладних)
      </Typography>
      <TableContainer component={Paper} sx={{ mb: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Отримувач</TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Замовлень</TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Спосіб оплати</TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Сума</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {recipientSummary.map((row) => (
              <TableRow key={row.recipient} hover>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {row.recipient}
                  </Typography>
                </TableCell>
                <TableCell align="center">{row.ordersCount}</TableCell>
                <TableCell align="center">
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'center' }}>
                    {row.breakdown.map((item) => (
                      <Chip
                        key={item.label}
                        label={`${item.label}: ${formatBreakdownAmount(item)}`}
                        size="small"
                        variant="outlined"
                      />
                    ))}
                  </Box>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {formatTotalAmount(row.totalUAH, row.totalUSD)}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
            <TableRow sx={{ backgroundColor: 'action.hover' }}>
              <TableCell colSpan={2} sx={{ fontWeight: 600, color: '#1976d2' }}>
                Всього
              </TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>
                {grandTotal.ordersCount}
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                {formatTotalAmount(grandTotal.totalUAH, grandTotal.totalUSD)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      {/* Надходження по днях та отримувачах */}
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
        Надходження по днях та отримувачах
      </Typography>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Отримувач</TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Замовлень</TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Спосіб оплати</TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>Сума</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {dayGroups.map((day) => (
              <React.Fragment key={day.dayKey}>
                <TableRow sx={{ backgroundColor: 'action.selected' }}>
                  <TableCell colSpan={4} sx={{ fontWeight: 700 }}>
                    {day.label}
                    <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1, fontWeight: 400 }}>
                      {day.ordersCount} замовл. · {formatTotalAmount(day.totalUAH, day.totalUSD)}
                    </Typography>
                  </TableCell>
                </TableRow>
                {day.rows.map((row) => (
                  <TableRow key={`${day.dayKey}-${row.recipient}`} hover>
                    <TableCell sx={{ pl: 4 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {row.recipient}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">{row.ordersCount}</TableCell>
                    <TableCell align="center">
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'center' }}>
                        {row.breakdown.map((item) => (
                          <Chip
                            key={item.label}
                            label={`${item.label}: ${formatBreakdownAmount(item)}`}
                            size="small"
                            variant="outlined"
                          />
                        ))}
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {formatTotalAmount(row.totalUAH, row.totalUSD)}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </React.Fragment>
            ))}
            <TableRow sx={{ backgroundColor: 'action.hover' }}>
              <TableCell colSpan={2} sx={{ fontWeight: 600, color: '#1976d2' }}>
                Всього
              </TableCell>
              <TableCell align="center" sx={{ fontWeight: 600 }}>
                {grandTotal.ordersCount}
              </TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                {formatTotalAmount(grandTotal.totalUAH, grandTotal.totalUSD)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        * Період фільтрується за датою замовлення. Групування по днях — за датою фактичного внесення оплати;
        для замовлень, оплачених до впровадження цієї функції, використовується дата замовлення.
        Готівка в USD конвертується в грн за курсом замовлення.
      </Typography>
    </>
  );
}
