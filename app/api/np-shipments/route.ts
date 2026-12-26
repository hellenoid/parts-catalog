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
    
    // Формат DD.MM.YYYY HH:mm:ss або DD.MM.YYYY HH:mm (наприклад, '08.07.2026 21:06:53' або '09:39 16.11.2025')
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

// Перевірка повноти даних отримувача з API (для нових записів)
// Підтримує як TrackingDocument API, так і InternetDocument.getDocumentList
function isShipmentDataValid(shipmentData: any): boolean {
  // Для TrackingDocument API
  if (shipmentData.RecipientFullName && shipmentData.PhoneRecipient) {
    return !!(
      shipmentData.RecipientFullName.trim() !== '' &&
      shipmentData.PhoneRecipient.trim() !== '' &&
      (shipmentData.AnnouncedPrice || 0) > 0
    );
  }

  // Для InternetDocument.getDocumentList
  const recipientFullName = shipmentData.RecipientFullName || shipmentData.RecipientDescription;
  const recipientPhone = shipmentData.RecipientsPhone || shipmentData.RecipientContactPhone || shipmentData.PhoneRecipient;
  const announcedPrice = shipmentData.AnnouncedPrice || shipmentData.Cost || shipmentData.CostOnSite;

  return !!(
    recipientFullName &&
    recipientFullName.trim() !== '' &&
    recipientPhone &&
    recipientPhone.trim() !== '' &&
    (parseFloat(announcedPrice) || 0) > 0
  );
}

/** Номери тимчасових накладних CreatedOnTheBasis / LastCreatedOnTheBasis з відповіді NP */
function extractLinkedBasisNumbersFromApiDoc(shipmentData: any): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (value: any) => {
    const number = typeof value === 'string' ? value.trim() : '';
    if (number && !seen.has(number)) {
      seen.add(number);
      out.push(number);
    }
  };

  add(shipmentData?.LastCreatedOnTheBasisNumber);
  add(shipmentData?.lastCreatedOnTheBasisNumber);
  const createdOnTheBasis = shipmentData?.CreatedOnTheBasis;
  if (Array.isArray(createdOnTheBasis)) {
    createdOnTheBasis.forEach((entry: any) => add(entry?.Number));
  }
  return out;
}

/** Завантаження статусів ЕН через TrackingDocument.getStatusDocuments */
async function fetchTrackingDocumentsByNumbers(sender: any, numbers: string[]): Promise<any[]> {
  const uniqueNumbers = Array.from(new Set(numbers.map((n) => (n || '').trim()).filter(Boolean)));
  if (uniqueNumbers.length === 0) return [];

  const results: any[] = [];
  const phoneNumber = sender.phoneNumber || '';
  const BATCH_SIZE = 100;
  const DELAY_BETWEEN_BATCHES = 500;

  for (let batchStart = 0; batchStart < uniqueNumbers.length; batchStart += BATCH_SIZE) {
    const batch = uniqueNumbers.slice(batchStart, batchStart + BATCH_SIZE);
    const trackingBody = {
      apiKey: sender.apiKey,
      modelName: 'TrackingDocument',
      calledMethod: 'getStatusDocuments',
      methodProperties: {
        Documents: batch.map((docNumber: string) => ({
          DocumentNumber: docNumber,
          ...(phoneNumber ? { Phone: phoneNumber } : {})
        }))
      }
    };

    try {
      let trackingRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(trackingBody)
      });

      let trackingText = await trackingRes.text();
      if (trackingText.trim().startsWith('<')) {
        console.error('[NP-SHIPMENTS] getStatusDocuments (linked) повернув HTML');
        continue;
      }

      let trackingData = JSON.parse(trackingText);

      for (let attempt = 0; attempt < 3; attempt++) {
        if (trackingData.success || !trackingData.errorCodes?.includes('20000401501')) {
          break;
        }
        const waitTime = trackingData.info?.find((i: string) => i.includes('after'))?.match(/(\d+)\s*seconds?/i)?.[1] || '2';
        const waitSeconds = parseInt(waitTime, 10) + 1 + attempt;
        await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));

        trackingRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(trackingBody)
        });
        trackingText = await trackingRes.text();
        if (!trackingText.trim().startsWith('<')) {
          trackingData = JSON.parse(trackingText);
        }
      }

      if (trackingData.success && Array.isArray(trackingData.data)) {
        for (const trackingDoc of trackingData.data) {
          const status = trackingDoc.Status || trackingDoc.StatusName || '';
          const isNotFound = status.includes('Номер не знайдено') || status.includes('не знайдено');
          if (!isNotFound) {
            results.push(trackingDoc);
          }
        }
      }
    } catch (err: any) {
      console.error('[NP-SHIPMENTS] Помилка завантаження прив\'язаних ЕН:', err?.message || err);
    }

    if (batchStart + BATCH_SIZE < uniqueNumbers.length) {
      await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
    }
  }

  return results;
}

