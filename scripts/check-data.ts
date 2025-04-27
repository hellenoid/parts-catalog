import mongoose from 'mongoose';
import Part from '../app/api/models/Part';

const MONGODB_URI = 'mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0';

async function analyzeData() {
  try {
    console.log('Connecting to MongoDB Atlas...');
    await mongoose.connect(MONGODB_URI);
    console.log('Connected successfully!');

    // Загальна кількість документів
    const totalCount = await Part.countDocuments();
    console.log(`\nTotal documents: ${totalCount}`);

    // Статистика по брендах
    const brandStats = await Part.aggregate([
      {
        $group: {
          _id: '$brand.name',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);
    console.log('\nTop 10 brands:');
    brandStats.forEach(brand => {
      console.log(`${brand._id}: ${brand.count} parts`);
    });

    // Статистика по моделях
    const modelStats = await Part.aggregate([
      {
        $group: {
          _id: '$model',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);
    console.log('\nTop 10 models:');
    modelStats.forEach(model => {
      console.log(`${model._id}: ${model.count} parts`);
    });

    // Перевірка пустих важливих полів
    const emptyFields = await Part.aggregate([
      {
        $project: {
          hasName: { $ne: ['$name', ''] },
          hasBrand: { $ne: ['$brand.name', ''] },
          hasModel: { $ne: ['$model', ''] },
          hasItemNumber: { $ne: ['$item.number', ''] },
          hasPreview: { $size: '$preview' }
        }
      },
      {
        $group: {
          _id: null,
          emptyName: { 
            $sum: { $cond: ['$hasName', 0, 1] }
          },
          emptyBrand: {
            $sum: { $cond: ['$hasBrand', 0, 1] }
          },
          emptyModel: {
            $sum: { $cond: ['$hasModel', 0, 1] }
          },
          emptyItemNumber: {
            $sum: { $cond: ['$hasItemNumber', 0, 1] }
          },
          noPreview: {
            $sum: { $cond: [{ $eq: ['$hasPreview', 0] }, 1, 0] }
          }
        }
      }
    ]);
    console.log('\nEmpty fields statistics:');
    if (emptyFields.length > 0) {
      console.log('Empty name:', emptyFields[0].emptyName);
      console.log('Empty brand:', emptyFields[0].emptyBrand);
      console.log('Empty model:', emptyFields[0].emptyModel);
      console.log('Empty item number:', emptyFields[0].emptyItemNumber);
      console.log('No preview images:', emptyFields[0].noPreview);
    }

    // Приклад документа
    const sampleDoc = await Part.findOne({
      name: { $ne: '' },
      'brand.name': { $ne: '' },
      model: { $ne: '' }
    });
    console.log('\nSample document structure:');
    console.log(JSON.stringify(sampleDoc, null, 2));

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
  } catch (error) {
    console.error('Error:', error);
  }
}

analyzeData(); 