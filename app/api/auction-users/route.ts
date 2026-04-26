import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import User from '@/app/api/models/User';

export async function GET() {
  try {
    await connectToDatabase();
    
    // Отримуємо тільки активних користувачів для аукціонів
    const users = await User.find(
      { active: true }, 
      { password: 0 }
    ).select('_id name email phone').sort({ name: 1 });
    
    return NextResponse.json({ users });
  } catch (error) {
    console.error('Error fetching auction users:', error);
    return NextResponse.json(
      { error: 'Failed to fetch users' },
      { status: 500 }
    );
  }
}
