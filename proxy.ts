import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Публічні маршрути, які не потребують автентифікації
const publicRoutes = ['/login', '/api', '/_next', '/favicon.ico'];

// Мапінг маршрутів до дозволів
const routePermissions: { [key: string]: string } = {
  '/catalog': 'catalog',
  '/donors': 'carsDonors',
  '/restored': 'carsRestored',
  '/incoming': 'incoming',
  '/shipments': 'shipmentsView',
  '/sales': 'salesView',
  '/admin': 'admin',
  '/profile': 'profile',
  '/telegram': 'telegram',
  '/settings': 'settings',
  '/user': 'profile',
};

// Функція для знаходження першої доступної сторінки на основі дозволів
function getFirstAvailableRoute(permissions: any): string {
  // Пріоритетний порядок маршрутів
  const routeOrder = [
    { path: '/catalog', permission: 'catalog' },
    { path: '/donors', permission: 'carsDonors' },
    { path: '/restored', permission: 'carsRestored' },
    { path: '/incoming', permission: 'incoming' },
    { path: '/shipments', permission: 'shipmentsView' },
    { path: '/sales', permission: 'salesView' },
    { path: '/admin', permission: 'admin' },
    { path: '/settings', permission: 'settings' },
    { path: '/telegram', permission: 'telegram' },
    { path: '/profile', permission: 'profile' },
  ];

  for (const route of routeOrder) {
    if (permissions?.[route.permission]) {
      return route.path;
    }
  }

  // Якщо немає жодного дозволу, повертаємо профіль (завжди доступний)
  return '/profile';
}

// Маршрути, які заборонені для адмінів
const adminForbiddenRoutes = ['/profile'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  
  // Перевіряємо, чи це публічний маршрут
  const isPublicRoute = publicRoutes.some(route => pathname.startsWith(route));
  
  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Захищаємо всі інші маршрути
  const token = req.cookies.get('token')?.value;

  if (!token) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    // Зберігаємо поточний URL для повернення після входу
    loginUrl.searchParams.set('returnUrl', pathname + (req.nextUrl.search || ''));
    return NextResponse.redirect(loginUrl);
  }

  try {
    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    
    // Використовуємо дозволи з токена
    // Токен оновлюється при логіні через /api/users/login
    // Якщо дозволи змінилися, потрібно вийти і увійти знову
    const userPermissions = payload.permissions as any;
    const userRole = payload.role as string;
    
    // Перевіряємо, чи адмін намагається зайти на заборонені маршрути
    // Супер-адміністратор має доступ до профілю
    if (userPermissions?.admin && userRole !== 'superadmin' && adminForbiddenRoutes.includes(pathname)) {
      // Адміни не можуть заходити на профіль - перенаправляємо на адмін-панель
      const adminUrl = req.nextUrl.clone();
      adminUrl.pathname = '/admin';
      return NextResponse.redirect(adminUrl);
    }
    
    // Перевіряємо дозволи для конкретного маршруту
    // Спочатку перевіряємо точний збіг, потім перевіряємо префікси
    let requiredPermission = routePermissions[pathname];
    
    // Якщо точного збігу немає, перевіряємо префікси (для вкладених маршрутів)
    if (!requiredPermission) {
      for (const [route, permission] of Object.entries(routePermissions)) {
        if (pathname.startsWith(route)) {
          requiredPermission = permission;
          break;
        }
      }
    }
    
    if (requiredPermission && payload.permissions) {
      // Спеціальна обробка для shipments - перевіряємо shipmentsView або shipments
      if (requiredPermission === 'shipmentsView') {
        if (!userPermissions.shipmentsView && !userPermissions.shipments) {
          const availableRoute = getFirstAvailableRoute(userPermissions);
          const redirectUrl = req.nextUrl.clone();
          redirectUrl.pathname = availableRoute;
          return NextResponse.redirect(redirectUrl);
        }
      } else if (requiredPermission === 'salesView') {
        // Спеціальна обробка для sales - перевіряємо salesView або sales
        if (!userPermissions.salesView && !userPermissions.sales) {
          const availableRoute = getFirstAvailableRoute(userPermissions);
          const redirectUrl = req.nextUrl.clone();
          redirectUrl.pathname = availableRoute;
          return NextResponse.redirect(redirectUrl);
        }
      } else if (!userPermissions[requiredPermission]) {
        // Якщо у користувача немає дозволу, знаходимо першу доступну сторінку
        const availableRoute = getFirstAvailableRoute(userPermissions);
        const redirectUrl = req.nextUrl.clone();
        redirectUrl.pathname = availableRoute;
        return NextResponse.redirect(redirectUrl);
      }
    }
    
    return NextResponse.next();
  } catch (e) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    // Зберігаємо поточний URL для повернення після входу
    loginUrl.searchParams.set('returnUrl', pathname + (req.nextUrl.search || ''));
    return NextResponse.redirect(loginUrl);
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - login (login page)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|login).*)',
  ],
};
