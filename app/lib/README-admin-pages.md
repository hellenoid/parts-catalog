# Універсальні компоненти для адмін-сторінок

Цей набір компонентів забезпечує уніфікований вигляд та поведінку для всіх адмін-сторінок з таблицями.

## Основні файли

- `admin-page-config.ts` - Конфігурація та утиліти
- `AdminTablePage.tsx` - Основний компонент сторінки з таблицею
- `AdminSearchForm.tsx` - Компонент пошуку та фільтрації

## Особливості

### ✅ Висота сторінки
- Сторінка займає повний екран (`100vh`)
- Немає прокрутки сторінки, тільки таблиці
- Адаптивний дизайн для мобільних пристроїв

### ✅ Пагінація та підвантаження
- Автоматичне підвантаження при прокрутці
- Налаштовуваний поріг завантаження
- Індикатори завантаження

### ✅ Пошук та фільтрація
- Приховується на мобільних пристроях
- Розгортання пошуку кнопкою
- Підтримка категорій та груп

### ✅ Дозволи
- Автоматична перевірка дозволу "Інструменти"
- Перенаправлення на сторінку входу при відсутності доступу

## Використання

### 1. Базовий приклад

```tsx
import AdminTablePage from '../../components/AdminTablePage';
import AdminSearchForm from '../../components/AdminSearchForm';
import { usePagination, useSearch } from '../../lib/admin-page-config';

const MyAdminPage = () => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const pagination = usePagination();
  const search = useSearch();

  const tableHeaders = ['Назва', 'Опис', 'Дії'];
  
  const renderTableRow = (item, index) => (
    <TableRow key={`${item._id}-${index}`}>
      <TableCell>{item.name}</TableCell>
      <TableCell>{item.description}</TableCell>
      <TableCell>Дії</TableCell>
    </TableRow>
  );

  return (
    <AdminTablePage
      title="Моя адмін-сторінка"
      tableHeaders={tableHeaders}
      data={data}
      loading={loading}
      renderTableRow={renderTableRow}
    />
  );
};
```

### 2. З пошуком та фільтрацією

```tsx
const searchComponent = (
  <AdminSearchForm
    searchTerm={search.searchState.searchTerm}
    onSearchChange={(value) => search.updateSearch('searchTerm', value)}
    onRefresh={() => fetchData(1, true)}
    categories={categories}
    groups={groups}
    selectedCategory={search.searchState.selectedCategory}
    selectedGroup={search.searchState.selectedGroup}
    onCategoryChange={(value) => search.updateSearch('selectedCategory', value)}
    onGroupChange={(value) => search.updateSearch('selectedGroup', value)}
    loading={loading}
  />
);

return (
  <AdminTablePage
    title="Сторінка з пошуком"
    searchComponent={searchComponent}
    // ... інші пропси
  />
);
```

### 3. З кнопками дій

```tsx
const actionButtons = (
  <Box sx={{ display: 'flex', gap: 1 }}>
    <Button variant="contained" startIcon={<AddIcon />}>
      Додати
    </Button>
    <Button variant="outlined" startIcon={<ImportIcon />}>
      Імпорт
    </Button>
  </Box>
);

return (
  <AdminTablePage
    title="Сторінка з діями"
    actionButtons={actionButtons}
    // ... інші пропси
  />
);
```

## Конфігурація

### Стилі сторінки

Всі стилі налаштовані в `ADMIN_PAGE_CONFIG`:

```tsx
export const ADMIN_PAGE_CONFIG = {
  pageHeight: '100vh',
  containerStyles: { /* стилі контейнера */ },
  tableContainerStyles: { /* стилі таблиці */ },
  searchStyles: { /* стилі пошуку */ },
  // ... інші стилі
};
```

### Пагінація

```tsx
export const ADMIN_PAGE_CONFIG = {
  pagination: {
    defaultLimit: 20,
    loadMoreThreshold: 100 // px від кінця
  }
};
```

## Хуки

### usePagination

```tsx
const pagination = usePagination();

// Доступні властивості:
pagination.page          // поточна сторінка
pagination.hasMore       // чи є ще дані
pagination.isLoadingMore // чи завантажується
pagination.totalCount    // загальна кількість
pagination.loadMore()    // завантажити більше
pagination.resetPagination() // скинути
```

### useSearch

```tsx
const search = useSearch({ searchTerm: '', selectedCategory: '' });

// Доступні властивості:
search.searchState        // стан пошуку
search.isSearchExpanded   // чи розгорнутий пошук
search.updateSearch()     // оновити поле
search.resetSearch()      // скинути пошук
search.toggleSearchExpansion() // перемкнути розгортання
```

## Утиліти

### ADMIN_PAGE_UTILS

```tsx
// Створення унікального ключа
ADMIN_PAGE_UTILS.createTableRowKey(id, index)

// Обробка помилок API
ADMIN_PAGE_UTILS.handleApiError(error, setSnackbar)

// Форматування дати
ADMIN_PAGE_UTILS.formatDate(date)

// Валідація полів
ADMIN_PAGE_UTILS.validateRequiredFields(fields, requiredFields)
```

## Міграція існуючих сторінок

### 1. Замінити основний контейнер

**Було:**
```tsx
<Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
  <AppBar>...</AppBar>
  <Container>...</Container>
</Box>
```

**Стало:**
```tsx
<AdminTablePage title="Назва сторінки">
  {/* додатковий контент */}
</AdminTablePage>
```

### 2. Замінити пошук

**Було:**
```tsx
<Card>
  <CardContent>
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <TextField label="Пошук" />
      </Grid>
      {/* інші поля */}
    </Grid>
  </CardContent>
</Card>
```

**Стало:**
```tsx
<AdminSearchForm
  searchTerm={searchTerm}
  onSearchChange={setSearchTerm}
  // ... інші пропси
/>
```

### 3. Замінити таблицю

**Було:**
```tsx
<TableContainer sx={{ maxHeight: 'calc(100vh - 300px)' }}>
  <Table stickyHeader>
    {/* заголовки та дані */}
  </Table>
</TableContainer>
```

**Стало:**
```tsx
// Передати як пропси в AdminTablePage
tableHeaders={['Назва', 'Опис', 'Дії']}
data={data}
renderTableRow={renderTableRow}
```

## Переваги

1. **Уніфікований вигляд** - всі сторінки виглядають однаково
2. **Адаптивність** - автоматично працює на мобільних
3. **Продуктивність** - оптимізована пагінація та прокрутка
4. **Зручність** - менше коду, більше функціональності
5. **Підтримка** - централізована конфігурація

## Приклад повної міграції

Дивіться `app/admin/part-names/page-example.tsx` для повного прикладу міграції існуючої сторінки.
