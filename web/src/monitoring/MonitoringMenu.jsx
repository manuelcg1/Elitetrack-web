import { List } from '@mui/material';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import SyncAltIcon from '@mui/icons-material/SyncAlt';

import { useLocation } from 'react-router-dom';

import MenuItem from '../common/components/MenuItem';
import { useMenuAccess } from '../common/util/permissions';
import { COMPACT_DESKTOP_DRAWER_WIDTH } from '../common/theme/navigation';

const MonitoringMenu = () => {
  const location = useLocation();
  const showMonitoring = useMenuAccess('monitoring');
  const showHealth = useMenuAccess('monitoring.health');
  const showForwarder = useMenuAccess('monitoring.forwarder');
  const showAlerts = useMenuAccess('alerts');

  // Mantenimiento, Inventario GPS y Servidor se ocultan de forma temporal; sus rutas siguen activas.
  return (
    <List>
      {showMonitoring && showHealth && (
        <MenuItem
          title="Salud GPS"
          link="/monitoring/health"
          icon={<MonitorHeartIcon />}
          selected={location.pathname === '/monitoring/health'}
        />
      )}

      {showAlerts && (
        <MenuItem
          title="Alertas"
          link="/monitoring/alerts"
          icon={<CampaignRoundedIcon />}
          selected={location.pathname === '/monitoring/alerts'}
        />
      )}

      {showMonitoring && showForwarder && (
        <MenuItem
          title="Retransmisión"
          link="/monitoring/forwarder"
          icon={<SyncAltIcon />}
          selected={location.pathname === '/monitoring/forwarder'}
        />
      )}
    </List>
  );
};

MonitoringMenu.desktopDrawerWidth = COMPACT_DESKTOP_DRAWER_WIDTH;
MonitoringMenu.compactDesktopMenu = true;

export default MonitoringMenu;
