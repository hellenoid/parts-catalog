import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import Payroll from '../../../models/Payroll';
import User from '../../../models/User';
import { verifyToken } from '../../../lib/auth';
import CurrencyRate from '../../../models/CurrencyRate';

/** Legacy records may miss userName; mongoose validate fails on save otherwise */
async function ensurePercentageUsersHaveUserNames(payroll: any) {
  if (!payroll?.percentageUsers || !Array.isArray(payroll.percentageUsers)) {
    return;
  }

  const mongoose = await import('mongoose');

  for (const pu of payroll.percentageUsers) {
    if (pu.userName && String(pu.userName).trim()) {
      continue;
    }

    let uId = '';
    if (!pu.userId) {
      pu.userName = 'Unknown';
      continue;
    }
    if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
      uId = (pu.userId as any)._id.toString();
      if ((pu.userId as any).name) {
        pu.userName = String((pu.userId as any).name);
        continue;
      }
    } else if (pu.userId instanceof mongoose.Types.ObjectId) {
      uId = pu.userId.toString();
    } else {
      uId = String(pu.userId);
    }

    try {
      const userDoc = await User.findById(uId).select('name');
      pu.userName = userDoc?.name || `User_${uId}`;
    } catch {
      pu.userName = `User_${uId || 'Unknown'}`;
    }
  }
}

