import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Car from '../models/Car';
import Part from '../models/Part';

const escapeRegex = (text: string) => {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');
    const universalSearch = searchParams.get('universalSearch');
    const carType = searchParams.get('carType'); // Фільтр по типу автомобіля
    const supply = searchParams.get('supply'); // Фільтр по поставці
    const sortBy = searchParams.get('sortBy'); // Параметр сортування
    
    await connectDB();
    
    if (universalSearch) {
      const searchTerms = universalSearch.split(' ').filter(term => term.length > 0);
      const escapedTerms = searchTerms.map(escapeRegex);

      const fieldsToSearch = [
        'brand', 'modelName', 'donorNumber', 'vin', 'year', 'body', 'engine',
        'equipment', 'driveTrain', 'transmissionType', 'transmissionModel',
        'color', 'status', 'steeringWheel', 'description', 'note', 'storage', 'supply'
      ];

      const matchConditions = escapedTerms.map(term => ({
        $or: fieldsToSearch.map(field => ({
          [field]: new RegExp(term, 'i')
        }))
      }));

      // Додаємо фільтр по типу автомобіля, якщо вказано
      if (carType) {
        if (carType === 'donor') {
          // Для донорів показуємо всі автомобілі (включно з тими, що не мають carType)
          matchConditions.push({
            $or: [
              { carType: 'donor' },
              { carType: { $exists: false } },
              { carType: null }
            ]
          } as any);
        } else {
          // Для автомобілів на продаж показуємо тільки ті, що мають carType: 'restored'
          matchConditions.push({ carType: 'restored' } as any);
        }
      }

      // Додаємо фільтр по поставці, якщо вказано
      if (supply && supply !== 'all') {
        matchConditions.push({ supply: supply } as any);
      }

      const matchQuery = {
        $and: matchConditions
      };

      // Визначаємо сортування
      let sortCriteria: any = { brand: 1, modelName: 1, year: -1, vin: 1 };
      if (sortBy === 'date') {
        sortCriteria = { createdAt: -1, brand: 1, modelName: 1, year: -1, vin: 1 };
      } else if (sortBy === 'supply') {
        sortCriteria = { supply: 1, brand: 1, modelName: 1, year: -1, vin: 1 };
      } else if (sortBy === 'supply-desc') {
        sortCriteria = { supply: -1, brand: 1, modelName: 1, year: -1, vin: 1 };
      } else if (sortBy === 'brand') {
        sortCriteria = { brand: 1, modelName: 1, year: -1, vin: 1 };
      }

      const pipeline: any[] = [
        { $match: matchQuery },
        { $sort: sortCriteria },
        {
          $facet: {
            cars: [
              { $skip: skip },
              { $limit: limit },
              // Додаємо lookup для підрахунку запчастин (оптимізовано)
              {
                $lookup: {
                  from: 'parts',
                  localField: 'donorNumber',
                  foreignField: 'donorNumber',
                  as: 'parts',
                  pipeline: [
                    { $count: 'count' }
                  ]
                }
              },
              {
                $addFields: {
                  partsCount: { $ifNull: [{ $arrayElemAt: ['$parts.count', 0] }, 0] }
                }
              },
              { $project: { parts: 0 } } // Прибираємо масив parts
            ],
            totalCount: [{ $count: 'total' }]
          }
        }
      ];

      const result = await Car.aggregate(pipeline);
      const cars = result[0].cars;
      const total = result[0].totalCount[0] ? result[0].totalCount[0].total : 0;
      
      return NextResponse.json({
        cars,
        total,
        hasMore: skip + cars.length < total,
      });

    } else {
        // Handle non-search requests
        const brand = searchParams.get('brand');
        const modelName = searchParams.get('modelName');
        const year = searchParams.get('year');
        const engine = searchParams.get('engine');
        const color = searchParams.get('color');
        const donorNumber = searchParams.get('donorNumber');
        
        let query: any = {};
        const andConditions = [];
        if (brand) andConditions.push({ brand: new RegExp(brand, 'i') });
        if (modelName) andConditions.push({ modelName: new RegExp(modelName, 'i') });
        if (year) andConditions.push({ year: new RegExp(year, 'i') });
        if (engine) andConditions.push({ engine: new RegExp(engine, 'i') });
        if (color) andConditions.push({ color: new RegExp(color, 'i') });
        if (donorNumber) andConditions.push({ donorNumber: new RegExp(donorNumber, 'i') });
        if (supply && supply !== 'all') andConditions.push({ supply: supply });
        if (carType) {
          if (carType === 'donor') {
            // Для донорів показуємо всі автомобілі (включно з тими, що не мають carType)
            andConditions.push({ 
              $or: [
                { carType: 'donor' },
                { carType: { $exists: false } },
                { carType: null }
              ]
            });
          } else {
            // Для автомобілів на продаж показуємо тільки ті, що мають carType: 'restored'
            andConditions.push({ carType: 'restored' });
          }
        }
        if (andConditions.length > 0) {
          query = { $and: andConditions };
        }
    
        // Визначаємо сортування для не-пошукових запитів
        let sortCriteria: any = { brand: 1, modelName: 1, year: -1, vin: 1 };
        if (sortBy === 'date') {
          sortCriteria = { createdAt: -1, brand: 1, modelName: 1, year: -1, vin: 1 };
        } else if (sortBy === 'supply') {
          sortCriteria = { supply: 1, brand: 1, modelName: 1, year: -1, vin: 1 };
        } else if (sortBy === 'supply-desc') {
          sortCriteria = { supply: -1, brand: 1, modelName: 1, year: -1, vin: 1 };
        } else if (sortBy === 'brand') {
          sortCriteria = { brand: 1, modelName: 1, year: -1, vin: 1 };
        }

        const cars = await Car.aggregate([
            { $match: query },
            // Додаємо lookup для підрахунку запчастин (оптимізовано)
            {
              $lookup: {
                from: 'parts',
                localField: 'donorNumber',
                foreignField: 'donorNumber',
                as: 'parts',
                pipeline: [
                  { $count: 'count' }
                ]
              }
            },
            {
              $addFields: {
                partsCount: { $ifNull: [{ $arrayElemAt: ['$parts.count', 0] }, 0] }
              }
            },
            { $project: { parts: 0 } }, // Прибираємо масив parts
            { $sort: sortCriteria },
            { $skip: skip },
            { $limit: limit }
          ]);
    
        const total = await Car.countDocuments(query);
        
        return NextResponse.json({
          cars,
          total,
          hasMore: skip + cars.length < total,
        });
    }
  } catch (error) {
    console.error('API Cars Error:', error);
    return new NextResponse(
      JSON.stringify({
        error: 'Помилка при отриманні автомобілів',
        details: error instanceof Error ? error.message : 'Невідома помилка',
      }),
      {
        status: 500,
      }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { checkDuplicate, vin, donorNumber, excludeId } = body;

    // Check for duplicates mode
    if (checkDuplicate) {
      await connectDB();
      const query: any = {
        $and: []
      };

      if (vin) {
        query.$and.push({ vin: vin });
      }
      if (donorNumber) {
        query.$and.push({ donorNumber: donorNumber });
      }
      if (excludeId) {
        query.$and.push({ _id: { $ne: excludeId } });
      }

      // Also filter by donor type
      query.$and.push({
        $or: [
          { carType: 'donor' },
          { carType: { $exists: false } },
          { carType: null }
        ]
      });

      const duplicate = await Car.findOne(query);
      return NextResponse.json({ exists: !!duplicate, duplicate });
    }

    // Create car mode
    const { brand, modelName, carType, donorNumber: donorNumberCreate, year, engine, color, price, description, body: carBody, equipment, driveTrain, transmissionType, transmissionModel, steeringWheel, storage, status, vin: vinCreate, mileage, mileageUnit, note, supply, images, cloudinaryImages } = body;

    if (!brand || !modelName) {
      return NextResponse.json({ error: 'Марка та модель є обов\'язковими полями' }, { status: 400 });
    }

    await connectDB();

    const newCar = new Car({
      brand,
      modelName,
      carType: carType || 'donor',
      donorNumber: donorNumberCreate,
      year,
      engine,
      color,
      price: price !== undefined && price !== null && price !== '' ? parseFloat(price) : undefined,
      description,
      body: carBody,
      equipment,
      driveTrain,
      transmissionType,
      transmissionModel,
      steeringWheel,
      storage,
      status,
      vin: vinCreate,
      mileage: mileage !== undefined && mileage !== null && mileage !== '' ? parseFloat(mileage) : undefined,
      mileageUnit,
      note,
      supply,
      images: images || [],
      cloudinaryImages: cloudinaryImages || [],
      active: true
    });

    const savedCar = await newCar.save();

    return NextResponse.json(savedCar, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при створенні автомобіля' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID автомобіля є обов\'язковим' }, { status: 400 });
    }

    const body = await request.json();
    const { brand, modelName, carType, donorNumber, year, engine, color, price, description, body: carBody, equipment, driveTrain, transmissionType, transmissionModel, steeringWheel, storage, status, vin, mileage, mileageUnit, note, supply, images, cloudinaryImages } = body;

    if (!brand || !modelName) {
      return NextResponse.json({ error: 'Марка та модель є обов\'язковими полями' }, { status: 400 });
    }

    await connectDB();

    const updatedCar = await Car.findByIdAndUpdate(
      id,
      {
        brand,
        modelName,
        carType: carType || 'donor',
        donorNumber,
        year,
        engine,
        color,
        price: price !== undefined && price !== null && price !== '' ? parseFloat(price) : undefined,
        description,
        body: carBody,
        equipment,
        driveTrain,
        transmissionType,
        transmissionModel,
        steeringWheel,
        storage,
        status,
        vin,
        mileage: mileage !== undefined && mileage !== null && mileage !== '' ? parseFloat(mileage) : undefined,
        mileageUnit,
        note,
        supply,
        images: images || [],
        cloudinaryImages: cloudinaryImages || [],
      },
      { new: true, runValidators: true }
    );

    if (!updatedCar) {
      return NextResponse.json({ error: 'Автомобіль не знайдено' }, { status: 404 });
    }

    return NextResponse.json(updatedCar);
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при оновленні автомобіля' },
      { status: 500 }
    );
  }
} 
