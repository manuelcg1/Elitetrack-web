import { useState } from 'react';
import {
  AppBar,
  Box,
  Breadcrumbs,
  Divider,
  Drawer,
  IconButton,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import { alpha } from '@mui/material/styles';
import { SideMenuMiniContext } from './SideMenu';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from './LocalizationProvider';
import BackIcon from './BackIcon';
import usePersistedState from '../util/usePersistedState';
import {
  COMPACT_MENU_HORIZONTAL_PADDING,
  COMPACT_MENU_ICON_MIN_WIDTH,
  FLOAT_GAP,
  FLOAT_RADIUS,
  floatingBackdrop,
  floatingSurface,
} from '../theme/navigation';

const MINI_WIDTH = 68;

const useStyles = makeStyles()(
  (theme, { miniVariant, desktopDrawerWidth, compactDesktopMenu }) => ({
    root: {
      height: '100%',
      display: 'flex',
      backgroundColor: theme.palette.background.default,
      [theme.breakpoints.up('md')]: {
        gap: FLOAT_GAP,
        padding: FLOAT_GAP,
        backgroundColor: floatingBackdrop(theme),
      },
      [theme.breakpoints.down('md')]: {
        flexDirection: 'column',
      },
      '@media print': {
        padding: 0,
        backgroundColor: theme.palette.background.default,
      },
    },
    // Contenedor de la barra lateral flotante: reserva su ancho en la fila.
    desktopDrawerRoot: {
      flexBasis: miniVariant ? MINI_WIDTH : desktopDrawerWidth,
      flexShrink: 0,
      width: miniVariant ? MINI_WIDTH : desktopDrawerWidth,
      transition: theme.transitions.create(['width', 'flex-basis'], {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.enteringScreen,
      }),
      '@media print': {
        display: 'none',
      },
    },
    desktopDrawer: {
      ...floatingSurface(theme),
      position: 'relative',
      width: '100%',
      height: '100%',
      overflowX: 'hidden',
      ...(compactDesktopMenu &&
        !miniVariant && {
          '& .MuiListItemButton-root': {
            paddingLeft: COMPACT_MENU_HORIZONTAL_PADDING,
            paddingRight: COMPACT_MENU_HORIZONTAL_PADDING,
          },
          '& .MuiListItemIcon-root': {
            minWidth: COMPACT_MENU_ICON_MIN_WIDTH,
          },
        }),
      ...(miniVariant && {
        '& .MuiListItemText-root': {
          display: 'none',
        },
        '& .MuiListItemButton-root': {
          justifyContent: 'center',
          minHeight: 48,
          paddingLeft: theme.spacing(1),
          paddingRight: theme.spacing(1),
        },
        '& .MuiListItemIcon-root': {
          minWidth: 0,
        },
      }),
      '@media print': {
        display: 'none',
      },
    },
    mobileDrawer: {
      ...floatingSurface(theme),
      top: 8,
      left: 8,
      bottom: 8,
      height: 'auto',
      maxWidth: 'calc(100% - 16px)',
      width: theme.dimensions.drawerWidthTablet,
      '@media print': {
        display: 'none',
      },
    },
    mobileToolbar: {
      zIndex: 1,
      '@media print': {
        display: 'none',
      },
    },
    content: {
      flex: '1 1 auto',
      flexGrow: 1,
      minWidth: 0,
      alignItems: 'stretch',
      display: 'flex',
      flexDirection: 'column',
      overflowY: 'auto',
      backgroundColor: theme.palette.background.default,
      [theme.breakpoints.up('md')]: {
        ...floatingSurface(theme),
        borderRadius: FLOAT_RADIUS,
      },
      '@media print': {
        border: 0,
        borderRadius: 0,
        boxShadow: 'none',
      },
    },
  }),
);

const PageTitle = ({ breadcrumbs }) => {
  const theme = useTheme();
  const t = useTranslation();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  if (desktop) {
    return (
      <Typography variant="h6" noWrap>
        {t(breadcrumbs[0]) || breadcrumbs[0]}
      </Typography>
    );
  }
  return (
    <Breadcrumbs>
      {breadcrumbs.slice(0, -1).map((breadcrumb) => (
        <Typography variant="h6" color="inherit" key={breadcrumb}>
          {t(breadcrumb) || breadcrumb}
        </Typography>
      ))}
      <Typography variant="h6" color="textPrimary">
        {t(breadcrumbs[breadcrumbs.length - 1]) || breadcrumbs[breadcrumbs.length - 1]}
      </Typography>
    </Breadcrumbs>
  );
};

// Ícono del módulo junto a su nombre, en la cabecera de la barra lateral.
const ModuleTitle = ({ icon: Icon, title, hideTitle }) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 1.25,
      minWidth: 0,
      flex: hideTitle ? 'none' : 1,
    }}
  >
    {Icon && (
      <Box
        sx={(theme) => ({
          width: 34,
          height: 34,
          flex: 'none',
          borderRadius: '10px',
          display: 'grid',
          placeItems: 'center',
          bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.1),
          color: 'primary.main',
        })}
      >
        <Icon sx={{ fontSize: 19 }} />
      </Box>
    )}
    {!hideTitle && (
      <Typography noWrap sx={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>
        {title}
      </Typography>
    )}
  </Box>
);