// POST - додати запис про отримання коштів для працівника з відсотком
export async function POST(request: NextRequest) {
  try {
    console.log('🚀 POST /api/payroll/percentage/payment called');
    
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

    // Для працівників з відсотком валюта за замовчуванням USD
    const finalCurrency = currency || 'USD';

    // Визначаємо period за датою платежу
    const paymentDateObj = new Date(paymentDate);
    const paymentYear = paymentDateObj.getFullYear();
    const paymentMonth = paymentDateObj.getMonth() + 1;

    const userIdStr = typeof userId === 'string' ? userId : String(userId);
    const normalizedUserId = userIdStr.trim();

    const mongoose = await import('mongoose');

    // Шукаємо відомість за місяць, який відповідає даті платежу
    const payroll = await Payroll.findOne({ year: paymentYear, month: paymentMonth });
    if (!payroll) {
      return NextResponse.json({ 
        error: `Зарплатна відомість за ${paymentMonth}/${paymentYear} не знайдена. Створіть відомість за цей місяць спочатку.` 
      }, { status: 404 });
    }

    // Масив percentageUsers може бути порожнім - ми створимо працівника динамічно, якщо потрібно

    // Перевіряємо, чи існує масив percentageUsers
    if (!payroll.percentageUsers) {
      payroll.percentageUsers = [];
    }

    // Знаходимо користувача
    let userIndex = payroll.percentageUsers.findIndex((u: any) => {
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
      // Якщо працівника немає у відомості, створюємо для нього запис
      // Це дозволяє додавати виплати працівникам з відсотками навіть якщо вони не мали продажів за цей місяць
      console.log(`Працівник ${normalizedUserId} не знайдений у відомості за ${paymentMonth}/${paymentYear}, створюємо новий запис`);

      // Отримуємо дані користувача для userName
      const userDoc = await User.findById(normalizedUserId);
      const userName = userDoc?.name || `User_${normalizedUserId}`;

      const newUserPayroll: any = {
        userId: new mongoose.Types.ObjectId(normalizedUserId),
        userName: userName, // ВАЖЛИВО: userName обов'язкове поле
        calculatedAmount: 0,
        receivedAmount: 0,
        balance: 0,
        payments: [],
        sales: [],
        previousBalance: 0,
        manualPreviousBalance: 0
      };

      payroll.percentageUsers.push(newUserPayroll);
      userIndex = payroll.percentageUsers.length - 1;

      console.log(`Створено новий запис для працівника ${normalizedUserId} (${userName}) у відомості`);
    }

    const userPayroll = payroll.percentageUsers[userIndex];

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
          return rate.buyRate;
        }
        
        // Якщо не знайдено, шукаємо найближчий попередній курс
        rate = await CurrencyRate.findOne({
          date: { $lte: endOfDay },
          currency: 'USD'
        }).sort({ date: -1 });
        
        return rate ? rate.buyRate : null;
      } catch (error) {
        console.error('Помилка отримання курсу USD:', error);
        return null;
      }
    };

    // Розраховуємо поточний USD баланс для працівника з відсотком
    const previousMonth = paymentMonth - 1;
    const previousYear = previousMonth === 0 ? paymentYear - 1 : paymentYear;
    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    }).lean();
    
    let previousBalance = 0;
    if (previousPayroll && previousPayroll.percentageUsers) {
      const previousUserData = previousPayroll.percentageUsers.find((pu: any) => {
        let puId: string;
        if (!pu.userId) return false;
        if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
          puId = (pu.userId as any)._id.toString();
        } else if (pu.userId instanceof mongoose.Types.ObjectId) {
          puId = pu.userId.toString();
        } else {
          puId = String(pu.userId);
        }
        return puId.trim() === normalizedUserId;
      });
      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
      }
    }
    
    const manualPreviousBalance = userPayroll.manualPreviousBalance || 0;
    const totalCalculated = (userPayroll.calculatedAmount || 0) + previousBalance + manualPreviousBalance;
    const currentUSDBalance = totalCalculated - (userPayroll.receivedAmount || 0);

    // Для працівників з відсотком: якщо originalCurrency === 'USD', то виплата була в грн
    // Конвертуємо в USD за курсом для віднімання з балансу
    let amountToAdd = paymentAmount;
    
    if (originalCurrency === 'USD' && finalCurrency === 'USD') {
      // Виплата була в грн, але вже конвертована в USD на фронтенді
      // Використовуємо конвертовану суму для віднімання з балансу
      amountToAdd = paymentAmount;
    } else if (finalCurrency === 'UAH') {
      // Якщо виплата в UAH без конвертації, не додаємо до receivedAmount
      amountToAdd = 0;
    }

    // Додаємо запис про отримання коштів
    const paymentRecord: any = {
      amount: paymentAmount,
      paymentDate: paymentDateObj,
      currency: finalCurrency,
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
      paymentRecord.originalCurrency = originalCurrency;
      
      // Зберігаємо курс обміну
      if (exchangeRate) {
        paymentRecord.exchangeRate = parseFloat(exchangeRate);
      } else {
        const rateFromAPI = await getUSDBuyRate(paymentDateObj);
        if (rateFromAPI) {
          paymentRecord.exchangeRate = rateFromAPI;
        }
      }
      
      console.log('Виплата для працівника з відсотком: отримано у грн, зберігаємо курс:', {
        date: paymentDateObj.toISOString().split('T')[0],
        amount: paymentAmount,
        currency: finalCurrency,
        originalCurrency: originalCurrency,
        exchangeRate: paymentRecord.exchangeRate
      });
    } else {
      // Пряма виплата в USD - НЕ зберігаємо курс обміну
      console.log('Пряма виплата в USD для працівника з відсотком - курс не зберігається:', {
        date: paymentDateObj.toISOString().split('T')[0],
        amount: paymentAmount,
        originalCurrency: originalCurrency || 'не вказано'
      });
    }

    if (comment) {
      paymentRecord.comment = comment;
    }

    userPayroll.payments.push(paymentRecord);
    
    // Зберігаємо посилання на щойно створений платіж для повернення
    const newPayment = userPayroll.payments[userPayroll.payments.length - 1];
    
    console.log('✅ Set newPayment from percentage API:', {
      paymentId: newPayment._id,
      amount: newPayment.amount,
      currency: newPayment.currency,
      paymentDate: newPayment.paymentDate,
      totalPayments: userPayroll.payments.length
    });
    
    // Додаємо до receivedAmount (в USD для працівників з відсотком)
    userPayroll.receivedAmount = (userPayroll.receivedAmount || 0) + amountToAdd;

    // Перераховуємо баланс (в USD для працівників з відсотком)
    // previousBalance + manualPreviousBalance + calculatedAmount - receivedAmount
    const totalAmount = (userPayroll.calculatedAmount || 0) + previousBalance + manualPreviousBalance;
    userPayroll.balance = totalAmount - userPayroll.receivedAmount;

    payroll.updatedAt = new Date();
    await ensurePercentageUsersHaveUserNames(payroll);
    payroll.markModified('percentageUsers');
    await payroll.save();

    // Повертаємо очищений об'єкт без циклічних посилань та новий платіж
    const payrollObject = payroll.toObject();
    
    // Конвертуємо ObjectId в рядок для правильної серіалізації
    const paymentForResponse = newPayment && newPayment._id ? {
      ...newPayment,
      _id: newPayment._id.toString()
    } : null;
    
    console.log('📤 Returning response from percentage API:', {
      hasPayroll: !!payrollObject,
      hasNewPayment: !!paymentForResponse,
      newPaymentId: paymentForResponse?._id,
      newPaymentData: paymentForResponse
    });
    
    return NextResponse.json({ 
      payroll: payrollObject,
      payment: paymentForResponse 
    });
  } catch (error: any) {
    console.error('Помилка додавання виплати для працівника з відсотком:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка додавання виплати' },
      { status: 500 }
    );
  }
}

