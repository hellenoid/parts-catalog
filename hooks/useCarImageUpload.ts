'use client';

import { useState, useCallback, useEffect } from 'react';

interface CloudinaryImage {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  size?: number;
  format?: string;
}

interface PendingFile {
  file: File;
  previewUrl: string;
  id: number;
}

interface UseCarImageUploadOptions {
  maxImages?: number;
  onImagesChange?: (images: CloudinaryImage[]) => void;
  initialImages?: CloudinaryImage[];
}

export function useCarImageUpload(carNumber: string, carType: 'donor' | 'restored', options: UseCarImageUploadOptions = {}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<CloudinaryImage[]>(options.initialImages || []);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);

  const { maxImages = Infinity, onImagesChange, initialImages } = options;

  // Sync internal state with initialImages prop
  useEffect(() => {
    if (initialImages) {
      setImages(initialImages);
    }
  }, [initialImages]);

  const uploadImages = useCallback(async (files: FileList) => {
    if (!carNumber) {
      setError('Номер автомобіля не вказано');
      return;
    }

    setError(null);
    setUploading(true);

    try {
      const uploadPromises = Array.from(files).map(async (file, index) => {
        // Валідація файлу
        if (!file.type.startsWith('image/')) {
          throw new Error('Тільки зображення дозволені');
        }

        if (file.size > 10 * 1024 * 1024) { // 10MB
          throw new Error('Максимальний розмір файлу: 10MB');
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('carNumber', carNumber);
        formData.append('carType', carType);
        formData.append('imageIndex', String(images.length + index + 1));

        const response = await fetch('/api/upload-image', {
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
        };
      });

      const newImages = await Promise.all(uploadPromises);
      const updatedImages = [...images, ...newImages];

      setImages(updatedImages);
      setPendingFiles([]);
      onImagesChange?.(updatedImages);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка завантаження');
    } finally {
      setUploading(false);
    }
  }, [carNumber, carType, images, maxImages, onImagesChange]);

  const deleteImage = useCallback(async (publicId: string) => {
    try {
      const response = await fetch(`/api/upload-image?publicId=${publicId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Помилка видалення');
      }

      const result = await response.json();

      if (result.success) {
        const updatedImages = images.filter(img => img.publicId !== publicId);
        setImages(updatedImages);
        onImagesChange?.(updatedImages);
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка видалення');
    }
  }, [images, onImagesChange]);

  const addPendingFiles = useCallback((files: FileList) => {
    if (!carNumber) {
      setError('Номер автомобіля не вказано');
      return;
    }

    if (maxImages !== Infinity && images.length + pendingFiles.length + files.length > maxImages) {
      setError(`Максимальна кількість зображень: ${maxImages}`);
      return;
    }

    const newFiles = Array.from(files).map(file => ({
      file,
      previewUrl: URL.createObjectURL(file),
      id: Date.now() + Math.random()
    }));

    setPendingFiles(prev => [...prev, ...newFiles]);
  }, [carNumber, images.length, pendingFiles.length, maxImages]);

  const removePendingFile = useCallback((id: number) => {
    setPendingFiles(prev => prev.filter(f => f.id !== id));
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const setImagesDirectly = useCallback((newImages: CloudinaryImage[]) => {
    setImages(newImages);
    onImagesChange?.(newImages);
  }, [onImagesChange]);

  const clearAll = useCallback(() => {
    setImages([]);
    setPendingFiles([]);
    setError(null);
  }, []);

  return {
    images,
    pendingFiles,
    uploading,
    error,
    uploadImages,
    deleteImage,
    addPendingFiles,
    removePendingFile,
    clearError,
    setImages: setImagesDirectly,
    clearAll,
    canUploadMore: images.length + pendingFiles.length < maxImages,
  };
}
