import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import SyncAltIcon from '@mui/icons-material/SyncAlt';
<<<<<<< HEAD
=======
import EngineeringIcon from '@mui/icons-material/Engineering';
>>>>>>> feature/gestion-inventario

import { useLocation } from 'react-router-dom';

import SideMenu from '../common/components/SideMenu';
import { useMenuAccess } from '../common/util/permissions';
import { COMPACT_DESKTOP_DRAWER_WIDTH } from '../common/theme/navigation';

const MonitoringMenu = () => {
  const location = useLocation();
  const showMonitoring = useMenuAccess('monitoring');
  const showHealth = useMenuAccess('monitoring.health');
  const showForwarder = useMenuAccess('monitoring.forwarder');
  const showAlerts = useMenuAccess('alerts');

  // Mantenimiento, Inventario GPS y Servidor se ocultan de forma temporal; sus rutas siguen activas.
  const item = (key, title, link, icon) => ({
    key,
    title,
    link,
    icon,
    selected: location.pathname === link,
  });

  const sections = [
    {
      key: 'monitoring',
      items: [
        showMonitoring &&
          showHealth &&
          item('health', 'Salud GPS', '/monitoring/health', <MonitorHeartIcon />),
        showAlerts && item('alerts', 'Alertas', '/monitoring/alerts', <CampaignRoundedIcon />),
        showMonitoring &&
          showForwarder &&
          item('forwarder', 'Retransmisión', '/monitoring/forwarder', <SyncAltIcon />),
      ].filter(Boolean),
    },
  ];

<<<<<<< HEAD
  return <SideMenu sections={sections} />;
=======
      <MenuItem
        title="Alertas"
        link="/monitoring/alerts"
        icon={<CampaignRoundedIcon />}
        selected={location.pathname === '/monitoring/alerts'}
      />

      <MenuItem
        title="Retransmisión"
        link="/monitoring/forwarder"
        icon={<SyncAltIcon />}
        selected={location.pathname === '/monitoring/forwarder'}
      />

      <MenuItem
        title="Servidor"
        link="/monitoring/server"
        icon={<StorageIcon />}
        selected={location.pathname === '/monitoring/server'}
      />
    </List>
  );
>>>>>>> feature/gestion-inventario
};

MonitoringMenu.desktopDrawerWidth = COMPACT_DESKTOP_DRAWER_WIDTH;
MonitoringMenu.compactDesktopMenu = true;
MonitoringMenu.icon = MonitorHeartIcon;

export default MonitoringMenu;
