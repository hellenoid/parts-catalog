const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔍 Pre-deploy check...\n');

let hasErrors = false;

// 1. Check if git status is clean
try {
  const status = execSync('git status --porcelain', { encoding: 'utf-8', cwd: path.join(__dirname, '..') });
  if (status.trim()) {
    console.log('❌ Git working directory is not clean. Commit changes first.');
    hasErrors = true;
  } else {
    console.log('✅ Git working directory is clean');
  }
} catch (error) {
  console.log('⚠️  Could not check git status');
}

// 2. Check if package.json is valid
try {
  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf-8'));
  console.log('✅ package.json is valid');
} catch (error) {
  console.log('❌ package.json is invalid:', error.message);
  hasErrors = true;
}

// 3. Check next.config.js
try {
  require(path.join(__dirname, '..', 'next.config.js'));
  console.log('✅ next.config.js is valid');
} catch (error) {
  console.log('❌ next.config.js is invalid:', error.message);
  hasErrors = true;
}

// 4. Check tsconfig.json
try {
  const tsconfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tsconfig.json'), 'utf-8'));
  console.log('✅ tsconfig.json is valid');
} catch (error) {
  console.log('❌ tsconfig.json is invalid:', error.message);
  hasErrors = true;
}

// 5. Run TypeScript check
try {
  console.log('🔍 Running TypeScript check...');
  execSync('npx tsc --noEmit', { stdio: 'inherit', cwd: path.join(__dirname, '..') });
  console.log('✅ TypeScript check passed');
} catch (error) {
  console.log('❌ TypeScript check failed');
  hasErrors = true;
}

// 6. Check for deprecated patterns
console.log('\n🔍 Checking for deprecated patterns...');

const nextConfig = fs.readFileSync(path.join(__dirname, '..', 'next.config.js'), 'utf-8');
if (nextConfig.includes('@ducanh2912/next-pwa')) {
  console.log('⚠️  PWA plugin detected - ensure it works with Next.js 16');
}

if (nextConfig.includes('turbopack')) {
  console.log('⚠️  Turbopack is configured - ensure compatibility');
}

// 7. Summary
console.log('\n' + '='.repeat(50));
if (hasErrors) {
  console.log('❌ Pre-deploy check FAILED. Fix errors before deploying.');
  process.exit(1);
} else {
  console.log('✅ Pre-deploy check PASSED. Safe to deploy.');
  process.exit(0);
}
