// Діагностика проблеми з профілем
import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';
import { SignJWT, jwtVerify } from 'jose';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

async function debugProfile() {
  try {
    await connectToDatabase();
    
    const user = await User.findOne({}).select('-password');
    if (!user) {
      return;
    }
    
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
    
    const { payload } = await jwtVerify(token, secret);
    
    const foundUser = await User.findById(payload.userId).select('-password');
    
    if (!foundUser) {
      const payloadData = payload as { phone?: string };
      if (payloadData.phone) {
        await User.findOne({ phone: String(payloadData.phone) }).select('-password');
      }
    }
    
    process.exit(0);
  } catch (error: any) {
    process.exit(1);
  }
}

debugProfile();
