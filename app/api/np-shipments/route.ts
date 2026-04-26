import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import Sender from '../models/Sender';
import Shipment from '../models/Shipment';
import Sale from '../models/Sale';
import { ObjectId } from 'mongodb';

// Функція для перевірки валідності дати
function isValidDate(date: any): boolean {
  if (!date) return false;
  const d = new Date(date);
  return d instanceof Date && !isNaN(d.getTime());
}

// Функція для парсингу дати з різних форматів Nova Poshta API
function parseDate(dateValue: any): Date | null {
  if (!dateValue) return null;
  
  // Якщо це вже Date об'єкт
  if (dateValue instanceof Date) {
    return isValidDate(dateValue) ? dateValue : null;
  }
  
  // Якщо це рядок
  if (typeof dateValue === 'string') {
    const trimmed = dateValue.trim();
    if (!trimmed || trimmed === '') return null;
    
    // Формат DD-MM-YYYY HH:mm:ss (наприклад, '15-11-2025 12:48:45')
    const ddmmyyyyMatch = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/);
    if (ddmmyyyyMatch) {
      const [, day, month, year, hour = '0', minute = '0', second = '0'] = ddmmyyyyMatch;
      const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(minute), parseInt(second));
      return isValidDate(date) ? date : null;
    }
    
    // Формат YYYY-MM-DD HH:mm:ss (наприклад, '2025-11-16 09:39:48')
    const yyyymmddMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/);
    if (yyyymmddMatch) {
      const [, year, month, day, hour = '0', minute = '0', second = '0'] = yyyymmddMatch;
      const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(minute), parseInt(second));
      return isValidDate(date) ? date : null;
    }
    
    // Формат DD.MM.YYYY HH:mm (наприклад, '09:39 16.11.2025')
    const ddmmyyyyDotMatch = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (ddmmyyyyDotMatch) {
      const [, day, month, year, hour = '0', minute = '0', second = '0'] = ddmmyyyyDotMatch;
      const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(minute), parseInt(second));
      return isValidDate(date) ? date : null;
    }
    
    // Спробуємо стандартний парсинг
    const date = new Date(trimmed);
    if (isValidDate(date)) {
      return date;
    }
  }
  
  return null;
}

