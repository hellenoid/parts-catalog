// Утиліти для роботи з зображеннями

export interface ImageData {
  url: string;
  publicId: string;
  width: number;
  height: number;
  size: number;
  format?: string;
}

// Функція для отримання оптимізованого URL
export function getOptimizedImageUrl(
  imageUrl: string, 
  width?: number, 
  height?: number,
  quality: number = 80
): string {
  if (!imageUrl) return '';
  
  // Якщо це Cloudinary URL
  if (imageUrl.includes('cloudinary.com')) {
    let optimizedUrl = imageUrl;
    
    // Додаємо параметри трансформації
    const transformations = [];
    
    if (width || height) {
      transformations.push(`c_fill,w_${width || 'auto'},h_${height || 'auto'}`);
    }
    
    transformations.push(`q_${quality}`);
    transformations.push('f_auto'); // Автоматичний формат (WebP, AVIF)
    
    // Вставляємо трансформації в URL
    const uploadIndex = optimizedUrl.indexOf('/upload/');
    if (uploadIndex !== -1) {
      optimizedUrl = optimizedUrl.slice(0, uploadIndex + 8) + 
                   transformations.join(',') + '/' + 
                   optimizedUrl.slice(uploadIndex + 8);
    }
    
    return optimizedUrl;
  }
  
  // Для інших сервісів повертаємо оригінальний URL
  return imageUrl;
}

// Валідація типу файлу
export function validateImageFile(file: File): { isValid: boolean; error?: string } {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  const maxSize = 10 * 1024 * 1024; // 10MB
  
  if (!allowedTypes.includes(file.type)) {
    return {
      isValid: false,
      error: 'Дозволені тільки формати: JPEG, PNG, GIF, WebP'
    };
  }
  
  if (file.size > maxSize) {
    return {
      isValid: false,
      error: 'Максимальний розмір файлу: 10MB'
    };
  }
  
  return { isValid: true };
}

// Генерація placeholder для зображення
export function generateImagePlaceholder(width: number = 300, height: number = 200): string {
  return `data:image/svg+xml,%3Csvg width='${width}' height='${height}' xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='100%25' height='100%25' fill='%23f3f4f6'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%239ca3af' font-family='sans-serif' font-size='14'%3EНемає зображення%3C/text%3E%3C/svg%3E`;
}
