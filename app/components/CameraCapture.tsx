'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Box,
  Button,
  IconButton,
  Dialog,
  DialogContent,
  DialogActions,
  Typography,
  Stack,
  CircularProgress,
  Alert,
  Grid,
} from '@mui/material';
import {
  CameraAlt as CameraIcon,
  FlipCameraIos as FlipIcon,
  Close as CloseIcon,
  Check as CheckIcon,
  Refresh as RefreshIcon,
  PhotoLibrary as GalleryIcon,
} from '@mui/icons-material';

interface CameraCaptureProps {
  open: boolean;
  onClose: () => void;
  onCapture: (imageFile: File, imageDataUrl: string) => void;
  multiple?: boolean;
  maxImages?: number;
  useNativeCamera?: boolean; // Використовувати нативну камеру замість веб-камери
}

export default function CameraCapture({
  open,
  onClose,
  onCapture,
  multiple = false,
  maxImages = 10,
  useNativeCamera = true, // За замовчуванням використовуємо нативну камеру
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capturedImages, setCapturedImages] = useState<Array<{ file: File; dataUrl: string }>>([]);
  const [deviceInfo, setDeviceInfo] = useState<ReturnType<typeof detectDevice> | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [inputKey, setInputKey] = useState(0); // Ключ для примусового перестворення input
  const isProcessingFileRef = useRef(false); // Прапорець для запобігання подвійній обробці

  // Запуск камери
  const startCamera = async () => {
    try {
      setError(null);
      
      // Перевірка secure context (HTTPS або localhost)
      // Браузер вимагає HTTPS або саме localhost/127.0.0.1 для доступу до камери
      // IP адреси в локальній мережі (192.168.x.x) не вважаються безпечними
      const isLocalhost = window.location.hostname === 'localhost' || 
                         window.location.hostname === '127.0.0.1' ||
                         window.location.hostname === '[::1]';
      const isSecure = window.isSecureContext || window.location.protocol === 'https:';
      
      if (!isSecure && !isLocalhost) {
        throw new Error(
          'Доступ до камери вимагає HTTPS або підключення через localhost.\n\n' +
          'Поточне підключення: ' + window.location.protocol + '//' + window.location.hostname + '\n\n' +
          'Рішення:\n' +
          '1. Використовуйте http://localhost:3000 замість IP адреси\n' +
          '2. Або налаштуйте HTTPS для локальної розробки'
        );
      }
      
      // Перевірка підтримки MediaDevices API
      if (!navigator.mediaDevices) {
        throw new Error('MediaDevices API не підтримується. Переконайтеся, що ви використовуєте сучасний браузер та HTTPS/localhost.');
      }
      
      if (!navigator.mediaDevices.getUserMedia) {
        throw new Error('getUserMedia не підтримується. Переконайтеся, що ви використовуєте сучасний браузер.');
      }

      // Зупиняємо попередній потік, якщо є
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      // Спробуємо спочатку з ідеальними параметрами
      let stream: MediaStream;
      
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facingMode,
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch (err: any) {
        // Якщо не вдалося з ідеальними параметрами, спробуємо з базовими
        console.warn('Не вдалося отримати доступ з ідеальними параметрами, спробуємо базові:', err);
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facingMode,
          },
          audio: false,
        });
      }

      streamRef.current = stream;
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsStreaming(true);
      }
    } catch (err: any) {
      console.error('Помилка доступу до камери:', err);
      
      let errorMessage = 'Не вдалося запустити камеру';
      
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errorMessage = 'Доступ до камери заборонено. Дозвольте доступ у налаштуваннях браузера.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errorMessage = 'Камера не знайдена. Переконайтеся, що камера підключена та доступна.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        errorMessage = 'Камера зайнята іншим додатком. Закрийте інші програми, які використовують камеру.';
      } else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
        errorMessage = 'Камера не підтримує потрібні параметри. Спробуйте іншу камеру.';
      } else if (err.name === 'SecurityError') {
        errorMessage = 'Помилка безпеки. Переконайтеся, що ви використовуєте HTTPS або localhost.';
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      setError(errorMessage);
      setIsStreaming(false);
    }
  };

  // Зупинка камери
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
  };

  // Перемикання камери (передня/задня)
  const toggleCamera = async () => {
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
    stopCamera();
    await new Promise(resolve => setTimeout(resolve, 100));
    await startCamera();
  };

  // Фотографування
  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current || !isStreaming) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (!context) return;

    // Встановлюємо розміри canvas відповідно до відео
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Малюємо кадр на canvas
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Конвертуємо в blob
    canvas.toBlob(
      (blob) => {
        if (!blob) return;

        const file = new File([blob], `photo-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });

        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

        if (multiple) {
          // Додаємо фото до списку
          setCapturedImages(prev => {
            const newImages = [...prev, { file, dataUrl }];
            const newLength = newImages.length;
            
            // Очищаємо input після додавання фото
            setTimeout(() => {
              if (fileInputRef.current) {
                fileInputRef.current.value = '';
              }
              // Скидаємо прапорець після обробки
              isProcessingFileRef.current = false;
              
              // Якщо не досягнуто максимальної кількості, автоматично відкриваємо камеру знову
              // для серійної зйомки без повернення в діалог
              if (newLength < maxImages) {
                setTimeout(() => {
                  handleOpenCamera();
                }, 200); // Невелика затримка перед повторним відкриттям
              }
            }, 50);
            
            return newImages;
          });
        } else {
          // Для одного зображення одразу передаємо
          onCapture(file, dataUrl);
          handleClose();
        }
      },
      'image/jpeg',
      0.9
    );
  };

  // Підтвердження вибору зображень
  const handleConfirm = () => {
    if (capturedImages.length === 0) return;

    setIsProcessing(true);
    
    // Передаємо всі зображення
    capturedImages.forEach(({ file, dataUrl }) => {
      onCapture(file, dataUrl);
    });

    setTimeout(() => {
      setIsProcessing(false);
      handleClose();
    }, 100);
  };

  // Обробка вибору файлу з нативної камери
  const handleFileInput = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    // Запобігаємо подвійній обробці
    if (isProcessingFileRef.current) {
      // Очищаємо input і виходимо
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    const file = files[0];
    if (file.type.startsWith('image/')) {
      // Встановлюємо прапорець обробки
      isProcessingFileRef.current = true;
      
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        
        if (multiple) {
          // Для multiple - додаємо до списку ОДРАЗУ (синхронно)
          // щоб фото з'явилося в галереї до того, як користувач повернеться в діалог
          setCapturedImages(prev => {
            const newImages = [...prev, { file, dataUrl }];
            const newLength = newImages.length;
            
            // Очищаємо input після додавання фото
            // робимо це в setTimeout, щоб не заважати оновленню стану
            setTimeout(() => {
              if (fileInputRef.current) {
                fileInputRef.current.value = '';
              }
              // Скидаємо прапорець після обробки
              isProcessingFileRef.current = false;
              
              // Якщо досягнуто максимальної кількості фото, автоматично завершуємо зйомку
              if (newLength >= maxImages) {
                setTimeout(() => {
                  // Передаємо всі зображення
                  newImages.forEach(({ file: imgFile, dataUrl: imgDataUrl }) => {
                    onCapture(imgFile, imgDataUrl);
                  });
                  handleClose();
                }, 300);
              } else {
                // Якщо не досягнуто максимальної кількості, автоматично відкриваємо камеру знову
                // для серійної зйомки (користувач все одно побачить "Повторити" і "ОК" - це обмеження нативної камери)
                // Використовуємо подвійну затримку для гарантії готовності input
                setTimeout(() => {
                  // Перевіряємо, чи input існує і готовий
                  if (fileInputRef.current) {
                    // Додаткова невелика затримка перед відкриттям
                    setTimeout(() => {
                      handleOpenCamera();
                    }, 100);
                  }
                }, 300); // Збільшена затримка для стабільності
              }
            }, 50);
            
            return newImages;
          });
        } else {
          // Для single - одразу зберігаємо і закриваємо
          isProcessingFileRef.current = false;
          if (fileInputRef.current) {
            fileInputRef.current.value = '';
          }
          onCapture(file, dataUrl);
          handleClose();
        }
      };
      
      reader.onerror = () => {
        // У разі помилки скидаємо прапорець
        isProcessingFileRef.current = false;
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      };
      
      reader.readAsDataURL(file);
    } else {
      // Якщо файл не зображення, все одно очищаємо input
      isProcessingFileRef.current = false;
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Обробка вибору файлів з галереї
  const handleGalleryInput = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const fileArray = Array.from(files);
    const filesToProcess = multiple 
      ? fileArray.slice(0, maxImages - capturedImages.length)
      : [fileArray[0]];

    for (const file of filesToProcess) {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          if (multiple) {
            setCapturedImages(prev => [...prev, { file, dataUrl }]);
          } else {
            onCapture(file, dataUrl);
            handleClose();
            return;
          }
        };
        reader.readAsDataURL(file);
      }
    }

    // Очищаємо input
    if (galleryInputRef.current) {
      galleryInputRef.current.value = '';
    }
  };

  // Визначення типу пристрою та браузера
  const detectDevice = () => {
    const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera || '';
    const platform = navigator.platform || '';
    
    const isIOS = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;
    const isAndroid = /Android/.test(userAgent);
    const isSamsung = /Samsung/.test(userAgent) || /SM-/.test(userAgent);
    const isChrome = /Chrome/.test(userAgent) && !/Edge|Edg/.test(userAgent);
    const isSafari = /Safari/.test(userAgent) && !/Chrome/.test(userAgent);
    const isFirefox = /Firefox/.test(userAgent);
    
    return {
      isIOS,
      isAndroid,
      isSamsung,
      isChrome,
      isSafari,
      isFirefox,
      platform: platform.toLowerCase(),
    };
  };

  // Відкрити камеру через нативний додаток з підтримкою різних пристроїв
  const handleOpenCamera = () => {
    // Створюємо новий input елемент кожного разу, щоб скинути стан браузера
    // Браузер може запам'ятовувати останній вибір камери, тому створення нового елемента
    // може допомогти "скинути" цей стан
    setInputKey(prev => prev + 1);
    
    // Невелика затримка для створення нового елемента
    setTimeout(() => {
      if (fileInputRef.current) {
        const input = fileInputRef.current;
        const device = detectDevice();
        setDeviceInfo(device); // Зберігаємо інформацію про пристрій для підказок
        
        // Видаляємо всі старі атрибути
        input.removeAttribute('capture');
        input.removeAttribute('accept');
        
        // Очищаємо значення
        input.value = '';
        
        // Встановлюємо accept спочатку
        input.setAttribute('accept', 'image/*');
      
      // Для iOS (iPhone/iPad)
      if (device.isIOS) {
        if (device.isSafari) {
          // Safari на iOS зазвичай добре підтримує capture="environment"
          input.setAttribute('capture', 'environment');
        } else {
          // Chrome/Firefox на iOS - також environment
          input.setAttribute('capture', 'environment');
        }
      }
      // Для Android
      else if (device.isAndroid) {
        // Для Samsung пристроїв
        if (device.isSamsung) {
          // Samsung Internet зазвичай краще підтримує capture
          // Для Samsung також спробуємо додати через властивість
          input.setAttribute('capture', 'environment');
          if ('capture' in input) {
            (input as any).capture = 'environment';
          }
        }
        // Для Chrome на Android
        else if (device.isChrome) {
          // Chrome на Android часто ігнорує environment
          // Спробуємо кілька варіантів
          input.setAttribute('capture', 'environment');
          // Додатково встановлюємо через властивість
          if ('capture' in input) {
            (input as any).capture = 'environment';
          }
          // Для деяких версій Chrome може допомогти просто 'capture'
          // Але спочатку спробуємо environment
        }
        // Для Firefox на Android
        else if (device.isFirefox) {
          // Firefox зазвичай краще підтримує
          input.setAttribute('capture', 'environment');
        }
        // Для інших Android браузерів
        else {
          input.setAttribute('capture', 'environment');
        }
      }
      // Для інших пристроїв
      else {
        input.setAttribute('capture', 'environment');
      }
      
      // Додатково встановлюємо через властивість для кращої сумісності
      if ('capture' in input) {
        (input as any).capture = 'environment';
      }
      
        // Невелика затримка для застосування атрибутів (особливо для Android)
        setTimeout(() => {
          input.click();
        }, 50);
      }
    }, 10);
  };

  // Відкрити галерею
  const handleOpenGallery = () => {
    if (galleryInputRef.current) {
      galleryInputRef.current.click();
    }
  };

  // Завершити зйомку (для multiple режиму)
  const handleFinish = () => {
    if (capturedImages.length === 0) {
      handleClose();
      return;
    }
    
    setIsProcessing(true);
    // Передаємо всі зображення
    capturedImages.forEach(({ file, dataUrl }) => {
      onCapture(file, dataUrl);
    });
    
    setTimeout(() => {
      setIsProcessing(false);
      handleClose();
    }, 100);
  };

  // Видалення зображення зі списку
  const removeImage = (index: number) => {
    setCapturedImages(prev => prev.filter((_, i) => i !== index));
  };

  // Закриття та очищення
  const handleClose = () => {
    stopCamera();
    setCapturedImages([]);
    setError(null);
    isProcessingFileRef.current = false; // Скидаємо прапорець обробки
    onClose();
  };

  // Запуск камери при відкритті (тільки для веб-камери)
  // Ініціалізація інформації про пристрій при відкритті діалогу
  useEffect(() => {
    if (open && !deviceInfo) {
      setDeviceInfo(detectDevice());
    }
  }, [open, deviceInfo]);

  useEffect(() => {
    if (!useNativeCamera && open) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [open, useNativeCamera]);

  // Якщо використовуємо нативну камеру через input
  if (useNativeCamera) {
    return (
      <Dialog
        open={open}
        onClose={handleClose}
        maxWidth="sm"
        fullWidth
        fullScreen={multiple}
      >
        <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column', height: '100%' }}>
          {/* Прев'ю фотографій зверху */}
          {capturedImages.length > 0 && (
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography variant="subtitle2" gutterBottom>
                Фотографій: {capturedImages.length} {multiple ? `/ ${maxImages}` : ''}
              </Typography>
              <Grid container spacing={1}>
                {capturedImages.map((img, index) => (
                  <Grid item xs={4} sm={3} key={index}>
                    <Box
                      sx={{
                        position: 'relative',
                        width: '100%',
                        paddingTop: '100%',
                        borderRadius: 1,
                        overflow: 'hidden',
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <img
                        src={img.dataUrl}
                        alt={`Фото ${index + 1}`}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                      <IconButton
                        size="small"
                        onClick={() => removeImage(index)}
                        sx={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          bgcolor: 'rgba(0,0,0,0.6)',
                          color: 'white',
                          width: 24,
                          height: 24,
                          '&:hover': { bgcolor: 'rgba(0,0,0,0.8)' },
                        }}
                      >
                        <CloseIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </Box>
          )}

          {/* Основний контент */}
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}>
            {capturedImages.length === 0 && (
              <Box sx={{ textAlign: 'center' }}>
                <CameraIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                <Typography variant="body1" color="text.secondary" gutterBottom>
                  Додайте фото запчастини
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, opacity: 0.7 }}>
                  {deviceInfo?.isAndroid && deviceInfo?.isChrome
                    ? 'На Android Chrome може відкритися селфі камера. Перемкніть на основну камеру в інтерфейсі камери.'
                    : deviceInfo?.isSamsung
                    ? 'На Samsung пристроях зазвичай відкривається основна камера.'
                    : deviceInfo?.isIOS
                    ? 'На iPhone/iPad зазвичай відкривається основна камера.'
                    : 'Якщо відкрилася селфі камера, перемкніть на основну камеру в інтерфейсі камери.'}
                </Typography>
              </Box>
            )}
          </Box>

          {/* Кнопки знизу */}
          <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Stack direction="row" spacing={2}>
              {/* Кнопка галереї */}
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple={multiple}
                onChange={handleGalleryInput}
                style={{ display: 'none' }}
                id="gallery-input"
              />
              
              <Button
                variant="outlined"
                onClick={handleOpenGallery}
                sx={{
                  minWidth: 56,
                  height: 56,
                  borderRadius: 2,
                  borderWidth: 2,
                }}
                startIcon={<GalleryIcon />}
              >
                {capturedImages.length === 0 && 'Галерея'}
              </Button>

              {/* Кнопка зробити фото */}
              {/* capture="environment" має відкривати основну (задню) камеру */}
              {/* На деяких пристроях це може не працювати і відкриється селфі */}
              {/* В такому випадку користувач може перемкнути камеру вручну в інтерфейсі камери */}
              {/* key={inputKey} примусово перестворює input для скидання стану браузера */}
              <input
                key={inputKey}
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileInput}
                style={{ display: 'none' }}
                id="native-camera-input"
              />
              
              <Button
                variant="contained"
                onClick={handleOpenCamera}
                size="large"
                startIcon={<CameraIcon />}
                sx={{
                  flex: 1,
                  height: 56,
                  borderRadius: 2,
                  fontSize: '1rem',
                }}
              >
                Зробити фото
              </Button>

              {/* Кнопка завершити (тільки для multiple з фото) */}
              {multiple && capturedImages.length > 0 && (
                <Button
                  variant="contained"
                  color="success"
                  onClick={handleFinish}
                  disabled={isProcessing}
                  sx={{
                    minWidth: 56,
                    height: 56,
                    borderRadius: 2,
                  }}
                  startIcon={isProcessing ? <CircularProgress size={20} color="inherit" /> : <CheckIcon />}
                >
                  {!isProcessing && 'Готово'}
                </Button>
              )}
            </Stack>
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 1, borderTop: '1px solid', borderColor: 'divider' }}>
          <Button onClick={handleClose} size="small">
            Скасувати
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  // Веб-камера (оригінальний код)
  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={false}
      fullScreen
      PaperProps={{
        sx: {
          bgcolor: 'black',
          m: 0,
          borderRadius: 0,
        },
      }}
    >
      <DialogContent sx={{ p: 0, position: 'relative', overflow: 'hidden' }}>
        {/* Відео потік */}
        <Box
          sx={{
            position: 'relative',
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'black',
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
            }}
          />

          {/* Помилка */}
          {error && (
            <Box
              sx={{
                position: 'absolute',
                top: 16,
                left: 16,
                right: 16,
                zIndex: 10,
              }}
            >
              <Alert 
                severity="error" 
                onClose={() => setError(null)}
                sx={{ maxWidth: '90%' }}
              >
                <Typography variant="body2" fontWeight="bold" gutterBottom>
                  {error}
                </Typography>
                {process.env.NODE_ENV === 'development' && (
                  <Typography variant="caption" component="div" sx={{ mt: 1, opacity: 0.8 }}>
                    <strong>Діагностика:</strong><br />
                    Протокол: {window.location.protocol}<br />
                    Hostname: {window.location.hostname}<br />
                    Secure Context: {window.isSecureContext ? 'Так' : 'Ні'}<br />
                    MediaDevices: {navigator.mediaDevices ? 'Підтримується' : 'Не підтримується'}<br />
                    getUserMedia: {typeof navigator.mediaDevices?.getUserMedia === 'function' ? 'Підтримується' : 'Не підтримується'}
                  </Typography>
                )}
              </Alert>
            </Box>
          )}

          {/* Захоплені зображення (для multiple режиму) */}
          {multiple && capturedImages.length > 0 && (
            <Box
              sx={{
                position: 'absolute',
                bottom: 120,
                left: 16,
                right: 16,
                display: 'flex',
                gap: 1,
                overflowX: 'auto',
                zIndex: 10,
              }}
            >
              {capturedImages.map((img, index) => (
                <Box
                  key={index}
                  sx={{
                    position: 'relative',
                    minWidth: 80,
                    height: 80,
                    borderRadius: 1,
                    overflow: 'hidden',
                    border: '2px solid white',
                  }}
                >
                  <img
                    src={img.dataUrl}
                    alt={`Captured ${index + 1}`}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                  <IconButton
                    size="small"
                    onClick={() => removeImage(index)}
                    sx={{
                      position: 'absolute',
                      top: 0,
                      right: 0,
                      bgcolor: 'rgba(0,0,0,0.5)',
                      color: 'white',
                      '&:hover': { bgcolor: 'rgba(0,0,0,0.7)' },
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>
              ))}
            </Box>
          )}

          {/* Кнопки управління */}
          <Box
            sx={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              p: 2,
              bgcolor: 'rgba(0,0,0,0.7)',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            {/* Кнопки дій */}
            <Stack direction="row" spacing={2} justifyContent="center" alignItems="center">
              {/* Перемикання камери */}
              <IconButton
                onClick={toggleCamera}
                sx={{
                  bgcolor: 'rgba(255,255,255,0.2)',
                  color: 'white',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.3)' },
                }}
                disabled={!isStreaming}
              >
                <FlipIcon />
              </IconButton>

              {/* Кнопка фотографування */}
              <Button
                variant="contained"
                onClick={capturePhoto}
                disabled={!isStreaming || isProcessing}
                sx={{
                  width: 70,
                  height: 70,
                  borderRadius: '50%',
                  minWidth: 70,
                  bgcolor: 'background.paper',
                  color: 'black',
                  '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.9)' },
                  '&:disabled': { bgcolor: 'rgba(255,255,255,0.5)' },
                }}
              >
                <CameraIcon sx={{ fontSize: 32 }} />
              </Button>

              {/* Підтвердження (для multiple) */}
              {multiple && capturedImages.length > 0 && (
                <IconButton
                  onClick={handleConfirm}
                  disabled={isProcessing}
                  sx={{
                    bgcolor: 'primary.main',
                    color: 'white',
                    '&:hover': { bgcolor: 'primary.dark' },
                  }}
                >
                  {isProcessing ? (
                    <CircularProgress size={24} color="inherit" />
                  ) : (
                    <CheckIcon />
                  )}
                </IconButton>
              )}

              {/* Закриття */}
              <IconButton
                onClick={handleClose}
                sx={{
                  bgcolor: 'rgba(255,255,255,0.2)',
                  color: 'white',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.3)' },
                }}
              >
                <CloseIcon />
              </IconButton>
            </Stack>

            {/* Інформація */}
            {multiple && (
              <Typography
                variant="caption"
                align="center"
                sx={{ color: 'white' }}
              >
                Зроблено: {capturedImages.length} / {maxImages}
              </Typography>
            )}
          </Box>
        </Box>

        {/* Прихований canvas для обробки */}
        <canvas ref={canvasRef} style={{ display: 'none' }} />
      </DialogContent>
    </Dialog>
  );
}

