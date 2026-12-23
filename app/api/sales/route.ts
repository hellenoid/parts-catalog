import { NextRequest, NextResponse } from 'next/server';
import connect from '@/app/api/lib/mongodb';
import Sale from '@/app/api/models/Sale';
import Part from '@/app/api/models/Part';
import { verifyToken } from '@/app/api/lib/auth';
import { bumpOrdCounterAfterDuplicate, generateUniqueSaleNumber } from '@/app/api/lib/saleNumber';
import { syncPayrollForSaleDates } from '@/lib/payroll-sync';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const carId = searchParams.get('carId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const maxPrtNumber = searchParams.get('maxPrtNumber'); // Параметр для отримання максимального номера PRT
    const saleNumber = searchParams.get('saleNumber'); // Параметр для пошуку за номером замовлення
    const responsibleUserId = searchParams.get('responsibleUserId'); // Параметр для фільтрації по відповідальному
    const hasInvoices = searchParams.get('hasInvoices') === 'true'; // Параметр для завантаження тільки продажів з накладними
    const search = searchParams.get('search'); // Параметр для пошуку по товарах
    // Підтримка пагінації (skip або offset)
    let limit = parseInt(searchParams.get('limit') || '100');
    const skipRaw = searchParams.get('skip') ?? searchParams.get('offset') ?? '0';
    const skip = parseInt(skipRaw || '0');
    const getTotal = searchParams.get('total') === 'true';
    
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
    
    // Якщо запитується максимальний номер PRT
    if (maxPrtNumber === 'true') {
      const { getGlobalMaxPrtNumber } = await import('@/app/api/lib/prtNumber');
      const globalMaxPrtNumber = await getGlobalMaxPrtNumber();
      return NextResponse.json({ maxPrtNumber: globalMaxPrtNumber });
    }
    
    let query: any = {};
    if (status) {
      query.status = status;
    }
    if (carId) {
      query.carId = carId;
    }
    if (saleNumber) {
      query.saleNumber = saleNumber;
    }
    if (responsibleUserId) {
      query.responsibleUserId = responsibleUserId;
    }
    if (startDate || endDate) {
      query.saleDate = {};
      if (startDate) {
        query.saleDate.$gte = new Date(startDate);
      }
      if (endDate) {
        query.saleDate.$lte = new Date(endDate);
      }
    }
    if (hasInvoices) {
      // Завантажуємо тільки продажі, які мають invoiceIds
      query.invoiceIds = { 
        $exists: true, 
        $ne: null,
        $not: { $size: 0 }
      };
    }
    
    // Пошук по товарах (saleItems та manualItems)
    if (search) {
      // Екрануємо спецсимволи для безпечного створення регулярного виразу
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escapedSearch, 'i'); // case-insensitive пошук
      query.$or = [
        // Пошук в saleItems
        { 'saleItems.itemNumber': searchRegex },
        { 'saleItems.name': searchRegex },
        { 'saleItems.brandModel': searchRegex },
        // Пошук по заміненим товарам (originalItemId)
        { 'saleItems.originalItemId': searchRegex },
        // Пошук в manualItems
        { 'manualItems.itemNumber': searchRegex },
        { 'manualItems.name': searchRegex },
        // Пошук в інших полях
        { customerName: searchRegex },
        { customerPhone: searchRegex },
        { saleNumber: searchRegex },
        { notes: searchRegex }
      ];

      // Пошук по номеру накладної (ЕН)
      // Перевіряємо чи search схожий на номер накладної (формат: 50000000000000 або 14-16 цифр)
      const invoiceNumberRegex = /^\d{14,16}$/;
      if (invoiceNumberRegex.test(search)) {
        const Shipment = (await import('@/app/api/models/Shipment')).default;
        const shipments = await Shipment.find({ documentNumber: search })
          .select('_id')
          .lean();

        if (shipments && shipments.length > 0) {
          const shipmentIds = shipments.map((s: any) => s._id.toString());
          // Додаємо пошук по invoiceIds
          query.$or.push({ invoiceIds: { $in: shipmentIds } });
        }
      }

      // Пошук по ПІП та телефону в накладних
      const Shipment = (await import('@/app/api/models/Shipment')).default;
      const shipmentSearchRegex = new RegExp(escapedSearch, 'i');
      const shipmentsByRecipient = await Shipment.find({
        $or: [
          { recipientFullName: shipmentSearchRegex },
          { recipientPhone: shipmentSearchRegex }
        ]
      }).select('_id').lean();

      if (shipmentsByRecipient && shipmentsByRecipient.length > 0) {
        const shipmentIds = shipmentsByRecipient.map((s: any) => s._id.toString());
        // Додаємо пошук по invoiceIds
        query.$or.push({ invoiceIds: { $in: shipmentIds } });
      }
    }
    
    // Для hasInvoices=true за замовчуванням завантажуємо всі записи
    if (hasInvoices && !searchParams.has('limit')) {
      limit = 10000; // Великий ліміт для hasInvoices
    }
    
    // Для пошуку за замовчуванням завантажуємо більше записів
    if (search && !searchParams.has('limit')) {
      limit = 1000; // Збільшений ліміт для пошуку
    }
    
    // Валідація параметрів пагінації
    const validLimit = (getTotal && limit === 0) ? 0 : (!isNaN(limit) && limit > 0 && limit <= 10000 ? limit : 100);
    const validSkip = !isNaN(skip) && skip >= 0 ? skip : 0;

    // Легка проєкція полів (наприклад fields=invoiceIds,saleNumber,_id для карти використаних накладних)
    const fieldsParam = searchParams.get('fields');
    const allowedFieldSet = new Set([
      '_id',
      'saleNumber',
      'invoiceIds',
      'status',
      'saleDate',
      'customerName',
      'customerPhone',
      'responsibleUserId',
      'deliveryMethod',
      'paymentMethod',
      'amount',
      'amountInUSD',
      'createdAt',
      'updatedAt',
    ]);
    let selectFields: string | undefined;
    if (fieldsParam) {
      const requested = fieldsParam
        .split(',')
        .map((f) => f.trim())
        .filter((f) => f && allowedFieldSet.has(f));
      if (requested.length > 0) {
        // _id завжди повертається в mongoose select, але додаємо явно для ясності
        if (!requested.includes('_id')) {
          requested.unshift('_id');
        }
        selectFields = requested.join(' ');
      }
    }
    
    // Отримуємо загальну кількість (якщо потрібно)
    let total = 0;
    if (getTotal) {
      total = await Sale.countDocuments(query);
    }
    
    let salesQuery = Sale.find(query)
      .sort({ saleDate: -1, createdAt: -1 })
      .skip(validSkip)
      .limit(validLimit);
    if (selectFields) {
      salesQuery = salesQuery.select(selectFields) as any;
    }
    const sales = await salesQuery.lean();
    
    // Нормалізуємо invoiceIds до рядків для всіх замовлень
    const normalizedSales = sales.map((sale: any) => {
      if (sale.invoiceIds && Array.isArray(sale.invoiceIds)) {
        sale.invoiceIds = sale.invoiceIds.map((id: any) => {
          // Якщо це ObjectId, конвертуємо в рядок
          if (id && typeof id === 'object' && id.toString) {
            return id.toString();
          }
          // Якщо це вже рядок, повертаємо як є
          return String(id);
        });
      }
      if (sale.responsibleUserId != null && sale.responsibleUserId !== '') {
        const r = sale.responsibleUserId;
        sale.responsibleUserId =
          typeof r === 'object' && r !== null && typeof (r as { toString?: () => string }).toString === 'function'
            ? (r as { toString: () => string }).toString()
            : String(r);
      }
      
      return sale;
    });
    
    // Повертаємо з інформацією про пагінацію
    const response: any = { sales: normalizedSales };
    if (getTotal) {
      response.pagination = {
        total,
        limit: validLimit,
        skip: validSkip,
        hasMore: validSkip + validLimit < total
      };
    }
    
    return NextResponse.json(response);
  } catch (error: any) {
    console.error('Помилка при отриманні продажів:', error);

    // Обробка помилок регулярних виразів
    if (error.message?.includes('Invalid regular expression') || error.message?.includes('RegExp')) {
      return NextResponse.json(
        { error: 'Некоректний пошуковий запит. Спробуйте ввести пошуковий текст без спецсимволів.' },
        { status: 400 }
      );
    }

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
      { error: 'Помилка при отриманні продажів: ' + (error.message || 'Невідома помилка') },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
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
      return NextResponse.json({ error: 'Недостатньо прав доступу для створення продажів' }, { status: 403 });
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
      partIds,
      invoiceIds,
      saleItems,
      manualItems,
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
      notes,
      declaredValue,
      usdRate,
      paymentInfo
    } = body;

    // Валідація обов'язкових полів
    if (!saleDate || amount === undefined || amountInUSD === undefined) {
      return NextResponse.json(
        { error: 'Дата продажу, сума та сума в USD є обов\'язковими полями' },
        { status: 400 }
      );
    }

    // Перевірка, що є або carId, або partIds, або manualItems, або saleItems
    const hasPartIds = partIds && partIds.length > 0;
    const hasManualItems = manualItems && manualItems.length > 0;
    const hasSaleItems = saleItems && saleItems.length > 0;
    if (!carId && !hasPartIds && !hasManualItems && !hasSaleItems) {
      return NextResponse.json(
        { error: 'Необхідно вказати або автомобіль (carId), або запчастини (partIds), або додати товари вручну (manualItems/saleItems)' },
        { status: 400 }
      );
    }

    // Валідуємо код валюти
    const validCurrencies = ['USD', 'EUR', 'UAH'];
    if (currency && !validCurrencies.includes(currency)) {
      return NextResponse.json(
        { error: `Невалідний код валюти: ${currency}. Дозволені: ${validCurrencies.join(', ')}` },
        { status: 400 }
      );
    }

    await connect();

    const saleDateObj = saleDate ? new Date(saleDate) : new Date();
    const year = saleDateObj.getFullYear();

    // Готуємо saleItems та manualItems для збереження
    const saleItemsToSave = saleItems && saleItems.length > 0 
      ? JSON.parse(JSON.stringify(saleItems)) 
      : [];
    const manualItemsToSave = manualItems && manualItems.length > 0 
      ? JSON.parse(JSON.stringify(manualItems)) 
      : [];
    
    // Нормалізуємо invoiceIds до рядків перед збереженням
    const normalizedInvoiceIds = (invoiceIds || []).map((id: any) => {
      // Якщо це ObjectId, конвертуємо в рядок
      if (id && typeof id === 'object' && id.toString) {
        return id.toString();
      }
      // Якщо це вже рядок, повертаємо як є
      return String(id);
    });

    const salePayload = {
      carId: carId || undefined,
      partIds: partIds || [],
      invoiceIds: normalizedInvoiceIds,
      saleItems: saleItemsToSave,
      manualItems: manualItemsToSave,
      deliveryMethod: deliveryMethod || undefined,
      responsibleUserId: (responsibleUserId && responsibleUserId !== '') ? responsibleUserId : undefined,
      websiteSalesSplit: Boolean(websiteSalesSplit),
      websiteOrderNumber: websiteOrderNumber && String(websiteOrderNumber).trim()
        ? String(websiteOrderNumber).trim()
        : undefined,
      customerName: customerName || undefined,
      customerPhone: customerPhone || undefined,
      customerEmail: customerEmail || undefined,
      saleDate: new Date(saleDate),
      amount: parseFloat(amount),
      currency: currency || 'USD',
      amountInUSD: parseFloat(amountInUSD),
      status: status || 'pending',
      paymentMethod: paymentMethod || undefined,
      notes: (notes && notes.trim() !== '') ? notes : undefined,
      declaredValue: (declaredValue !== null && declaredValue !== undefined) ? Number(declaredValue) : undefined,
      usdRate: (usdRate !== null && usdRate !== undefined) ? Number(usdRate) : undefined,
      paymentInfo: paymentInfo !== undefined
        ? (paymentInfo === null
          ? null
          : (paymentInfo && typeof paymentInfo === 'object'
            ? JSON.parse(JSON.stringify(paymentInfo))
            : paymentInfo))
        : undefined,
      createdBy: (payload as any).userId || (payload as any).id || undefined
    };

    let savedSale;
    const maxSaleNumberRetries = 5;

    for (let attempt = 0; attempt < maxSaleNumberRetries; attempt++) {
      const saleNumber = await generateUniqueSaleNumber(year);

      try {
        const newSale = new Sale({
          ...salePayload,
          saleNumber,
        });
        savedSale = await newSale.save();
        break;
      } catch (error: any) {
        const isDuplicateSaleNumber = error?.code === 11000 && String(error?.message || '').includes('saleNumber');
        if (isDuplicateSaleNumber && attempt < maxSaleNumberRetries - 1) {
          await bumpOrdCounterAfterDuplicate(year, String(error.message));
          continue;
        }
        throw error;
      }
    }

    if (!savedSale) {
      return NextResponse.json(
        { error: 'Не вдалося згенерувати унікальний номер замовлення' },
        { status: 500 }
      );
    }
    
    // Оновлюємо останній номер PRT в SystemConfig
    // Оптимізовано: використовуємо findOneAndUpdate з атомарною операцією
    const SystemConfig = (await import('@/app/api/models/SystemConfig')).default;
    const allItems = [...(saleItemsToSave || []), ...(manualItemsToSave || [])];
    const prtNumbers = allItems
      .map(item => item.itemNumber || '')
      .filter(num => /^PRT-\d+$/i.test(num))
      .map(num => parseInt(num.split('-')[1]));
    
    if (prtNumbers.length > 0) {
      const maxPrtNumber = Math.max(...prtNumbers);
      await SystemConfig.findOneAndUpdate(
        {},
        { $max: { lastPrtNumber: maxPrtNumber } },
        { upsert: true, new: true }
      );
    }
    
    // Зменшуємо кількість запчастин у каталозі для товарів з saleItems
    // Оптимізовано: використовуємо bulkWrite замість циклу з окремими запитами
    if (saleItemsToSave && saleItemsToSave.length > 0) {
      const bulkOperations: any[] = [];
      
      for (const item of saleItemsToSave) {
        if (item.quantity && item.quantity > 0) {
          // Шукаємо запчастину за partId (якщо є) або за itemNumber
          const query: any = item.partId ? { _id: item.partId } : { itemNumber: item.itemNumber };
          
          // Додаємо операцію оновлення до bulk
          bulkOperations.push({
            updateOne: {
              filter: query,
              update: {
                $inc: {
                  'availability.free': -item.quantity
                },
                // bulkWrite не оновлює Mongoose timestamps — без цього
                // інкрементальна генерація XML не бачить зміну наявності.
                $set: { updatedAt: new Date() },
              }
            }
          });
        }
      }
      
      // Виконуємо всі оновлення одним запитом
      if (bulkOperations.length > 0) {
        await Part.bulkWrite(bulkOperations);
      }
    }
    
    // Конвертуємо в звичайний об'єкт після збереження
    const savedSaleObject = savedSale.toObject ? savedSale.toObject() : savedSale;

    // Нормалізуємо invoiceIds до рядків
    if (savedSaleObject.invoiceIds && Array.isArray(savedSaleObject.invoiceIds)) {
      savedSaleObject.invoiceIds = savedSaleObject.invoiceIds.map((id: any) => {
        // Якщо це ObjectId, конвертуємо в рядок
        if (id && typeof id === 'object' && id.toString) {
          return id.toString();
        }
        // Якщо це вже рядок, повертаємо як є
        return String(id);
      });
    }

    // Оптимізовано: видалено зайві DB запити (findByIdAndUpdate та findById)
    // paymentInfo зберігається через save(), тому додаткові запити не потрібні

    // Синхронізацію payroll не блокуємо відповідь клієнту — вона може тривати довго
    void syncPayrollForSaleDates(savedSaleObject.saleDate).catch((syncError) => {
      console.error('Помилка синхронізації payroll після створення продажу:', syncError);
    });

    return NextResponse.json(savedSaleObject, { status: 201 });
  } catch (error: any) {
    console.error('Помилка при створенні продажу:', error);
    console.error('Error stack:', error.stack);

    // Обробка помилок регулярних виразів
    if (error.message?.includes('Invalid regular expression') || error.message?.includes('RegExp')) {
      return NextResponse.json(
        { error: 'Некоректний пошуковий запит. Спробуйте ввести пошуковий текст без спецсимволів.' },
        { status: 400 }
      );
    }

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
      { error: 'Помилка при створенні продажу: ' + (error.message || 'Невідома помилка') },
      { status: 500 }
    );
  }
}
