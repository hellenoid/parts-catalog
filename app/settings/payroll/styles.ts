// Глобальні змінні та константи
export const GLOBAL_CONSTANTS = {
  CONTAINER_MAX_WIDTH: 'xl' as const,
  GRID_SPACING: 2,
  CARD_GAP: 2,
  INFO_GAP: 1.5,
  BUTTON_GAP: 1,
  CACHE_BUTTON_GAP: 0.5,
  PADDING_Y: 3,
  LOADING_PADDING: 4,
  CARD_MARGIN_BOTTOM: 2,
  CHIP_MARGIN_TOP: 0.5,
  SECTION_MARGIN_BOTTOM: 1,
} as const;

// Base/Reset стилі
export const baseStyles = {
  container: {
    maxWidth: GLOBAL_CONSTANTS.CONTAINER_MAX_WIDTH,
    py: GLOBAL_CONSTANTS.PADDING_Y,
  },
  mainContainer: {
    py: GLOBAL_CONSTANTS.PADDING_Y,
  },
  centerContainer: {
    py: GLOBAL_CONSTANTS.PADDING_Y,
    textAlign: 'center',
  },
  loadingContainer: {
    display: 'flex',
    justifyContent: 'center',
    py: GLOBAL_CONSTANTS.LOADING_PADDING,
  },
  mainPaper: {
    p: { xs: 2, sm: 3 },
    mb: 3,
  },
  navigationContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: GLOBAL_CONSTANTS.BUTTON_GAP,
  },
  actionButtons: {
    display: 'flex',
    gap: GLOBAL_CONSTANTS.BUTTON_GAP,
    justifyContent: { xs: 'flex-start', md: 'flex-end' },
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  cacheControlsContainer: {
    display: 'flex',
    gap: GLOBAL_CONSTANTS.CACHE_BUTTON_GAP,
    ml: 1,
  },
  mobileCardsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: GLOBAL_CONSTANTS.CARD_GAP,
  },
  emptyStatePaper: {
    p: 3,
    textAlign: 'center',
  },
} as const;

// Компонент: Header/Navigation
export const headerStyles = {
  paper: {
    p: { xs: 2, sm: 3 },
    mb: 3,
  },
  gridContainer: {
    spacing: GLOBAL_CONSTANTS.GRID_SPACING,
    alignItems: 'center',
  },
  monthNavigation: {
    display: 'flex',
    alignItems: 'center',
    gap: GLOBAL_CONSTANTS.BUTTON_GAP,
  },
  actionButtons: {
    display: 'flex',
    gap: GLOBAL_CONSTANTS.BUTTON_GAP,
    justifyContent: { xs: 'flex-start', md: 'flex-end' },
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  cacheControls: {
    display: 'flex',
    gap: GLOBAL_CONSTANTS.CACHE_BUTTON_GAP,
    ml: 1,
  },
} as const;

// Компонент: MenuItem
export const menuItemStyles = {
  getMenuItemStyles: (hasData: boolean) => ({
    color: hasData ? 'inherit' : 'text.secondary',
    fontWeight: hasData ? 'inherit' : 'normal',
  }),
  monthItem: (hasData: boolean) => ({
    color: hasData ? 'inherit' : 'text.secondary',
    fontWeight: hasData ? 'inherit' : 'normal',
  }),
} as const;

// Компонент: Mobile Cards
export const mobileCardStyles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: GLOBAL_CONSTANTS.CARD_GAP,
  },
  card: {
    mb: GLOBAL_CONSTANTS.CARD_MARGIN_BOTTOM,
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    mb: 2,
  },
  cardActions: {
    display: 'flex',
    gap: 0.5,
  },
  userStatusChip: {
    mt: GLOBAL_CONSTANTS.CHIP_MARGIN_TOP,
  },
  inactiveChip: {
    mt: GLOBAL_CONSTANTS.CHIP_MARGIN_TOP,
  },
  infoSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: GLOBAL_CONSTANTS.INFO_GAP,
  },
  infoRow: {
    display: 'flex',
    justifyContent: 'space-between',
  },
  paymentsSection: {
    display: 'block',
    mb: GLOBAL_CONSTANTS.SECTION_MARGIN_BOTTOM,
  },
} as const;