// DELETE - видалити запис про отримання коштів для працівника з відсотком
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

    const mongoose = await import('mongoose');
    const userIdObjectId = new mongoose.Types.ObjectId(userId);

    const payroll = await Payroll.findOne({ year: parseInt(year), month: parseInt(month) });
    if (!payroll) {
      return NextResponse.json({ error: 'Відомість не знайдена' }, { status: 404 });
    }

    // Перевіряємо, чи існує масив percentageUsers
    if (!payroll.percentageUsers) {
      payroll.percentageUsers = [];
    }

    let userIndex = payroll.percentageUsers.findIndex((u: any) => {
      let uId: string;
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId === userId;
    });

    if (userIndex === -1) {
      return NextResponse.json({ error: 'Працівник не знайдений' }, { status: 404 });
    }

    const userPayroll = payroll.percentageUsers[userIndex];
    const paymentIndex = userPayroll.payments.findIndex((p: any) => {
      const pId = typeof p._id === 'object' && p._id !== null && '_id' in p._id
        ? (p._id as any)._id.toString()
        : String(p._id || '');
      return pId === paymentId;
    });

    if (paymentIndex === -1) {
      return NextResponse.json({ error: 'Запис про виплату не знайдено' }, { status: 404 });
    }

    const payment = userPayroll.payments[paymentIndex];
    
    // Віднімаємо суму від receivedAmount
    // Для працівників з відсотком всі виплати враховуються в USD
    const finalCurrency = payment.currency || 'USD';
    let amountToSubtract = payment.amount;
    
    // Якщо виплата була в UAH, конвертуємо назад в USD за курсом (якщо вказано)
    if (finalCurrency === 'UAH' && payment.exchangeRate && payment.exchangeRate > 0) {
      amountToSubtract = payment.amount / payment.exchangeRate;
    }
    
    // Віднімаємо від receivedAmount (в USD для працівників з відсотком)
    userPayroll.receivedAmount = Math.max(0, (userPayroll.receivedAmount || 0) - amountToSubtract);

    // Видаляємо запис
    userPayroll.payments.splice(paymentIndex, 1);

    // Отримуємо залишок з попереднього місяця
    let previousMonth = parseInt(month) - 1;
    let previousYear = parseInt(year);
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = parseInt(year) - 1;
    }

    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    }).lean();

    let previousBalance = 0;
    if (previousPayroll && previousPayroll.percentageUsers) {
      const previousUserData = previousPayroll.percentageUsers.find((pu: any) => {
        let puId: string;
        if (!pu.userId) return false;
        if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
          puId = (pu.userId as any)._id.toString();
        } else if (pu.userId instanceof mongoose.Types.ObjectId) {
          puId = pu.userId.toString();
        } else {
          puId = String(pu.userId);
        }
        return puId === userId;
      });
      
      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
      }
    }

    // Перераховуємо баланс
    const manualPreviousBalance = userPayroll.manualPreviousBalance || 0;
    const totalAmount = (userPayroll.calculatedAmount || 0) + previousBalance + manualPreviousBalance;
    userPayroll.balance = totalAmount - userPayroll.receivedAmount;

    payroll.updatedAt = new Date();
    await ensurePercentageUsersHaveUserNames(payroll);
    payroll.markModified('percentageUsers');
    await payroll.save();

    // Повертаємо очищений об'єкт без циклічних посилань
    const payrollObject = payroll.toObject();
    return NextResponse.json({ payroll: payrollObject });
  } catch (error: any) {
    console.error('Помилка видалення виплати для працівника з відсотком:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка видалення виплати' },
      { status: 500 }
    );
  }
}