// Функція для обробки та збереження відправлень
async function processShipments(allShipments: any[], sender: any) {
  const savedShipments = [];
  const updatedShipments = [];
  
  console.log(`Починаємо обробку ${allShipments.length} відправлень...`);
  
  for (const shipmentData of allShipments) {
    // Витягуємо дані з TrackingDocument API
    const docNumber = shipmentData.Number || shipmentData.DocumentNumber || shipmentData.IntDocNumber || '';
    const docRef = shipmentData.DocumentRef || shipmentData.Ref || '';
    
    // Якщо немає documentNumber, пропускаємо
    if (!docNumber || docNumber.trim() === '') {
      console.log('Пропущено відправлення без номера документа');
      continue;
    }
    
    // Якщо немає documentRef, генеруємо його
    const finalDocRef = docRef || `temp_${docNumber}_${Date.now()}`;
    
    // Витягуємо дату створення з різних можливих полів API
    // TrackingDocument API може повертати дату під різними назвами
    const dateCreatedValue = shipmentData.DateCreated || 
                             shipmentData.Date || 
                             shipmentData.CreatedDate || 
                             shipmentData.DateTimeCreated ||
                             shipmentData.CreationDate ||
                             shipmentData.DateTime ||
                             shipmentData.DateCreatedEW ||
                             shipmentData.DateCreatedEW ||
                             shipmentData.DateTimeCreatedEW;
    
    // Логуємо для діагностики
    if (process.env.NODE_ENV === 'development') {
      const allDateKeys = Object.keys(shipmentData).filter(k => 
        k.toLowerCase().includes('date') || 
        k.toLowerCase().includes('created') ||
        k.toLowerCase().includes('time')
      );
      console.log(`Діагностика dateCreated для ${docNumber}:`, {
        DateCreated: shipmentData.DateCreated,
        Date: shipmentData.Date,
        CreatedDate: shipmentData.CreatedDate,
        DateTimeCreated: shipmentData.DateTimeCreated,
        CreationDate: shipmentData.CreationDate,
        DateTime: shipmentData.DateTime,
        DateCreatedEW: shipmentData.DateCreatedEW,
        DateTimeCreatedEW: shipmentData.DateTimeCreatedEW,
        dateCreatedValue: dateCreatedValue,
        allDateKeys: allDateKeys,
        allDateValues: allDateKeys.reduce((acc, key) => {
          acc[key] = shipmentData[key];
          return acc;
        }, {} as Record<string, any>)
      });
    }
    
    // Перевіряємо, чи номер накладної додано до правильного відправника
    // Якщо дані отримувача порожні або некоректні, це означає, що номер додано не до того відправника
    const isDataValid = shipmentData.RecipientFullName && 
                       shipmentData.RecipientFullName.trim() !== '' &&
                       shipmentData.PhoneRecipient && 
                       shipmentData.PhoneRecipient.trim() !== '' &&
                       (shipmentData.AnnouncedPrice || 0) > 0;
    
    if (!isDataValid) {
      console.log(`УВАГА: Номер накладної ${docNumber} має некоректні дані отримувача (ПІБ: "${shipmentData.RecipientFullName}", Телефон: "${shipmentData.PhoneRecipient}", Вартість: ${shipmentData.AnnouncedPrice || 0}). Можливо, номер додано не до правильного відправника.`);
      // Пропускаємо це відправлення - не додаємо до бази
      console.log(`Пропускаємо відправлення ${docNumber} через некоректні дані`);
      continue;
    }
    
    // Формуємо документ для збереження з усіма полями TrackingDocument API
    const shipmentDoc: any = {
      senderId: sender._id,
      senderName: sender.name,
      documentNumber: docNumber,
      documentRef: finalDocRef,
      status: shipmentData.Status || shipmentData.StatusName || 'Невідомий',
      statusCode: shipmentData.StatusCode || 0,
      isActual: true,
      isArchived: false,
      // Основні поля
      recipientFullName: shipmentData.RecipientFullName || '',
      recipientFullNameEW: shipmentData.RecipientFullNameEW || '',
      recipientPhone: shipmentData.PhoneRecipient || shipmentData.RecipientPhone || '',
      cityRecipient: shipmentData.CityRecipient || '',
      cityRecipientRef: shipmentData.CityRecipientRef || '',
      recipientAddress: shipmentData.RecipientAddress || '',
      warehouseRecipient: shipmentData.WarehouseRecipient || '',
      warehouseRecipientNumber: shipmentData.WarehouseRecipientNumber || '',
      warehouseRecipientRef: shipmentData.WarehouseRecipientRef || '',
      senderFullName: shipmentData.SenderFullName || '',
      senderFullNameEW: shipmentData.SenderFullNameEW || '',
      senderPhone: shipmentData.SenderPhone || '',
      citySender: shipmentData.CitySender || '',
      citySenderRef: shipmentData.CitySenderRef || '',
      senderAddress: shipmentData.SenderAddress || '',
      warehouseSender: shipmentData.WarehouseSender || '',
      warehouseSenderRef: shipmentData.WarehouseSenderRef || '',
      // Фінансові поля
      cost: shipmentData.CostOnSite || shipmentData.Cost || 0,
      announcedPrice: shipmentData.AnnouncedPrice || 0,
      redeliverySum: shipmentData.RedeliverySum || 0,
      afterpaymentOnGoodsCost: shipmentData.AfterpaymentOnGoodsCost || 0,
      documentCost: shipmentData.DocumentCost || 0,
      storagePrice: shipmentData.StoragePrice || 0,
      // Дати (з валідацією) - використовуємо знайдене значення dateCreatedValue з правильним парсингом
      dateCreated: parseDate(dateCreatedValue),
      dateLastModified: parseDate(shipmentData.DateLastModified),
      recipientDateTime: parseDate(shipmentData.RecipientDateTime),
      datePayedKeeping: parseDate(shipmentData.DatePayedKeeping),
      dateReturnCargo: parseDate(shipmentData.DateReturnCargo),
      lastTransactionDateTimeGM: parseDate(shipmentData.LastTransactionDateTimeGM),
      estimatedDeliveryDate: parseDate(shipmentData.EstimatedDeliveryDate),
      // Інші поля
      cargoDescription: shipmentData.CargoDescription || '',
      weight: shipmentData.Weight || 0,
      seatsAmount: shipmentData.SeatsAmount || 1,
      payerType: shipmentData.PayerType || '',
      paymentMethod: shipmentData.PaymentMethod || '',
      redelivery: shipmentData.Redelivery || false,
      additionalInformationEW: shipmentData.AdditionalInformationEW || '',
      lastCreatedOnTheBasisNumber: shipmentData.LastCreatedOnTheBasisNumber || '',
      lastTransactionStatusGM: shipmentData.LastTransactionStatusGM || '',
      additionalData: shipmentData // Зберігаємо всі додаткові дані
    };
    
    try {
      // Якщо архівне відправлення прив'язане до замовлення — оновлюємо його тут, інакше синхронізація
      // не знаходить запис (архів виключено з findOne нижче), видаляє його в гілці «нове» і створює
      // новий _id — у sale.invoiceIds лишається мертвий ID («Не знайдено» у продажах).
      let forceUpdateArchivedLinkedToOrder = false;
      // Перевіряємо, чи існує вже таке відправлення для цього відправника (включаючи автоматично архівовані)
      // Вручну архівовані відправлення не оновлюємо
      // ВАЖЛИВО: Перевіряємо senderId, щоб уникнути перезапису даних між відправниками
      let existingShipment = await Shipment.findOne({
        $and: [
          {
            senderId: sender._id // Перевіряємо, що відправлення належить саме цьому відправнику
          },
          {
            $or: [
              { documentRef: finalDocRef },
              { documentNumber: docNumber }
            ]
          },
          {
            $or: [
              { isArchived: { $ne: true } }, // Активні відправлення
              { 
                isArchived: true, 
                manuallyUnarchivedAt: { $exists: true } // Розархівовані вручну
              }
            ]
          }
        ]
      });

      if (!existingShipment) {
        const archivedMatch = await Shipment.findOne({
          $and: [
            { senderId: sender._id },
            {
              $or: [
                { documentRef: finalDocRef },
                { documentNumber: docNumber }
              ]
            },
            { isArchived: true },
            { manuallyUnarchivedAt: { $exists: false } }
          ]
        });
        if (archivedMatch) {
          const sid = archivedMatch._id.toString();
          const linkedToOrder = await Sale.exists({
            invoiceIds: { $in: [sid, archivedMatch._id] }
          });
          if (linkedToOrder) {
            existingShipment = archivedMatch;
            forceUpdateArchivedLinkedToOrder = true;
          }
        }
      }
      
      if (existingShipment) {
        // Перевіряємо, чи номер накладної додано до правильного відправника
        // Якщо дані отримувача порожні або некоректні, це означає, що номер додано не до того відправника
        const currentDataValid = existingShipment.recipientFullName && 
                               existingShipment.recipientFullName.trim() !== '' &&
                               existingShipment.recipientPhone && 
                               existingShipment.recipientPhone.trim() !== '' &&
                               (existingShipment.announcedPrice || 0) > 0;
        
        // Якщо поточні дані некоректні, але нові дані коректні, оновлюємо
        // Якщо поточні дані коректні, але нові дані некоректні, не оновлюємо
        if (!currentDataValid && isDataValid) {
          console.log(`Оновлюємо відправлення ${docNumber}: дані були некоректними, тепер коректні`);
        } else if (currentDataValid && !isDataValid) {
          console.log(`Пропускаємо оновлення відправлення ${docNumber}: поточні дані коректні, нові дані некоректні`);
          // Пропускаємо оновлення, але все одно додаємо до лічильників
          updatedShipments.push(existingShipment);
          continue;
        } else if (!currentDataValid && !isDataValid) {
          // Обидва набори даних некоректні - шукаємо коректні дублікати в інших відправниках
          const duplicateShipments = await Shipment.find({
            documentNumber: docNumber,
            senderId: { $ne: sender._id } // Шукаємо в інших відправниках
          }).select('senderId senderName recipientFullName recipientPhone announcedPrice').lean();
          
          if (duplicateShipments.length > 0) {
            console.log(`⚠️ ПОПЕРЕДЖЕННЯ: Поточні дані некоректні, шукаємо коректні дублікати для ${docNumber}:`);
            
            // Шукаємо коректні дублікати
            const validDuplicates = duplicateShipments.filter((dup: any) => {
              const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                   dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                   (dup.announcedPrice || 0) > 0;
              return dupDataValid;
            });
            
            if (validDuplicates.length > 0) {
              console.log(`✅ Знайдено ${validDuplicates.length} коректних дублікат(ів), видаляємо поточний некоректний запис:`);
              console.log(`  - Видаляємо: Відправник ${sender.name} (ID: ${sender._id}), Номер ${docNumber}`);
              
              // Видаляємо поточний некоректний запис
              await Shipment.deleteOne({ _id: existingShipment._id });
              
              validDuplicates.forEach((dup: any) => {
                console.log(`  - Залишаємо: Відправник ${dup.senderName} (ID: ${dup.senderId}), Дані коректні: ✅`);
              });
              
              // Пропускаємо подальше оновлення цього запису
              continue;
            } else {
              console.log(`❌ Коректних дублікатів не знайдено, залишаємо поточний некоректний запис`);
            }
          }
        }
        
        // Оновлюємо існуюче відправлення (але не перезаписуємо, якщо воно вручну архівоване)
        // Автоматично архівовані відправлення все ще оновлюємо
        // Виняток: архівне, прив'язане до замовлення — завжди оновлюємо, щоб не втрачати _id у invoiceIds
        if (!existingShipment.isArchived || existingShipment.manuallyUnarchivedAt || forceUpdateArchivedLinkedToOrder) {
          // Перевіряємо, чи існують дублікати в інших відправниках
          const duplicateShipments = await Shipment.find({
            documentNumber: docNumber,
            senderId: { $ne: sender._id } // Шукаємо в інших відправниках
          }).select('senderId senderName recipientFullName recipientPhone announcedPrice').lean();
          
          if (duplicateShipments.length > 0) {
            console.log(`⚠️ ПОПЕРЕДЖЕННЯ: Знайдено ${duplicateShipments.length} дублікат(ів) номеру накладної ${docNumber} в інших відправниках при оновленні:`);
            duplicateShipments.forEach((dup: any) => {
              const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                   dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                   (dup.announcedPrice || 0) > 0;
              console.log(`  - Відправник: ${dup.senderName} (ID: ${dup.senderId}), Дані коректні: ${dupDataValid ? '✅' : '❌'}`);
            });
            
            // Пропонуємо видалити некоректні дублікати
            const invalidDuplicates = duplicateShipments.filter((dup: any) => {
              const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                   dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                   (dup.announcedPrice || 0) > 0;
              return !dupDataValid;
            });
            
            if (invalidDuplicates.length > 0) {
              console.log(`🗑️ Знайдено ${invalidDuplicates.length} дублікат(ів) з некоректними даними для видалення:`);
              invalidDuplicates.forEach((dup: any) => {
                console.log(`  - Відправник: ${dup.senderName}, Номер: ${docNumber}, ID: ${dup._id}`);
              });
              
              // Видаляємо некоректні дублікати
              await Shipment.deleteMany({
                _id: { $in: invalidDuplicates.map((dup: any) => dup._id) }
              });
              
              console.log(`✅ Видалено ${invalidDuplicates.length} дублікат(ів) з некоректними даними`);
            } else {
              console.log(`ℹ️ Всі дублікати мають коректні дані, нічого не видаляємо`);
            }
          }
          // Перевіряємо, чи відправка має статус "Відмова від отримання"
          const currentStatus = (existingShipment.status || '').trim().toLowerCase();
          const isRefusalStatus = currentStatus === 'відмова від отримання' || currentStatus.includes('відмова від отримання');
          
          // Зберігаємо оригінальні дані отримувача перед оновленням
          // Це потрібно, щоб не перезаписати їх, якщо вони змінилися через повернення
          const originalRecipientData = {
            recipientFullName: existingShipment.recipientFullName,
            recipientFullNameEW: existingShipment.recipientFullNameEW,
            recipientPhone: existingShipment.recipientPhone,
            cityRecipient: existingShipment.cityRecipient,
            recipientAddress: existingShipment.recipientAddress,
            warehouseRecipient: existingShipment.warehouseRecipient,
            warehouseRecipientNumber: existingShipment.warehouseRecipientNumber
          };
          
          // Зберігаємо оригінальну dateCreated, якщо вона вже є (не перезаписуємо дату створення ЕН)
          const originalDateCreated = existingShipment.dateCreated;
          
          // Якщо відправка має статус "Відмова від отримання", не оновлюємо дані отримувача
          if (isRefusalStatus) {
            // Видаляємо поля отримувача з shipmentDoc перед оновленням
            const recipientFields = ['recipientFullName', 'recipientFullNameEW', 'recipientPhone', 'cityRecipient', 'recipientAddress', 'warehouseRecipient', 'warehouseRecipientNumber'];
            recipientFields.forEach(field => {
              delete shipmentDoc[field];
            });
            
            if (process.env.NODE_ENV === 'development') {
              console.log(`Заборонено оновлення даних отримувача для накладної ${docNumber} зі статусом "Відмова від отримання"`);
            }
          }
          
          const docForAssign =
            forceUpdateArchivedLinkedToOrder
              ? (() => {
                  const d = { ...shipmentDoc };
                  delete d.isArchived;
                  return d;
                })()
              : shipmentDoc;
          Object.assign(existingShipment, docForAssign);
          
          // Якщо відправка має статус "Відмова від отримання", відновлюємо оригінальні дані отримувача
          if (isRefusalStatus) {
            existingShipment.recipientFullName = originalRecipientData.recipientFullName;
            existingShipment.recipientFullNameEW = originalRecipientData.recipientFullNameEW;
            existingShipment.recipientPhone = originalRecipientData.recipientPhone;
            existingShipment.cityRecipient = originalRecipientData.cityRecipient;
            existingShipment.recipientAddress = originalRecipientData.recipientAddress;
            existingShipment.warehouseRecipient = originalRecipientData.warehouseRecipient;
            existingShipment.warehouseRecipientNumber = originalRecipientData.warehouseRecipientNumber;
          }
          
          // Якщо dateCreated з API валідна, використовуємо її, інакше залишаємо оригінальну
          if (shipmentDoc.dateCreated && isValidDate(shipmentDoc.dateCreated)) {
            existingShipment.dateCreated = shipmentDoc.dateCreated;
          } else if (originalDateCreated) {
            existingShipment.dateCreated = originalDateCreated;
          }
          
          // Перевіряємо, чи не змінилися дані отримувача через повернення
          // Ця логіка не застосовується для статусу "Відмова від отримання" (вже заборонили оновлення вище)
          if (!isRefusalStatus) {
            // Якщо отримувач з API збігається з відправником оригінальної накладної,
            // це означає, що дані змінилися через повернення, і ми повинні відновити оригінальні дані
            const apiRecipientFullName = (shipmentDoc.recipientFullName || '').trim().toLowerCase();
            const apiRecipientFullNameEW = (shipmentDoc.recipientFullNameEW || '').trim().toLowerCase();
            const apiRecipientPhone = (shipmentDoc.recipientPhone || '').trim().replace(/\s+/g, '');
            const originalSenderFullName = (existingShipment.senderFullName || '').trim().toLowerCase();
            const originalSenderFullNameEW = (existingShipment.senderFullNameEW || '').trim().toLowerCase();
            const originalSenderPhone = (existingShipment.senderPhone || '').trim().replace(/\s+/g, '');
            
            // Якщо отримувач з API збігається з відправником (за ім'ям або телефоном), відновлюємо оригінальні дані отримувача
            const recipientMatchesSender = (
              (apiRecipientFullName && originalSenderFullName && apiRecipientFullName === originalSenderFullName) ||
              (apiRecipientFullNameEW && originalSenderFullNameEW && apiRecipientFullNameEW === originalSenderFullNameEW) ||
              (apiRecipientPhone && originalSenderPhone && apiRecipientPhone === originalSenderPhone)
            );
            
            if (recipientMatchesSender && originalRecipientData.recipientFullName) {
              // Відновлюємо оригінальні дані отримувача
              existingShipment.recipientFullName = originalRecipientData.recipientFullName;
              existingShipment.recipientFullNameEW = originalRecipientData.recipientFullNameEW || existingShipment.recipientFullNameEW;
              existingShipment.recipientPhone = originalRecipientData.recipientPhone || existingShipment.recipientPhone;
              existingShipment.cityRecipient = originalRecipientData.cityRecipient || existingShipment.cityRecipient;
              existingShipment.recipientAddress = originalRecipientData.recipientAddress || existingShipment.recipientAddress;
              existingShipment.warehouseRecipient = originalRecipientData.warehouseRecipient || existingShipment.warehouseRecipient;
              existingShipment.warehouseRecipientNumber = originalRecipientData.warehouseRecipientNumber || existingShipment.warehouseRecipientNumber;
              
              if (process.env.NODE_ENV === 'development') {
                console.log(`Відновлено оригінальні дані отримувача для накладної ${docNumber} після повернення`);
              }
            }
          }
          
          // Автоматичне архівування для певних статусів
          // Використовуємо точне співпадіння статусу (тільки "Відправлення отримано" або "Відмова від отримання")
          const status = (existingShipment.status || '').trim().toLowerCase();
          const wasArchived = existingShipment.isArchived;
          if (status === 'відправлення отримано' && existingShipment.recipientDateTime) {
            // Автоматично архівуємо "Відправлення отримано" через 7 днів після дати отримання
            const recipientDate = new Date(existingShipment.recipientDateTime);
            const now = new Date();
            const daysSinceReceipt = Math.floor((now.getTime() - recipientDate.getTime()) / (1000 * 60 * 60 * 24));
            if (daysSinceReceipt >= 7) {
              existingShipment.isArchived = true;
            }
          } else if (status === 'відмова від отримання' && existingShipment.recipientDateTime) {
            // Автоматично архівуємо "Відмова від отримання" з датою отримання
            existingShipment.isArchived = true;
          }
          
          // Якщо відправка була архівована (автоматично або вручну), видаляємо всі активні дублікати
          // Але не видаляємо ті, які додані до замовлень
          if (existingShipment.isArchived && !wasArchived) {
            // Перевіряємо, чи ця відправка додана до замовлень
            const shipmentIdStr = existingShipment._id.toString();
            const salesWithThisShipment = await Sale.find({
              invoiceIds: { $in: [shipmentIdStr, existingShipment._id] }
            }).select('_id saleNumber invoiceIds').lean();
            
            // Знаходимо всі активні відправки з таким самим номером
            const duplicateShipments = await Shipment.find({
              _id: { $ne: existingShipment._id },
              documentNumber: docNumber,
              isArchived: { $ne: true }
            }).select('_id').lean();
            
            if (duplicateShipments.length > 0) {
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
                    documentNumber: docNumber,
                    isArchived: { $ne: true }
                  });
                }
              }
            }
          }
          
          await existingShipment.save();
          updatedShipments.push(existingShipment);
          console.log(`Оновлено відправлення: ${docNumber}, dateCreated: ${existingShipment.dateCreated}, isArchived: ${existingShipment.isArchived}`);
        } else {
          const skipReason = existingShipment.isArchived && !existingShipment.manuallyUnarchivedAt ? 
            'вручну архівоване (пропускаємо)' : 
            'інша причина (пропускаємо)';
          console.log(`Пропущено відправлення: ${docNumber} (${skipReason})`);
        }
      } else {
        // Перевіряємо, чи не існує вручну архівоване відправлення з таким номером для цього ж відправника
        // Автоматично архівовані відправлення можна замінити на нові активні
        // ВАЖЛИВО: Перевіряємо senderId, щоб не видаляти відправлення інших відправників
        const manuallyArchivedShipment = await Shipment.findOne({
          senderId: sender._id, // Перевіряємо, що відправлення належить саме цьому відправнику
          $or: [
            { documentRef: finalDocRef },
            { documentNumber: docNumber }
          ],
          isArchived: true,
          manuallyUnarchivedAt: { $exists: false } // Тільки вручну архівовані
        });
        
        let skipNewShipmentLinkedArchive = false;
        if (manuallyArchivedShipment) {
          const archivedSameDoc = await Shipment.find({
            senderId: sender._id,
            $or: [
              { documentRef: finalDocRef },
              { documentNumber: docNumber }
            ],
            isArchived: true,
            manuallyUnarchivedAt: { $exists: false }
          })
            .select('_id')
            .lean();
          const idVariantsForSales = archivedSameDoc.flatMap((c: { _id: any }) => [
            c._id.toString(),
            c._id
          ]);
          const archivedLinkedToOrder =
            idVariantsForSales.length > 0 &&
            (await Sale.exists({ invoiceIds: { $in: idVariantsForSales } }));

          if (!archivedLinkedToOrder) {
            console.log(`Знайдено вручну архівоване відправлення з номером ${docNumber} для відправника ${sender.name}, видаляємо його перед створенням нової активної відправки`);
            await Shipment.deleteMany({
              senderId: sender._id,
              $or: [
                { documentRef: finalDocRef },
                { documentNumber: docNumber }
              ],
              isArchived: true,
              manuallyUnarchivedAt: { $exists: false }
            });
          } else {
            skipNewShipmentLinkedArchive = true;
            if (process.env.NODE_ENV === 'development') {
              console.log(
                `Пропущено видалення та створення нової відправки ${docNumber}: архівний запис прив'язаний до замовлення (зберігаємо _id у invoiceIds)`
              );
            }
          }
        }

        if (skipNewShipmentLinkedArchive) {
          continue;
        }
        
        // Створюємо нове відправлення
        // Спочатку перевіряємо, чи існують дублікати в інших відправників
        const duplicateShipments = await Shipment.find({
          documentNumber: docNumber,
          senderId: { $ne: sender._id } // Шукаємо в інших відправниках
        }).select('senderId senderName recipientFullName recipientPhone announcedPrice').lean();
        
        if (duplicateShipments.length > 0) {
          console.log(`⚠️ ПОПЕРЕДЖЕННЯ: Знайдено ${duplicateShipments.length} дублікат(ів) номеру накладної ${docNumber} в інших відправниках:`);
          duplicateShipments.forEach((dup: any) => {
            const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                 dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                 (dup.announcedPrice || 0) > 0;
            console.log(`  - Відправник: ${dup.senderName} (ID: ${dup.senderId}), Дані коректні: ${dupDataValid ? '✅' : '❌'}`);
          });
          
          // Видаляємо дублікати з інших відправників, якщо їхні дані некоректні, а нові коректні
          if (isDataValid) {
            const invalidDuplicates = duplicateShipments.filter((dup: any) => {
              const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                   dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                   (dup.announcedPrice || 0) > 0;
              return !dupDataValid;
            });
            
            if (invalidDuplicates.length > 0) {
              console.log(`🗑️ Видаляємо ${invalidDuplicates.length} дублікат(ів) з некоректними даними для відправника ${sender.name}`);
              await Shipment.deleteMany({
                _id: { $in: invalidDuplicates.map((dup: any) => dup._id) }
              });
            }
          }
        }
        
        // Важливо: dateCreated має бути датою створення ЕН з API, а не датою додавання в базу
        // Видаляємо dateCreated з shipmentDoc, якщо воно невалідне, щоб Mongoose не встановлював значення за замовчуванням
        if (!shipmentDoc.dateCreated) {
          delete shipmentDoc.dateCreated;
        }
        
        const newShipment = new Shipment(shipmentDoc);
        
        // Якщо dateCreated валідна, встановлюємо її явно після створення об'єкта
        if (shipmentDoc.dateCreated) {
          newShipment.dateCreated = shipmentDoc.dateCreated;
        } else {
          // Якщо дата невалідна, встановлюємо null (не undefined, щоб Mongoose не встановлював значення за замовчуванням)
          newShipment.dateCreated = null;
        }
        
        // Автоматичне архівування для нових відправлень з певними статусами
        // Використовуємо точне співпадіння статусу (тільки "Відправлення отримано" або "Відмова від отримання")
        const status = (newShipment.status || '').trim().toLowerCase();
        if (status === 'відправлення отримано' && newShipment.recipientDateTime) {
          // Автоматично архівуємо "Відправлення отримано" через 7 днів після дати отримання
          const recipientDate = new Date(newShipment.recipientDateTime);
          const now = new Date();
          const daysSinceReceipt = Math.floor((now.getTime() - recipientDate.getTime()) / (1000 * 60 * 60 * 24));
          if (daysSinceReceipt >= 7) {
            newShipment.isArchived = true;
          }
        } else if (status === 'відмова від отримання' && newShipment.recipientDateTime) {
          // Автоматично архівуємо "Відмова від отримання" з датою отримання
          newShipment.isArchived = true;
        }
        
        // Якщо нова відправка має бути архівована, перевіряємо унікальність
        // Видаляємо всі активні відправки з таким самим номером для цього ж відправника
        // ВАЖЛИВО: Перевіряємо senderId, щоб не видаляти відправлення інших відправників
        if (newShipment.isArchived) {
          await Shipment.deleteMany({
            senderId: sender._id, // Видаляємо тільки відправлення цього відправника
            documentNumber: docNumber,
            isArchived: { $ne: true }
          });
        }
        
        await newShipment.save();
        savedShipments.push(newShipment);
        console.log(`Збережено нове відправлення: ${docNumber}`, {
          dateCreatedFromAPI: shipmentDoc.dateCreated,
          dateCreatedValue: dateCreatedValue,
          dateCreatedInDB: newShipment.dateCreated,
          createdAt: newShipment.createdAt,
          isValid: shipmentDoc.dateCreated ? isValidDate(shipmentDoc.dateCreated) : false,
          dataValid: isDataValid ? '✅' : '❌'
        });
        
        // Якщо дані коректні, перевіряємо, чи не потрібно видалити некоректні дублікати
        if (isDataValid && duplicateShipments.length > 0) {
          const invalidDuplicates = duplicateShipments.filter((dup: any) => {
            const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                 dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                 (dup.announcedPrice || 0) > 0;
            return !dupDataValid;
          });
          
          if (invalidDuplicates.length > 0) {
            console.log(`🗑️ Видалено ${invalidDuplicates.length} дублікат(ів) з некоректними даними після створення коректного відправлення для ${sender.name}`);
          }
        }
      }
    } catch (err: any) {
      console.error('Помилка збереження відправлення:', {
        error: err.message,
        documentNumber: docNumber,
        documentRef: finalDocRef
      });
    }
  }
  
  // Оновлюємо час останньої синхронізації
  sender.lastSyncAt = new Date();
  await sender.save();
  
  return NextResponse.json({
    success: true,
    message: `Завантажено ${allShipments.length} відправлень`,
    saved: savedShipments.length,
    updated: updatedShipments.length,
    total: allShipments.length
  });
}

