const puppeteer = require('puppeteer');

async function testGroupsPage() {
  let browser;
  try {
    browser = await puppeteer.launch({ headless: false });
    const page = await browser.newPage();

    // Включаємо логування консолі
    page.on('console', msg => {
      console.log('PAGE LOG:', msg.text());
    });

    // Відкриваємо сторінку груп
    await page.goto('http://localhost:3000/admin/groups');
    
    // Чекаємо завантаження
    await page.waitForTimeout(3000);
    
    // Перевіряємо, чи є дані в таблиці
    const tableRows = await page.$$eval('tbody tr', rows => rows.length);
    console.log(`Number of table rows: ${tableRows}`);
    
    // Робимо скріншот для діагностики
    await page.screenshot({ path: 'groups-page-debug.png', fullPage: true });
    console.log('Screenshot saved as groups-page-debug.png');
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

testGroupsPage();
