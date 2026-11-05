const { MongoClient, ObjectId } = require('mongodb');
const axios = require('axios');

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('MONGODB_URI is required');
  process.exit(1);
}

// Нова Пошта API
const NP_API_URL = 'https://api.novaposhta.ua/v2.0/json/';

/**
 * Отримання статусу відправки за номером документа
 */
async function getDocumentStatus(documentNumber, apiKey) {
  try {
    const response = await axios.post(NP_API_URL, {
      apiKey: apiKey,
      modelName: 'TrackingDocument',
      calledMethod: 'getStatusDocuments',
      methodProperties: {
        Documents: [
          {
            DocumentNumber: documentNumber
          }
        ]
      }
    });

    const data = response.data;
    if (data.success && data.data && data.data.length > 0) {
      return data.data[0];
    }
    return null;
  } catch (error) {
    console.error(`Помилка отримання статусу для ${documentNumber}:`, error.message);
    return null;
  }
}

/**
 * Оновлення відправки в базі даних
 */
async function updateShipment(collection, shipmentId, documentStatus) {
  if (!documentStatus) {
    return null;
  }

  const updateData = {
    status: documentStatus.Status,
    statusName: documentStatus.StatusName,
    statusCode: documentStatus.StatusCode,
    statusDescription: documentStatus.StatusDescription,
    warehouseRecipient: documentStatus.WarehouseRecipient,
    warehouseRecipientAddress: documentStatus.WarehouseRecipientAddress,
    deliveryDate: documentStatus.DeliveryDate,
    deliveryTime: documentStatus.DeliveryTime,
    actualDeliveryDate: documentStatus.ActualDeliveryDate,
    estimatedDeliveryDate: documentStatus.EstimatedDeliveryDate,
    recipientPhone: documentStatus.RecipientPhone,
    recipientName: documentStatus.RecipientName,
    recipientAddress: documentStatus.RecipientAddress,
    weight: documentStatus.Weight,
    volumeWeight: documentStatus.VolumeWeight,
    cost: documentStatus.Cost,
    costOnSite: documentStatus.CostOnSite,
    redelivery: documentStatus.Redelivery,
    lastSyncAt: new Date()
  };

  const result = await collection.updateOne(
    { _id: new ObjectId(shipmentId) },
    { $set: updateData }
  );

  return result;
}

/**
 * Основна функція синхронізації
 */
