'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Card, CardContent, Typography } from '@mui/material';
import {
  Inventory as InventoryIcon,
  ListAlt as ListAltIcon,
  Folder as CategoryIcon,
  FolderOpen as GroupIcon,
  DirectionsCar as CarIcon,
  CalendarToday as CalendarIcon,
  Folder as FolderIcon,
} from '@mui/icons-material';
import { Swiper, SwiperSlide } from 'swiper/react';
import { hasToolAccess, ToolKey, ToolsPermissions } from '@/app/lib/tools-permissions';
import 'swiper/css';

interface NavItem {
  key: ToolKey;
  label: string;
  href: string;
  Icon: React.ElementType;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'partReferences',
    label: 'OE номери запчастин',
    href: '/admin/part-references',
    Icon: InventoryIcon,
  },
  {
    key: 'partNames',
    label: 'Довідник найменувань',
    href: '/admin/part-names',
    Icon: ListAltIcon,
  },
  {
    key: 'groups',
    label: 'Групи',
    href: '/admin/groups',
    Icon: CategoryIcon,
  },
  {
    key: 'subgroups',
    label: 'Підгрупи',
    href: '/admin/subgroups',
    Icon: GroupIcon,
  },
  {
    key: 'partComponents',
    label: 'Запчастини',
    href: '/admin/part-components',
    Icon: ListAltIcon,
  },
  {
    key: 'brandModels',
    label: 'Марки та Моделі',
    href: '/admin/brand-models',
    Icon: CarIcon,
  },
  {
    key: 'years',
    label: 'Роки випуску',
    href: '/admin/years',
    Icon: CalendarIcon,
  },
  {
    key: 'siteSections',
    label: 'Розділи сайту',
    href: '/admin/site-sections',
    Icon: FolderIcon,
  },
];

interface ToolsQuickNavProps {
  /** Якщо передано — використовуємо одразу; інакше завантажуємо з /api/users/verify */
  permissions?: ToolsPermissions | null;
}

/**
 * Верхнє меню швидких переходів між інструментами.
 * Показує лише розділи, доступні за tools / toolsAccess.
 */
export default function ToolsQuickNav({ permissions: permissionsProp }: ToolsQuickNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [permissions, setPermissions] = useState<ToolsPermissions | null | undefined>(
    permissionsProp
  );

  useEffect(() => {
    if (permissionsProp !== undefined) {
      setPermissions(permissionsProp);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });
        if (!response.ok) return;
        const data = await response.json();
        if (!cancelled) {
          setPermissions(data.user?.permissions ?? null);
        }
      } catch {
        // тихо — меню просто не покаже зайвих пунктів
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [permissionsProp]);

  const visibleItems = NAV_ITEMS.filter((item) => hasToolAccess(permissions, item.key));

  // Поки права не відомі або доступний лише поточний розділ — ховаємо меню
  if (permissions === undefined || visibleItems.length <= 1) {
    return null;
  }

  return (
    <Swiper modules={[]} spaceBetween={8} slidesPerView="auto" style={{ width: '100%' }}>
      {visibleItems.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
        const Icon = item.Icon;
        return (
          <SwiperSlide key={item.key} style={{ width: 'auto' }}>
            <Card
              sx={{
                cursor: 'pointer',
                width: '140px',
                height: '64px',
                backgroundColor: isActive ? 'primary.main' : undefined,
                color: isActive ? 'white' : undefined,
                '&:hover': {
                  boxShadow: 1,
                  backgroundColor: isActive ? 'primary.dark' : 'action.hover',
                },
                transition: 'all 0.2s ease-in-out',
              }}
              onClick={() => {
                if (!isActive) router.push(item.href);
              }}
            >
              <CardContent
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  py: 0.5,
                  px: 1,
                  height: '100%',
                }}
              >
                <Icon
                  sx={{
                    fontSize: 20,
                    mb: 0.25,
                    color: isActive ? 'white' : 'primary.main',
                  }}
                />
                <Typography
                  variant="caption"
                  align="center"
                  fontWeight={500}
                  sx={{
                    fontSize: '0.7rem',
                    lineHeight: 1.2,
                    color: isActive ? 'white' : 'text.primary',
                  }}
                >
                  {item.label}
                </Typography>
              </CardContent>
            </Card>
          </SwiperSlide>
        );
      })}
    </Swiper>
  );
}
