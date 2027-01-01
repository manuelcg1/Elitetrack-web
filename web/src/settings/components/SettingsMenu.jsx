import TuneIcon from '@mui/icons-material/Tune';
import DrawIcon from '@mui/icons-material/Draw';
import NotificationsIcon from '@mui/icons-material/Notifications';
import FolderIcon from '@mui/icons-material/Folder';
import PersonIcon from '@mui/icons-material/Person';
import SettingsIcon from '@mui/icons-material/Settings';
import BuildIcon from '@mui/icons-material/Build';
import PeopleIcon from '@mui/icons-material/People';
import TodayIcon from '@mui/icons-material/Today';
import SendIcon from '@mui/icons-material/Send';
import DnsIcon from '@mui/icons-material/Dns';
import HelpIcon from '@mui/icons-material/Help';
import PaymentIcon from '@mui/icons-material/Payment';
import CampaignIcon from '@mui/icons-material/Campaign';
import CalculateIcon from '@mui/icons-material/Calculate';
import TelegramIcon from '@mui/icons-material/Telegram';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { hasMenuKey } from '../../common/util/screens';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useAdministrator, useManager, useRestriction } from '../../common/util/permissions';
import useFeatures from '../../common/util/useFeatures';
import SideMenu from '../../common/components/SideMenu';
import { COMPACT_DESKTOP_DRAWER_WIDTH } from '../../common/theme/navigation';
import fetchOrThrow from '../../common/util/fetchOrThrow';

// Geocercas y carpetas creadas por usuarios que ningún administrador ha revisado.
const useGeofenceReviewPending = (admin) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!admin) return undefined;
    let active = true;
    const load = () =>
      fetchOrThrow('/api/geofences/review-pending')
        .then((response) => response.json())
        .then((data) => active && setCount(data.geofences + data.folders))
        .catch(() => {});
    load();
    window.addEventListener('geofences-reviewed', load);
    return () => {
      active = false;
      window.removeEventListener('geofences-reviewed', load);
    };
  }, [admin]);
  return count;
};

const SettingsMenu = () => {
  const t = useTranslation();
  const location = useLocation();

  const readonly = useRestriction('readonly');
  const admin = useAdministrator();
  const manager = useManager();
  const userId = useSelector((state) => state.session.user.id);
  const supportLink = useSelector((state) => state.session.server.attributes.support);
  const billingLink = useSelector((state) => state.session.user.attributes.billingLink);

  const features = useFeatures();
  const user = useSelector((state) => state.session.user);
  const screen = (key) => hasMenuKey(user, `settings.${key}`);

  const reviewPending = useGeofenceReviewPending(admin);

  const path = location.pathname;
  const item = (key, title, link, icon, selected = path === link, badge = 0) => ({
    key,
    title,
    link,
    icon,
    selected,
    badge,
  });

  const sections = [
    {
      key: 'account',
      title: 'Mi cuenta',
      items: [
        item('preferences', t('sharedPreferences'), '/settings/preferences', <TuneIcon />),
        !readonly &&
          screen('notifications') &&
          item(
            'notifications',
            t('sharedNotifications'),
            '/settings/notifications',
            <NotificationsIcon />,
            path.startsWith('/settings/notification'),
          ),
        !readonly && item('user', t('settingsUser'), `/settings/user/${userId}`, <PersonIcon />),
        billingLink && item('billing', t('userBilling'), billingLink, <PaymentIcon />, false),
        supportLink && item('support', t('settingsSupport'), supportLink, <HelpIcon />, false),
      ],
    },
    {
      key: 'fleet',
      title: 'Flota',
      items: readonly
        ? []
        : [
            screen('devices') &&
              item(
                'devices',
                t('deviceTitle'),
                '/settings/devices',
                <DnsIcon />,
                path.startsWith('/settings/device'),
              ),
            item(
              'geofences',
              t('sharedGeofences'),
              '/geofences',
              <DrawIcon />,
              path.startsWith('/settings/geofence'),
              reviewPending,
            ),
            !features.disableGroups &&
              screen('groups') &&
              item(
                'groups',
                t('settingsGroups'),
                '/settings/groups',
                <FolderIcon />,
                path.startsWith('/settings/group'),
              ),
            !features.disableDrivers &&
              screen('drivers') &&
              item(
                'drivers',
                t('sharedDrivers'),
                '/settings/drivers',
                <PersonIcon />,
                path.startsWith('/settings/driver'),
              ),
            !features.disableCalendars &&
              screen('calendars') &&
              item(
                'calendars',
                t('sharedCalendars'),
                '/settings/calendars',
                <TodayIcon />,
                path.startsWith('/settings/calendar'),
              ),
            !features.disableComputedAttributes &&
              screen('attributes') &&
              item(
                'attributes',
                t('sharedComputedAttributes'),
                '/settings/attributes',
                <CalculateIcon />,
                path.startsWith('/settings/attribute'),
              ),
            !features.disableMaintenance &&
              screen('maintenance') &&
              item(
                'maintenance',
                t('sharedMaintenance'),
                '/settings/maintenances',
                <BuildIcon />,
                path.startsWith('/settings/maintenance'),
              ),
            !features.disableSavedCommands &&
              screen('commands') &&
              item(
                'commands',
                t('sharedSavedCommands'),
                '/settings/commands',
                <SendIcon />,
                path.startsWith('/settings/command'),
              ),
          ],
    },
    {
      key: 'admin',
      title: 'Administración',
      items: manager
        ? [
            item(
              'announcement',
              t('serverAnnouncement'),
              '/settings/announcement',
              <CampaignIcon />,
            ),
            admin && item('server', t('settingsServer'), '/settings/server', <SettingsIcon />),
            admin &&
              item(
                'telegram',
                'Integraciones · Telegram',
                '/settings/integrations/telegram',
                <TelegramIcon />,
              ),
            admin &&
              item('retention', 'Retención de datos', '/settings/retention', <DeleteSweepIcon />),
            screen('users') &&
              item(
                'users',
                t('settingsUsers'),
                '/settings/users',
                <PeopleIcon />,
                path.startsWith('/settings/user') && path !== `/settings/user/${userId}`,
              ),
          ]
        : [],
    },
  ].map((section) => ({ ...section, items: section.items.filter(Boolean) }));

  return <SideMenu sections={sections} />;
};

SettingsMenu.desktopDrawerWidth = COMPACT_DESKTOP_DRAWER_WIDTH;
SettingsMenu.compactDesktopMenu = true;
SettingsMenu.icon = SettingsIcon;

export default SettingsMenu;
