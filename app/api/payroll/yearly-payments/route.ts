import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Payroll from '../../models/Payroll';
import User from '../../models/User';
import { verifyToken } from '../../lib/auth';
import { hasToolAccess } from '@/app/lib/tools-permissions';

// GET - отримати всі виплати користувача за рік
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
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !hasToolAccess(user.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const userId = searchParams.get('userId');

    if (!year || !userId) {
      return NextResponse.json({ 
        error: 'Необхідні параметри: year, userId' 
      }, { status: 400 });
    }

    const mongoose = await import('mongoose');
    const userIdObjectId = new mongoose.Types.ObjectId(userId);
    const normalizedUserId = userId.trim();
    const yearInt = parseInt(year);

    // Отримуємо баланс на початок року (з грудня попереднього року)
    let balanceAtYearStart = 0;
    const previousYear = yearInt - 1;
    const previousDecemberPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: 12 
    }).lean();

    if (previousDecemberPayroll) {
      // Перевіряємо користувачів зі ставкою
      if (previousDecemberPayroll.users && Array.isArray(previousDecemberPayroll.users)) {
        const userData = previousDecemberPayroll.users.find((u: any) => {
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

        if (userData) {
          balanceAtYearStart += userData.balance || 0;
        }
      }

      // Перевіряємо користувачів з відсотком
      if (previousDecemberPayroll.percentageUsers && Array.isArray(previousDecemberPayroll.percentageUsers)) {
        const percentageUserData = previousDecemberPayroll.percentageUsers.find((u: any) => {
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

        if (percentageUserData) {
          balanceAtYearStart += percentageUserData.balance || 0;
        }
      }
    }

    // Отримуємо всі відомості за рік
    const payrolls = await Payroll.find({ year: yearInt })
      .sort({ month: 1 })
      .lean();

    // Збираємо всі виплати та нарахування користувача за рік
    const allPayments: any[] = [];
    const monthlyAccruals: { [key: string]: { 
      amountUAH: number; 
      amountUSD: number; 
      amountUSDFromSalary: number; 
      amountUSDFromPercentage: number;
    } } = {};
    const monthlyWorkedDays: { [key: string]: number } = {};

    for (const payroll of payrolls) {
      // Перевіряємо користувачів зі ставкою
      if (payroll.users && Array.isArray(payroll.users)) {
        const userData = payroll.users.find((u: any) => {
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

        if (userData) {
          // Збираємо нарахування та відпрацьовані дні по місяцях
          const monthKey = `${payroll.year}-${payroll.month}`;
          
          if (!monthlyAccruals[monthKey]) {
            monthlyAccruals[monthKey] = { 
              amountUAH: 0, 
              amountUSD: 0, 
              amountUSDFromSalary: 0, 
              amountUSDFromPercentage: 0 
            };
          }
          
          // Додаємо нарахування в основній валюті (на основі calculatedAmount та salaryCurrency)
          if (userData.calculatedAmount) {
            // Визначаємо валюту нарахування на основі salaryCurrency
            // calculatedAmount розраховується на основі salary, тому валюта = salaryCurrency
            const accrualCurrency = (userData.salaryCurrency || 'UAH') === 'USD' ? 'USD' : 'UAH';
            
            // Додаємо нарахування відповідно до валюти
            if (accrualCurrency === 'USD') {
              monthlyAccruals[monthKey].amountUSD += (userData.calculatedAmount || 0);
              monthlyAccruals[monthKey].amountUSDFromSalary += (userData.calculatedAmount || 0);
            } else {
              monthlyAccruals[monthKey].amountUAH += (userData.calculatedAmount || 0);
            }
          }
          
          // Додаємо нарахування в USD, якщо є salaryUSD (окрема ставка в USD)
          if (userData.salaryUSD && userData.salaryUSD > 0) {
            // Нормалізуємо salaryType
            let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
            if (userData.salaryType) {
              const salaryTypeStr = String(userData.salaryType).trim().toLowerCase();
              if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
              }
            }
            
            // Розраховуємо calculatedAmountUSD на основі salaryUSD
            let calculatedAmountUSD = 0;
            if (normalizedSalaryType === 'daily') {
              calculatedAmountUSD = (userData.salaryUSD || 0) * (userData.workedDays || 0);
            } else {
              // Для фіксованої ставки: використовуємо повну кількість робочих днів у місяці
              calculatedAmountUSD = userData.salaryUSD > 0 && userData.workingDays > 0 
                ? (userData.salaryUSD / userData.workingDays) * (userData.workedDays || 0) 
                : 0;
            }
            
            // USD суми не округлюємо - залишаємо точне значення
            // Округлення до 10 застосовується тільки для UAH
            
            // Додаємо нарахування в USD від базової ставки
            monthlyAccruals[monthKey].amountUSD += calculatedAmountUSD;
            monthlyAccruals[monthKey].amountUSDFromSalary += calculatedAmountUSD;
          }
          if (userData.workedDays !== undefined && userData.workedDays !== null) {
            monthlyWorkedDays[monthKey] = userData.workedDays;
          }

          // Збираємо виплати
          if (userData.payments && Array.isArray(userData.payments)) {
            for (const payment of userData.payments) {
              allPayments.push({
                ...payment,
                period: {
                  year: payroll.year,
                  month: payroll.month
                }
              });
            }
          }
        }
      }

      // Перевіряємо користувачів з відсотком
      if (payroll.percentageUsers && Array.isArray(payroll.percentageUsers)) {
        const percentageUserData = payroll.percentageUsers.find((u: any) => {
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

        if (percentageUserData) {
          // Збираємо нарахування по місяцях (для відсотка це calculatedAmount, завжди в USD)
          const monthKey = `${payroll.year}-${payroll.month}`;
          if (percentageUserData.calculatedAmount) {
            if (!monthlyAccruals[monthKey]) {
              monthlyAccruals[monthKey] = { 
                amountUAH: 0, 
                amountUSD: 0, 
                amountUSDFromSalary: 0, 
                amountUSDFromPercentage: 0 
              };
            }
            // Для відсотка завжди USD - це відсоток з продажу
            const percentageAmount = percentageUserData.calculatedAmount || 0;
            monthlyAccruals[monthKey].amountUSD += percentageAmount;
            monthlyAccruals[monthKey].amountUSDFromPercentage += percentageAmount;
          }

          // Збираємо виплати
          if (percentageUserData.payments && Array.isArray(percentageUserData.payments)) {
            for (const payment of percentageUserData.payments) {
              allPayments.push({
                ...payment,
                period: {
                  year: payroll.year,
                  month: payroll.month
                }
              });
            }
          }
        }
      }
    }

    // Сортуємо за датою платежу (від старіших до новіших)
    allPayments.sort((a, b) => {
      const dateA = new Date(a.paymentDate).getTime();
      const dateB = new Date(b.paymentDate).getTime();
      return dateA - dateB;
    });

    // Переконуємося, що paymentDate правильно форматується
    allPayments.forEach((payment: any) => {
      if (payment.paymentDate && typeof payment.paymentDate === 'object') {
        payment.paymentDate = payment.paymentDate.toISOString().split('T')[0];
      } else if (payment.paymentDate) {
        payment.paymentDate = new Date(payment.paymentDate).toISOString().split('T')[0];
      }
    });

    // Обчислюємо загальну суму виплат (розділяємо за фактичною валютою отримання)
    const totalPaymentsUAH = allPayments
      .filter(payment => {
        const pAny = payment as any;
        // Фактична валюта отримання виплати:
        // - Якщо originalCurrency === 'USD' або isAutoDeducted === true, виплата була отримана в грн (знімалася з USD балансу)
        // - Якщо currency === 'UAH' і немає originalCurrency === 'USD', виплата отримана в грн
        if (pAny.originalCurrency === 'USD' || pAny.isAutoDeducted === true) {
          // Виплата була отримана в грн, але знімалася з USD балансу
          return true; // Рахуємо як UAH
        }
        return (pAny.currency || 'UAH') === 'UAH';
      })
      .reduce((sum, payment) => {
        const pAny = payment as any;
        // Якщо виплата була в USD, але знімалася з USD балансу (originalCurrency === 'USD' або isAutoDeducted === true),
        // то фактична сума отримання в грн = amount * exchangeRate
        if (pAny.originalCurrency === 'USD' && pAny.exchangeRate && pAny.exchangeRate > 0) {
          // Виплата була отримана в грн, але знімалася з USD балансу
          return sum + (payment.amount * pAny.exchangeRate);
        } else if (pAny.isAutoDeducted === true && pAny.relatedUahPayment) {
          // Автоматичне списання з USD - фактична сума в грн зберігається в relatedUahPayment
          return sum + (pAny.relatedUahPayment || 0);
        } else if (pAny.isAutoDeducted === true && pAny.exchangeRate && pAny.exchangeRate > 0) {
          // Якщо немає relatedUahPayment, рахуємо через exchangeRate
          return sum + (payment.amount * pAny.exchangeRate);
        }
        // Звичайна виплата в грн
        return sum + (payment.amount || 0);
      }, 0);
    
    const totalPaymentsUSD = allPayments
      .filter(payment => {
        const pAny = payment as any;
        // Фактична валюта отримання виплати в USD:
        // - Якщо currency === 'USD' і немає originalCurrency === 'USD' (не знімалася з USD балансу)
        // - Якщо currency === 'USD' і немає isAutoDeducted === true
        if (pAny.originalCurrency === 'USD' || pAny.isAutoDeducted === true) {
          // Виплата була отримана в грн, але знімалася з USD балансу - не рахуємо як USD
          return false;
        }
        return (pAny.currency || 'UAH') === 'USD';
      })
      .reduce((sum, payment) => sum + (payment.amount || 0), 0);
    
    const totalAmount = totalPaymentsUAH + totalPaymentsUSD; // Для зворотної сумісності
    
    // Обчислюємо загальну суму нарахувань (розділяємо за валютами)
    const totalAccrualsUAH = Object.values(monthlyAccruals)
      .reduce((sum, accrual) => sum + accrual.amountUAH, 0);
    const totalAccrualsUSD = Object.values(monthlyAccruals)
      .reduce((sum, accrual) => sum + accrual.amountUSD, 0);
    const totalAccruals = totalAccrualsUAH + totalAccrualsUSD; // Для зворотної сумісності

    // Розраховуємо кінцевий баланс: Нарахування за рік + Баланс на початок року - Виплати за рік
    const finalBalance = totalAccruals + balanceAtYearStart - totalAmount;

    return NextResponse.json({ 
      payments: allPayments,
      totalAmount,
      totalPaymentsUAH,
      totalPaymentsUSD,
      count: allPayments.length,
      monthlyAccruals,
      totalAccruals,
      totalAccrualsUAH,
      totalAccrualsUSD,
      monthlyWorkedDays,
      balanceAtYearStart,
      finalBalance
    });
  } catch (error: any) {
    console.error('Помилка отримання виплат за рік:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

