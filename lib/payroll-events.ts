export type PayrollPeriodDetail = { year: number; month: number };

const PAYROLL_UPDATED_EVENT = 'payrollDataUpdated';
const SALES_UPDATED_EVENT = 'salesDataUpdated';
const BROADCAST_CHANNEL = 'catalog-payroll-sync';
const STORAGE_KEY_PAYROLL = 'catalog_payroll_data_updated';
const STORAGE_KEY_SALES = 'catalog_sales_data_updated';

function dispatchLocalEvent(name: string, detail: PayrollPeriodDetail) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

function broadcastCrossTab(name: string, detail: PayrollPeriodDetail) {
  if (typeof window === 'undefined') return;

  try {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL);
    channel.postMessage({ name, detail });
    channel.close();
  } catch {
    // BroadcastChannel може бути недоступний
  }

  const storageKey = name === PAYROLL_UPDATED_EVENT ? STORAGE_KEY_PAYROLL : STORAGE_KEY_SALES;
  localStorage.setItem(storageKey, JSON.stringify({ ...detail, ts: Date.now() }));
}

export function notifyPayrollDataUpdated(year: number, month: number) {
  const detail = { year, month };
  dispatchLocalEvent(PAYROLL_UPDATED_EVENT, detail);
  broadcastCrossTab(PAYROLL_UPDATED_EVENT, detail);
}

export function notifySalesDataUpdated(year: number, month: number) {
  const detail = { year, month };
  dispatchLocalEvent(SALES_UPDATED_EVENT, detail);
  broadcastCrossTab(SALES_UPDATED_EVENT, detail);
}

export function notifySalePayrollUpdated(saleDate: string | Date) {
  const date = new Date(saleDate);
  if (Number.isNaN(date.getTime())) return;

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  notifySalesDataUpdated(year, month);
  notifyPayrollDataUpdated(year, month);
}

export function subscribePayrollUpdates(
  callback: (detail: PayrollPeriodDetail, source: 'payroll' | 'sales') => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onPayroll = (event: Event) => {
    const detail = (event as CustomEvent<PayrollPeriodDetail>).detail;
    if (detail?.year && detail?.month) callback(detail, 'payroll');
  };

  const onSales = (event: Event) => {
    const detail = (event as CustomEvent<PayrollPeriodDetail>).detail;
    if (detail?.year && detail?.month) callback(detail, 'sales');
  };

  const onStorage = (event: StorageEvent) => {
    if (!event.newValue) return;

    try {
      const detail = JSON.parse(event.newValue) as PayrollPeriodDetail;
      if (!detail?.year || !detail?.month) return;

      if (event.key === STORAGE_KEY_PAYROLL) callback(detail, 'payroll');
      if (event.key === STORAGE_KEY_SALES) callback(detail, 'sales');
    } catch {
      // ignore invalid payload
    }
  };

  let channel: BroadcastChannel | null = null;
  const onBroadcast = (event: MessageEvent) => {
    const { name, detail } = event.data || {};
    if (!detail?.year || !detail?.month) return;

    if (name === PAYROLL_UPDATED_EVENT) callback(detail, 'payroll');
    if (name === SALES_UPDATED_EVENT) callback(detail, 'sales');
  };

  window.addEventListener(PAYROLL_UPDATED_EVENT, onPayroll as EventListener);
  window.addEventListener(SALES_UPDATED_EVENT, onSales as EventListener);
  window.addEventListener('storage', onStorage);

  try {
    channel = new BroadcastChannel(BROADCAST_CHANNEL);
    channel.onmessage = onBroadcast;
  } catch {
    // ignore
  }

  return () => {
    window.removeEventListener(PAYROLL_UPDATED_EVENT, onPayroll as EventListener);
    window.removeEventListener(SALES_UPDATED_EVENT, onSales as EventListener);
    window.removeEventListener('storage', onStorage);
    channel?.close();
  };
}
