import { NextRequest, NextResponse } from 'next/server';
import connect from '@/app/api/lib/mongodb';
import Sale from '@/app/api/models/Sale';
import Part from '@/app/api/models/Part';
import { verifyToken } from '@/app/api/lib/auth';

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
      // Отримуємо всі замовлення з saleItems та manualItems
      const allSales = await Sale.find({}).select('saleItems manualItems').lean();
      
      // Збираємо всі номери PRT з усіх замовлень
      const allPrtNumbers: number[] = [];
      
      allSales.forEach((sale: any) => {
        // Перевіряємо saleItems
        if (sale.saleItems && Array.isArray(sale.saleItems)) {
          sale.saleItems.forEach((item: any) => {
            if (item.itemNumber && /^PRT-\d+$/i.test(item.itemNumber)) {
              const number = parseInt(item.itemNumber.split('-')[1]);
              if (!isNaN(number)) {
                allPrtNumbers.push(number);
              }
            }
          });
        }
        
        // Перевіряємо manualItems
        if (sale.manualItems && Array.isArray(sale.manualItems)) {
          sale.manualItems.forEach((item: any) => {
            if (item.itemNumber && /^PRT-\d+$/i.test(item.itemNumber)) {
              const number = parseInt(item.itemNumber.split('-')[1]);
              if (!isNaN(number)) {
                allPrtNumbers.push(number);
              }
            }
          });
        }
      });
      
      // Знаходимо максимальний номер
      const maxNumber = allPrtNumbers.length > 0 ? Math.max(...allPrtNumbers) : 0;
      
      return NextResponse.json({ maxPrtNumber: maxNumber });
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
    
    // Пошук по товарах (saleItems та manualItems) та номеру ЕН накладної
    if (search) {
      const searchRegex = new RegExp(search, 'i'); // case-insensitive пошук
      query.$or = [
        // Пошук в saleItems
        { 'saleItems.itemNumber': searchRegex },
        { 'saleItems.name': searchRegex },
        { 'saleItems.brandModel': searchRegex },
        // Пошук в manualItems
        { 'manualItems.itemNumber': searchRegex },
        { 'manualItems.name': searchRegex },
        // Пошук в інших полях
        { customerName: searchRegex },
        { customerPhone: searchRegex },
        { customerEmail: searchRegex },
        { saleNumber: searchRegex },
        { notes: searchRegex }
      ];
      
      // Додаємо пошук по номеру ЕН (накладної), який прив'язаний до замовлення
      // Підтримуємо введення з пробілами/символами, залишаємо тільки цифри
      const Shipment = (await import('@/app/api/models/Shipment')).default;
      const normalizedShipmentSearch = search.replace(/\D/g, '');

      if (normalizedShipmentSearch) {
        const shipmentSearchRegex = new RegExp(normalizedShipmentSearch, 'i');
        const matchingShipments = await Shipment.find({ 
          documentNumber: shipmentSearchRegex 
        }).select('_id').lean();
      
        if (matchingShipments.length > 0) {
          const shipmentIds = matchingShipments.map((s: any) => s._id.toString());
          // Додаємо пошук по invoiceIds до існуючих умов
          query.$or.push({ invoiceIds: { $in: shipmentIds } });
        }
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
    
    // Отримуємо загальну кількість (якщо потрібно)
    let total = 0;
    if (getTotal) {
      total = await Sale.countDocuments(query);
    }
    
    const sales = await Sale.find(query)
      .sort({ saleDate: -1, createdAt: -1 })
      .skip(validSkip)
      .limit(validLimit)
      .lean();
    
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
      console.log('POST request body received:', body);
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

    // Генеруємо унікальний номер угоди у форматі #YYYY-ORDX
    // YYYY - рік з дати угоди (або поточний рік, якщо дата не вказана)
    // ORD - від слова order
    // X - порядковий номер угоди за рік
    let saleNumber: string | undefined;
    const saleDateObj = saleDate ? new Date(saleDate) : new Date();
    const year = saleDateObj.getFullYear();
    
    // Рахуємо всі угоди з номером за цей рік (формат #YYYY-ORDX)
    const count = await Sale.countDocuments({ 
      saleNumber: { $regex: `^#${year}-ORD` }
    });
    saleNumber = `#${year}-ORD${count + 1}`;
    
    // Перевіряємо унікальність
    let exists = await Sale.findOne({ saleNumber });
    let counter = 1;
    while (exists) {
      saleNumber = `#${year}-ORD${count + 1 + counter}`;
      exists = await Sale.findOne({ saleNumber });
      counter++;
    }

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
    
    const newSale = new Sale({
      saleNumber: saleNumber || undefined,
      carId: carId || undefined,
      partIds: partIds || [],
      invoiceIds: normalizedInvoiceIds,
      saleItems: saleItemsToSave,
      manualItems: manualItemsToSave,
      deliveryMethod: deliveryMethod || undefined,
      responsibleUserId: responsibleUserId || undefined,
      websiteSalesSplit: Boolean(websiteSalesSplit),
      customerName: customerName || undefined,
      customerPhone: customerPhone || undefined,
      customerEmail: customerEmail || undefined,
      saleDate: new Date(saleDate),
      amount: parseFloat(amount),
      currency: currency || 'USD',
      amountInUSD: parseFloat(amountInUSD),
      status: status || 'pending', // За замовчуванням 'pending' для чорнового варіанту
      paymentMethod: paymentMethod || undefined,
      notes: notes || undefined,
        // Явно встановлюємо declaredValue та usdRate
        // Якщо значення передано (включно з 0), зберігаємо його як число
        // Якщо null або undefined, не встановлюємо поле (undefined)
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
    });

    const savedSale = await newSale.save();
    
    // Зменшуємо кількість запчастин у каталозі для товарів з saleItems
    if (saleItemsToSave && saleItemsToSave.length > 0) {
      for (const item of saleItemsToSave) {
        if (item.quantity && item.quantity > 0) {
          let part = null;
          
          // Шукаємо запчастину за partId (якщо є) або за itemNumber
          if (item.partId) {
            part = await Part.findById(item.partId);
          } else if (item.itemNumber) {
            part = await Part.findOne({ itemNumber: item.itemNumber });
          }
          
          // Якщо знайшли запчастину, зменшуємо кількість
          if (part) {
            const currentFree = part.availability?.free || 0;
            const newFree = Math.max(0, currentFree - item.quantity);
            
            await Part.findByIdAndUpdate(part._id, {
              $set: {
                'availability.free': newFree
              }
            });
          }
        }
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
    
    // Якщо paymentInfo не збережено через save(), зберігаємо окремо через findByIdAndUpdate
    if (paymentInfo !== undefined && savedSale._id) {
      let paymentInfoToUpdate: any = null;
      if (paymentInfo === null) {
        paymentInfoToUpdate = null;
      } else if (paymentInfo && typeof paymentInfo === 'object') {
        paymentInfoToUpdate = JSON.parse(JSON.stringify(paymentInfo));
      } else {
        paymentInfoToUpdate = paymentInfo;
      }
      
      // Зберігаємо paymentInfo окремо
      await Sale.findByIdAndUpdate(savedSale._id, {
        $set: { paymentInfo: paymentInfoToUpdate }
      }, { new: true, runValidators: false });
    }
    
    // Перевіряємо, чи збережено в БД
    const savedInDb = await Sale.findById(savedSale._id).lean() as any;
    
    // Конвертуємо в звичайний об'єкт для правильного повернення
    const saleObject = savedSaleObject;

    // Використовуємо дані з БД, якщо toObject не повертає paymentInfo
    // Об'єднуємо дані, щоб гарантувати наявність paymentInfo
    const finalSale = {
      ...saleObject,
      ...savedInDb,
      // Якщо paymentInfo є в БД, використовуємо його
      paymentInfo: savedInDb?.paymentInfo !== undefined ? savedInDb.paymentInfo : saleObject.paymentInfo,
      // Також переконуємося, що saleItems та manualItems є
      saleItems: savedInDb?.saleItems || saleObject.saleItems || [],
      manualItems: savedInDb?.manualItems || saleObject.manualItems || []
    };
    
    // Нормалізуємо invoiceIds до рядків для повернення
    if (finalSale.invoiceIds && Array.isArray(finalSale.invoiceIds)) {
      finalSale.invoiceIds = finalSale.invoiceIds.map((id: any) => {
        // Якщо це ObjectId, конвертуємо в рядок
        if (id && typeof id === 'object' && id.toString) {
          return id.toString();
        }
        // Якщо це вже рядок, повертаємо як є
        return String(id);
      });
    }

    return NextResponse.json(finalSale, { status: 201 });
  } catch (error: any) {
    console.error('Помилка при створенні продажу:', error);
    console.error('Error stack:', error.stack);
    console.error('Request body received:', {
      carId: body.carId,
      invoiceIds: body.invoiceIds,
      saleItems: body.saleItems?.length || 0,
      amount: body.amount,
      currency: body.currency,
      status: body.status
    });
    return NextResponse.json(
      { error: 'Помилка при створенні продажу: ' + (error.message || 'Невідома помилка') },
      { status: 500 }
    );
  }
}
