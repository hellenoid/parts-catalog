// Файл для виправлення проблем з курсом USD

console.log('🔧 Applying USD rate fixes...');

// Виправлення 1: Логіка оновлення курсу при зміні дати
const fix1 = `
// Завантаження курсу USD за дату замовлення (для всіх замовлень)
useEffect(() => {
  // Завантажуємо курс при зміні дати для нового замовлення 
  // АБО для існуючого замовлення якщо курс не встановлено вручну
  if (formData.saleDate && (!editingSale || !isUsdRateManual)) {
    console.log(\`📅 Date changed to: \${formData.saleDate}, loading rate...\`);
    console.log(\`📝 Editing sale: \${!!editingSale}, Manual rate: \${isUsdRateManual}\`);
    loadUsdRateForDate(formData.saleDate);
  }
}, [formData.saleDate, editingSale, isUsdRateManual, loadUsdRateForDate]);
`;

// Виправлення 2: Показувати поле для введення курсу навіть коли usdRate = null
const fix2 = `
// Замість умови usdRate !== null && usdRate !== undefined
// Завжди показувати поле для введення курсу
{true ? (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
    <EditablePrice
      value={usdRate || 0} // Якщо null, показуємо 0
      onChange={(newValue) => {
        const roundedValue = Math.round(newValue * 100) / 100;
        setUsdRate(roundedValue);
        setIsUsdRateManual(true);
        setIsOrderJustLoaded(false);
        
        // Перераховуємо Екстра
        if (declaredValue && declaredValue > 0) {
          setSaleItems(prevItems => {
            const recalculated = recalculateExtra(prevItems, roundedValue, declaredValue);
            return recalculated;
          });
        }
      }}
      selectedInvoiceData={selectedInvoiceData}
      saleItems={saleItems}
      sx={{ 
        flex: 1, 
        maxWidth: '150px',
        fontSize: '1.25rem',
        fontWeight: 600,
        lineHeight: 1.2,
      }}/>
    <Typography variant="h6" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
      грн
    </Typography>
  </Box>
) : (
  <Typography variant="h6" sx={{ fontWeight: 600 }}>
    —
  </Typography>
)}
`;

console.log('📋 Fixes prepared:');
console.log('1. Fixed date change logic: (!editingSale || !isUsdRateManual)');
console.log('2. Always show input field with fallback to 0');
console.log('✅ Fixes ready to apply');
