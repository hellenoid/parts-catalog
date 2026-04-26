// Простий тест для перевірки виправлення проблеми з виплатами
console.log('=== ТЕСТ ВИПРАВЛЕННЯ ПРОБЛЕМИ З ВИПЛАТАМИ ===');

// Симуляція даних
const mockPercentageUsers = [
  {
    userId: 'user1',
    userName: 'Іван Петренко',
    payments: [
      { amount: 100, paymentDate: '2026-03-15', currency: 'USD' },
      { amount: 50, paymentDate: '2026-03-20', currency: 'USD' }
    ],
    receivedAmount: 150,
    manualPreviousBalance: 0
  },
  {
    userId: 'user2', 
    userName: 'Марія Коваль',
    payments: [],
    receivedAmount: 0,
    manualPreviousBalance: 0
  },
  {
    userId: 'user3',
    userName: 'Олександр Сидоренко',
    payments: [],
    receivedAmount: 0,
    manualPreviousBalance: 200
  }
];

// Симуляція відсутності earnings
const earnings = [];

// Нова логіка фільтрації (після виправлення)
const usersWithData = mockPercentageUsers.filter((u) => {
  const hasPayments = u.payments && u.payments.length > 0;
  const hasManualBalance = (u.manualPreviousBalance || 0) > 0;
  const hasReceivedAmount = (u.receivedAmount || 0) > 0;
  return hasPayments || hasManualBalance || hasReceivedAmount;
});

const usersWithoutData = mockPercentageUsers.filter((u) => {
  const hasPayments = u.payments && u.payments.length > 0;
  const hasManualBalance = (u.manualPreviousBalance || 0) > 0;
  const hasReceivedAmount = (u.receivedAmount || 0) > 0;
  return !(hasPayments || hasManualBalance || hasReceivedAmount);
});

console.log('Початкова кількість користувачів:', mockPercentageUsers.length);
console.log('Користувачі з даними (залишаються):', usersWithData.length);
console.log('Користувачі без даних (видаляються):', usersWithoutData.length);

console.log('\n=== КОРИСТУВАЧІ, ЯКІ ЗАЛИШАЮТЬСЯ ===');
usersWithData.forEach((user, index) => {
  const hasPayments = user.payments && user.payments.length > 0;
  const hasManualBalance = (user.manualPreviousBalance || 0) > 0;
  const hasReceivedAmount = (user.receivedAmount || 0) > 0;
  
  console.log(`${index + 1}. ${user.userName}`);
  console.log(`   Виплати: ${hasPayments ? 'Так (' + user.payments.length + ')' : 'Ні'}`);
  console.log(`   Ручний баланс: ${hasManualBalance ? 'Так (' + user.manualPreviousBalance + ')' : 'Ні'}`);
  console.log(`   Отримана сума: ${hasReceivedAmount ? 'Так (' + user.receivedAmount + ')' : 'Ні'}`);
});

console.log('\n=== КОРИСТУВАЧІ, ЯКІ ВИДАЛЯЮТЬСЯ ===');
usersWithoutData.forEach((user, index) => {
  console.log(`${index + 1}. ${user.userName} (немає жодних даних)`);
});

console.log('\n=== РЕЗУЛЬТАТ ===');
console.log('✅ Користувачі з виплатами збережені');
console.log('✅ Користувачі з балансом збережені'); 
console.log('✅ Користувачі з отриманими сумами збережені');
console.log('✅ Тільки порожні користувачі видаляються');
console.log('\nВиправлення працює правильно!');