async function main() {
  const client = new MongoClient(MONGODB_URI);
  
  try {
    await client.connect();
    console.log('✅ Підключено до MongoDB');
    
    const db = client.db('parts-catalog');
    const sendersCollection = db.collection('senders');
    const shipmentsCollection = db.collection('shipments');
    
    const now = new Date();
    const results = {
      synced: 0,
      skipped: 0,
      errors: 0,
      details: []
    };
    
    // Отримуємо всіх активних відправників з номерами документів
    const senders = await sendersCollection.find({
      isActive: true,
      documentNumbers: { $exists: true, $ne: [], $not: { $size: 0 } }
    }).toArray();
    
    console.log(`📋 Знайдено ${senders.length} активних відправників`);
    
    if (senders.length === 0) {
      console.log('⚠️ Немає активних відправників для синхронізації');
      return;
    }
    
    // Синхронізуємо кожного відправника
    for (const sender of senders) {
      const intervalMinutes = sender.syncIntervalMinutes || 30;
      const intervalMs = intervalMinutes * 60 * 1000;

      console.log(`\n🔄 Обробка відправника: ${sender.name}`);

      // Перевіряємо, чи є API ключ
      if (!sender.apiKey) {
        console.log(`  - ⚠️ Відправник не має API ключа, пропускаємо`);
        results.skipped++;
        results.details.push({
          sender: sender.name,
          status: 'skipped',
          reason: 'Відсутній API ключ'
        });
        continue;
      }

      // Перевіряємо, чи потрібна синхронізація
      let shouldSync = false;

      if (!sender.lastSyncAt) {
        shouldSync = true;
        console.log(`  - Немає lastSyncAt, синхронізуємо одразу`);
      } else {
        const timeSinceLastSync = now.getTime() - new Date(sender.lastSyncAt).getTime();
        const timeSinceLastSyncMinutes = Math.round(timeSinceLastSync / 60000);

        console.log(`  - Інтервал: ${intervalMinutes} хв, з останньої синхронізації: ${timeSinceLastSyncMinutes} хв`);

        if (timeSinceLastSync >= intervalMs) {
          shouldSync = true;
          console.log(`  - Пройшло достатньо часу, синхронізуємо`);
        }
      }

      if (!shouldSync) {
        const timeUntilNextSync = intervalMs - (now.getTime() - new Date(sender.lastSyncAt).getTime());
        const timeUntilNextSyncMinutes = Math.round(timeUntilNextSync / 60000);
        results.skipped++;
        results.details.push({
          sender: sender.name,
          status: 'skipped',
          reason: `Наступна синхронізація через ${timeUntilNextSyncMinutes} хв`
        });
        console.log(`  - ⏭️ Пропускаємо, наступна синхронізація через ${timeUntilNextSyncMinutes} хв`);
        continue;
      }

      // Синхронізуємо всі номери документів відправника
      const documentNumbers = sender.documentNumbers || [];
      console.log(`  - Номери документів: ${documentNumbers.join(', ')}`);

      let syncedCount = 0;
      let errorCount = 0;

      for (const docNumber of documentNumbers) {
        try {
          console.log(`    - Отримую статус для ${docNumber}...`);

          const documentStatus = await getDocumentStatus(docNumber, sender.apiKey);

          if (documentStatus) {
            // Знаходимо відправку в базі за номером документа
            const shipment = await shipmentsCollection.findOne({
              trackingNumber: docNumber
            });

            if (shipment) {
              const updateResult = await updateShipment(shipmentsCollection, shipment._id, documentStatus);

              if (updateResult && updateResult.modifiedCount > 0) {
                syncedCount++;
                console.log(`    - ✅ Оновлено: ${docNumber} (${documentStatus.StatusName})`);
              } else {
                console.log(`    - ℹ️ Статус без змін: ${docNumber} (${documentStatus.StatusName})`);
              }
            } else {
              console.log(`    - ⚠️ Відправку не знайдено в базі: ${docNumber}`);
            }
          } else {
            errorCount++;
            console.log(`    - ❌ Не вдалося отримати статус: ${docNumber}`);
          }

          // Затримка між запитами до API
          await new Promise(resolve => setTimeout(resolve, 500));

        } catch (error) {
          errorCount++;
          console.error(`    - ❌ Помилка синхронізації ${docNumber}:`, error.message);
        }
      }

      // Оновлюємо lastSyncAt відправника
      await sendersCollection.updateOne(
        { _id: sender._id },
        { $set: { lastSyncAt: now } }
      );

      results.synced += syncedCount;
      results.errors += errorCount;
      results.details.push({
        sender: sender.name,
        status: 'success',
        synced: syncedCount,
        errors: errorCount
      });

      console.log(`  - Результат: ${syncedCount} оновлено, ${errorCount} помилок`);

      // Затримка між відправниками
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    console.log('\n' + '='.repeat(50));
    console.log('📊 Результати синхронізації:');
    console.log(`  - Синхронізовано: ${results.synced}`);
    console.log(`  - Пропущено: ${results.skipped}`);
    console.log(`  - Помилок: ${results.errors}`);
    console.log(`  - Деталі:`, JSON.stringify(results.details, null, 2));
    console.log('='.repeat(50));
    
  } catch (error) {
    console.error('❌ Помилка синхронізації:', error);
    process.exit(1);
  } finally {
    await client.close();
    console.log('🔌 Відключено від MongoDB');
  }
}

main();
