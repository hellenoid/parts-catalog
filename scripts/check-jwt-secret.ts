console.log('🔍 Checking JWT_SECRET...');
console.log('JWT_SECRET from env:', process.env.JWT_SECRET ? 'Present' : 'Missing');
console.log('JWT_SECRET value:', process.env.JWT_SECRET || 'your-secret-key');
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('MONGODB_URI:', process.env.MONGODB_URI ? 'Present' : 'Missing');
