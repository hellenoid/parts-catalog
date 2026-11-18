/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Turbopack конфігурація для Next.js 16
  turbopack: {
    root: __dirname,
  },
  // Налаштування для боротьби з проблемами пам'яті
  serverExternalPackages: [],
  // Вимикаємо trailing slash redirect для запобігання HTTP 307
  trailingSlash: false,
  // Skip trailing slash redirect для API routes
  skipTrailingSlashRedirect: true,
  // Налаштування заголовків для webmanifest
  async headers() {
    return [
      {
        source: '/manifest.webmanifest',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/manifest+json',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
    ];
  },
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

module.exports = nextConfig