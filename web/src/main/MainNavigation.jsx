import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Avatar,
  Box,
  ButtonBase,
  Divider,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import Switch from '@mui/material/Switch';
import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft';
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import CloseIcon from '@mui/icons-material/Close';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import DescriptionIcon from '@mui/icons-material/Description';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import LogoutIcon from '@mui/icons-material/Logout';
import MapIcon from '@mui/icons-material/Map';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import PlaceIcon from '@mui/icons-material/Place';
import SettingsIcon from '@mui/icons-material/Settings';
import WarningIcon from '@mui/icons-material/Warning';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import { sessionActions } from '../store';
import { useColorMode } from '../AppThemeProvider';
import { nativePostMessage } from '../common/components/NativeInterface';
import logoMenuLateral from '../resources/images/logo-menu-lateral.svg';
import { useMenuAccess } from '../common/util/permissions';
import { firstMonitoringPath, firstReportPath } from '../common/util/screens';
import { floatingSurface } from '../common/theme/navigation';

export const NAVIGATION_WIDTH = 240;
export const NAVIGATION_COLLAPSED_WIDTH = 72;

const useStyles = makeStyles()((theme, { collapsed }) => ({
  root: {
    ...floatingSurface(theme),
    width: collapsed ? NAVIGATION_COLLAPSED_WIDTH : NAVIGATION_WIDTH,
    maxWidth: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    backgroundColor: theme.palette.background.paper,
    transition: theme.transitions.create('width', {
      duration: theme.transitions.duration.short,
    }),
  },
  brand: {
    minHeight: 62,
    padding: theme.spacing(
      collapsed ? 1.25 : 0,
      collapsed ? 1 : 1.25,
      collapsed ? 0.5 : 0,
      collapsed ? 1 : 1.5,
    ),
    display: 'flex',
    flexDirection: collapsed ? 'column' : 'row',
    alignItems: 'center',
    justifyContent: collapsed ? 'center' : 'flex-start',
    gap: theme.spacing(1),
  },
  brandLogo: {
    flex: collapsed ? '0 0 auto' : 1,
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: collapsed ? 'center' : 'flex-start',
    gap: theme.spacing(1),
  },
  logoMark: {
    width: collapsed ? 44 : 34,
    height: collapsed ? 38 : 34,
    flex: '0 0 auto',
    borderRadius: collapsed ? 0 : 10,
    display: 'grid',
    placeItems: 'center',
    overflow: 'hidden',
    backgroundColor: collapsed ? 'transparent' : theme.palette.common.white,
    boxShadow: collapsed ? 'none' : '0 8px 18px rgba(15, 23, 42, 0.12)',
    border: collapsed ? 'none' : `1px solid ${theme.palette.divider}`,
  },
  logoImage: {
    width: collapsed ? 32 : '100%',
    height: collapsed ? 32 : '100%',
    display: 'block',
    objectFit: 'contain',
  },
  brandText: {
    minWidth: 0,
    lineHeight: 1,
  },
  brandTitle: {
    fontSize: 18,
    lineHeight: 1,
    fontWeight: 900,
    letterSpacing: 0,
    whiteSpace: 'nowrap',
  },
  brandAccent: {
    color: theme.palette.success.main,
  },
  brandName: {
    color: theme.palette.text.primary,
  },
  brandSubtitle: {
    marginTop: 3,
    display: 'block',
    color: theme.palette.text.secondary,
    fontSize: 9.5,
    lineHeight: 1.1,
    fontWeight: 700,
    letterSpacing: 0,
    whiteSpace: 'nowrap',
  },
  content: {
    padding: theme.spacing(1),
    flex: 1,
    overflowX: 'hidden',
    overflowY: 'auto',
    alignItems: collapsed ? 'center' : 'stretch',
    // Contraído: sin barra de desplazamiento visible para que los íconos queden centrados.
    ...(collapsed && {
      scrollbarWidth: 'none',
      '&::-webkit-scrollbar': { display: 'none' },
    }),
  },
  item: {
    position: 'relative',
    width: collapsed ? 44 : '100%',
    minWidth: collapsed ? 44 : 0,
    height: 40,
    minHeight: 40,
    borderRadius: 11,
    padding: theme.spacing(0.75, collapsed ? 0 : 1.25),
    display: 'flex',
    alignItems: 'center',
    justifyContent: collapsed ? 'center' : 'space-between',
    color: theme.palette.text.secondary,
    fontWeight: 500,
    transition: theme.transitions.create(['background-color', 'color'], {
      duration: theme.transitions.duration.shortest,
    }),
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
      color: theme.palette.text.primary,
    },
  },
  itemSelected: {
    color: theme.palette.success.main,
    backgroundColor: `${theme.palette.success.main}1a`,
    fontWeight: 700,
    '&:hover': {
      color: theme.palette.success.main,
      backgroundColor: `${theme.palette.success.main}24`,
    },
    // Barra de acento a la izquierda de la opción activa
    '&::before': {
      display: collapsed ? 'none' : 'block',
      content: '""',
      position: 'absolute',
      left: collapsed ? -14 : -8,
      top: 9,
      bottom: 9,
      width: 3,
      borderRadius: '0 3px 3px 0',
      backgroundColor: theme.palette.success.main,
    },
  },
  section: {
    display: collapsed ? 'none' : 'block',
    padding: theme.spacing(1.75, 1.25, 0.5),
    color: theme.palette.text.disabled,
    fontSize: 10.5,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  },
  sectionGap: {
    display: collapsed ? 'block' : 'none',
    height: theme.spacing(1),
  },
  count: {
    marginLeft: 'auto',
    minWidth: 22,
    padding: '0 7px',
    borderRadius: 10,
    fontSize: 11.5,
    fontWeight: 700,
    lineHeight: '20px',
    textAlign: 'center',
    color: theme.palette.text.secondary,
    backgroundColor: theme.palette.action.hover,
    display: collapsed ? 'none' : 'block',
  },
  countSelected: {
    color: theme.palette.success.main,
    backgroundColor: theme.palette.background.paper,
  },
  itemText: {
    minWidth: 0,
    display: collapsed ? 'none' : 'flex',
  },
  headerButton: {
    width: 32,
    height: 32,
    flex: 'none',
    borderRadius: 9,
    color: theme.palette.text.secondary,
    border: `1px solid ${theme.palette.divider}`,
    '&:hover': {
      color: theme.palette.text.primary,
    },
  },
  footer: {
    borderTop: `1px solid ${theme.palette.divider}`,
    padding: theme.spacing(1.25),
    display: 'flex',
    flexDirection: 'column',
    alignItems: collapsed ? 'center' : 'stretch',
  },
}));