// Компонент: Typography
export const typographyStyles = {
  caption: {
    variant: 'caption' as const,
    color: 'text.secondary',
  },
  body2: {
    variant: 'body2' as const,
    fontWeight: 'medium',
  },
  h6: {
    variant: 'h6' as const,
    fontWeight: 'bold',
  },
  success: {
    color: 'success.main',
  },
  info: {
    color: 'info.main',
  },
  balancePositive: {
    color: 'success.main',
    fontWeight: 'bold',
  },
  balanceNegative: {
    color: 'error.main',
    fontWeight: 'bold',
  },
  paymentsHeader: {
    variant: 'caption' as const,
    fontWeight: 'bold',
    mr: 2,
  },
  paymentsSectionHeader: {
    variant: 'caption' as const,
    fontWeight: 'bold',
    display: 'block',
    mb: GLOBAL_CONSTANTS.SECTION_MARGIN_BOTTOM,
  },
  label: {
    variant: 'caption' as const,
    color: 'text.secondary',
    display: 'block',
    mb: 0.5,
  },
  balanceInfo: {
    variant: 'caption' as const,
    color: 'info.main',
    display: 'block',
    mt: 0.5,
  },
  salaryUSD: {
    variant: 'body2' as const,
    display: 'block',
    mt: 0.5,
  },
} as const;

// Компонент: Table Styles
export const tableStyles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: GLOBAL_CONSTANTS.CARD_GAP,
  },
  paper: {
    mb: GLOBAL_CONSTANTS.CARD_MARGIN_BOTTOM,
  },
  tableHeader: {
    backgroundColor: 'action.disabledBackground',
  },
  tableRow: {
    '&:hover': {
      backgroundColor: 'action.hover',
    },
  },
  balanceCell: (balance: number) => ({
    fontWeight: 'bold',
    color: balance >= 0 ? 'success.main' : 'error.main',
  }),
  paymentsHeaderCell: {
    py: 1,
    pl: 4,
    backgroundColor: 'grey.50',
  },
  paymentChipIcon: {
    primary: {
      width: 20,
      height: 20,
      borderRadius: '50%',
      backgroundColor: 'primary.main',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      mr: 0.5,
      '&:hover': {
        backgroundColor: 'primary.dark',
      },
      '& .MuiSvgIcon-root': {
        fontSize: 14,
        color: 'white',
        '&:hover': {
          color: 'white',
        },
      },
    },
    secondary: {
      width: 20,
      height: 20,
      borderRadius: '50%',
      backgroundColor: 'error.main',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      '&:hover': {
        backgroundColor: 'error.dark',
      },
      '& .MuiSvgIcon-root': {
        fontSize: 14,
        color: 'white',
        '&:hover': {
          color: 'white',
        },
      },
    },
  },
  monthHeaderCell: {
    py: 2,
    borderBottom: '2px solid',
    borderColor: 'divider',
  },
  monthDividerCell: {
    py: 0,
    borderBottom: '1px solid',
    borderColor: 'divider',
  },
  totalLabelCell: {
    fontWeight: 'bold',
    pr: 2,
  },
  totalValueCell: {
    fontWeight: 'bold',
  },
} as const;

// Компонент: Dialog Styles
export const dialogStyles = {
  dialog: {
    maxWidth: 'sm',
    fullWidth: true,
  },
  dialogTitle: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dialogContent: {
    pt: 2,
  },
  formContainer: {
    pt: 2,
  },
  formControl: {
    mb: 2,
  },
  formGrid: {
    mb: 2,
  },
  closeButton: {
    ml: 2,
  },
  alert: {
    mb: 2,
  },
} as const;

// Компонент: Button Styles
export const buttonStyles = {
  iconButton: {
    size: 'small' as const,
  },
  toggleButtonGroup: {
    size: 'small' as const,
  },
} as const;

// Адаптивність (Responsive) - інтегрована в вище зазначені стилі
export const responsiveStyles = {
  // Responsive padding для Paper
  paperPadding: { xs: 2, sm: 3 },
  
  // Responsive alignment для кнопок
  buttonAlignment: { xs: 'flex-start', md: 'flex-end' },
  
  // Responsive grid columns
  gridColumns: {
    yearColumn: { xs: 12, sm: 6, md: 2 },
    monthColumn: { xs: 12, sm: 6, md: 6 },
    actionsColumn: { xs: 12, sm: 12, md: 4 },
  },
} as const;

// Загальний об'єкт стилів для експорту
export const payrollStyles = {
  ...baseStyles,
  ...headerStyles,
  ...mobileCardStyles,
  ...typographyStyles,
  ...tableStyles,
  ...dialogStyles,
  ...buttonStyles,
  ...responsiveStyles,
} as const;