// Оновлення статусу та дат від існуючого запису (навіть якщо API повернув неповні дані отримувача)
async function applyTrackingFieldsFromApi(existingShipment: any, shipmentData: any): Promise<void> {
  if (shipmentData.Status || shipmentData.StatusName) {
    existingShipment.status = shipmentData.Status || shipmentData.StatusName;
  }
  if (shipmentData.StatusCode !== undefined) {
    existingShipment.statusCode = shipmentData.StatusCode;
  }

  const recipientDateTime = parseDate(shipmentData.RecipientDateTime);
  if (recipientDateTime) {
    existingShipment.recipientDateTime = recipientDateTime;
  }
  const dateLastModified = parseDate(shipmentData.DateLastModified);
  if (dateLastModified) {
    existingShipment.dateLastModified = dateLastModified;
  }
  const estimatedDeliveryDate = parseDate(shipmentData.EstimatedDeliveryDate);
  if (estimatedDeliveryDate) {
    existingShipment.estimatedDeliveryDate = estimatedDeliveryDate;
  }
  if (shipmentData.LastCreatedOnTheBasisNumber) {
    existingShipment.lastCreatedOnTheBasisNumber = shipmentData.LastCreatedOnTheBasisNumber;
  }
  // Оновлюємо сирі дані NP, щоб актуальні CreatedOnTheBasis та інші поля не застарівали
  if (shipmentData && typeof shipmentData === 'object') {
    existingShipment.additionalData = shipmentData;
  }
  if (shipmentData.LastTransactionStatusGM) {
    existingShipment.lastTransactionStatusGM = shipmentData.LastTransactionStatusGM;
  }
  if (shipmentData.AdditionalInformationEW !== undefined) {
    existingShipment.additionalInformationEW = shipmentData.AdditionalInformationEW;
  }

  const status = (existingShipment.status || '').trim().toLowerCase();
  if (status === 'відправлення отримано' && existingShipment.recipientDateTime) {
    const recipientDate = new Date(existingShipment.recipientDateTime);
    const now = new Date();
    const daysSinceReceipt = Math.floor((now.getTime() - recipientDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceReceipt >= 2) {
      existingShipment.isArchived = true;
    }
  } else if (status === 'відмова від отримання' && existingShipment.recipientDateTime) {
    existingShipment.isArchived = true;
  }

  await existingShipment.save();
}

async function findExistingShipmentForSender(sender: any, docNumber: string, finalDocRef: string) {
  let forceUpdateArchivedLinkedToOrder = false;

  let existingShipment = await Shipment.findOne({
    $and: [
      { senderId: sender._id },
      {
        $or: [
          { documentRef: finalDocRef },
          { documentNumber: docNumber }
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

  return { existingShipment, forceUpdateArchivedLinkedToOrder };
}

// Після синхронізації відправлень автоматично оновлює paymentInfo.controlAmount
// та codSenderName у замовленнях, до яких прив'язані ці накладні.
// Працює лише для замовлень з обраним способом оплати "cod" (накладений платіж).
async function syncLinkedSalesControlPayments(shipmentIds: Array<string | { toString(): string }>) {
  try {
    const uniqueIds = Array.from(new Set(shipmentIds.map((id) => id.toString())));
    if (uniqueIds.length === 0) return;

    const objectIds = uniqueIds
      .filter((id) => /^[a-f\d]{24}$/i.test(id))
      .map((id) => new ObjectId(id));

    const sales = await Sale.find({
      $or: [
        { invoiceIds: { $in: uniqueIds } },
        ...(objectIds.length > 0 ? [{ invoiceIds: { $in: objectIds } }] : []),
      ],
    } as any)
      .select('_id invoiceIds paymentInfo')
      .lean();

    if (sales.length === 0) return;

    const allInvoiceIdStrings = new Set<string>();
    sales.forEach((sale: any) => {
      (sale.invoiceIds || []).forEach((id: any) => allInvoiceIdStrings.add(id.toString()));
    });
    const invoiceObjectIds = Array.from(allInvoiceIdStrings)
      .filter((id) => /^[a-f\d]{24}$/i.test(id))
      .map((id) => new ObjectId(id));
    if (invoiceObjectIds.length === 0) return;

    const shipments = await Shipment.find({ _id: { $in: invoiceObjectIds } })
      .select('_id afterpaymentOnGoodsCost senderName')
      .lean();

    const shipmentById = new Map<string, any>(
      shipments.map((s: any) => [s._id.toString(), s])
    );

    for (const sale of sales as any[]) {
      const paymentInfo = sale.paymentInfo;
      const types = Array.isArray(paymentInfo?.types) ? paymentInfo.types : [];
      if (!types.includes('cod')) continue;

      let controlTotal = 0;
      const senderNames = new Set<string>();
      (sale.invoiceIds || []).forEach((id: any) => {
        const shipment = shipmentById.get(id.toString());
        if (!shipment) return;
        controlTotal += shipment.afterpaymentOnGoodsCost || 0;
        const senderName = (shipment.senderName || '').trim();
        if (senderName) senderNames.add(senderName);
      });

      if (controlTotal <= 0) continue;

      const codSenderName = Array.from(senderNames).join(', ');
      const updates: Record<string, any> = {};
      if ((paymentInfo.controlAmount || 0) !== controlTotal) {
        updates['paymentInfo.controlAmount'] = controlTotal;
      }
      if (codSenderName && paymentInfo.codSenderName !== codSenderName) {
        updates['paymentInfo.codSenderName'] = codSenderName;
      }
      if (Object.keys(updates).length > 0) {
        await Sale.updateOne({ _id: sale._id }, { $set: updates });
      }
    }
  } catch (error) {
    console.error('[NP-SHIPMENTS] Помилка синхронізації controlAmount у замовленнях:', error);
  }
}

// Функція для обробки та збереження відправлень
async function processShipments(
  allShipments: any[],
  sender: any,
  options: { doNotRegisterNumbers?: Set<string>; skipLinkedFetch?: boolean } = {}
) {
  const savedShipments = [];
  const updatedShipments = [];
  let senderNeedsSave = false;
  const discoveredNumbers = new Set<string>();
  const doNotRegisterNumbers = new Set<string>(options.doNotRegisterNumbers || []);

  // Під час оновлення основної ЕН одразу підтягуємо тимчасові CreatedOnTheBasis у БД
  let shipmentsToProcess = allShipments;
  if (!options.skipLinkedFetch && allShipments.length > 0) {
    const alreadyInBatch = new Set(
      allShipments
        .map((s: any) => (s.Number || s.DocumentNumber || s.IntDocNumber || '').trim())
        .filter(Boolean)
    );
    const linkedToFetch = new Set<string>();
    for (const shipmentData of allShipments) {
      for (const linkedNumber of extractLinkedBasisNumbersFromApiDoc(shipmentData)) {
        if (!alreadyInBatch.has(linkedNumber)) {
          linkedToFetch.add(linkedNumber);
        }
      }
    }

    if (linkedToFetch.size > 0) {
      const linkedDocs = await fetchTrackingDocumentsByNumbers(sender, Array.from(linkedToFetch));
      if (linkedDocs.length > 0) {
        shipmentsToProcess = [...allShipments, ...linkedDocs];
      }
      linkedToFetch.forEach((number) => doNotRegisterNumbers.add(number));
    }
  }

  for (const shipmentData of shipmentsToProcess) {
    // Витягуємо дані з TrackingDocument API
    const docNumber = shipmentData.Number || shipmentData.DocumentNumber || shipmentData.IntDocNumber || '';
    const docRef = shipmentData.DocumentRef || shipmentData.Ref || '';

    // Якщо немає documentNumber, пропускаємо
    if (!docNumber || docNumber.trim() === '') {
      continue;
    }

    discoveredNumbers.add(docNumber);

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

    const isDataValid = isShipmentDataValid(shipmentData);

    // Для існуючих записів завжди оновлюємо статус, навіть якщо API повернув неповні дані отримувача
    const { existingShipment: earlyExisting, forceUpdateArchivedLinkedToOrder: earlyForceUpdate } =
      await findExistingShipmentForSender(sender, docNumber, finalDocRef);

    // Якщо API повернув коректні дані, розархівуємо відправлення, якщо воно було архівоване через "Номер не знайдено"
    // Також видаляємо номер зі списку excludedDocumentNumbers
    if (isDataValid && earlyExisting && earlyExisting.isArchived && !earlyExisting.manuallyUnarchivedAt) {
      // Перевіряємо, чи відправлення було архівоване через "Номер не знайдено" (isActual = false)
      if (earlyExisting.isActual === false) {
        earlyExisting.isArchived = false;
        earlyExisting.isActual = true;
        await earlyExisting.save();
      }
      // Видаляємо номер зі списку excludedDocumentNumbers, якщо він там є
      if (sender.excludedDocumentNumbers && sender.excludedDocumentNumbers.includes(docNumber)) {
        sender.excludedDocumentNumbers = sender.excludedDocumentNumbers.filter((num: string) => num !== docNumber);
        senderNeedsSave = true;
      }
    }

    if (!isDataValid) {
      if (
        earlyExisting &&
        (!earlyExisting.isArchived || earlyExisting.manuallyUnarchivedAt || earlyForceUpdate)
      ) {
        await applyTrackingFieldsFromApi(earlyExisting, shipmentData);
        updatedShipments.push(earlyExisting);
      } else if (!earlyExisting) {
        // NP може повертати неповні дані для прив'язаної накладної
        // (напр. "посилка не належить користувачу кабінету" після переадресації).
        // Створюємо мінімальний запис зі статусом та additionalData, щоб основна
        // накладна могла підтягнути статус/поля прив'язаної при відображенні.
        const statusText = (shipmentData.Status || shipmentData.StatusName || shipmentData.StateName || '').trim();
        const isNotFound = statusText.toLowerCase().includes('не знайдено');
        if (statusText && !isNotFound) {
          try {
            const minimalDoc: any = {
              senderId: sender._id,
              senderName: sender.name,
              documentNumber: docNumber,
              documentRef: finalDocRef,
              status: statusText,
              statusCode: shipmentData.StatusCode || shipmentData.StateId || 0,
              isActual: true,
              recipientFullName: shipmentData.RecipientContactPerson || shipmentData.RecipientFullName || shipmentData.RecipientDescription || '',
              recipientPhone: shipmentData.RecipientsPhone || shipmentData.RecipientContactPhone || shipmentData.PhoneRecipient || shipmentData.RecipientPhone || '',
              cityRecipient: shipmentData.CityRecipientDescription || shipmentData.CityRecipient || '',
              recipientAddress: shipmentData.RecipientAddressDescription || shipmentData.RecipientAddress || '',
              warehouseRecipient: shipmentData.RecipientAddressDescription || shipmentData.WarehouseRecipient || '',
              warehouseRecipientNumber: shipmentData.SettlmentAddressData?.RecipientWarehouseNumber || shipmentData.RecipientWarehouseNumber || shipmentData.WarehouseRecipientNumber || '',
              senderFullName: shipmentData.SenderFullNameEW || shipmentData.SenderFullName || '',
              senderPhone: shipmentData.SendersPhone || shipmentData.SenderPhone || '',
              citySender: shipmentData.CitySenderDescription || shipmentData.CitySender || '',
              announcedPrice: parseFloat(shipmentData.AnnouncedPrice || shipmentData.Cost || shipmentData.CostOnSite) || 0,
              cargoDescription: shipmentData.CargoDescription || shipmentData.CargoDescriptionString || '',
              weight: shipmentData.Weight || shipmentData.DocumentWeight || 0,
              seatsAmount: shipmentData.SeatsAmount || 1,
              dateCreated: parseDate(dateCreatedValue),
              estimatedDeliveryDate: parseDate(shipmentData.EstimatedDeliveryDate),
              additionalData: shipmentData
            };

            const createdShipment = await Shipment.create(minimalDoc);
            savedShipments.push(createdShipment);
            console.log('[NP-SHIPMENTS] Створено мінімальний запис для неповних даних:', {
              documentNumber: docNumber,
              status: statusText,
              senderId: sender._id?.toString()
            });
          } catch (createError: any) {
            // Можливі дублі/валідаційні помилки — не критично, пропускаємо
            console.warn('[NP-SHIPMENTS] Не вдалося створити мінімальний запис:', docNumber, createError?.message);
          }
        }
      }
      continue;
    }
    
    // Формуємо документ для збереження з усіма полями TrackingDocument API
    // Підтримує як TrackingDocument API, так і InternetDocument.getDocumentList
    const shipmentDoc: any = {
      senderId: sender._id,
      senderName: sender.name,
      documentNumber: docNumber,
      documentRef: finalDocRef,
      status: shipmentData.Status || shipmentData.StatusName || shipmentData.StateName || 'Невідомий',
      statusCode: shipmentData.StatusCode || shipmentData.StateId || 0,
      isActual: true,
      // isArchived не встановлюємо тут - він буде визначатися динамічно при оновленні
      // Основні поля - підтримує обидва API
      // Для getDocumentList справжнє ім'я отримувача в RecipientContactPerson, а не в RecipientDescription
      recipientFullName: shipmentData.RecipientContactPerson || shipmentData.RecipientFullName || shipmentData.RecipientDescription || '',
      recipientFullNameEW: shipmentData.RecipientFullNameEW || '',
      recipientPhone: shipmentData.RecipientContactPhone || shipmentData.RecipientsPhone || shipmentData.PhoneRecipient || shipmentData.RecipientPhone || '',
      cityRecipient: shipmentData.CityRecipientDescription || shipmentData.CityRecipient || '',
      cityRecipientRef: shipmentData.CityRecipientRef || '',
      recipientAddress: shipmentData.RecipientAddressDescription || shipmentData.RecipientAddress || '',
      warehouseRecipient: shipmentData.RecipientAddressDescription || shipmentData.WarehouseRecipient || '',
      // Для getDocumentList номер відділення в SettlmentAddressData.RecipientWarehouseNumber
      warehouseRecipientNumber: shipmentData.SettlmentAddressData?.RecipientWarehouseNumber || shipmentData.RecipientWarehouseNumber || shipmentData.WarehouseRecipientNumber || '',
      warehouseRecipientRef: shipmentData.RecipientWarehouseRef || shipmentData.WarehouseRecipientRef || '',
      senderFullName: shipmentData.SenderContactPerson || shipmentData.SenderFullName || shipmentData.SenderDescription || '',
      senderFullNameEW: shipmentData.SenderFullNameEW || '',
      senderPhone: shipmentData.SendersPhone || shipmentData.SenderPhone || '',
      citySender: shipmentData.CitySenderDescription || shipmentData.CitySender || '',
      citySenderRef: shipmentData.CitySenderRef || '',
      senderAddress: shipmentData.SenderAddressDescription || shipmentData.SenderAddress || '',
      warehouseSender: shipmentData.WarehouseSender || '',
      warehouseSenderRef: shipmentData.SenderWarehouseRef || shipmentData.WarehouseSenderRef || '',
      // Фінансові поля
      // Для getDocumentList вартість доставки може бути в Cost або інших полях
      cost: shipmentData.Cost || shipmentData.CostOnSite || 0,
      announcedPrice: shipmentData.Cost || shipmentData.AnnouncedPrice || 0,
      redeliverySum: shipmentData.BackwardDeliverySum || shipmentData.RedeliverySum || 0,
      afterpaymentOnGoodsCost: shipmentData.AfterpaymentOnGoodsCost || 0,
      // documentCost використовується для відображення "Вартість доставки" в UI
      documentCost: shipmentData.CostOnSite || shipmentData.Cost || shipmentData.DocumentCost || 0,
      storagePrice: shipmentData.StoragePrice || 0,
      // Дати (з валідацією) - використовуємо знайдене значення dateCreatedValue з правильним парсингом
      dateCreated: parseDate(dateCreatedValue),
      dateLastModified: parseDate(shipmentData.DateLastModified),
      recipientDateTime: parseDate(shipmentData.RecipientDateTime),
      datePayedKeeping: parseDate(shipmentData.DatePayedKeeping),
      dateReturnCargo: parseDate(shipmentData.DateReturnCargo),
      lastTransactionDateTimeGM: parseDate(shipmentData.LastTransactionDateTimeGM),
      estimatedDeliveryDate: parseDate(shipmentData.EstimatedDeliveryDate),
      scheduledDeliveryDate: parseDate(shipmentData.ScheduledDeliveryDate),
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
      let forceUpdateArchivedLinkedToOrder = earlyForceUpdate;
      let existingShipment = earlyExisting;
      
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
          // Оновлюємо дані
        } else if (currentDataValid && !isDataValid) {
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
            // Шукаємо коректні дублікати
            const validDuplicates = duplicateShipments.filter((dup: any) => {
              const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                   dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                   (dup.announcedPrice || 0) > 0;
              return dupDataValid;
            });
            
            if (validDuplicates.length > 0) {
              // Оновлюємо поточний некоректний запис даними з коректного дубліката
              const validDuplicate = validDuplicates[0];
              existingShipment.recipientFullName = validDuplicate.recipientFullName;
              existingShipment.recipientFullNameEW = validDuplicate.recipientFullNameEW;
              existingShipment.recipientPhone = validDuplicate.recipientPhone;
              existingShipment.cityRecipient = validDuplicate.cityRecipient;
              existingShipment.recipientAddress = validDuplicate.recipientAddress;
              existingShipment.warehouseRecipient = validDuplicate.warehouseRecipient;
              existingShipment.warehouseRecipientNumber = validDuplicate.warehouseRecipientNumber;
              existingShipment.announcedPrice = validDuplicate.announcedPrice;
              
              await existingShipment.save();
              updatedShipments.push(existingShipment);
              continue;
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
            duplicateShipments.forEach((dup: any) => {
              const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                   dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                   (dup.announcedPrice || 0) > 0;
            });
            
            // Пропонуємо видалити некоректні дублікати
            const invalidDuplicates = duplicateShipments.filter((dup: any) => {
              const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                   dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                   (dup.announcedPrice || 0) > 0;
              return !dupDataValid;
            });
            
            if (invalidDuplicates.length > 0) {
              // Видаляємо некоректні дублікати
              await Shipment.deleteMany({
                _id: { $in: invalidDuplicates.map((dup: any) => dup._id) }
              });
            }
          }
          // Перевіряємо, чи відправка має статус "Відмова від отримання"
          // Перевіряємо новий статус з API, а не поточний статус в БД
          const newStatus = (shipmentDoc.status || '').trim().toLowerCase();
          const isRefusalStatus = newStatus === 'відмова від отримання' || newStatus.includes('відмова від отримання');
          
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
              // Development logging removed
            }
          }
          
          // При оновленні архівованої відправки, пов'язаної з замовленням, зберігаємо архівний статус
          // Це запобігає дублюванню відправок
          const docForAssign = shipmentDoc;
          const wasArchived = existingShipment.isArchived;
          Object.assign(existingShipment, docForAssign);

          // Відновлюємо архівний статус, якщо він був true
          // Це важливо, оскільки shipmentDoc не містить isArchived
          if (wasArchived) {
            existingShipment.isArchived = true;
          }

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
                // Development logging removed
              }
            }
          }
          
          // Автоматичне архівування для певних статусів
          // Використовуємо точне співпадіння статусу (тільки "Відправлення отримано" або "Відмова від отримання")
          const status = (existingShipment.status || '').trim().toLowerCase();
          if (status === 'відправлення отримано' && existingShipment.recipientDateTime) {
            // Автоматично архівуємо "Відправлення отримано" через 2 дні після дати отримання
            const recipientDate = new Date(existingShipment.recipientDateTime);
            const now = new Date();
            const daysSinceReceipt = Math.floor((now.getTime() - recipientDate.getTime()) / (1000 * 60 * 60 * 24));
            if (daysSinceReceipt >= 2) {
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
        } else {
          const skipReason = existingShipment.isArchived && !existingShipment.manuallyUnarchivedAt ? 
            'вручну архівоване (пропускаємо)' : 
            'інша причина (пропускаємо)';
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
          }
        }

        if (skipNewShipmentLinkedArchive) {
          continue;
        }

        // Спочатку перевіряємо, чи існує дублікат в цьому ж відправнику
        const sameSenderDuplicate = await Shipment.findOne({
          senderId: sender._id,
          $or: [
            { documentRef: finalDocRef },
            { documentNumber: docNumber }
          ]
        }).select('_id').lean();

        if (sameSenderDuplicate) {
          // Якщо дублікат існує в цьому ж відправнику, пропускаємо створення нового
          continue;
        }

        // Створюємо нове відправлення
        // Перевіряємо, чи існують дублікати в інших відправниках
        const duplicateShipments = await Shipment.find({
          documentNumber: docNumber,
          senderId: { $ne: sender._id } // Шукаємо в інших відправниках
        }).select('senderId senderName recipientFullName recipientPhone announcedPrice').lean();
        
        if (duplicateShipments.length > 0) {
          duplicateShipments.forEach((dup: any) => {
            const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                 dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                 (dup.announcedPrice || 0) > 0;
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
          // Автоматично архівуємо "Відправлення отримано" через 2 дні після дати отримання
          const recipientDate = new Date(newShipment.recipientDateTime);
          const now = new Date();
          const daysSinceReceipt = Math.floor((now.getTime() - recipientDate.getTime()) / (1000 * 60 * 60 * 24));
          if (daysSinceReceipt >= 2) {
            newShipment.isArchived = true;
          }
        } else if (status === 'відмова від отримання' && newShipment.recipientDateTime) {
          // Автоматично архівуємо "Відмова від отримання" з датою отримання
          newShipment.isArchived = true;
        }
        
        // Якщо нова відправка має бути архівована, перевіряємо унікальність
        // Архівуємо всі активні відправки з таким самим номером для цього ж відправника
        // ВАЖЛИВО: Перевіряємо senderId, щоб не архівувати відправлення інших відправників
        // ВАЖЛИВО: Не архівуємо відправки, які пов'язані з замовленнями
        if (newShipment.isArchived) {
          // Знаходимо всі активні відправки з таким самим номером
          const activeShipmentsToArchive = await Shipment.find({
            senderId: sender._id,
            documentNumber: docNumber,
            isArchived: { $ne: true }
          }).select('_id').lean();

          // Перевіряємо, чи якісь з них пов'язані з замовленнями
          const shipmentIds = activeShipmentsToArchive.map((s: any) => s._id);
          const linkedToOrder = await Sale.exists({
            invoiceIds: { $in: shipmentIds }
          });

          // Якщо жодна не пов'язана з замовленням, архівуємо всі
          if (!linkedToOrder) {
            await Shipment.updateMany({
              senderId: sender._id,
              documentNumber: docNumber,
              isArchived: { $ne: true }
            }, {
              isArchived: true
            });
          } else {
            // Якщо є пов'язані з замовленням, архівуємо тільки ті, що не пов'язані
            const linkedShipments = await Sale.find({
              invoiceIds: { $in: shipmentIds }
            }).select('invoiceIds').lean();

            const linkedIds = new Set();
            linkedShipments.forEach((sale: any) => {
              if (sale.invoiceIds) {
                sale.invoiceIds.forEach((id: any) => linkedIds.add(id.toString()));
              }
            });

            const idsToArchive = shipmentIds.filter((id: any) => !linkedIds.has(id.toString()));

            if (idsToArchive.length > 0) {
              await Shipment.updateMany({
                _id: { $in: idsToArchive }
              }, {
                isArchived: true
              });
            }
          }
        }
        
        await newShipment.save();
        savedShipments.push(newShipment);
        
        // Перевіряємо, чи існують дублікати в інших відправниках після створення нового відправлення
        const duplicateShipmentsAfterCreation = await Shipment.find({
          documentNumber: docNumber,
          senderId: { $ne: sender._id } // Шукаємо в інших відправниках
        }).select('senderId senderName recipientFullName recipientPhone announcedPrice').lean();
        
        // Якщо дані коректні, перевіряємо, чи не потрібно видалити некоректні дублікати
        if (isDataValid && duplicateShipmentsAfterCreation.length > 0) {
          const invalidDuplicates = duplicateShipmentsAfterCreation.filter((dup: any) => {
            const dupDataValid = dup.recipientFullName && dup.recipientFullName.trim() !== '' &&
                                 dup.recipientPhone && dup.recipientPhone.trim() !== '' &&
                                 (dup.announcedPrice || 0) > 0;
            return !dupDataValid;
          });
          
          if (invalidDuplicates.length > 0) {
            await Shipment.deleteMany({
              _id: { $in: invalidDuplicates.map((dup: any) => dup._id) }
            });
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

  // Автоматично оновлюємо номер телефону відправника з даних відправок
  // Шукаємо першу відправку з senderPhone і оновлюємо номер телефону відправника
  if (allShipments.length > 0) {
    const shipmentWithSenderPhone = allShipments.find((s: any) => s.senderPhone && s.senderPhone.trim() !== '');
    if (shipmentWithSenderPhone && shipmentWithSenderPhone.senderPhone) {
      const normalizedPhone = shipmentWithSenderPhone.senderPhone.replace(/\D/g, '');
      if (normalizedPhone && normalizedPhone.length >= 10) {
        // Оновлюємо номер телефону відправника, якщо він відрізняється
        const currentPhone = sender.phoneNumber ? sender.phoneNumber.replace(/\D/g, '') : '';
        if (currentPhone !== normalizedPhone) {
          sender.phoneNumber = normalizedPhone;
          senderNeedsSave = true;
        }
      }
    }
  }

  // Додаємо знайдені номери ЕН до списку відправника, щоб «Синхронізувати всі ЕН» і лічильник працювали.
  // Тимчасові CreatedOnTheBasis (переадресація/повернення) у documentNumbers НЕ додаємо.
  if (discoveredNumbers.size > 0) {
    const excludedSet = new Set(sender.excludedDocumentNumbers || []);
    const existingSet = new Set(sender.documentNumbers || []);
    const newNumbers = Array.from(discoveredNumbers).filter(
      (num: string) =>
        !existingSet.has(num) &&
        !excludedSet.has(num) &&
        !doNotRegisterNumbers.has(num)
    );
    if (newNumbers.length > 0) {
      sender.documentNumbers = [...(sender.documentNumbers || []), ...newNumbers];
    }
  }

  // Оновлюємо час останньої синхронізації
  sender.lastSyncAt = new Date();
  await sender.save();

  // Автоматично оновлюємо контроль оплати в замовленнях, прив'язаних до цих накладних
  await syncLinkedSalesControlPayments([
    ...savedShipments.map((s: any) => s._id),
    ...updatedShipments.map((s: any) => s._id),
  ]);

  return NextResponse.json({
    success: true,
    message: `Завантажено ${shipmentsToProcess.length} відправлень`,
    saved: savedShipments.length,
    updated: updatedShipments.length,
    total: shipmentsToProcess.length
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
    
    // Явний запит за діапазоном дат не потребує isActive — він не залежить від documentNumbers
    const isDateRangeRequest = !!(dateFrom && dateTo);
    if (!sender.isActive && !isDateRangeRequest) {
      return NextResponse.json(
        { error: 'Відправник неактивний' },
        { status: 400 }
      );
    }

    // Перевіряємо, чи використовувати автоматичне отримання відправок через getDocumentList
    const useAutoFetch = sender.useAutoFetch || false;

    // Якщо в запиті передані dateFrom та dateTo, використовуємо їх
    // Це пріоритет над useAutoFetch - користувач хоче завантажити за конкретним діапазон
    if (dateFrom && dateTo) {
      // Ручний діапазон дат
      // Перетворюємо дати з формату YYYY-MM-DD в dd.mm.YYYY для API Нової Пошти
      const formatDate = (dateStr: string) => {
        const [year, month, day] = dateStr.split('-');
        return `${day}.${month}.${year}`;
      };

      const dateFromFormatted = formatDate(dateFrom);
      const dateToFormatted = formatDate(dateTo);

      // Крок 1: Отримуємо тільки номери відправок через getDocumentList
      const documentNumbers: string[] = [];
      let currentPage = 1;
      let hasMore = true;
      const PAGE_SIZE = 100;

      while (hasMore) {
        const body = {
          apiKey: sender.apiKey,
          modelName: 'InternetDocument',
          calledMethod: 'getDocumentList',
          methodProperties: {
            DateTimeFrom: dateFromFormatted,
            DateTimeTo: dateToFormatted,
            Page: String(currentPage),
            Limit: String(PAGE_SIZE),
            GetFullList: '1'
          }
        };

        try {
          const res = await fetch('https://api.novaposhta.ua/v2.0/json/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(body)
          });

          const responseText = await res.text();

          if (responseText.trim().startsWith('<')) {
            console.error('getDocumentList повернув HTML:', responseText.substring(0, 500));
            break;
          }

          const data = JSON.parse(responseText);

          if (!data.success || !data.data) {
            console.error('getDocumentList помилка:', data.errors || data);
            break;
          }

          const shipments = Array.isArray(data.data) ? data.data : [];

          // Збираємо тільки номери відправок
          shipments.forEach((s: any) => {
            const docNumber = s.IntDocNumber || s.Number || s.DocumentNumber;
            if (docNumber && !documentNumbers.includes(docNumber)) {
              documentNumbers.push(docNumber);
            }
          });

          if (shipments.length < PAGE_SIZE) {
            hasMore = false;
          } else {
            currentPage++;
          }
        } catch (err: any) {
          console.error('Помилка getDocumentList:', err.message);
          break;
        }
      }

      if (documentNumbers.length === 0) {
        return NextResponse.json({
          success: true,
          message: 'Відправок не знайдено за вказаний період',
          saved: 0,
          updated: 0,
          total: 0
        });
      }

      // Крок 2: Отримуємо повні дані через TrackingDocument API
      // Використовуємо існуючу логіку для отримання даних по номерах
      const allShipments: any[] = [];
      const BATCH_SIZE = 100;

      for (let i = 0; i < documentNumbers.length; i += BATCH_SIZE) {
        const batch = documentNumbers.slice(i, i + BATCH_SIZE);

        const body = {
          apiKey: sender.apiKey,
          modelName: 'TrackingDocument',
          calledMethod: 'getStatusDocuments',
          methodProperties: {
            Documents: batch.map((docNumber: string) => ({
              DocumentNumber: docNumber
            }))
          }
        };

        try {
          const res = await fetch('https://api.novaposhta.ua/v2.0/json/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(body)
          });

          const responseText = await res.text();

          if (responseText.trim().startsWith('<')) {
            console.error('getStatusDocuments повернув HTML:', responseText.substring(0, 500));
            continue;
          }

          const data = JSON.parse(responseText);

          if (!data.success || !data.data) {
            console.error('getStatusDocuments помилка:', data.errors || data);
            continue;
          }

          const shipments = Array.isArray(data.data) ? data.data : [];
          allShipments.push(...shipments);
        } catch (err: any) {
          console.error('Помилка getStatusDocuments:', err.message);
        }
      }

      if (allShipments.length === 0) {
        return NextResponse.json({
          success: true,
          message: 'Не вдалося отримати дані відправок',
          saved: 0,
          updated: 0,
          total: 0
        });
      }

      return await processShipments(allShipments, sender);
    }

    // useAutoFetch використовується тільки для автоматичної синхронізації
    // Для ручної синхронізації (через кнопку "Синхронізувати всі ЕН") завжди використовуємо номери ЕН
    // Перевіряємо, чи це автоматична синхронізація (через cron або internal request)
    const isAutoSync = isInternalRequest || request.headers.get('X-Auto-Sync') === 'true';

    if (useAutoFetch && isAutoSync) {
      // Автоматичне отримання відправок через getDocumentList за останній день
      const dateTo = new Date();
      const dateFrom = new Date(dateTo.getTime() - 1 * 24 * 60 * 60 * 1000); // 1 день

      // Перетворюємо дати в формат dd.mm.YYYY для API Нової Пошти
      const formatDate = (date: Date) => {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}.${month}.${year}`;
      };

      const dateFromFormatted = formatDate(dateFrom);
      const dateToFormatted = formatDate(dateTo);

      // Крок 1: Отримуємо тільки номери відправок через getDocumentList
      const documentNumbers: string[] = [];
      let currentPage = 1;
      let hasMore = true;
      const PAGE_SIZE = 100;

      while (hasMore) {
        const body = {
          apiKey: sender.apiKey,
          modelName: 'InternetDocument',
          calledMethod: 'getDocumentList',
          methodProperties: {
            DateTimeFrom: dateFromFormatted,
            DateTimeTo: dateToFormatted,
            Page: String(currentPage),
            Limit: String(PAGE_SIZE),
            GetFullList: '1'
          }
        };

        try {
          const res = await fetch('https://api.novaposhta.ua/v2.0/json/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(body)
          });

          const responseText = await res.text();

          if (responseText.trim().startsWith('<')) {
            console.error('getDocumentList повернув HTML:', responseText.substring(0, 500));
            break;
          }

          const data = JSON.parse(responseText);

          if (!data.success || !data.data) {
            console.error('getDocumentList помилка:', data.errors || data);
            break;
          }

          const shipments = Array.isArray(data.data) ? data.data : [];

          // Збираємо тільки номери відправок
          shipments.forEach((s: any) => {
            const docNumber = s.IntDocNumber || s.Number || s.DocumentNumber;
            if (docNumber && !documentNumbers.includes(docNumber)) {
              documentNumbers.push(docNumber);
            }
          });

          if (shipments.length < PAGE_SIZE) {
            hasMore = false;
          } else {
            currentPage++;
          }
        } catch (err: any) {
          console.error('Помилка getDocumentList:', err.message);
          break;
        }
      }

      if (documentNumbers.length === 0) {
        return NextResponse.json({
          success: true,
          message: 'Відправок не знайдено за вказаний період',
          saved: 0,
          updated: 0,
          total: 0
        });
      }

      // Крок 2: Отримуємо повні дані через TrackingDocument API
      const allShipments: any[] = [];
      const BATCH_SIZE = 100;

      for (let i = 0; i < documentNumbers.length; i += BATCH_SIZE) {
        const batch = documentNumbers.slice(i, i + BATCH_SIZE);

        const body = {
          apiKey: sender.apiKey,
          modelName: 'TrackingDocument',
          calledMethod: 'getStatusDocuments',
          methodProperties: {
            Documents: batch.map((docNumber: string) => ({
              DocumentNumber: docNumber
            }))
          }
        };

        try {
          const res = await fetch('https://api.novaposhta.ua/v2.0/json/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(body)
          });

          const responseText = await res.text();

          if (responseText.trim().startsWith('<')) {
            console.error('getStatusDocuments повернув HTML:', responseText.substring(0, 500));
            continue;
          }

          const data = JSON.parse(responseText);

          if (!data.success || !data.data) {
            console.error('getStatusDocuments помилка:', data.errors || data);
            continue;
          }

          const shipments = Array.isArray(data.data) ? data.data : [];
          allShipments.push(...shipments);
        } catch (err: any) {
          console.error('Помилка getStatusDocuments:', err.message);
        }
      }

      if (allShipments.length === 0) {
        return NextResponse.json({
          success: true,
          message: 'Не вдалося отримати дані відправок',
          saved: 0,
          updated: 0,
          total: 0
        });
      }

      return await processShipments(allShipments, sender);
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
    } else {
      // Base list: all sender ENs minus excluded numbers.
      // Active (non-archived) shipments are always synced, even if their numbers
      // are missing from sender.documentNumbers.
      // Temporary CreatedOnTheBasis documents are not scanned separately because
      // they are updated through the main EN.
      const excluded = sender.excludedDocumentNumbers || [];
      const excludedSet = new Set(excluded);
      const baseNumbers = Array.from(new Set<string>(
        (sender.documentNumbers || []).filter((num: string) => num && !excludedSet.has(num))
      ));

      const [activeShipmentNumbers, archivedShipmentNumbers, linkedBasisNumbers] = await Promise.all([
        Shipment.distinct('documentNumber', {
          senderId: sender._id,
          isArchived: { $ne: true },
          documentNumber: { $exists: true, $ne: '' }
        }),
        baseNumbers.length > 0
          ? Shipment.distinct('documentNumber', {
              senderId: sender._id,
              isArchived: true,
              documentNumber: { $in: baseNumbers }
            })
          : Promise.resolve([]),
        Shipment.distinct('lastCreatedOnTheBasisNumber', {
          senderId: sender._id,
          lastCreatedOnTheBasisNumber: { $exists: true, $nin: [null, ''] }
        })
      ]);

      const linkedBasisNumberSet = new Set(
        linkedBasisNumbers.filter((num): num is string => typeof num === 'string' && num.length > 0)
      );
      const allActiveNumberSet = new Set(
        activeShipmentNumbers
          .filter((num): num is string => typeof num === 'string' && num.length > 0 && !excludedSet.has(num))
      );
      const activeNumberSet = new Set(
        Array.from(allActiveNumberSet).filter((num: string) => !linkedBasisNumberSet.has(num))
      );

      // Numbers that exist only as archived shipments are skipped to avoid extra API calls
      const archivedOnlyNumbers = new Set(
        archivedShipmentNumbers.filter(
          (num): num is string => typeof num === 'string' && num.length > 0 && !allActiveNumberSet.has(num)
        )
      );

      numbersToSync = Array.from(new Set<string>([
        ...baseNumbers.filter((num: string) => !archivedOnlyNumbers.has(num) && !linkedBasisNumberSet.has(num)),
        ...activeNumberSet
      ]));

      isFullSync = true; // Without explicit documentNumbers this is always a full sync
    }

    // Auto-sync without useAutoFetch must not fall back to date-range sync:
    // if no active/non-archived numbers remain after filtering, record success.
    if (numbersToSync.length === 0 && isAutoSync && !useAutoFetch) {
      if (isFullSync) {
        sender.lastSyncAt = new Date();
        await sender.save();
      }

      return NextResponse.json({
        success: true,
        message: 'Немає активних ЕН для синхронізації',
        saved: 0,
        updated: 0,
        total: 0
      });
    }
    
    // Якщо є номери документів, використовуємо TrackingDocument.getStatusDocuments
    // Батчами (як «Оновити дані накладної», але пачками до 100) — по одному запиту на ЕН
    // раніше призводило до таймаутів і неповного оновлення статусів при масовій синхронізації
    if (numbersToSync.length > 0) {
      const allShipments: any[] = [];
      const phoneNumber = sender.phoneNumber || '';
      const BATCH_SIZE = 100;
      const DELAY_BETWEEN_BATCHES = 500;

      for (let batchStart = 0; batchStart < numbersToSync.length; batchStart += BATCH_SIZE) {
        const batch = numbersToSync.slice(batchStart, batchStart + BATCH_SIZE);

        const trackingBody = {
          apiKey: sender.apiKey,
          modelName: 'TrackingDocument',
          calledMethod: 'getStatusDocuments',
          methodProperties: {
            Documents: batch.map((docNumber: string) => ({
              DocumentNumber: docNumber,
              ...(phoneNumber ? { Phone: phoneNumber } : {})
            }))
          }
        };

        try {
          let trackingRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify(trackingBody)
          });

          let trackingText = await trackingRes.text();

          if (trackingText.trim().startsWith('<')) {
            console.error('getStatusDocuments повернув HTML для батчу');
            continue;
          }

          let trackingData = JSON.parse(trackingText);

          // Rate limiting — повторюємо батч до 3 разів із зростаючою паузою
          for (let attempt = 0; attempt < 3; attempt++) {
            if (trackingData.success || !trackingData.errorCodes?.includes('20000401501')) {
              break;
            }
            const waitTime = trackingData.info?.find((i: string) => i.includes('after'))?.match(/(\d+)\s*seconds?/i)?.[1] || '2';
            const waitSeconds = parseInt(waitTime) + 1 + attempt;
            await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000));

            trackingRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              },
              body: JSON.stringify(trackingBody)
            });
            trackingText = await trackingRes.text();
            if (!trackingText.trim().startsWith('<')) {
              trackingData = JSON.parse(trackingText);
            }
          }

          if (trackingData.success && trackingData.data && trackingData.data.length > 0) {
            for (const trackingDoc of trackingData.data) {
              const status = trackingDoc.Status || trackingDoc.StatusName || '';
              const isNotFound = status.includes('Номер не знайдено') || status.includes('не знайдено');

              if (isNotFound) {
                // Не архівуємо автоматично: "не знайдено" може бути тимчасовою
                // помилкою API, а відправка може мати активний статус
                continue;
              }

              allShipments.push(trackingDoc);
            }
          }
        } catch (err: any) {
          console.error('Помилка батчу getStatusDocuments:', err.message);
        }

        if (batchStart + BATCH_SIZE < numbersToSync.length) {
          await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
        }
      }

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
        
        // Removed console.log;
        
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
            // Removed console.log;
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
              // Removed console.log;
              data = JSON.parse(altResponseText);
              success = true;
              break; // Виходимо з циклу, якщо знайшли працюючий варіант
            } else {
              // Removed console.log;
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
        
        // Removed console.log;
        
        // Чекаємо вказаний час
        await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000));
        
        // Повторюємо запит
        // Removed console.log;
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
      // Removed console.log;
      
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
              // Removed console.log;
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
          // Removed console.log;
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
                // Removed console.log;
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
    
    // Додаткова діагностика: перевіряємо, чи не додаються номери з lastCreatedOnTheBasisNumber
    if (process.env.NODE_ENV === 'development') {
      const lastCreatedNumbers = allShipments
        .filter((s: any) => s.lastCreatedOnTheBasisNumber)
        .map((s: any) => s.lastCreatedOnTheBasisNumber);
      
      const lastCreatedNotInList = lastCreatedNumbers.filter((num: string) => !sender.documentNumbers.includes(num));
    }
    
    // Removed console.log;
    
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
          // Removed console.log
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
            // Removed console.log
            continue; // Пропускаємо архівовані відправки
          }
          
          // Створюємо нове відправлення
          // Важливо: dateCreated має бути датою створення ЕН з API, а не датою додавання в базу
          // Видаляємо dateCreated з shipmentDoc, якщо воно невалідне, щоб Mongoose не встановлював значення за замовчуванням
          if (!shipmentDoc.dateCreated) {
            delete shipmentDoc.dateCreated;
          }
          
          // Removed console.log
          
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
          // Removed console.log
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

    // Автоматично оновлюємо номер телефону відправника з даних відправок
    // Шукаємо першу відправку з senderPhone і оновлюємо номер телефону відправника
    if (allShipments.length > 0) {
      const shipmentWithSenderPhone = allShipments.find((s: any) => s.senderPhone && s.senderPhone.trim() !== '');
      if (shipmentWithSenderPhone && shipmentWithSenderPhone.senderPhone) {
        const normalizedPhone = shipmentWithSenderPhone.senderPhone.replace(/\D/g, '');
        if (normalizedPhone && normalizedPhone.length >= 10) {
          // Оновлюємо номер телефону відправника, якщо він відрізняється
          const currentPhone = sender.phoneNumber ? sender.phoneNumber.replace(/\D/g, '') : '';
          if (currentPhone !== normalizedPhone) {
            sender.phoneNumber = normalizedPhone;
          }
        }
      }
    }

    // Оновлюємо час останньої синхронізації тільки якщо це повна синхронізація всіх ЕН відправника
    if (isFullSync) {
      sender.lastSyncAt = new Date();
      await sender.save();
      // Removed console.log;
    } else {
      // Removed console.log;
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
    
    // Автоматично оновлюємо контроль оплати в замовленнях, прив'язаних до цих накладних
    await syncLinkedSalesControlPayments([
      ...savedShipments.map((s: any) => s._id),
      ...updatedShipments.map((s: any) => s._id),
    ]);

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