const MainNavigation = ({
  collapsed,
  vehiclesPanelOpen,
  geofencesPanelOpen,
  onVehiclesClick,
  onGeofencesClick,
  onMapClick,
  onClose,
  onToggleCollapsed,
}) => {
  const { classes, cx } = useStyles({ collapsed });
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { darkMode, toggleDarkMode } = useColorMode();
  const user = useSelector((state) => state.session.user);
  const showVehicles = useMenuAccess('vehicles');
  const showGeofences = useMenuAccess('geofences');
  const showMap = useMenuAccess('map');
  const showReports = useMenuAccess('reports');
  const showSettings = useMenuAccess('settings');
  const showAlerts = useMenuAccess('alerts');
  const showMonitoring = useMenuAccess('monitoring');
  const showGestion = useMenuAccess('gestion');
  const showRoles = useMenuAccess('roles');
  const deviceCount = useSelector((state) => Object.keys(state.devices.items).length);
  const geofenceCount = useSelector((state) => Object.keys(state.geofences.items).length);

  const logout = async () => {
    await fetch('/api/session', { method: 'DELETE' });
    nativePostMessage('logout');
    dispatch(sessionActions.updateUser(null));
    navigate('/login');
  };

  const selected = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const handleItemClick = (callback) => {
    callback();
    onClose?.();
  };

  const item = ({ label, icon, path, selectedPath, active, onClick, count }) => {
    const isSelected = active ?? selected(selectedPath || path);
    const button = (
      <ButtonBase
        key={label}
        aria-current={isSelected ? 'page' : undefined}
        className={cx(classes.item, isSelected && classes.itemSelected)}
        onClick={() => handleItemClick(onClick || (() => navigate(path)))}
      >
        <Stack
          direction="row"
          spacing={collapsed ? 0 : 1.25}
          alignItems="center"
          sx={{ minWidth: 0 }}
        >
          {icon}
          <Box className={classes.itemText}>
            <Typography variant="body2" fontWeight="inherit" noWrap>
              {label}
            </Typography>
          </Box>
        </Stack>
        {count > 0 && (
          <span className={cx(classes.count, isSelected && classes.countSelected)}>{count}</span>
        )}
      </ButtonBase>
    );

    return collapsed ? (
      <Tooltip key={label} title={label} placement="right">
        {button}
      </Tooltip>
    ) : (
      button
    );
  };

  const section = (title) => (
    <Box key={title} role="presentation">
      <Typography component="div" className={classes.section}>
        {title}
      </Typography>
      <div className={classes.sectionGap} />
    </Box>
  );

  return (
    <Box className={classes.root}>
      <Box className={classes.brand}>
        <Box className={classes.brandLogo}>
          <Box className={classes.logoMark}>
            <img src={logoMenuLateral} alt="EliteTrack" className={classes.logoImage} />
          </Box>
          {!collapsed && (
            <Box className={classes.brandText}>
              <Typography component="div" className={classes.brandTitle}>
                <Box component="span" className={classes.brandAccent}>
                  ELITE
                </Box>
                <Box component="span" className={classes.brandName}>
                  TRACK
                </Box>
              </Typography>
              <Typography component="span" className={classes.brandSubtitle}>
                SISTEMA DE RASTREO GPS
              </Typography>
            </Box>
          )}
        </Box>
        {onToggleCollapsed && (
          <Tooltip title={collapsed ? 'Mostrar menú' : 'Ocultar menú'} placement="right">
            <IconButton
              className={classes.headerButton}
              onClick={onToggleCollapsed}
              aria-label={collapsed ? 'Mostrar menú' : 'Ocultar menú'}
            >
              {collapsed ? (
                <KeyboardDoubleArrowRightIcon fontSize="small" />
              ) : (
                <KeyboardDoubleArrowLeftIcon fontSize="small" />
              )}
            </IconButton>
          </Tooltip>
        )}
        {onClose && (
          <IconButton className={classes.headerButton} onClick={onClose} aria-label="Cerrar menú">
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
      <Divider />
      <Stack className={classes.content} spacing={0.5}>
        {(showVehicles || showGeofences || showMap) && section('Operación')}
        {showVehicles &&
          item({
            label: 'Vehículos',
            icon: <DirectionsCarIcon fontSize="small" />,
            path: '/',
            active: vehiclesPanelOpen,
            count: deviceCount,
            onClick: () => {
              onVehiclesClick();
              navigate('/');
            },
          })}
        {showGeofences &&
          item({
            label: 'Geocercas',
            icon: <PlaceIcon fontSize="small" />,
            path: '/',
            active: geofencesPanelOpen,
            count: geofenceCount,
            onClick: () => {
              onGeofencesClick();
              navigate('/');
            },
          })}
        {showMap &&
          item({
            label: 'Mapa',
            icon: <MapIcon fontSize="small" />,
            path: '/',
            active: location.pathname === '/' && !vehiclesPanelOpen && !geofencesPanelOpen,
            onClick: () => {
              onMapClick();
              navigate('/');
            },
          })}
        {(showReports || showAlerts || showMonitoring) && section('Análisis')}
        {showReports &&
          item({
            label: 'Reportes',
            icon: <DescriptionIcon fontSize="small" />,
            path: firstReportPath(user),
            selectedPath: '/reports',
          })}
        {showAlerts &&
          item({
            label: 'Alertas',
            icon: <WarningIcon fontSize="small" />,
            path: '/monitoring/alerts',
          })}
        {showMonitoring &&
          item({
            label: 'Monitoreo',
            icon: <NotificationsActiveIcon fontSize="small" />,
            path: firstMonitoringPath(user),
          })}
        {(showSettings || showRoles || showGestion) && section('Administración')}
        {showSettings &&
          item({
            label: 'Ajustes',
            icon: <SettingsIcon fontSize="small" />,
            path: '/settings/preferences',
            selectedPath: '/settings',
          })}
        {showGestion &&
          item({
            label: 'Gestión',
            icon: <Inventory2Icon fontSize="small" />,
            path: '/gestion',
            selectedPath: '/gestion',
          })}
        {showRoles &&
          item({
            label: 'Roles y permisos',
            icon: <AdminPanelSettingsIcon fontSize="small" />,
            path: '/roles/rol',
            selectedPath: '/roles',
          })}
      </Stack>
      <Box className={classes.footer}>
        <Tooltip title={collapsed ? 'Modo oscuro' : ''} placement="right">
          <ButtonBase className={classes.item} onClick={toggleDarkMode}>
            <Stack direction="row" spacing={collapsed ? 0 : 1.25} alignItems="center">
              <DarkModeIcon fontSize="small" />
              <Box className={classes.itemText}>
                <Typography variant="body2">Modo oscuro</Typography>
              </Box>
            </Stack>
            {!collapsed && (
              <Switch
                size="small"
                checked={darkMode}
                slotProps={{ input: { tabIndex: -1, 'aria-hidden': true } }}
                sx={{ pointerEvents: 'none', mr: -1 }}
              />
            )}
          </ButtonBase>
        </Tooltip>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent={collapsed ? 'center' : 'flex-start'}
          spacing={1.25}
          sx={{ mt: 1.25 }}
        >
          <Avatar sx={{ width: 28, height: 28, bgcolor: 'success.main', fontSize: 12 }}>
            {user?.name?.slice(0, 2).toUpperCase() || 'MC'}
          </Avatar>
          {!collapsed && (
            <>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" fontWeight={700} noWrap>
                  {user?.name || 'Usuario'}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap>
                  {user?.email}
                </Typography>
              </Box>
              <Tooltip title="Salir">
                <IconButton size="small" onClick={logout}>
                  <LogoutIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Stack>
        {collapsed && (
          <Tooltip title="Salir" placement="right">
            <IconButton size="small" onClick={logout} sx={{ mt: 1, mx: 'auto', display: 'flex' }}>
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
    </Box>
  );
};

export default MainNavigation;
