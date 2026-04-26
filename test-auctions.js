const { MongoClient } = require('mongodb');

async function checkAuctions() {
  const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
  
  try {
    await client.connect();
    const db = client.db();
    const auctions = db.collection('auctions');
    
    // Перевіряємо всі аукціони
    const allAuctions = await auctions.find({}).toArray();
    console.log('Всі аукціони:', allAuctions.length);
    
    // Перевіряємо аукціони за березень 2026
    const marchAuctions = await auctions.find({
      winDate: {
        $gte: new Date('2026-03-01'),
        $lte: new Date('2026-03-31')
      }
    }).toArray();
    
    console.log('Аукціони за березень 2026:', marchAuctions.length);
    marchAuctions.forEach(auction => {
      console.log(`- ${auction.carMake} ${auction.carModel}, userId: ${auction.userId}, winDate: ${auction.winDate}`);
    });
    
    // Перевіряємо користувачів
    const users = db.collection('users');
    const allUsers = await users.find({}).toArray();
    console.log('Всі користувачі:', allUsers.length);
    allUsers.forEach(user => {
      console.log(`- ${user.name} (${user._id}), role: ${user.role}`);
    });
    
  } catch (error) {
    console.error('Помилка:', error);
  } finally {
    await client.close();
  }
}

checkAuctions();
