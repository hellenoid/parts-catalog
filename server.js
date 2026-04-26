const { createServer } = require('https');
const { URL } = require('url');
const next = require('next');
const fs = require('fs');
const path = require('path');
const os = require('os');

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME || '0.0.0.0'; // 0.0.0.0 дозволяє підключення з інших пристроїв
const port = parseInt(process.env.PORT || '3000', 10);

// Функція для отримання локальної IP адреси
function getLocalIPAddress() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Пропускаємо внутрішні та неактивні інтерфейси
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '192.168.0.114'; // Fallback IP
}

const localIP = getLocalIPAddress();

// Шляхи до сертифікатів
const certDir = path.join(__dirname, 'certs');
const keyPath = path.join(certDir, 'localhost-key.pem');
const certPath = path.join(certDir, 'localhost.pem');

// Перевірка наявності сертифікатів
if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
  console.error('❌ Сертифікати не знайдено!');
  console.log('\n📝 Створіть сертифікати спочатку:');
  console.log(`   npm run setup-https ${localIP}\n`);
  process.exit(1);
}

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };

  createServer(httpsOptions, async (req, res) => {
    try {
      // Використовуємо WHATWG URL API замість url.parse()
      const parsedUrl = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
      await handle(req, res, {
        pathname: parsedUrl.pathname,
        query: Object.fromEntries(parsedUrl.searchParams),
        href: parsedUrl.href,
      });
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('internal server error');
    }
  }).listen(port, hostname, (err) => {
    if (err) throw err;
    console.log(`\n🚀 Ready on https://localhost:${port}`);
    console.log(`   Або з мобільного: https://${localIP}:${port}`);
    console.log(`\n📱 Переконайтеся, що:`);
    console.log(`   1. Мобільний пристрій підключений до тієї ж Wi-Fi мережі`);
    console.log(`   2. Порт ${port} відкритий у брандмауері Windows`);
    console.log(`   3. Сертифікати містять IP ${localIP} (якщо ні, запустіть: npm run setup-https ${localIP})\n`);
  });
});

