'use client';

import { useState, useCallback } from 'react';

interface ImageData {
  url: string;
  publicId: string;
  width: number;
  height: number;
  size: number;
  format?: string;
  isMain?: boolean;
}

interface UseImageUploadOptions {
  maxImages?: number;
  onImagesChange?: (images: ImageData[]) => void;
  // Актуальний стан зображень ззовні (наприклад, formData.images) —
  // використовується як база для merge, щоб не втрачати існуючі зображення
  currentImages?: ImageData[];
}

export function useImageUpload(partId: string, options: UseImageUploadOptions = {}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<ImageData[]>([]);
  
  const { maxImages = 5, onImagesChange, currentImages } = options;
  const baseImages = currentImages ?? images;

  const uploadImages = useCallback(async (files: FileList) => {
    if (!partId) {
      setError('ID запчастини не вказано');
      return;
    }

    if (baseImages.length + files.length > maxImages) {
      setError(`Максимальна кількість зображень: ${maxImages}`);
      return;
    }

    setError(null);
    setUploading(true);

    try {
      const uploadPromises = Array.from(files).map(async (file) => {
        // Валідація файлу
        if (!file.type.startsWith('image/')) {
          throw new Error('Тільки зображення дозволені');
        }

        if (file.size > 10 * 1024 * 1024) { // 10MB
          throw new Error('Максимальний розмір файлу: 10MB');
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('partId', partId);

        const response = await fetch('/api/part-references', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Помилка завантаження');
        }

        const result = await response.json();
        return result.image;
      });

      const newImages = await Promise.all(uploadPromises);
      const updatedImages = [...baseImages, ...newImages];

      // Якщо немає головного зображення — робимо першим головним
      // (важливо для нових запчастин, де сервер ще не прив'язав зображення до документа)
      if (!updatedImages.some(img => img.isMain)) {
        updatedImages[0].isMain = true;
      }

      setImages(updatedImages);
      onImagesChange?.(updatedImages);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка завантаження');
    } finally {
      setUploading(false);
    }
  }, [partId, baseImages, maxImages, onImagesChange]);

  const deleteImage = useCallback(async (imagePublicId: string) => {
    if (!partId) {
      setError('ID запчастини не вказано');
      return;
    }

    try {
      const response = await fetch(
        `/api/part-references?partId=${partId}&imagePublicId=${imagePublicId}`,
        { method: 'DELETE' }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Помилка видалення');
      }

      const result = await response.json();
      
      if (result.success) {
        const updatedImages = baseImages.filter(img => img.publicId !== imagePublicId);

        // Якщо видалено головне зображення, робимо перше зображення головним
        if (baseImages.find(img => img.publicId === imagePublicId)?.isMain && updatedImages.length > 0) {
          updatedImages[0].isMain = true;
        }
        
        setImages(updatedImages);
        onImagesChange?.(updatedImages);
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка видалення');
    }
  }, [partId, baseImages, onImagesChange]);

  const setMainImage = useCallback(async (imagePublicId: string) => {
    if (!partId) {
      setError('ID запчастини не вказано');
      return;
    }

    try {
      const response = await fetch('/api/part-references', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          partId,
          imageUpdates: {
            setMainImage: imagePublicId
          }
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Помилка оновлення');
      }

      const result = await response.json();
      
      if (result.success) {
        const updatedImages = baseImages.map(img => ({
          ...img,
          isMain: img.publicId === imagePublicId
        }));
        
        setImages(updatedImages);
        onImagesChange?.(updatedImages);
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка оновлення');
    }
  }, [partId, baseImages, onImagesChange]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const setImagesDirectly = useCallback((newImages: ImageData[]) => {
    setImages(newImages);
    onImagesChange?.(newImages);
  }, [onImagesChange]);

  return {
    images,
    uploading,
    error,
    uploadImages,
    deleteImage,
    setMainImage,
    clearError,
    setImages: setImagesDirectly,
    canUploadMore: baseImages.length < maxImages,
  };
}