// POST - отримати відправлення з Nova Poshta API
export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Перевірка, чи це внутрішній виклик (для автоматичної синхронізації)
    const isInternalRequest = request.headers.get('X-Internal-Request') === 'true';
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET || 'default-secret-change-in-production';
    
    if (isInternalRequest && authHeader) {
      const token = authHeader.replace('Bearer ', '');
      if (token === cronSecret) {
        // Це внутрішній виклик з правильним секретом, пропускаємо перевірку автентифікації
      } else {
        return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
      }
    } else {
      // Звичайна перевірка дозволів для користувачів
      const token = request.cookies.get('token')?.value;
      if (!token) {
        return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
      }
      
      const { verifyToken } = await import('../lib/auth');
      const decoded = await verifyToken(token);
      if (!decoded) {
        return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
      }
      
      // Перевіряємо дозвіл на редагування або перегляд (синхронізація доступна для обох)
      const hasEditPermission = (decoded.permissions as any)?.shipmentsEdit || (decoded.permissions as any)?.shipments;
      const hasViewPermission = (decoded.permissions as any)?.shipmentsView || (decoded.permissions as any)?.shipments;
      if (!hasEditPermission && !hasViewPermission) {
        return NextResponse.json({ error: 'Недостатньо дозволів' }, { status: 403 });
      }
    }
    
    const { senderId, dateFrom, dateTo, page = 1, limit = 50, documentNumbers, documentRefs, useTrackingDocument } = await request.json();
    
    if (!senderId) {
      return NextResponse.json(
        { error: 'ID відправника обов\'язковий' },
        { status: 400 }
      );
    }
    
    const sender = await Sender.findById(senderId);
    
    if (!sender) {
      return NextResponse.json(
        { error: 'Відправника не знайдено' },
        { status: 404 }
      );
    }
    
    if (!sender.isActive) {
      return NextResponse.json(
        { error: 'Відправник неактивний' },
        { status: 400 }
      );
    }
    
    // Визначаємо, які номери документів використовувати
    // Логіка: якщо в запиті передано documentNumbers, використовуємо їх (пріоритет)
    // Інакше використовуємо номери з відправника
    let numbersToSync: string[] = [];
    let isFullSync = false; // Чи це синхронізація всіх ЕН відправника
    if (documentNumbers && Array.isArray(documentNumbers) && documentNumbers.length > 0) {
      // Якщо передано номери в запиті, використовуємо їх (для оновлення конкретного відправлення)
      numbersToSync = documentNumbers;
      // Перевіряємо, чи це синхронізація всіх ЕН відправника
      const excluded = sender.excludedDocumentNumbers || [];
      const allSenderNumbers = sender.documentNumbers?.filter((num: string) => !excluded.includes(num)) || [];
      // Якщо кількість переданих номерів дорівнює кількості всіх номерів відправника, це повна синхронізація
      isFullSync = numbersToSync.length === allSenderNumbers.length && 
                   numbersToSync.every(num => allSenderNumbers.includes(num));
      console.log(`Використовуємо ${numbersToSync.length} номерів ЕН з запиту (пріоритет). Повна синхронізація: ${isFullSync}`);
    } else if (sender.documentNumbers && sender.documentNumbers.length > 0) {
      // Виключаємо номери, які в списку виключених
      const excluded = sender.excludedDocumentNumbers || [];
      
      // Виключаємо номери, які відповідають лише вручну архівованим відправкам
      // Автоматично архівовані відправлення (за статусом або часом) все ще повинні синхронізуватись
      const manuallyArchivedShipments = await Shipment.find({
        senderId: sender._id,
        isArchived: true,
        manuallyUnarchivedAt: { $exists: false }, // Вручну архівовані (не розархівовані)
        documentNumber: { $in: sender.documentNumbers }
      }).select('documentNumber').lean();
      
      const manuallyArchivedNumbers = new Set(manuallyArchivedShipments.map((s: any) => s.documentNumber));
      
      // Фільтруємо: виключаємо виключені та вручну архівовані
      // Автоматично архівовані відправлення залишаються для синхронізації
      numbersToSync = sender.documentNumbers.filter((num: string) => 
        !excluded.includes(num) && !manuallyArchivedNumbers.has(num)
      );
      
      isFullSync = true; // Якщо не передано documentNumbers, це завжди повна синхронізація
      console.log(`Використовуємо ${numbersToSync.length} номерів ЕН з відправника ${sender.name} (всього в відправника: ${sender.documentNumbers.length}, виключено: ${excluded.length}, вручну архівовано: ${manuallyArchivedNumbers.size}). Повна синхронізація: ${isFullSync}`);
      
      // Додаткова діагностика: перевіряємо, чи не додаються номери з lastCreatedOnTheBasisNumber
      if (process.env.NODE_ENV === 'development') {
        // Перевіряємо, чи є в базі відправки з lastCreatedOnTheBasisNumber, які не входять в documentNumbers
        const lastCreatedNumbers = await Shipment.distinct('lastCreatedOnTheBasisNumber', {
          senderId: sender._id,
          lastCreatedOnTheBasisNumber: { $exists: true, $nin: [null, ''] }
        });
        
        const lastCreatedNotInList = lastCreatedNumbers.filter((num: string) => !sender.documentNumbers.includes(num));
        if (lastCreatedNotInList.length > 0) {
          console.log(`УВАГА: Знайдено ${lastCreatedNotInList.length} номерів lastCreatedOnTheBasisNumber, які не входять в documentNumbers відправника:`, lastCreatedNotInList.slice(0, 10));
        }
      }
    }
    
    // Якщо є номери документів, використовуємо TrackingDocument.getStatusDocuments (як у скрипті Google Таблиць)
    if (numbersToSync.length > 0) {
      console.log(`Використовуємо TrackingDocument для ${numbersToSync.length} номерів документів`);
      
      const allShipments: any[] = [];
      const phoneNumber = sender.phoneNumber || '';
      const BATCH_SIZE = 50; // Обробляємо по 50 номерів за раз
      const DELAY_BETWEEN_REQUESTS = 300; // Затримка між запитами (мс)
      const DELAY_BETWEEN_BATCHES = 1000; // Затримка між батчами (мс)
      
      // Розбиваємо на батчі для обробки великої кількості номерів
      for (let batchStart = 0; batchStart < numbersToSync.length; batchStart += BATCH_SIZE) {
        const batchEnd = Math.min(batchStart + BATCH_SIZE, numbersToSync.length);
        const batch = numbersToSync.slice(batchStart, batchEnd);
        
        console.log(`Обробляємо батч ${batchStart + 1}-${batchEnd} з ${numbersToSync.length} номерів`);
        
        // Обробляємо кожен номер в батчі
        for (let i = 0; i < batch.length; i++) {
          const docNumber = batch[i];
          const globalIndex = batchStart + i;
          
          try {
            // Додаємо затримку між запитами (300мс, як у скрипті)
            if (globalIndex > 0) {
              await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_REQUESTS));
            }
            
            const trackingBody = {
              apiKey: sender.apiKey,
              modelName: 'TrackingDocument',
              calledMethod: 'getStatusDocuments',
              methodProperties: {
                Documents: [
                  {
                    DocumentNumber: docNumber,
                    Phone: phoneNumber
                  }
                ]
              }
            };
            
            if (globalIndex % 10 === 0) {
              console.log(`Запит TrackingDocument для номера ${docNumber} (${globalIndex + 1}/${numbersToSync.length})...`);
            }
            
            const trackingRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              },
              body: JSON.stringify(trackingBody)
            });
            
            const trackingText = await trackingRes.text();
            
            if (trackingText.trim().startsWith('<')) {
              console.log(`TrackingDocument повернув HTML для номера ${docNumber}`);
              continue;
            }
            
            const trackingData = JSON.parse(trackingText);
            
            // Перевіряємо rate limiting
            if (!trackingData.success && trackingData.errorCodes?.includes('20000401501')) {
              const waitTime = trackingData.info?.find((i: string) => i.includes('after'))?.match(/(\d+)\s*seconds?/i)?.[1] || '2';
              const waitSeconds = parseInt(waitTime) + 1;
              console.log(`Rate limit досягнуто. Очікуємо ${waitSeconds} секунд...`);
              await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000));
              
              // Повторюємо запит
              const retryRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
                method: 'POST',
                headers: { 
                  'Content-Type': 'application/json',
                  'Accept': 'application/json'
                },
                body: JSON.stringify(trackingBody)
              });
              
              const retryText = await retryRes.text();
              if (!retryText.trim().startsWith('<')) {
                const retryData = JSON.parse(retryText);
                if (retryData.success && retryData.data && retryData.data.length > 0) {
                  trackingData.data = retryData.data;
                  trackingData.success = true;
                }
              }
            }
            
            if (trackingData.success && trackingData.data && trackingData.data.length > 0) {
              if (globalIndex % 10 === 0) {
                console.log(`Отримано ${trackingData.data.length} документів через TrackingDocument для номера ${docNumber}`);
              }
              
              for (const trackingDoc of trackingData.data) {
                // Перевіряємо статус "Номер не знайдено"
                const status = trackingDoc.Status || trackingDoc.StatusName || '';
                const isNotFound = status.includes('Номер не знайдено') || status.includes('не знайдено');
                
                if (isNotFound) {
                  console.log(`Номер ${docNumber} не знайдено - виключаємо з синхронізації`);
                  // Архівуємо існуюче відправлення, якщо воно є (тільки якщо воно не вже архівоване)
                  const existingShipment = await Shipment.findOne({ 
                    documentNumber: docNumber,
                    isArchived: { $ne: true }
                  });
                  if (existingShipment) {
                    existingShipment.isArchived = true;
                    existingShipment.isActual = false;
                    await existingShipment.save();
                  }
                  // Додаємо номер до списку виключених у відправника
                  if (!sender.excludedDocumentNumbers) {
                    sender.excludedDocumentNumbers = [];
                  }
                  if (!sender.excludedDocumentNumbers.includes(docNumber)) {
                    sender.excludedDocumentNumbers.push(docNumber);
                    await sender.save();
                    console.log(`Номер ${docNumber} додано до списку виключених для відправника ${sender.name}`);
                  }
                  continue; // Пропускаємо цей номер
                }
                
                // Додаємо дані до масиву (вже в форматі TrackingDocument)
                allShipments.push(trackingDoc);
              }
            } else {
              if (globalIndex % 10 === 0) {
                console.log(`TrackingDocument не повернув дані для номера ${docNumber}:`, {
                  success: trackingData.success,
                  errors: trackingData.errors,
                  dataLength: trackingData.data?.length || 0
                });
              }
            }
          } catch (err: any) {
            console.error(`Помилка отримання документа ${docNumber} через TrackingDocument:`, err.message);
            // Продовжуємо обробку наступних номерів навіть при помилці
          }
        }
        
        // Затримка між батчами (якщо не останній батч)
        if (batchEnd < numbersToSync.length) {
          await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
        }
      }
      
      console.log(`Оброблено ${numbersToSync.length} номерів, отримано ${allShipments.length} відправлень`);
      
      // Обробляємо отримані відправлення
      return await processShipments(allShipments, sender);
    }
    
    // Формуємо запит до Nova Poshta API
    // Формат дат: YYYY-MM-DD або DD.MM.YYYY (залежно від документації)
    const dateFromFormatted = dateFrom || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const dateToFormatted = dateTo || new Date().toISOString().split('T')[0];
    
    // Формуємо запит до Nova Poshta API
    // Якщо передано список номерів документів, використовуємо їх
    // Інакше використовуємо діапазон дат
    let body: any;
    
    if (documentNumbers && Array.isArray(documentNumbers) && documentNumbers.length > 0) {
      // Запит за конкретними номерами документів
      // Спробуємо два варіанти: з DocumentNumbers як рядок і як масив
      // Спочатку спробуємо з рядком (через кому)
      body = {
        apiKey: sender.apiKey,
        modelName: 'InternetDocument',
        calledMethod: 'getDocumentList',
        methodProperties: {
          DocumentNumbers: documentNumbers.join(',')
        }
      };
      
      console.log('Запит з номерами документів:', {
        documentNumbers: documentNumbers,
        joined: documentNumbers.join(',')
      });
    } else if (documentRefs && Array.isArray(documentRefs) && documentRefs.length > 0) {
      // Запит за конкретними Ref документами
      body = {
        apiKey: sender.apiKey,
        modelName: 'InternetDocument',
        calledMethod: 'getDocumentList',
        methodProperties: {
          DocumentRefs: documentRefs.join(',')
        }
      };
    } else {
      // Запит за діапазоном дат
      // Згідно з документацією Nova Poshta, метод getDocumentList потребує:
      // - DateTimeFrom та DateTimeTo (обов'язкові)
      // - Page та Limit (опціональні, для пагінації)
      body = {
        apiKey: sender.apiKey,
        modelName: 'InternetDocument',
        calledMethod: 'getDocumentList',
        methodProperties: {
          DateTimeFrom: dateFromFormatted,
          DateTimeTo: dateToFormatted,
          Page: String(page || 1),
          Limit: String(limit || 50)
        }
      };
    }
    
    console.log('Запит до Nova Poshta API:', {
      modelName: body.modelName,
      calledMethod: body.calledMethod,
      methodProperties: body.methodProperties,
      apiKeyLength: sender.apiKey?.length || 0
    });
    
    const res = await fetch('https://api.novaposhta.ua/v2.0/json/', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(body)
    });
    
    // Отримуємо текст відповіді для перевірки
    const responseText = await res.text();
    
    if (!res.ok) {
      console.error('Помилка HTTP запиту:', res.status, responseText);
      return NextResponse.json(
        { 
          error: `Помилка HTTP ${res.status}: ${res.statusText}`,
          details: responseText.substring(0, 500) // Обмежуємо довжину
        },
        { status: res.status }
      );
    }
    
    // Перевіряємо, чи відповідь є JSON
    let data;
    let usedTrackingDocument = false;
    try {
      // Перевіряємо, чи відповідь починається з HTML
      if (responseText.trim().startsWith('<')) {
        const htmlPreview = responseText.substring(0, 2000);
        console.error('API повернув HTML замість JSON:', htmlPreview);
        
        // Спробуємо витягти текст помилки з HTML
        const titleMatch = responseText.match(/<title[^>]*>([^<]+)<\/title>/i);
        const h1Match = responseText.match(/<h1[^>]*>([^<]+)<\/h1>/i);
        const bodyMatch = responseText.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        const errorMatch = responseText.match(/error[^>]*>([^<]+)/i) || 
                          responseText.match(/помилка[^>]*>([^<]+)/i);
        
        let htmlError = 'HTML помилка';
        if (titleMatch) htmlError = titleMatch[1];
        else if (h1Match) htmlError = h1Match[1];
        else if (errorMatch) htmlError = errorMatch[1];
        else if (bodyMatch) {
          // Видаляємо HTML теги з body
          const bodyText = bodyMatch[1].replace(/<[^>]+>/g, ' ').trim().substring(0, 200);
          if (bodyText) htmlError = bodyText;
        }
        
        // Спробуємо альтернативні варіанти запиту (тільки якщо не передано номери документів)
        if (documentNumbers || documentRefs) {
          // Якщо передано номери, але все одно отримали HTML - це помилка
          return NextResponse.json(
            { 
              error: 'Метод getDocumentList повертає HTML навіть з номерами документів',
              details: htmlError,
              htmlPreview: htmlPreview.substring(0, 1000),
              suggestion: 'Перевірте правильність номерів документів або зверніться до підтримки Nova Poshta'
            },
            { status: 500 }
          );
        }
        
        console.log('Спробуємо альтернативні варіанти запиту...');
        
        // Варіант 1: Без Page та Limit, але з GetFullList
        const alternativeBody1 = {
          apiKey: sender.apiKey,
          modelName: 'InternetDocument',
          calledMethod: 'getDocumentList',
          methodProperties: {
            DateTimeFrom: dateFromFormatted,
            DateTimeTo: dateToFormatted,
            GetFullList: '1'
          }
        };
        
        // Варіант 2: Тільки з DateTimeFrom та DateTimeTo
        const alternativeBody2 = {
          apiKey: sender.apiKey,
          modelName: 'InternetDocument',
          calledMethod: 'getDocumentList',
          methodProperties: {
            DateTimeFrom: dateFromFormatted,
            DateTimeTo: dateToFormatted
          }
        };
        
        // Варіант 3: Формат дат DD.MM.YYYY замість YYYY-MM-DD
        const dateFromFormattedAlt = dateFromFormatted.split('-').reverse().join('.');
        const dateToFormattedAlt = dateToFormatted.split('-').reverse().join('.');
        const alternativeBody3 = {
          apiKey: sender.apiKey,
          modelName: 'InternetDocument',
          calledMethod: 'getDocumentList',
          methodProperties: {
            DateTimeFrom: dateFromFormattedAlt,
            DateTimeTo: dateToFormattedAlt,
            Page: String(page || 1),
            Limit: String(limit || 50)
          }
        };
        
        // Спробуємо варіанти по черзі
        const alternatives = [
          { name: 'з GetFullList', body: alternativeBody1 },
          { name: 'тільки з датами', body: alternativeBody2 },
          { name: 'з форматом дат DD.MM.YYYY', body: alternativeBody3 }
        ];
        
        let success = false;
        let lastError = htmlError;
        
        for (const alt of alternatives) {
          try {
            console.log(`Спробуємо варіант: ${alt.name}...`);
            const altRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              },
              body: JSON.stringify(alt.body)
            });
            
            const altResponseText = await altRes.text();
            
            if (!altResponseText.trim().startsWith('<')) {
              // Альтернативний запит працює!
              console.log(`Варіант "${alt.name}" працює!`);
              data = JSON.parse(altResponseText);
              success = true;
              break; // Виходимо з циклу, якщо знайшли працюючий варіант
            } else {
              console.log(`Варіант "${alt.name}" також повернув HTML`);
            }
          } catch (altError: any) {
            console.error(`Помилка при спробі варіанту "${alt.name}":`, altError);
            lastError = altError.message || htmlError;
          }
        }
        
        if (!success) {
          // Всі альтернативні запити не працюють
          return NextResponse.json(
            { 
              error: 'Метод getDocumentList повертає HTML замість JSON',
              details: htmlError,
              htmlPreview: htmlPreview.substring(0, 1000),
              suggestion: 'Можливо, метод getDocumentList недоступний для вашого типу API ключа. Перевірте, чи використовуєте бізнес-ключ (не тестовий), або зверніться до підтримки Nova Poshta.',
              troubleshooting: [
                '1. Перевірте тип API ключа - можливо, використовується тестовий ключ',
                '2. Створіть бізнес-ключ в бізнес-кабінеті Nova Poshta (якщо використовуєте тестовий)',
                '3. Переконайтеся, що API ключ створено для облікового запису з правами на перегляд документів',
                '4. Перевірте, чи є у вашому обліковому записі активні відправлення за вказаний період',
                '5. Спробуйте змінити діапазон дат (DateTimeFrom/DateTimeTo)',
                '6. Зверніться до підтримки Nova Poshta для перевірки доступності методу getDocumentList'
              ],
              alternative: 'Якщо метод недоступний, можна додавати відправлення вручну за номером ЕН через метод trackingDocument'
            },
            { status: 500 }
          );
        }
      } else {
        // Якщо не HTML, парсимо JSON
        data = JSON.parse(responseText);
      }
    } catch (parseError: any) {
      console.error('Помилка парсингу JSON:', parseError);
      console.error('Відповідь від сервера (перші 1000 символів):', responseText.substring(0, 1000));
      return NextResponse.json(
        { 
          error: 'API повернув некоректну відповідь (не JSON)',
          details: responseText.substring(0, 500),
          parseError: parseError.message
        },
        { status: 500 }
      );
    }
    console.log('Відповідь від Nova Poshta API:', {
      success: data.success,
      hasData: !!data.data,
      dataLength: Array.isArray(data.data) ? data.data.length : 'not array',
      errors: data.errors,
      errorCodes: data.errorCodes
    });
    
    if (!data.success) {
      // Перевіряємо, чи це помилка "Too many requests"
      const isRateLimitError = data.errorCodes?.includes('20000401501') || 
                              data.errors?.some((e: string) => e.toLowerCase().includes('to many requests') || e.toLowerCase().includes('too many'));
      
      if (isRateLimitError) {
        // Отримуємо час очікування з info
        const waitTime = data.info?.find((i: string) => i.includes('after'))?.match(/(\d+)\s*seconds?/i)?.[1] || '2';
        const waitSeconds = parseInt(waitTime) + 1; // Додаємо 1 секунду для безпеки
        
        console.log(`Rate limit досягнуто. Очікуємо ${waitSeconds} секунд...`);
        
        // Чекаємо вказаний час
        await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000));
        
        // Повторюємо запит
        console.log('Повторюємо запит після очікування...');
        const retryRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(body)
        });
        
        const retryResponseText = await retryRes.text();
        
        if (retryResponseText.trim().startsWith('<')) {
          return NextResponse.json(
            { 
              error: 'API повернув HTML після повторного запиту',
              details: 'Спробуйте пізніше'
            },
            { status: 500 }
          );
        }
        
        data = JSON.parse(retryResponseText);
        
        // Якщо знову помилка rate limit, повертаємо помилку
        if (!data.success && (data.errorCodes?.includes('20000401501') || 
            data.errors?.some((e: string) => e.toLowerCase().includes('to many requests')))) {
          return NextResponse.json(
            { 
              error: 'Занадто багато запитів до API',
              details: data.info?.[0] || 'Спробуйте через кілька секунд',
              errors: data.errors,
              errorCodes: data.errorCodes,
              suggestion: 'Зачекайте кілька секунд перед наступною спробою синхронізації'
            },
            { status: 429 }
          );
        }
        
        // Якщо повторний запит успішний, продовжуємо обробку
        if (!data.success) {
          const errorMessage = data.errors?.[0] || data.errorCodes?.[0] || 'Помилка API Nova Poshta';
          return NextResponse.json(
            { 
              error: errorMessage, 
              errors: data.errors,
              errorCodes: data.errorCodes,
              errorDescription: data.errorDescription
            },
            { status: 500 }
          );
        }
      } else {
        // Інша помилка
        const errorMessage = data.errors?.[0] || data.errorCodes?.[0] || 'Помилка API Nova Poshta';
        console.error('Помилка API Nova Poshta:', {
          errors: data.errors,
          errorCodes: data.errorCodes,
          errorDescription: data.errorDescription,
          warnings: data.warnings,
          info: data.info
        });
        return NextResponse.json(
          { 
            error: errorMessage, 
            errors: data.errors,
            errorCodes: data.errorCodes,
            errorDescription: data.errorDescription,
            details: `API повернув помилку: ${JSON.stringify(data)}`
          },
          { status: 500 }
        );
      }
    }
    
    // Обробляємо отримані відправлення
    let allShipments = data.data || [];
    
    console.log('Отримано відправлень:', {
      total: allShipments.length,
      isArray: Array.isArray(allShipments),
      firstItem: allShipments.length > 0 ? JSON.stringify(allShipments[0]).substring(0, 500) : 'немає',
      allItems: allShipments.map((s: any) => ({
        IntDocNumber: s.IntDocNumber,
        DocumentNumber: s.DocumentNumber,
        Number: s.Number,
        Ref: s.Ref,
        DocumentRef: s.DocumentRef
      }))
    });
    
    // Якщо data не є масивом, але є об'єктом з даними
    if (!Array.isArray(allShipments) && data.data) {
      allShipments = [data.data];
    }
    
    // Якщо передано номери документів, але отримали порожній масив, спробуємо trackingDocument
    if (documentNumbers && documentNumbers.length > 0 && allShipments.length === 0 && data.success) {
      console.log('getDocumentList повернув порожній масив, спробуємо trackingDocument для кожного номера...');
      
      // Спробуємо отримати дані через trackingDocument для кожного номера
      for (const docNumber of documentNumbers) {
        try {
          // Додаємо затримку між запитами
          if (documentNumbers.indexOf(docNumber) > 0) {
            await new Promise(resolve => setTimeout(resolve, 300));
          }
          
          const trackingBody = {
            apiKey: sender.apiKey,
            modelName: 'TrackingDocument',
            calledMethod: 'getStatusDocuments',
            methodProperties: {
              Documents: [
                {
                  DocumentNumber: docNumber,
                  Phone: '' // Можна додати телефон, якщо відомий
                }
              ]
            }
          };
          
          const trackingRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(trackingBody)
          });
          
          const trackingText = await trackingRes.text();
          
          if (!trackingText.trim().startsWith('<')) {
            const trackingData = JSON.parse(trackingText);
            
            if (trackingData.success && trackingData.data && trackingData.data.length > 0) {
              console.log(`Отримано ${trackingData.data.length} документів через trackingDocument для номера ${docNumber}`);
              // Конвертуємо дані з trackingDocument в формат, сумісний з getDocumentList
              for (const trackingDoc of trackingData.data) {
                // Логуємо всі поля дати з trackingDocument
                const dateKeys = Object.keys(trackingDoc).filter(k => 
                  k.toLowerCase().includes('date') || 
                  k.toLowerCase().includes('created') ||
                  k.toLowerCase().includes('time')
                );
                console.log('Дані з trackingDocument:', {
                  Number: trackingDoc.Number,
                  DocumentRef: trackingDoc.DocumentRef,
                  Ref: trackingDoc.Ref,
                  Status: trackingDoc.Status,
                  StatusName: trackingDoc.StatusName,
                  DateCreated: trackingDoc.DateCreated,
                  DateTimeCreated: trackingDoc.DateTimeCreated,
                  DateCreatedEW: trackingDoc.DateCreatedEW,
                  DateTimeCreatedEW: trackingDoc.DateTimeCreatedEW,
                  allDateKeys: dateKeys,
                  allDateValues: dateKeys.reduce((acc, key) => {
                    acc[key] = trackingDoc[key];
                    return acc;
                  }, {} as Record<string, any>),
                  allKeys: Object.keys(trackingDoc)
                });
                
                // Створюємо об'єкт у форматі getDocumentList
                const convertedDoc = {
                  Ref: trackingDoc.DocumentRef || trackingDoc.Ref || '',
                  IntDocNumber: trackingDoc.Number || docNumber,
                  DocumentNumber: trackingDoc.Number || docNumber,
                  Number: trackingDoc.Number || docNumber, // Додаємо Number для сумісності
                  StateName: trackingDoc.Status || trackingDoc.StatusName || '',
                  StateId: trackingDoc.StatusCode || 0,
                  RecipientFullName: trackingDoc.RecipientFullName || '',
                  RecipientPhone: trackingDoc.RecipientPhone || '',
                  CityRecipient: trackingDoc.CityRecipient || '',
                  RecipientAddress: trackingDoc.RecipientAddress || '',
                  WarehouseRecipient: trackingDoc.WarehouseRecipient || '',
                  CostOnSite: trackingDoc.CostOnSite || 0,
                  DateCreated: trackingDoc.DateCreated || trackingDoc.DateTimeCreated || trackingDoc.DateCreatedEW || trackingDoc.DateTimeCreatedEW || '',
                  CargoDescription: trackingDoc.CargoDescription || '',
                  Weight: trackingDoc.Weight || 0,
                  SeatsAmount: trackingDoc.SeatsAmount || 1,
                  ...trackingDoc // Додаємо всі інші поля
                };
                console.log('Конвертований документ:', {
                  IntDocNumber: convertedDoc.IntDocNumber,
                  DocumentNumber: convertedDoc.DocumentNumber,
                  Number: convertedDoc.Number,
                  Ref: convertedDoc.Ref
                });
                allShipments.push(convertedDoc);
              }
            } else {
              console.log(`trackingDocument не повернув дані для номера ${docNumber}:`, {
                success: trackingData.success,
                hasData: !!trackingData.data,
                dataLength: trackingData.data?.length || 0,
                errors: trackingData.errors
              });
            }
          }
        } catch (err: any) {
          console.log(`Помилка отримання документа ${docNumber} через trackingDocument:`, err.message);
        }
      }
    }
    
    const savedShipments = [];
    const updatedShipments = [];
    
    // Якщо є більше сторінок, завантажуємо їх всі
    // Перевіряємо totalCount з різних можливих місць
    const totalCount = data.info?.totalCount || data.data?.length || allShipments.length;
    const totalPages = totalCount > limit ? Math.ceil(totalCount / limit) : 1;
    if (totalPages > 1 && page === 1) {
      // Завантажуємо всі сторінки з затримкою між запитами
      for (let currentPage = 2; currentPage <= totalPages; currentPage++) {
        try {
          // Додаємо затримку між запитами (500мс), щоб уникнути rate limit
          if (currentPage > 2) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
          
          const pageBody = {
            ...body,
            methodProperties: {
              ...body.methodProperties,
              Page: currentPage.toString()
            }
          };
          
          const pageRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(pageBody)
          });
          
          const pageResponseText = await pageRes.text();
          let pageData;
          try {
            if (pageResponseText.trim().startsWith('<')) {
              console.warn(`Сторінка ${currentPage} повернула HTML замість JSON`);
              continue;
            }
            pageData = JSON.parse(pageResponseText);
            
            // Перевіряємо rate limit для сторінок
            if (!pageData.success) {
              const isPageRateLimit = pageData.errorCodes?.includes('20000401501') || 
                                    pageData.errors?.some((e: string) => e.toLowerCase().includes('to many requests'));
              
              if (isPageRateLimit) {
                const waitTime = pageData.info?.find((i: string) => i.includes('after'))?.match(/(\d+)\s*seconds?/i)?.[1] || '2';
                const waitSeconds = parseInt(waitTime) + 1;
                console.log(`Rate limit на сторінці ${currentPage}. Очікуємо ${waitSeconds} секунд...`);
                await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000));
                
                // Повторюємо запит сторінки
                const retryPageRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
                  method: 'POST',
                  headers: { 
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                  },
                  body: JSON.stringify(pageBody)
                });
                
                const retryPageText = await retryPageRes.text();
                if (!retryPageText.trim().startsWith('<')) {
                  pageData = JSON.parse(retryPageText);
                }
              }
            }
            
            if (pageData.success && pageData.data && Array.isArray(pageData.data)) {
              allShipments = [...allShipments, ...pageData.data];
            }
          } catch (parseErr: any) {
            console.error(`Помилка парсингу сторінки ${currentPage}:`, parseErr);
            continue;
          }
        } catch (err) {
          console.error(`Помилка завантаження сторінки ${currentPage}:`, err);
          // Продовжуємо з наступною сторінкою
        }
      }
    }
    
    console.log(`Починаємо обробку ${allShipments.length} відправлень...`);
    
    for (const shipmentData of allShipments) {
      // Витягуємо дані з різних можливих полів
      const docNumber = shipmentData.IntDocNumber || shipmentData.DocumentNumber || shipmentData.Number || '';
      const docRef = shipmentData.Ref || shipmentData.DocumentRef || '';
      
      console.log('Обробка відправлення:', {
        docNumber,
        docRef,
        hasIntDocNumber: !!shipmentData.IntDocNumber,
        hasDocumentNumber: !!shipmentData.DocumentNumber,
        hasNumber: !!shipmentData.Number,
        hasRef: !!shipmentData.Ref,
        hasDocumentRef: !!shipmentData.DocumentRef,
        allKeys: Object.keys(shipmentData)
      });
      
      // Якщо немає documentNumber, пропускаємо
      if (!docNumber || docNumber.trim() === '') {
        console.log('Пропущено відправлення без номера документа:', {
          shipmentDataKeys: Object.keys(shipmentData),
          shipmentDataSample: JSON.stringify(shipmentData).substring(0, 200)
        });
        continue;
      }
      
      // Якщо немає documentRef, генеруємо його з documentNumber
      const finalDocRef = docRef || `temp_${docNumber}_${Date.now()}`;
      
      // Витягуємо дату створення з різних можливих полів API
      // TrackingDocument API може повертати дату під різними назвами
      const dateCreatedValue = shipmentData.DateCreated || 
                               shipmentData.Date || 
                               shipmentData.CreatedDate || 
                               shipmentData.DateTimeCreated ||
                               shipmentData.CreationDate ||
                               shipmentData.DateTime ||
                               shipmentData.DateCreatedEW ||
                               shipmentData.DateTimeCreatedEW;
      
      // Логуємо для діагностики
      if (process.env.NODE_ENV === 'development') {
        const allDateKeys = Object.keys(shipmentData).filter(k => 
          k.toLowerCase().includes('date') || 
          k.toLowerCase().includes('created') ||
          k.toLowerCase().includes('time')
        );
        console.log(`Діагностика dateCreated (getDocumentList) для ${docNumber}:`, {
          DateCreated: shipmentData.DateCreated,
          Date: shipmentData.Date,
          CreatedDate: shipmentData.CreatedDate,
          DateTimeCreated: shipmentData.DateTimeCreated,
          CreationDate: shipmentData.CreationDate,
          DateTime: shipmentData.DateTime,
          DateCreatedEW: shipmentData.DateCreatedEW,
          DateTimeCreatedEW: shipmentData.DateTimeCreatedEW,
          dateCreatedValue: dateCreatedValue,
          allDateKeys: allDateKeys,
          allDateValues: allDateKeys.reduce((acc, key) => {
            acc[key] = shipmentData[key];
            return acc;
          }, {} as Record<string, any>)
        });
      }
      
      // Формуємо документ для збереження
      const shipmentDoc: any = {
          senderId: sender._id,
          senderName: sender.name,
          documentNumber: docNumber,
          documentRef: finalDocRef,
          status: shipmentData.StateName || shipmentData.Status || shipmentData.StatusName || 'Невідомий',
          statusCode: shipmentData.StateId || shipmentData.StatusCode || 0,
          isActual: true, // За замовчуванням всі нові відправлення актуальні
          isArchived: false, // За замовчуванням не архівовані
          recipientFullName: shipmentData.RecipientFullName || shipmentData.RecipientContactName || '',
          recipientPhone: shipmentData.RecipientPhone || '',
          cityRecipient: shipmentData.CityRecipient || '',
          cityRecipientRef: shipmentData.CityRecipientRef || '',
          recipientAddress: shipmentData.RecipientAddress || '',
          warehouseRecipient: shipmentData.WarehouseRecipient || '',
          warehouseRecipientRef: shipmentData.WarehouseRecipientRef || '',
          senderFullName: shipmentData.SenderFullName || shipmentData.SenderContactName || '',
          senderPhone: shipmentData.SenderPhone || '',
          citySender: shipmentData.CitySender || '',
          citySenderRef: shipmentData.CitySenderRef || '',
          senderAddress: shipmentData.SenderAddress || '',
          warehouseSender: shipmentData.WarehouseSender || '',
          warehouseSenderRef: shipmentData.WarehouseSenderRef || '',
          cost: shipmentData.CostOnSite || shipmentData.Cost || 0,
          estimatedDeliveryDate: parseDate(shipmentData.EstimatedDeliveryDate),
          dateCreated: parseDate(dateCreatedValue),
          dateLastModified: parseDate(shipmentData.DateLastModified),
          cargoDescription: shipmentData.CargoDescription || '',
          weight: shipmentData.Weight || 0,
          seatsAmount: shipmentData.SeatsAmount || 1,
          payerType: shipmentData.PayerType || '',
          paymentMethod: shipmentData.PaymentMethod || '',
          redelivery: shipmentData.Redelivery || false,
          additionalData: shipmentData // Зберігаємо всі додаткові дані
      };
      
      try {
        // Перевіряємо, чи існує вже таке відправлення (виключаємо архівні)
        // Якщо немає Ref, використовуємо documentNumber
        const existingShipment = await Shipment.findOne({
          $or: [
            { documentRef: finalDocRef },
            { documentNumber: docNumber }
          ],
          isArchived: { $ne: true }
        });
        
        if (existingShipment) {
          // Оновлюємо існуюче відправлення
          // Зберігаємо оригінальну dateCreated, якщо вона вже є (не перезаписуємо дату створення ЕН)
          const originalDateCreated = existingShipment.dateCreated;
          Object.assign(existingShipment, shipmentDoc);
          // Якщо dateCreated з API валідна, використовуємо її, інакше залишаємо оригінальну
          if (shipmentDoc.dateCreated && isValidDate(shipmentDoc.dateCreated)) {
            existingShipment.dateCreated = shipmentDoc.dateCreated;
          } else if (originalDateCreated) {
            existingShipment.dateCreated = originalDateCreated;
          }
          await existingShipment.save();
          updatedShipments.push(existingShipment);
          console.log(`Оновлено відправлення: ${docNumber} (Ref: ${finalDocRef}), dateCreated: ${existingShipment.dateCreated}`);
        } else {
          // Перевіряємо, чи не існує архівоване відправлення з таким номером
          // Якщо існує, пропускаємо його (не оновлюємо архівні відправки)
          const archivedShipment = await Shipment.findOne({
            $or: [
              { documentRef: finalDocRef },
              { documentNumber: docNumber }
            ],
            isArchived: true
          });
          
          if (archivedShipment) {
            console.log(`Пропущено архівоване відправлення: ${docNumber} (Ref: ${finalDocRef}) (не оновлюємо архівні)`);
            continue; // Пропускаємо архівовані відправки
          }
          
          // Створюємо нове відправлення
          // Важливо: dateCreated має бути датою створення ЕН з API, а не датою додавання в базу
          // Видаляємо dateCreated з shipmentDoc, якщо воно невалідне, щоб Mongoose не встановлював значення за замовчуванням
          if (!shipmentDoc.dateCreated) {
            delete shipmentDoc.dateCreated;
          }
          
          console.log(`Створюємо нове відправлення: ${docNumber} (Ref: ${finalDocRef})`, {
            documentNumber: docNumber,
            documentRef: finalDocRef,
            status: shipmentDoc.status,
            statusCode: shipmentDoc.statusCode,
            dateCreatedFromAPI: shipmentDoc.dateCreated,
            dateCreatedValue: dateCreatedValue,
            parsedDate: shipmentDoc.dateCreated ? shipmentDoc.dateCreated.toISOString() : null
          });
          
          const newShipment = new Shipment(shipmentDoc);
          
          // Якщо dateCreated валідна, встановлюємо її явно після створення об'єкта
          if (shipmentDoc.dateCreated) {
            newShipment.dateCreated = shipmentDoc.dateCreated;
          } else {
            // Якщо дата невалідна, встановлюємо null (не undefined, щоб Mongoose не встановлював значення за замовчуванням)
            newShipment.dateCreated = null;
          }
          
          await newShipment.save();
          savedShipments.push(newShipment);
          console.log(`Успішно збережено відправлення: ${docNumber} (ID: ${newShipment._id})`, {
            dateCreatedFromAPI: shipmentDoc.dateCreated ? shipmentDoc.dateCreated.toISOString() : null,
            dateCreatedValue: dateCreatedValue,
            dateCreatedInDB: newShipment.dateCreated ? newShipment.dateCreated.toISOString() : null,
            createdAt: newShipment.createdAt.toISOString()
          });
        }
      } catch (err: any) {
        console.error('Помилка збереження відправлення:', {
          error: err.message,
          errorStack: err.stack,
          documentNumber: docNumber,
          documentRef: finalDocRef,
          validationErrors: err.errors || err.message,
          shipmentDataKeys: Object.keys(shipmentData),
          shipmentDocKeys: Object.keys(shipmentDoc)
        });
        // Продовжуємо обробку інших відправлень
      }
    }
    
    // Оновлюємо час останньої синхронізації тільки якщо це повна синхронізація всіх ЕН відправника
    if (isFullSync) {
      sender.lastSyncAt = new Date();
      await sender.save();
      console.log(`Оновлено lastSyncAt для відправника ${sender.name}: ${sender.lastSyncAt}`);
    } else {
      console.log(`Не оновлюємо lastSyncAt для відправника ${sender.name}, оскільки це синхронізація окремих ЕН`);
    }
    
    // Якщо не знайдено відправлень, це не помилка
    if (allShipments.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'Відправлень не знайдено за вказаний період',
        saved: 0,
        updated: 0,
        total: 0,
        totalPages: 0
      });
    }
    
    return NextResponse.json({
      success: true,
      message: `Завантажено ${allShipments.length} відправлень`,
      saved: savedShipments.length,
      updated: updatedShipments.length,
      total: allShipments.length,
      totalPages: totalPages
    });
  } catch (error: any) {
    console.error('Помилка отримання відправлень:', error);
    const errorMessage = error.message || 'Невідома помилка';
    const errorStack = error.stack || '';
    
    return NextResponse.json(
      { 
        error: 'Помилка отримання відправлень', 
        details: errorMessage,
        stack: process.env.NODE_ENV === 'development' ? errorStack : undefined
      },
      { status: 500 }
    );
  }
}

