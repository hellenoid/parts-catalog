'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const router = useRouter();

  useEffect(() => {
    const checkAuth = async (retryCount = 0) => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });

        if (response.ok) {
          const data = await response.json();
          setIsAuthenticated(true);
          setUser(data.user);
          setIsLoading(false);
        } else {
          // Якщо перша спроба не вдалася і це може бути через затримку cookie, спробуємо ще раз
          if (retryCount < 5 && window.location.pathname !== '/login') {
            const delay = Math.min(200 * Math.pow(2, retryCount), 2000);
            await new Promise(resolve => setTimeout(resolve, delay));
            return checkAuth(retryCount + 1);
          }
          setIsAuthenticated(false);
          setUser(null);
          setIsLoading(false);
          // Якщо користувач не авторизований і не на сторінці входу, перенаправляємо
          if (window.location.pathname !== '/login') {
            const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
            router.push(`/login?returnUrl=${returnUrl}`);
          }
        }
      } catch (error) {
        // Якщо перша спроба не вдалася і це може бути через затримку cookie, спробуємо ще раз
        if (retryCount < 5 && window.location.pathname !== '/login') {
          const delay = Math.min(200 * Math.pow(2, retryCount), 2000);
          await new Promise(resolve => setTimeout(resolve, delay));
          return checkAuth(retryCount + 1);
        }
        setIsAuthenticated(false);
        setUser(null);
        setIsLoading(false);
        if (window.location.pathname !== '/login') {
          const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
          router.push(`/login?returnUrl=${returnUrl}`);
        }
      }
    };

    checkAuth();
  }, [router]);

  const hasPermission = (permission: string): boolean => {
    return user?.permissions?.[permission] === true;
  };

  return { isAuthenticated, isLoading, user, hasPermission };
}
