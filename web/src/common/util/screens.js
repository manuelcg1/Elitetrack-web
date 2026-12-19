// Pantalla del rol (módulo.pantalla) que corresponde a cada ruta.
const screenRoutes = [
  [/^\/reports\/latest/, 'reports.latest'],
  [/^\/reports\/combined/, 'reports.combined'],
  [/^\/reports\/events/, 'reports.events'],
  [/^\/reports\/geofences/, 'reports.geofences'],
  [/^\/reports\/trips/, 'reports.trips'],
  [/^\/reports\/stops/, 'reports.stops'],
  [/^\/reports\/summary/, 'reports.summary'],
  [/^\/reports\/chart/, 'reports.chart'],
  [/^\/reports\/route/, 'reports.route'],
  [/^\/reports\/logs/, 'reports.logs'],
  [/^\/reports\/scheduled/, 'reports.scheduled'],
  [/^\/reports\/statistics/, 'reports.statistics'],
  [/^\/reports\/audit/, 'reports.audit'],
  [/^\/monitoring\/health/, 'monitoring.health'],
  [/^\/monitoring\/forwarder/, 'monitoring.forwarder'],
  [/^\/settings\/notification/, 'settings.notifications'],
  [/^\/settings\/device/, 'settings.devices'],
  [/^\/settings\/group/, 'settings.groups'],
  [/^\/settings\/driver/, 'settings.drivers'],
  [/^\/settings\/calendar/, 'settings.calendars'],
  [/^\/settings\/attribute/, 'settings.attributes'],
  [/^\/settings\/maintenance/, 'settings.maintenance'],
  [/^\/settings\/command/, 'settings.commands'],
  [/^\/settings\/user/, 'settings.users'],
  [/^\/gestion\/inventario/, 'gestion.inventario'],
  [/^\/gestion\/sim/, 'gestion.sim'],
  [/^\/gestion\/documentos/, 'gestion.documentos'],
];

export const screenForPath = (pathname) =>
  screenRoutes.find(([pattern]) => pattern.test(pathname))?.[1] || null;

export const hasMenuKey = (user, key) => user?.menuKeys?.includes(key) ?? !!user?.administrator;

const reportPaths = [
  ['latest', '/reports/latest'],
  ['combined', '/reports/combined'],
  ['events', '/reports/events'],
  ['geofences', '/reports/geofences'],
  ['trips', '/reports/trips'],
  ['stops', '/reports/stops'],
  ['summary', '/reports/summary'],
  ['chart', '/reports/chart'],
  ['replay', '/replay'],
  ['route', '/reports/route'],
  ['logs', '/reports/logs'],
  ['scheduled', '/reports/scheduled'],
  ['statistics', '/reports/statistics'],
  ['audit', '/reports/audit'],
];

// Primera pantalla habilitada del módulo, para los accesos directos de la navegación.
export const firstReportPath = (user) =>
  (reportPaths.find(([key]) => hasMenuKey(user, `reports.${key}`)) || reportPaths[0])[1];

export const firstMonitoringPath = (user) =>
  hasMenuKey(user, 'monitoring.health') ? '/monitoring/health' : '/monitoring/forwarder';

const gestionPaths = [
  ['inventario', '/gestion/inventario'],
  ['sim', '/gestion/sim'],
  ['documentos', '/gestion/documentos'],
];

// Primera pantalla de Gestión que el rol permite. Un usuario de cliente solo tiene Documentos.
export const firstGestionPath = (user, esCliente) =>
  gestionPaths.find(
    ([key]) => (!esCliente || key === 'documentos') && hasMenuKey(user, `gestion.${key}`),
  )?.[1] || null;
