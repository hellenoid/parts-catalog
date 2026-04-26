import { SignJWT } from 'jose';
import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

async function testProfileAPI() {
  try {
    console.log('🔍 Testing Profile API...');
    
    // Підключаємося до бази даних
    await connectToDatabase();
    console.log('✅ Database connected');
    
    // Знаходимо користувача
    const user = await User.findOne({ phone: '0975620438' });
    if (!user) {
      console.log('❌ User not found');
      return;
    }
    
    console.log('✅ User found:', {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      permissions: user.permissions
    });
    
    // Створюємо токен
    const secret = new TextEncoder().encode(JWT_SECRET);
    const token = await new SignJWT({
      userId: user._id,
      phone: user.phone,
      name: user.name,
      role: user.role,
      permissions: user.permissions,
    })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1d')
    .sign(secret);
    
    console.log('✅ Token created');
    
    // Тестуємо API
    const response = await fetch('http://localhost:3000/api/users/profile', {
      method: 'GET',
      headers: {
        'Cookie': `token=${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    console.log('📡 Response status:', response.status);
    
    if (response.ok) {
      const data = await response.json();
      console.log('✅ Profile data:', data);
    } else {
      const error = await response.json();
      console.log('❌ Error:', error);
    }
    
  } catch (error) {
    console.error('❌ Test error:', error);
  }
}

testProfileAPI();
