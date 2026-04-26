'use client';

import React, { useState, useRef } from 'react';
import { validateImageFile, getOptimizedImageUrl, generateImagePlaceholder } from '@/lib/image-upload';

interface ImageData {
  url: string;
  publicId: string;
  width: number;
  height: number;
  size: number;
  format?: string;
  isMain?: boolean;
}

interface ImageUploadProps {
  partNumber: string;
  images?: ImageData[];
  onImagesChange: (images: ImageData[]) => void;
  maxImages?: number;
  disabled?: boolean;
}

export default function ImageUpload({
  partNumber,
  images = [],
  onImagesChange,
  maxImages = 5,
  disabled = false
}: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setError(null);

    // Перевірка ліміту зображень
    if (images.length + files.length > maxImages) {
      setError(`Максимальна кількість зображень: ${maxImages}`);
      return;
    }

    setUploading(true);

    try {
      const uploadPromises = Array.from(files).map(async (file) => {
        // Валідація файлу
        const validation = validateImageFile(file);
        if (!validation.isValid) {
          throw new Error(validation.error);
        }

        // Створення FormData для завантаження
        const formData = new FormData();
        formData.append('file', file);
        formData.append('partNumber', partNumber);

        // Завантаження на сервер
        const response = await fetch('/api/part-references/upload-image', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Помилка завантаження');
        }

        const result = await response.json();
        
        return {
          url: result.imageUrl,
          publicId: result.publicId,
          width: result.width,
          height: result.height,
          size: result.size,
          format: result.format,
          isMain: images.length === 0 // Перше зображення - головне
        };
      });

      const newImages = await Promise.all(uploadPromises);
      onImagesChange([...images, ...newImages]);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка завантаження');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDeleteImage = async (imageIndex: number) => {
    const imageToDelete = images[imageIndex];
    
    try {
      // Видалення з Cloudinary
      const response = await fetch(`/api/part-references/upload-image?publicId=${imageToDelete.publicId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        console.warn('Не вдалося видалити зображення з хмарного сховища');
      }

      // Видалення з локального стану
      const newImages = images.filter((_, index) => index !== imageIndex);
      
      // Якщо видалено головне зображення, робимо перше зображення головним
      if (imageToDelete.isMain && newImages.length > 0) {
        newImages[0].isMain = true;
      }

      onImagesChange(newImages);

    } catch (err) {
      console.error('Помилка видалення зображення:', err);
      setError('Не вдалося видалити зображення');
    }
  };

  const handleSetMainImage = (imageIndex: number) => {
    const newImages = images.map((image, index) => ({
      ...image,
      isMain: index === imageIndex
    }));
    onImagesChange(newImages);
  };

  return (
    <div className="space-y-4">
      {/* Кнопка завантаження */}
      {!disabled && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={handleFileSelect}
            disabled={uploading || images.length >= maxImages}
            className="hidden"
            id="image-upload"
          />
          <label
            htmlFor="image-upload"
            className={`inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 cursor-pointer ${
              uploading || images.length >= maxImages ? 'opacity-50 cursor-not-allowed' : ''
            }`}
          >
            {uploading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-2"></div>
                Завантаження...
              </>
            ) : (
              <>
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Додати зображення ({images.length}/{maxImages})
              </>
            )}
          </label>
        </div>
      )}

      {/* Повідомлення про помилку */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      {/* Список зображень */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {images.map((image, index) => (
            <div key={image.publicId} className="relative group">
              {/* Зображення */}
              <div className="aspect-square rounded-lg overflow-hidden bg-gray-100 border border-gray-200">
                <img
                  src={getOptimizedImageUrl(image.url, 200, 200)}
                  alt={`Зображення ${index + 1}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>

              {/* Бейдж головного зображення */}
              {image.isMain && (
                <div className="absolute top-2 left-2 bg-blue-600 text-white text-xs px-2 py-1 rounded">
                  Головне
                </div>
              )}

              {/* Кнопки дій */}
              {!disabled && (
                <div className="absolute inset-0 bg-black bg-opacity-50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center space-x-2">
                  {!image.isMain && (
                    <button
                      onClick={() => handleSetMainImage(index)}
                      className="bg-white text-gray-800 p-2 rounded-full hover:bg-gray-100"
                      title="Зробити головним"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </button>
                  )}
                  <button
                    onClick={() => handleDeleteImage(index)}
                    className="bg-red-600 text-white p-2 rounded-full hover:bg-red-700"
                    title="Видалити"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              )}

              {/* Інформація про зображення */}
              <div className="mt-2 text-xs text-gray-500">
                {image.width}×{image.height} • {Math.round(image.size / 1024)}KB
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Порожній стан */}
      {images.length === 0 && !disabled && (
        <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
          <img
            src={generateImagePlaceholder(300, 200)}
            alt="Немає зображень"
            className="mx-auto mb-4 rounded"
          />
          <p className="text-gray-500">Немає завантажених зображень</p>
          <p className="text-sm text-gray-400 mt-1">
            Натисніть "Додати зображення" для завантаження
          </p>
        </div>
      )}
    </div>
  );
}
