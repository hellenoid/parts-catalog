'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  AppBar, 
  Toolbar, 
  IconButton, 
  Typography, 
  SwipeableDrawer, 
  List, 
  ListItem, 
  ListItemButton, 
  ListItemIcon, 
  ListItemText,
  Box, 
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button as MuiButton,
  LinearProgress
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import BuildIcon from '@mui/icons-material/Build';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import LogoutIcon from '@mui/icons-material/Logout';
import SettingsIcon from '@mui/icons-material/Settings';
import TelegramIcon from '@mui/icons-material/Telegram';
import PersonIcon from '@mui/icons-material/Person';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import DownloadIcon from '@mui/icons-material/Download';
import UploadIcon from '@mui/icons-material/Upload';
import AddIcon from '@mui/icons-material/Add';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import InventoryIcon from '@mui/icons-material/Inventory';
import CloseIcon from '@mui/icons-material/Close';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import AssessmentIcon from '@mui/icons-material/Assessment';
import { LogoutButton } from './buttons';
import { ThemeToggle } from './ThemeToggle';
import { useImportContext } from '../contexts/ImportContext';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getAccessibleToolKeys } from '../lib/tools-permissions';
import { canViewShipments } from '../lib/shipments-permissions';
import { getUserRoles, isSuperadminRole } from '@/lib/user-roles';

const mainNavItems = [
  { text: 'Запчастини', href: '/catalog', icon: <BuildIcon /> },
  { text: 'Автомобілі', href: '#', icon: <DirectionsCarIcon />, isParent: true },
  { text: 'Донори', href: '/donors', icon: <DirectionsCarIcon />, parent: 'Автомобілі' },
  { text: 'На продаж', href: '/restored', icon: <DirectionsCarIcon />, parent: 'Автомобілі' },
  { text: 'Надходження', href: '/incoming', icon: <InventoryIcon /> },
  { text: 'Відправки', href: '/shipments', icon: <LocalShippingIcon /> },
  { text: 'Продажі', href: '/sales', icon: <AttachMoneyIcon /> },
];

const adminNavItem = { text: 'Адмін-панель', href: '/admin', icon: <AdminPanelSettingsIcon /> };
const toolsNavItem = { text: 'Інструменти', href: '/settings', icon: <SettingsIcon /> };
const userNavItem = { text: 'Панель користувача', href: '/user', icon: <PersonIcon /> };
const telegramNavItem = { text: 'Telegram', href: '/telegram', icon: <TelegramIcon /> };
const profileNavItem = { text: 'Мій профіль', href: '/profile', icon: <PersonIcon /> };

const allNavItems = [...mainNavItems, userNavItem, profileNavItem, telegramNavItem, toolsNavItem, adminNavItem];

