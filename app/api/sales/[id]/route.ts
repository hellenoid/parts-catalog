import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Sale from '../../models/Sale';
import Part from '../../models/Part';
import { verifyToken } from '../../lib/auth';
import { syncPayrollForSaleDates } from '@/lib/payroll-sync';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Перевірка автентифікації
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Необхідна автентифікація' }, { status: 401 });
    }

    const payload = await verifyToken(token);
    if (!payload) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    const userPermissions = payload.permissions as any;
    if (!userPermissions?.sales && !userPermissions?.salesView) {
      return NextResponse.json({ error: 'Недостатньо прав доступу' }, { status: 403 });
    }

    await connect();
    
    // MongoDB не зберігає поля зі значенням null для Number типів за замовчуванням
    // Тому використовуємо lean() і перевіряємо, чи поля існують в документі
    const sale = await Sale.findById(id).lean();
    
    if (!sale) {
      return NextResponse.json({ error: 'Продаж не знайдено' }, { status: 404 });
    }
    
    // Нормалізуємо invoiceIds до рядків
    if (sale.invoiceIds && Array.isArray(sale.invoiceIds)) {
      (sale as any).invoiceIds = sale.invoiceIds.map((id: any) => {
        // Якщо це ObjectId, конвертуємо в рядок
        if (id && typeof id === 'object' && id.toString) {
          return id.toString();
        }
        // Якщо це вже рядок, повертаємо як є
        return String(id);
      });
    }
    
    return NextResponse.json({ sale });
  } catch (error: any) {
    console.error('Помилка при отриманні продажу:', error);

    // Обробка SSL/TLS помилок MongoDB
    if (error.message?.includes('SSL') || error.message?.includes('ssl') || error.message?.includes('TLS') || error.message?.includes('tls')) {
      return NextResponse.json(
        { error: 'Помилка з\'єднання з базою даних (SSL/TLS). Спробуйте оновити сторінку.' },
        { status: 500 }
      );
    }

    // Обробка помилок з'єднань
    if (error.message?.includes('connection') || error.message?.includes('Connection') || error.name === 'MongooseServerSelectionError') {
      return NextResponse.json(
        { error: 'Перевищено ліміт з\'єднань з базою даних. Зачекайте кілька секунд і оновіть сторінку.' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'Помилка при отриманні продажу: ' + (error.message || 'Невідома помилка') },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Перевірка автентифікації
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Необхідна автентифікація' }, { status: 401 });
    }

    const payload = await verifyToken(token);
    if (!payload) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    const userPermissions = payload.permissions as any;
    if (!userPermissions?.sales && !userPermissions?.salesEdit) {
      return NextResponse.json({ error: 'Недостатньо прав доступу для редагування продажів' }, { status: 403 });
    }

    let body;
    try {
      body = await request.json();
    } catch (parseError) {
      console.error('Failed to parse request body:', parseError);
      return NextResponse.json(
        { error: 'Невалідний JSON в тілі запиту' },
        { status: 400 }
      );
    }
    
    const {
      carId,
      invoiceIds,
      saleItems,
      deliveryMethod,
      responsibleUserId,
      websiteSalesSplit,
      websiteOrderNumber,
      customerName,
      customerPhone,
      customerEmail,
      saleDate,
      amount,
      currency,
      amountInUSD,
      status,
      paymentMethod,
      paymentInfo,
      notes,
      declaredValue,
      usdRate
    } = body;

    await connect();

    // Перевіряємо, чи існує замовлення
    const existingSale = await Sale.findById(id).lean();
    if (!existingSale) {
      return NextResponse.json({ error: 'Продаж не знайдено' }, { status: 404 });
    }

    // Валідація валюти, якщо вказана
    if (currency) {
      const validCurrencies = ['USD', 'EUR', 'UAH'];
      if (!validCurrencies.includes(currency)) {
        return NextResponse.json(
          { error: `Невалідний код валюти: ${currency}. Дозволені: ${validCurrencies.join(', ')}` },
          { status: 400 }
        );
      }
    }

    // Забороняємо видалення відповідального для виданих замовлень
    if (responsibleUserId !== undefined && (responsibleUserId === null || responsibleUserId === '')) {
      if (existingSale.status === 'completed') {
        return NextResponse.json(
          { error: 'Не можна видалити відповідального для виданого замовлення' },
          { status: 400 }
        );
      }
    }

    // Формуємо об'єкт для оновлення - оновлюємо ТІЛЬКИ ті поля, які реально прийшли
    const updateData: any = {};

    if (carId !== undefined) updateData.carId = carId || undefined;
    if (invoiceIds !== undefined) {
      // Нормалізуємо invoiceIds до рядків перед збереженням
      const normalizedInvoiceIds = (invoiceIds || []).map((id: any) => {
        // Якщо це ObjectId, конвертуємо в рядок
        if (id && typeof id === 'object' && id.toString) {
          return id.toString();
        }
        // Якщо це вже рядок, повертаємо як є
        return String(id);
      });
      updateData.invoiceIds = normalizedInvoiceIds;
    }
    if (saleItems !== undefined) {
      updateData.saleItems = saleItems.length > 0 ? JSON.parse(JSON.stringify(saleItems)) : [];
      // Видаляємо старі поля сумісності при оновленні saleItems
      if (!updateData.$unset) {
        updateData.$unset = {};
      }
      updateData.$unset.partIds = "";
      updateData.$unset.manualItems = "";
    }
    if (deliveryMethod !== undefined) updateData.deliveryMethod = deliveryMethod || undefined;
    if (responsibleUserId !== undefined) {
      if (responsibleUserId === null || responsibleUserId === '') {
        // Використовуємо $unset для видалення поля, якщо передано null або порожній рядок
        if (!updateData.$unset) {
          updateData.$unset = {};
        }
        updateData.$unset.responsibleUserId = "";
      } else {
        updateData.responsibleUserId = responsibleUserId;
      }
    }
    if (websiteSalesSplit !== undefined) updateData.websiteSalesSplit = Boolean(websiteSalesSplit);
    if (websiteOrderNumber !== undefined) {
      const normalizedWebsiteOrderNumber =
        websiteOrderNumber === null || websiteOrderNumber === ''
          ? ''
          : String(websiteOrderNumber).trim();
      if (!normalizedWebsiteOrderNumber) {
        if (!updateData.$unset) {
          updateData.$unset = {};
        }
        updateData.$unset.websiteOrderNumber = "";
      } else {
        updateData.websiteOrderNumber = normalizedWebsiteOrderNumber;
      }
    }
    if (customerName !== undefined) updateData.customerName = customerName || undefined;
    if (customerPhone !== undefined) updateData.customerPhone = customerPhone || undefined;
    if (customerEmail !== undefined) updateData.customerEmail = customerEmail || undefined;
    if (saleDate !== undefined) updateData.saleDate = new Date(saleDate);
    if (amount !== undefined) updateData.amount = parseFloat(amount);
    if (currency !== undefined) updateData.currency = currency;
    if (amountInUSD !== undefined) updateData.amountInUSD = parseFloat(amountInUSD);
    if (status !== undefined) updateData.status = status;
    if (paymentMethod !== undefined) updateData.paymentMethod = paymentMethod || undefined;
    if (paymentInfo !== undefined) {
      // Для Mixed типу готуємо дані
      if (paymentInfo === null) {
        updateData.paymentInfo = null;
      } else if (paymentInfo && typeof paymentInfo === 'object') {
        // Якщо це об'єкт, копіюємо його
        updateData.paymentInfo = JSON.parse(JSON.stringify(paymentInfo));
      } else {
        updateData.paymentInfo = paymentInfo;
      }
    }
    if (notes !== undefined) {
      if (notes === null || notes === '') {
        // Використовуємо $unset для видалення поля, якщо передано null або порожній рядок
        if (!updateData.$unset) {
          updateData.$unset = {};
        }
        updateData.$unset.notes = "";
      } else {
        // Якщо значення є (не порожнє), зберігаємо його
        updateData.notes = notes;
      }
    }
    
    // Встановлюємо declaredValue та usdRate, якщо вони передані
    // Якщо значення передано (включно з 0), зберігаємо його як число
    // Якщо null, використовуємо $unset для видалення поля
    // Якщо undefined, не оновлюємо поле
    if (declaredValue !== undefined) {
      if (declaredValue === null) {
        // Використовуємо $unset для видалення поля, якщо передано null
        if (!updateData.$unset) {
          updateData.$unset = {};
        }
        updateData.$unset.declaredValue = "";
      } else {
        // Якщо значення є (навіть 0), зберігаємо його як число
        updateData.declaredValue = Number(declaredValue);
      }
    }
    
    if (usdRate !== undefined) {
      if (usdRate === null) {
        // Використовуємо $unset для видалення поля, якщо передано null
        if (!updateData.$unset) {
          updateData.$unset = {};
        }
        updateData.$unset.usdRate = "";
      } else {
        // Якщо значення є (навіть 0), зберігаємо його як число
        updateData.usdRate = Number(usdRate);
      }
    }
    
    // Формуємо запит на оновлення
    // Розділяємо поля для $set та $unset
    const updateQuery: any = {};
    
    // Видаляємо $unset з updateData, якщо він є
    const unsetFields = updateData.$unset;
    delete updateData.$unset;
    
    // Додаємо $set, якщо є поля для оновлення
    if (Object.keys(updateData).length > 0) {
      updateQuery.$set = updateData;
    }
    
    // Додаємо $unset, якщо є поля для видалення
    if (unsetFields && Object.keys(unsetFields).length > 0) {
      updateQuery.$unset = unsetFields;
    }

    // Використовуємо findByIdAndUpdate з $set для безпечного оновлення
    // Використовуємо upsert: false, щоб не створювати новий документ
    const updatedSale = await Sale.findByIdAndUpdate(
      id,
      updateQuery,
      { 
        new: true, 
        runValidators: true,
        // Встановлюємо, щоб MongoDB зберігав поля навіть якщо вони null
        setDefaultsOnInsert: false,
        // Використовуємо lean: false, щоб отримати повний документ
        lean: false
      }
    ) as any;
    
    if (!updatedSale) {
      return NextResponse.json({ error: 'Помилка при оновленні продажу' }, { status: 500 });
    }
    
    // Оновлюємо кількість запчастин у каталозі при зміні saleItems
    // Оптимізовано: використовуємо bulkWrite замість циклу з окремими запитами
    if (saleItems !== undefined) {
      const oldSaleItems = existingSale.saleItems || [];
      const newSaleItems = saleItems || [];

      // Створюємо мапи для швидкого пошуку
      const oldItemsMap = new Map();
      oldSaleItems.forEach((item: any) => {
        const key = item.partId || item.itemNumber;
        if (key) {
          oldItemsMap.set(key, item);
        }
      });

      const newItemsMap = new Map();
      newSaleItems.forEach((item: any) => {
        const key = item.partId || item.itemNumber;
        if (key) {
          newItemsMap.set(key, item);
        }
      });

      // Обробляємо зміни для кожного товару
      const allKeys = new Set([...oldItemsMap.keys(), ...newItemsMap.keys()]);
      const bulkOperations: any[] = [];

      for (const key of allKeys) {
        const oldItem = oldItemsMap.get(key);
        const newItem = newItemsMap.get(key);

        // Враховуємо повернення: на склад повертається різниця ефективної кількості
        // (quantity - returnedQuantity), а не лише зміна quantity
        const oldEffectiveQuantity = (oldItem?.quantity || 0) - (oldItem?.returnedQuantity || 0);
        const newEffectiveQuantity = (newItem?.quantity || 0) - (newItem?.returnedQuantity || 0);
        const stockDiff = oldEffectiveQuantity - newEffectiveQuantity;

        if (stockDiff !== 0) {
          // Визначаємо query для пошуку запчастини
          const query: any = oldItem?.partId
            ? { _id: oldItem.partId }
            : oldItem?.itemNumber
            ? { itemNumber: oldItem.itemNumber }
            : newItem?.partId
            ? { _id: newItem.partId }
            : newItem?.itemNumber
            ? { itemNumber: newItem.itemNumber }
            : null;

          if (query) {
            // Додаємо операцію оновлення до bulk
            bulkOperations.push({
              updateOne: {
                filter: query,
                update: {
                  $inc: {
                    'availability.free': stockDiff
                  },
                  // bulkWrite не оновлює Mongoose timestamps — без цього
                  // інкрементальна генерація XML не бачить зміну наявності.
                  $set: { updatedAt: new Date() },
                }
              }
            });
          }
        }
      }

      // Виконуємо всі оновлення одним запитом
      if (bulkOperations.length > 0) {
        await Part.bulkWrite(bulkOperations);
      }
    }
    
    // Оптимізовано: видалено оновлення SystemConfig при кожному PUT запиті
    // SystemConfig оновлюється тільки при створенні нового продажу (POST)
    // Це зменшує кількість DB запитів та навантаження на БД
    
    // Конвертуємо в звичайний об'єкт після збереження
    const updatedSaleObject = updatedSale.toObject ? updatedSale.toObject() : updatedSale;
    
    // Нормалізуємо invoiceIds до рядків
    if (updatedSaleObject.invoiceIds && Array.isArray(updatedSaleObject.invoiceIds)) {
      updatedSaleObject.invoiceIds = updatedSaleObject.invoiceIds.map((id: any) => {
        // Якщо це ObjectId, конвертуємо в рядок
        if (id && typeof id === 'object' && id.toString) {
          return id.toString();
        }
        // Якщо це вже рядок, повертаємо як є
        return String(id);
      });
    }

    // Синхронізацію payroll не блокуємо відповідь клієнту
    void syncPayrollForSaleDates(existingSale.saleDate, updatedSaleObject.saleDate).catch((syncError) => {
      console.error('Помилка синхронізації payroll після оновлення продажу:', syncError);
    });

    // Повертаємо оновлене замовлення
    return NextResponse.json(updatedSaleObject);
  } catch (error: any) {
    console.error('Помилка при оновленні продажу:', error);
    console.error('Error stack:', error.stack);
    console.error('Request body parsing failed or body unavailable in catch block');

    // Обробка SSL/TLS помилок MongoDB
    if (error.message?.includes('SSL') || error.message?.includes('ssl') || error.message?.includes('TLS') || error.message?.includes('tls')) {
      return NextResponse.json(
        { error: 'Помилка з\'єднання з базою даних (SSL/TLS). Спробуйте пізніше.' },
        { status: 500 }
      );
    }

    // Обробка помилок з'єднань
    if (error.message?.includes('connection') || error.message?.includes('Connection') || error.name === 'MongooseServerSelectionError') {
      return NextResponse.json(
        { error: 'Перевищено ліміт з\'єднань з базою даних. Зачекайте кілька секунд і спробуйте знову.' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'Помилка при оновленні продажу: ' + (error.message || 'Невідома помилка') },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Перевірка автентифікації
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Необхідна автентифікація' }, { status: 401 });
    }

    const payload = await verifyToken(token);
    if (!payload) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    const userPermissions = payload.permissions as any;
    if (!userPermissions?.sales && !userPermissions?.salesEdit) {
      return NextResponse.json({ error: 'Недостатньо прав доступу для видалення продажів' }, { status: 403 });
    }

    await connect();

    const sale = await Sale.findById(id).lean();
    if (!sale) {
      return NextResponse.json({ error: 'Продаж не знайдено' }, { status: 404 });
    }

    await Sale.findByIdAndDelete(id);

    void syncPayrollForSaleDates(sale.saleDate).catch((syncError) => {
      console.error('Помилка синхронізації payroll після видалення продажу:', syncError);
    });
    
    return NextResponse.json({ 
      success: true, 
      message: 'Продаж успішно видалено',
      saleDate: sale.saleDate,
    });
  } catch (error: any) {
    console.error('Помилка при видаленні продажу:', error);

    // Обробка SSL/TLS помилок MongoDB
    if (error.message?.includes('SSL') || error.message?.includes('ssl') || error.message?.includes('TLS') || error.message?.includes('tls')) {
      return NextResponse.json(
        { error: 'Помилка з\'єднання з базою даних (SSL/TLS). Спробуйте пізніше.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Помилка при видаленні продажу: ' + (error.message || 'Невідома помилка') },
      { status: 500 }
    );
  }
}
