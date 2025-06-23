import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Car from '../models/Car';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');

    // Отримуємо всі можливі фільтри з searchParams
    const universalSearch = searchParams.get('universalSearch');
    const brand = searchParams.get('brand');
    const modelName = searchParams.get('modelName');
    const year = searchParams.get('year');
    const engine = searchParams.get('engine');
    const color = searchParams.get('color');
    const donorNumber = searchParams.get('donorNumber');
    
    await connectDB();
    
    let query: any = {};
    const andConditions = [];

    if (universalSearch) {
      const searchTerms = universalSearch.split(' ').filter(term => term.length > 0);
      const termConditions = searchTerms.map(term => ({
        $or: [
          // Основні ідентифікатори
          { brand: new RegExp(term, 'i') },
          { modelName: new RegExp(term, 'i') },
          { donorNumber: new RegExp(term, 'i') },
          { vin: new RegExp(term, 'i') },
          { year: new RegExp(term, 'i') },
          
          // Технічні характеристики
          { body: new RegExp(term, 'i') },
          { engine: new RegExp(term, 'i') },
          { equipment: new RegExp(term, 'i') },
          { driveTrain: new RegExp(term, 'i') },
          { transmissionType: new RegExp(term, 'i') },
          { transmissionModel: new RegExp(term, 'i') },

          // Опис та стан
          { color: new RegExp(term, 'i') },
          { status: new RegExp(term, 'i') },
          { steeringWheel: new RegExp(term, 'i') },
          { description: new RegExp(term, 'i') },
          { note: new RegExp(term, 'i') },

          // Інше
          { storage: new RegExp(term, 'i') },
          { supply: new RegExp(term, 'i') },
        ],
      }));
      if(termConditions.length > 0){
        andConditions.push({ $and: termConditions });
      }
    } else {
        if (brand) andConditions.push({ brand: new RegExp(brand, 'i') });
        if (modelName) andConditions.push({ modelName: new RegExp(modelName, 'i') });
        if (year) andConditions.push({ year: new RegExp(year, 'i') });
        if (engine) andConditions.push({ engine: new RegExp(engine, 'i') });
        if (color) andConditions.push({ color: new RegExp(color, 'i') });
        if (donorNumber) andConditions.push({ donorNumber: new RegExp(donorNumber, 'i') });
    }
    
    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    const cars = await Car.find(query)
      .sort({ brand: 1, modelName: 1, year: -1, vin: 1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Car.countDocuments(query);

    return NextResponse.json({
      cars,
      total,
      hasMore: skip + cars.length < total,
    });
  } catch (error) {
    console.error('Error in GET /api/cars:', error);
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