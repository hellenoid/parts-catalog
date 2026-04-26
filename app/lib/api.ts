// Утиліти для API запитів

export interface User {
  _id: string;
  name: string;
  phone: string;
  email?: string;
}

export const fetchUsers = async (): Promise<User[]> => {
  try {
    const response = await fetch('/api/users', {
      credentials: 'include',
    });
    if (response.ok) {
      const data = await response.json();
      return data.users || [];
    }
    return [];
  } catch (error) {
    console.error('Error fetching users:', error);
    return [];
  }
};

export const showNotification = (message: string, severity: 'success' | 'error' | 'info' | 'warning' = 'info') => {
  console.log(`[${severity.toUpperCase()}] ${message}`);
  if (severity === 'error') {
    alert(`Помилка: ${message}`);
  }
};