const PageLayout = ({ menu, breadcrumbs, children }) => {
  // Se recuerda al cambiar de pantalla dentro de los módulos.
  const [miniVariant, setMiniVariant] = usePersistedState('sideMenuCollapsed', false);
  const theme = useTheme();
  const desktopDrawerWidth = menu?.type?.desktopDrawerWidth || theme.dimensions.drawerWidthDesktop;
  const compactDesktopMenu = menu?.type?.compactDesktopMenu || false;
  const { classes } = useStyles({ miniVariant, desktopDrawerWidth, compactDesktopMenu });
  const navigate = useNavigate();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const [searchParams] = useSearchParams();

  const [openDrawer, setOpenDrawer] = useState(!desktop && searchParams.has('menu'));

  const toggleDrawer = () => setMiniVariant(!miniVariant);
  const t = useTranslation();
  const moduleIcon = menu?.type?.icon;
  const moduleTitle = t(breadcrumbs[0]) || breadcrumbs[0];

  return (
    <div className={classes.root}>
      {desktop ? (
        <Drawer
          variant="permanent"
          className={classes.desktopDrawerRoot}
          slotProps={{ paper: { className: classes.desktopDrawer } }}
        >
          <Toolbar
            disableGutters
            sx={{
              gap: 1,
              px: miniVariant ? 0 : 1.25,
              justifyContent: miniVariant ? 'center' : 'flex-start',
            }}
          >
            {!miniVariant && (
              <IconButton size="small" onClick={() => navigate('/')} aria-label="Volver al mapa">
                <BackIcon fontSize="small" />
              </IconButton>
            )}
            <ModuleTitle icon={moduleIcon} title={moduleTitle} hideTitle={miniVariant} />
            <IconButton
              size="small"
              onClick={toggleDrawer}
              aria-label={miniVariant ? 'Mostrar menú' : 'Ocultar menú'}
              sx={{ color: 'text.secondary' }}
            >
              {miniVariant !== (theme.direction === 'rtl') ? (
                <ChevronRightIcon fontSize="small" />
              ) : (
                <ChevronLeftIcon fontSize="small" />
              )}
            </IconButton>
          </Toolbar>
          <Divider />
          <SideMenuMiniContext value={miniVariant}>{menu}</SideMenuMiniContext>
        </Drawer>
      ) : (
        <Drawer
          variant="temporary"
          open={openDrawer}
          onClose={() => setOpenDrawer(false)}
          slotProps={{ paper: { className: classes.mobileDrawer } }}
        >
          <Toolbar disableGutters sx={{ gap: 1, px: 1.5 }}>
            <ModuleTitle icon={moduleIcon} title={moduleTitle} />
            <IconButton
              size="small"
              onClick={() => setOpenDrawer(false)}
              aria-label="Cerrar menú"
              sx={{ color: 'text.secondary' }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Toolbar>
          <Divider />
          {menu}
        </Drawer>
      )}
      {!desktop && (
        <AppBar className={classes.mobileToolbar} position="static" color="inherit">
          <Toolbar>
            <IconButton
              color="inherit"
              edge="start"
              sx={{ mr: 2 }}
              onClick={() => setOpenDrawer(true)}
            >
              <MenuIcon />
            </IconButton>
            <PageTitle breadcrumbs={breadcrumbs} />
          </Toolbar>
        </AppBar>
      )}
      <div className={classes.content}>{children}</div>
    </div>
  );
};

export default PageLayout;
