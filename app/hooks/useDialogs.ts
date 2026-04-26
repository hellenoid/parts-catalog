'use client';

import { useState } from 'react';

export const useDialogs = () => {
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'warning' as 'warning' | 'info' | 'error',
    loading: false
  });
  
  const [alertDialog, setAlertDialog] = useState({
    open: false,
    title: '',
    message: '',
    type: 'info' as 'info' | 'warning' | 'error' | 'success'
  });

  const showConfirm = (options: {
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
    type?: 'warning' | 'info' | 'error';
  }) => {
    setConfirmDialog({
      open: true,
      title: options.title,
      message: options.message,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        try {
          await options.onConfirm();
        } finally {
          setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
        }
      },
      type: options.type || 'warning',
      loading: false
    });
  };

  const showAlert = (options: {
    title: string;
    message: string;
    type?: 'info' | 'warning' | 'error' | 'success';
  }) => {
    setAlertDialog({
      open: true,
      title: options.title,
      message: options.message,
      type: options.type || 'info'
    });
  };

  const closeConfirm = () => {
    setConfirmDialog(prev => ({ ...prev, open: false }));
  };

  const closeAlert = () => {
    setAlertDialog(prev => ({ ...prev, open: false }));
  };

  return {
    confirmDialog,
    alertDialog,
    showConfirm,
    showAlert,
    closeConfirm,
    closeAlert
  };
};
