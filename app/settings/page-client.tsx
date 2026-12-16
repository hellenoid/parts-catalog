'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Box,
  Container,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Chip,
  Tabs,
  Tab,
  useMediaQuery,
  useTheme
} from '@mui/material';
import {
  Inventory as InventoryIcon,
  ListAlt as ListAltIcon,
  Folder as CategoryIcon,
  FolderOpen as GroupIcon,
  DirectionsCar as CarIcon,
  CalendarToday as CalendarIcon,
  Link as LinkIcon,
  Web as WebIcon,
  FileDownload as FileDownloadIcon,
  AccountBalance as AccountBalanceIcon,
  CurrencyExchange as CurrencyExchangeIcon,
  MonetizationOn as MonetizationOnIcon,
  Code as CodeIcon,
  Translate as TranslateIcon,
  FactCheck as FactCheckIcon
} from '@mui/icons-material';
import { Buttons } from '../components/buttons';
import VersionFooter from '../components/VersionFooter';
import ErrorBoundary from '../components/ErrorBoundary';
import { TOOL_CATEGORIES, hasToolAccess, getAccessibleToolKeys } from '../lib/tools-permissions';

const ToolsPage = () => {
  // Ініціалізуємо дату на клієнті
  useEffect(() => {
    setCurrentDate(new Date().toLocaleDateString('uk-UA'));
  }, []);

  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [versionInfo, setVersionInfo] = useState<any>(null);
  const [nextjsVersion, setNextjsVersion] = useState<string>('');
  const [activeTab, setActiveTab] = useState(0);
  const [currentDate, setCurrentDate] = useState<string>('');
  const router = useRouter();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });

  useEffect(() => {
    const fetchVersionInfo = async () => {
      try {
        const response = await fetch('/api/version');
        if (!response.ok) throw new Error('Failed to fetch version info');
        const data = await response.json();
        setVersionInfo(data);
      } catch (err) {
        console.error('Error fetching version info:', err);
        // Не блокуємо сторінку при помилці завантаження версії
      }
    };

    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });

        if (response.status === 401) {
          const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
          router.replace(`/login?returnUrl=${returnUrl}`);
          return;
        }

        if (!response.ok) throw new Error('Failed to verify user');

        const data = await response.json();
        const permissions = data.user?.permissions ?? null;
        setUserPermissions(permissions);

        // Немає доступу до інструментів — на каталог, НЕ на login (інакше виглядає як «сторінка не відкривається»)
        const allowedToolKeys = getAccessibleToolKeys(permissions);
        if (allowedToolKeys.length === 0) {
          router.replace('/catalog');
          return;
        }
      } catch (err) {
        console.error('Error fetching user permissions:', err);
        setError('Не вдалося перевірити дозволи. Спробуйте оновити сторінку.');
      } finally {
        setLoading(false);
      }
    };

    // Отримуємо версію Next.js з package.json через API або використовуємо дефолтне значення
    const fetchNextjsVersion = async () => {
      try {
        const response = await fetch('/api/package-info');
        if (response.ok) {
          const data = await response.json();
          setNextjsVersion(data.nextjsVersion || '14.x');
        } else {
          setNextjsVersion('14.x');
        }
      } catch {
        setNextjsVersion('14.x');
      }
    };

    fetchVersionInfo();
    fetchUserPermissions();
    fetchNextjsVersion();
  }, [router]);

  const handleRetry = () => {
    setError(null);
    setLoading(true);
    window.location.reload();
  };

  // Показуємо завантаження поки перевіряємо дозволи
  if (loading) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <Typography variant="h6">Перевірка дозволів...</Typography>
        </Box>
      </Container>
    );
  }

  // Якщо є помилка, показуємо повідомлення про помилку
  if (error) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <Typography variant="h6" color="error">
            {error}
          </Typography>
          <Buttons.Custom type="primary" text="Повторити" onClick={handleRetry} sx={{ mt: 2 }} />
        </Box>
      </Container>
    );
  }

  // Якщо немає дозволу, не показуємо контент
  const allowedToolKeys = getAccessibleToolKeys(userPermissions);
  if (allowedToolKeys.length === 0) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <Typography variant="h6" color="error">
            У вас немає дозволу на доступ до цього розділу
          </Typography>
        </Box>
      </Container>
    );
  }

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  // Фільтруємо вкладки та інструменти за індивідуальними дозволами toolsAccess
  const allowedToolKeysSet = new Set(allowedToolKeys);
  const visibleTabs = TOOL_CATEGORIES.filter((category) =>
    category.tools.some((tool) => allowedToolKeysSet.has(tool.key))
  );
  const safeActiveTab = Math.min(activeTab, Math.max(visibleTabs.length - 1, 0));
  const activeTabKey = visibleTabs[safeActiveTab]?.key;

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 3 }}>
        {visibleTabs.length === 0 ? (
          <Box sx={{ py: 3, textAlign: 'center' }}>
            <Typography variant="h6" color="error">
              У вас немає доступу до жодного інструменту
            </Typography>
          </Box>
        ) : (
        <>
        <Tabs 
          value={safeActiveTab} 
          onChange={handleTabChange}
          variant={isMobile ? "scrollable" : "standard"}
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{ 
            borderBottom: 1, 
            borderColor: 'divider',
            mb: 3,
            '& .MuiTab-root': {
              minWidth: isMobile ? 'auto' : 120,
              fontSize: isMobile ? '0.75rem' : '0.875rem',
              padding: isMobile ? '12px 8px' : '12px 16px'
            }
          }}
        >
          {visibleTabs.map((category) => (
            <Tab key={category.key} label={category.label} />
          ))}
        </Tabs>

        {/* Вкладка: Дані */}
        {activeTabKey === 'data' && (
          <Box>
            <Typography variant="h5" gutterBottom sx={{ mb: 3 }}>
              Дані
            </Typography>
            
            <Grid container spacing={3}>
              {hasToolAccess(userPermissions, 'partReferences') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <InventoryIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">OE база запчастин</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Додати запчастини з номерами, назвами та технічними характеристиками
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/part-references" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'partNames') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <ListAltIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Довідник найменувань</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Найменування запчастин для заповнення полів при створенні товарів
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/part-names" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'currencyRates') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CurrencyExchangeIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Курси валют</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Управління курсами валют (USD, EUR, EUR/USD) за датами з курсами купівлі та продажу
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/currency-rates" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'avtoproLinks') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <LinkIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Посилання на avtopro.ua</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Номери запчастин та посилання на avtopro.ua для кожного номера окремо
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/avtopro-links" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'conditionAssessments') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <FactCheckIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Оцінки стану</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Довідник оцінок стану запчастин з перекладами (UA/RU) для XML-експортів
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/condition-assessments" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'translations') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <TranslateIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Переклади</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Переклади назв та характеристик запчастин (ru → ua) з бази даних
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/translations" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}
            </Grid>
          </Box>
        )}

        {/* Вкладка: Класифікація */}
        {activeTabKey === 'classification' && (
          <Box>
            <Typography variant="h5" gutterBottom sx={{ mb: 3 }}>
              Класифікація
            </Typography>
            
            <Grid container spacing={3}>
              {hasToolAccess(userPermissions, 'groups') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CategoryIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Групи запчастин</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Управління групами запчастин для класифікації та організації
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/groups" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'subgroups') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <GroupIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Підгрупи запчастин</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Управління підгрупами запчастин для детальної класифікації
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/subgroups" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'partComponents') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <ListAltIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Запчастини (деталі)</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Третій рівень класифікації: конкретні запчастини (деталі) всередині підгруп
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/part-components" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}
            </Grid>
          </Box>
        )}

        {/* Вкладка: Розділи для сайту */}
        {activeTabKey === 'siteSections' && (
          <Box>
            <Typography variant="h5" gutterBottom sx={{ mb: 3 }}>
              Розділи для сайту
            </Typography>
            
            <Grid container spacing={3}>
              {hasToolAccess(userPermissions, 'brandModels') && (
              <Grid item xs={12} md={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CarIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Марки та Моделі</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Управління марками та моделями автомобілів для каталогу
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/brand-models" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'years') && (
              <Grid item xs={12} md={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CalendarIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Роки випуску</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Управління роками випуску автомобілів для фільтрації
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/years" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'siteSections') && (
              <Grid item xs={12} md={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <WebIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Розділи сайту</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Управління додатковими розділами для структури сайту
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/site-sections" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}
            </Grid>
          </Box>
        )}

        {/* Вкладка: Експорт та інтеграції */}
        {activeTabKey === 'export' && (
          <Box>
            <Typography variant="h5" gutterBottom sx={{ mb: 3 }}>
              Експорт та інтеграції
            </Typography>
            
            <Grid container spacing={3}>
              {hasToolAccess(userPermissions, 'exportConfig') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <FileDownloadIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Налаштування експорту CSV</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Створення та налаштування конфігурацій для експорту даних у формат CSV для зовнішніх систем
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/export-config" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'xmlExportConfig') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CodeIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Налаштування експорту XML</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Створення XML прайс-листів з налаштуванням полів та посилань для маркетплейсів
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/xml-export-config" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'marketplaceTemplates') && (
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CodeIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Шаблони маркетплейсів</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Шаблони XML-вигрузки для маркетплейсів (Rozetka, Prom, Epicentr тощо)
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/admin/marketplace-templates" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}
            </Grid>
          </Box>
        )}

        {/* Вкладка: Облік */}
        {activeTabKey === 'accounting' && (
          <Box>
            <Typography variant="h5" gutterBottom sx={{ mb: 3 }}>
              Облік
            </Typography>
            
            <Grid container spacing={3}>
              {hasToolAccess(userPermissions, 'payroll') && (
              <Grid item xs={12} md={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <AccountBalanceIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Зарплатна відомість</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Ведення обліку зарплати
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/settings/payroll" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'advertisingExpenses') && (
              <Grid item xs={12} md={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <MonetizationOnIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Витрати на рекламу</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Облік витрат на рекламні кампанії та маркетинг
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/settings/advertising-expenses" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}

              {hasToolAccess(userPermissions, 'auctions') && (
              <Grid item xs={12} md={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CurrencyExchangeIcon sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="h6">Аукціани (виграні машини)</Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Ведення обліку аукціонів
                    </Typography>
                  </CardContent>
                  <CardActions>
                    <Link href="/auctions" passHref>
                      <Buttons.Custom type="primary" text="Відкрити" />
                    </Link>
                  </CardActions>
                </Card>
              </Grid>
              )}
            </Grid>
          </Box>
        )}
        </>
        )}

        {/* Інформація про систему */}
        <Typography variant="h5" gutterBottom sx={{ mt: 4, mb: 2 }}>
          Інформація про систему
        </Typography>
        
        <Card>
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} md={3}>
                <Typography variant="subtitle2" color="text.secondary">
                  Версія системи
                </Typography>
                <Typography variant="body1">
                  v{versionInfo?.version || '1.0.0'}
                </Typography>
                {versionInfo?.commitHash && (
                  <Typography variant="caption" color="text.secondary">
                    Коміт: {versionInfo.commitHash}
                  </Typography>
                )}
              </Grid>
              <Grid item xs={12} md={3}>
                <Typography variant="subtitle2" color="text.secondary">
                  Останнє оновлення
                </Typography>
                <Typography variant="body1">
                  {versionInfo?.buildTime
                    ? new Date(versionInfo.buildTime).toLocaleDateString('uk-UA')
                    : currentDate
                  }
                </Typography>
              </Grid>
              <Grid item xs={12} md={3}>
                <Typography variant="subtitle2" color="text.secondary">
                  Статус системи
                </Typography>
                <Chip label="Активна" color="success" size="small" />
              </Grid>
              <Grid item xs={12} md={3}>
                <Typography variant="subtitle2" color="text.secondary">
                  Next.js версія
                </Typography>
                <Typography variant="body1">
                  {nextjsVersion}
                </Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Box>
      <VersionFooter />
    </Container>
  );
};

export default function SettingsPage() {
  return (
    <ErrorBoundary>
      <ToolsPage />
    </ErrorBoundary>
  );
}
