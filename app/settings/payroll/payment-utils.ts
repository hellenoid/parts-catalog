import { PaymentRecord, PayrollData } from './types';

// Визначаємо локальні типи для уникнення циклічних залежностей
interface PaymentUser {
  userId: string | any;
  name: string;
  salaryType?: 'fixed' | 'daily';
  payments: PaymentRecord[];
  receivedAmount: number;
  balance: number;
}

interface EarningsUser {
  userId: string | any;
  name: string;
  percentage?: number;
  dailyRate?: number;
  payments: PaymentRecord[];
  receivedAmount: number;
  balance: number;
}

interface PaymentData {
  amount: number;
  paymentDate: string;
  currency: string;
  originalCurrency?: 'USD' | 'UAH';
  exchangeRate?: number;
  comment?: string;
}

interface AddPaymentOptions {
  userId: string;
  year: number;
  month: number;
  payments: PaymentData[];
  isPercentageUser: boolean;
  exchangeRate?: number;
  editingPayment?: {
    paymentId: string;
    userId: string;
    originalCurrency?: 'USD' | 'UAH';
    exchangeRate?: number;
  };
}

interface AddPaymentResult {
  success: boolean;
  error?: string;
  addedPayments?: PaymentRecord[];
  updatedBalance?: number;
  updatedReceivedAmount?: number;
}

// Функція для додавання/редагування виплат
export const addPayments = async (options: AddPaymentOptions): Promise<AddPaymentResult> => {
  const {
    userId,
    year,
    month,
    payments,
    isPercentageUser,
    exchangeRate = 0,
    editingPayment
  } = options;

  try {
    const results: PaymentRecord[] = [];
    let totalAmount = 0;

    // Обробляємо кожну виплату
    for (const payment of payments) {
      let amountToSend = payment.amount;
      let finalCurrency = payment.currency;
      let exchangeRateToSend: number | undefined = payment.exchangeRate;
      let originalCurrencyToSend: 'USD' | 'UAH' | undefined = payment.originalCurrency;

      // Логіка конвертації для працівників з відсотком
      if (isPercentageUser) {
        if (payment.currency === 'UAH' && exchangeRate > 0) {
          amountToSend = payment.amount / exchangeRate;
          finalCurrency = 'USD';
          exchangeRateToSend = exchangeRate;
          originalCurrencyToSend = 'USD';
        } else if (payment.currency === 'USD' && payment.originalCurrency === 'UAH' && exchangeRate > 0) {
          const uahAmount = payment.amount;
          amountToSend = uahAmount / exchangeRate;
          finalCurrency = 'USD';
          exchangeRateToSend = exchangeRate;
          originalCurrencyToSend = 'USD';
        }
      } else {
        // Логіка для працівників на ставці
        if (payment.currency === 'USD' && payment.originalCurrency === 'UAH' && exchangeRate > 0) {
          amountToSend = payment.amount * exchangeRate;
          finalCurrency = 'UAH';
          exchangeRateToSend = exchangeRate;
        }
      }

      totalAmount += amountToSend;

      // Визначаємо endpoint та метод
      const endpoint = isPercentageUser ? '/api/payroll/percentage/payment' : '/api/payroll/payment';
      const isEditing = editingPayment?.paymentId && payments.length === 1;
      const method = isEditing ? 'PUT' : 'POST';

      // Формуємо тіло запиту
      const requestBody = {
        year,
        month,
        userId: isEditing ? editingPayment.userId : userId,
        ...(isEditing ? { paymentId: editingPayment.paymentId } : {}),
        amount: amountToSend,
        paymentDate: payment.paymentDate,
        currency: finalCurrency,
        ...(originalCurrencyToSend && { originalCurrency: originalCurrencyToSend }),
        ...(exchangeRateToSend && { exchangeRate: exchangeRateToSend }),
        ...(payment.comment && { comment: payment.comment })
      };

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const error = await response.json();
        return {
          success: false,
          error: error.error || 'Помилка збереження виплати'
        };
      }

      const data = await response.json();
      
      // Створюємо запис про виплату для локального стану
      const paymentRecord: PaymentRecord = {
        _id: data.payment?._id || `temp_${Date.now()}_${Math.random()}`,
        amount: amountToSend,
        paymentDate: payment.paymentDate,
        currency: finalCurrency,
        ...(originalCurrencyToSend && { originalCurrency: originalCurrencyToSend }),
        ...(exchangeRateToSend && { exchangeRate: exchangeRateToSend }),
        ...(payment.comment && { comment: payment.comment }),
        period: { year, month }
      };

      results.push(paymentRecord);
    }

    return {
      success: true,
      addedPayments: results,
      updatedBalance: -totalAmount, // Віднімаємо від балансу
      updatedReceivedAmount: totalAmount // Додаємо до отриманої суми
    };

  } catch (error) {
    console.error('Error in addPayments:', error);
    return {
      success: false,
      error: 'Помилка збереження виплати'
    };
  }
};

