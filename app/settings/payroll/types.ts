export interface PaymentRecord {
  _id: string;
  amount: number;
  paymentDate: string;
  currency: string;
  originalCurrency?: 'USD' | 'UAH';
  exchangeRate?: number;
  comment?: string;
  period: {
    year: number;
    month: number;
  };
}

export interface PaymentUser {
  userId: string | any;
  name: string;
  salaryType?: 'fixed' | 'daily';
  payments: PaymentRecord[];
  receivedAmount: number;
  balance: number;
}

export interface MultiplePayment {
  amount: string;
  date: string;
  currency: 'USD' | 'UAH';
  convertToUAH?: boolean;
  comment?: string;
}

export interface PayrollData {
  year: number;
  month: number;
  users: PaymentUser[];
}

export interface EarningsData {
  userId: string | any;
  name: string;
  percentage?: number;
  dailyRate?: number;
  payments: PaymentRecord[];
  receivedAmount: number;
  balance: number;
}
