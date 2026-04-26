const { MongoClient } = require('mongodb');

// Connection string - replace with your actual MongoDB connection
const uri = "mongodb://localhost:27017/parts-catalog";

async function checkSalesAndShipments() {
  const client = new MongoClient(uri);
  
  try {
    await client.connect();
    console.log('Connected to MongoDB');
    
    const database = client.db('parts-catalog');
    const sales = database.collection('sales');
    const shipments = database.collection('shipments');
    
    // Find sales around the problematic date (2026-01-03 to 2026-01-10)
    const startDate = new Date('2026-01-03');
    const endDate = new Date('2026-01-10T23:59:59.999Z');
    
    const query = {
      saleDate: {
        $gte: startDate,
        $lte: endDate
      }
    };
    
    console.log('Query:', JSON.stringify(query, null, 2));
    
    const problematicSales = await sales.find(query).toArray();
    
    console.log(`Found ${problematicSales.length} sales in the problematic date range`);
    
    // Check each sale for invoiceIds and corresponding shipments
    for (let i = 0; i < problematicSales.length; i++) {
      const sale = problematicSales[i];
      console.log(`\n=== Sale ${i + 1} ===`);
      console.log('Sale Number:', sale.saleNumber);
      console.log('Sale Date:', sale.saleDate);
      console.log('Invoice IDs:', sale.invoiceIds);
      
      if (sale.invoiceIds && sale.invoiceIds.length > 0) {
        console.log('✓ Has invoiceIds');
        
        // Check if each invoiceId exists in shipments collection
        for (let j = 0; j < sale.invoiceIds.length; j++) {
          const invoiceId = sale.invoiceIds[j];
          console.log(`  Checking invoice ID ${j + 1}: ${invoiceId}`);
          
          // Try to find the shipment
          const shipment = await shipments.findOne({ _id: invoiceId });
          
          if (shipment) {
            console.log(`    ✓ Found shipment with documentNumber: ${shipment.documentNumber}`);
            console.log(`    Status: ${shipment.status}`);
          } else {
            console.log(`    ✗ No shipment found with this ID`);
            
            // Try to find by documentNumber if it looks like one
            if (invoiceId.length > 10) {
              const shipmentByDoc = await shipments.findOne({ documentNumber: invoiceId });
              if (shipmentByDoc) {
                console.log(`    ✓ Found shipment by documentNumber: ${shipmentByDoc.documentNumber}`);
                console.log(`      Shipment _id: ${shipmentByDoc._id}`);
              }
            }
          }
        }
      } else {
        console.log('✗ No invoiceIds');
      }
    }
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await client.close();
  }
}

checkSalesAndShipments();
