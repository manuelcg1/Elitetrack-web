import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { CircularProgress, Box } from '@mui/material';
import { useEffectAsync } from './reactHelper';
import { devicesActions } from './store';
import { generateLoginToken } from './common/components/NativeInterface';
import { useLocalization } from './common/components/LocalizationProvider';
import fetchOrThrow from './common/util/fetchOrThrow';
import MenuRoute from './common/components/MenuRoute';

// ── Carga inmediata — rutas críticas del flujo inicial ────────────────────────
import LoginPage from './login/LoginPage';
import RegisterPage from './login/RegisterPage';
import ResetPasswordPage from './login/ResetPasswordPage';
import ChangeServerPage from './login/ChangeServerPage';
import App from './App';
import MainPage from './main/MainPage';
import Loader from './common/components/Loader';

// ── Lazy — solo se cargan cuando el usuario navega a esa ruta ─────────────────

// Otras rutas
const PositionPage = lazy(() => import('./other/PositionPage'));
const NetworkPage = lazy(() => import('./other/NetworkPage'));
const EventPage = lazy(() => import('./other/EventPage'));
const ReplayPage = lazy(() => import('./other/ReplayPage'));
const GeofencesPage = lazy(() => import('./other/GeofencesPage'));

// Reportes
const LatestPositionReportPage = lazy(() => import('./reports/LatestPositionReportPage'));
const CombinedReportPage = lazy(() => import('./reports/CombinedReportPage'));
const PositionsReportPage = lazy(() => import('./reports/PositionsReportPage'));
const EventReportPage = lazy(() => import('./reports/EventReportPage'));
const GeofenceReportPage = lazy(() => import('./reports/GeofenceReportPage'));
const TripReportPage = lazy(() => import('./reports/TripReportPage'));
const StopReportPage = lazy(() => import('./reports/StopReportPage'));
const SummaryReportPage = lazy(() => import('./reports/SummaryReportPage'));
const ChartReportPage = lazy(() => import('./reports/ChartReportPage'));
const StatisticsPage = lazy(() => import('./reports/StatisticsPage'));
const ScheduledPage = lazy(() => import('./reports/ScheduledPage'));
const LogsPage = lazy(() => import('./reports/LogsPage'));
const AuditPage = lazy(() => import('./reports/AuditPage'));
const RolesPage = lazy(() => import('./settings/RolesPage'));

// Ajustes
const ServerPage = lazy(() => import('./settings/ServerPage'));
const UsersPage = lazy(() => import('./settings/UsersPage'));
const DevicePage = lazy(() => import('./settings/DevicePage'));
const UserPage = lazy(() => import('./settings/UserPage'));
const NotificationsPage = lazy(() => import('./settings/NotificationsPage'));
const NotificationPage = lazy(() => import('./settings/NotificationPage'));
const GroupsPage = lazy(() => import('./groups/GroupsPage'));
const GroupPage = lazy(() => import('./settings/GroupPage'));
const DriversPage = lazy(() => import('./settings/DriversPage'));
const DriverPage = lazy(() => import('./settings/DriverPage'));
const CalendarsPage = lazy(() => import('./settings/CalendarsPage'));
const CalendarPage = lazy(() => import('./settings/CalendarPage'));
const ComputedAttributesPage = lazy(() => import('./settings/ComputedAttributesPage'));
const ComputedAttributePage = lazy(() => import('./settings/ComputedAttributePage'));
const MaintenancesPage = lazy(() => import('./settings/MaintenancesPage'));
const MaintenancePage = lazy(() => import('./settings/MaintenancePage'));
const CommandsPage = lazy(() => import('./settings/CommandsPage'));
const CommandPage = lazy(() => import('./settings/CommandPage'));
const DevicesPage = lazy(() => import('./settings/DevicesPage'));
const DeviceConnectionsPage = lazy(() => import('./settings/DeviceConnectionsPage'));
const DeviceForwardServersPage = lazy(() => import('./settings/DeviceForwardServersPage'));
const GroupConnectionsPage = lazy(() => import('./settings/GroupConnectionsPage'));
const UserConnectionsPage = lazy(() => import('./settings/UserConnectionsPage'));
const GeofencePage = lazy(() => import('./settings/GeofencePage'));
const PreferencesPage = lazy(() => import('./settings/PreferencesPage'));
const AccumulatorsPage = lazy(() => import('./settings/AccumulatorsPage'));
const CommandDevicePage = lazy(() => import('./settings/CommandDevicePage'));
const CommandGroupPage = lazy(() => import('./settings/CommandGroupPage'));
const SharePage = lazy(() => import('./settings/SharePage'));
const AnnouncementPage = lazy(() => import('./settings/AnnouncementPage'));
const TelegramIntegrationPage = lazy(() => import('./settings/TelegramIntegrationPage'));
const DeviceRetentionPage = lazy(() => import('./settings/DeviceRetentionPage'));

