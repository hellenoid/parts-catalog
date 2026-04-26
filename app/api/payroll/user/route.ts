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
      const payroll: any = await Payroll.findOne({
        year: parseInt(year),
        month: parseInt(month)
      }).lean();

      if (!payroll) {
        return NextResponse.json({
          payroll: null,
          userPayroll: null
        });
      }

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

      // Нормалізуємо salaryType
      let normalizedSalaryType = 'fixed';
      if (userPayroll.salaryType) {
        const salaryTypeStr = String(userPayroll.salaryType).trim().toLowerCase();
        if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
          normalizedSalaryType = salaryTypeStr;
        }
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
        console.log('=== ДІАГНОСТИКА API USER PAYROLL ===');
        console.log('Кількість платежів:', userPayroll.payments.length);
        console.log('Повний список платежів:');
        userPayroll.payments.forEach((payment: any, index: number) => {
          console.log(`Платіж ${index + 1}:`, {
            amount: payment.amount,
            currency: payment.currency,
            originalCurrency: payment.originalCurrency,
            exchangeRate: payment.exchangeRate,
            paymentDate: payment.paymentDate
          });
        });
        console.log('=====================================');
        
        receivedAmountUSD = userPayroll.payments.reduce((sum: number, payment: any) => {
          console.log(`Платіж для receivedAmountUSD: amount=${payment.amount}, currency=${payment.currency}, originalCurrency=${payment.originalCurrency}, exchangeRate=${payment.exchangeRate}, relatedUahPayment=${payment.relatedUahPayment}, isAutoDeducted=${payment.isAutoDeducted}`);
          console.log(`  -> Перевіряємо умови:`);
          console.log(`     payment.originalCurrency === 'USD': ${payment.originalCurrency === 'USD'}`);
          console.log(`     payment.isAutoDeducted: ${payment.isAutoDeducted}`);
          console.log(`     payment.exchangeRate: ${payment.exchangeRate}`);
          console.log(`     payment.currency === 'UAH': ${payment.currency === 'UAH'}`);
          console.log(`     payment.currency === 'USD': ${payment.currency === 'USD'}`);
          
          if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
            const originalAmount = payment.amount / payment.exchangeRate;
            const uahAmount = payment.relatedUahPayment || payment.amount; // Використовуємо relatedUahPayment якщо є
            receivedUAHFromUSDPayments += uahAmount; // Додаємо UAH суму конвертованих платежів з USD
            console.log(`  -> СПРАЦЮВАЛА умова originalCurrency === 'USD' && exchangeRate`);
            console.log(`  -> Конвертований платіж (originalCurrency): ${uahAmount} UAH = ${originalAmount} USD, додаємо до receivedUAHFromUSDPayments: ${receivedUAHFromUSDPayments}`);
            console.log(`  -> Додаємо до receivedAmountUSD: ${originalAmount}, поточна сума: ${sum + originalAmount}`);
            return sum + originalAmount;
          } else if (payment.isAutoDeducted && payment.exchangeRate && payment.currency === 'USD') {
            // Це автоматично списаний платіж з USD, payment.amount вже є оригінальною сумою в USD
            const originalAmount = payment.amount; // Не конвертуємо, бо payment.amount вже в USD
            const uahAmount = payment.relatedUahPayment || payment.amount; // Використовуємо relatedUahPayment якщо є
            receivedUAHFromUSDPayments += uahAmount; // Додаємо UAH суму конвертованих платежів з USD
            console.log(`  -> СПРАЦЮВАЛА умова isAutoDeducted && exchangeRate && currency === 'USD'`);
            console.log(`  -> Автоматично списаний платіж: ${uahAmount} UAH = ${originalAmount} USD, додаємо до receivedUAHFromUSDPayments: ${receivedUAHFromUSDPayments}`);
            console.log(`  -> Додаємо до receivedAmountUSD: ${originalAmount}, поточна сума: ${sum + originalAmount}`);
            return sum + originalAmount;
          } else if (payment.currency === 'UAH') {
            receivedUAHFromUAHPayments += payment.amount; // Додаємо UAH суму платежів в UAH
            console.log(`  -> СПРАЦЮВАЛА умова currency === 'UAH'`);
            console.log(`  -> Платіж в UAH: ${payment.amount} UAH, додаємо до receivedUAHFromUAHPayments: ${receivedUAHFromUAHPayments}`);
            console.log(`  -> Не додаємо до receivedAmountUSD (це UAH платіж)`);
            return sum;
          } else if (payment.currency === 'USD' && payment.exchangeRate) {
            // Це також конвертований платіж, але originalCurrency не встановлено
            const originalAmount = payment.amount / payment.exchangeRate;
            const uahAmount = payment.relatedUahPayment || payment.amount; // Використовуємо relatedUahPayment якщо є
            receivedUAHFromUSDPayments += uahAmount; // Додаємо UAH суму конвертованих платежів з USD
            console.log(`  -> СПРАЦЮВАЛА умова currency === 'USD' && exchangeRate`);
            console.log(`  -> Конвертований платіж (currency+exchangeRate, originalCurrency undefined): ${uahAmount} UAH = ${originalAmount} USD, додаємо до receivedUAHFromUSDPayments: ${receivedUAHFromUSDPayments}`);
            console.log(`  -> Додаємо до receivedAmountUSD: ${originalAmount}, поточна сума: ${sum + originalAmount}`);
            return sum + originalAmount;
          } else if (payment.currency === 'USD') {
            console.log(`  -> СПРАЦЮВАЛА умова currency === 'USD' (без exchangeRate)`);
            console.log(`  -> Звичайний USD платіж: ${payment.amount} USD`);
            console.log(`  -> Додаємо до receivedAmountUSD: ${payment.amount}, поточна сума: ${sum + payment.amount}`);
            return sum + payment.amount;
          } else {
            console.log(`  -> НЕ СПРАЦЮВАЛА жодна умова, пропускаємо платіж`);
            return sum;
          }
        }, 0);
        
        console.log('Підсумки API:');
        console.log('receivedAmountUSD:', receivedAmountUSD);
        console.log('receivedUAHFromUAHPayments:', receivedUAHFromUAHPayments);
        console.log('receivedUAHFromUSDPayments:', receivedUAHFromUSDPayments);
        console.log('=====================================');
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
          receivedConvertedUAH: Math.round(receivedUAHFromUSDPayments) // Округлюємо до цілих чисел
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

    // Нормалізуємо salaryType
    let normalizedSalaryType = 'fixed';
    if (userPayroll.salaryType) {
      const salaryTypeStr = String(userPayroll.salaryType).trim().toLowerCase();
      if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
        normalizedSalaryType = salaryTypeStr;
      }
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
        receivedConvertedUAH: Math.round(receivedUAHFromUSDPayments) // Округлюємо до цілих чисел
      }
    });
  } catch (error: any) {
    console.error('Помилка отримання зарплатної інформації:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

