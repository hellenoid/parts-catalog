const testCarData = {
  brand: "Toyota",
  modelName: "Camry",
  bodyType: "Sedan",
  restoredNumber: "TEST-001",
  equipment: "Premium",
  engine: "2.5L",
  year: "2022",
  mileage: 15000,
  mileageUnit: "km",
  color: "Blue",
  vin: "JTHBE5C21A1234567",
  note: "Test car for debugging",
  images: [
    "https://example.com/photo1.jpg",
    "https://example.com/photo2.jpg"
  ],
  videos: [
    "https://example.com/video1.mp4"
  ],
  status: "available",
  responsible: "test-user",
  rewardAmount: 500,
  expenses: []
};

console.log('Sending test data:', JSON.stringify(testCarData, null, 2));

fetch('http://localhost:3000/api/cars-restored', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(testCarData)
})
.then(response => {
  console.log('Response status:', response.status);
  console.log('Response headers:', response.headers);
  return response.text();
})
.then(text => {
  console.log('Response body:', text);
  try {
    const json = JSON.parse(text);
    console.log('Parsed JSON:', json);
  } catch (e) {
    console.log('Failed to parse JSON:', e);
  }
})
.catch(error => {
  console.error('Error:', error);
});
