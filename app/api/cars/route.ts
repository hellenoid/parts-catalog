import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Car from '../models/Car';

const escapeRegex = (text: string) => {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');
    const universalSearch = searchParams.get('universalSearch');
    
    await connectDB();
    
    if (universalSearch) {
      const searchTerms = universalSearch.split(' ').filter(term => term.length > 0);
      const escapedTerms = searchTerms.map(escapeRegex);

      const fieldsToSearch = [
        'brand', 'modelName', 'donorNumber', 'vin', 'year', 'body', 'engine', 
        'equipment', 'driveTrain', 'transmissionType', 'transmissionModel', 
        'color', 'status', 'steeringWheel', 'description', 'note', 'storage', 'supply'
      ];

      const matchQuery = {
        $and: escapedTerms.map(term => ({
          $or: fieldsToSearch.map(field => ({
            [field]: new RegExp(term, 'i')
          }))
        }))
      };

      const scoreCalculation: any = {};
      escapedTerms.forEach((term, index) => {
        const conditions = fieldsToSearch.flatMap(field => {
          const fieldVal = { $ifNull: [`$${field}`, ""] };
          return [
            { $cond: [{ $regexMatch: { input: fieldVal, regex: `^${term}$`, options: 'i' } }, 10, 0] }, // Exact match
            { $cond: [{ $regexMatch: { input: fieldVal, regex: `^${term}`, options: 'i' } }, 5, 0] }, // Starts with
          ];
        });
        scoreCalculation[`score_${index}`] = { $max: conditions };
      });
      
      const totalScoreExpression = { $add: escapedTerms.map((_, index) => `$score_${index}`) };

      const pipeline: any[] = [
        { $match: matchQuery },
        { $addFields: scoreCalculation },
        { $addFields: { totalScore: totalScoreExpression } },
        { $sort: { totalScore: -1, brand: 1, modelName: 1, year: -1, vin: 1 } },
        {
          $facet: {
            cars: [{ $skip: skip }, { $limit: limit }],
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
        if (andConditions.length > 0) {
          query = { $and: andConditions };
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
    }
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