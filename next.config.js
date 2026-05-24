const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  // Очищення старих service worker файлів
  cleanupOutdatedCaches: true,
  // Вимкнення runtime caching для уникнення проблем
  runtimeCaching: [],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Turbopack конфігурація для Next.js 16
  turbopack: {},
  // Налаштування для боротьби з проблемами пам'яті
  serverExternalPackages: [],
  experimental: {
    optimizePackageImports: ['@mui/material', '@mui/icons-material'],
  },
  webpack: (config, { isServer }) => {
    // Налаштування webpack для оптимізації пам'яті
    if (!isServer) {
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          chunks: 'all',
          cacheGroups: {
            vendor: {
              test: /[\\/]node_modules[\\/]/,
              name: 'vendors',
              chunks: 'all',
            },
          },
        },
      };
    }
    
    // Обмежуємо використання пам'яті
    config.resolve = {
      ...config.resolve,
      fallback: {
        fs: false,
        path: false,
        os: false,
      },
    };
    
    return config;
  },
}
 
module.exports = withPWA(nextConfig)