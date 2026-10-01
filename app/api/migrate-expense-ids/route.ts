import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import CarRestored from '../models/CarRestored';

export async function POST() {
  try {
    await connectDB();

    // Отримуємо всі автомобілі
    const cars = await CarRestored.find({}).lean();

    let updatedCount = 0;
    let expensesWithIds = 0;

    for (const car of cars) {
      if (car.expenses && car.expenses.length > 0) {
        const needsUpdate = car.expenses.some((exp: any) => !exp.id);

        if (needsUpdate) {
          // Додаємо ID до витрат без них
          const updatedExpenses = car.expenses.map((exp: any) => {
            if (!exp.id) {
              expensesWithIds++;
              return {
                ...exp,
                id: `${new Date(exp.date).getTime()}-${Math.random().toString(36).substr(2, 9)}`
              };
            }
            return exp;
          });

          // Оновлюємо документ
          await CarRestored.findByIdAndUpdate(car._id, {
            $set: { expenses: updatedExpenses }
          });

          updatedCount++;
        }
      }
    }

    return NextResponse.json({
      message: 'Міграція завершена успішно',
      updatedCars: updatedCount,
      expensesWithIds
    });
  } catch (error) {
    console.error('Migration error:', error);
    return NextResponse.json(
      { error: 'Помилка при виконанні міграції' },
      { status: 500 }
    );
  }
}
