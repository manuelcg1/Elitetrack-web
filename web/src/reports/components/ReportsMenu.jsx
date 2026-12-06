import StarIcon from '@mui/icons-material/Star';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import DescriptionIcon from '@mui/icons-material/Description';
import TimelineIcon from '@mui/icons-material/Timeline';
import PauseCircleFilledIcon from '@mui/icons-material/PauseCircleFilled';
import PlayCircleFilledIcon from '@mui/icons-material/PlayCircleFilled';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import PlaceIcon from '@mui/icons-material/Place';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import BarChartIcon from '@mui/icons-material/BarChart';
import RouteIcon from '@mui/icons-material/Route';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import NotesIcon from '@mui/icons-material/Notes';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { hasMenuKey } from '../../common/util/screens';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useAdministrator, useRestriction } from '../../common/util/permissions';
import SideMenu from '../../common/components/SideMenu';
import { COMPACT_DESKTOP_DRAWER_WIDTH } from '../../common/theme/navigation';

const ReportsMenu = () => {
  const t = useTranslation();
  const location = useLocation();

  const admin = useAdministrator();
  const readonly = useRestriction('readonly');
  const user = useSelector((state) => state.session.user);
  const screen = (key) => hasMenuKey(user, `reports.${key}`);

  const buildLink = (path) => {
    const sourceParams = new URLSearchParams(location.search);
    const deviceIds = sourceParams.getAll('deviceId');
    const groupIds = sourceParams.getAll('groupId');
    if (!deviceIds.length && !groupIds.length) {
      return path;
    }
    const params = new URLSearchParams();
    if (path === '/reports/chart' || path === '/reports/route' || path === '/replay') {
      const [firstDeviceId] = deviceIds;
      if (firstDeviceId != null) {
        params.append('deviceId', firstDeviceId);
      }
    } else {
      deviceIds.forEach((deviceId) => params.append('deviceId', deviceId));
      groupIds.forEach((groupId) => params.append('groupId', groupId));
    }
    const search = params.toString();
    return search ? `${path}?${search}` : path;
  };

  // Los reportes por vehículo conservan la selección del filtro al cambiar de reporte.
  const item = (key, title, path, icon, keepFilter = true) =>
    screen(key) && {
      key,
      title,
      link: keepFilter ? buildLink(path) : path,
      icon,
      selected: location.pathname === path,
    };

  const sections = [
    {
      key: 'location',
      title: 'Ubicación',
      items: [
        item('latest', t('reportLatestPosition'), '/reports/latest', <MyLocationIcon />),
        item('route', t('reportPositions'), '/reports/route', <TimelineIcon />),
        item('replay', t('reportReplay'), '/replay', <RouteIcon />),
      ],
    },
    {
      key: 'activity',
      title: 'Actividad',
      items: [
        item('combined', t('reportCombined'), '/reports/combined', <StarIcon />),
        item('events', t('reportEvents'), '/reports/events', <NotificationsActiveIcon />),
        item('geofences', t('sharedGeofences'), '/reports/geofences', <PlaceIcon />),
        item('trips', t('reportTrips'), '/reports/trips', <PlayCircleFilledIcon />),
        item('stops', t('reportStops'), '/reports/stops', <PauseCircleFilledIcon />),
      ],
    },
    {
      key: 'analysis',
      title: 'Análisis',
      items: [
        item('summary', t('reportSummary'), '/reports/summary', <FormatListBulletedIcon />),
        item('chart', t('reportChart'), '/reports/chart', <TrendingUpIcon />),
      ],
    },
    {
      key: 'management',
      title: 'Gestión',
      items: [
        item('logs', t('sharedLogs'), '/reports/logs', <NotesIcon />, false),
        !readonly &&
          item('scheduled', t('reportScheduled'), '/reports/scheduled', <EventRepeatIcon />, false),
        admin &&
          item('statistics', t('statisticsTitle'), '/reports/statistics', <BarChartIcon />, false),
        admin && item('audit', t('reportAudit'), '/reports/audit', <VerifiedUserIcon />, false),
      ],
    },
  ].map((section) => ({ ...section, items: section.items.filter(Boolean) }));

  return <SideMenu sections={sections} />;
};

ReportsMenu.desktopDrawerWidth = COMPACT_DESKTOP_DRAWER_WIDTH;
ReportsMenu.compactDesktopMenu = true;
ReportsMenu.icon = DescriptionIcon;

export default ReportsMenu;
