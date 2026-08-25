import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Payroll from '../../models/Payroll';
import User from '../../models/User';
import { verifyToken } from '../../lib/auth';
import mongoose from 'mongoose';

// GET - отримати зарплатну інформацію поточного користувача
export async function GET(request: NextRequest) {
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
    const currentUser = await User.findById(decoded.userId);
    if (!currentUser) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    const requestedUserId = searchParams.get('userId');
    
    // Якщо вказано userId і поточний користувач - супер-адміністратор, використовуємо вказаний userId
    let targetUser = currentUser;
    if (requestedUserId && currentUser.role === 'superadmin') {
      const requestedUser = await User.findById(requestedUserId);
      if (!requestedUser) {
        return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
      }
      targetUser = requestedUser;
    }

    // Якщо вказано рік і місяць, повертаємо дані за цей період
    if (year && month) {
      const targetYear = parseInt(year);
      const targetMonth = parseInt(month);
      
      const payroll: any = await Payroll.findOne({
        year: targetYear,
        month: targetMonth
      }).lean();

      if (!payroll) {
        return NextResponse.json({
          payroll: null,
          userPayroll: null
        });
      }

      // Отримуємо залишок з попереднього місяця
      let previousMonth = targetMonth - 1;
      let previousYear = targetYear;
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = targetYear - 1;
      }
      
      const previousPayroll = await Payroll.findOne({ 
        year: previousYear, 
        month: previousMonth 
      }).lean();

      // Отримуємо всі зарплатні відомості до попереднього місяця для правильного накопичення USD балансу
      const allPreviousPayrolls = await Payroll.find({
        $or: [
          { year: { $lt: previousYear } },
          { year: previousYear, month: { $lte: previousMonth } }
        ]
      }).sort({ year: 1, month: 1 }).lean();

      // Знаходимо дані цільового користувача
      const userPayroll = payroll.users?.find((u: any) => {
        if (!u.userId) {
          return false;
        }
        
        let uId: string;
        
        try {
          if (typeof u.userId === 'object' && u.userId !== null) {
            if ('_id' in u.userId) {
              uId = u.userId._id.toString();
            } else {
              uId = u.userId.toString();
            }
          } else {
            uId = String(u.userId);
          }
        } catch (e) {
          return false;
        }
        
        const targetId = targetUser._id.toString();
        
        return uId.trim() === targetId.trim();
      });

      if (!userPayroll) {
        return NextResponse.json({
          payroll: {
            year: payroll.year,
            month: payroll.month
          },
          userPayroll: null
        });
      }

      // Розраховуємо previousBalance та previousBalanceUSD з попереднього місяця
      let previousBalance = 0;
      let previousBalanceUSD = 0;
      
      if (previousPayroll && previousPayroll.users && Array.isArray(previousPayroll.users)) {
        const previousUserData = previousPayroll.users.find((pu: any) => {
          let puId: string;
          if (!pu.userId) return false;
          if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
            puId = (pu.userId as any)._id.toString();
          } else if (pu.userId instanceof mongoose.Types.ObjectId) {
            puId = pu.userId.toString();
          } else {
            puId = String(pu.userId);
          }
          return puId.trim() === targetUser._id.toString().trim();
        });
        
        if (previousUserData) {
          previousBalance = previousUserData.balance || 0;
        }
      }
      
      // Розраховуємо накопичений USD баланс з усіх попередніх місяців
      let cumulativeUSDBalance = 0;
      let cumulativeManualBalance = 0;
      
      for (const prevPayroll of allPreviousPayrolls) {
        const prevUserData = prevPayroll.users?.find((pu: any) => {
          let puId: string;
          if (!pu.userId) return false;
          if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
            puId = (pu.userId as any)._id.toString();
          } else if (pu.userId instanceof mongoose.Types.ObjectId) {
            puId = pu.userId.toString();
          } else {
            puId = String(pu.userId);
          }
          return puId.trim() === targetUser._id.toString().trim();
        });
        
        if (prevUserData && prevUserData.salaryUSD && prevUserData.salaryUSD > 0) {
          // Розраховуємо calculatedAmountUSD для цього місяця
          let prevNormalizedSalaryType: 'fixed' | 'daily' = 'fixed';
          if (prevUserData.salaryType) {
            const prevSalaryTypeStr = String(prevUserData.salaryType).trim().toLowerCase();
            if (prevSalaryTypeStr === 'daily' || prevSalaryTypeStr === 'fixed') {
              prevNormalizedSalaryType = prevSalaryTypeStr;
            }
          }
          
          let prevCalculatedAmountUSD = 0;
          if (prevNormalizedSalaryType === 'daily') {
            prevCalculatedAmountUSD = (prevUserData.salaryUSD || 0) * (prevUserData.workedDays || 0);
          } else {
            prevCalculatedAmountUSD = prevUserData.salaryUSD > 0 && prevUserData.workingDays > 0 
              ? (prevUserData.salaryUSD / prevUserData.workingDays) * (prevUserData.workedDays || 0)
              : 0;
          }
          
          if (prevUserData.roundToTen && prevCalculatedAmountUSD > 0) {
            prevCalculatedAmountUSD = Math.round(prevCalculatedAmountUSD / 10) * 10;
          }
          
          // Розраховуємо receivedAmountUSD
          let prevReceivedAmountUSD = 0;
          if (prevUserData.payments && Array.isArray(prevUserData.payments)) {
            prevReceivedAmountUSD = prevUserData.payments.reduce((sum: number, payment: any) => {
              if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
                const originalAmount = payment.amount / payment.exchangeRate;
                return sum + originalAmount;
              } else if (payment.currency === 'USD') {
                return sum + payment.amount;
              }
              return sum;
            }, 0);
          }
          
          // Додаємо manualPreviousBalance для цього місяця
          cumulativeManualBalance += prevUserData.manualPreviousBalance || 0;
          
          // Накопичуємо USD баланс
          cumulativeUSDBalance += prevCalculatedAmountUSD - prevReceivedAmountUSD;
        }
      }
      
      // previousBalanceUSD - це накопичений USD баланс з усіх попередніх місяців
      previousBalanceUSD = cumulativeUSDBalance + cumulativeManualBalance;

      // Нормалізуємо salaryType
      let normalizedSalaryType = 'fixed';
      if (userPayroll.salaryType) {
        const salaryTypeStr = String(userPayroll.salaryType).trim().toLowerCase();
        if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
          normalizedSalaryType = salaryTypeStr;
        }
      }

      // Розраховуємо USD суми для поточного місяця
      let calculatedAmountUSD = 0;
      let balanceUSD = 0;
      
      if (userPayroll.salaryUSD && userPayroll.salaryUSD > 0) {
        // Функція для отримання робочих днів у місяці
        const getWorkingDays = (year: number, month: number): number => {
          const daysInMonth = new Date(year, month, 0).getDate();
          let workingDays = 0;
          
          for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(year, month - 1, day);
            const dayOfWeek = date.getDay();
            if (dayOfWeek !== 0 && dayOfWeek !== 6) {
              workingDays++;
            }
          }
          
          return workingDays;
        };
        
        const totalWorkingDaysInMonth = getWorkingDays(targetYear, targetMonth);
        
        // Розраховуємо calculatedAmountUSD
        if (normalizedSalaryType === 'daily') {
          calculatedAmountUSD = (userPayroll.salaryUSD || 0) * (userPayroll.workedDays || 0);
        } else {
          calculatedAmountUSD = userPayroll.salaryUSD > 0 && totalWorkingDaysInMonth > 0 
            ? (userPayroll.salaryUSD / totalWorkingDaysInMonth) * (userPayroll.workedDays || 0) 
            : 0;
        }
        
        // Застосовуємо округлення, якщо roundToTen встановлено
        const roundToTen = userPayroll.roundToTen !== undefined ? Boolean(userPayroll.roundToTen) : false;
        if (roundToTen && calculatedAmountUSD > 0) {
          calculatedAmountUSD = Math.round(calculatedAmountUSD / 10) * 10;
        }
        
        // Розраховуємо receivedAmountUSD з payments
        let receivedAmountUSD = 0;
        if (userPayroll.payments && Array.isArray(userPayroll.payments)) {
          receivedAmountUSD = userPayroll.payments.reduce((sum: number, payment: any) => {
            if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
              const originalAmount = payment.amount / payment.exchangeRate;
              return sum + originalAmount;
            } else if (payment.currency === 'USD') {
              return sum + payment.amount;
            }
            return sum;
          }, 0);
        }
        
        // Розраховуємо balanceUSD з урахуванням залишку з попереднього місяця
        const totalPreviousBalanceUSD = previousBalanceUSD + (userPayroll.manualPreviousBalance || 0);
        balanceUSD = calculatedAmountUSD + totalPreviousBalanceUSD - receivedAmountUSD;
      }

      // Конвертуємо markedDates в об'єкт
      let markedDatesObj: { [key: string]: string } = {};
      if (userPayroll.markedDates) {
        if (userPayroll.markedDates instanceof Map) {
          userPayroll.markedDates.forEach((value: any, key: any) => {
            markedDatesObj[String(key)] = String(value);
          });
        } else if (typeof userPayroll.markedDates === 'object' && userPayroll.markedDates !== null) {
          markedDatesObj = userPayroll.markedDates as { [key: string]: string };
        }
      }

      // Розраховуємо receivedAmountUSD з payments
      let receivedAmountUSD = 0;
      let receivedUAHFromUAHPayments = 0;
      let receivedUAHFromUSDPayments = 0;
      if (userPayroll.payments && Array.isArray(userPayroll.payments)) {
        receivedAmountUSD = userPayroll.payments.reduce((sum: number, payment: any) => {
          if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
            const originalAmount = payment.amount / payment.exchangeRate;
            const uahAmount = payment.relatedUahPayment || payment.amount; // Використовуємо relatedUahPayment якщо є
            receivedUAHFromUSDPayments += uahAmount; // Додаємо UAH суму конвертованих платежів з USD
            return sum + originalAmount;
          } else if (payment.isAutoDeducted && payment.exchangeRate && payment.currency === 'USD') {
            // Це автоматично списаний платіж з USD, payment.amount вже є оригінальною сумою в USD
            const originalAmount = payment.amount; // Не конвертуємо, бо payment.amount вже в USD
            const uahAmount = payment.relatedUahPayment || payment.amount; // Використовуємо relatedUahPayment якщо є
            receivedUAHFromUSDPayments += uahAmount; // Додаємо UAH суму конвертованих платежів з USD
            return sum + originalAmount;
          } else if (payment.currency === 'UAH') {
            receivedUAHFromUAHPayments += payment.amount; // Додаємо UAH суму платежів в UAH
            return sum;
          } else if (payment.currency === 'USD' && payment.exchangeRate) {
            // Це також конвертований платіж, але originalCurrency не встановлено
            const originalAmount = payment.amount / payment.exchangeRate;
            const uahAmount = payment.relatedUahPayment || payment.amount; // Використовуємо relatedUahPayment якщо є
            receivedUAHFromUSDPayments += uahAmount; // Додаємо UAH суму конвертованих платежів з USD
            return sum + originalAmount;
          } else if (payment.currency === 'USD') {
            return sum + payment.amount;
          } else {
            return sum;
          }
        }, 0);
      }

      return NextResponse.json({
        payroll: {
          year: payroll.year,
          month: payroll.month
        },
        userPayroll: {
          ...userPayroll,
          salaryType: normalizedSalaryType,
          roundToTen: userPayroll.roundToTen !== undefined ? userPayroll.roundToTen : false,
          markedDates: markedDatesObj,
          receivedAmountUSD: receivedAmountUSD,
          receivedAmount: receivedUAHFromUAHPayments,
          receivedConvertedUAH: Math.round(receivedUAHFromUSDPayments),
          previousBalance: previousBalance,
          previousBalanceUSD: previousBalanceUSD,
          manualPreviousBalance: userPayroll.manualPreviousBalance || 0,
          calculatedAmountUSD,
          balanceUSD
        }
      });
    }

    // Якщо не вказано рік і місяць, повертаємо дані за поточний місяць
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1;

    const payroll: any = await Payroll.findOne({
      year: currentYear,
      month: currentMonth
    }).lean();

    if (!payroll) {
      return NextResponse.json({
        payroll: {
          year: currentYear,
          month: currentMonth
        },
        userPayroll: null
      });
    }

    // Отримуємо залишок з попереднього місяця
    let previousMonth = currentMonth - 1;
    let previousYear = currentYear;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = currentYear - 1;
    }
    
    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    }).lean();

    // Отримуємо всі зарплатні відомості до попереднього місяця для правильного накопичення USD балансу
    const allPreviousPayrolls = await Payroll.find({
      $or: [
        { year: { $lt: previousYear } },
        { year: previousYear, month: { $lte: previousMonth } }
      ]
    }).sort({ year: 1, month: 1 }).lean();

    // Знаходимо дані поточного користувача
    const userPayroll = payroll.users?.find((u: any) => {
        if (!u.userId) {
          return false;
        }
        
        let uId: string;
        
        try {
          if (typeof u.userId === 'object' && u.userId !== null) {
            if ('_id' in u.userId) {
              uId = u.userId._id.toString();
            } else {
              uId = u.userId.toString();
            }
          } else {
            uId = String(u.userId);
          }
        } catch (e) {
          return false;
        }
        
        const targetId = currentUser._id.toString();
        
        return uId.trim() === targetId.trim();
      });

    if (!userPayroll) {
        return NextResponse.json({
          payroll: {
            year: currentYear,
            month: currentMonth
          },
          userPayroll: null
        });
      }

      // Розраховуємо previousBalance та previousBalanceUSD з попереднього місяця
      let previousBalance = 0;
      let previousBalanceUSD = 0;
      
      if (previousPayroll && previousPayroll.users && Array.isArray(previousPayroll.users)) {
        const previousUserData = previousPayroll.users.find((pu: any) => {
          let puId: string;
          if (!pu.userId) return false;
          if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
            puId = (pu.userId as any)._id.toString();
          } else if (pu.userId instanceof mongoose.Types.ObjectId) {
            puId = pu.userId.toString();
          } else {
            puId = String(pu.userId);
          }
          return puId.trim() === currentUser._id.toString().trim();
        });
        
        if (previousUserData) {
          previousBalance = previousUserData.balance || 0;
        }
      }
      
      // Розраховуємо накопичений USD баланс з усіх попередніх місяців
      let cumulativeUSDBalance = 0;
      let cumulativeManualBalance = 0;
      
      for (const prevPayroll of allPreviousPayrolls) {
        const prevUserData = prevPayroll.users?.find((pu: any) => {
          let puId: string;
          if (!pu.userId) return false;
          if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
            puId = (pu.userId as any)._id.toString();
          } else if (pu.userId instanceof mongoose.Types.ObjectId) {
            puId = pu.userId.toString();
          } else {
            puId = String(pu.userId);
          }
          return puId.trim() === currentUser._id.toString().trim();
        });
        
        if (prevUserData && prevUserData.salaryUSD && prevUserData.salaryUSD > 0) {
          // Розраховуємо calculatedAmountUSD для цього місяця
          let prevNormalizedSalaryType: 'fixed' | 'daily' = 'fixed';
          if (prevUserData.salaryType) {
            const prevSalaryTypeStr = String(prevUserData.salaryType).trim().toLowerCase();
            if (prevSalaryTypeStr === 'daily' || prevSalaryTypeStr === 'fixed') {
              prevNormalizedSalaryType = prevSalaryTypeStr;
            }
          }
          
          let prevCalculatedAmountUSD = 0;
          if (prevNormalizedSalaryType === 'daily') {
            prevCalculatedAmountUSD = (prevUserData.salaryUSD || 0) * (prevUserData.workedDays || 0);
          } else {
            prevCalculatedAmountUSD = prevUserData.salaryUSD > 0 && prevUserData.workingDays > 0 
              ? (prevUserData.salaryUSD / prevUserData.workingDays) * (prevUserData.workedDays || 0)
              : 0;
          }
          
          if (prevUserData.roundToTen && prevCalculatedAmountUSD > 0) {
            prevCalculatedAmountUSD = Math.round(prevCalculatedAmountUSD / 10) * 10;
          }
          
          // Розраховуємо receivedAmountUSD
          let prevReceivedAmountUSD = 0;
          if (prevUserData.payments && Array.isArray(prevUserData.payments)) {
            prevReceivedAmountUSD = prevUserData.payments.reduce((sum: number, payment: any) => {
              if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
                const originalAmount = payment.amount / payment.exchangeRate;
                return sum + originalAmount;
              } else if (payment.currency === 'USD') {
                return sum + payment.amount;
              }
              return sum;
            }, 0);
          }
          
          // Додаємо manualPreviousBalance для цього місяця
          cumulativeManualBalance += prevUserData.manualPreviousBalance || 0;
          
          // Накопичуємо USD баланс
          cumulativeUSDBalance += prevCalculatedAmountUSD - prevReceivedAmountUSD;
        }
      }
      
      // previousBalanceUSD - це накопичений USD баланс з усіх попередніх місяців
      previousBalanceUSD = cumulativeUSDBalance + cumulativeManualBalance;

    // Нормалізуємо salaryType
    let normalizedSalaryType = 'fixed';
    if (userPayroll.salaryType) {
      const salaryTypeStr = String(userPayroll.salaryType).trim().toLowerCase();
      if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
        normalizedSalaryType = salaryTypeStr;
      }
    }

    // Розраховуємо USD суми для поточного місяця
    let calculatedAmountUSD = 0;
    let balanceUSD = 0;
    
    if (userPayroll.salaryUSD && userPayroll.salaryUSD > 0) {
      // Функція для отримання робочих днів у місяці
      const getWorkingDays = (year: number, month: number): number => {
        const daysInMonth = new Date(year, month, 0).getDate();
        let workingDays = 0;
        
        for (let day = 1; day <= daysInMonth; day++) {
          const date = new Date(year, month - 1, day);
          const dayOfWeek = date.getDay();
          if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            workingDays++;
          }
        }
        
        return workingDays;
      };
      
      const totalWorkingDaysInMonth = getWorkingDays(currentYear, currentMonth);
      
      // Розраховуємо calculatedAmountUSD
      if (normalizedSalaryType === 'daily') {
        calculatedAmountUSD = (userPayroll.salaryUSD || 0) * (userPayroll.workedDays || 0);
      } else {
        calculatedAmountUSD = userPayroll.salaryUSD > 0 && totalWorkingDaysInMonth > 0 
          ? (userPayroll.salaryUSD / totalWorkingDaysInMonth) * (userPayroll.workedDays || 0) 
          : 0;
      }
      
      // Застосовуємо округлення, якщо roundToTen встановлено
      const roundToTen = userPayroll.roundToTen !== undefined ? Boolean(userPayroll.roundToTen) : false;
      if (roundToTen && calculatedAmountUSD > 0) {
        calculatedAmountUSD = Math.round(calculatedAmountUSD / 10) * 10;
      }
      
      // Розраховуємо receivedAmountUSD з payments
      let receivedAmountUSD = 0;
      if (userPayroll.payments && Array.isArray(userPayroll.payments)) {
        receivedAmountUSD = userPayroll.payments.reduce((sum: number, payment: any) => {
          if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
            const originalAmount = payment.amount / payment.exchangeRate;
            return sum + originalAmount;
          } else if (payment.currency === 'USD') {
            return sum + payment.amount;
          }
          return sum;
        }, 0);
      }
      
      // Розраховуємо balanceUSD з урахуванням залишку з попереднього місяця
      const totalPreviousBalanceUSD = previousBalanceUSD + (userPayroll.manualPreviousBalance || 0);
      balanceUSD = calculatedAmountUSD + totalPreviousBalanceUSD - receivedAmountUSD;
    }

    // Конвертуємо markedDates в об'єкт
    let markedDatesObj: { [key: string]: string } = {};
    if (userPayroll.markedDates) {
      if (userPayroll.markedDates instanceof Map) {
        userPayroll.markedDates.forEach((value: any, key: any) => {
          markedDatesObj[String(key)] = String(value);
        });
      } else if (typeof userPayroll.markedDates === 'object' && userPayroll.markedDates !== null) {
        markedDatesObj = userPayroll.markedDates as { [key: string]: string };
      }
    }

    // Розраховуємо receivedAmountUSD з payments
    let receivedAmountUSD = 0;
    let receivedUAHFromUAHPayments = 0;
    let receivedUAHFromUSDPayments = 0;
    if (userPayroll.payments && Array.isArray(userPayroll.payments)) {
      receivedAmountUSD = userPayroll.payments.reduce((sum: number, payment: any) => {
        if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
          const originalAmount = payment.amount / payment.exchangeRate;
          const uahAmount = payment.relatedUahPayment || payment.amount;
          receivedUAHFromUSDPayments += uahAmount;
          return sum + originalAmount;
        } else if (payment.isAutoDeducted && payment.exchangeRate && payment.currency === 'USD') {
          const originalAmount = payment.amount;
          const uahAmount = payment.relatedUahPayment || payment.amount;
          receivedUAHFromUSDPayments += uahAmount;
          return sum + originalAmount;
        } else if (payment.currency === 'UAH') {
          receivedUAHFromUAHPayments += payment.amount;
          return sum;
        } else if (payment.currency === 'USD' && payment.exchangeRate) {
          const originalAmount = payment.amount / payment.exchangeRate;
          receivedUAHFromUSDPayments += payment.amount;
          return sum + originalAmount;
        } else if (payment.currency === 'USD') {
          return sum + payment.amount;
        }
        return sum;
      }, 0);
    }

    return NextResponse.json({
      payroll: {
        year: currentYear,
        month: currentMonth
      },
      userPayroll: {
        ...userPayroll,
        salaryType: normalizedSalaryType,
        roundToTen: userPayroll.roundToTen !== undefined ? userPayroll.roundToTen : false,
        markedDates: markedDatesObj,
        receivedAmountUSD: receivedAmountUSD,
        receivedAmount: receivedUAHFromUAHPayments,
        receivedConvertedUAH: Math.round(receivedUAHFromUSDPayments),
        previousBalance: previousBalance,
        previousBalanceUSD: previousBalanceUSD,
        manualPreviousBalance: userPayroll.manualPreviousBalance || 0,
        calculatedAmountUSD,
        balanceUSD
      }
    });
  } catch (error: any) {
    console.error('Помилка отримання зарплатної інформації:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

