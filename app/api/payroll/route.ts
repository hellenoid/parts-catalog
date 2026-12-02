import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import Payroll from '../models/Payroll';
import User from '../models/User';
import { verifyToken } from '../lib/auth';
import { hasToolAccess } from '@/app/lib/tools-permissions';
import { ensurePercentageUserNames } from '../lib/payroll-utils';

// Функція для підрахунку робочих днів у місяці (без суботи та неділі)
function getWorkingDays(year: number, month: number, upToDay?: number): number {
  const daysInMonth = new Date(year, month, 0).getDate();
  const maxDay = upToDay !== undefined ? Math.min(upToDay, daysInMonth) : daysInMonth;
  let workingDays = 0;
  
  for (let day = 1; day <= maxDay; day++) {
    const date = new Date(year, month - 1, day);
    const dayOfWeek = date.getDay();
    // 0 = неділя, 6 = субота
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      workingDays++;
    }
  }
  
  return workingDays;
}

// Рахуємо тільки ті виплати, які списуються з UAH балансу.
// Виплати з originalCurrency === 'USD' належать до USD балансу.
// Виплати з isAutoDeducted === true та relatedUsdPayment - це UAH частина USD виплати.
function calculateUahReceivedAmount(payments: any[] | undefined): number {
  if (!payments || !Array.isArray(payments)) {
    return 0;
  }

  return payments.reduce((sum, payment) => {
    const paymentCurrency = payment.currency || 'UAH';
    const originalCurrency = (payment as any).originalCurrency;
    const isAutoDeducted = (payment as any).isAutoDeducted === true;
    const relatedUsdPayment = (payment as any).relatedUsdPayment;

    if (paymentCurrency === 'UAH' && originalCurrency !== 'USD') {
      // Рахуємо якщо це пряма UAH виплата або UAH частина USD виплати
      if (!isAutoDeducted || relatedUsdPayment) {
        return sum + (parseFloat(String(payment.amount)) || 0);
      }
    }
    return sum;
  }, 0);
}

