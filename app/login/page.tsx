"use client";
import React, { useState, Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Box,
  TextField,
  Typography,
  Alert,
  Paper,
  InputAdornment,
  Fade,
  Slide,
  FormControlLabel,
  Checkbox,
} from "@mui/material";
import PhoneIphoneIcon from "@mui/icons-material/PhoneIphone";
import LockIcon from "@mui/icons-material/Lock";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import IconButton from "@mui/material/IconButton";
import { LoginButton } from "../components/buttons";
import { useTheme } from "../contexts/ThemeContext";
import { getAccessibleToolKeys } from "../lib/tools-permissions";
import { canViewShipments } from "../lib/shipments-permissions";

export const dynamic = 'force-dynamic';

function LoginForm() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { mode } = useTheme();
  
  // Функція для знаходження першої доступної сторінки на основі дозволів
  const getFirstAvailableRoute = (permissions: any): string => {
    const routeOrder = [
      { path: '/catalog', permission: 'catalog' },
      { path: '/donors', permission: 'carsDonors' },
      { path: '/restored', permission: 'carsRestored' },
      { path: '/incoming', permission: 'incoming' },
      { path: '/shipments', permission: 'shipmentsView' },
      { path: '/admin', permission: 'admin' },
      { path: '/settings', permission: 'tools', checkAccess: (p: any) => getAccessibleToolKeys(p).length > 0 },
      { path: '/telegram', permission: 'telegram' },
      { path: '/profile', permission: 'profile' },
    ];

    for (const route of routeOrder) {
      if (route.permission === 'shipmentsView') {
        if (canViewShipments(permissions)) {
          return route.path;
        }
      } else if (route.checkAccess) {
        // Для /settings використовуємо спеціальну перевірку доступу до інструментів
        if (route.checkAccess(permissions)) {
          return route.path;
        }
      } else if (permissions?.[route.permission]) {
        return route.path;
      }
    }
    return '/profile';
  };
  
  // Відстежуємо монтування компонента для уникнення hydration помилок
  useEffect(() => {
    setMounted(true);
  }, []);
  
  // Перевіряємо, чи користувач вже авторизований при завантаженні сторінки
  useEffect(() => {
    if (!mounted) return;
    
    const checkAuthAndRedirect = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });
        
        if (response.ok) {
          const userData = await response.json();
          const userPermissions = userData.user?.permissions;
          
          // Якщо користувач вже авторизований, перенаправляємо на першу доступну сторінку
          const availableRoute = getFirstAvailableRoute(userPermissions);
          
          // returnUrl з query має пріоритет (settings редіректить сюди до запису в sessionStorage)
          const queryReturnUrl = searchParams.get('returnUrl');
          if (queryReturnUrl && typeof window !== 'undefined') {
            sessionStorage.setItem('loginReturnUrl', queryReturnUrl);
          }
          const savedReturnUrl = typeof window !== 'undefined'
            ? (queryReturnUrl || sessionStorage.getItem('loginReturnUrl'))
            : null;
          
          // Мапінг маршрутів до дозволів для перевірки доступу
          const routePermissions: { [key: string]: string } = {
            '/catalog': 'catalog',
            '/donors': 'carsDonors',
            '/restored': 'carsRestored',
            '/incoming': 'incoming',
            '/shipments': 'shipmentsView',
            '/admin': 'admin',
            '/profile': 'profile',
            '/telegram': 'telegram',
            '/settings': 'tools',
          };
          
          let urlToRedirect = availableRoute;
          
          // Якщо є збережений returnUrl і користувач має до нього доступ, використовуємо його
          if (savedReturnUrl && userPermissions) {
            const returnPath = savedReturnUrl.split('?')[0];
            
            // Перевіряємо, чи користувач має доступ до returnUrl
            let hasAccess = false;
            for (const [route, permission] of Object.entries(routePermissions)) {
              if (returnPath.startsWith(route)) {
                // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
                if (permission === 'shipmentsView') {
                  if (canViewShipments(userPermissions)) {
                    hasAccess = true;
                    break;
                  }
                } else if (permission === 'tools') {
                  // Для /settings перевіряємо доступ до інструментів
                  if (getAccessibleToolKeys(userPermissions).length > 0) {
                    hasAccess = true;
                    break;
                  }
                } else if (userPermissions[permission]) {
                  hasAccess = true;
                  break;
                }
              }
            }
            
            // Якщо користувач має доступ, використовуємо returnUrl
            if (hasAccess) {
              urlToRedirect = savedReturnUrl;
              sessionStorage.removeItem('loginReturnUrl');
            }
          } else {
            // Перевіряємо останню активну сторінку з localStorage
            const lastActivePage = typeof window !== 'undefined' ? localStorage.getItem('lastActivePage') : null;
            
            if (lastActivePage && userPermissions) {
              const lastPath = lastActivePage.split('?')[0];
              
              // Перевіряємо, чи користувач має доступ до останньої активної сторінки
              let hasAccess = false;
              for (const [route, permission] of Object.entries(routePermissions)) {
                if (lastPath.startsWith(route)) {
                  // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
                  if (permission === 'shipmentsView') {
                    if (canViewShipments(userPermissions)) {
                      hasAccess = true;
                      break;
                    }
                  } else if (permission === 'tools') {
                    // Для /settings перевіряємо доступ до інструментів
                    if (getAccessibleToolKeys(userPermissions).length > 0) {
                      hasAccess = true;
                      break;
                    }
                  } else if (userPermissions[permission]) {
                    hasAccess = true;
                    break;
                  }
                }
              }
              
              // Якщо користувач має доступ, використовуємо останню активну сторінку
              if (hasAccess) {
                urlToRedirect = lastActivePage;
              }
            }
          }
          
          // Перенаправляємо користувача
          router.replace(urlToRedirect);
          return;
        }
      } catch (error) {
        // Якщо помилка перевірки, продовжуємо показувати форму логіну
      } finally {
        setCheckingAuth(false);
      }
    };
    
    checkAuthAndRedirect();
  }, [mounted, router, searchParams]);
  
  // Зберігаємо returnUrl в sessionStorage при завантаженні сторінки login
  // Це дозволяє використовувати returnUrl для поточного користувача, але він очиститься при закритті вкладки
  useEffect(() => {
    if (!mounted || checkingAuth) return;
    
    const returnUrl = searchParams.get('returnUrl');
    if (returnUrl && typeof window !== 'undefined') {
      // Зберігаємо returnUrl в sessionStorage
      sessionStorage.setItem('loginReturnUrl', returnUrl);
      // Очищаємо returnUrl з URL
      const url = new URL(window.location.href);
      url.searchParams.delete('returnUrl');
      router.replace(url.pathname + url.search);
    }
    
    // Відновлюємо вибір "Залишатись в системі" з localStorage
    if (typeof window !== 'undefined') {
      const savedRememberMe = localStorage.getItem('rememberMe');
      if (savedRememberMe === 'true') {
        setRememberMe(true);
      }
    }
  }, [searchParams, router, mounted, checkingAuth]);

  const validatePhone = (value: string) => {
    // Проста валідація українського номера
    return /^0\d{9}$/.test(value.replace(/\D/g, ""));
  };

  const ensureSessionReady = async () => {
    const maxRetries = 3;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const verifyResponse = await fetch("/api/users/verify", {
          method: "GET",
          credentials: "include",
        });
        if (verifyResponse.ok) {
          return true;
        }
      } catch (err) {
        // Ігноруємо помилку та пробуємо ще раз
      }
      if (attempt < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)));
      }
    }
    // Якщо не вдалося підтвердити, все одно дозволяємо вхід - cookie може бути встановлено
    return true;
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
    }
    
    // Перевіряємо, чи вже виконується відправка
    if (loading) {
      return;
    }
    
    setError("");
    if (!validatePhone(phone)) {
      setError("Введіть коректний номер телефону у форматі 0XXXXXXXXX");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/users/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: 'include', // Важливо для отримання cookie
        body: JSON.stringify({ phone, password, rememberMe }),
      });
      if (response.ok) {
        const userData = await response.json();
        const userPermissions = userData.user?.permissions;
        
        // Даємо час cookie встановитися перед перевіркою
        await new Promise(resolve => setTimeout(resolve, 200));

        // Перевіряємо сесію (не блокуємо вхід, якщо не вдалося)
        // Виконуємо перевірку в фоні, не чекаючи результату
        ensureSessionReady().catch(() => {
          // Ігноруємо помилки перевірки
        });
        
        
        // Мапінг маршрутів до дозволів
        const routePermissions: { [key: string]: string } = {
          '/catalog': 'catalog',
          '/donors': 'carsDonors',
          '/restored': 'carsRestored',
          '/incoming': 'incoming',
          '/shipments': 'shipmentsView',
          '/admin': 'admin',
          '/profile': 'profile',
          '/telegram': 'telegram',
          '/settings': 'tools',
        };
        
        // Отримуємо returnUrl з sessionStorage (якщо він є)
        const savedReturnUrl = typeof window !== 'undefined' ? sessionStorage.getItem('loginReturnUrl') : null;
        
        // Отримуємо останню активну сторінку з localStorage (якщо немає returnUrl)
        const lastActivePage = typeof window !== 'undefined' && !savedReturnUrl 
          ? localStorage.getItem('lastActivePage') 
          : null;
        
        // За замовчуванням використовуємо першу доступну сторінку
        let urlToRedirect = getFirstAvailableRoute(userPermissions || {});
        
        // Якщо є збережений returnUrl і користувач має до нього доступ, використовуємо його
        if (savedReturnUrl && userPermissions) {
          const returnPath = savedReturnUrl.split('?')[0];
          
          // Перевіряємо, чи користувач має доступ до returnUrl
          let hasAccess = false;
          for (const [route, permission] of Object.entries(routePermissions)) {
            if (returnPath.startsWith(route)) {
              // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
              if (permission === 'shipmentsView') {
                if (canViewShipments(userPermissions)) {
                  hasAccess = true;
                  break;
                }
              } else if (permission === 'tools') {
                // Для /settings перевіряємо доступ до інструментів
                if (getAccessibleToolKeys(userPermissions).length > 0) {
                  hasAccess = true;
                  break;
                }
              } else if (userPermissions[permission]) {
                hasAccess = true;
                break;
              }
            }
          }
          
          // Якщо користувач має доступ, використовуємо returnUrl
          if (hasAccess) {
            urlToRedirect = savedReturnUrl;
          }
          
          // Очищаємо returnUrl з sessionStorage після використання
          sessionStorage.removeItem('loginReturnUrl');
        } else if (lastActivePage && userPermissions) {
          // Якщо немає returnUrl, але є остання активна сторінка, перевіряємо доступ до неї
          const lastPath = lastActivePage.split('?')[0];
          
          // Перевіряємо, чи користувач має доступ до останньої активної сторінки
          let hasAccess = false;
          for (const [route, permission] of Object.entries(routePermissions)) {
            if (lastPath.startsWith(route)) {
              // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
              if (permission === 'shipmentsView') {
                if (canViewShipments(userPermissions)) {
                  hasAccess = true;
                  break;
                }
              } else if (permission === 'tools') {
                // Для /settings перевіряємо доступ до інструментів
                if (getAccessibleToolKeys(userPermissions).length > 0) {
                  hasAccess = true;
                  break;
                }
              } else if (userPermissions[permission]) {
                hasAccess = true;
                break;
              }
            }
          }
          
          // Якщо користувач має доступ, використовуємо останню активну сторінку
          if (hasAccess) {
            urlToRedirect = lastActivePage;
          }
        }
        
        // Використовуємо window.location.href для надійного редиректу
        // Це гарантує повне перезавантаження сторінки з новою авторизацією
        try {
        window.location.href = urlToRedirect;
        } catch (err) {
          // Якщо window.location.href не спрацював, використовуємо router.push як резерв
          router.push(urlToRedirect);
        }
      } else {
        const data = await response.json();
        setError(data.error || "Помилка входу. Спробуйте ще раз.");
      }
    } catch (err) {
      setError("Мережева помилка");
    } finally {
      setLoading(false);
    }
  };

  // Показуємо простий fallback до монтування або під час перевірки авторизації, щоб уникнути hydration помилок
  if (!mounted || checkingAuth) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: mode === 'dark'
            ? "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)"
            : "linear-gradient(135deg, #e3f2fd 0%, #f5f5f5 100%)",
        }}
        suppressHydrationWarning
      >
        <div
          style={{
            padding: "32px",
            minWidth: "340px",
            borderRadius: "12px",
            backgroundColor: mode === 'dark' ? '#1e293b' : '#ffffff',
            boxShadow: "0px 4px 12px rgba(0,0,0,0.15)",
            textAlign: "center",
          }}
          suppressHydrationWarning
        >
          <p style={{ margin: 0, fontSize: "20px", fontWeight: 600 }} suppressHydrationWarning>
            Завантаження...
          </p>
        </div>
      </div>
    );
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: mode === 'dark'
          ? "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)"
          : "linear-gradient(135deg, #e3f2fd 0%, #f5f5f5 100%)",
      }}
      suppressHydrationWarning
    >
      <Slide direction="up" in={mounted} timeout={600}>
        <Paper 
          elevation={4} 
          sx={{ 
            p: 4, 
            minWidth: 340, 
            borderRadius: 3,
            transition: "all 0.3s ease-in-out",
            "&:hover": {
              elevation: 8,
              transform: "translateY(-2px)",
            }
          }}
        >
          <Fade in={mounted} timeout={800}>
            <Typography variant="h5" align="center" gutterBottom fontWeight={600}>
              Вхід до системи
            </Typography>
          </Fade>
          
          <form onSubmit={handleSubmit}>
            <Fade in={mounted} timeout={1000}>
              <TextField
                label="Номер телефону"
                placeholder="0XXXXXXXXX"
                value={phone}
                onChange={e => setPhone(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                fullWidth
                margin="normal"
                required
                autoComplete="tel"
                disabled={loading}
                inputProps={{
                  maxLength: 10,
                  inputMode: "tel",
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <PhoneIphoneIcon color="primary" />
                    </InputAdornment>
                  ),
                }}
                sx={{
                  transition: "all 0.2s ease-in-out",
                  "& .MuiOutlinedInput-root": {
                    "&:hover fieldset": {
                      borderColor: "primary.main",
                    },
                  },
                }}
              />
            </Fade>
            
            <Fade in={mounted} timeout={1200}>
              <TextField
                label="Пароль"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                fullWidth
                margin="normal"
                required
                autoComplete="current-password"
                disabled={loading}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockIcon color="primary" />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        onClick={() => setShowPassword(!showPassword)}
                        edge="end"
                        disabled={loading}
                      >
                        {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{ 
                  mt: 2,
                  transition: "all 0.2s ease-in-out",
                  "& .MuiOutlinedInput-root": {
                    "&:hover fieldset": {
                      borderColor: "primary.main",
                    },
                  },
                }}
              />
            </Fade>
            
            {error && (
              <Fade in={!!error && mounted} timeout={300}>
                <Alert severity="error" sx={{ mt: 2 }}>
                  {error}
                </Alert>
              </Fade>
            )}
            
            <Fade in={mounted} timeout={1400}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={rememberMe}
                    onChange={(e) => {
                      setRememberMe(e.target.checked);
                      // Зберігаємо вибір в localStorage
                      if (typeof window !== 'undefined') {
                        if (e.target.checked) {
                          localStorage.setItem('rememberMe', 'true');
                        } else {
                          localStorage.removeItem('rememberMe');
                        }
                      }
                    }}
                    disabled={loading}
                    sx={{
                      '& .MuiSvgIcon-root': {
                        fontSize: 20,
                      },
                    }}
                  />
                }
                label="Залишатись в системі"
                sx={{ 
                  mt: 2,
                  '& .MuiFormControlLabel-label': {
                    fontSize: '0.875rem',
                  },
                }}
              />
            </Fade>
            
              <Box sx={{ mt: 3 }}>
                <LoginButton 
                  loading={loading}
                  disabled={loading}
                />
              </Box>
          </form>
        </Paper>
      </Slide>
    </Box>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #e3f2fd 0%, #f5f5f5 100%)",
        }}
        suppressHydrationWarning
      >
        <div
          style={{
            padding: "32px",
            minWidth: "340px",
            borderRadius: "12px",
            backgroundColor: 'background.paper',
            boxShadow: "0px 4px 12px rgba(0,0,0,0.15)",
            textAlign: "center",
          }}
          suppressHydrationWarning
        >
          <p style={{ margin: 0, fontSize: "20px", fontWeight: 600 }} suppressHydrationWarning>
            Завантаження...
          </p>
        </div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}