export default function Navigation({ children }: { children: React.ReactNode }) {
  const { showNotification } = useNotificationContext();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [submenuAnchorEl, setSubmenuAnchorEl] = useState<null | HTMLElement>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showImportWarning, setShowImportWarning] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const { isImporting, importProgress } = useImportContext();

  // Prevent hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    
    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });
        
        if (response.ok) {
          const data = await response.json();
          setUserPermissions(data.user.permissions);
          setUserRoles(getUserRoles(data.user.roles ?? data.user.role));
        } else {
          const errorData = await response.json();
        }
      } catch (error) {
      }
    };

    if (pathname !== '/login') {
      fetchUserPermissions();
      // Зберігаємо останню активну сторінку в localStorage
      if (typeof window !== 'undefined' && pathname) {
        localStorage.setItem('lastActivePage', pathname);
      }
    }
  }, [pathname, mounted]);

  // Логування активності користувача
  useEffect(() => {
    if (!mounted || pathname === '/login') return;

    // Пропускаємо системні маршрути
    const systemRoutes = ['/api', '/_next', '/favicon.ico', '/sw.js', '/workbox'];
    if (systemRoutes.some(route => pathname.startsWith(route))) {
      return;
    }

    // Логуємо активність
    const logActivity = async () => {
      try {
        const url = new URL(window.location.href);
        const queryParams: any = {};
        url.searchParams.forEach((value, key) => {
          queryParams[key] = value;
        });

        await fetch('/api/users/activity', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            path: pathname,
            method: 'GET',
            query: queryParams,
          }),
        });
      } catch (error) {
        // Тихо ігноруємо помилки логування, щоб не порушувати роботу додатку
        console.debug('Помилка логування активності:', error);
      }
    };

    // Додаємо невелику затримку, щоб уникнути занадто частого логування
    const timeoutId = setTimeout(logActivity, 500);
    return () => clearTimeout(timeoutId);
  }, [pathname, mounted]);

  // Обробка свайпів для відкриття/закриття меню
  useEffect(() => {
    if (!mounted) return;
    
    let touchStartX: number | null = null;
    let touchEndX: number | null = null;
    const minSwipeDistance = 50;

    const isMobileDevice = () => {
      return typeof window !== 'undefined' && window.innerWidth <= 960;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (!isMobileDevice()) return;
      touchEndX = null;
      touchStartX = e.touches[0].clientX;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isMobileDevice()) return;
      touchEndX = e.touches[0].clientX;
    };

    const handleTouchEnd = () => {
      if (!isMobileDevice() || !touchStartX || !touchEndX) {
        touchStartX = null;
        touchEndX = null;
        return;
      }
      
      const distance = touchStartX - touchEndX;
      const isLeftSwipe = distance > minSwipeDistance;
      const isRightSwipe = distance < -minSwipeDistance;

      // Відкриваємо меню свайпом зліва направо (з лівого краю екрану, до 50px від краю)
      if (isRightSwipe && touchStartX < 50) {
        setMobileOpen((prev) => {
          if (!prev) return true;
          return prev;
        });
      }
      
      // Закриваємо меню свайпом справа наліво (коли меню відкрите)
      if (isLeftSwipe) {
        setMobileOpen((prev) => {
          if (prev) return false;
          return prev;
        });
      }

      touchStartX = null;
      touchEndX = null;
    };

    // Додаємо обробники тільки на мобільних пристроях
    if (isMobileDevice()) {
      document.addEventListener('touchstart', handleTouchStart, { passive: true });
      document.addEventListener('touchmove', handleTouchMove, { passive: true });
      document.addEventListener('touchend', handleTouchEnd, { passive: true });

      return () => {
        document.removeEventListener('touchstart', handleTouchStart);
        document.removeEventListener('touchmove', handleTouchMove);
        document.removeEventListener('touchend', handleTouchEnd);
      };
    }
  }, [mounted]);

  // Не показуємо навігацію на сторінці входу
  if (pathname === '/login') {
    return <>{children}</>;
  }

  // Prevent hydration mismatch by waiting for client mount
  // Не рендеримо AppBar до монтування, щоб уникнути проблем з гідратацією
  if (!mounted) {
    return <>{children}</>;
  }

  const currentPage = allNavItems.find((item) => item.href === pathname);
  
  // Формуємо назву сторінки з урахуванням адмін-сторінок
  const getPageTitle = () => {
    if (pathname.startsWith('/admin/part-references')) return 'OE база запчастин';
    if (pathname.startsWith('/admin/part-names')) return 'Довідник найменувань';
    if (pathname.startsWith('/admin/groups')) return 'Групи запчастин';
    if (pathname.startsWith('/admin/categories')) return 'Підгрупи запчастин';
    if (pathname.startsWith('/admin/subgroups')) return 'Підгрупи запчастин';
    if (pathname.startsWith('/admin/part-components')) return 'Запчастини (деталі)';
    if (pathname.startsWith('/admin/brand-models')) return 'Марки та Моделі';
    if (pathname.startsWith('/admin/years')) return 'Роки випуску';
    if (pathname.startsWith('/admin/site-sections')) return 'Розділи сайту';
    if (pathname.startsWith('/admin/currency-rates')) return 'Курси валют';
    if (pathname.startsWith('/admin')) return 'Адмін-панель';
    if (pathname.startsWith('/incoming/drafts')) return 'Чорновики надходжень';
    if (pathname.startsWith('/incoming/completed')) return 'Виконані надходження';
    if (pathname.startsWith('/incoming')) return 'Надходження';
    if (pathname.startsWith('/shipments')) return 'Відправки';
    if (pathname.startsWith('/reports')) return 'Звіти';
    if (pathname.startsWith('/settings/payroll')) return 'Зарплатна відомість';
    if (pathname.startsWith('/settings/advertising-expenses')) return 'Витрати на рекламу';
    return currentPage ? currentPage.text : 'Інструменти';
  };
  
  const pageTitle = getPageTitle();

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const response = await fetch('/api/users/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (response.ok) {
        // Очищаємо sessionStorage перед виходом
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('loginReturnUrl');
        }
        // Додаємо невелику затримку для кращого UX
        // Очищаємо returnUrl, перенаправляючи на /login без query параметрів
        setTimeout(() => {
          window.location.href = '/login';
        }, 500);
      } else {
        // Якщо API не працює, видаляємо cookie вручну
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('loginReturnUrl');
        }
        document.cookie = 'token=; Max-Age=0; path=/;';
        setTimeout(() => {
          window.location.href = '/login';
        }, 500);
      }
    } catch (error) {
      // Якщо є помилка, видаляємо cookie вручну
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('loginReturnUrl');
      }
      document.cookie = 'token=; Max-Age=0; path=/;';
      setTimeout(() => {
        window.location.href = '/login';
      }, 500);
    }
  };

  // Функції управління меню експорту/імпорту для сторінки на продаж
  const handleOpenMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setAnchorEl(null);
    setSubmenuAnchorEl(null);
  };

  const openMenu = Boolean(anchorEl);
  const openSubmenu = Boolean(submenuAnchorEl);

  const handleOpenSubmenu = (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    setSubmenuAnchorEl(event.currentTarget);
    // Основне меню залишається відкритим
    // setAnchorEl(null); - прибрано
  };

  const handleCloseSubmenu = () => {
    setSubmenuAnchorEl(null);
    // Основне меню залишається відкритим
    // setTimeout(() => setAnchorEl(null), 50); - прибрано
  };

  // Функція для обробки навігації з перевіркою активного імпорту
  const handleNavigation = (href: string, event: React.MouseEvent) => {
    if (isImporting && href !== pathname) {
      // Якщо імпорт активний, показуємо попередження
      event.preventDefault();
      event.stopPropagation();
      setPendingNavigation(href);
      setShowImportWarning(true);
    }
  };

  // Підтвердити перехід на іншу сторінку
  const confirmNavigation = () => {
    setShowImportWarning(false);
    if (pendingNavigation) {
      window.location.href = pendingNavigation;
    }
  };

  // Скасувати перехід
  const cancelNavigation = () => {
    setShowImportWarning(false);
    setPendingNavigation(null);
  };

  // Функції експорту (будуть викликати функції з restored/page.tsx)
  const triggerExportToCSV = () => {
    // Викликатимемо глобальну функцію з restored/page.tsx
    if (typeof window !== 'undefined' && (window as any).exportToCSV) {
      (window as any).exportToCSV();
    }
    handleCloseSubmenu();
    handleCloseMenu(); // Закриваємо обидва меню після виконання дії
  };

  const triggerExportToXLSX = () => {
    // Викликатимемо глобальну функцію з restored/page.tsx
    if (typeof window !== 'undefined' && (window as any).exportToXLSX) {
      (window as any).exportToXLSX();
    }
    handleCloseSubmenu();
    handleCloseMenu(); // Закриваємо обидва меню після виконання дії
  };

  const triggerImport = () => {
    // Викликатимемо глобальну функцію з restored/page.tsx
    if (typeof window !== 'undefined' && (window as any).handleImportClick) {
      (window as any).handleImportClick();
    }
    handleCloseSubmenu();
    handleCloseMenu(); // Закриваємо обидва меню після виконання дії
  };

  const triggerCreate = () => {
    // Викликатимемо глобальну функцію з restored/page.tsx або donors/page.tsx
    if (typeof window !== 'undefined' && (window as any).handleAddCar) {
      (window as any).handleAddCar();
    }
    handleCloseMenu();
  };

  const triggerReport = () => {
    // Викликатимемо глобальну функцію з restored/page.tsx
    if (typeof window !== 'undefined' && (window as any).handleOpenReportDialog) {
      (window as any).handleOpenReportDialog();
    }
    handleCloseMenu();
  };

  const triggerDonorsCreate = () => {
    // Викликатимемо глобальну функцію з donors/page.tsx
    if (typeof window !== 'undefined' && (window as any).handleAddCar) {
      (window as any).handleAddCar();
    }
    handleCloseMenu();
  };

  const drawer = (
    <Box onClick={handleDrawerToggle} sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box>
        <Typography variant="h6" sx={{ my: 2, textAlign: 'center' }}>
          Меню
        </Typography>
        <List>
          {/* Основні пункти меню */}
          {userPermissions?.catalog && (
            <ListItem key="catalog" disablePadding>
              <Link href="/catalog" style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/catalog', e)}>
                <ListItemButton selected={pathname === '/catalog'}>
                  <ListItemIcon><BuildIcon /></ListItemIcon>
                  <ListItemText primary="Запчастини" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          
          {/* Автомобілі - батьківська категорія */}
          {(userPermissions?.carsDonors || userPermissions?.carsRestored) && (
            <>
              <ListItem key="cars-parent" disablePadding>
                <ListItemButton disabled>
                  <ListItemIcon><DirectionsCarIcon /></ListItemIcon>
                  <ListItemText primary="Автомобілі" />
                </ListItemButton>
              </ListItem>
              {userPermissions?.carsDonors && (
                <ListItem key="donors" disablePadding sx={{ pl: 4 }}>
                  <Link href="/donors" style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/donors', e)}>
                    <ListItemButton selected={pathname === '/donors'}>
                      <ListItemIcon><DirectionsCarIcon /></ListItemIcon>
                      <ListItemText primary="Донори" />
                    </ListItemButton>
                  </Link>
                </ListItem>
              )}
              {userPermissions?.carsRestored && (
                <ListItem key="restored" disablePadding sx={{ pl: 4 }}>
                  <Link href="/restored"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/restored', e)}>
                    <ListItemButton selected={pathname === '/restored'}>
                      <ListItemIcon><DirectionsCarIcon /></ListItemIcon>
                      <ListItemText primary="На продаж" />
                    </ListItemButton>
                  </Link>
                </ListItem>
              )}
            </>
          )}
          
          {/* Надходження - активний пункт меню */}
          {userPermissions?.incoming && (
            <ListItem key="incoming" disablePadding>
              <Link href="/incoming"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/incoming', e)}>
                <ListItemButton selected={pathname === '/incoming' || pathname.startsWith('/incoming/')}>
                  <ListItemIcon><InventoryIcon /></ListItemIcon>
                  <ListItemText primary="Надходження" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          
          {/* Відправки - активний пункт меню */}
          {canViewShipments(userPermissions) && (
            <ListItem key="shipments" disablePadding>
              <Link href="/shipments"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/shipments', e)}>
                <ListItemButton selected={pathname === '/shipments' || pathname.startsWith('/shipments/')}>
                  <ListItemIcon><LocalShippingIcon /></ListItemIcon>
                  <ListItemText primary="Відправки" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          
          {/* Продажі - активний пункт меню */}
          {(userPermissions?.salesView || userPermissions?.salesEdit || userPermissions?.sales) && (
            <ListItem key="sales" disablePadding>
              <Link href="/sales"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/sales', e)}>
                <ListItemButton selected={pathname === '/sales' || pathname.startsWith('/sales/')}>
                  <ListItemIcon><AttachMoneyIcon /></ListItemIcon>
                  <ListItemText primary="Продажі" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          
          {/* Telegram - для всіх, хто має дозвіл */}
          {userPermissions?.telegram && (
            <ListItem key="telegram" disablePadding>
              <Link href="/telegram"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/telegram', e)}>
                <ListItemButton selected={pathname === '/telegram'}>
                  <ListItemIcon><TelegramIcon /></ListItemIcon>
                  <ListItemText primary="Telegram" />
              </ListItemButton>
            </Link>
          </ListItem>
          )}
        </List>
      </Box>
      <Box sx={{ marginTop: 'auto' }}>
        <Divider />
        <List>
          {/* Мій профіль - для всіх з дозволом profile, включаючи супер-адміністратора */}
          {userPermissions?.profile && (!userPermissions?.admin || isSuperadminRole(userRoles)) && (
            <ListItem key="profile" disablePadding>
              <Link href="/profile"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/profile', e)}>
                <ListItemButton selected={pathname === '/profile'}>
                  <ListItemIcon><PersonIcon /></ListItemIcon>
                  <ListItemText primary="Мій профіль" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          
          {/* Інструменти - якщо є доступ хоча б до одного інструмента */}
          {getAccessibleToolKeys(userPermissions).length > 0 && (
            <ListItem key="tools" disablePadding>
              <Link href="/settings"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/settings', e)}>
                <ListItemButton selected={pathname === '/settings'}>
                  <ListItemIcon><SettingsIcon /></ListItemIcon>
                  <ListItemText primary="Інструменти" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          
          {/* Адмін-панель - тільки для адмінів */}
          {userPermissions?.admin && (
            <ListItem key="admin" disablePadding>
              <Link href="/admin"  style={{ textDecoration: 'none', color: 'inherit', width: '100%' }} onClick={(e) => handleNavigation('/admin', e)}>
                <ListItemButton selected={pathname === '/admin'}>
                  <ListItemIcon><AdminPanelSettingsIcon /></ListItemIcon>
                  <ListItemText primary="Адмін-панель" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          
            <ListItem key="logout" disablePadding>
              <Box sx={{ width: '100%', p: 1 }}>
                <LogoutButton 
                  loading={isLoggingOut}
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  variant="menu"
                />
              </Box>
            </ListItem>
        </List>
      </Box>
    </Box>
  );

  return (
    <div suppressHydrationWarning>
      <AppBar position="fixed" suppressHydrationWarning>
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2 }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            {pageTitle}
          </Typography>
          
          
          {/* Меню імпорту/експорту для адмін-сторінок */}
          {pathname.startsWith('/admin/') && userPermissions?.tools && (
            <>
              <IconButton
                color="inherit"
                onClick={(e) => setAnchorEl(e.currentTarget)}
                title="Імпорт/Експорт"
              >
                <MoreVertIcon />
              </IconButton>
              <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={() => setAnchorEl(null)}
                anchorOrigin={{
                  vertical: 'bottom',
                  horizontal: 'right',
                }}
                transformOrigin={{
                  vertical: 'top',
                  horizontal: 'right',
                }}
              >
                <MenuItem
                  onClick={() => {
                    // Тригер експорту - викликаємо глобальну функцію зі сторінки
                    if (typeof window !== 'undefined' && (window as any).handleExport) {
                      (window as any).handleExport();
                    } else {
                      // Якщо глобальна функція не знайдена, показуємо повідомлення
                      showNotification('Функція експорту не доступна на цій сторінці', 'warning');
                    }
                    setAnchorEl(null);
                  }}
                >
                  <DownloadIcon sx={{ mr: 1 }} />
                  Завантажити CSV
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    // Тригер завантаження файлу для імпорту
                    // Визначаємо правильний ID на основі поточної сторінки
                    const getImportInputId = () => {
                      if (pathname.startsWith('/admin/part-references')) return 'import-file-parts';
                      if (pathname.startsWith('/admin/part-names')) return 'import-file-names';
                      if (pathname.startsWith('/admin/groups')) return 'import-file-groups';
                      if (pathname.startsWith('/admin/categories')) return 'import-file-categories';
                      if (pathname.startsWith('/admin/subgroups')) return 'import-file-subgroups';
                      if (pathname.startsWith('/admin/part-components')) return 'import-file-part-components';
                      if (pathname.startsWith('/admin/site-sections')) return 'import-file-site-sections';
                      if (pathname.startsWith('/admin/years')) return 'import-file-years';
                      if (pathname.startsWith('/admin/brand-models')) return 'import-file-brand-models';
                      if (pathname.startsWith('/admin/currency-rates')) return 'import-currency-rates-file-menu';
                      if (pathname === '/donors') return 'donors-file-upload';
                      return null;
                    };
                    
                    const inputId = getImportInputId();
                    if (inputId) {
                      // Невелика затримка для забезпечення, що input вже існує
                      setTimeout(() => {
                        const existingInput = document.getElementById(inputId);
                        if (existingInput) {
                          existingInput.click();
                        } else {
                          showNotification('Помилка: не знайдено поле для завантаження файлу', 'error');
                        }
                      }, 100);
                    } else {
                      showNotification('Імпорт не підтримується на цій сторінці', 'warning');
                    }
                    setAnchorEl(null);
                  }}
                >
                  <UploadIcon sx={{ mr: 1 }} />
                  Оновити БД з файлу
                </MenuItem>
                {/* Пункт меню тільки для part-references */}
                {pathname.startsWith('/admin/part-references') && (
                  <MenuItem
                    onClick={() => {
                      // Викликаємо глобальну функцію зі сторінки
                      if (typeof window !== 'undefined' && (window as any).handleFetchMissingNumbers) {
                        (window as any).handleFetchMissingNumbers();
                      } else {
                        showNotification('Функція недоступна на цій сторінці', 'warning');
                      }
                      setAnchorEl(null);
                    }}
                  >
                    <InventoryIcon sx={{ mr: 1 }} />
                    Відсутні номери запчастин
                  </MenuItem>
                )}
              </Menu>
            </>
          )}
          
          {/* Іконка меню для сторінки на продаж - тільки з дозволом createRestored */}
          {pathname === '/restored' && userPermissions?.createRestored && (
            <IconButton
              color="inherit"
              onClick={handleOpenMenu}
              aria-label="Імпорт/Експорт"
            >
              <MoreVertIcon />
            </IconButton>
          )}

          {/* Іконка меню для сторінки донорів - тільки з дозволом carsDonorsEdit */}
          {pathname === '/donors' && userPermissions?.carsDonorsEdit && (
            <IconButton
              color="inherit"
              onClick={handleOpenMenu}
              aria-label="Імпорт/Експорт"
            >
              <MoreVertIcon />
            </IconButton>
          )}

          {/* Перемикання теми */}
          <ThemeToggle />
        </Toolbar>
      </AppBar>
      <Toolbar />
      <SwipeableDrawer
        anchor="left"
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        onOpen={handleDrawerToggle}
        disableSwipeToOpen={false}
        disableBackdropTransition={false}
        disableDiscovery={false}
        ModalProps={{
          keepMounted: true, // Better open performance on mobile.
        }}
        sx={{
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: 240 },
          '& .MuiBackdrop-root': {
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
          },
        }}
      >
        {drawer}
      </SwipeableDrawer>
      <main suppressHydrationWarning>
        {children}
      </main>

      {/* Меню імпорту/експорту для сторінки на продаж - тільки з дозволом createRestored */}
      {pathname === '/restored' && userPermissions?.createRestored && (
        <Menu
          id="export-import-menu"
          anchorEl={anchorEl}
          open={openMenu}
          onClose={() => {
            handleCloseMenu(); // Закриваємо основне меню
            handleCloseSubmenu(); // Теж закриваємо підменю якщо воно відкрите
          }}
          MenuListProps={{
            'aria-labelledby': 'basic-button',
            sx: {
              py: 1,
              px: 1,
              minWidth: 220,
              '& .MuiMenuItem-root': {
                mx: 0.5,
              }
            }
          }}
          transformOrigin={{
            horizontal: 'right',
            vertical: 'top',
          }}
          anchorOrigin={{
            horizontal: 'right',
            vertical: 'bottom',
          }}
        >
          <MenuItem
            onClick={triggerCreate}
            sx={{
              py: 1.5,
              borderRadius: 1,
              '&:hover': {
                backgroundColor: 'primary.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <AddIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Створити автомобіль
            </Typography>
          </MenuItem>
          <MenuItem
            onClick={triggerReport}
            sx={{
              py: 1.5,
              borderRadius: 1,
              '&:hover': {
                backgroundColor: 'secondary.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <AssessmentIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Звіт
            </Typography>
          </MenuItem>
          <MenuItem
            onClick={handleOpenSubmenu}
            sx={{
              py: 1.5,
              borderRadius: 1,
              '&:hover': {
                backgroundColor: 'success.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <DownloadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium" sx={{ flexGrow: 1 }}>
              Імпорт/Експорт
            </Typography>
            <ArrowForwardIosIcon sx={{ fontSize: 18, opacity: 0.7 }} />
          </MenuItem>
        </Menu>
      )}

      {/* Меню для сторінки донорів - тільки з дозволом carsDonorsEdit */}
      {pathname === '/donors' && userPermissions?.carsDonorsEdit && (
        <Menu
          id="donors-menu"
          anchorEl={anchorEl}
          open={openMenu}
          onClose={() => {
            handleCloseMenu();
            handleCloseSubmenu();
          }}
          MenuListProps={{
            'aria-labelledby': 'basic-button',
            sx: {
              py: 1,
              px: 1,
              minWidth: 220,
              '& .MuiMenuItem-root': {
                mx: 0.5,
              }
            }
          }}
          transformOrigin={{
            horizontal: 'right',
            vertical: 'top',
          }}
          anchorOrigin={{
            horizontal: 'right',
            vertical: 'bottom',
          }}
        >
          <MenuItem
            onClick={triggerDonorsCreate}
            sx={{
              py: 1.5,
              borderRadius: 1,
              '&:hover': {
                backgroundColor: 'primary.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <AddIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Додати донора
            </Typography>
          </MenuItem>
          <MenuItem
            onClick={handleOpenSubmenu}
            sx={{
              py: 1.5,
              borderRadius: 1,
              '&:hover': {
                backgroundColor: 'success.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <DownloadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium" sx={{ flexGrow: 1 }}>
              Імпорт/Експорт
            </Typography>
            <ArrowForwardIosIcon sx={{ fontSize: 18, opacity: 0.7 }} />
          </MenuItem>
        </Menu>
      )}

      {/* Підменю імпорту/експорту для донорів */}
      {pathname === '/donors' && userPermissions?.carsDonorsEdit && (
        <Menu
          id="donors-import-export-submenu"
          anchorEl={submenuAnchorEl}
          open={openSubmenu}
          onClose={() => {
            handleCloseSubmenu();
            handleCloseMenu();
          }}
          MenuListProps={{
            'aria-labelledby': 'donors-menu',
            sx: {
              py: 1,
              px: 1,
              minWidth: 180,
            }
          }}
          transformOrigin={{
            horizontal: 'right',
            vertical: 'top',
          }}
          anchorOrigin={{
            horizontal: 'left',
            vertical: 'top',
          }}
        >
          <Box sx={{ px: 1.5, py: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', fontWeight: 'bold', letterSpacing: 0.5 }}>
              Експорт даних
            </Typography>
          </Box>
          <MenuItem
            onClick={triggerExportToCSV}
            sx={{
              py: 1.5,
              borderRadius: 1,
              mx: 0.5,
              '&:hover': {
                backgroundColor: 'info.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <DownloadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Завантажити CSV
            </Typography>
          </MenuItem>
          <MenuItem
            onClick={triggerExportToXLSX}
            sx={{
              py: 1.5,
              borderRadius: 1,
              mx: 0.5,
              '&:hover': {
                backgroundColor: 'info.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <DownloadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Завантажити XLSX
            </Typography>
          </MenuItem>
          <Box sx={{ px: 1.5, py: 1, mt: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', fontWeight: 'bold', letterSpacing: 0.5 }}>
              Імпорт даних
            </Typography>
          </Box>
          <MenuItem
            onClick={triggerImport}
            sx={{
              py: 1.5,
              borderRadius: 1,
              mx: 0.5,
              mb: 1,
              '&:hover': {
                backgroundColor: 'warning.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <UploadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Оновити БД з файлу
            </Typography>
          </MenuItem>
        </Menu>
      )}

      {/* Підменю імпорту/експорту */}
      {pathname === '/restored' && userPermissions?.createRestored && (
        <Menu
          id="import-export-submenu"
          anchorEl={submenuAnchorEl}
          open={openSubmenu}
          onClose={() => {
            handleCloseSubmenu(); // Закриваємо підменю
            handleCloseMenu(); // Теж закриваємо основне меню
          }}
          MenuListProps={{
            'aria-labelledby': 'export-import-menu',
            sx: {
              py: 1,
              px: 1,
              minWidth: 180,
            }
          }}
          transformOrigin={{
            horizontal: 'right',
            vertical: 'top',
          }}
          anchorOrigin={{
            horizontal: 'left',
            vertical: 'top',
          }}
        >
          <Box sx={{ px: 1.5, py: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', fontWeight: 'bold', letterSpacing: 0.5 }}>
              Експорт даних
            </Typography>
          </Box>
          <MenuItem 
            onClick={triggerExportToCSV}
            sx={{
              py: 1.5,
              borderRadius: 1,
              mx: 0.5,
              '&:hover': {
                backgroundColor: 'info.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <DownloadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Завантажити CSV
            </Typography>
          </MenuItem>
          <MenuItem 
            onClick={triggerExportToXLSX}
            sx={{
              py: 1.5,
              borderRadius: 1,
              mx: 0.5,
              '&:hover': {
                backgroundColor: 'info.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <DownloadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Завантажити XLSX
            </Typography>
          </MenuItem>
          <Box sx={{ px: 1.5, py: 1, mt: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', fontWeight: 'bold', letterSpacing: 0.5 }}>
              Імпорт даних
            </Typography>
          </Box>
          <MenuItem 
            onClick={triggerImport}
            sx={{
              py: 1.5,
              borderRadius: 1,
              mx: 0.5,
              mb: 1,
              '&:hover': {
                backgroundColor: 'warning.main',
                color: 'white',
                '& .MuiSvgIcon-root': {
                  color: 'white'
                }
              }
            }}
          >
            <UploadIcon sx={{ mr: 1.5, fontSize: 22 }} />
            <Typography variant="body2" fontWeight="medium">
              Оновити БД з файлу
            </Typography>
          </MenuItem>
        </Menu>
      )}

      {/* Діалог інформації про активний імпорт */}
      <Dialog open={showImportWarning} onClose={cancelNavigation}>
        <DialogTitle>Імпорт триває</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Зараз відбувається імпорт і він буде продовжуватися у фоновому режимі навіть після переходу на іншу сторінку.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <MuiButton onClick={cancelNavigation}>Залишитися</MuiButton>
          <MuiButton onClick={confirmNavigation} variant="contained" color="primary">
            Перейти далі
          </MuiButton>
        </DialogActions>
      </Dialog>

      {/* Глобальний індикатор прогресу імпорту */}
      {importProgress && (
        <Box sx={{ 
          position: 'fixed', 
          top: 16, 
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          backgroundColor: 'rgba(255, 255, 255, 0.98)',
          backdropFilter: 'blur(8px)',
          p: 1.5,
          borderRadius: 2,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          minWidth: 300,
          maxWidth: 500
        }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 500 }}>
              {importProgress.section ? `Імпорт ${importProgress.section}...` : 'Імпорт даних...'}
            </Typography>
          </Box>
          <LinearProgress 
            variant="determinate" 
            value={importProgress.total > 0 ? (importProgress.current / importProgress.total) * 100 : 0}
            sx={{ mb: 0.5, height: 6, borderRadius: 3 }}
          />
          <Typography variant="caption" sx={{ textAlign: 'center', color: 'text.secondary', display: 'block' }}>
            {importProgress.current} з {importProgress.total} ({importProgress.total > 0 ? Math.round((importProgress.current / importProgress.total) * 100) : 0}%)
          </Typography>
        </Box>
      )}
    </div>
  );
} 