const MonitoringHealthPage = lazy(() => import('./monitoring/MonitoringHealthPage'));
const MonitoringMantenimientoPage = lazy(() => import('./monitoring/MonitoringMantenimientoPage'));
const MonitoringAlertsPage = lazy(() => import('./monitoring/MonitoringAlertsPage'));
const InventarioPage = lazy(() => import('./gestion/inventario/InventarioPage'));
const SimPage = lazy(() => import('./gestion/sim/SimPage'));
const DocumentosPage = lazy(() => import('./gestion/documentos/DocumentosPage'));
const GestionInicio = lazy(() => import('./gestion/GestionInicio'));
const ForwarderPage = lazy(() => import('./monitoring/forwarder/ForwarderPage'));

// ── Fallback de carga ─────────────────────────────────────────────────────────
const PageLoader = () => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100%',
      minHeight: '200px',
    }}
  >
    <CircularProgress size={32} thickness={3} />
  </Box>
);

const canEditMenu = (user, hasMenu, key) => hasMenu(key) && user.menuAccess?.[key] !== 'view';

// Páginas de Ajustes que también se abren desde otros módulos o desde «Cuenta».
const allowSettings = (pathname, user, hasMenu) =>
  pathname === `/settings/user/${user.id}` ||
  pathname.startsWith('/settings/preferences') ||
  (canEditMenu(user, hasMenu, 'geofences') && /^\/settings\/geofence(\/|$)/.test(pathname)) ||
  (canEditMenu(user, hasMenu, 'vehicles') &&
    /^\/settings\/(device|group|accumulators|command)(\/|$)/.test(pathname));

