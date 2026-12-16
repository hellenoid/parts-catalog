import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { getRolesFromPayload, isSuperadminRole } from './lib/user-roles';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Публічні маршрути, які не потребують автентифікації
const publicRoutes = ['/login', '/api', '/_next', '/favicon.ico'];

// Сторінки інструментів (не вимагають permissions.admin)
const TOOL_ROUTES: { path: string; tool: string }[] = [
  { path: '/admin/part-references', tool: 'partReferences' },
  { path: '/admin/part-names', tool: 'partNames' },
  { path: '/admin/currency-rates', tool: 'currencyRates' },
  { path: '/admin/avtopro-links', tool: 'avtoproLinks' },
  { path: '/admin/condition-assessments', tool: 'conditionAssessments' },
  { path: '/admin/translations', tool: 'translations' },
  { path: '/admin/groups', tool: 'groups' },
  { path: '/admin/subgroups', tool: 'subgroups' },
  { path: '/admin/brand-models', tool: 'brandModels' },
  { path: '/admin/years', tool: 'years' },
  { path: '/admin/site-sections', tool: 'siteSections' },
  { path: '/admin/export-config', tool: 'exportConfig' },
  { path: '/admin/xml-export-config', tool: 'xmlExportConfig' },
  { path: '/admin/marketplace-templates', tool: 'marketplaceTemplates' },
  { path: '/settings/payroll', tool: 'payroll' },
  { path: '/settings/advertising-expenses', tool: 'advertisingExpenses' },
  { path: '/auctions', tool: 'auctions' },
];

// Мапінг звичайних маршрутів до дозволів
// /settings — хаб «Інструменти» (дозвіл tools, НЕ settings)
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
  '/settings': 'tools',
  '/user': 'profile',
};

function canViewShipments(permissions: any): boolean {
  return !!(permissions?.shipmentsView || permissions?.shipmentsEdit || permissions?.shipments);
}

function canViewSales(permissions: any): boolean {
  return !!(permissions?.salesView || permissions?.salesEdit || permissions?.sales);
}

function canAccessTools(permissions: any): boolean {
  if (!permissions?.tools) return false;
  const access = permissions.toolsAccess;
  if (access === null || access === undefined) return true;
  if (typeof access === 'object' && Object.keys(access).length === 0) return true;
  return Object.values(access).some((v) => v === true);
}

function hasToolAccess(permissions: any, tool: string): boolean {
  if (!permissions?.tools) return false;
  const access = permissions.toolsAccess;
  if (access === null || access === undefined) return true;
  if (typeof access === 'object' && Object.keys(access).length === 0) return true;
  return access[tool] === true;
}

function findToolRoute(pathname: string): { path: string; tool: string } | null {
  // Довші шляхи першими (payroll під /settings)
  const sorted = [...TOOL_ROUTES].sort((a, b) => b.path.length - a.path.length);
  return sorted.find((r) => pathname === r.path || pathname.startsWith(r.path + '/')) ?? null;
}

function getFirstAvailableRoute(permissions: any): string {
  const routeOrder = [
    { path: '/catalog', permission: 'catalog' },
    { path: '/donors', permission: 'carsDonors' },
    { path: '/restored', permission: 'carsRestored' },
    { path: '/incoming', permission: 'incoming' },
    { path: '/shipments', permission: 'shipmentsView' },
    { path: '/sales', permission: 'salesView' },
    { path: '/admin', permission: 'admin' },
    { path: '/settings', permission: 'tools' },
    { path: '/telegram', permission: 'telegram' },
    { path: '/profile', permission: 'profile' },
  ];

  for (const route of routeOrder) {
    if (route.permission === 'shipmentsView') {
      if (canViewShipments(permissions)) return route.path;
    } else if (route.permission === 'salesView') {
      if (canViewSales(permissions)) return route.path;
    } else if (route.permission === 'tools') {
      if (canAccessTools(permissions)) return route.path;
    } else if (permissions?.[route.permission]) {
      return route.path;
    }
  }

  return '/profile';
}

const adminForbiddenRoutes = ['/profile'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isPublicRoute = publicRoutes.some((route) => pathname.startsWith(route));
  if (isPublicRoute) {
    return NextResponse.next();
  }

  const token = req.cookies.get('token')?.value;

  if (!token) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('returnUrl', pathname + (req.nextUrl.search || ''));
    return NextResponse.redirect(loginUrl);
  }

  try {
    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);

    const userPermissions = payload.permissions as any;
    const userRoles = getRolesFromPayload(payload);

    if (
      userPermissions?.admin &&
      !isSuperadminRole(userRoles) &&
      adminForbiddenRoutes.includes(pathname)
    ) {
      const adminUrl = req.nextUrl.clone();
      adminUrl.pathname = '/admin';
      return NextResponse.redirect(adminUrl);
    }

    // 1) Сторінки інструментів — достатньо tools + toolsAccess[tool]
    const toolRoute = findToolRoute(pathname);
    if (toolRoute) {
      if (!hasToolAccess(userPermissions, toolRoute.tool)) {
        const redirectUrl = req.nextUrl.clone();
        redirectUrl.pathname = canAccessTools(userPermissions)
          ? '/settings'
          : getFirstAvailableRoute(userPermissions);
        return NextResponse.redirect(redirectUrl);
      }
      return NextResponse.next();
    }

    // 2) Звичайні маршрути
    let requiredPermission = routePermissions[pathname];

    if (!requiredPermission) {
      // Префікси: довші спочатку, щоб /settings не перебивав інші
      const routes = Object.entries(routePermissions).sort((a, b) => b[0].length - a[0].length);
      for (const [route, permission] of routes) {
        if (pathname === route || pathname.startsWith(route + '/')) {
          requiredPermission = permission;
          break;
        }
      }
    }

    if (requiredPermission && payload.permissions) {
      let hasAccess = true;

      if (requiredPermission === 'shipmentsView') {
        hasAccess = canViewShipments(userPermissions);
      } else if (requiredPermission === 'salesView') {
        hasAccess = canViewSales(userPermissions);
      } else if (requiredPermission === 'tools') {
        hasAccess = canAccessTools(userPermissions);
      } else {
        hasAccess = !!userPermissions[requiredPermission];
      }

      if (!hasAccess) {
        const redirectUrl = req.nextUrl.clone();
        redirectUrl.pathname = getFirstAvailableRoute(userPermissions);
        return NextResponse.redirect(redirectUrl);
      }
    }

    return NextResponse.next();
  } catch {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('returnUrl', pathname + (req.nextUrl.search || ''));
    return NextResponse.redirect(loginUrl);
  }
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|login).*)'],
};
