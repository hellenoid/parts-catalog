"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Box,
  Button,
  TextField,
  Typography,
  Alert,
  Paper,
  InputAdornment,
} from "@mui/material";
import PhoneIphoneIcon from "@mui/icons-material/PhoneIphone";
import LockIcon from "@mui/icons-material/Lock";

export default function LoginPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Вхід - Каталог AT';
  }, []);
  
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const router = useRouter();

  // Функція для знаходження першої доступної сторінки на основі дозволів
  const getFirstAvailableRoute = (permissions: any): string => {
    const routeOrder = [
      { path: '/catalog', permission: 'catalog' },
      { path: '/donors', permission: 'carsDonors' },
      { path: '/restored', permission: 'carsRestored' },
      { path: '/incoming', permission: 'incoming' },
      { path: '/shipments', permission: 'shipmentsView' },
      { path: '/admin', permission: 'admin' },
      { path: '/settings', permission: 'settings' },
      { path: '/telegram', permission: 'telegram' },
      { path: '/profile', permission: 'profile' },
    ];

    for (const route of routeOrder) {
      // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
      if (route.permission === 'shipmentsView') {
        if (permissions?.shipmentsView || permissions?.shipments) {
          return route.path;
        }
      } else if (permissions?.[route.permission]) {
        return route.path;
      }
    }
    return '/profile';
  };

  // Перевіряємо, чи користувач вже авторизований при завантаженні сторінки
  useEffect(() => {
    const checkAuthAndRedirect = async () => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 секунд таймаут

        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        
        if (response.ok) {
          const userData = await response.json();
          const userPermissions = userData.user?.permissions;
          
          // Якщо користувач вже авторизований, перенаправляємо на першу доступну сторінку
          const availableRoute = getFirstAvailableRoute(userPermissions);
          
          // Перевіряємо останню активну сторінку з localStorage
          const lastActivePage = typeof window !== 'undefined' ? localStorage.getItem('lastActivePage') : null;
          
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
            '/settings': 'settings',
          };
          
          let urlToRedirect = availableRoute;
          
          // Якщо є остання активна сторінка і користувач має до неї доступ, використовуємо її
          if (lastActivePage && userPermissions) {
            const lastPath = lastActivePage.split('?')[0];
            
            // Перевіряємо, чи користувач має доступ до останньої активної сторінки
            let hasAccess = false;
            for (const [route, permission] of Object.entries(routePermissions)) {
              if (lastPath.startsWith(route)) {
                // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
                if (permission === 'shipmentsView') {
                  if (userPermissions.shipmentsView || userPermissions.shipments) {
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
          
          // Перенаправляємо користувача
          router.replace(urlToRedirect);
          return;
        }
      } catch (error) {
        // Якщо помилка перевірки або таймаут, продовжуємо показувати форму логіну
        if (error instanceof Error && error.name === 'AbortError') {
          console.log('Auth check timeout - showing login form');
        } else {
          console.error('Auth check error:', error);
        }
      } finally {
        setCheckingAuth(false);
      }
    };
    
    checkAuthAndRedirect();
  }, [router]);

  const validatePhone = (value: string) => {
    // Проста валідація українського номера
    return /^0\d{9}$/.test(value.replace(/\D/g, ""));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        body: JSON.stringify({ phone, password }),
      });
      if (response.ok) {
        // Отримуємо дані користувача з відповіді
        const userData = await response.json();
        const userPermissions = userData.user?.permissions;
        
        // Даємо час cookie встановитися перед перевіркою
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Знаходимо першу доступну сторінку на основі дозволів
        const availableRoute = getFirstAvailableRoute(userPermissions || {});
        
        // Перевіряємо останню активну сторінку з localStorage
        const lastActivePage = typeof window !== 'undefined' ? localStorage.getItem('lastActivePage') : null;
        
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
          '/settings': 'settings',
        };
        
        let urlToRedirect = availableRoute;
        
        // Якщо є остання активна сторінка і користувач має до неї доступ, використовуємо її
        if (lastActivePage && userPermissions) {
          const lastPath = lastActivePage.split('?')[0];
          
          // Перевіряємо, чи користувач має доступ до останньої активної сторінки
          let hasAccess = false;
          for (const [route, permission] of Object.entries(routePermissions)) {
            if (lastPath.startsWith(route)) {
              // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
              if (permission === 'shipmentsView') {
                if (userPermissions.shipmentsView || userPermissions.shipments) {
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
        
        // Перенаправляємо користувача
        window.location.href = urlToRedirect;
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

  // Показуємо завантаження під час перевірки авторизації
  if (checkingAuth) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #e3f2fd 0%, #f5f5f5 100%)",
        }}
      >
        <Paper elevation={4} sx={{ p: 4, minWidth: 340, borderRadius: 3, textAlign: "center" }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Завантаження...
          </Typography>
        </Paper>
      </Box>
    );
  }

  return (
      <Box
        sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #e3f2fd 0%, #f5f5f5 100%)",
        }}
      >
      <Paper elevation={4} sx={{ p: 4, minWidth: 340, borderRadius: 3 }}>
        <Typography variant="h5" align="center" gutterBottom fontWeight={600}>
          Вхід до системи
          </Typography>
        <form onSubmit={handleSubmit}>
            <TextField
            label="Номер телефону"
            placeholder="0XXXXXXXXX"
            value={phone}
            onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
            fullWidth
              margin="normal"
              required
              autoComplete="tel"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <PhoneIphoneIcon color="primary" />
                </InputAdornment>
              ),
              inputProps: {
                maxLength: 10,
              },
            }}
            />
            <TextField
            label="Пароль"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            fullWidth
              margin="normal"
              required
              autoComplete="current-password"
              InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <LockIcon color="primary" />
                  </InputAdornment>
                ),
              }}
            sx={{ mt: 2 }}
            />
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
            <Button
              type="submit"
              variant="contained"
                color="primary"
            fullWidth
            sx={{ mt: 3, fontWeight: 600, fontSize: 16 }}
            disabled={loading}
          >
            {loading ? "Вхід..." : "Увійти"}
          </Button>
        </form>
      </Paper>
      </Box>
  );
} 
