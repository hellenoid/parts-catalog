'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  AppBar, 
  Toolbar, 
  IconButton, 
  Typography, 
  Drawer, 
  List, 
  ListItem, 
  ListItemButton, 
  ListItemIcon, 
  ListItemText,
  Box, 
  Divider
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import BuildIcon from '@mui/icons-material/Build';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';

const mainNavItems = [
  { text: 'Запчастини', href: '/catalog', icon: <BuildIcon /> },
  { text: 'Автомобілі', href: '/cars', icon: <DirectionsCarIcon /> },
];

const adminNavItem = { text: 'Адмін-панель', href: '/admin', icon: <AdminPanelSettingsIcon /> };

const allNavItems = [...mainNavItems, adminNavItem];

export default function Navigation({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  const currentPage = allNavItems.find((item) => item.href === pathname);
  const pageTitle = currentPage ? currentPage.text : 'Каталог';

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const drawer = (
    <Box onClick={handleDrawerToggle} sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box>
        <Typography variant="h6" sx={{ my: 2, textAlign: 'center' }}>
          Меню
        </Typography>
        <List>
          {mainNavItems.map((item) => (
            <ListItem key={item.text} disablePadding>
              <Link href={item.href} passHref style={{ textDecoration: 'none', color: 'inherit', width: '100%' }}>
                <ListItemButton selected={pathname === item.href}>
                  <ListItemIcon>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.text} />
                </ListItemButton>
              </Link>
            </ListItem>
          ))}
        </List>
      </Box>
      <Box sx={{ marginTop: 'auto' }}>
        <Divider />
        <List>
            <ListItem key={adminNavItem.text} disablePadding>
              <Link href={adminNavItem.href} passHref style={{ textDecoration: 'none', color: 'inherit', width: '100%' }}>
                <ListItemButton selected={pathname === adminNavItem.href}>
                  <ListItemIcon>{adminNavItem.icon}</ListItemIcon>
                  <ListItemText primary={adminNavItem.text} />
                </ListItemButton>
              </Link>
            </ListItem>
        </List>
      </Box>
    </Box>
  );

  return (
    <>
      <AppBar position="fixed">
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
        </Toolbar>
      </AppBar>
      <Toolbar />
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        ModalProps={{
          keepMounted: true, // Better open performance on mobile.
        }}
        sx={{
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: 240 },
        }}
      >
        {drawer}
      </Drawer>
      <main>
        {children}
      </main>
    </>
  );
} 