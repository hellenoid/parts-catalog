import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { ObjectId } from 'mongodb';
import Shipment from '@/app/api/models/Shipment';
import Sale from '@/app/api/models/Sale';
import User from '@/app/api/models/User';
import { resolveUserRoles, getRolesFromPayload, hasAnyRole } from '@/lib/user-roles';

// Кеш для номерів телефонів відправників
let senderPhonesCache: { phones: string[], timestamp: number } | null = null;
const SENDER_PHONES_CACHE_DURATION = 1 * 60 * 1000; // 1 хвилина

// GET - отримати відправлення з фільтрами
export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Перевірка автентифікації
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    const { verifyToken } = await import('@/app/api/lib/auth');
    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }
    
    // Перевірка ролі для доступу до звіту
    let userRoles = getRolesFromPayload(decoded);
    const currentUserId = decoded.userId || decoded._id;

    // Завантажуємо актуальні roles/permissions з БД, бо JWT містить застарілий знімок
    let freshPermissions: any = decoded.permissions;
    try {
      const dbUser = await User.findById(currentUserId).select('roles role permissions').lean();
      if (dbUser) {
        userRoles = resolveUserRoles(dbUser);
        freshPermissions = dbUser.permissions;
      }
    } catch (e) {
      // У разі помилки використовуємо permissions з токена
    }

    const { canViewShipments } = await import('@/app/lib/shipments-permissions');
    // Перевіряємо дозволи на перегляд відправлень
    const hasViewPermission = canViewShipments(freshPermissions);

    // Перевіряємо чи користувач може бачити всі відправки
    // Явно встановлений scope 'own' обмежує навіть admin; якщо scope не задано — працює fallback за роллю
    const viewScope = freshPermissions?.shipmentsViewScope;
    const canViewAllShipments =
      hasAnyRole(userRoles, ['super-admin', 'superadmin']) ||
      viewScope === 'all' ||
      (viewScope == null && hasAnyRole(userRoles, ['admin']));

    const { searchParams } = new URL(request.url);
    
    // Особливий випадок: якщо шукаємо за конкретними ID (ids параметр), 
    // дозволяємо доступ без загальних прав на перегляд відправлень
    // Це потрібно для завантаження invoiceData в продажах
    const isIdsRequest = searchParams.get('ids') !== null;
    
    // Якщо користувач не є адміністратором або супер-адміністратором,
    // перевіряємо наявність відповідних дозволів (крім запитів за конкретними ID)
    if (!hasAnyRole(userRoles, ['admin', 'super-admin', 'superadmin']) && !isIdsRequest) {
      if (!hasViewPermission) {
        return NextResponse.json({ error: 'Недостатньо дозволів для перегляду відправлень', details: { userRoles, hasViewPermission, isIdsRequest } }, { status: 403 });
      }
    }
    
    const senderId = searchParams.get('senderId');
    const isActual = searchParams.get('isActual');
    const status = searchParams.get('status');
    const documentNumber = searchParams.get('documentNumber');
    const ids = searchParams.get('ids'); // Підтримка списку ID через comma
    
    // Підтримка як page, так і skip для сумісності
    const skipParam = searchParams.get('skip');
    const pageParam = searchParams.get('page');
    const limit = parseInt(searchParams.get('limit') || '100');
    const sortBy = searchParams.get('sortBy') || 'dateCreated';
    const sortOrder = searchParams.get('sortOrder') || 'desc';
    // Необов'язкова проєкція полів (через кому) — для легких списків без важких полів (additionalData тощо)
    const fieldsParam = searchParams.get('fields');
    // Пропуск збагачення orderNumbers/responsibleUser/isReplacement (Sale+User join) для легких списків
    const skipEnrichment = searchParams.get('skipEnrichment') === 'true';
    
    // Обчислюємо skip
    let skip = 0;
    if (skipParam !== null) {
      skip = parseInt(skipParam || '0');
    } else if (pageParam !== null) {
      const page = parseInt(pageParam || '1');
      skip = (page - 1) * limit;
    }
    
    // Формуємо фільтр
    const filter: any = {};
    
    // Фільтр за списком ID (через кому) - ПРІОРИТЕТНИЙ
    // Якщо шукаємо за конкретними ID, ігноруємо всі інші фільтри статусу/архіву
    if (ids) {
      
      const idArray = ids.split(',').map(id => id.trim()).filter(id => id);
      if (idArray.length > 0) {
        // Конвертуємо в ObjectId, якщо потрібно
        const objectIds = idArray.map(id => {
          if (id.length === 24 && /^[0-9a-fA-F]{24}$/.test(id)) {
            try {
              return new ObjectId(id);
            } catch {
              return id;
            }
          }
          return id;
        });
        
        filter._id = { $in: objectIds };
        
        // При пошуку за ID - НЕ застосовуємо фільтри isArchived, status, etc.
        // Шукаємо тільки за ID, щоб гарантувати знаходження прив'язаних відправлень
      }
    } else {
      // Фільтри для загального списку (тільки коли немає фільтра за ID)
      const includeArchived = searchParams.get('includeArchived') === 'true';
      const includeAll = searchParams.get('includeAll') === 'true';
      // Використовуємо простий фільтр: для архівованих - isArchived: true, для активних - isArchived: { $ne: true }
      // Це працює надійніше, ніж $or умови
      if (includeAll) {
        // Показуємо всі відправлення (і активні, і архівні)
        // Не додаємо фільтр по isArchived
      } else if (includeArchived) {
        // Показуємо тільки архівовані відправлення (isArchived === true)
        filter.isArchived = true;
      } else {
        // Показуємо тільки неархівовані відправлення (isArchived !== true)
        filter.isArchived = { $ne: true };
      }
    }

    // Тимчасові накладні (CreatedOnTheBasis / переадресація / повернення) — за замовчуванням ховаємо
    const includeLastCreatedOnTheBasisNumber = searchParams.get('includeLastCreatedOnTheBasisNumber') === 'true';
    
    if (senderId) {
      // Підтримка кількох senderId через getAll параметр
      const getAllSenders = searchParams.get('getAllSenders') === 'true';
      const senderIds = searchParams.getAll('senderId');

      if (senderIds.length > 1 || getAllSenders) {
        // Якщо передано кілька senderId або getAllSenders=true, використовуємо $in
        const objectIds = senderIds.map(id => {
          try {
            return new ObjectId(id);
          } catch {
            return id;
          }
        });
        filter.senderId = { $in: objectIds };
      } else {
        // Спробуємо конвертувати в ObjectId, якщо це валідний ID
        try {
          const objectId = new ObjectId(senderId);
          filter.senderId = objectId;
        } catch (e) {
          // Якщо не валідний ObjectId, використовуємо як рядок
          filter.senderId = senderId;
        }
      }
    }
    
    if (isActual !== null && isActual !== undefined) {
      filter.isActual = isActual === 'true';
    }
    
    if (status) {
      filter.status = { $regex: status, $options: 'i' };
    }
    
    // Фільтр за номером ЕН (точне співпадіння або часткове)
    if (documentNumber) {
      filter.documentNumber = { $regex: documentNumber, $options: 'i' };
    }

    // Фільтр за OwnerDocumentNumber у сирих даних NP (для переадресованих/пов'язаних накладних)
    const ownerDocumentNumber = searchParams.get('ownerDocumentNumber');
    if (ownerDocumentNumber) {
      filter['additionalData.OwnerDocumentNumber'] = { $regex: ownerDocumentNumber, $options: 'i' };
    }

    // Приховуємо тимчасові прив'язані накладні зі загального списку:
    // 1) мають OwnerDocumentNumber (дочірня ЕН NP)
    // 2) їхній номер є lastCreatedOnTheBasisNumber іншої накладної
    // Не застосовуємо, якщо явно просять include, шукають за ownerDocumentNumber / ids / конкретним documentNumber
    if (
      !includeLastCreatedOnTheBasisNumber &&
      !ownerDocumentNumber &&
      !ids &&
      !documentNumber
    ) {
      const linkedNumbers = await Shipment.distinct('lastCreatedOnTheBasisNumber', {
        lastCreatedOnTheBasisNumber: { $exists: true, $nin: [null, ''] }
      });

      const temporaryFilters: any[] = [
        {
          $or: [
            { 'additionalData.OwnerDocumentNumber': { $exists: false } },
            { 'additionalData.OwnerDocumentNumber': null },
            { 'additionalData.OwnerDocumentNumber': '' }
          ]
        }
      ];

      if (linkedNumbers.length > 0) {
        temporaryFilters.push({ documentNumber: { $nin: linkedNumbers } });
      }

      filter.$and = [...(filter.$and || []), ...temporaryFilters];
    }
    
    const recipientFullName = searchParams.get('recipientFullName');
    if (recipientFullName) {
      filter.recipientFullName = { $regex: recipientFullName, $options: 'i' };
    }

    const recipientPhone = searchParams.get('recipientPhone');
    const recipientPhoneExact = searchParams.get('recipientPhoneExact'); // Для точного співпадіння (вхідні відправки)
    const incomingShipments = searchParams.get('incomingShipments') === 'true'; // Флаг для фільтрації вхідних відправок
    const outgoingShipments = searchParams.get('outgoingShipments') === 'true'; // Флаг для фільтрації вихідних відправок

    // Отримуємо всі номери телефонів відправників для фільтрації з використанням кешу
    let senderPhones: string[] = [];
    const now = Date.now();

    if (senderPhonesCache && (now - senderPhonesCache.timestamp) < SENDER_PHONES_CACHE_DURATION) {
      // Використовуємо кеш
      senderPhones = senderPhonesCache.phones;
    } else {
      // Оновлюємо кеш
      const { default: Sender } = await import('../models/Sender');
      const senders = await Sender.find({ phoneNumber: { $exists: true, $ne: '' } }).select('phoneNumber').lean();

      if (senders.length > 0) {
        senderPhones = senders
          .map((s: any) => s.phoneNumber ? s.phoneNumber.replace(/\D/g, '') : '')
          .filter((phone: string) => phone.length >= 10);
      }

      senderPhonesCache = {
        phones: senderPhones,
        timestamp: now
      };
    }

    // Фільтри incomingShipments/outgoingShipments комбінуються з пошуком за телефоном
    if (incomingShipments) {
      // Для вхідних відправок: PhoneRecipient співпадає з номером телефону відправника
      if (senderPhones.length > 0) {
        filter.recipientPhone = { $in: senderPhones };
      }
    } else if (outgoingShipments) {
      // Для вихідних: виключаємо телефони відправників І (за потреби) шукаємо за телефоном отримувача
      const phoneConditions: any[] = [];
      if (senderPhones.length > 0) {
        phoneConditions.push({ recipientPhone: { $nin: senderPhones } });
      }
      if (recipientPhoneExact) {
        const phoneDigits = recipientPhoneExact.replace(/\D/g, '');
        if (phoneDigits) {
          phoneConditions.push({ recipientPhone: phoneDigits });
        }
      } else if (recipientPhone) {
        const phoneDigits = recipientPhone.replace(/\D/g, '');
        if (phoneDigits) {
          phoneConditions.push({ recipientPhone: { $regex: phoneDigits, $options: 'i' } });
        }
      }
      if (phoneConditions.length === 1) {
        Object.assign(filter, phoneConditions[0]);
      } else if (phoneConditions.length > 1) {
        filter.$and = [...(filter.$and || []), ...phoneConditions];
      }
    } else if (recipientPhoneExact) {
      // Точне співпадіння для пошуку
      const phoneDigits = recipientPhoneExact.replace(/\D/g, '');
      if (phoneDigits) {
        filter.recipientPhone = phoneDigits;
      }
    } else if (recipientPhone) {
      // Часткове співпадіння для пошуку
      const phoneDigits = recipientPhone.replace(/\D/g, '');
      if (phoneDigits) {
        filter.recipientPhone = { $regex: phoneDigits, $options: 'i' };
      }
    }
    
    const recipientAddress = searchParams.get('recipientAddress');
    if (recipientAddress) {
      filter.recipientAddress = { $regex: recipientAddress, $options: 'i' };
    }
    
    // Фільтр за датою створення
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');
    
    if (dateFrom || dateTo) {
      // Створюємо об'єкт для фільтрації дати
      const dateFilter: any = {};
      
      if (dateFrom) {
        // Початок дня для dateFrom (формат YYYY-MM-DD)
        // Створюємо дату в локальному часовому поясі
        const [year, month, day] = dateFrom.split('-').map(Number);
        const fromDate = new Date(year, month - 1, day, 0, 0, 0, 0);
        dateFilter.$gte = fromDate;
      }
      
      if (dateTo) {
        // Кінець дня для dateTo (формат YYYY-MM-DD)
        // Створюємо дату в локальному часовому поясі
        const [year, month, day] = dateTo.split('-').map(Number);
        const toDate = new Date(year, month - 1, day, 23, 59, 59, 999);
        dateFilter.$lte = toDate;
      }
      
      // Фільтруємо за dateCreated, але якщо його немає, використовуємо createdAt
      // Використовуємо $or для перевірки обох полів
      const dateConditions: any[] = [];
      
      // Якщо є dateCreated, перевіряємо його
      const dateCreatedCondition: any = {
        dateCreated: {
          $exists: true,
          $ne: null,
          ...dateFilter
        }
      };
      dateConditions.push(dateCreatedCondition);
      
      // Якщо dateCreated відсутній або null, перевіряємо createdAt
      const createdAtCondition: any = {
        $or: [
          { dateCreated: { $exists: false } },
          { dateCreated: null }
        ],
        createdAt: dateFilter
      };
      dateConditions.push(createdAtCondition);
      
      // Додаємо умови дати до фільтру
      // Якщо вже є $or в filter (для дати), об'єднуємо умови через $and
      if (filter.$or) {
        filter.$and = [
          { $or: filter.$or },
          { $or: dateConditions }
        ];
        delete filter.$or;
      } else {
        filter.$or = dateConditions;
      }
    }
    
    // Фільтр прав доступу застосовуємо ДО пагінації:
    // інакше сторінка зі 100 відправлень може містити 0 дозволених,
    // і фронт показує «Відправлень не знайдено» при total > 0
    if (!canViewAllShipments && !isIdsRequest) {
      // Знаходимо всі замовлення, де поточний користувач є відповідальним
      const userSales = await Sale.find({
        responsibleUserId: currentUserId
      } as any).select('_id invoiceIds').lean();

      // Збираємо всі ID відправлень з цих замовлень
      const allowedShipmentIds = new Set<string>();
      userSales.forEach((sale: any) => {
        if (sale.invoiceIds && Array.isArray(sale.invoiceIds)) {
          sale.invoiceIds.forEach((invoiceId: any) => {
            const idStr = invoiceId?.toString?.() || String(invoiceId);
            allowedShipmentIds.add(idStr);
          });
        }
      });

      const allowedObjectIds = Array.from(allowedShipmentIds).map(id => {
        if (id.length === 24 && /^[0-9a-fA-F]{24}$/.test(id)) {
          try {
            return new ObjectId(id);
          } catch {
            return id;
          }
        }
        return id;
      });

      // filter._id тут не може бути встановлений (isIdsRequest виключено вище)
      filter._id = { $in: allowedObjectIds };
    }

    // Отримання загальної кількості для пагінації
    const total = await Shipment.countDocuments(filter);
    
    // Отримання відправлень з пагінацією
    // Якщо вказано 'ids', повертаємо всі результати без пагінації
    let shipments;
    const usePagination = !ids; // Використовувати пагінацію тільки якщо не вказано ids
    
    if (sortBy === 'dateCreated') {
      // Використовуємо aggregation pipeline для правильного сортування
      // Створюємо віртуальне поле для сортування, яке використовує dateCreated або createdAt
      const sortOrderValue = sortOrder === 'asc' ? 1 : -1;
      
      const pipeline: any[] = [
        { $match: filter },
        {
          $addFields: {
            sortDate: {
              $ifNull: ['$dateCreated', '$createdAt']
            }
          }
        },
        { $sort: { sortDate: sortOrderValue, _id: 1 } }
      ];
      
      // Додаємо пагінацію тільки якщо потрібно
      if (usePagination) {
        pipeline.push({ $skip: skip });
        pipeline.push({ $limit: limit });
      }
      
      // При inclusion-проєкції sortDate не потрапляє у вибірку автоматично
      pipeline.push({
        $project: fieldsParam
          ? fieldsParam.split(',').reduce((acc: Record<string, number>, field) => {
              const key = field.trim();
              if (key) acc[key] = 1;
              return acc;
            }, {})
          : { sortDate: 0 } // Видаляємо тимчасове поле з результату
      });
      
      shipments = await Shipment.aggregate(pipeline);
    } else {
      // Для інших полів використовуємо звичайне сортування
      const sort: any = {};
      sort[sortBy] = sortOrder === 'asc' ? 1 : -1;
      sort._id = 1; // стабільний tiebreaker для пагінації
      
      const query = Shipment.find(filter).sort(sort).lean();
      if (fieldsParam) {
        query.select(fieldsParam);
      }
      
      // Додаємо пагінацію тільки якщо потрібно
      if (usePagination) {
        query.skip(skip).limit(limit);
      }
      
      shipments = await query;
    }
    
    const currentPage = Math.floor(skip / limit) + 1;
    
    // Додаємо інформацію про замовлення та відповідальних для кожного відправлення
    if (!skipEnrichment && shipments && shipments.length > 0) {
      const shipmentIds = shipments.map((s: any) => s._id.toString());
      const shipmentObjectIds = shipments.map((s: any) => {
        try {
          return new ObjectId(s._id);
        } catch {
          return s._id;
        }
      });
      
      // Знаходимо всі замовлення, які містять ці відправлення
      // Шукаємо як за рядками, так і за ObjectId
      const sales = await Sale.find({
        $or: [
          { invoiceIds: { $in: shipmentIds } },
          { invoiceIds: { $in: shipmentObjectIds } }
        ]
      }).select('_id saleNumber invoiceIds responsibleUserId saleItems').lean();
      
      // Створюємо мапу: shipmentId -> [sales]
      const shipmentToSalesMap = new Map<string, any[]>();
      
      sales.forEach((sale: any) => {
        if (sale.invoiceIds && Array.isArray(sale.invoiceIds)) {
          sale.invoiceIds.forEach((invoiceId: any) => {
            // Конвертуємо invoiceId в рядок для порівняння
            let invoiceIdStr: string;
            if (invoiceId && typeof invoiceId === 'object' && invoiceId.toString) {
              invoiceIdStr = invoiceId.toString();
            } else {
              invoiceIdStr = String(invoiceId);
            }
            
            if (shipmentIds.includes(invoiceIdStr)) {
              if (!shipmentToSalesMap.has(invoiceIdStr)) {
                shipmentToSalesMap.set(invoiceIdStr, []);
              }
              shipmentToSalesMap.get(invoiceIdStr)!.push(sale);
            }
          });
        }
      });
      
      // Збираємо унікальні ID відповідальних користувачів
      const responsibleUserIds = new Set<string>();
      sales.forEach((sale: any) => {
        if (sale.responsibleUserId) {
          responsibleUserIds.add(sale.responsibleUserId.toString());
        }
      });
      
      // Завантажуємо інформацію про користувачів
      const users = await User.find({
        _id: { $in: Array.from(responsibleUserIds) }
      }).select('_id name').lean();
      
      const userMap = new Map<string, any>();
      users.forEach((user: any) => {
        userMap.set(user._id.toString(), user);
      });
      
      // Додаємо інформацію до кожного відправлення
      shipments = shipments.map((shipment: any) => {
        const shipmentIdStr = shipment._id.toString();
        const relatedSales = shipmentToSalesMap.get(shipmentIdStr) || [];

        const orderNumbers = relatedSales
          .map((sale: any) => sale.saleNumber)
          .filter((num: string) => num) // Видаляємо порожні значення
          .sort();

        // Перевіряємо, чи накладна використана для замін в якомусь замовленні
        const isReplacement = relatedSales.some((sale: any) => {
          if (sale.saleItems && Array.isArray(sale.saleItems)) {
            return sale.saleItems.some((item: any) =>
              item.replacementInvoiceId === shipmentIdStr
            );
          }
          return false;
        });

        // Знаходимо відповідального користувача (беремо першого знайденого)
        let responsibleUser = null;
        for (const sale of relatedSales) {
          if (sale.responsibleUserId) {
            const userIdStr = sale.responsibleUserId.toString();
            const user = userMap.get(userIdStr);
            if (user) {
              responsibleUser = {
                _id: user._id.toString(),
                name: user.name
              };
              break;
            }
          }
        }

        return {
          ...shipment,
          orderNumbers: orderNumbers.length > 0 ? orderNumbers : undefined,
          responsibleUser: responsibleUser || undefined,
          isReplacement: isReplacement || undefined
        };
      });
    }
    
    // Формуємо відповідь
    const response: any = { shipments };
    
    // Додаємо пагінацію тільки якщо вона використовувалась
    if (usePagination) {
      response.pagination = {
        page: currentPage,
        limit,
        total,
        pages: Math.ceil(total / limit)
      };
    }
    
    return NextResponse.json(response);
  } catch (error: any) {
    console.error('Помилка отримання відправлень:', error);
    return NextResponse.json(
      { error: 'Помилка отримання відправлень', details: error.message },
      { status: 500 }
    );
  }
}

