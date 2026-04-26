import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  CircularProgress,
  Chip,
  IconButton
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import Autocomplete from '@mui/material/Autocomplete';
import { fetchUsers } from '../lib/api';

interface User {
  _id: string;
  name: string;
  phone: string;
  email?: string;
}

interface UserSelectionDialogProps {
  open: boolean;
  onClose: () => void;
  onUsersSelected: (users: any[]) => void;
  title?: string;
  excludeUserIds?: string[];
  multiple?: boolean;
  loading?: boolean;
  // Кастомізація відображення користувачів
  getOptionLabel?: (option: any) => string;
  renderOption?: (props: any, option: any, state: any) => React.ReactNode;
  // Кастомні поля для пошуку
  searchFields?: string[];
  // Кнопка замість іконки
  buttonText?: string;
  buttonIcon?: React.ReactNode;
  onButtonClick?: () => void;
}

const UserSelectionDialog: React.FC<UserSelectionDialogProps> = ({
  open,
  onClose,
  onUsersSelected,
  title = "Додати користувачів",
  excludeUserIds = [],
  multiple = true,
  loading: externalLoading = false,
  getOptionLabel,
  renderOption,
  searchFields = ['name', 'phone', 'email'],
  buttonText,
  buttonIcon,
  onButtonClick
}) => {
  const [users, setUsers] = useState<any[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Завантаження користувачів
  useEffect(() => {
    if (open) {
      loadUsers();
    }
  }, [open, excludeUserIds]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const allUsers = await fetchUsers();
      
      // Фільтруємо користувачів, яких потрібно виключити
      const filteredUsers = allUsers.filter(user => 
        !excludeUserIds.includes(user._id)
      );
      
      // Сортуємо користувачів за алфавітом за іменем
      const sortedUsers = filteredUsers.sort((a, b) => 
        a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' })
      );
      
      setUsers(sortedUsers);
    } catch (error) {
      console.error('Error loading users:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = () => {
    onUsersSelected(selectedUsers);
    setSelectedUsers([]);
    setSearchTerm('');
    onClose();
  };

  const handleCancel = () => {
    setSelectedUsers([]);
    setSearchTerm('');
    onClose();
  };

  // Всі користувачі вже відфільтровані та відсортовані
  const filteredUsers = users;

  return (
    <Dialog 
      open={open} 
      onClose={(event, reason) => {
        // Не закриваємо при кліку поза діалогом
        if (reason === 'backdropClick') {
          return;
        }
        handleCancel();
      }}
      maxWidth="sm" 
      fullWidth
    >
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {title}
        <IconButton
          onClick={handleCancel}
          size="small"
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Box sx={{ pt: 2 }}>
            <Autocomplete
              multiple={multiple}
              options={filteredUsers}
              getOptionLabel={getOptionLabel || ((option) => `${option.name} (${option.phone})`)}
              value={selectedUsers}
              onChange={(_, newValue) => setSelectedUsers(newValue)}
              renderOption={renderOption}
              limitTags={-1} // Показувати всі теги, не обмежувати
              disableListWrap={false}
              openOnFocus={false}
              includeInputInList={false}
              filterSelectedOptions={true} // Відфільтровувати вже вибрані опції
              forcePopupIcon={true} // Примусово показувати іконку випадаючого списку
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={multiple ? "Виберіть користувачів" : "Виберіть користувача"}
                  placeholder={multiple ? "Оберіть користувачів зі списку..." : "Оберіть користувача зі списку..."}
                />
              )}
              renderTags={(tagValue, getTagProps) =>
                tagValue.map((option, index) => (
                  <Chip
                    label={getOptionLabel ? getOptionLabel(option) : `${option.name} (${option.phone})`}
                    {...getTagProps({ index })}
                    key={option._id}
                  />
                ))
              }
              ListboxProps={{
                style: { maxHeight: 400 } // Збільшуємо висоту списку
              }}
              noOptionsText={
                users.length === 0 
                  ? "Немає доступних користувачів" 
                  : "Користувачів не знайдено"
              }
            />
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button 
          onClick={handleConfirm} 
          variant="contained"
          disabled={selectedUsers.length === 0 || externalLoading}
        >
          {externalLoading ? 'Збереження...' : 'Додати'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default UserSelectionDialog;