// GET - отримати всі зарплатні відомості або конкретну за рік/місяць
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

    // Перевіряємо дозвіл на доступ до інструментів
    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !hasToolAccess(user.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');

    if (year && month) {
      // Отримати конкретну відомість
      const payrollRaw: any = await Payroll.findOne({ 
        year: parseInt(year), 
        month: parseInt(month) 
      }).populate('users.userId', 'name phone email')
        .populate('percentageUsers.userId', 'name phone email')
        .lean();
      
      if (!payrollRaw) {
        console.log('GET: Payroll не знайдено для', year, month);
        return NextResponse.json({ payroll: null });
      }
      
      console.log('GET: Payroll знайдено, перевіряємо percentageUsers:', {
        year,
        month,
        hasPercentageUsers: !!payrollRaw.percentageUsers,
        percentageUsersCount: payrollRaw.percentageUsers?.length || 0,
        percentageUsersSample: payrollRaw.percentageUsers?.slice(0, 2).map((u: any) => ({
          userId: u.userId,
          userName: u.userName,
          calculatedAmount: u.calculatedAmount,
          balance: u.balance
        }))
      });
      
      // Переконуємося, що salaryType правильно відображається для всіх користувачів
      const payroll: any = { ...payrollRaw };
      const payrollYear = parseInt(year);
      const payrollMonth = parseInt(month);
      
      // Отримуємо залишок з попереднього місяця для перерахунку балансу
      let previousMonth = payrollMonth - 1;
      let previousYear = payrollYear;
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = payrollYear - 1;
      }
      
      const previousPayrollRaw = await Payroll.findOne({ 
        year: previousYear, 
        month: previousMonth 
      }).lean();
      
      const previousPayroll: any = previousPayrollRaw;
      
      // Отримуємо всі зарплатні відомості до попереднього місяця для правильного накопичення USD балансу
      const allPreviousPayrolls = await Payroll.find({
        $or: [
          { year: { $lt: previousYear } },
          { year: previousYear, month: { $lte: previousMonth } }
        ]
      }).sort({ year: 1, month: 1 }).lean();
      
      // Імпортуємо mongoose для порівняння ObjectId
      const mongoose = await import('mongoose');
      
      if (payroll && payroll.users && Array.isArray(payroll.users)) {
        payroll.users = payroll.users.map((u: any) => {
          // Нормалізуємо salaryType - переконуємося, що це рядок і валідне значення
          let normalizedSalaryType = 'fixed';
          if (u.salaryType) {
            const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
            if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
              normalizedSalaryType = salaryTypeStr;
            }
          }

          // Гарантуємо userName - якщо немає, використовуємо ім'я з populate або fallback
          let userName = u.userName;
          if (!userName) {
            if (u.userId && typeof u.userId === 'object' && u.userId.name) {
              userName = u.userId.name;
            } else {
              userName = `User_${u.userId}`;
            }
          }

          // Нормалізуємо userId поточного користувача
          let uId: string;
          if (!u.userId) {
            uId = '';
          } else if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else if (u.userId instanceof mongoose.Types.ObjectId) {
            uId = u.userId.toString();
          } else {
            uId = String(u.userId);
          }
          
          // Отримуємо залишок з попереднього місяця для цього користувача
          let previousBalance = 0;
          if (previousPayroll && previousPayroll.users && Array.isArray(previousPayroll.users)) {
            const previousUserData = previousPayroll.users.find((pu: any) => {
              let puId: string;
              
              // Нормалізуємо userId попереднього користувача
              if (!pu.userId) return false;
              if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
                puId = (pu.userId as any)._id.toString();
              } else if (pu.userId instanceof mongoose.Types.ObjectId) {
                puId = pu.userId.toString();
              } else {
                puId = String(pu.userId);
              }
              
              return uId.trim() === puId.trim();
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
              return puId.trim() === uId.trim();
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
              
              // USD суми не округлюємо - залишаємо точне значення
              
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
          u.previousBalanceUSD = cumulativeUSDBalance + cumulativeManualBalance;
          
          // Перераховуємо calculatedAmount для поточного місяця з урахуванням робочих днів до поточної дати
          const currentDate = new Date();
          const currentYear = currentDate.getFullYear();
          const currentMonth = currentDate.getMonth() + 1;
          const currentDay = currentDate.getDate();
          
          let recalculatedAmount = u.calculatedAmount || 0;
          
          // Конвертуємо markedDates в об'єкт для frontend
          let markedDatesObj: { [key: string]: string } = {};
          if (u.markedDates) {
            if (u.markedDates instanceof Map) {
              // Якщо це Map (старий формат), конвертуємо в об'єкт
              u.markedDates.forEach((value: any, key: any) => {
                markedDatesObj[String(key)] = String(value);
              });
            } else if (typeof u.markedDates === 'object' && u.markedDates !== null) {
              // Якщо це об'єкт (новий формат), використовуємо напряму
              markedDatesObj = u.markedDates as { [key: string]: string };
            }
          }
          
          // Перераховуємо workedDays та absentDays на основі markedDates
          let recalculatedWorkedDays = u.workedDays || 0;
          let recalculatedAbsentDays = u.absentDays || 0;
          
          // Якщо є markedDates, перераховуємо на їх основі
          if (Object.keys(markedDatesObj).length > 0) {
            let workedDaysFromMarked = 0;
            let absentDaysFromMarked = 0;
            
            // Рахуємо відмічені дні
            Object.entries(markedDatesObj).forEach(([dateKey, mark]) => {
              if (mark === 'worked') {
                workedDaysFromMarked += 1;
              } else if (mark === 'half') {
                workedDaysFromMarked += 0.5;
                absentDaysFromMarked += 0.5;
              } else if (mark === 'absent') {
                absentDaysFromMarked += 1;
              }
            });
            
            // Для поточного місяця рахуємо невідмічені дні як "absent"
            if (payrollYear === currentYear && payrollMonth === currentMonth) {
              const workingDaysToCurrentDate = getWorkingDays(payrollYear, payrollMonth, currentDay);
              recalculatedWorkedDays = workedDaysFromMarked;
              recalculatedAbsentDays = Math.max(0, workingDaysToCurrentDate - workedDaysFromMarked);
            } else {
              // Для минулих місяців рахуємо на основі markedDates та workingDays
              const totalWorkingDays = u.workingDays || getWorkingDays(payrollYear, payrollMonth);
              recalculatedWorkedDays = workedDaysFromMarked;
              recalculatedAbsentDays = Math.max(0, totalWorkingDays - workedDaysFromMarked);
            }
          }
          
          // Завжди перераховуємо calculatedAmount на основі recalculatedWorkedDays
          // Для розрахунку зарплати завжди використовуємо повну кількість робочих днів у місяці
          const totalWorkingDaysInMonth = getWorkingDays(payrollYear, payrollMonth);
          const salaryType = normalizedSalaryType;
          const salary = u.salary || 0;
          
          if (salaryType === 'daily') {
            recalculatedAmount = salary * recalculatedWorkedDays;
          } else {
            // Ставка (фіксована)
            // Використовуємо повну кількість робочих днів у місяці для розрахунку денної ставки
            // а потім множимо на фактично відпрацьовані дні
            recalculatedAmount = salary > 0 && totalWorkingDaysInMonth > 0 
              ? (salary / totalWorkingDaysInMonth) * recalculatedWorkedDays 
              : 0;
          }
          
          // Округлюємо до кратного 10, якщо встановлено
          const roundToTen = u.roundToTen !== undefined ? Boolean(u.roundToTen) : false;
          if (roundToTen && recalculatedAmount > 0) {
            recalculatedAmount = Math.round(recalculatedAmount / 10) * 10;
          }
          
          // Перераховуємо баланс з урахуванням актуального previousBalance та перерахованого calculatedAmount
          const receivedAmount = calculateUahReceivedAmount(u.payments);
          let totalAmount = recalculatedAmount + previousBalance;
          let recalculatedBalance = totalAmount - receivedAmount;
          
          // Розраховуємо USD суми для поточного місяця
          let calculatedAmountUSD = 0;
          let receivedAmountUSD = 0;
          let balanceUSD = 0;
          
          if (u.salaryUSD && u.salaryUSD > 0) {
            // Розраховуємо calculatedAmountUSD
            if (normalizedSalaryType === 'daily') {
              calculatedAmountUSD = (u.salaryUSD || 0) * recalculatedWorkedDays;
            } else {
              calculatedAmountUSD = u.salaryUSD > 0 && totalWorkingDaysInMonth > 0 
                ? (u.salaryUSD / totalWorkingDaysInMonth) * recalculatedWorkedDays 
                : 0;
            }
            
            // USD суми не округлюємо - залишаємо точне значення
            // Округлення до 10 застосовується тільки для UAH
            
            // Розраховуємо receivedAmountUSD з payments
            if (u.payments && Array.isArray(u.payments)) {
              receivedAmountUSD = u.payments.reduce((sum: number, payment: any) => {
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
            const totalPreviousBalanceUSD = (u.previousBalanceUSD || 0) + (u.manualPreviousBalance || 0);
            balanceUSD = calculatedAmountUSD + totalPreviousBalanceUSD - receivedAmountUSD;
          }
          
          console.log('GET: Перерахунок для користувача:', {
            userName: u.userName || 'невідомо',
            payrollYear,
            payrollMonth,
            isCurrentMonth: payrollYear === currentYear && payrollMonth === currentMonth,
            currentDay,
            originalWorkedDays: u.workedDays,
            originalAbsentDays: u.absentDays,
            recalculatedWorkedDays,
            recalculatedAbsentDays,
            originalCalculatedAmount: u.calculatedAmount,
            recalculatedAmount,
            originalBalance: u.balance,
            recalculatedBalance,
            markedDatesCount: Object.keys(markedDatesObj).length
          });
          
          // Переконуємося, що payments зберігаються з усіма полями, включаючи exchangeRate
          const paymentsWithExchangeRate = (u.payments || []).map((p: any) => ({
            ...p,
            exchangeRate: p.exchangeRate !== undefined ? p.exchangeRate : undefined
          }));
          
          return {
            ...u,
            userName: userName,
            salaryType: normalizedSalaryType,
            roundToTen: u.roundToTen !== undefined ? u.roundToTen : false,
            markedDates: markedDatesObj,
            workedDays: recalculatedWorkedDays,
            absentDays: recalculatedAbsentDays,
            calculatedAmount: recalculatedAmount, // Використовуємо перерахований calculatedAmount
            receivedAmount, // Використовуємо перерахований receivedAmount
            balance: recalculatedBalance, // Використовуємо перерахований баланс
            calculatedAmountUSD, // USD нараховано
            balanceUSD, // USD баланс
            payments: paymentsWithExchangeRate // Зберігаємо payments з exchangeRate
          };
        });
        
        // Оновлюємо баланси в базі даних, якщо вони відрізняються
        const payrollDoc = await Payroll.findOne({ 
          year: payrollYear, 
          month: payrollMonth 
        });

        // Легасі-записи можуть не мати userName — без цього save() падає з ValidationError
        const percentageNamesFixed = payrollDoc ? await ensurePercentageUserNames(payrollDoc) : false;
        
        if (payrollDoc && payrollDoc.users) {
          let needsUpdate = false;
          payroll.users.forEach((u: any) => {
            // Нормалізуємо userId для пошуку
            let uId: string;
            if (!u.userId) return;
            if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
              uId = (u.userId as any)._id.toString();
            } else if (u.userId instanceof mongoose.Types.ObjectId) {
              uId = u.userId.toString();
            } else {
              uId = String(u.userId);
            }
            
            // Знаходимо користувача в базі даних
            const dbUser = payrollDoc.users.find((dbU: any) => {
              let dbUId: string;
              if (!dbU.userId) return false;
              if (typeof dbU.userId === 'object' && dbU.userId !== null && '_id' in dbU.userId) {
                dbUId = (dbU.userId as any)._id.toString();
              } else if (dbU.userId instanceof mongoose.Types.ObjectId) {
                dbUId = dbU.userId.toString();
              } else {
                dbUId = String(dbU.userId);
              }
              return uId.trim() === dbUId.trim();
            });
            
            // Оновлюємо баланс, calculatedAmount, receivedAmount, workedDays та absentDays, якщо вони відрізняються
            const balanceDiff = Math.abs((dbUser.balance || 0) - u.balance);
            const calculatedAmountDiff = Math.abs((dbUser.calculatedAmount || 0) - u.calculatedAmount);
            const receivedAmountDiff = Math.abs((dbUser.receivedAmount || 0) - (u.receivedAmount || 0));
            const workedDaysDiff = Math.abs((dbUser.workedDays || 0) - u.workedDays);
            const absentDaysDiff = Math.abs((dbUser.absentDays || 0) - u.absentDays);

            // Оновлюємо userName, якщо його немає
            if (!dbUser.userName && u.userName) {
              dbUser.userName = u.userName;
              needsUpdate = true;
              console.log('GET: Оновлюємо userName в базі для користувача:', {
                userId: uId,
                userName: u.userName
              });
            }

            if (balanceDiff > 0.01 || calculatedAmountDiff > 0.01 || receivedAmountDiff > 0.01 || workedDaysDiff > 0.01 || absentDaysDiff > 0.01) {
              console.log('GET: Оновлюємо дані в базі для користувача:', {
                userName: u.userName || 'невідомо',
                oldBalance: dbUser.balance,
                newBalance: u.balance,
                oldCalculatedAmount: dbUser.calculatedAmount,
                newCalculatedAmount: u.calculatedAmount,
                oldReceivedAmount: dbUser.receivedAmount,
                newReceivedAmount: u.receivedAmount,
                oldWorkedDays: dbUser.workedDays,
                newWorkedDays: u.workedDays,
                oldAbsentDays: dbUser.absentDays,
                newAbsentDays: u.absentDays
              });

              dbUser.balance = u.balance;
              dbUser.calculatedAmount = u.calculatedAmount;
              dbUser.receivedAmount = u.receivedAmount;
              dbUser.workedDays = u.workedDays;
              dbUser.absentDays = u.absentDays;
              needsUpdate = true;
            }
          });
          
          if (needsUpdate || percentageNamesFixed) {
            if (needsUpdate) {
              payrollDoc.markModified('users');
            }
            await payrollDoc.save();
            console.log('GET: Оновлено баланси в базі даних для', payrollYear, payrollMonth);
          }
        }
        
        // Обробляємо percentageUsers - перераховуємо баланс з урахуванням попереднього місяця та manualPreviousBalance
        if (payroll && payroll.percentageUsers && Array.isArray(payroll.percentageUsers)) {
          payroll.percentageUsers = payroll.percentageUsers.map((u: any) => {
            // Переконуємося, що manualPreviousBalance є числом
            const manualPreviousBalance = u.manualPreviousBalance !== undefined && u.manualPreviousBalance !== null
              ? parseFloat(u.manualPreviousBalance) || 0
              : 0;

            // Гарантуємо userName - якщо немає, використовуємо ім'я з populate або fallback
            let userName = u.userName;
            if (!userName) {
              if (u.userId && typeof u.userId === 'object' && u.userId.name) {
                userName = u.userId.name;
              } else {
                userName = `User_${u.userId}`;
              }
            }

            // Нормалізуємо userId
            let uId: string;
            if (!u.userId) {
              uId = '';
            } else if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
              uId = (u.userId as any)._id.toString();
            } else if (u.userId instanceof mongoose.Types.ObjectId) {
              uId = u.userId.toString();
            } else {
              uId = String(u.userId);
            }
            
            // Отримуємо залишок з попереднього місяця для цього користувача
            let previousBalance = 0;
            if (previousPayroll && previousPayroll.percentageUsers && Array.isArray(previousPayroll.percentageUsers)) {
              const previousUserData = previousPayroll.percentageUsers.find((pu: any) => {
                let puId: string;
                
                // Нормалізуємо userId попереднього користувача
                if (!pu.userId) return false;
                if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
                  puId = (pu.userId as any)._id.toString();
                } else if (pu.userId instanceof mongoose.Types.ObjectId) {
                  puId = pu.userId.toString();
                } else {
                  puId = String(pu.userId);
                }
                
                return uId.trim() === puId.trim();
              });
              
              if (previousUserData) {
                previousBalance = previousUserData.balance || 0;
              }
            }
            
            // Перераховуємо баланс: previousBalance + manualPreviousBalance + calculatedAmount - receivedAmount
            const recalculatedBalance = (u.calculatedAmount || 0) + previousBalance + manualPreviousBalance - (u.receivedAmount || 0);

            return {
              ...u,
              userName: userName,
              manualPreviousBalance: manualPreviousBalance,
              balance: recalculatedBalance
            };
          });
          
          // Оновлюємо баланси в базі даних для percentageUsers
          if (payrollDoc && payrollDoc.percentageUsers) {
            let needsPercentageUpdate = false;
            payroll.percentageUsers.forEach((u: any) => {
              // Нормалізуємо userId для пошуку
              let uId: string;
              if (!u.userId) return;
              if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                uId = (u.userId as any)._id.toString();
              } else if (u.userId instanceof mongoose.Types.ObjectId) {
                uId = u.userId.toString();
              } else {
                uId = String(u.userId);
              }
              
              // Знаходимо користувача в базі даних
              const dbUser = payrollDoc.percentageUsers.find((pu: any) => {
                let puId: string;
                if (!pu.userId) return false;
                if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
                  puId = (pu.userId as any)._id.toString();
                } else if (pu.userId instanceof mongoose.Types.ObjectId) {
                  puId = pu.userId.toString();
                } else {
                  puId = String(pu.userId);
                }
                return uId.trim() === puId.trim();
              });
              
              if (dbUser) {
                // Оновлюємо userName, якщо його немає
                if (!dbUser.userName && u.userName) {
                  dbUser.userName = u.userName;
                  needsPercentageUpdate = true;
                  console.log('GET: Оновлюємо userName в базі для percentageUser:', {
                    userId: uId,
                    userName: u.userName
                  });
                }

                // Оновлюємо баланс, якщо він відрізняється
                if (dbUser.balance !== u.balance || dbUser.manualPreviousBalance !== u.manualPreviousBalance) {
                  dbUser.balance = u.balance;
                  dbUser.manualPreviousBalance = u.manualPreviousBalance;
                  needsPercentageUpdate = true;
                }
              }
            });
            
            if (needsPercentageUpdate || percentageNamesFixed) {
              if (needsPercentageUpdate) {
                payrollDoc.markModified('percentageUsers');
              }
              await payrollDoc.save();
              console.log('GET: Оновлено баланси в базі даних для percentageUsers', payrollYear, payrollMonth);
            }
          }
        }
      }
      
      return NextResponse.json({ payroll });
    } else {
      // Отримати всі відомості, відсортовані за роком та місяцем
      const payrolls = await Payroll.find({})
        .sort({ year: -1, month: -1 })
        .populate('users.userId', 'name phone email');
      
      return NextResponse.json({ payrolls });
    }
  } catch (error: any) {
    console.error('Помилка отримання зарплатної відомості:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

// POST - створити нову зарплатну відомість або оновити існуючу
export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    // Перевіряємо дозвіл
    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !hasToolAccess(user.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { year, month, users } = body;

    if (!year || !month || !Array.isArray(users)) {
      return NextResponse.json({ error: 'Необхідні поля: year, month, users' }, { status: 400 });
    }

    const workingDays = getWorkingDays(year, month);

    // Імпортуємо mongoose для порівняння ObjectId
    const mongoose = await import('mongoose');

    // Отримуємо попередній місяць для переносу залишків
    let previousMonth = month - 1;
    let previousYear = year;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = year - 1;
    }

    const previousPayrollRaw = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    });

    const previousPayroll: any = previousPayrollRaw;

    // Підготовка даних користувачів
    const usersData = await Promise.all(users.map(async (userData: any) => {
      const user = await User.findById(userData.userId);
      if (!user) {
        throw new Error(`Користувач з ID ${userData.userId} не знайдений`);
      }

      // Знаходимо залишок з попереднього місяця
      let previousBalance = 0;
      if (previousPayroll && previousPayroll.users && Array.isArray(previousPayroll.users)) {
        // Нормалізуємо userId для порівняння
        const userIdStr = typeof userData.userId === 'string' ? userData.userId : userData.userId.toString();
        const normalizedUserId = userIdStr.trim();
        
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
          console.log('POST: Знайдено залишок з попереднього місяця в базі:', {
            userId: normalizedUserId,
            userName: user.name,
            previousBalance,
            previousUserBalance: previousUserData.balance
          });
        } else {
          console.log('POST: Залишок з попереднього місяця не знайдено в базі:', {
            userId: normalizedUserId,
            userName: user.name,
            previousPayrollUsers: previousPayroll?.users?.length || 0
          });
        }
      }
      
      // Якщо previousBalance не знайдено в базі, але передано з фронтенду, використовуємо його
      // (це для автоматичного додавання користувачів, коли попередній місяць може бути не завантажений)
      if (previousBalance === 0 && userData.previousBalance !== undefined && userData.previousBalance !== null) {
        previousBalance = userData.previousBalance;
        console.log('POST: Використовуємо previousBalance з фронтенду (не знайдено в базі):', previousBalance);
      }

      // Розраховуємо суму за місяць
      // Нормалізуємо salaryType перед використанням
      let normalizedSalaryType = 'fixed';
      if (userData.salaryType) {
        const salaryTypeStr = String(userData.salaryType).trim().toLowerCase();
        if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
          normalizedSalaryType = salaryTypeStr;
        }
      }
      const salaryType = normalizedSalaryType;
      const salary = userData.salary || 0;
      const hourlyRate = userData.hourlyRate !== undefined && userData.hourlyRate !== null ? userData.hourlyRate : 0;
      const workedHours = userData.workedHours !== undefined && userData.workedHours !== null ? userData.workedHours : 0;
      let workedDays = parseFloat(userData.workedDays?.toString() || '0') || 0;
      let absentDays = parseFloat(userData.absentDays?.toString() || '0') || 0;
      
      // Якщо вказано тільки один параметр, автоматично розраховуємо інший
      if (workedDays > 0 && absentDays === 0) {
        absentDays = Math.max(0, workingDays - workedDays);
      } else if (absentDays > 0 && workedDays === 0) {
        workedDays = Math.max(0, workingDays - absentDays);
      } else if (workedDays + absentDays > workingDays) {
        // Якщо сума перевищує робочі дні, нормалізуємо
        const total = workedDays + absentDays;
        workedDays = (workedDays / total) * workingDays;
        absentDays = workingDays - workedDays;
      }
      
      // Розраховуємо суму залежно від типу оплати
      let calculatedAmount = 0;
      if (salaryType === 'daily') {
        calculatedAmount = salary * workedDays;
      } else {
        calculatedAmount = salary > 0 && workingDays > 0 
          ? (salary / workingDays) * workedDays 
          : 0;
      }
      
      // Округлюємо до кратного 10, якщо встановлено
      const roundToTen = userData.roundToTen || false;
      if (roundToTen && calculatedAmount > 0) {
        calculatedAmount = Math.round(calculatedAmount / 10) * 10;
      }
      
      const totalAmount = calculatedAmount + previousBalance;
      const receivedAmount = userData.receivedAmount || 0;
      const balance = totalAmount - receivedAmount;

      console.log('POST: Розрахунок balance для користувача:', {
        userName: user.name,
        calculatedAmount,
        previousBalance,
        totalAmount,
        receivedAmount,
        balance,
        fromFrontend: userData.previousBalance !== undefined ? userData.previousBalance : 'не передано',
        roundToTen: roundToTen,
        roundToTenFromFrontend: userData.roundToTen
      });

      return {
        userId: user._id,
        userName: user.name,
        salaryType: salaryType,
        salary: salary,
        salaryCurrency: userData.salaryCurrency || 'UAH',
        salaryUSD: userData.salaryUSD || 0,
        hourlyRate: hourlyRate,
        workedHours: workedHours,
        workingDays: workingDays,
        workedDays: workedDays,
        absentDays: absentDays,
        calculatedAmount: calculatedAmount,
        receivedAmount: receivedAmount,
        balance: balance,
        payments: userData.payments || [],
        isActive: userData.isActive !== undefined ? userData.isActive : true,
        roundToTen: roundToTen
      };
    }));

    // Перевіряємо чи існує відомість за цей місяць
    const existingPayroll = await Payroll.findOne({ year, month });

    if (existingPayroll) {
      // Переконуємося, що percentageUsers існує
      if (!existingPayroll.percentageUsers) {
        existingPayroll.percentageUsers = [];
        
        // Якщо percentageUsers порожній, копіюємо користувачів з відсотками з попереднього місяця
        if (previousPayroll && previousPayroll.percentageUsers && Array.isArray(previousPayroll.percentageUsers)) {
          existingPayroll.percentageUsers = previousPayroll.percentageUsers.map((pu: any) => ({
            userId: pu.userId,
            userName: pu.userName,
            calculatedAmount: 0, // Скидаємо нарахування для нового місяця
            receivedAmount: 0, // Скидаємо отримані суми для нового місяця
            balance: pu.balance || 0, // Зберігаємо баланс з попереднього місяця
            manualPreviousBalance: pu.balance || 0, // Зберігаємо баланс як manualPreviousBalance
            payments: [], // Скидаємо платежі для нового місяця
            isActive: pu.isActive !== undefined ? pu.isActive : true,
            ordersCount: 0,
            percent1Amount: 0,
            percent2Amount: 0,
            extra: 0
          }));
          console.log('Додано користувачів з відсотками з попереднього місяця до існуючої відомості:', existingPayroll.percentageUsers.length);
          existingPayroll.markModified('percentageUsers');
        }
      }
      
      // Додаємо тільки нових користувачів, не замінюємо існуючих
      // Це запобігає перерахуванню балансу для існуючих користувачів
      const existingUserIds = existingPayroll.users.map((u: any) => {
        let uId: string;
        if (!u.userId) return null;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        } else {
          uId = String(u.userId);
        }
        return uId.trim();
      }).filter((id: string | null) => id !== null);
      
      // Фільтруємо тільки нових користувачів
      const newUsers = usersData.filter((newUser: any) => {
        const newUserIdStr = typeof newUser.userId === 'string' ? newUser.userId : newUser.userId.toString();
        const normalizedNewUserId = newUserIdStr.trim();
        return !existingUserIds.includes(normalizedNewUserId);
      });
      
      // Додаємо тільки нових користувачів до існуючих
      if (newUsers.length > 0) {
        existingPayroll.users.push(...newUsers);
        existingPayroll.updatedAt = new Date();
        existingPayroll.markModified('users');
      }
      
      // Відновлюємо відсутні userName в легасі percentageUsers перед save()
      await ensurePercentageUserNames(existingPayroll);

      // Зберігаємо зміни, включаючи можливі нові percentageUsers
      await existingPayroll.save();
      
      return NextResponse.json({ payroll: existingPayroll }, { status: 200 });
    } else {
      // Створюємо нову відомість
      // Отримуємо користувачів з відсотками з попереднього місяця
      let percentageUsersData = [];
      if (previousPayroll && previousPayroll.percentageUsers && Array.isArray(previousPayroll.percentageUsers)) {
        percentageUsersData = previousPayroll.percentageUsers.map((pu: any) => ({
          userId: pu.userId,
          userName: pu.userName,
          calculatedAmount: 0, // Скидаємо нарахування для нового місяця
          receivedAmount: 0, // Скидаємо отримані суми для нового місяця
          balance: pu.balance || 0, // Зберігаємо баланс з попереднього місяця
          manualPreviousBalance: pu.balance || 0, // Зберігаємо баланс як manualPreviousBalance
          payments: [], // Скидаємо платежі для нового місяця
          isActive: pu.isActive !== undefined ? pu.isActive : true,
          ordersCount: 0,
          percent1Amount: 0,
          percent2Amount: 0,
          extra: 0
        }));
        console.log('Перенесено користувачів з відсотками з попереднього місяця:', percentageUsersData.length);
      }
      
      // Відновлюємо відсутні userName у скопійованих percentageUsers
      await ensurePercentageUserNames({ percentageUsers: percentageUsersData });

      const newPayroll = new Payroll({
        year,
        month,
        users: usersData,
        percentageUsers: percentageUsersData // Копіюємо користувачів з відсотками з попереднього місяця
      });
      await newPayroll.save();
      return NextResponse.json({ payroll: newPayroll }, { status: 201 });
    }
  } catch (error: any) {
    console.error('Помилка створення/оновлення зарплатної відомості:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

// PUT - оновити конкретну відомість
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
    if (!user || !hasToolAccess(user.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { year, month, userId, updates } = body;

    console.log('PUT: Отримано запит:', {
      year,
      month,
      userId,
      updates,
      updatesSalaryType: updates?.salaryType,
      updatesSalaryTypeType: typeof updates?.salaryType
    });

    if (!year || !month || !userId || !updates) {
      return NextResponse.json({ error: 'Необхідні поля: year, month, userId, updates' }, { status: 400 });
    }

    // Не використовуємо populate для PUT, щоб userId залишався ObjectId
    const payroll = await Payroll.findOne({ year, month });
    if (!payroll) {
      return NextResponse.json({ error: 'Зарплатна відомість не знайдена' }, { status: 404 });
    }

    // Перевіряємо userId - може бути як рядок, так і ObjectId
    const userIdStr = typeof userId === 'string' ? userId : userId.toString();
    const normalizedUserId = userIdStr.trim();
    
    // Використовуємо mongoose для порівняння ObjectId
    const mongoose = await import('mongoose');
    
    const userIndex = payroll.users.findIndex(
      (u: any) => {
        // userId може бути ObjectId, рядок, або об'єкт User (якщо populate)
        let uId: string;
        
        if (!u.userId) {
          return false;
        }
        
        // Якщо userId - об'єкт (populated User), беремо _id
        if (typeof u.userId === 'object' && u.userId._id) {
          uId = u.userId._id.toString();
        }
        // Якщо userId - ObjectId
        else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        }
        // Якщо userId - рядок
        else {
          uId = String(u.userId);
        }
        
        // Порівнюємо нормалізовані значення
        return uId.trim() === normalizedUserId;
      }
    );

    if (userIndex === -1) {
      return NextResponse.json({ error: 'Користувач не знайдений у відомості' }, { status: 404 });
    }

    const userPayroll = payroll.users[userIndex];
    // Для поточного місяця використовуємо робочі дні до поточної дати, для минулих - всі робочі дні місяця
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1;
    const currentDay = currentDate.getDate();
    
    // Для розрахунку зарплати завжди використовуємо повну кількість робочих днів у місяці
    // Це дозволяє правильно розрахувати денну ставку для фіксованої зарплати
    const totalWorkingDaysInMonth = getWorkingDays(year, month);
    let workingDays = userPayroll.workingDays || totalWorkingDaysInMonth;
    
    // Для поточного місяця можемо використовувати workingDays до поточної дати для інших цілей,
    // але для розрахунку зарплати використовуємо повну кількість днів у місяці
    const workingDaysToCurrentDate = (year === currentYear && month === currentMonth) 
      ? getWorkingDays(year, month, currentDay) 
      : totalWorkingDaysInMonth;

    // Нормалізуємо salaryType перед обробкою
    // Якщо передається нове значення, використовуємо його, інакше - поточне
    let normalizedSalaryType = 'fixed';
    if (updates.salaryType !== undefined && updates.salaryType !== null) {
      // Якщо передається нове значення, використовуємо його
      const newSalaryType = String(updates.salaryType).trim().toLowerCase();
      if (newSalaryType === 'daily' || newSalaryType === 'fixed') {
        normalizedSalaryType = newSalaryType;
        console.log('PUT: Отримано новий salaryType з updates:', newSalaryType);
      } else {
        console.error('PUT: Невірний salaryType з updates:', newSalaryType, 'оригінальне:', updates.salaryType);
      }
      } else {
      // Якщо нове значення не передано, використовуємо поточне з бази
      if (userPayroll.salaryType) {
        const currentSalaryType = String(userPayroll.salaryType).trim().toLowerCase();
        if (currentSalaryType === 'daily' || currentSalaryType === 'fixed') {
          normalizedSalaryType = currentSalaryType;
        }
      }
      console.log('PUT: Використовується поточний salaryType з бази:', normalizedSalaryType);
    }
    
    console.log('PUT: Фінальний normalizedSalaryType:', normalizedSalaryType);

    // Оновлюємо дані
    if (updates.salary !== undefined) {
      userPayroll.salary = parseFloat(updates.salary.toString()) || 0;
    }
    if (updates.salaryCurrency !== undefined) {
      userPayroll.salaryCurrency = updates.salaryCurrency;
    }
    if (updates.salaryUSD !== undefined) {
      userPayroll.salaryUSD = parseFloat(updates.salaryUSD.toString()) || 0;
    }
    // Оновлюємо hourlyRate - переконуємося, що значення зберігається навіть якщо воно 0
    if (updates.hourlyRate !== undefined && updates.hourlyRate !== null) {
      const hourlyRateValue = parseFloat(updates.hourlyRate.toString());
      userPayroll.hourlyRate = isNaN(hourlyRateValue) ? 0 : hourlyRateValue;
      console.log('Оновлення hourlyRate:', userPayroll.hourlyRate);
    }
    // Оновлюємо workedHours - переконуємося, що значення зберігається навіть якщо воно 0
    if (updates.workedHours !== undefined && updates.workedHours !== null) {
      const workedHoursValue = parseFloat(updates.workedHours.toString());
      userPayroll.workedHours = isNaN(workedHoursValue) ? 0 : workedHoursValue;
      console.log('Оновлення workedHours:', userPayroll.workedHours);
    }
    // Якщо передаються обидва значення одночасно, використовуємо їх без перерахунку
    // Це дозволяє фронтенду контролювати обидва значення (наприклад, при збереженні календаря)
    if (updates.workedDays !== undefined && updates.absentDays !== undefined) {
      // Обидва значення передані - використовуємо їх без перерахунку
      userPayroll.workedDays = parseFloat(updates.workedDays.toString()) || 0;
      userPayroll.absentDays = parseFloat(updates.absentDays.toString()) || 0;
    } else if (updates.workedDays !== undefined) {
      // Передано тільки workedDays - автоматично розраховуємо absentDays
      userPayroll.workedDays = parseFloat(updates.workedDays.toString()) || 0;
      userPayroll.absentDays = Math.max(0, workingDays - userPayroll.workedDays);
    } else if (updates.absentDays !== undefined) {
      // Передано тільки absentDays - автоматично розраховуємо workedDays
      userPayroll.absentDays = parseFloat(updates.absentDays.toString()) || 0;
      userPayroll.workedDays = Math.max(0, workingDays - userPayroll.absentDays);
    }
    if (updates.isActive !== undefined) userPayroll.isActive = updates.isActive;
    if (updates.roundToTen !== undefined) {
      console.log('PUT: Оновлення roundToTen:', {
        oldValue: userPayroll.roundToTen,
        newValue: updates.roundToTen,
        newValueType: typeof updates.roundToTen
      });
      // Переконуємося, що значення boolean
      userPayroll.roundToTen = Boolean(updates.roundToTen);
      console.log('PUT: Після встановлення roundToTen:', userPayroll.roundToTen);
    }
    if (updates.autoFillDays !== undefined) {
      // Переконуємося, що значення boolean
      userPayroll.autoFillDays = Boolean(updates.autoFillDays);
    }
    if (updates.markedDates !== undefined) {
      console.log('PUT: Оновлення markedDates:', {
        received: updates.markedDates,
        type: typeof updates.markedDates,
        isObject: typeof updates.markedDates === 'object',
        entries: Object.entries(updates.markedDates || {})
      });
      
      // Зберігаємо як звичайний об'єкт (Mixed type)
      if (updates.markedDates && typeof updates.markedDates === 'object') {
        userPayroll.markedDates = updates.markedDates;
      } else {
        userPayroll.markedDates = {};
      }
      
      userPayroll.markModified('markedDates');
      
      console.log('PUT: Після встановлення markedDates:', {
        markedDates: userPayroll.markedDates,
        type: typeof userPayroll.markedDates
      });
    }

    // Встановлюємо salaryType ПІСЛЯ всіх інших оновлень
    userPayroll.salaryType = normalizedSalaryType as 'fixed' | 'daily';

    // Перераховуємо суму залежно від типу оплати
    let calculatedAmount = 0;
    if (normalizedSalaryType === 'daily') {
      // Денна оплата - множимо денну ставку на кількість відпрацьованих днів
      calculatedAmount = (userPayroll.salary || 0) * userPayroll.workedDays;
    } else {
      // Ставка (фіксована)
      // Для розрахунку використовуємо повну кількість робочих днів у місяці
      // щоб правильно розрахувати денну ставку, а потім множимо на відпрацьовані дні
      calculatedAmount = userPayroll.salary > 0 && totalWorkingDaysInMonth > 0 
        ? (userPayroll.salary / totalWorkingDaysInMonth) * userPayroll.workedDays 
        : 0;
    }
    
    // Округлюємо до кратного 10, якщо встановлено
    const roundToTen = userPayroll.roundToTen || false;
    if (roundToTen && calculatedAmount > 0) {
      calculatedAmount = Math.round(calculatedAmount / 10) * 10;
    }
    
    console.log('PUT: Розрахунок calculatedAmount:', {
      userId: normalizedUserId,
      userName: userPayroll.userName,
      month,
      year,
      salaryType: normalizedSalaryType,
      salary: userPayroll.salary,
      workedDays: userPayroll.workedDays,
      workingDays: workingDays,
      calculatedAmount: calculatedAmount,
      isCurrentMonth: year === currentYear && month === currentMonth,
      currentDay: currentDay
    });

    // Отримуємо залишок з попереднього місяця
    let previousMonth = month - 1;
    let previousYear = year;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = year - 1;
    }

    const previousPayrollRaw = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    });

    const previousPayroll: any = previousPayrollRaw;

    let previousBalance = 0;
    if (previousPayroll && previousPayroll.users && Array.isArray(previousPayroll.users)) {
      const previousUserData = previousPayroll.users.find(
        (u: any) => {
          let uId: string;
          if (!u.userId) return false;
          if (typeof u.userId === 'object' && u.userId._id) {
            uId = u.userId._id.toString();
          } else if (u.userId instanceof mongoose.Types.ObjectId) {
            uId = u.userId.toString();
          } else {
            uId = String(u.userId);
          }
          return uId.trim() === normalizedUserId;
        }
      );
      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
      }
    }

    userPayroll.calculatedAmount = calculatedAmount;
    const totalAmount = calculatedAmount + previousBalance;
    const oldBalance = userPayroll.balance || 0;
    const newBalance = totalAmount - userPayroll.receivedAmount;
    userPayroll.balance = newBalance;
    
    console.log('PUT: Розрахунок нового залишку:', {
      userId: normalizedUserId,
      userName: userPayroll.userName,
      month,
      year,
      salaryType: normalizedSalaryType,
      salary: userPayroll.salary,
      workedDays: userPayroll.workedDays,
      absentDays: userPayroll.absentDays,
      workingDays: workingDays,
      calculatedAmount,
      previousBalance,
      totalAmount,
      receivedAmount: userPayroll.receivedAmount,
      oldBalance,
      newBalance,
      balanceChanged: oldBalance !== newBalance,
      isCurrentMonth: year === currentYear && month === currentMonth,
      currentDay: currentDay
    });

    // Встановлюємо salaryType напряму в об'єкті
    console.log('PUT: Встановлюємо salaryType напряму:', normalizedSalaryType);
    console.log('PUT: Поточне значення salaryType перед зміною:', userPayroll.salaryType);
    
    // Оновлюємо всі поля користувача - використовуємо set() для гарантованого встановлення
    userPayroll.set('salaryType', normalizedSalaryType);
    if (updates.roundToTen !== undefined) {
      const roundToTenValue = Boolean(updates.roundToTen);
      userPayroll.set('roundToTen', roundToTenValue);
      console.log('PUT: Встановлено roundToTen через set():', roundToTenValue);
    }
    if (updates.autoFillDays !== undefined) {
      const autoFillDaysValue = Boolean(updates.autoFillDays);
      userPayroll.set('autoFillDays', autoFillDaysValue);
    }
    userPayroll.calculatedAmount = calculatedAmount;
    userPayroll.balance = totalAmount - userPayroll.receivedAmount;

    // Оновлюємо весь масив users, щоб переконатися, що зміни зберігаються
    payroll.users[userIndex] = userPayroll;
    
    // Позначаємо всі змінені поля явно
    payroll.markModified('users');
    payroll.updatedAt = new Date();
    
    // Явно позначаємо зміни в піддокументі
    if (payroll.users[userIndex]) {
      payroll.users[userIndex].markModified('salaryType');
      payroll.users[userIndex].markModified('calculatedAmount');
      payroll.users[userIndex].markModified('balance');
      payroll.users[userIndex].markModified('salary');
      payroll.users[userIndex].markModified('workedDays');
      payroll.users[userIndex].markModified('absentDays');
      payroll.users[userIndex].markModified('isActive');
      if (updates.roundToTen !== undefined) {
        payroll.users[userIndex].markModified('roundToTen');
      }
      if (updates.autoFillDays !== undefined) {
        payroll.users[userIndex].markModified('autoFillDays');
      }
      if (updates.markedDates !== undefined) {
        payroll.users[userIndex].markModified('markedDates');
      }
    }
    
    console.log('PUT: Перед збереженням - salaryType в userPayroll:', userPayroll.salaryType);
    console.log('PUT: Перед збереженням - salaryType в payroll.users[userIndex]:', payroll.users[userIndex].salaryType);
    console.log('PUT: Перевірка isModified для salaryType:', payroll.users[userIndex]?.isModified('salaryType'));
    console.log('PUT: Перед збереженням - roundToTen в userPayroll:', userPayroll.roundToTen);
    console.log('PUT: Перед збереженням - roundToTen в payroll.users[userIndex]:', payroll.users[userIndex].roundToTen);
    console.log('PUT: Перевірка isModified для roundToTen:', payroll.users[userIndex]?.isModified('roundToTen'));
    
    // Використовуємо прямий MongoDB запит для гарантованого оновлення
    // Це найнадійніший спосіб для оновлення підмасивів
    const userIdObjectId = new mongoose.Types.ObjectId(normalizedUserId);
    
    // Спочатку пробуємо через updateOne з arrayFilters
    try {
      // Підготовлюємо markedDates для MongoDB - використовуємо об'єкт напряму
      let markedDatesForMongo: any = {};
      if (updates.markedDates !== undefined && updates.markedDates !== null && typeof updates.markedDates === 'object') {
        // Беремо напряму з updates
        markedDatesForMongo = updates.markedDates;
      } else if (userPayroll.markedDates) {
        // Якщо це Map (старий формат), конвертуємо в об'єкт
        if (userPayroll.markedDates instanceof Map) {
          userPayroll.markedDates.forEach((value: any, key: any) => {
            markedDatesForMongo[String(key)] = String(value);
          });
        } else if (typeof userPayroll.markedDates === 'object') {
          markedDatesForMongo = userPayroll.markedDates;
        }
      }
      
      console.log('PUT: markedDatesForMongo для updateOne:', markedDatesForMongo);
      
      const updateResult = await Payroll.updateOne(
        { 
          year, 
          month,
          'users.userId': userIdObjectId
        },
        { 
          $set: { 
            'users.$[elem].salaryType': normalizedSalaryType,
            'users.$[elem].salary': userPayroll.salary,
            'users.$[elem].salaryCurrency': userPayroll.salaryCurrency,
            'users.$[elem].salaryUSD': userPayroll.salaryUSD,
            'users.$[elem].hourlyRate': userPayroll.hourlyRate !== undefined && userPayroll.hourlyRate !== null ? userPayroll.hourlyRate : 0,
            'users.$[elem].workedHours': userPayroll.workedHours !== undefined && userPayroll.workedHours !== null ? userPayroll.workedHours : 0,
            'users.$[elem].workedDays': userPayroll.workedDays,
            'users.$[elem].absentDays': userPayroll.absentDays,
            'users.$[elem].calculatedAmount': calculatedAmount,
            'users.$[elem].balance': totalAmount - userPayroll.receivedAmount,
            'users.$[elem].isActive': userPayroll.isActive,
            'users.$[elem].roundToTen': updates.roundToTen !== undefined ? Boolean(updates.roundToTen) : (userPayroll.roundToTen !== undefined ? Boolean(userPayroll.roundToTen) : false),
            'users.$[elem].autoFillDays': updates.autoFillDays !== undefined ? Boolean(updates.autoFillDays) : (userPayroll.autoFillDays !== undefined ? Boolean(userPayroll.autoFillDays) : true),
            'users.$[elem].markedDates': markedDatesForMongo,
            updatedAt: new Date()
          } 
        },
        {
          arrayFilters: [{ 'elem.userId': userIdObjectId }],
          runValidators: true
        }
      );
      
      console.log('PUT: updateOne результат:', {
        matchedCount: updateResult.matchedCount,
        modifiedCount: updateResult.modifiedCount,
        acknowledged: updateResult.acknowledged
      });
      
      // Перевіряємо результат після updateOne
      const checkAfterUpdate: any = await Payroll.findOne({ year, month }).lean();
      if (checkAfterUpdate && Array.isArray(checkAfterUpdate.users)) {
        const checkUser = (checkAfterUpdate.users as any[]).find((u: any) => {
          const uId = u.userId instanceof mongoose.Types.ObjectId ? u.userId.toString() : String(u.userId);
          return uId === normalizedUserId;
        });
        if (checkUser) {
          console.log('PUT: Після updateOne - salaryType в базі:', checkUser.salaryType, 'очікувалось:', normalizedSalaryType);
          const expectedRoundToTen = updates.roundToTen !== undefined ? Boolean(updates.roundToTen) : (userPayroll.roundToTen !== undefined ? Boolean(userPayroll.roundToTen) : false);
          console.log('PUT: Після updateOne - roundToTen в базі:', checkUser.roundToTen, 'тип:', typeof checkUser.roundToTen, 'очікувалось:', expectedRoundToTen, 'тип:', typeof expectedRoundToTen);
          
          // Нормалізуємо значення з бази для порівняння
          const checkUserRoundToTen = checkUser.roundToTen !== undefined ? Boolean(checkUser.roundToTen) : false;
          
          if (checkUser.salaryType !== normalizedSalaryType || checkUserRoundToTen !== expectedRoundToTen) {
            console.warn('PUT: updateOne не зберіг значення правильно, використовуємо save()', {
              salaryTypeMatch: checkUser.salaryType === normalizedSalaryType,
              roundToTenMatch: checkUserRoundToTen === expectedRoundToTen,
              checkUserRoundToTen,
              expectedRoundToTen
            });
            // Якщо updateOne не спрацював, використовуємо save()
            payroll.markModified('users');
            await payroll.save({ validateBeforeSave: true });
    
            // Перевіряємо після save()
            const checkAfterSave: any = await Payroll.findOne({ year, month }).lean();
            if (checkAfterSave && Array.isArray(checkAfterSave.users)) {
              const checkUserAfterSave = (checkAfterSave.users as any[]).find((u: any) => {
                const uId = u.userId instanceof mongoose.Types.ObjectId ? u.userId.toString() : String(u.userId);
                return uId === normalizedUserId;
              });
              if (checkUserAfterSave) {
                const checkUserRoundToTenAfterSave = checkUserAfterSave.roundToTen !== undefined ? Boolean(checkUserAfterSave.roundToTen) : false;
                console.log('PUT: Після save() - roundToTen в базі:', checkUserRoundToTenAfterSave, 'очікувалось:', expectedRoundToTen);
                if (checkUserRoundToTenAfterSave !== expectedRoundToTen) {
                  console.error('PUT: КРИТИЧНО! roundToTen все ще не збережено після save(), використовуємо прямий MongoDB запит');
                  // Остання спроба - використовуємо MongoDB напряму
                  const db = mongoose.connection.db;
                  if (db) {
                    const collection = db.collection('payrolls');
                    await collection.updateOne(
                      { year, month, 'users.userId': userIdObjectId },
                      { $set: { 'users.$[elem].roundToTen': expectedRoundToTen } },
                      { arrayFilters: [{ 'elem.userId': userIdObjectId }] }
                    );
                    console.log('PUT: Використано прямий MongoDB запит для встановлення roundToTen');
                  }
                }
              }
            }
          }
        }
      }
      
      // Якщо updateOne не знайшов документ, використовуємо save()
      if (updateResult.matchedCount === 0) {
        console.warn('PUT: updateOne не знайшов документ, використовуємо save()');
        payroll.markModified('users');
        await payroll.save({ validateBeforeSave: true });
      }
    } catch (error) {
      console.error('PUT: Помилка при updateOne, використовуємо save():', error);
      payroll.markModified('users');
      await payroll.save({ validateBeforeSave: true });
    }
    
    // Фінальна перевірка - переконуємося, що значення збережено
    const finalCheckAfterUpdate: any = await Payroll.findOne({ year, month }).lean();
    if (finalCheckAfterUpdate && Array.isArray(finalCheckAfterUpdate.users)) {
      const finalUser = (finalCheckAfterUpdate.users as any[]).find((u: any) => {
        const uId = u.userId instanceof mongoose.Types.ObjectId ? u.userId.toString() : String(u.userId);
        return uId === normalizedUserId;
      });
      // Перевіряємо markedDates
      if (finalUser && updates.markedDates !== undefined) {
        let savedMarkedDates: any = {};
        if (finalUser.markedDates) {
          // Конвертуємо в об'єкт, якщо потрібно
          if (finalUser.markedDates instanceof Map) {
            finalUser.markedDates.forEach((value: any, key: any) => {
              savedMarkedDates[String(key)] = String(value);
            });
          } else if (typeof finalUser.markedDates === 'object' && finalUser.markedDates !== null) {
            savedMarkedDates = finalUser.markedDates;
          }
        }
        
        const expectedMarkedDates = updates.markedDates || {};
        const savedKeys = Object.keys(savedMarkedDates).sort();
        const expectedKeys = Object.keys(expectedMarkedDates).sort();
        
        console.log('PUT: Перевірка markedDates після збереження:', {
          saved: savedMarkedDates,
          expected: expectedMarkedDates,
          savedKeys,
          expectedKeys,
          match: JSON.stringify(savedKeys) === JSON.stringify(expectedKeys)
        });
        
        if (JSON.stringify(savedKeys) !== JSON.stringify(expectedKeys)) {
          console.warn('PUT: markedDates не збігаються, використовуємо прямий MongoDB запит');
          // Використовуємо прямий MongoDB запит
          const db = mongoose.connection.db;
          if (db) {
            const collection = db.collection('payrolls');
            const updateResult = await collection.updateOne(
              { year, month, 'users.userId': userIdObjectId },
              { $set: { 'users.$[elem].markedDates': expectedMarkedDates } },
              { arrayFilters: [{ 'elem.userId': userIdObjectId }] }
            );
            console.log('PUT: Використано прямий MongoDB запит для встановлення markedDates:', {
              matchedCount: updateResult.matchedCount,
              modifiedCount: updateResult.modifiedCount
            });
          }
        }
      }
      
      if (finalUser && finalUser.salaryType !== normalizedSalaryType) {
        console.error('PUT: КРИТИЧНО! salaryType все ще не збігається після всіх спроб:', {
          expected: normalizedSalaryType,
          actual: finalUser.salaryType
        });
        // Остання спроба - використовуємо MongoDB напряму
        const db = mongoose.connection.db;
        if (db) {
          const collection = db.collection('payrolls');
          await collection.updateOne(
            { year, month, 'users.userId': userIdObjectId },
            { $set: { 'users.$[elem].salaryType': normalizedSalaryType } },
            { arrayFilters: [{ 'elem.userId': userIdObjectId }] }
          );
          console.log('PUT: Використано прямий MongoDB запит для встановлення salaryType');
        }
      }
    }

    // Спочатку читаємо БЕЗ populate, щоб переконатися, що salaryType правильно збережено
    const rawPayrollCheck: any = await Payroll.findOne({ year, month }).lean();
    if (rawPayrollCheck && rawPayrollCheck.users) {
      const rawUser = rawPayrollCheck.users.find((u: any) => {
        const uId = u.userId instanceof mongoose.Types.ObjectId ? u.userId.toString() : String(u.userId);
        return uId === normalizedUserId;
      });
      if (rawUser) {
        console.log('PUT: Перевірка salaryType БЕЗ populate:', {
          userId: normalizedUserId,
          salaryType: rawUser.salaryType,
          expected: normalizedSalaryType,
          match: rawUser.salaryType === normalizedSalaryType
        });
      }
    }

    // Отримуємо оновлену відомість для повернення з populate для консистентності з GET запитом
    // Використовуємо lean() для отримання звичайного об'єкта
    // Спочатку перезавантажуємо документ БЕЗ populate, щоб переконатися, що salaryType правильно збережено
    const finalCheck = await Payroll.findOne({ year, month });
    if (finalCheck) {
      const finalUser = finalCheck.users.find((u: any) => {
        const uId = u.userId instanceof mongoose.Types.ObjectId ? u.userId.toString() : String(u.userId);
        return uId === normalizedUserId;
      });
      if (finalUser) {
        console.log('PUT: Фінальна перевірка salaryType БЕЗ populate перед поверненням:', {
          userId: normalizedUserId,
          salaryType: finalUser.salaryType,
          expected: normalizedSalaryType,
          match: finalUser.salaryType === normalizedSalaryType
        });
        
        // Якщо все ще не збігається, встановлюємо напряму
        if (finalUser.salaryType !== normalizedSalaryType) {
          console.warn('PUT: КРИТИЧНО! salaryType все ще не збігається, встановлюємо напряму');
          finalUser.salaryType = normalizedSalaryType;
          finalCheck.markModified('users');
          await finalCheck.save();
        }
        
        // Перевіряємо roundToTen
        const expectedRoundToTen = updates.roundToTen !== undefined ? Boolean(updates.roundToTen) : (userPayroll.roundToTen !== undefined ? Boolean(userPayroll.roundToTen) : false);
        const finalUserRoundToTen = finalUser.roundToTen !== undefined ? Boolean(finalUser.roundToTen) : false;
        console.log('PUT: Фінальна перевірка roundToTen БЕЗ populate перед поверненням:', {
          userId: normalizedUserId,
          roundToTen: finalUser.roundToTen,
          roundToTenType: typeof finalUser.roundToTen,
          normalizedRoundToTen: finalUserRoundToTen,
          expected: expectedRoundToTen,
          match: finalUserRoundToTen === expectedRoundToTen
        });
        if (finalUserRoundToTen !== expectedRoundToTen) {
          console.warn('PUT: roundToTen не збігається, встановлюємо напряму:', {
            expected: expectedRoundToTen,
            actual: finalUser.roundToTen,
            normalizedActual: finalUserRoundToTen
          });
          finalUser.roundToTen = expectedRoundToTen;
          finalCheck.markModified('users');
          const userIndexInFinalCheck = finalCheck.users.findIndex((u: any) => {
            const uId = u.userId instanceof mongoose.Types.ObjectId ? u.userId.toString() : String(u.userId);
            return uId === normalizedUserId;
          });
          if (userIndexInFinalCheck !== -1) {
            finalCheck.users[userIndexInFinalCheck].markModified('roundToTen');
          }
          await finalCheck.save();
          
          // Перевіряємо після виправлення
          const checkAfterFix: any = await Payroll.findOne({ year, month }).lean();
          if (checkAfterFix && Array.isArray(checkAfterFix.users)) {
            const checkUserAfterFix = (checkAfterFix.users as any[]).find((u: any) => {
              const uId = u.userId instanceof mongoose.Types.ObjectId ? u.userId.toString() : String(u.userId);
              return uId === normalizedUserId;
            });
            if (checkUserAfterFix) {
              const checkUserRoundToTenAfterFix = checkUserAfterFix.roundToTen !== undefined ? Boolean(checkUserAfterFix.roundToTen) : false;
              console.log('PUT: Після виправлення - roundToTen в базі:', checkUserRoundToTenAfterFix, 'очікувалось:', expectedRoundToTen);
              if (checkUserRoundToTenAfterFix !== expectedRoundToTen) {
                console.error('PUT: КРИТИЧНО! roundToTen все ще не збережено після виправлення, використовуємо прямий MongoDB запит');
                // Остання спроба - використовуємо MongoDB напряму
                const db = mongoose.connection.db;
                if (db) {
                  const collection = db.collection('payrolls');
                  await collection.updateOne(
                    { year, month, 'users.userId': userIdObjectId },
                    { $set: { 'users.$[elem].roundToTen': expectedRoundToTen } },
                    { arrayFilters: [{ 'elem.userId': userIdObjectId }] }
                  );
                  console.log('PUT: Використано прямий MongoDB запит для встановлення roundToTen після виправлення');
                }
              }
            }
          }
        }
      }
    }
    
    const updatedPayroll: any = await Payroll.findOne({ year, month })
      .populate('users.userId', 'name phone email')
      .lean();
    
    // Переконуємося, що salaryType правильно відображається для всіх користувачів
    if (updatedPayroll && updatedPayroll.users && Array.isArray(updatedPayroll.users)) {
      updatedPayroll.users = updatedPayroll.users.map((u: any) => {
        // Нормалізуємо salaryType - переконуємося, що це рядок і валідне значення
        let normalizedUserSalaryType = 'fixed';
        if (u.salaryType) {
          const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
          if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
            normalizedUserSalaryType = salaryTypeStr;
          }
        }
        
        // Перевірка для оновленого користувача за userId, а не за індексом
        let uId: string;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        } else {
          uId = String(u.userId || '');
        }
        
        if (uId.trim() === normalizedUserId) {
          console.log('PUT: Нормалізація salaryType для ОНОВЛЕНОГО користувача (ПІСЛЯ populate):', {
            userId: uId,
            original: u.salaryType,
            originalType: typeof u.salaryType,
            normalized: normalizedUserSalaryType,
            expected: normalizedSalaryType,
            match: normalizedUserSalaryType === normalizedSalaryType,
            willForce: normalizedUserSalaryType !== normalizedSalaryType
          });
          
          // Якщо нормалізоване значення не збігається з очікуваним, встановлюємо очікуване
          if (normalizedUserSalaryType !== normalizedSalaryType) {
            console.warn('PUT: ВИПРАВЛЯЄМО salaryType для оновленого користувача:', normalizedSalaryType);
            normalizedUserSalaryType = normalizedSalaryType;
          }
          
          // Перевіряємо roundToTen для оновленого користувача
          const expectedRoundToTen = updates.roundToTen !== undefined ? Boolean(updates.roundToTen) : (userPayroll.roundToTen !== undefined ? Boolean(userPayroll.roundToTen) : false);
          const userRoundToTen = u.roundToTen !== undefined ? Boolean(u.roundToTen) : false;
          
          console.log('PUT: Перевірка roundToTen для оновленого користувача (ПІСЛЯ populate):', {
            userId: uId,
            roundToTen: u.roundToTen,
            roundToTenType: typeof u.roundToTen,
            normalizedRoundToTen: userRoundToTen,
            expected: expectedRoundToTen,
            match: userRoundToTen === expectedRoundToTen
          });
          
          if (userRoundToTen !== expectedRoundToTen) {
            console.warn('PUT: ВИПРАВЛЯЄМО roundToTen для оновленого користувача:', {
              expected: expectedRoundToTen,
              actual: u.roundToTen,
              normalizedActual: userRoundToTen
            });
        return {
          ...u,
              salaryType: normalizedUserSalaryType,
              roundToTen: expectedRoundToTen
            };
          }
          
          // Переконуємося, що roundToTen завжди присутній
          return {
            ...u,
            salaryType: normalizedUserSalaryType,
            roundToTen: userRoundToTen
          };
        }
        
        // Нормалізуємо roundToTen для всіх користувачів
        const normalizedRoundToTen = u.roundToTen !== undefined ? Boolean(u.roundToTen) : false;
        
        return {
          ...u,
          salaryType: normalizedUserSalaryType,
          roundToTen: normalizedRoundToTen
        };
      });
    }
    
    // Перераховуємо залишки у всіх наступних місяцях
    // Це потрібно, якщо змінився залишок за поточний місяць
    try {
      let nextMonth = month + 1;
      let nextYear = year;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear = year + 1;
      }
      
      // Перераховуємо залишки для наступних місяців (максимум 12 місяців вперед)
      // АЛЕ тільки якщо у наступному місяці є виплати (receivedAmount > 0 або payments.length > 0)
      // Це запобігає перенесенню даних на місяці без виплат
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
          // Перевіряємо, чи є виплати у наступному місяці
          const hasPayments = (nextUserData.receivedAmount && nextUserData.receivedAmount > 0) || 
                             (nextUserData.payments && Array.isArray(nextUserData.payments) && nextUserData.payments.length > 0);
          
          // Якщо немає виплат, зупиняємо перерахунок - дані не переносяться на місяці без виплат
          if (!hasPayments) {
            console.log('PUT: Зупиняємо перерахунок - у наступному місяці немає виплат:', {
              userId: normalizedUserId,
              nextMonth,
              nextYear,
              receivedAmount: nextUserData.receivedAmount,
              paymentsCount: nextUserData.payments ? nextUserData.payments.length : 0
            });
            break;
          }
          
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
          
          console.log('PUT: Перевірка залишку для наступного місяця:', {
            userId: normalizedUserId,
            currentMonth: month,
            currentYear: year,
            nextMonth,
            nextYear,
            prevMonthForNext,
            prevYearForNext,
            oldBalanceForNext,
            newBalanceForNext,
            calculatedAmount: nextUserData.calculatedAmount,
            previousBalance: prevBalanceForNext,
            receivedAmount: nextUserData.receivedAmount,
            needsUpdate: oldBalanceForNext !== newBalanceForNext,
            hasPayments
          });
          
          if (oldBalanceForNext !== newBalanceForNext) {
            console.log('PUT: Оновлюємо залишок для наступного місяця:', {
              month: nextMonth,
              year: nextYear,
              oldBalance: oldBalanceForNext,
              newBalance: newBalanceForNext
            });
            
            nextUserData.balance = newBalanceForNext;
            nextPayroll.markModified('users');
            await nextPayroll.save();
            
            // Після оновлення, наступні місяці також потрібно перерахувати
            // Але це буде зроблено в наступній ітерації циклу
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
      console.error('PUT: Помилка перерахунку залишків для наступних місяців:', error);
      // Не блокуємо основний запит, якщо перерахунок не вдався
    }
    
    return NextResponse.json({ payroll: updatedPayroll });
  } catch (error: any) {
    console.error('Помилка оновлення зарплатної відомості:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

// DELETE - видалити користувача з відомості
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
    if (!user || !hasToolAccess(user.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    const userId = searchParams.get('userId');

    if (!year || !month || !userId) {
      return NextResponse.json({ error: 'Необхідні параметри: year, month, userId' }, { status: 400 });
    }

    const payroll = await Payroll.findOne({ year: parseInt(year), month: parseInt(month) });
    if (!payroll) {
      return NextResponse.json({ error: 'Зарплатна відомість не знайдена' }, { status: 404 });
    }

    // Нормалізуємо userId для порівняння
    const normalizedUserId = userId.trim();
    const mongoose = (await import('mongoose')).default;
    
    payroll.users = payroll.users.filter((u: any) => {
      let uId: string;
      if (!u.userId) return true; // Залишаємо, якщо немає userId
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId.trim() !== normalizedUserId;
    });

    payroll.markModified('users');
    await payroll.save();

    // Повертаємо оновлену відомість з populate
    const updatedPayroll: any = await Payroll.findOne({ year: parseInt(year), month: parseInt(month) })
      .populate('users.userId', 'name phone email')
      .lean();
    
    // Нормалізуємо дані для frontend
    if (updatedPayroll && updatedPayroll.users && Array.isArray(updatedPayroll.users)) {
      updatedPayroll.users = updatedPayroll.users.map((u: any) => {
        let normalizedUserSalaryType = 'fixed';
        if (u.salaryType) {
          const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
          if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
            normalizedUserSalaryType = salaryTypeStr;
          }
        }
        return {
          ...u,
          salaryType: normalizedUserSalaryType,
          roundToTen: u.roundToTen !== undefined ? Boolean(u.roundToTen) : false
        };
      });
    }

    return NextResponse.json({ success: true, payroll: updatedPayroll });
  } catch (error: any) {
    console.error('Помилка видалення користувача з відомості:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