// PATCH - оновити статус актуальності відправлення
export async function PATCH(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Перевірка дозволів
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    const { verifyToken } = await import('@/app/api/lib/auth');
    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }
    
    // Перевіряємо дозвіл на редагування або перегляд (для оновлення)
    // Перевірка ролі - адміністратори та супер-адміністратори мають повний доступ
    // Інші користувачі повинні мати відповідні дозволи
    let userRoles = getRolesFromPayload(decoded);
    let freshPermissions: any = decoded.permissions;
    const currentUserId = decoded.userId || decoded._id;

    // Завантажуємо актуальні roles/permissions з БД, бо JWT містить застарілий знімок
    try {
      const dbUser = await User.findById(currentUserId).select('roles role permissions').lean();
      if (dbUser) {
        userRoles = resolveUserRoles(dbUser);
        freshPermissions = dbUser.permissions;
      }
    } catch (e) {
      // У разі помилки використовуємо permissions з токена
    }

    const { canViewShipments, canEditShipments } = await import('@/app/lib/shipments-permissions');
    const hasEditPermission = canEditShipments(freshPermissions);
    const hasViewPermission = canViewShipments(freshPermissions);

    // Перевіряємо чи користувач може бачити всі відправки
    const viewScope = freshPermissions?.shipmentsViewScope;
    const canViewAllShipments =
      hasAnyRole(userRoles, ['super-admin', 'superadmin']) ||
      viewScope === 'all' ||
      (viewScope == null && hasAnyRole(userRoles, ['admin']));

    if (!hasAnyRole(userRoles, ['admin', 'super-admin', 'superadmin'])) {
      if (!hasEditPermission && !hasViewPermission) {
        return NextResponse.json({ error: 'Недостатньо дозволів для редагування відправлень' }, { status: 403 });
      }
    }
    
    const body = await request.json();
    const { shipmentId, isActual, isArchived } = body;
    
    if (!shipmentId) {
      return NextResponse.json(
        { error: 'ID відправлення обов\'язковий' },
        { status: 400 }
      );
    }
    
    const shipment = await Shipment.findById(shipmentId);
    
    if (!shipment) {
      return NextResponse.json(
        { error: 'Відправлення не знайдено' },
        { status: 404 }
      );
    }
    
    // Перевіряємо доступ до відправлення для не-адміністраторів
    if (!canViewAllShipments) {
      const shipmentIdStr = shipment._id.toString();
      
      // Знаходимо замовлення, де це відправлення використовується і користувач є відповідальним
      const userShipment = await Sale.findOne({
        invoiceIds: { $in: [shipmentIdStr, shipment._id] },
        responsibleUserId: currentUserId
      } as any).select('_id').lean();
      
      if (!userShipment) {
        return NextResponse.json(
          { error: 'Доступ до цього відправлення заборонено' },
          { status: 403 }
        );
      }
    }
    
    // Оновлюємо isActual, якщо передано
    if (isActual !== undefined) {
      shipment.isActual = isActual;
    }
    
    // Оновлюємо isArchived, якщо передано
    if (isArchived !== undefined) {
      // Перевіряємо унікальність номера документу між активними та архівованими
      if (isArchived === true) {
        // При архівуванні: перевіряємо, чи ця відправка додана до замовлень
        const shipmentIdStr = shipment._id.toString();
        const salesWithThisShipment = await Sale.find({
          invoiceIds: { $in: [shipmentIdStr, shipment._id] }
        }).select('_id saleNumber invoiceIds').lean();
        
        // Якщо відправка додана до замовлень, не видаляємо дублікати, щоб зберегти зв'язок
        // Видаляємо тільки ті дублікати, які не додані до замовлень
        if (salesWithThisShipment.length > 0) {
          // Знаходимо всі активні відправки з таким самим номером
          const duplicateShipments = await Shipment.find({
            _id: { $ne: shipment._id },
            documentNumber: shipment.documentNumber,
            isArchived: { $ne: true }
          }).select('_id').lean();
          
          // Перевіряємо, які з них додані до замовлень
          const duplicateIds = duplicateShipments.map(s => s._id.toString());
          const duplicatesInOrders = await Sale.find({
            invoiceIds: { $in: [...duplicateIds, ...duplicateShipments.map(s => s._id)] }
          }).select('invoiceIds').lean();
          
          // Збираємо ID дублікатів, які додані до замовлень
          const protectedIds = new Set<string>();
          duplicatesInOrders.forEach((sale: any) => {
            if (sale.invoiceIds && Array.isArray(sale.invoiceIds)) {
              sale.invoiceIds.forEach((invoiceId: any) => {
                const idStr = invoiceId?.toString?.() || String(invoiceId);
                if (duplicateIds.includes(idStr)) {
                  protectedIds.add(idStr);
                }
              });
            }
          });
          
          // Видаляємо тільки ті дублікати, які не додані до замовлень
          if (protectedIds.size < duplicateIds.length) {
            const idsToDelete = duplicateIds.filter(id => !protectedIds.has(id));
            if (idsToDelete.length > 0) {
              await Shipment.deleteMany({
                _id: { $in: idsToDelete.map(id => {
                  try {
                    return new ObjectId(id);
                  } catch {
                    return id;
                  }
                }) },
                documentNumber: shipment.documentNumber,
                isArchived: { $ne: true }
              });
            }
          }
        } else {
          // Якщо відправка не додана до замовлень, видаляємо всі дублікати як раніше
          await Shipment.deleteMany({
            _id: { $ne: shipment._id },
            documentNumber: shipment.documentNumber,
            isArchived: { $ne: true }
          });
        }
      } else if (isArchived === false) {
        // При розархівуванні: видаляємо всі інші архівовані відправки з таким самим номером
        // Але перевіряємо, чи вони не додані до замовлень
        const shipmentIdStr = shipment._id.toString();
        const archivedDuplicates = await Shipment.find({
          _id: { $ne: shipment._id },
          documentNumber: shipment.documentNumber,
          isArchived: true
        }).select('_id').lean();
        
        // Перевіряємо, які з архівованих дублікатів додані до замовлень
        const archivedIds = archivedDuplicates.map(s => s._id.toString());
        const archivedInOrders = await Sale.find({
          invoiceIds: { $in: [...archivedIds, ...archivedDuplicates.map(s => s._id)] }
        }).select('invoiceIds').lean();
        
        // Збираємо ID архівованих дублікатів, які додані до замовлень
        const protectedArchivedIds = new Set<string>();
        archivedInOrders.forEach((sale: any) => {
          if (sale.invoiceIds && Array.isArray(sale.invoiceIds)) {
            sale.invoiceIds.forEach((invoiceId: any) => {
              const idStr = invoiceId?.toString?.() || String(invoiceId);
              if (archivedIds.includes(idStr)) {
                protectedArchivedIds.add(idStr);
              }
            });
          }
        });
        
        // Видаляємо тільки ті архівовані дублікати, які не додані до замовлень
        if (protectedArchivedIds.size < archivedIds.length) {
          const idsToDelete = archivedIds.filter(id => !protectedArchivedIds.has(id));
          if (idsToDelete.length > 0) {
            await Shipment.deleteMany({
              _id: { $in: idsToDelete.map(id => {
                try {
                  return new ObjectId(id);
                } catch {
                  return id;
                }
              }) },
              documentNumber: shipment.documentNumber,
              isArchived: true
            });
          }
        } else if (archivedIds.length > 0) {
          // Якщо всі архівовані дублікати додані до замовлень, не видаляємо їх
        } else {
          // Якщо немає архівованих дублікатів, нічого не робимо
        }
        
        // Встановлюємо дату ручного розархівування, щоб не архівувати автоматично
        shipment.manuallyUnarchivedAt = new Date();
      } else if (isArchived === true) {
        // При архівуванні очищаємо дату ручного розархівування
        // Використовуємо $unset для видалення поля з бази даних
        shipment.manuallyUnarchivedAt = undefined;
      }
      
      shipment.isArchived = isArchived;
    }
    
    // Зберігаємо зміни
    await shipment.save();
    
    // Якщо manuallyUnarchivedAt було встановлено, переконаємося, що воно збережено
    if (isArchived === false && shipment.manuallyUnarchivedAt) {
      // Оновлюємо документ, щоб переконатися, що поле збережено
      const updateResult = await Shipment.updateOne(
        { _id: shipment._id },
        { $set: { manuallyUnarchivedAt: shipment.manuallyUnarchivedAt } }
      );
      
      // Перевіряємо, чи поле дійсно збережено
      const savedShipment = await Shipment.findById(shipment._id);
      
      // Оновлюємо об'єкт shipment для повернення
      if (savedShipment) {
        shipment.manuallyUnarchivedAt = savedShipment.manuallyUnarchivedAt;
      }
    } else if (isArchived === true) {
      // Видаляємо поле при архівуванні
      await Shipment.updateOne(
        { _id: shipment._id },
        { $unset: { manuallyUnarchivedAt: "" } }
      );
      shipment.manuallyUnarchivedAt = undefined;
    }
    
    return NextResponse.json(shipment);
  } catch (error: any) {
    console.error('Помилка оновлення відправлення:', error);
    return NextResponse.json(
      { error: 'Помилка оновлення відправлення', details: error.message },
      { status: 500 }
    );
  }
}