// Функція для оновлення локального стану
export const updateLocalState = (
  results: PaymentRecord[],
  userId: string,
  isPercentageUser: boolean,
  currentPayroll: any,
  currentEarnings: any[],
  setPayroll: (payroll: any | ((prev: any) => any)) => void,
  setPercentagePayroll: (earnings: any[] | ((prev: any[]) => any[])) => void
) => {
  console.log('🔄 Updating local state:', {
    resultsCount: results.length,
    userId,
    isPercentageUser,
    hasRealIds: results.some(r => !r._id.startsWith('temp_')),
    hasTempIds: results.some(r => r._id.startsWith('temp_'))
  });

  if (isPercentageUser) {
    // Оновлюємо стан для працівників з відсотком
    setPercentagePayroll((prev: any[]) => 
      prev.map(user => {
        let userUserId: string;
        if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
          userUserId = (user.userId as any)._id.toString();
        } else {
          userUserId = String(user.userId || '');
        }
        
        if (userUserId === userId) {
          // Видаляємо тимчасові записи, якщо є реальні
          const hasRealIds = results.some(r => !r._id.startsWith('temp_'));
          let updatedPayments = [...user.payments];
          
          if (hasRealIds) {
            // Видаляємо всі тимчасові записи для цього користувача
            updatedPayments = updatedPayments.filter(p => !p._id.startsWith('temp_'));
            console.log('🗑️ Removed temp payments, count before:', user.payments.length, 'after:', updatedPayments.length);
          }
          
          // Додаємо нові платежі
          updatedPayments = [...updatedPayments, ...results].sort((a, b) => 
            new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
          );
          
          const totalAmount = results.reduce((sum, p) => sum + p.amount, 0);
          
          console.log('✅ Updated payments for percentage user:', {
            beforeCount: user.payments.length,
            afterCount: updatedPayments.length,
            addedCount: results.length,
            totalAmount
          });
          
          return {
            ...user,
            payments: updatedPayments,
            receivedAmount: user.receivedAmount + totalAmount,
            balance: user.balance - totalAmount
          };
        }
        return user;
      })
    );
  } else {
    // Оновлюємо стан для працівників на ставці
    setPayroll((prev: PayrollData | null) => {
      if (!prev) return prev;
      
      return {
        ...prev,
        users: prev.users.map(user => {
          let userUserId: string;
          if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
            userUserId = (user.userId as any)._id.toString();
          } else {
            userUserId = String(user.userId || '');
          }
          
          if (userUserId === userId) {
            // Видаляємо тимчасові записи, якщо є реальні
            const hasRealIds = results.some(r => !r._id.startsWith('temp_'));
            let updatedPayments = [...user.payments];
            
            if (hasRealIds) {
              // Видаляємо всі тимчасові записи для цього користувача
              updatedPayments = updatedPayments.filter(p => !p._id.startsWith('temp_'));
              console.log('🗑️ Removed temp payments for fixed user, count before:', user.payments.length, 'after:', updatedPayments.length);
            }
            
            // Додаємо нові платежі
            updatedPayments = [...updatedPayments, ...results].sort((a, b) => 
              new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
            );
            
            const totalAmount = results.reduce((sum, p) => sum + p.amount, 0);
            
            console.log('✅ Updated payments for fixed user:', {
              beforeCount: user.payments.length,
              afterCount: updatedPayments.length,
              addedCount: results.length,
              totalAmount
            });
            
            return {
              ...user,
              payments: updatedPayments,
              receivedAmount: user.receivedAmount + totalAmount,
              balance: user.balance - totalAmount
            };
          }
          return user;
        })
      };
    });
  }
};

// Функція для визначення типу користувача
export const isUserPercentageType = (user: any): boolean => {
  return !('salaryType' in user);
};

// Функція для нормалізації userId
export const normalizeUserId = (userId: any): string => {
  if (typeof userId === 'string') {
    return userId;
  } else if (userId && typeof userId === 'object' && '_id' in userId) {
    return (userId as any)._id.toString();
  } else {
    return String(userId || '');
  }
};
