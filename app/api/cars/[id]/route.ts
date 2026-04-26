import { NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';
import Car from '../../models/Car';

export async function PUT(request: Request) {
  try {
    const id = new URL(request.url).pathname.split('/').pop() as string;
    const body = await request.json();
    const { brand, modelName, carType, donorNumber, year, engine, color, price, description } = body;

    if (!brand || !modelName) {
      return NextResponse.json({ error: 'Марка та модель є обов\'язковими полями' }, { status: 400 });
    }

    await connectDB();

    const updateData: any = {
      brand,
      modelName,
      carType: carType || 'donor',
      donorNumber,
      year,
      engine,
      color,
      price: price ? parseFloat(price) : undefined,
      description
    };

    const updatedCar = await Car.findByIdAndUpdate(id, updateData, { new: true });

    if (!updatedCar) {
      return NextResponse.json({ error: 'Автомобіль не знайдено' }, { status: 404 });
    }

    return NextResponse.json(updatedCar);
  } catch (error) {
    console.error('Error in PUT /api/cars/[id]:', error);
    return NextResponse.json(
      { error: 'Помилка при оновленні автомобіля' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).pathname.split('/').pop() as string;

    await connectDB();

    const deletedCar = await Car.findByIdAndDelete(id);

    if (!deletedCar) {
      return NextResponse.json({ error: 'Автомобіль не знайдено' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Автомобіль успішно видалено' });
  } catch (error) {
    console.error('Error in DELETE /api/cars/[id]:', error);
    return NextResponse.json(
      { error: 'Помилка при видаленні автомобіля' },
      { status: 500 }
    );
  }
}
