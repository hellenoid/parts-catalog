import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Payroll from '../../models/Payroll';
import User from '../../models/User';
import { verifyToken } from '../../lib/auth';
import CurrencyRate from '../../models/CurrencyRate';

// Функція для розрахунку receivedAmount з платежів
function calculateReceivedAmount(payments: any[]): number {
  if (!payments || !Array.isArray(payments)) {
    return 0;
  }
  
  return payments.reduce((sum, payment) => {
    // Враховуємо тільки UAH платежі або конвертовані з USD
    const paymentCurrency = payment.currency || 'UAH';
    const hasOriginalCurrency = (payment as any).originalCurrency === 'USD' && (payment as any).exchangeRate;
    
    if (paymentCurrency === 'UAH' || hasOriginalCurrency) {
      const amount = parseFloat(String(payment.amount)) || 0;
      return sum + amount;
    }
    return sum;
  }, 0);
}

// POST - додати запис про отримання коштів
export async function POST(request: NextRequest) {
  try {
    console.log('🚀 POST /api/payroll/payment called');
    
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !user.permissions?.tools) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { year, month, userId, amount, paymentDate, currency, originalCurrency, exchangeRate, comment } = body;

    if (!userId || !amount || !paymentDate) {
      return NextResponse.json({ 
        error: 'Необхідні поля: userId, amount, paymentDate' 
      }, { status: 400 });
    }

    // Визначаємо period за датою платежу, а не за обраним місяцем у фільтрі
    const paymentDateObj = new Date(paymentDate);
    const paymentYear = paymentDateObj.getFullYear();
    const paymentMonth = paymentDateObj.getMonth() + 1; // getMonth() повертає 0-11, тому +1

    // Нормалізуємо userId з запиту
    const userIdStr = typeof userId === 'string' ? userId : String(userId);
    const normalizedUserId = userIdStr.trim();

    // Імпортуємо mongoose для порівняння ObjectId
    const mongoose = await import('mongoose');

    // Шукаємо відомість за місяць, який відповідає даті платежу
    const payroll = await Payroll.findOne({ year: paymentYear, month: paymentMonth });
    if (!payroll) {
      return NextResponse.json({ 
        error: `Зарплатна відомість за ${paymentMonth}/${paymentYear} не знайдена. Створіть відомість за цей місяць спочатку.` 
      }, { status: 404 });
    }

    // Знаходимо користувача з нормалізованим порівнянням
    const availableUserIds = payroll.users.map((u: any, index: number) => {
      let uId: string = 'unknown';
      let uIdType = 'unknown';
      if (!u.userId) {
        uId = 'null';
        uIdType = 'null';
      } else if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
        uIdType = 'object with _id';
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
        uIdType = 'ObjectId';
      } else {
        uId = String(u.userId);
        uIdType = typeof u.userId;
      }
      return {
        index,
        userId: uId,
        userIdType: uIdType,
        userName: u.userName || 'unknown',
        match: uId.trim() === normalizedUserId
      };
    });
    
    const userIndex = payroll.users.findIndex((u: any) => {
      let uId: string;
      if (!u.userId) return false;
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId.trim() === normalizedUserId;
    });

    if (userIndex === -1) {
      return NextResponse.json({ error: 'Користувач не знайдений у відомості' }, { status: 404 });
    }

    const userPayroll = payroll.users[userIndex];

    const finalCurrency = currency || 'UAH';
    const paymentAmount = parseFloat(amount);
    
    // Функція для отримання курсу купівлі USD на дату
    const getUSDBuyRate = async (date: Date): Promise<number | null> => {
      try {
        const dateStr = date.toISOString().split('T')[0];
        const startOfDay = new Date(dateStr);
        startOfDay.setUTCHours(0, 0, 0, 0);
        const endOfDay = new Date(dateStr);
        endOfDay.setUTCHours(23, 59, 59, 999);
        
        // Спочатку шукаємо курс на точну дату
        let rate = await CurrencyRate.findOne({
          date: { $gte: startOfDay, $lte: endOfDay },
          currency: 'USD'
        }).sort({ date: -1 });
        
        if (rate) {
          console.log('Знайдено курс USD на дату виплати:', {
            date: dateStr,
            buyRate: rate.buyRate,
            sellRate: rate.sellRate
          });
          return rate.buyRate;
        }
        
        // Якщо не знайдено, шукаємо найближчий попередній курс
        rate = await CurrencyRate.findOne({
          date: { $lte: endOfDay },
          currency: 'USD'
        }).sort({ date: -1 });
        
        if (rate) {
          console.log('Знайдено найближчий попередній курс USD:', {
            date: dateStr,
            rateDate: rate.date,
            buyRate: rate.buyRate,
            sellRate: rate.sellRate
          });
          return rate.buyRate;
        }
        
        console.warn('Курс USD не знайдено для дати:', dateStr);
        return null;
      } catch (error) {
        console.error('Помилка отримання курсу USD:', error);
        return null;
      }
    };

    // Функція для розрахунку USD балансу з урахуванням залишку з попереднього місяця
    const calculateUSDBalance = (userPayrollData: any, previousBalanceUSD: number = 0, manualPreviousBalance: number = 0): number => {
      if (!userPayrollData || !userPayrollData.salaryUSD || userPayrollData.salaryUSD <= 0) {
        return 0;
      }

      // Нормалізуємо salaryType
      let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
      if (userPayrollData.salaryType) {
        const salaryTypeStr = String(userPayrollData.salaryType).trim().toLowerCase();
        if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
          normalizedSalaryType = salaryTypeStr;
        }
      }

      // Розраховуємо calculatedAmountUSD
      let calculatedAmountUSD = 0;
      if (normalizedSalaryType === 'daily') {
        calculatedAmountUSD = (userPayrollData.salaryUSD || 0) * (userPayrollData.workedDays || 0);
      } else {
        calculatedAmountUSD = userPayrollData.salaryUSD > 0 && userPayrollData.workingDays > 0 
          ? (userPayrollData.salaryUSD / userPayrollData.workingDays) * (userPayrollData.workedDays || 0)
          : 0;
      }

      // Застосовуємо округлення, якщо roundToTen встановлено
      if (userPayrollData.roundToTen && calculatedAmountUSD > 0) {
        calculatedAmountUSD = Math.round(calculatedAmountUSD / 10) * 10;
      }

      // Розраховуємо receivedAmountUSD з payments (без урахування поточної виплати)
      let receivedAmountUSD = 0;
      if (userPayrollData.payments && Array.isArray(userPayrollData.payments)) {
        receivedAmountUSD = userPayrollData.payments.reduce((sum: number, payment: any) => {
          if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
            const originalAmount = payment.amount / payment.exchangeRate;
            return sum + originalAmount;
          } else if (payment.currency === 'USD') {
            return sum + payment.amount;
          }
          return sum;
        }, 0);
      }

      // Розраховуємо balanceUSD з урахуванням залишку з попереднього місяця в USD
      const totalPreviousBalanceUSD = previousBalanceUSD + manualPreviousBalance;
      return calculatedAmountUSD + totalPreviousBalanceUSD - receivedAmountUSD;
    };

    // Отримуємо залишок з попереднього місяця (потрібно для розрахунку балансу)
    let previousMonth = paymentMonth - 1;
    let previousYear = paymentYear;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = paymentYear - 1;
    }

    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    });

    let previousBalance = 0;
    let previousBalanceUSD = 0;
    let manualPreviousBalance = 0;
    
    if (previousPayroll) {
      const previousUserData = previousPayroll.users.find((u: any) => {
        let uId: string;
        if (!u.userId) return false;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        } else {
          uId = String(u.userId);
        }
        return uId.trim() === normalizedUserId;
      });
      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
        manualPreviousBalance = previousUserData.manualPreviousBalance || 0;
        
        // Розраховуємо previousBalanceUSD з попереднього місяця
        if (previousUserData.salaryUSD && previousUserData.salaryUSD > 0) {
          let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
          if (previousUserData.salaryType) {
            const salaryTypeStr = String(previousUserData.salaryType).trim().toLowerCase();
            if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
              normalizedSalaryType = salaryTypeStr;
            }
          }
          
          let calculatedAmountUSD = 0;
          if (normalizedSalaryType === 'daily') {
            calculatedAmountUSD = (previousUserData.salaryUSD || 0) * (previousUserData.workedDays || 0);
          } else {
            calculatedAmountUSD = previousUserData.salaryUSD > 0 && previousUserData.workingDays > 0 
              ? (previousUserData.salaryUSD / previousUserData.workingDays) * (previousUserData.workedDays || 0)
              : 0;
          }
          
          if (previousUserData.roundToTen && calculatedAmountUSD > 0) {
            calculatedAmountUSD = Math.round(calculatedAmountUSD / 10) * 10;
          }
          
          let receivedAmountUSD = 0;
          if (previousUserData.payments && Array.isArray(previousUserData.payments)) {
            receivedAmountUSD = previousUserData.payments.reduce((sum: number, payment: any) => {
              if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
                const originalAmount = payment.amount / payment.exchangeRate;
                return sum + originalAmount;
              } else if (payment.currency === 'USD') {
                return sum + payment.amount;
              }
              return sum;
            }, 0);
          }
          
          previousBalanceUSD = calculatedAmountUSD - receivedAmountUSD;
        }
      }
    }

    // Ініціалізуємо змінну для нового платежу
    let newPayment: any = null;

    // Розраховуємо поточний грн баланс (для визначення скільки можна списати з грн)
    // Для працівників зі змішаними ставками потрібно враховувати тільки грн частину отриманих коштів
    let currentUAHBalance;
    const hasMixedCurrencies = (userPayroll.salaryUSD && userPayroll.salaryUSD > 0) || 
                               (userPayroll.calculatedAmountUSD && userPayroll.calculatedAmountUSD > 0) ||
                               (userPayroll.salary && userPayroll.salaryUSD && userPayroll.salaryUSD > 0);
    
    console.log('Початкова діагностика даних працівника:', {
      userId: normalizedUserId,
      hasMixedCurrencies,
      salaryUSD: userPayroll.salaryUSD,
      calculatedAmountUSD: userPayroll.calculatedAmountUSD,
      salary: userPayroll.salary,
      calculatedAmount: userPayroll.calculatedAmount,
      balance: userPayroll.balance,
      receivedAmount: userPayroll.receivedAmount,
      previousBalance,
      paymentAmount,
      paymentCurrency: finalCurrency
    });
    
    if (hasMixedCurrencies) {
      console.log('📍 EXECUTING: hasMixedCurrencies === TRUE branch');
      // Для працівників з USD ставкою: розраховуємо тільки грн частину
      // Отримуємо тільки грн виплати (без конвертованих з USD)
      let receivedUAHAmount = 0;
      if (userPayroll.payments && Array.isArray(userPayroll.payments)) {
        receivedUAHAmount = userPayroll.payments.reduce((sum: number, payment: any) => {
          if (payment.currency === 'UAH' && payment.originalCurrency !== 'USD') {
            // Рахуємо тільки прямі грн виплати (не ті, що були конвертовані з USD)
            return sum + payment.amount;
          }
          return sum;
        }, 0);
      }
      
      // Грн баланс = грн ставка + залишок з попереднього місяця - отримані грн (без конвертованих)
      currentUAHBalance = userPayroll.calculatedAmount + previousBalance - receivedUAHAmount;
      console.log('Розрахунок грн балансу для працівника зі змішаними ставками:', {
        calculatedAmount: userPayroll.calculatedAmount,
        previousBalance,
        receivedUAHAmount,
        currentUAHBalance,
        totalReceived: userPayroll.receivedAmount,
        salaryUSD: userPayroll.salaryUSD,
        calculatedAmountUSD: userPayroll.calculatedAmountUSD,
        hasMixedCurrencies,
        allPayments: userPayroll.payments?.map((p: any) => ({
          amount: p.amount,
          currency: p.currency,
          originalCurrency: p.originalCurrency,
          paymentDate: p.paymentDate
        }))
      });
    } else {
      console.log('📍 EXECUTING: hasMixedCurrencies === FALSE branch');
      // Для працівників тільки з грн ставкою: стара логіка
      currentUAHBalance = (userPayroll.calculatedAmount + previousBalance) - (userPayroll.receivedAmount || 0);
      console.log('Розрахунок грн балансу для працівника з тільки грн ставкою:', {
        calculatedAmount: userPayroll.calculatedAmount,
        previousBalance,
        receivedAmount: userPayroll.receivedAmount,
        currentUAHBalance
      });
    }
    
    // Якщо виплата в грн і працівник має ставку в USD, спочатку списуємо з грн балансу, потім з USD
    // Якщо виплата в USD, списуємо безпосередньо з USD балансу
    let uahAmountToDeduct = 0; // Частина виплати, яка списується з грн балансу
    let usdAmountToDeduct = 0; // Частина виплати, яка списується з USD балансу
    let usdBuyRate = null;
    
    if (finalCurrency === 'USD') {
      // Якщо виплата в USD, завжди записуємо її як USD виплату
      // Списуємо з USD балансу (не більше ніж є, якщо баланс позитивний)
      if (hasMixedCurrencies) {
        // Розраховуємо поточний USD баланс (без урахування поточної виплати)
        const currentUSDBalance = calculateUSDBalance(userPayroll, previousBalanceUSD, manualPreviousBalance);
        // Списуємо з USD балансу (не більше ніж є, якщо баланс позитивний)
        // Але завжди записуємо виплату, навіть якщо баланс від'ємний
        usdAmountToDeduct = currentUSDBalance > 0 
          ? Math.min(paymentAmount, currentUSDBalance)
          : paymentAmount; // Якщо баланс від'ємний, все одно записуємо виплату
      } else {
        // Якщо немає USD ставки, просто записуємо виплату в USD
        usdAmountToDeduct = paymentAmount;
      }
    } else if (finalCurrency === 'UAH' && hasMixedCurrencies) {
      // Якщо виплата в грн і працівник має ставку в USD, спочатку списуємо з грн балансу, потім з USD
      console.log('Обробка грн виплати для працівника зі змішаними ставками:', {
        paymentAmount,
        currentUAHBalance,
        userHasUSDBalance: hasMixedCurrencies,
        salaryUSD: userPayroll.salaryUSD,
        calculatedAmountUSD: userPayroll.calculatedAmountUSD
      });
      
      // Спочатку списуємо з грн балансу (не більше ніж є)
      uahAmountToDeduct = Math.min(paymentAmount, Math.max(0, currentUAHBalance));
      
      console.log('🔢 UAH amount calculation in mixed branch:', {
        paymentAmount,
        currentUAHBalance,
        uahAmountToDeduct,
        willCreateUAHPayment: uahAmountToDeduct > 0
      });
      
      // Розраховуємо залишок виплати, який потрібно списати з USD балансу
      const remainingUAH = paymentAmount - uahAmountToDeduct;
      
      console.log('Розподіл виплати:', {
        totalPayment: paymentAmount,
        uahPart: uahAmountToDeduct,
        remainingForUSD: remainingUAH
      });
      
      if (remainingUAH > 0.01) { // Якщо є залишок після списання з грн
        // Розраховуємо поточний USD баланс (без урахування поточної виплати)
        const currentUSDBalance = calculateUSDBalance(userPayroll, previousBalanceUSD, manualPreviousBalance);
        
        console.log('Перевірка USD балансу для залишку:', {
          remainingUAH,
          currentUSDBalance,
          willConvertToUSD: currentUSDBalance > 0
        });
        
        if (currentUSDBalance > 0) {
          // Отримуємо курс купівлі USD на дату виплати
          // ВАЖЛИВО: завжди отримуємо курс з API на дату виплати, не використовуємо exchangeRate з фронтенду
          usdBuyRate = await getUSDBuyRate(paymentDateObj);
          
          // Якщо курс не знайдено в API, логуємо помилку
          if (!usdBuyRate || usdBuyRate <= 0) {
            console.error('Курс USD на дату виплати не знайдено:', {
              paymentDate: paymentDateObj.toISOString(),
              paymentDateStr: paymentDateObj.toISOString().split('T')[0],
              exchangeRateFromFrontend: exchangeRate
            });
            // Не списуємо з USD балансу, якщо курс не знайдено
            // Залишок виплати залишиться несплаченим
          } else {
            // Конвертуємо залишок виплати в USD
            const requiredUSD = remainingUAH / usdBuyRate;
            
            console.log('Конвертація залишку в USD:', {
              remainingUAH,
              usdBuyRate,
              requiredUSD,
              maxDeductible: Math.min(requiredUSD, currentUSDBalance)
            });
            
            // Списуємо з USD балансу (не більше ніж є)
            usdAmountToDeduct = Math.min(requiredUSD, currentUSDBalance);
            
            // ВАЖЛИВО: Розраховуємо скільки грн було використано для конвертації
            const uahUsedForUSD = usdAmountToDeduct * usdBuyRate;
            
            // Оновлюємо суми:
            // uahAmountToDeduct залишається як є (списано з грн балансу)
            // Але потрібно додати залишок грн після конвертації
            const remainingUAHAfterUSD = remainingUAH - uahUsedForUSD;
            
            console.log('Розрахунок після конвертації:', {
              originalRemaining: remainingUAH,
              usdAmountToDeduct,
              uahUsedForUSD,
              remainingUAHAfterUSD,
              finalUAHPayment: uahAmountToDeduct + remainingUAHAfterUSD
            });
            
            // Додаємо залишок до гривневої виплати
            if (remainingUAHAfterUSD > 0.01) {
              uahAmountToDeduct += remainingUAHAfterUSD;
              console.log('Додано залишок до грн виплати:', remainingUAHAfterUSD);
            }
          }
        } else {
          console.log('USD баланс відсутній або від\'ємний, залишок не конвертується');
          // Якщо USD баланс відсутній, весь залишок додається до грн виплати
          uahAmountToDeduct += remainingUAH;
          console.log('Весь залишок додано до грн виплати:', remainingUAH);
        }
      }
    } else if (finalCurrency === 'UAH') {
      console.log('📍 Executing: No USD currencies branch (finalCurrency === UAH)');
      // Якщо немає USD ставки, списуємо всю виплату з грн балансу
      uahAmountToDeduct = paymentAmount;
      console.log('Обробка грн виплати для працівника без USD ставки:', {
        paymentAmount,
        uahAmountToDeduct
      });
    } else {
      console.log('📍 Executing: ELSE branch - this should not happen');
    }  

    // Додаємо записи про отримання коштів
    // Якщо виплата розділена між грн та USD, додаємо окремі записи для кожної частини
    
    console.log('🔍 Payment processing variables:', {
      finalCurrency,
      uahAmountToDeduct,
      usdAmountToDeduct,
      paymentAmount,
      hasUSDRate: !!(userPayroll.salaryUSD && userPayroll.salaryUSD > 0)
    });
    
    // Функція для округлення суми до кратних 10 (тільки для UAH)
    const roundToTen = (amount: number): number => {
      return Math.round(amount / 10) * 10;
    };
    
    // Додаємо запис про виплату в грн (якщо є частина, яка списується з грн балансу)
    console.log('🔍 Before UAH payment check:', {
      uahAmountToDeduct,
      condition: uahAmountToDeduct > 0
    });
    
    if (uahAmountToDeduct > 0) {
      console.log('📍 Entering UAH payment branch:', { uahAmountToDeduct });
      // Округлюємо гривневу суму до кратних 10
      const roundedUahAmount = roundToTen(uahAmountToDeduct);
      
      const uahPaymentRecord: any = {
        amount: roundedUahAmount,
        paymentDate: paymentDateObj,
        currency: 'UAH',
        period: {
          year: paymentYear,
          month: paymentMonth
        },
        createdAt: new Date()
      };

      // Зберігаємо оригінальну валюту та курс обміну, якщо вони передані (для ручної конвертації)
      if (originalCurrency && uahAmountToDeduct === paymentAmount) {
        // Якщо вся виплата в грн, зберігаємо оригінальну валюту
        uahPaymentRecord.originalCurrency = originalCurrency;
      }
      if (exchangeRate && uahAmountToDeduct === paymentAmount) {
        // Якщо вся виплата в грн, зберігаємо курс обміну
        uahPaymentRecord.exchangeRate = parseFloat(exchangeRate);
      }
      if (comment) {
        uahPaymentRecord.comment = comment;
      }
      
      userPayroll.payments.push(uahPaymentRecord);
      // Додаємо до receivedAmount тільки округлену частину, яка списується з грн балансу
      userPayroll.receivedAmount = (userPayroll.receivedAmount || 0) + roundedUahAmount;
      
      // Зберігаємо посилання на щойно створений платіж для повернення
      newPayment = uahPaymentRecord;
      
      console.log('✅ Set newPayment from uahPaymentRecord:', {
        paymentId: newPayment._id,
        amount: newPayment.amount,
        currency: newPayment.currency
      });
      
      console.log('Створено грн виплату з округленням:', {
        originalAmount: uahAmountToDeduct,
        roundedAmount: roundedUahAmount,
        difference: roundedUahAmount - uahAmountToDeduct
      });
    }

    // Додаємо запис про виплату в USD
    // Якщо виплата в USD, завжди створюємо запис з currency: 'USD'
    if (finalCurrency === 'USD') {
      console.log('📍 Entering USD payment branch:', { finalCurrency, paymentAmount });
      const usdPaymentRecord: any = {
        amount: paymentAmount,
        paymentDate: paymentDateObj,
        currency: 'USD',
        period: { 
          year: paymentYear, 
          month: paymentMonth
        },
        createdAt: new Date()
      };
      
      // ВАЖЛИВО: Зберігаємо курс обміну ТІЛЬКИ якщо виплата була в грн, але знімалася з USD
      // Якщо originalCurrency === 'USD', це означає що виплата була в грн, але знімалася з USD балансу
      // Якщо originalCurrency немає або не 'USD', це пряма виплата в USD - курс НЕ зберігаємо
      if (originalCurrency === 'USD') {
        // Виплата була в грн, але знімалася з USD - зберігаємо курс для відображення еквіваленту
        usdPaymentRecord.originalCurrency = originalCurrency;
        
        // Зберігаємо курс обміну: завжди отримуємо з API на дату виплати для коректності
        let rateToUse = null;
        const rateFromAPI = await getUSDBuyRate(paymentDateObj);
        if (rateFromAPI && rateFromAPI > 0) {
          rateToUse = rateFromAPI;
          console.log('Виплата в грн зі списанням з USD - зберігаємо курс:', {
            date: paymentDateObj.toISOString().split('T')[0],
            rate: rateToUse,
            exchangeRateFromFrontend: exchangeRate
          });
        } else if (exchangeRate) {
          // Якщо курс з API не знайдено, використовуємо курс з фронтенду
          rateToUse = parseFloat(exchangeRate);
          console.warn('Курс з API не знайдено, використовуємо курс з фронтенду:', {
            date: paymentDateObj.toISOString().split('T')[0],
            rate: rateToUse
          });
        }
        
        if (rateToUse) {
          usdPaymentRecord.exchangeRate = rateToUse;
        }
      } else {
        // Пряма виплата в USD - НЕ зберігаємо курс обміну
        console.log('Пряма виплата в USD - курс не зберігається:', {
          date: paymentDateObj.toISOString().split('T')[0],
          amount: paymentAmount,
          originalCurrency: originalCurrency || 'не вказано'
        });
      }

      if (comment) {
        usdPaymentRecord.comment = comment;
      }

      userPayroll.payments.push(usdPaymentRecord);
      
      // Для USD виплат не додаємо до receivedAmount (який в грн)
      // receivedAmount використовується тільки для грн балансу
      
      // Зберігаємо посилання на щойно створений платіж для повернення
      newPayment = usdPaymentRecord;
      
      console.log('✅ Set newPayment from first usdPaymentRecord:', {
        paymentId: newPayment._id,
        amount: newPayment.amount,
        currency: newPayment.currency
      });
    } else if (usdAmountToDeduct > 0 && finalCurrency === 'UAH') {
      console.log('📍 Entering mixed payment branch (UAH with USD deduction):', { 
        usdAmountToDeduct, 
        finalCurrency,
        usdBuyRate 
      });
      // Якщо виплата в UAH і частина списується з USD, створюємо запис для USD частини
      // ВАЖЛИВО: usdBuyRate має бути отриманий з API на дату виплати, не з фронтенду
      if (!usdBuyRate || usdBuyRate <= 0) {
        console.error('Помилка: спроба створити USD виплату без курсу обміну', {
          paymentDate: paymentDateObj.toISOString(),
          usdAmountToDeduct,
          exchangeRateFromFrontend: exchangeRate
        });
        // Не створюємо запис, якщо курс не знайдено
      } else {
        // Розраховуємо суму в грн, яка була конвертована в USD
        const uahAmountConverted = usdAmountToDeduct * usdBuyRate;
        
        const usdPaymentRecord: any = {
          amount: usdAmountToDeduct,
          paymentDate: paymentDateObj,
          currency: 'USD',
          period: { 
            year: paymentYear, 
            month: paymentMonth
          },
          createdAt: new Date(),
          isAutoDeducted: true, // Позначка що це автоматичне списання
          relatedUahPayment: uahAmountConverted, // Сума в грн, яка була конвертована в USD
          exchangeRate: usdBuyRate // Курс, за яким було конвертовано (з API на дату виплати)
        };
        
        if (comment) {
          usdPaymentRecord.comment = comment;
        }
        
        userPayroll.payments.push(usdPaymentRecord);
        
        // Переконуємося, що масив payments оновлено
        userPayroll.markModified('payments');
        
        // Зберігаємо посилання на щойно створений платіж для повернення
        newPayment = usdPaymentRecord;
        
        console.log('✅ Set newPayment from second usdPaymentRecord:', {
          paymentId: newPayment._id,
          amount: newPayment.amount,
          currency: newPayment.currency,
          isAutoDeducted: newPayment.isAutoDeducted
        });
        
        // Логування для діагностики
        console.log('Створено USD виплату з автоматичним списанням:', {
          amount: usdAmountToDeduct,
          currency: 'USD',
          isAutoDeducted: usdPaymentRecord.isAutoDeducted,
          relatedUahPayment: usdPaymentRecord.relatedUahPayment,
          exchangeRate: usdPaymentRecord.exchangeRate,
          paymentDate: paymentDateObj.toISOString()
        });
      }
    }
    
    // Якщо немає USD ставки або виплата не розділена, додаємо один запис для UAH
    if (uahAmountToDeduct === 0 && usdAmountToDeduct === 0 && finalCurrency === 'UAH') {
      console.log('📍 Entering single UAH payment branch:', { 
        uahAmountToDeduct, 
        usdAmountToDeduct, 
        finalCurrency 
      });
      // Округлюємо гривневу суму до кратних 10
      const roundedAmount = roundToTen(paymentAmount);
      
      const paymentRecord: any = {
        amount: roundedAmount,
        paymentDate: paymentDateObj,
        currency: finalCurrency,
        period: { 
          year: paymentYear, 
          month: paymentMonth
        },
        createdAt: new Date()
      };
      
      // Зберігаємо оригінальну валюту та курс обміну, якщо вони передані
      if (originalCurrency) {
        paymentRecord.originalCurrency = originalCurrency;
      }
      if (exchangeRate) {
        paymentRecord.exchangeRate = parseFloat(exchangeRate);
      }
      if (comment) {
        paymentRecord.comment = comment;
      }

      userPayroll.payments.push(paymentRecord);
      userPayroll.receivedAmount = (userPayroll.receivedAmount || 0) + roundedAmount;
      
      // Зберігаємо посилання на щойно створений платіж для повернення
      newPayment = userPayroll.payments[userPayroll.payments.length - 1];
      
      console.log('✅ Set newPayment from paymentRecord (last in array):', {
        paymentId: newPayment._id,
        amount: newPayment.amount,
        currency: newPayment.currency,
        totalPayments: userPayroll.payments.length
      });
      
      console.log('Створено єдину грн виплату з округленням:', {
        originalAmount: paymentAmount,
        roundedAmount,
        difference: roundedAmount - paymentAmount
      });
    }

    const totalAmount = userPayroll.calculatedAmount + previousBalance;
    
    // Перераховуємо receivedAmount з усіх платежів для забезпечення консистентності
    userPayroll.receivedAmount = calculateReceivedAmount(userPayroll.payments);
    
    userPayroll.balance = totalAmount - userPayroll.receivedAmount;

    payroll.updatedAt = new Date();
    await payroll.save();

    // Перераховуємо залишки у всіх наступних місяцях після додавання виплати
    try {
      let nextMonth = paymentMonth + 1;
      let nextYear = paymentYear;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear = paymentYear + 1;
      }
      
      // Перераховуємо залишки для наступних місяців (максимум 12 місяців вперед)
      // Важливо: перераховуємо ВСІ наступні місяці, навіть якщо у них немає виплат,
      // тому що баланс попереднього місяця змінився через додавання виплати
      for (let i = 0; i < 12; i++) {
        const nextPayroll = await Payroll.findOne({ year: nextYear, month: nextMonth });
        if (!nextPayroll) {
          break; // Якщо немає відомості за наступний місяць, зупиняємося
        }
        
        const nextUserData = nextPayroll.users.find((u: any) => {
          let uId: string;
          if (!u.userId) return false;
          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else if (u.userId instanceof mongoose.Types.ObjectId) {
            uId = u.userId.toString();
          } else {
            uId = String(u.userId);
          }
          return uId.trim() === normalizedUserId;
        });
        
        if (nextUserData) {
          // Отримуємо залишок з попереднього місяця (відносно наступного місяця)
          let prevMonthForNext = nextMonth - 1;
          let prevYearForNext = nextYear;
          if (prevMonthForNext === 0) {
            prevMonthForNext = 12;
            prevYearForNext = nextYear - 1;
          }
          
          const prevPayrollForNext = await Payroll.findOne({ 
            year: prevYearForNext, 
            month: prevMonthForNext 
          });
          
          let prevBalanceForNext = 0;
          if (prevPayrollForNext) {
            const prevUserDataForNext = prevPayrollForNext.users.find((u: any) => {
              let uId: string;
              if (!u.userId) return false;
              if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                uId = (u.userId as any)._id.toString();
              } else if (u.userId instanceof mongoose.Types.ObjectId) {
                uId = u.userId.toString();
              } else {
                uId = String(u.userId);
              }
              return uId.trim() === normalizedUserId;
            });
            if (prevUserDataForNext) {
              prevBalanceForNext = prevUserDataForNext.balance || 0;
            }
          }
          
          // Перераховуємо залишок для наступного місяця
          const oldBalanceForNext = nextUserData.balance || 0;
          const totalAmountForNext = (nextUserData.calculatedAmount || 0) + prevBalanceForNext;
          const newBalanceForNext = totalAmountForNext - (nextUserData.receivedAmount || 0);
          
          console.log('POST payment: Перерахунок балансу для наступного місяця:', {
            userId: normalizedUserId,
            paymentMonth,
            paymentYear,
            nextMonth,
            nextYear,
            prevMonthForNext,
            prevYearForNext,
            oldBalance: oldBalanceForNext,
            newBalance: newBalanceForNext,
            calculatedAmount: nextUserData.calculatedAmount,
            previousBalance: prevBalanceForNext,
            receivedAmount: nextUserData.receivedAmount,
            needsUpdate: oldBalanceForNext !== newBalanceForNext
          });
          
          if (oldBalanceForNext !== newBalanceForNext) {
            console.log('POST payment: Оновлюємо баланс для наступного місяця:', {
              month: nextMonth,
              year: nextYear,
              oldBalance: oldBalanceForNext,
              newBalance: newBalanceForNext
            });
            
            nextUserData.balance = newBalanceForNext;
            nextPayroll.markModified('users');
            await nextPayroll.save();
          }
        }
        
        // Переходимо до наступного місяця
        nextMonth++;
        if (nextMonth > 12) {
          nextMonth = 1;
          nextYear++;
        }
      }
    } catch (error: any) {
      console.error('POST payment: Помилка перерахунку залишків для наступних місяців:', error);
      // Не блокуємо основний запит, якщо перерахунок не вдався
    }

    // Convert to plain object to avoid circular references when serializing
    const payrollObj = payroll.toObject ? payroll.toObject() : payroll;
    
    console.log('🔍 Final newPayment check before return:', {
      newPaymentExists: !!newPayment,
      newPaymentId: newPayment?._id,
      newPaymentData: newPayment,
      userPayrollPaymentsCount: userPayroll.payments?.length || 0,
      lastPaymentInArray: userPayroll.payments?.[userPayroll.payments?.length - 1]
    });
    
    // Якщо newPayment не визначено, знаходимо останній доданий платіж
    if (!newPayment && userPayroll.payments && userPayroll.payments.length > 0) {
      newPayment = userPayroll.payments[userPayroll.payments.length - 1];
      console.log('🔧 Fixed newPayment from array:', {
        paymentId: newPayment._id,
        amount: newPayment.amount
      });
    }
    
    // Конвертуємо ObjectId в рядок для правильної серіалізації
    const paymentForResponse = newPayment && newPayment._id ? {
      ...newPayment,
      _id: newPayment._id.toString()
    } : null;
    
    console.log('📤 Returning response:', {
      hasPayroll: !!payrollObj,
      hasNewPayment: !!paymentForResponse,
      newPaymentId: paymentForResponse?._id,
      newPaymentData: paymentForResponse
    });
    
    return NextResponse.json({ 
      payroll: payrollObj,
      payment: paymentForResponse 
    });
  } catch (error: any) {
    console.error('Помилка додавання запису про отримання коштів:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

// DELETE - видалити запис про отримання коштів
export async function DELETE(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !user.permissions?.tools) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    const userId = searchParams.get('userId');
    const paymentId = searchParams.get('paymentId');

    if (!year || !month || !userId || !paymentId) {
      return NextResponse.json({ 
        error: 'Необхідні параметри: year, month, userId, paymentId' 
      }, { status: 400 });
    }

    const payroll = await Payroll.findOne({ 
      year: parseInt(year), 
      month: parseInt(month) 
    });
    
    if (!payroll) {
      return NextResponse.json({ error: 'Зарплатна відомість не знайдена' }, { status: 404 });
    }

    // Нормалізуємо userId з запиту
    const userIdStr = typeof userId === 'string' ? userId : String(userId);
    const normalizedUserId = userIdStr.trim();

    // Імпортуємо mongoose для порівняння ObjectId
    const mongoose = await import('mongoose');

    // Знаходимо користувача з нормалізованим порівнянням
    const userIndex = payroll.users.findIndex((u: any) => {
      let uId: string;
      if (!u.userId) return false;
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId.trim() === normalizedUserId;
    });

    if (userIndex === -1) {
      return NextResponse.json({ error: 'Користувач не знайдений у відомості' }, { status: 404 });
    }

    const userPayroll = payroll.users[userIndex];
    const paymentIndex = userPayroll.payments.findIndex(
      (p: any) => p._id.toString() === paymentId
    );

    if (paymentIndex === -1) {
      return NextResponse.json({ error: 'Запис про отримання коштів не знайдений' }, { status: 404 });
    }

    const payment = userPayroll.payments[paymentIndex];
    // Віднімаємо від receivedAmount тільки якщо валюта UAH або була конвертована з USD в UAH
    // Якщо валюта USD і не конвертується, не віднімаємо від receivedAmount (який в UAH)
    const paymentCurrency = payment.currency || 'UAH';
    const hasOriginalCurrency = (payment as any).originalCurrency === 'USD' && (payment as any).exchangeRate;
    if (paymentCurrency === 'UAH' || hasOriginalCurrency) {
      userPayroll.receivedAmount = Math.max(0, userPayroll.receivedAmount - payment.amount);
    }
    userPayroll.payments.splice(paymentIndex, 1);

    // Перераховуємо залишок
    let previousMonth = parseInt(month) - 1;
    let previousYear = parseInt(year);
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = previousYear - 1;
    }

    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    });

    let previousBalance = 0;
    if (previousPayroll) {
      const previousUserData = previousPayroll.users.find((u: any) => {
        let uId: string;
        if (!u.userId) return false;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        } else {
          uId = String(u.userId);
        }
        return uId.trim() === normalizedUserId;
      });
      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
      }
    }

    const totalAmount = userPayroll.calculatedAmount + previousBalance;
    
    // Перераховуємо receivedAmount з усіх платежів для забезпечення консистентності
    userPayroll.receivedAmount = calculateReceivedAmount(userPayroll.payments);
    
    userPayroll.balance = totalAmount - userPayroll.receivedAmount;

    payroll.updatedAt = new Date();
    await payroll.save();

    // Перераховуємо залишки у всіх наступних місяцях після видалення виплати
    try {
      let nextMonth = parseInt(month) + 1;
      let nextYear = parseInt(year);
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear = nextYear + 1;
      }
      
      // Перераховуємо залишки для наступних місяців (максимум 12 місяців вперед)
      for (let i = 0; i < 12; i++) {
        const nextPayroll = await Payroll.findOne({ year: nextYear, month: nextMonth });
        if (!nextPayroll) {
          break; // Якщо немає відомості за наступний місяць, зупиняємося
        }
        
        const nextUserData = nextPayroll.users.find((u: any) => {
          let uId: string;
          if (!u.userId) return false;
          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else if (u.userId instanceof mongoose.Types.ObjectId) {
            uId = u.userId.toString();
          } else {
            uId = String(u.userId);
          }
          return uId.trim() === normalizedUserId;
        });
        
        if (nextUserData) {
          // Отримуємо залишок з попереднього місяця (відносно наступного місяця)
          let prevMonthForNext = nextMonth - 1;
          let prevYearForNext = nextYear;
          if (prevMonthForNext === 0) {
            prevMonthForNext = 12;
            prevYearForNext = nextYear - 1;
          }
          
          const prevPayrollForNext = await Payroll.findOne({ 
            year: prevYearForNext, 
            month: prevMonthForNext 
          });
          
          let prevBalanceForNext = 0;
          if (prevPayrollForNext) {
            const prevUserDataForNext = prevPayrollForNext.users.find((u: any) => {
              let uId: string;
              if (!u.userId) return false;
              if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                uId = (u.userId as any)._id.toString();
              } else if (u.userId instanceof mongoose.Types.ObjectId) {
                uId = u.userId.toString();
              } else {
                uId = String(u.userId);
              }
              return uId.trim() === normalizedUserId;
            });
            if (prevUserDataForNext) {
              prevBalanceForNext = prevUserDataForNext.balance || 0;
            }
          }
          
          // Перераховуємо залишок для наступного місяця
          // Важливо: перераховуємо ВСІ наступні місяці, навіть якщо у них немає виплат,
          // тому що баланс попереднього місяця змінився через видалення виплати
          const oldBalanceForNext = nextUserData.balance || 0;
          const totalAmountForNext = (nextUserData.calculatedAmount || 0) + prevBalanceForNext;
          const newBalanceForNext = totalAmountForNext - (nextUserData.receivedAmount || 0);
          
          console.log('DELETE payment: Перерахунок балансу для наступного місяця:', {
            userId: normalizedUserId,
            deletedMonth: parseInt(month),
            deletedYear: parseInt(year),
            nextMonth,
            nextYear,
            prevMonthForNext,
            prevYearForNext,
            oldBalance: oldBalanceForNext,
            newBalance: newBalanceForNext,
            calculatedAmount: nextUserData.calculatedAmount,
            previousBalance: prevBalanceForNext,
            receivedAmount: nextUserData.receivedAmount,
            needsUpdate: oldBalanceForNext !== newBalanceForNext
          });
          
          if (oldBalanceForNext !== newBalanceForNext) {
            console.log('DELETE payment: Оновлюємо баланс для наступного місяця:', {
              month: nextMonth,
              year: nextYear,
              oldBalance: oldBalanceForNext,
              newBalance: newBalanceForNext
            });
            
            nextUserData.balance = newBalanceForNext;
            nextPayroll.markModified('users');
            await nextPayroll.save();
          }
        }
        
        // Переходимо до наступного місяця
        nextMonth++;
        if (nextMonth > 12) {
          nextMonth = 1;
          nextYear++;
        }
      }
    } catch (error: any) {
      console.error('DELETE payment: Помилка перерахунку залишків для наступних місяців:', error);
      // Не блокуємо основний запит, якщо перерахунок не вдався
    }

    const payrollObj = payroll.toObject ? payroll.toObject() : payroll;
    return NextResponse.json({ success: true, payroll: payrollObj });
  } catch (error: any) {
    console.error('Помилка видалення запису про отримання коштів:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

// PUT - оновити запис про отримання коштів
export async function PUT(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !user.permissions?.tools) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { year, month, userId, paymentId, amount, paymentDate, currency, originalCurrency, exchangeRate, comment } = body;

    if (!year || !month || !userId || !paymentId || !amount || !paymentDate) {
      return NextResponse.json({ 
        error: 'Необхідні поля: year, month, userId, paymentId, amount, paymentDate' 
      }, { status: 400 });
    }

    // Визначаємо period за датою платежу
    const paymentDateObj = new Date(paymentDate);
    const paymentYear = paymentDateObj.getFullYear();
    const paymentMonth = paymentDateObj.getMonth() + 1;

    // Нормалізуємо userId з запиту
    const userIdStr = typeof userId === 'string' ? userId : String(userId);
    const normalizedUserId = userIdStr.trim();

    // Імпортуємо mongoose для порівняння ObjectId
    const mongoose = await import('mongoose');

    // Шукаємо відомість за місяць, який відповідає даті платежу
    const payroll = await Payroll.findOne({ year: paymentYear, month: paymentMonth });
    if (!payroll) {
      return NextResponse.json({ 
        error: `Зарплатна відомість за ${paymentMonth}/${paymentYear} не знайдена` 
      }, { status: 404 });
    }

    console.log('PUT payment request received:', {
      body,
      paymentId,
      paymentIdType: typeof paymentId,
      userId: normalizedUserId
    });

    // Знаходимо користувача
    const userIndex = payroll.users.findIndex((u: any) => {
      let uId: string;
      if (!u.userId) return false;
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId.trim() === normalizedUserId;
    });

    if (userIndex === -1) {
      console.log('User not found in payroll:', { normalizedUserId, availableUsers: payroll.users.map((u: any) => ({ id: u.userId, name: u.userName })) });
      return NextResponse.json({ error: 'Користувач не знайдений у відомості' }, { status: 404 });
    }

    const userPayroll = payroll.users[userIndex];
    console.log('User payroll data:', { 
      userId: normalizedUserId,
      userPayroll,
      paymentsCount: userPayroll.payments?.length || 0,
      payments: userPayroll.payments?.map((p: any) => ({ id: p._id, paymentId: p._id?.toString(), amount: p.amount }))
    });

    const paymentIndex = userPayroll.payments.findIndex(
      (p: any) => {
        const paymentIdStr = p._id?.toString();
        console.log(`Comparing payment IDs: "${paymentIdStr}" === "${paymentId}"`, { match: paymentIdStr === paymentId });
        return paymentIdStr === paymentId;
      }
    );

    if (paymentIndex === -1) {
      console.log('Payment not found:', { 
        paymentId, 
        availablePaymentIds: userPayroll.payments?.map((p: any) => p._id?.toString()),
        allPayments: userPayroll.payments 
      });
      return NextResponse.json({ error: 'Запис про отримання коштів не знайдений' }, { status: 404 });
    }

    // Зберігаємо старі значення для перерахунку балансу (беремо тільки примітиви, щоб уникнути циклічних посилань Mongoose)
    const oldPayment = userPayroll.payments[paymentIndex];
    const oldAmount = typeof oldPayment.amount === 'number' ? oldPayment.amount : parseFloat(String(oldPayment.amount)) || 0;
    const oldCurrency = oldPayment.currency || 'UAH';
    const oldOriginalCurrency = (oldPayment as any).originalCurrency;
    const oldExchangeRate = (oldPayment as any).exchangeRate;

    // Віднімаємо стару суму від receivedAmount
    const shouldDeductFromReceived = oldCurrency === 'UAH' || (oldOriginalCurrency === 'USD' && oldExchangeRate);
    if (shouldDeductFromReceived) {
      userPayroll.receivedAmount = Math.max(0, userPayroll.receivedAmount - oldAmount);
    }

    // Оновлюємо запис виплати — збираємо простий об'єкт без spread Mongoose-документа (уникаємо "Maximum call stack size exceeded")
    const finalCurrency = currency || 'UAH';
    const paymentAmount = parseFloat(amount);
    const updatedPayment: Record<string, unknown> = {
      _id: oldPayment._id,
      amount: paymentAmount,
      paymentDate: paymentDateObj,
      currency: finalCurrency,
      period: { year: paymentYear, month: paymentMonth },
      createdAt: (oldPayment as any).createdAt ?? new Date(),
    };
    if (originalCurrency != null) updatedPayment.originalCurrency = originalCurrency;
    else if ((oldPayment as any).originalCurrency != null) updatedPayment.originalCurrency = (oldPayment as any).originalCurrency;
    if (exchangeRate != null) updatedPayment.exchangeRate = parseFloat(exchangeRate);
    else if (oldExchangeRate != null) updatedPayment.exchangeRate = oldExchangeRate;
    if (comment != null) updatedPayment.comment = comment;
    else if ((oldPayment as any).comment != null) updatedPayment.comment = (oldPayment as any).comment;
    if ((oldPayment as any).isAutoDeducted != null) updatedPayment.isAutoDeducted = (oldPayment as any).isAutoDeducted;
    if ((oldPayment as any).relatedUahPayment != null) updatedPayment.relatedUahPayment = (oldPayment as any).relatedUahPayment;

    userPayroll.payments[paymentIndex] = updatedPayment as any;
    payroll.markModified('users');

    // Додаємо нову суму до receivedAmount
    const shouldAddToReceived = finalCurrency === 'UAH' || (originalCurrency === 'USD' && exchangeRate);
    if (shouldAddToReceived) {
      userPayroll.receivedAmount = (userPayroll.receivedAmount || 0) + paymentAmount;
    }

    console.log('PUT payment: About to calculate balance for user:', normalizedUserId);

    // Перераховуємо залишок
    let previousMonth = paymentMonth - 1;
    let previousYear = paymentYear;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = previousYear - 1;
    }

    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    });

    let previousBalance = 0;
    if (previousPayroll) {
      const previousUserData = previousPayroll.users.find((u: any) => {
        let uId: string;
        if (!u.userId) return false;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        } else {
          uId = String(u.userId);
        }
        return uId.trim() === normalizedUserId;
      });
      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
      }
    }

    const totalAmount = userPayroll.calculatedAmount + previousBalance;
    
    // Перераховуємо receivedAmount з усіх платежів для забезпечення консистентності
    userPayroll.receivedAmount = calculateReceivedAmount(userPayroll.payments);
    
    userPayroll.balance = totalAmount - userPayroll.receivedAmount;

    payroll.updatedAt = new Date();
    await payroll.save();

    // Перераховуємо залишки у всіх наступних місяцях після оновлення виплати
    try {
      let nextMonth = paymentMonth + 1;
      let nextYear = paymentYear;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear = nextYear + 1;
      }
      
      for (let i = 0; i < 12; i++) {
        const nextPayroll = await Payroll.findOne({ year: nextYear, month: nextMonth });
        if (!nextPayroll) break;
        
        const nextUserData = nextPayroll.users.find((u: any) => {
          let uId: string;
          if (!u.userId) return false;
          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else if (u.userId instanceof mongoose.Types.ObjectId) {
            uId = u.userId.toString();
          } else {
            uId = String(u.userId);
          }
          return uId.trim() === normalizedUserId;
        });
        
        if (nextUserData) {
          let prevMonthForNext = nextMonth - 1;
          let prevYearForNext = nextYear;
          if (prevMonthForNext === 0) {
            prevMonthForNext = 12;
            prevYearForNext = nextYear - 1;
          }
          
          const prevPayrollForNext = await Payroll.findOne({ 
            year: prevYearForNext, 
            month: prevMonthForNext 
          });
          
          let prevBalanceForNext = 0;
          if (prevPayrollForNext) {
            const prevUserDataForNext = prevPayrollForNext.users.find((u: any) => {
              let uId: string;
              if (!u.userId) return false;
              if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                uId = (u.userId as any)._id.toString();
              } else if (u.userId instanceof mongoose.Types.ObjectId) {
                uId = u.userId.toString();
              } else {
                uId = String(u.userId);
              }
              return uId.trim() === normalizedUserId;
            });
            if (prevUserDataForNext) {
              prevBalanceForNext = prevUserDataForNext.balance || 0;
            }
          }
          
          const oldBalanceForNext = nextUserData.balance || 0;
          const totalAmountForNext = (nextUserData.calculatedAmount || 0) + prevBalanceForNext;
          const newBalanceForNext = totalAmountForNext - (nextUserData.receivedAmount || 0);
          
          if (oldBalanceForNext !== newBalanceForNext) {
            nextUserData.balance = newBalanceForNext;
            nextPayroll.markModified('users');
            await nextPayroll.save();
          }
        }
        
        nextMonth++;
        if (nextMonth > 12) {
          nextMonth = 1;
          nextYear++;
        }
      }
    } catch (error: any) {
      console.error('PUT payment: Помилка перерахунку залишків для наступних місяців:', error);
    }

    // Повертаємо перезавантажену відомість як звичайний об'єкт (.lean()), щоб уникнути циклічних посилань при JSON-серіалізації
    const payrollFresh = await Payroll.findOne({ year: paymentYear, month: paymentMonth })
      .populate('users.userId', 'name phone email')
      .lean();
    return NextResponse.json({ payroll: payrollFresh ?? payroll.toObject?.() ?? payroll });
  } catch (error: any) {
    console.error('Помилка оновлення запису про отримання коштів:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

