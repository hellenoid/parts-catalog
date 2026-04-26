'use client';

import React from 'react';
import ContextMenu from './ContextMenu';
import { MenuAction } from './ContextMenu';
import { 
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Lock as LockIcon,
  Mail as MailIcon,
  Phone as PhoneIcon,
  Block as BlockIcon,
  CheckCircle as CheckCircleIcon
} from '@mui/icons-material';

interface UserContextMenuProps {
  user: {
    _id: string;
    name: string;
    email: string;
    phone: string;
    isActive: boolean;
    role: string;
  };
  onView: (user: any) => void;
  onEdit: (user: any) => void;
  onDelete: (id: string) => void;
  onToggleStatus: (user: any) => void;
  onResetPassword: (user: any) => void;
  onSendEmail: (user: any) => void;
  onCall: (user: any) => void;
  loading?: {
    deleting?: string;
    togglingStatus?: string;
    sendingEmail?: string;
  };
}

const UserContextMenu: React.FC<UserContextMenuProps> = ({
  user,
  onView,
  onEdit,
  onDelete,
  onToggleStatus,
  onResetPassword,
  onSendEmail,
  onCall,
  loading = {}
}) => {
  const actions: MenuAction[] = [
    {
      id: 'view',
      label: 'Переглянути профіль',
      icon: <VisibilityIcon />,
      onClick: () => onView(user),
      color: 'primary' as const
    },
    {
      id: 'edit',
      label: 'Редагувати',
      icon: <EditIcon />,
      onClick: () => onEdit(user),
      color: 'info' as const
    },
    {
      id: 'toggle-status',
      label: user.isActive ? 'Деактивувати' : 'Активувати',
      icon: user.isActive ? <BlockIcon /> : <CheckCircleIcon />,
      onClick: () => onToggleStatus(user),
      loading: loading.togglingStatus === user._id,
      disabled: loading.togglingStatus === user._id,
      color: user.isActive ? 'warning' as const : 'success' as const
    },
    {
      id: 'reset-password',
      label: 'Скинути пароль',
      icon: <LockIcon />,
      onClick: () => onResetPassword(user),
      color: 'secondary' as const,
      divider: true
    },
    {
      id: 'send-email',
      label: loading.sendingEmail === user._id ? 'Надсилання...' : 'Надіслати email',
      icon: loading.sendingEmail === user._id ? null : <MailIcon />,
      onClick: () => onSendEmail(user),
      loading: loading.sendingEmail === user._id,
      disabled: loading.sendingEmail === user._id || !user.email,
      color: 'secondary' as const
    },
    {
      id: 'call',
      label: 'Подзвонити',
      icon: <PhoneIcon />,
      onClick: () => onCall(user),
      disabled: !user.phone,
      color: 'success' as const
    },
    {
      id: 'delete',
      label: loading.deleting === user._id ? 'Видалення...' : 'Видалити',
      icon: loading.deleting === user._id ? null : <DeleteIcon />,
      onClick: () => onDelete(user._id),
      loading: loading.deleting === user._id,
      disabled: loading.deleting === user._id,
      color: 'error' as const,
      danger: true,
      divider: true
    }
  ];

  return (
    <ContextMenu
      actions={actions}
      menuId={`user-menu-${user._id}`}
      tooltip="Дії з користувачем"
      buttonSize="small"
    />
  );
};

export default UserContextMenu;
