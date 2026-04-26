'use client';

import React from 'react';
import ContextMenu from './ContextMenu';
import { MenuAction } from './ContextMenu';
import { 
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ShoppingCart as ShoppingCartIcon,
  Star as StarIcon,
  Share as ShareIcon
} from '@mui/icons-material';

interface CatalogContextMenuProps {
  item: {
    _id: string;
    name: string;
    inStock: boolean;
    isFavorite: boolean;
  };
  onView: (item: any) => void;
  onEdit: (item: any) => void;
  onDelete: (id: string) => void;
  onAddToCart: (item: any) => void;
  onToggleFavorite: (item: any) => void;
  onShare: (item: any) => void;
  loading?: {
    deleting?: string;
    addingToCart?: string;
    togglingFavorite?: string;
  };
}

const CatalogContextMenu: React.FC<CatalogContextMenuProps> = ({
  item,
  onView,
  onEdit,
  onDelete,
  onAddToCart,
  onToggleFavorite,
  onShare,
  loading = {}
}) => {
  const actions: MenuAction[] = [
    {
      id: 'view',
      label: 'Переглянути',
      icon: <VisibilityIcon />,
      onClick: () => onView(item),
      color: 'primary' as const
    },
    {
      id: 'edit',
      label: 'Редагувати',
      icon: <EditIcon />,
      onClick: () => onEdit(item),
      color: 'info' as const
    },
    {
      id: 'add-to-cart',
      label: loading.addingToCart === item._id ? 'Додаю...' : 'Додати в кошик',
      icon: loading.addingToCart === item._id ? null : <ShoppingCartIcon />,
      onClick: () => onAddToCart(item),
      loading: loading.addingToCart === item._id,
      disabled: loading.addingToCart === item._id || !item.inStock,
      color: 'success' as const
    },
    {
      id: 'favorite',
      label: item.isFavorite ? 'Видалити з улюблених' : 'Додати в улюблені',
      icon: <StarIcon />,
      onClick: () => onToggleFavorite(item),
      loading: loading.togglingFavorite === item._id,
      disabled: loading.togglingFavorite === item._id,
      color: item.isFavorite ? 'warning' : 'secondary' as const
    },
    {
      id: 'share',
      label: 'Поділитися',
      icon: <ShareIcon />,
      onClick: () => onShare(item),
      color: 'secondary' as const,
      divider: true
    },
    {
      id: 'delete',
      label: loading.deleting === item._id ? 'Видалення...' : 'Видалити',
      icon: loading.deleting === item._id ? null : <DeleteIcon />,
      onClick: () => onDelete(item._id),
      loading: loading.deleting === item._id,
      disabled: loading.deleting === item._id,
      color: 'error' as const,
      danger: true
    }
  ];

  return (
    <ContextMenu
      actions={actions}
      menuId={`catalog-menu-${item._id}`}
      tooltip="Дії з товаром"
      buttonSize="small"
    />
  );
};

export default CatalogContextMenu;