const Navigation = () => {
  const dispatch = useDispatch();
  const { setLocalLanguage } = useLocalization();
  const [searchParams, setSearchParams] = useSearchParams();

  const hasQueryParams = ['locale', 'token', 'uniqueId', 'openid'].some((key) =>
    searchParams.has(key),
  );

  useEffectAsync(async () => {
    if (!hasQueryParams) return;

    const newParams = new URLSearchParams(searchParams);

    if (searchParams.has('locale')) {
      setLocalLanguage(searchParams.get('locale'));
      newParams.delete('locale');
    }
    if (searchParams.has('token')) {
      const token = searchParams.get('token');
      await fetch(`/api/session?token=${encodeURIComponent(token)}`);
      newParams.delete('token');
    }
    if (searchParams.has('uniqueId')) {
      const response = await fetchOrThrow(`/api/devices?uniqueId=${searchParams.get('uniqueId')}`);
      const items = await response.json();
      if (items.length > 0) {
        dispatch(devicesActions.selectId(items[0].id));
      }
      newParams.delete('uniqueId');
    }
    if (searchParams.has('openid')) {
      if (searchParams.get('openid') === 'success') {
        generateLoginToken();
      }
      newParams.delete('openid');
    }

    setSearchParams(newParams, { replace: true });
  }, [hasQueryParams, searchParams, setSearchParams]);

  if (hasQueryParams) return <Loader />;

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/change-server" element={<ChangeServerPage />} />

        <Route path="/" element={<App />}>
          <Route index element={<MainPage />} />

          <Route path="position/:id" element={<PositionPage />} />
          <Route path="network/:positionId" element={<NetworkPage />} />
          <Route path="event/:id" element={<EventPage />} />
          <Route path="alert-event/:id" element={<EventPage alert />} />
          <Route path="replay" element={<ReplayPage />} />
          <Route element={<MenuRoute keys={['geofences']} />}>
            <Route path="geofences" element={<GeofencesPage />} />
          </Route>
          <Route element={<MenuRoute keys={['monitoring']} />}>
            <Route path="monitoring/health" element={<MonitoringHealthPage />} />
            <Route path="monitoring/mantenimiento" element={<MonitoringMantenimientoPage />} />
            <Route path="monitoring/forwarder" element={<ForwarderPage />} />
          </Route>
          <Route element={<MenuRoute keys={['alerts']} />}>
            <Route path="monitoring/alerts" element={<MonitoringAlertsPage />} />
          </Route>
          <Route element={<MenuRoute keys={['gestion']} />}>
            <Route path="gestion" element={<GestionInicio />} />
            <Route path="gestion/inventario" element={<InventarioPage />} />
            <Route path="gestion/sim" element={<SimPage />} />
            <Route path="gestion/documentos" element={<DocumentosPage />} />
          </Route>
          {/* El inventario antiguo de Monitoreo pasó a Gestión */}
          <Route
            path="monitoring/gps-inventory/*"
            element={<Navigate to="/gestion/inventario" replace />}
          />
          <Route path="roles" element={<MenuRoute keys={['roles']} />}>
            <Route index element={<Navigate to="rol" replace />} />
            <Route path="rol" element={<RolesPage />} />
          </Route>

          <Route path="settings" element={<MenuRoute keys={['settings']} allow={allowSettings} />}>
            <Route path=":type/:id/share" element={<SharePage />} />
            <Route path="accumulators/:deviceId" element={<AccumulatorsPage />} />
            <Route path="announcement" element={<AnnouncementPage />} />
            <Route path="calendars" element={<CalendarsPage />} />
            <Route path="calendar/:id" element={<CalendarPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="commands" element={<CommandsPage />} />
            <Route path="command/:id" element={<CommandPage />} />
            <Route path="command" element={<CommandPage />} />
            <Route path="attributes" element={<ComputedAttributesPage />} />
            <Route path="attribute/:id" element={<ComputedAttributePage />} />
            <Route path="attribute" element={<ComputedAttributePage />} />
            <Route path="devices" element={<DevicesPage />} />
            <Route path="device/:id/connections" element={<DeviceConnectionsPage />} />
            <Route path="device/:id/servers" element={<DeviceForwardServersPage />} />
            <Route path="device/:id/command" element={<CommandDevicePage />} />
            <Route path="device/:id" element={<DevicePage />} />
            <Route path="device" element={<DevicePage />} />
            <Route path="drivers" element={<DriversPage />} />
            <Route path="driver/:id" element={<DriverPage />} />
            <Route path="driver" element={<DriverPage />} />
            <Route path="geofence/:id" element={<GeofencePage />} />
            <Route path="geofence" element={<GeofencePage />} />
            <Route path="groups" element={<GroupsPage />} />
            <Route path="group/:id/connections" element={<GroupConnectionsPage />} />
            <Route path="group/:id/command" element={<CommandGroupPage />} />
            <Route path="group/:id" element={<GroupPage />} />
            <Route path="group" element={<GroupPage />} />
            <Route path="maintenances" element={<MaintenancesPage />} />
            <Route path="maintenance/:id" element={<MaintenancePage />} />
            <Route path="maintenance" element={<MaintenancePage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="notification/:id" element={<NotificationPage />} />
            <Route path="notification" element={<NotificationPage />} />
            <Route path="preferences" element={<PreferencesPage />} />
            <Route path="server" element={<ServerPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="integrations/telegram" element={<TelegramIntegrationPage />} />
            <Route path="retention" element={<DeviceRetentionPage />} />
            <Route path="user/:id/connections" element={<UserConnectionsPage />} />
            <Route path="user/:id" element={<UserPage />} />
            <Route path="user" element={<UserPage />} />
          </Route>

          <Route path="reports" element={<MenuRoute keys={['reports']} />}>
            <Route path="latest" element={<LatestPositionReportPage />} />
            <Route path="combined" element={<CombinedReportPage />} />
            <Route path="chart" element={<ChartReportPage />} />
            <Route path="events" element={<EventReportPage />} />
            <Route path="geofences" element={<GeofenceReportPage />} />
            <Route path="route" element={<PositionsReportPage />} />
            <Route path="stops" element={<StopReportPage />} />
            <Route path="summary" element={<SummaryReportPage />} />
            <Route path="trips" element={<TripReportPage />} />
            <Route path="scheduled" element={<ScheduledPage />} />
            <Route path="statistics" element={<StatisticsPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="logs" element={<LogsPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
};

export default Navigation;
