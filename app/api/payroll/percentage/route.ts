import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Payroll from '../../models/Payroll';
import User from '../../models/User';
import { verifyToken } from '../../lib/auth';

// Функція для розрахунку receivedAmount з платежів
function calculateReceivedAmount(payments: any[]): number {
  if (!payments || !Array.isArray(payments)) {
    return 0;
  }
  
  return payments.reduce((sum, payment) => {
    const amount = parseFloat(String(payment.amount)) || 0;
    return sum + amount;
  }, 0);
}

// POST - додати працівників з відсотком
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

    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !user.permissions?.tools) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { year, month, users } = body;

    if (!year || !month || !Array.isArray(users)) {
      return NextResponse.json({ error: 'Необхідні поля: year, month, users' }, { status: 400 });
    }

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
    }).lean();

    const previousPayroll: any = previousPayrollRaw;
    
    // Логування для діагностики
    console.log(`Перевірка перенесення балансу для ${previousYear}-${previousMonth}:`);
    console.log('PreviousPayroll знайдено:', !!previousPayroll);
    if (previousPayroll) {
      console.log('Кількість користувачів у previousPayroll:', previousPayroll.percentageUsers?.length || 0);
    }

    // Обробляємо користувачів
    const usersData = await Promise.all(users.map(async (userData: any) => {
      // Пропускаємо спеціальний запис "__no_responsible__"
      if (!userData.userId || userData.userId === '__no_responsible__') {
        return null;
      }
      
      const user = await User.findById(userData.userId);
      if (!user) {
        throw new Error(`Користувач з ID ${userData.userId} не знайдений`);
      }

      // Отримуємо залишок з попереднього місяця
      let previousBalance = 0;
      if (previousPayroll && previousPayroll.percentageUsers && Array.isArray(previousPayroll.percentageUsers)) {
        const previousUserData = previousPayroll.percentageUsers.find((pu: any) => {
          let uId: string;
          let puId: string;
          
          if (!userData.userId) return false;
          if (typeof userData.userId === 'object' && userData.userId !== null && '_id' in userData.userId) {
            uId = (userData.userId as any)._id.toString();
          } else if (userData.userId instanceof mongoose.Types.ObjectId) {
            uId = userData.userId.toString();
          } else {
            uId = String(userData.userId);
          }
          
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
          console.log(`Для користувача ${userData.userId} знайдено попередній баланс: ${previousBalance}`);
        } else {
          console.log(`Для користувача ${userData.userId} не знайдено даних у попередньому місяці`);
        }
      } else {
        console.log(`Немає даних про попередній місяць для користувача ${userData.userId}`);
      }

      // Отримуємо розрахункові дані - якщо передано з фронтенду, використовуємо їх, інакше встановлюємо 0
      const calculatedAmount = userData.calculatedAmount || 0;
      const receivedAmount = userData.receivedAmount || 0;
      const manualPreviousBalance = userData.manualPreviousBalance || 0;
      const totalAmount = calculatedAmount + previousBalance + manualPreviousBalance;
      const balance = totalAmount - receivedAmount;
      
      console.log(`Розрахунок балансу для користувача ${userData.userId}:`);
      console.log(`  Calculated: ${calculatedAmount}, Previous: ${previousBalance}, Manual: ${manualPreviousBalance}`);
      console.log(`  Received: ${receivedAmount}, Total: ${totalAmount}, Balance: ${balance}`);

      return {
        userId: user._id,
        userName: user.name || `User_${user._id}`, // Забезпечуємо userName
        calculatedAmount: calculatedAmount,
        receivedAmount: receivedAmount,
        balance: balance,
        payments: userData.payments || [],
        isActive: userData.isActive !== undefined ? userData.isActive : true,
        ordersCount: userData.ordersCount || 0,
        percent1Amount: userData.percent1Amount || 0,
        percent2Amount: userData.percent2Amount || 0,
        extra: userData.extra || 0,
        manualPreviousBalance: manualPreviousBalance
      };
    }));

    // Фільтруємо null значення (від "__no_responsible__")
    const validUsersData = usersData.filter((userData: any) => userData !== null);

    // Перевіряємо чи існує відомість за цей місяць
    const existingPayroll = await Payroll.findOne({ year, month });

    if (existingPayroll) {
      // Оновлюємо існуючих та додаємо нових користувачів
      const existingUserIds = (existingPayroll.percentageUsers || []).map((u: any) => {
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
      
      // Оновлюємо існуючих користувачів
      validUsersData.forEach((updatedUser: any) => {
        const updatedUserIdStr = typeof updatedUser.userId === 'string' 
          ? updatedUser.userId 
          : updatedUser.userId.toString();
        const normalizedUpdatedUserId = updatedUserIdStr.trim();
        
        const existingUserIndex = existingPayroll.percentageUsers.findIndex((u: any) => {
          let uId: string;
          if (!u.userId) return false;
          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else if (u.userId instanceof mongoose.Types.ObjectId) {
            uId = u.userId.toString();
          } else {
            uId = String(u.userId);
          }
          return uId.trim() === normalizedUpdatedUserId;
        });
        
        if (existingUserIndex !== -1) {
          // Оновлюємо існуючого користувача, зберігаючи payments, receivedAmount та manualPreviousBalance
          const existingUser = existingPayroll.percentageUsers[existingUserIndex];
          
          // Зберігаємо manualPreviousBalance з існуючого, якщо воно не передане
          // Якщо updatedUser.manualPreviousBalance === undefined, це означає, що воно не передане
          // і ми повинні зберегти існуюче значення
          const preserveManualBalance = existingUser.manualPreviousBalance !== undefined && existingUser.manualPreviousBalance !== null
            ? parseFloat(String(existingUser.manualPreviousBalance)) || 0
            : 0;
          
          // Якщо manualPreviousBalance явно передане (не undefined), використовуємо його
          // Інакше зберігаємо існуюче значення
          const finalManualBalance = updatedUser.manualPreviousBalance !== undefined
            ? (parseFloat(String(updatedUser.manualPreviousBalance)) || 0)
            : preserveManualBalance;
          
          // Отримуємо залишок з попереднього місяця для перерахунку балансу
          let previousBalance = 0;
          if (previousPayroll && previousPayroll.percentageUsers && Array.isArray(previousPayroll.percentageUsers)) {
            const normalizedUpdatedUserId = typeof updatedUser.userId === 'string' 
              ? updatedUser.userId.trim()
              : updatedUser.userId.toString().trim();
            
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
              return puId.trim() === normalizedUpdatedUserId;
            });
            
            if (previousUserData) {
              previousBalance = parseFloat(String(previousUserData.balance)) || 0;
            }
          }
          
          // Перераховуємо баланс з урахуванням всіх компонентів
          const calculatedAmount = parseFloat(String(updatedUser.calculatedAmount)) || 0;
          
          // Розраховуємо receivedAmount з платежів, а не з вхідних даних
          const paymentsForCalculation = (updatedUser.payments && Array.isArray(updatedUser.payments) && updatedUser.payments.length > 0) 
            ? updatedUser.payments 
            : existingUser.payments;
          
          const receivedAmount = calculateReceivedAmount(paymentsForCalculation);
          
          const totalAmount = calculatedAmount + previousBalance + finalManualBalance;
          const newBalance = totalAmount - receivedAmount;
          
          existingPayroll.percentageUsers[existingUserIndex] = {
            ...updatedUser,
            // ВАЖЛИВО: Завжди оновлюємо calculatedAmount та інші поля з earnings
            calculatedAmount: calculatedAmount,
            ordersCount: updatedUser.ordersCount !== undefined ? updatedUser.ordersCount : (existingUser.ordersCount || 0),
            percent1Amount: updatedUser.percent1Amount !== undefined ? updatedUser.percent1Amount : (existingUser.percent1Amount || 0),
            percent2Amount: updatedUser.percent2Amount !== undefined ? updatedUser.percent2Amount : (existingUser.percent2Amount || 0),
            extra: updatedUser.extra !== undefined ? updatedUser.extra : (existingUser.extra || 0),
            // ЗАХИСТ ВИПЛАТ: Завжди зберігаємо payments з існуючого, навіть якщо вони передані в оновленні
            // Тільки якщо updatedUser.payments існує і не порожній, використовуємо його, інакше зберігаємо існуючий
            payments: paymentsForCalculation,
            // Оновлюємо receivedAmount на основі платежів
            receivedAmount: receivedAmount,
            // Оновлюємо баланс
            balance: newBalance,
            // Зберігаємо manualPreviousBalance
            manualPreviousBalance: finalManualBalance
          };
        }
      });
      
      // Фільтруємо тільки нових користувачів
      const newUsers = validUsersData.filter((newUser: any) => {
        const newUserIdStr = typeof newUser.userId === 'string' ? newUser.userId : newUser.userId.toString();
        const normalizedNewUserId = newUserIdStr.trim();
        return !existingUserIds.includes(normalizedNewUserId);
      });
      
      // Додаємо тільки нових користувачів до існуючих
      if (newUsers.length > 0) {
        if (!existingPayroll.percentageUsers) {
          existingPayroll.percentageUsers = [];
        }
        existingPayroll.percentageUsers.push(...newUsers);
      }
      
      // Видаляємо працівників, яких немає в новому списку (якщо у них немає виплат або manualPreviousBalance)
      const newUserIds = usersData.map((u: any) => {
        const uId = typeof u.userId === 'string' ? u.userId : u.userId.toString();
        return uId.trim();
      });
      
      existingPayroll.percentageUsers = existingPayroll.percentageUsers.filter((u: any) => {
        let uId: string;
        if (!u.userId) return false;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        } else {
          uId = String(u.userId);
        }
        const normalizedUId = uId.trim();
        
        // Зберігаємо, якщо є в новому списку
        if (newUserIds.includes(normalizedUId)) {
          return true;
        }
        
        // Зберігаємо, якщо є виплати, manualPreviousBalance або receivedAmount
        const hasPayments = u.payments && Array.isArray(u.payments) && u.payments.length > 0;
        const hasManualBalance = (u.manualPreviousBalance || 0) > 0;
        const hasReceivedAmount = (u.receivedAmount || 0) > 0;
        
        return hasPayments || hasManualBalance || hasReceivedAmount;
      });
      
      // Зберігаємо зміни, якщо були оновлення, додані нові користувачі або видалені
      const hasChanges = newUsers.length > 0 || 
        validUsersData.some((u: any) => {
          const uId = typeof u.userId === 'string' ? u.userId : u.userId.toString();
          return existingUserIds.includes(uId.trim());
        });
      
      if (hasChanges) {
        existingPayroll.updatedAt = new Date();
        existingPayroll.markModified('percentageUsers');
        await existingPayroll.save();
      }
      
      return NextResponse.json({ payroll: existingPayroll }, { status: 200 });
    } else {
      // Створюємо нову відомість
      const newPayroll = new Payroll({
        year,
        month,
        users: [],
        percentageUsers: validUsersData
      });
      await newPayroll.save();
      return NextResponse.json({ payroll: newPayroll }, { status: 201 });
    }
  } catch (error: any) {
    console.error('Помилка додавання працівників з відсотком:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка додавання працівників з відсотком' },
      { status: 500 }
    );
  }
}

// DELETE - видалити працівника з відсотком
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

    if (!year || !month || !userId) {
      return NextResponse.json({ 
        error: 'Необхідні параметри: year, month, userId' 
      }, { status: 400 });
    }

    const mongoose = await import('mongoose');
    const userIdObjectId = new mongoose.Types.ObjectId(userId);

    const payroll = await Payroll.findOne({ year: parseInt(year), month: parseInt(month) });
    if (!payroll) {
      return NextResponse.json({ error: 'Відомість не знайдена' }, { status: 404 });
    }

    if (!payroll.percentageUsers || payroll.percentageUsers.length === 0) {
      return NextResponse.json({ error: 'Працівник не знайдений' }, { status: 404 });
    }

    // Видаляємо працівника
    payroll.percentageUsers = payroll.percentageUsers.filter((u: any) => {
      let uId: string;
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId !== userId;
    });

    payroll.updatedAt = new Date();
    payroll.markModified('percentageUsers');
    await payroll.save();

    return NextResponse.json({ payroll });
  } catch (error: any) {
    console.error('Помилка видалення працівника з відсотком:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка видалення працівника з відсотком' },
      { status: 500 }
    );
  }
}
