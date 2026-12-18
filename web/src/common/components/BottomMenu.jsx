import { useState } from 'react';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Paper,
  BottomNavigation,
  BottomNavigationAction,
  Menu,
  MenuItem,
  Typography,
  Badge,
} from '@mui/material';

import DescriptionIcon from '@mui/icons-material/Description';
import SettingsIcon from '@mui/icons-material/Settings';
import MapIcon from '@mui/icons-material/Map';
import PersonIcon from '@mui/icons-material/Person';
import ExitToAppIcon from '@mui/icons-material/ExitToApp';

import { sessionActions } from '../../store';
import { useTranslation } from './LocalizationProvider';
import { useMenuAccess, useRestriction } from '../util/permissions';
import { firstMonitoringPath, firstReportPath } from '../util/screens';
import { nativePostMessage } from './NativeInterface';

const BottomMenu = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const t = useTranslation();

  const readonly = useRestriction('readonly');
  const disableReports = useRestriction('disableReports');
  const showMap = useMenuAccess('map');
  const showReports = useMenuAccess('reports');
  const showSettings = useMenuAccess('settings');
  const showMonitoring = useMenuAccess('monitoring');
  const showAlerts = useMenuAccess('alerts');
  const showGestion = useMenuAccess('gestion');
  const devices = useSelector((state) => state.devices.items);
  const user = useSelector((state) => state.session.user);
  const socket = useSelector((state) => state.session.socket);
  const selectedDeviceId = useSelector((state) => state.devices.selectedId);

  const [anchorEl, setAnchorEl] = useState(null);

  const currentSelection = () => {
    if (location.pathname === `/settings/user/${user.id}`) {
      return 'account';
    }
    if (location.pathname.startsWith('/settings')) {
      return 'settings';
    }
    if (location.pathname.startsWith('/reports')) {
      return 'reports';
    }
    if (location.pathname === '/') {
      return 'map';
    }
    if (location.pathname.startsWith('/monitoring')) {
      return 'monitoring';
    }
    if (location.pathname.startsWith('/gestion')) {
      return 'gestion';
    }
    return null;
  };

  const handleAccount = () => {
    setAnchorEl(null);
    navigate(`/settings/user/${user.id}`);
  };

  const handleLogout = async () => {
    setAnchorEl(null);

    const notificationToken = window.localStorage.getItem('notificationToken');
    if (notificationToken && !user.readonly) {
      window.localStorage.removeItem('notificationToken');
      const tokens = user.attributes.notificationTokens?.split(',') || [];
      if (tokens.includes(notificationToken)) {
        const updatedUser = {
          ...user,
          attributes: {
            ...user.attributes,
            notificationTokens:
              tokens.length > 1
                ? tokens.filter((it) => it !== notificationToken).join(',')
                : undefined,
          },
        };
        await fetch(`/api/users/${user.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedUser),
        });
      }
    }

    await fetch('/api/session', { method: 'DELETE' });
    nativePostMessage('logout');
    navigate('/login');
    dispatch(sessionActions.updateUser(null));
  };

  const handleSelection = (event, value) => {
    switch (value) {
      case 'map':
        navigate('/');
        break;
      case 'reports': {
        let id = selectedDeviceId;
        if (id == null) {
          const deviceIds = Object.keys(devices);
          if (deviceIds.length === 1) {
            id = deviceIds[0];
          }
        }

        const reportPath = firstReportPath(user);
        navigate(id != null ? `${reportPath}?deviceId=${id}` : reportPath);
        break;
      }
      case 'settings':
        navigate('/settings/preferences?menu=true');
        break;
      case 'account':
        setAnchorEl(event.currentTarget);
        break;
      case 'monitoring':
        navigate(showMonitoring ? firstMonitoringPath(user) : '/monitoring/alerts');
        break;
      case 'gestion':
        navigate('/gestion');
        break;
      case 'logout':
        handleLogout();
        break;
      default:
        break;
    }
  };

  const actionSx = {
    flex: '1 1 0',
    minWidth: 0,
    maxWidth: 'none',
    px: 0.5,
    '& .MuiBottomNavigationAction-label': {
      fontSize: '0.68rem',
      maxWidth: '100%',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  };

  return (
    <Paper
      square
      elevation={3}
      sx={{
        flexShrink: 0,
        borderTop: '1px solid',
        borderColor: 'divider',
        pb: 'env(safe-area-inset-bottom)',
      }}
    >
      <BottomNavigation
        value={currentSelection()}
        onChange={handleSelection}
        showLabels
        sx={{ height: 56 }}
      >
        {showMap && (
          <BottomNavigationAction
            label={t('mapTitle')}
            icon={
              <Badge color="error" variant="dot" overlap="circular" invisible={socket !== false}>
                <MapIcon />
              </Badge>
            }
            value="map"
            sx={actionSx}
          />
        )}

        {(showMonitoring || showAlerts) && (
          <BottomNavigationAction
            label="Monitoreo"
            icon={<MonitorHeartIcon />}
            value="monitoring"
            sx={actionSx}
          />
        )}
        {showGestion && (
          <BottomNavigationAction
            label="Gestión"
            icon={<Inventory2Icon />}
            value="gestion"
            sx={actionSx}
          />
        )}
        {showReports && !disableReports && (
          <BottomNavigationAction
            label={t('reportTitle')}
            icon={<DescriptionIcon />}
            value="reports"
            sx={actionSx}
          />
        )}
        {showSettings && (
          <BottomNavigationAction
            label={t('settingsTitle')}
            icon={<SettingsIcon />}
            value="settings"
            sx={actionSx}
          />
        )}
        {readonly ? (
          <BottomNavigationAction
            label={t('loginLogout')}
            icon={<ExitToAppIcon />}
            value="logout"
            sx={actionSx}
          />
        ) : (
          <BottomNavigationAction
            label={t('settingsUser')}
            icon={<PersonIcon />}
            value="account"
            sx={actionSx}
          />
        )}
      </BottomNavigation>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
        <MenuItem onClick={handleAccount}>
          <Typography color="textPrimary">{t('settingsUser')}</Typography>
        </MenuItem>
        <MenuItem onClick={handleLogout}>
          <Typography color="error">{t('loginLogout')}</Typography>
        </MenuItem>
      </Menu>
    </Paper>
  );
};

export default BottomMenu;