// PUT - оновити запис про отримання коштів для працівника з відсотком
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

    const userIdStr = typeof userId === 'string' ? userId : String(userId);
    const normalizedUserId = userIdStr.trim();

    const mongoose = await import('mongoose');

    // Шукаємо відомість за місяць, який відповідає даті платежу
    const payroll = await Payroll.findOne({ year: paymentYear, month: paymentMonth });
    if (!payroll) {
      return NextResponse.json({ 
        error: `Зарплатна відомість за ${paymentMonth}/${paymentYear} не знайдена` 
      }, { status: 404 });
    }

    // Перевіряємо, чи існує масив percentageUsers
    if (!payroll.percentageUsers) {
      payroll.percentageUsers = [];
    }

    // Знаходимо користувача
    let userIndex = payroll.percentageUsers.findIndex((u: any) => {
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
      return NextResponse.json({ error: 'Працівник не знайдений у відомості' }, { status: 404 });
    }

    const userPayroll = payroll.percentageUsers[userIndex];
    const paymentIndex = userPayroll.payments.findIndex((p: any) => {
      const pId = typeof p._id === 'object' && p._id !== null && '_id' in p._id
        ? (p._id as any)._id.toString()
        : String(p._id || '');
      return pId === paymentId;
    });

    if (paymentIndex === -1) {
      return NextResponse.json({ error: 'Запис про виплату не знайдено' }, { status: 404 });
    }

    // Зберігаємо старі значення для перерахунку балансу
    const oldPayment = userPayroll.payments[paymentIndex];
    const oldAmount = oldPayment.amount;
    const oldCurrency = oldPayment.currency || 'USD';
    const oldOriginalCurrency = (oldPayment as any).originalCurrency;

    // Віднімаємо стару суму від receivedAmount
    // Для працівників з відсотком всі виплати враховуються в USD
    let amountToSubtract = oldAmount;
    
    // Якщо стара виплата була в UAH, конвертуємо назад в USD за курсом
    if (oldCurrency === 'UAH' && (oldPayment as any).exchangeRate && (oldPayment as any).exchangeRate > 0) {
      amountToSubtract = oldAmount / (oldPayment as any).exchangeRate;
    }
    
    userPayroll.receivedAmount = Math.max(0, (userPayroll.receivedAmount || 0) - amountToSubtract);

    // Оновлюємо запис виплати — збираємо простий об'єкт без spread Mongoose-документа (уникаємо "Maximum call stack size exceeded")
    const finalCurrency = currency || 'USD';
    const paymentAmount = parseFloat(amount);

    const updatedPayment: Record<string, unknown> = {
      _id: oldPayment._id,
      amount: paymentAmount,
      paymentDate: paymentDateObj,
      currency: finalCurrency,
      period: { 
        year: paymentYear, 
        month: paymentMonth
      },
      createdAt: (oldPayment as any).createdAt ?? new Date(),
      updatedAt: new Date()
    };
    if (originalCurrency != null) updatedPayment.originalCurrency = originalCurrency;
    else if ((oldPayment as any).originalCurrency != null) updatedPayment.originalCurrency = (oldPayment as any).originalCurrency;
    if (exchangeRate != null) updatedPayment.exchangeRate = parseFloat(exchangeRate);
    else if ((oldPayment as any).exchangeRate != null) updatedPayment.exchangeRate = (oldPayment as any).exchangeRate;
    if (comment !== undefined) updatedPayment.comment = comment;
    else if ((oldPayment as any).comment != null) updatedPayment.comment = (oldPayment as any).comment;
    if ((oldPayment as any).isAutoDeducted != null) updatedPayment.isAutoDeducted = (oldPayment as any).isAutoDeducted;
    if ((oldPayment as any).relatedUahPayment != null) updatedPayment.relatedUahPayment = (oldPayment as any).relatedUahPayment;

    userPayroll.payments[paymentIndex] = updatedPayment as any;

    // Додаємо нову суму до receivedAmount
    // Для працівників з відсотком всі виплати в USD додаються до receivedAmount
    let amountToAdd = paymentAmount;
    
    if (originalCurrency === 'USD' && finalCurrency === 'USD') {
      // Виплата була в грн, але вже конвертована в USD на фронтенді
      // Використовуємо конвертовану суму для віднімання з балансу
      amountToAdd = paymentAmount;
    } else if (finalCurrency === 'UAH') {
      // Якщо виплата в UAH без конвертації, не додаємо до receivedAmount
      amountToAdd = 0;
    }
    
    userPayroll.receivedAmount = (userPayroll.receivedAmount || 0) + amountToAdd;

    // Перераховуємо баланс (в USD для працівників з відсотком)
    let previousMonth = paymentMonth - 1;
    let previousYear = paymentYear;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = paymentYear - 1;
    }

    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    }).lean();

    let previousBalance = 0;
    if (previousPayroll && previousPayroll.percentageUsers) {
      const previousUserData = previousPayroll.percentageUsers.find((pu: any) => {
        let puId: string;
        if (!pu.userId) return false;
        if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
          puId = (pu.userId as any)._id.toString();
        } else if (pu.userId instanceof mongoose.Types.ObjectId) {
          puId = pu.userId.toString();
        } else {
          puId = String(pu.userId);
        }
        return puId.trim() === normalizedUserId;
      });
      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
      }
    }
    
    const manualPreviousBalance = userPayroll.manualPreviousBalance || 0;
    const totalAmount = (userPayroll.calculatedAmount || 0) + previousBalance + manualPreviousBalance;
    userPayroll.balance = totalAmount - userPayroll.receivedAmount;

    payroll.updatedAt = new Date();
    await ensurePercentageUsersHaveUserNames(payroll);
    payroll.markModified('percentageUsers');
    await payroll.save();

    // Видаляємо складний цикл перерахунку наступних місяців - він може спричиняти рекурсію
    // Баланси перераховуються при наступних операціях

    // Повертаємо очищений об'єкт без циклічних посилань
    const payrollObject = payroll.toObject();
    return NextResponse.json({ payroll: payrollObject });
  } catch (error: any) {
    console.error('Помилка оновлення запису про отримання коштів для працівника з відсотком:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}
