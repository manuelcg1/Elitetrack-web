import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControl,
  FormControlLabel,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import DesktopWindowsOutlinedIcon from '@mui/icons-material/DesktopWindowsOutlined';
import LockIcon from '@mui/icons-material/Lock';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import TelegramIcon from '@mui/icons-material/Telegram';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import DownloadIcon from '@mui/icons-material/Download';
import EditIcon from '@mui/icons-material/Edit';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import MapIcon from '@mui/icons-material/Map';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import SaveIcon from '@mui/icons-material/Save';
import SearchIcon from '@mui/icons-material/Search';
import SpeedIcon from '@mui/icons-material/Speed';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

import PageLayout from '../common/components/PageLayout';
import MonitoringMenu from './MonitoringMenu';
import exportExcel from '../common/util/exportExcel';
import fetchOrThrow from '../common/util/fetchOrThrow';
import useCompactTableStyles from '../common/theme/compactTableStyles';
import { useMenuAccess, useMenuEdit, useRestriction } from '../common/util/permissions';
import { iconByType, severityColors } from '../common/components/AlertPopupStack';
import AlertAttendPanel from './alerts/AlertAttendPanel';
import AlertEventCard from './alerts/AlertEventCard';
import EmptyState from '../common/components/EmptyState';
import FilterBar from '../common/components/FilterBar';
import PersonCell from '../common/components/PersonCell';
import SectionHeader from '../common/components/SectionHeader';
import SeverityMark from '../common/components/SeverityMark';
import StatusPill from '../common/components/StatusPill';

const alertTypes = [
  { value: 'speed', label: 'Exceso de velocidad' },
  { value: 'geofenceEnter', label: 'Ingreso a geocerca' },
  { value: 'geofenceExit', label: 'Salida de geocerca' },
  { value: 'batteryLow', label: 'Batería baja' },
  { value: 'powerCut', label: 'Energía desconectada' },
  { value: 'ignitionOn', label: 'Ignición encendida' },
  { value: 'ignitionOff', label: 'Ignición apagada' },
  { value: 'stoppedTooLong', label: 'Detenido demasiado tiempo' },
  { value: 'deviceMoving', label: 'Movimiento detectado' },
  { value: 'hardAcceleration', label: 'Aceleración brusca' },
  { value: 'hardBraking', label: 'Frenado brusco' },
  { value: 'hardCornering', label: 'Giro brusco' },
];

const severities = [
  { value: 'low', label: 'Baja', color: 'success' },
  { value: 'medium', label: 'Media', color: 'info' },
  { value: 'high', label: 'Alta', color: 'warning' },
  { value: 'critical', label: 'Crítica', color: 'error' },
];

const operators = [
  { value: 'greaterThan', label: 'Mayor que' },
  { value: 'greaterOrEqual', label: 'Mayor o igual' },
  { value: 'lessThan', label: 'Menor que' },
  { value: 'lessOrEqual', label: 'Menor o igual' },
];

const notificationChannels = [
  { key: 'platform', label: 'Plataforma', icon: DesktopWindowsOutlinedIcon },
  {
    key: 'bell',
    label: 'Campana del mapa',
    icon: NotificationsActiveOutlinedIcon,
    color: '#F59E0B',
  },
  { key: 'telegram', label: 'Telegram', icon: TelegramIcon, color: '#229ED9' },
  { key: 'push', label: 'Push', icon: PhoneIphoneIcon, color: '#7C3AED' },
  { key: 'whatsapp', label: 'WhatsApp', icon: WhatsAppIcon, color: '#25D366', paid: true },
];

// Canales que se envían a los destinatarios elegidos (los demás se ven en la plataforma).
const recipientChannels = ['telegram', 'push', 'whatsapp'];

// WhatsApp tiene costo: como máximo un mensaje por vehículo cada este intervalo (el servidor lo aplica).
const whatsappIntervals = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hora' },
  { value: 120, label: '2 horas' },
];
const defaultWhatsappInterval = 30;
const getWhatsappInterval = (attributes) => {
  const value = Number(attributes?.whatsappIntervalMinutes);
  return whatsappIntervals.some((option) => option.value === value)
    ? value
    : defaultWhatsappInterval;
};
const whatsappIntervalLabel = (attributes) =>
  whatsappIntervals.find((option) => option.value === getWhatsappInterval(attributes)).label;

const joinNames = (names) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0];

// Estado de un destinatario en un canal o en su acceso: misma forma y tamaño en todo el asistente.
const StatusChip = ({ icon: Icon, color, label }) => (
  <Chip
    size="small"
    color={color}
    variant="outlined"
    icon={Icon ? <Icon sx={{ fontSize: '14px !important' }} /> : undefined}
    label={label}
    sx={{ fontWeight: 700, maxWidth: '100%' }}
  />
);

const PushChip = ({ devices }) => (
  <StatusChip
    icon={PhoneIphoneIcon}
    color={devices ? 'success' : 'warning'}
    label={devices ? `App en ${devices} ${devices === 1 ? 'equipo' : 'equipos'}` : 'Sin app'}
  />
);

const WhatsAppChip = ({ phone }) => (
  <StatusChip
    icon={WhatsAppIcon}
    color={phone ? 'success' : 'warning'}
    label={phone || 'Sin teléfono'}
  />
);

const PaidTag = () => (
  <Chip
    size="small"
    label="Con costo"
    sx={{
      height: 18,
      fontSize: 10.5,
      fontWeight: 800,
      textTransform: 'uppercase',
      letterSpacing: '.02em',
      bgcolor: 'rgba(251, 191, 36, 0.22)',
      color: 'warning.dark',
    }}
  />
);

const TelegramChip = ({ linked }) => (
  <StatusChip
    icon={TelegramIcon}
    color={linked ? 'success' : 'warning'}
    label={linked ? 'Telegram' : 'Sin Telegram'}
  />
);

const AccessChip = ({ access, hasTargets }) => {
  if (!access) return null;
  if (access.admin) {
    return <StatusChip icon={CheckIcon} color="default" label="Administrador · ve todo" />;
  }
  if (access.label) {
    return (
      <StatusChip
        icon={LockIcon}
        color={access.blocked ? 'error' : 'warning'}
        label={access.label}
      />
    );
  }
  return (
    <StatusChip
      icon={CheckIcon}
      color="success"
      label={hasTargets ? 'Ve los vehículos de la alerta' : 'Recibe de sus vehículos asignados'}
    />
  );
};

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

const avatarColors = ['#0F766E', '#2563EB', '#9333EA', '#EA580C', '#DB2777', '#0891B2', '#4D7C0F'];
const avatarColor = (id) => avatarColors[Math.abs(Number(id) || 0) % avatarColors.length];

const channelHints = {
  platform: 'Ventana emergente en el mapa y registro en Alertas',
  bell: 'Queda en la lista de la campana del mapa (últimas 24 h)',
  telegram: 'Mensaje al chat vinculado del usuario',
  push: 'Notificación al celular con la app',
  whatsapp: 'Mensaje al teléfono registrado del usuario',
};

const normalizeNotificationChannels = (value) => {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((channel) => channel.trim())
      .filter(Boolean);
  }
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .filter(([, enabled]) => enabled)
      .map(([channel]) => channel);
  }
  return ['platform'];
};

const steps = ['Información', 'Condición', 'Destinos', 'Notificaciones', 'Resumen'];
const eventPollInterval = 30000;
const eventPageSize = 200;
const filterControlHeight = 48;
const filterControlStyles = {
  alignItems: 'start',
  '& .MuiFormControl-root': {
    minWidth: 0,
  },
  '& .MuiOutlinedInput-root': {
    height: filterControlHeight,
  },
  '& .MuiAutocomplete-inputRoot': {
    height: `${filterControlHeight}px !important`,
    flexWrap: 'nowrap',
  },
};

// Fecha local en formato de <input type="date">, hace `daysAgo` días.
const dateInputValue = (daysAgo = 0) =>
  new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');

const defaultHistoryFilters = () => ({
  from: dateInputValue(7),
  to: dateInputValue(0),
  type: 'all',
  status: 'all',
  severity: 'all',
  target: null,
});

const emptyAlert = {
  name: '',
  type: 'speed',
  description: '',
  severity: 'medium',
  active: true,
  limitValue: 90,
  unit: 'km/h',
  operator: 'greaterThan',
  deviceIds: [],
  groupIds: [],
  geofenceIds: [],
  geofenceGroupIds: [],
  recipientIds: [],
  attributes: {
    minimumDuration: '',
    resolveThreshold: '',
    notifications: ['platform'],
  },
};

const optionKey = (option) => `${option.kind}:${option.id}`;

const isGeofenceTransition = (type) => ['geofenceEnter', 'geofenceExit'].includes(type);
const isConditionlessAlert = (type) => isGeofenceTransition(type) || type === 'powerCut';

const getTypeLabel = (value) => {
  const normalizedValue = value === 'lowBattery' ? 'batteryLow' : value;
  return alertTypes.find((type) => type.value === normalizedValue)?.label || value || '-';
};
const getSeverity = (value) =>
  severities.find((severity) => severity.value === value) || severities[1];
const statusLabels = {
  open: 'Abierta',
  acknowledged: 'Atendida',
  resolved: 'Resuelta',
  dismissed: 'Descartada',
};

const statusColors = {
  open: 'warning',
  acknowledged: 'info',
  resolved: 'success',
  dismissed: 'default',
};

const formatDateTime = (value) => {
  if (!value) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return date
    .toLocaleString('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    .replace(',', '');
};

const relativeTime = (value) => {
  if (!value) {
    return '-';
  }
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 1) {
    return 'Hace menos de 1 min';
  }
  if (minutes < 60) {
    return `Hace ${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `Hace ${hours} h`;
  }
  return `Hace ${Math.floor(hours / 24)} d`;
};

const hasEventLocation = (event) =>
  event.latitude != null &&
  event.longitude != null &&
  event.latitude !== '' &&
  event.longitude !== '' &&
  Number.isFinite(Number(event.latitude)) &&
  Number.isFinite(Number(event.longitude));

const eventLocation = (event) => {
  if (event.address) {
    return event.address;
  }
  if (hasEventLocation(event)) {
    return `${Number(event.latitude).toFixed(5)}, ${Number(event.longitude).toFixed(5)}`;
  }
  return 'Sin ubicación';
};

const eventIcon = (type) => {
  const Icon = iconByType[type] || (type === 'speed' ? SpeedIcon : WarningAmberIcon);
  return <Icon />;
};

const isPendingEvent = (event) => ['open', 'acknowledged'].includes(event.status);

const severityTone = (value) => {
  const severity = getSeverity(value);
  return { label: severity.label, color: severityColors[severity.value] || severityColors.medium };
};

const formatClock = (value) =>
  value
    ? new Date(value).toLocaleTimeString('es-PE', {
        timeZone: 'America/Lima',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '-';

const formatDay = (value) =>
  value
    ? new Date(value).toLocaleDateString('es-PE', {
        timeZone: 'America/Lima',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '-';

// «2026-11-26» → «26/11/2026».
const formatInputDate = (value) => (value ? value.split('-').reverse().join('/') : '…');

const isToday = (value) => {
  if (!value) {
    return false;
  }
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return new Date(value) >= start;
};

// Hora si es de hoy; si no, el día (dd/mm).
const formatEventTime = (value) =>
  isToday(value)
    ? formatClock(value)
    : new Date(value).toLocaleDateString('es-PE', {
        timeZone: 'America/Lima',
        day: '2-digit',
        month: '2-digit',
      });

const hasThreshold = (event) => Number(event.threshold) > 0;

const formatNumber = (value) =>
  Number(value || 0).toLocaleString('es-PE', { maximumFractionDigits: 1 });

// Resumen corto de la condición: valor contra límite o el mensaje del evento.
const eventFact = (event) => {
  const value = Number(event.value);
  const threshold = Number(event.threshold);
  if (value > 0 && threshold > 0) {
    const excess = Math.round(((value - threshold) / threshold) * 100);
    return (
      <>
        <strong>{`${formatNumber(value)} ${event.unit || ''}`}</strong>
        {` · límite ${formatNumber(threshold)} ${event.unit || ''}`}
        {excess > 0 ? ` · +${excess} %` : ''}
      </>
    );
  }
  return event.message && event.message !== event.alertName ? event.message : null;
};

// Quién atendió: el nombre guardado al atender o, en eventos antiguos, el id del usuario.
const attendedByLabel = (event) =>
  event.attendedByName || (event.acknowledgedBy ? `Usuario ${event.acknowledgedBy}` : '');

const normalizeAlert = (alert = {}) => ({
  ...emptyAlert,
  ...alert,
  type: alert.type === 'Velocidad' ? 'speed' : alert.type || 'speed',
  limitValue: alert.limitValue ?? alert.speedLimit ?? 90,
  groupIds: alert.groupIds || alert.vehicleGroupIds || [],
  deviceIds: alert.deviceIds || [],
  geofenceIds: alert.geofenceIds || [],
  geofenceGroupIds: alert.geofenceGroupIds || [],
  recipientIds: alert.recipientIds || [],
  attributes: {
    ...emptyAlert.attributes,
    ...(alert.attributes || {}),
    notifications: normalizeNotificationChannels(alert.attributes?.notifications),
  },
});

const loadJson = async (urls, retryWhenEmpty = false) => {
  const endpoints = Array.isArray(urls) ? urls : [urls];
  let emptyResult = [];

  for (const endpoint of endpoints) {
    try {
      const response = await fetchOrThrow(endpoint);
      const data = await response.json();
      if (!retryWhenEmpty || !Array.isArray(data) || data.length) {
        return data;
      }
      emptyResult = data;
    } catch {
      // Try the next compatible Traccar endpoint.
    }
  }

  return emptyResult;
};

const mergeById = (current, incoming) => {
  const result = new Map(current.map((event) => [event.id, event]));
  incoming.forEach((event) => result.set(event.id, event));
  return [...result.values()].sort(
    (first, second) => new Date(second.eventTime || 0) - new Date(first.eventTime || 0),
  );
};

const buildEventQuery = (filters = {}, options = {}) => {
  const query = new URLSearchParams();
  query.set('limit', String(options.limit || eventPageSize));
  query.set('offset', String(options.offset || 0));

  if (options.status) {
    query.set('status', options.status);
  } else if (filters.status && filters.status !== 'all') {
    query.set('status', filters.status);
  }
  if (filters.severity && filters.severity !== 'all') {
    query.set('severity', filters.severity);
  }
  if (filters.type && filters.type !== 'all') {
    query.set('type', filters.type);
  }
  if (filters.target?.kind === 'device') {
    query.set('deviceId', String(filters.target.id));
  }
  if (filters.target?.kind === 'group') {
    query.set('groupId', String(filters.target.id));
  }
  if (filters.from) {
    query.set('dateFrom', new Date(`${filters.from}T00:00:00`).toISOString());
  } else if (options.defaultDays) {
    query.set(
      'dateFrom',
      new Date(Date.now() - options.defaultDays * 24 * 60 * 60 * 1000).toISOString(),
    );
  }
  if (filters.to) {
    query.set('dateTo', new Date(`${filters.to}T23:59:59`).toISOString());
  }

  return `/api/alert-events?${query.toString()}`;
};

// Separadores de la franja: 2 columnas en celular y una sola fila desde md.
const kpiStripCells = {
  '& > *': { borderStyle: 'solid', borderColor: 'divider', borderWidth: 0 },
  '& > *:nth-of-type(even)': { borderLeftWidth: { xs: 1 } },
  '& > *:nth-of-type(n+3)': { borderTopWidth: { xs: 1, md: 0 } },
  '& > *:not(:first-of-type)': { borderLeftWidth: { md: 1 } },
};

// Indicador de la franja de KPIs: barra de color, etiqueta y valor.
const KpiItem = ({ title, value, color }) => (
  <Box sx={{ px: 1.75, py: 1.25, display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
    <Box sx={{ width: 6, height: 28, borderRadius: 3, bgcolor: color, flex: 'none' }} />
    <Box sx={{ minWidth: 0 }}>
      <Typography noWrap sx={{ fontSize: 11.5, color: 'text.secondary' }}>
        {title}
      </Typography>
      <Typography
        sx={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
      </Typography>
    </Box>
  </Box>
);

const FormStepPanel = ({ title, description, children }) => (
  <Paper
    variant="outlined"
    sx={{
      p: { xs: 2, sm: 2.5 },
      borderRadius: 2.5,
      bgcolor: 'background.paper',
    }}
  >
    <Box sx={{ mb: 2.5 }}>
      <Typography variant="h6" sx={{ fontWeight: 900 }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {description}
      </Typography>
    </Box>
    {children}
  </Paper>
);

const MonitoringAlertsPage = () => {
  const { classes: tableClasses } = useCompactTableStyles();
  const theme = useTheme();
  // Colores del tema (palette.js): se adaptan al modo oscuro y a un color primario propio.
  const eliteGreen = theme.palette.primary.main;
  const compactDetail = useMediaQuery('(max-width:1199px)');
  const realtimeAlertEvents = useSelector((state) => state.alertEvents.items);
  const user = useSelector((state) => state.session.user);
  const tabRealtime = useMenuAccess('alerts.realtime');
  const tabHistory = useMenuAccess('alerts.history');
  const tabConfig = useMenuAccess('alerts.config');
  // Con nivel «Ver» no se atienden alertas ni se modifica la configuración.
  const alertsEdit = useMenuEdit('alerts');
  const readonly = useRestriction('readonly') || !alertsEdit;
  const [searchParams, setSearchParams] = useSearchParams();
  const attendParam = Number(searchParams.get('attend')) || 0;
  const [attendNotice, setAttendNotice] = useState(null);
  const [realtimeFiltersExpanded, setRealtimeFiltersExpanded] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [events, setEvents] = useState([]);
  const [devices, setDevices] = useState([]);
  const [groups, setGroups] = useState([]);
  const [geofences, setGeofences] = useState([]);
  const [geofenceFolders, setGeofenceFolders] = useState([]);
  const [recipientOptions, setRecipientOptions] = useState([]);
  const [item, setItem] = useState(emptyAlert);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [activeTab, setActiveTab] = useState(() =>
    Math.max(0, [tabRealtime, tabHistory, tabConfig].indexOf(true)),
  );
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    type: 'all',
    status: 'all',
    severity: 'all',
    target: null,
  });
  const [eventFilters, setEventFilters] = useState({
    search: '',
    type: 'all',
    status: 'all',
    severity: 'all',
    target: null,
    date: '',
    recent: true,
  });
  const [historyFilters, setHistoryFilters] = useState(defaultHistoryFilters);
  // Filtros de la última consulta del historial: null hasta que se pulsa «Mostrar».
  const [appliedHistoryFilters, setAppliedHistoryFilters] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [alertToDelete, setAlertToDelete] = useState(null);
  const [deletingAlert, setDeletingAlert] = useState(false);
  const [exportingHistory, setExportingHistory] = useState(false);

  const vehicleOptions = useMemo(
    () => [
      ...groups.map((group) => ({
        id: group.id,
        kind: 'group',
        group: 'Flotas',
        label: group.name,
      })),
      ...devices
        .filter((device) => !device.disabled)
        .map((device) => ({
          id: device.id,
          kind: 'device',
          group: 'Vehículos',
          label: device.name || device.uniqueId,
        })),
    ],
    [devices, groups],
  );

  const geofenceOptions = useMemo(
    () => [
      ...geofenceFolders.map((folder) => ({
        id: folder.id,
        kind: 'folder',
        group: 'Grupos de geocercas',
        label: folder.name,
      })),
      ...geofences.map((geofence) => ({
        id: geofence.id,
        kind: 'geofence',
        group: 'Geocercas',
        label: geofence.name,
      })),
    ],
    [geofences, geofenceFolders],
  );

  const selectedVehicleOptions = useMemo(
    () =>
      vehicleOptions.filter((option) =>
        option.kind === 'device'
          ? item.deviceIds.includes(option.id)
          : item.groupIds.includes(option.id),
      ),
    [item.deviceIds, item.groupIds, vehicleOptions],
  );

  const selectedGeofenceOptions = useMemo(
    () =>
      geofenceOptions.filter((option) =>
        option.kind === 'geofence'
          ? item.geofenceIds.includes(option.id)
          : item.geofenceGroupIds.includes(option.id),
      ),
    [item.geofenceIds, item.geofenceGroupIds, geofenceOptions],
  );

  const targetOptions = useMemo(
    () => [{ id: 0, kind: 'all', label: 'Todos' }, ...vehicleOptions],
    [vehicleOptions],
  );

  const deviceMap = useMemo(() => new Map(devices.map((device) => [device.id, device])), [devices]);
  const groupMap = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups]);
  const alertMap = useMemo(() => new Map(alerts.map((alert) => [alert.id, alert])), [alerts]);

  // Acceso de los destinatarios a los vehículos y geocercas de la alerta: el servidor no envía
  // Telegram, Push ni WhatsApp a quien no puede ver el vehículo (o la geocerca, en alertas de geocerca).
  const [recipientAccess, setRecipientAccess] = useState({});
  const [recipientIssuesOpen, setRecipientIssuesOpen] = useState(false);
  const needsRecipients = recipientChannels.some((channel) =>
    item.attributes.notifications?.includes(channel),
  );
  const accessGeofenceIds = useMemo(
    () => (isGeofenceTransition(item.type) ? item.geofenceIds : []),
    [item.type, item.geofenceIds],
  );

  useEffect(() => {
    if (!drawerOpen || !needsRecipients || !item.recipientIds.length) {
      return undefined;
    }
    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const response = await fetchOrThrow('/api/alerts/recipient-access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userIds: item.recipientIds,
            deviceIds: item.deviceIds,
            groupIds: item.groupIds,
            geofenceIds: accessGeofenceIds,
          }),
        });
        const data = await response.json();
        if (!cancelled) {
          setRecipientAccess(Object.fromEntries(data.map((access) => [access.userId, access])));
        }
      } catch {
        if (!cancelled) {
          setRecipientAccess({});
        }
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    drawerOpen,
    needsRecipients,
    item.recipientIds,
    item.deviceIds,
    item.groupIds,
    accessGeofenceIds,
  ]);

  const targetName = (kind, id) => {
    if (kind === 'device') return deviceMap.get(id)?.name || `Vehículo ${id}`;
    if (kind === 'group') return groupMap.get(id)?.name || `Flota ${id}`;
    return geofences.find((geofence) => geofence.id === id)?.name || `Geocerca ${id}`;
  };

  // null = sin datos aún; { blocked } = no recibirá nada; { partial } = solo de algunos objetivos.
  const getRecipientAccessStatus = (userId) => {
    const access = recipientAccess[userId];
    if (!access) return null;
    if (access.administrator) return { admin: true };
    const vehicleTotal = item.deviceIds.length + item.groupIds.length;
    const missingVehicles = [
      ...access.missingDeviceIds.map((id) => targetName('device', id)),
      ...access.missingGroupIds.map((id) => targetName('group', id)),
    ];
    const missingGeofences = access.missingGeofenceIds.map((id) => targetName('geofence', id));
    const describe = (names, total, noun) =>
      names.length === 1 && total === 1
        ? names[0]
        : names.length === total
          ? `los ${total} ${noun} de la alerta`
          : `${names.length} de ${total} ${noun}`;
    if (missingVehicles.length) {
      return {
        blocked: missingVehicles.length === vehicleTotal,
        partial: missingVehicles.length < vehicleTotal,
        reason: 'vehicle',
        label: `Sin acceso a ${describe(missingVehicles, vehicleTotal, 'vehículos')}`,
        names: missingVehicles,
      };
    }
    if (missingGeofences.length) {
      const total = accessGeofenceIds.length;
      return {
        blocked: missingGeofences.length === total,
        partial: missingGeofences.length < total,
        reason: 'geofence',
        label: `Sin acceso a ${describe(missingGeofences, total, 'geocercas')}`,
        names: missingGeofences,
      };
    }
    return { ok: true };
  };

  const recipientReachable = (userId) => !getRecipientAccessStatus(userId)?.blocked;

  const platformEnabled = item.attributes.notifications?.includes('platform');
  const telegramEnabled = item.attributes.notifications?.includes('telegram');
  const pushEnabled = item.attributes.notifications?.includes('push');
  const whatsappEnabled = item.attributes.notifications?.includes('whatsapp');
  const selectedRecipients = recipientOptions.filter((recipient) =>
    item.recipientIds.includes(recipient.userId),
  );
  const blockedRecipients = selectedRecipients.filter(
    (recipient) => getRecipientAccessStatus(recipient.userId)?.blocked,
  );
  const partialRecipients = selectedRecipients.filter(
    (recipient) => getRecipientAccessStatus(recipient.userId)?.partial,
  );
  const recipientsWithoutApp = selectedRecipients.filter(
    (recipient) => !recipient.pushDevices && recipientReachable(recipient.userId),
  );
  const pushReach = selectedRecipients.filter(
    (recipient) => recipient.pushDevices > 0 && recipientReachable(recipient.userId),
  ).length;
  const telegramReach = selectedRecipients.filter(
    (recipient) => recipient.telegramLinked && recipientReachable(recipient.userId),
  ).length;
  const whatsappReach = selectedRecipients.filter(
    (recipient) => recipient.whatsappReady && recipientReachable(recipient.userId),
  ).length;
  const enabledRecipientChannels = [
    telegramEnabled && 'Telegram',
    pushEnabled && 'Push',
    whatsappEnabled && 'WhatsApp',
  ].filter(Boolean);

  // Todos los avisos sobre destinatarios en un solo bloque desplegable.
  const plural = (list, one, many) => (list.length > 1 ? many : one);
  const names = (list) => <strong>{joinNames(list.map((recipient) => recipient.name))}</strong>;
  const recipientIssues = [
    ...blockedRecipients.map((recipient) => ({
      key: `blocked-${recipient.userId}`,
      severity: 'error',
      content: (
        <>
          <strong>{recipient.name}</strong>
          {` no tiene acceso a ${joinNames(getRecipientAccessStatus(recipient.userId).names)}: no recibirá esta alerta.`}
        </>
      ),
      href: `/settings/user/${recipient.userId}/connections`,
      action: 'Asignar',
    })),
    ...partialRecipients.map((recipient) => ({
      key: `partial-${recipient.userId}`,
      severity: 'warning',
      content: (
        <>
          <strong>{recipient.name}</strong>
          {' solo la recibirá de los vehículos o geocercas que tiene asignados.'}
        </>
      ),
      href: `/settings/user/${recipient.userId}/connections`,
      action: 'Asignar',
    })),
  ];
  if (pushEnabled && selectedRecipients.length) {
    if (!pushReach) {
      recipientIssues.push({
        key: 'push-none',
        severity: platformEnabled ? 'warning' : 'error',
        content:
          'Ningún destinatario tiene la app vinculada y acceso al vehículo: nadie recibirá el push.',
      });
    } else if (recipientsWithoutApp.length) {
      recipientIssues.push({
        key: 'push-app',
        severity: 'warning',
        content: (
          <>
            {names(recipientsWithoutApp)}
            {plural(
              recipientsWithoutApp,
              ' no tiene la app vinculada: no recibirá el push.',
              ' no tienen la app vinculada: no recibirán el push.',
            )}
          </>
        ),
      });
    }
  }
  if (telegramEnabled && selectedRecipients.length) {
    const withoutTelegram = selectedRecipients.filter(
      (recipient) => !recipient.telegramLinked && recipientReachable(recipient.userId),
    );
    if (!telegramReach) {
      recipientIssues.push({
        key: 'telegram-none',
        severity: platformEnabled ? 'warning' : 'error',
        content: 'Ningún destinatario tiene Telegram vinculado y acceso al vehículo.',
      });
    } else if (withoutTelegram.length) {
      recipientIssues.push({
        key: 'telegram-link',
        severity: 'warning',
        content: (
          <>
            {names(withoutTelegram)}
            {plural(
              withoutTelegram,
              ' no tiene Telegram vinculado.',
              ' no tienen Telegram vinculado.',
            )}
          </>
        ),
      });
    }
  }
  if (whatsappEnabled && selectedRecipients.length) {
    if (!whatsappReach) {
      recipientIssues.push({
        key: 'whatsapp-none',
        severity: platformEnabled ? 'warning' : 'error',
        content: 'Ningún destinatario tiene teléfono registrado y acceso al vehículo.',
      });
    }
    selectedRecipients
      .filter((recipient) => !recipient.whatsappReady && recipientReachable(recipient.userId))
      .forEach((recipient) =>
        recipientIssues.push({
          key: `whatsapp-phone-${recipient.userId}`,
          severity: 'warning',
          content: (
            <>
              <strong>{recipient.name}</strong>
              {' no tiene teléfono registrado: no recibirá WhatsApp.'}
            </>
          ),
          href: `/settings/user/${recipient.userId}`,
          action: 'Agregar teléfono',
        }),
      );
  }
  const issueErrors = recipientIssues.filter((issue) => issue.severity === 'error').length;
  const issueWarnings = recipientIssues.length - issueErrors;

  const enrichedEvents = useMemo(
    () =>
      events.map((event) => {
        const device = deviceMap.get(event.deviceId);
        const alert = alertMap.get(event.alertId);
        const group = event.groupId
          ? groupMap.get(event.groupId)
          : device
            ? groupMap.get(device.groupId)
            : null;
        return {
          ...event,
          alertName: alert?.name || event.message || `Alerta ${event.alertId || ''}`,
          alertConfig: alert,
          deviceName: device?.name || device?.uniqueId || `Vehículo ${event.deviceId || '-'}`,
          driverName: event.driver || event.attributes?.driver || '-',
          groupId: event.groupId || group?.id || 0,
          groupName: group?.name || '-',
          severity: event.severity || alert?.severity || 'medium',
          type: event.type || alert?.type || 'speed',
          status: event.status || 'open',
          unit: event.unit || alert?.unit || 'km/h',
          threshold: event.threshold || alert?.limitValue || 0,
        };
      }),
    [alertMap, deviceMap, events, groupMap],
  );

  const todayEvents = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return events.filter((event) => event.eventTime && new Date(event.eventTime) >= start);
  }, [events]);

  const kpis = useMemo(
    () => ({
      active: alerts.filter((alert) => alert.active).length,
      inactive: alerts.filter((alert) => !alert.active).length,
      today: todayEvents.length,
      critical: alerts.filter((alert) => alert.severity === 'critical').length,
      open: events.filter((event) => event.status === 'open').length,
    }),
    [alerts, events, todayEvents.length],
  );

  const eventKpis = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const pending = enrichedEvents.filter(isPendingEvent);
    const attendedToday = enrichedEvents.filter((event) => {
      const closedAt = event.attendedAt || event.resolvedAt || event.dismissedAt;
      return !isPendingEvent(event) && closedAt && new Date(closedAt) >= today;
    });
    const attendTimes = attendedToday
      .filter((event) => event.attendedAt && event.eventTime)
      .map((event) => new Date(event.attendedAt) - new Date(event.eventTime))
      .filter((value) => value >= 0);
    const average = attendTimes.length
      ? attendTimes.reduce((total, value) => total + value, 0) / attendTimes.length
      : null;
    let averageLabel = '-';
    if (average != null) {
      const minutes = Math.round(average / 60000);
      averageLabel =
        minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
    }
    return {
      pending: pending.length,
      critical: pending.filter((event) => event.severity === 'critical').length,
      attendedToday: attendedToday.length,
      averageLabel,
    };
  }, [enrichedEvents]);

  const filterEvents = (source, currentFilters) => {
    const filtered = source.filter((event) => {
      const text =
        `${event.alertName || ''} ${event.deviceName || ''} ${event.driverName || ''}`.toLowerCase();
      const matchesSearch = text.includes((currentFilters.search || '').toLowerCase());
      const matchesType = currentFilters.type === 'all' || event.type === currentFilters.type;
      const matchesStatus =
        currentFilters.status === 'all' || event.status === currentFilters.status;
      const matchesSeverity =
        currentFilters.severity === 'all' || event.severity === currentFilters.severity;
      const matchesTarget =
        !currentFilters.target ||
        currentFilters.target.kind === 'all' ||
        (currentFilters.target.kind === 'device' && event.deviceId === currentFilters.target.id) ||
        (currentFilters.target.kind === 'group' && event.groupId === currentFilters.target.id);
      const matchesDate =
        !currentFilters.date ||
        (event.eventTime &&
          new Date(event.eventTime).toISOString().slice(0, 10) === currentFilters.date);
      const matchesFrom =
        !currentFilters.from ||
        (event.eventTime &&
          new Date(event.eventTime) >= new Date(`${currentFilters.from}T00:00:00`));
      const matchesTo =
        !currentFilters.to ||
        (event.eventTime && new Date(event.eventTime) <= new Date(`${currentFilters.to}T23:59:59`));

      return (
        matchesSearch &&
        matchesType &&
        matchesStatus &&
        matchesSeverity &&
        matchesTarget &&
        matchesDate &&
        matchesFrom &&
        matchesTo
      );
    });

    return currentFilters.recent === false
      ? filtered
      : [...filtered].sort(
          (first, second) => new Date(second.eventTime || 0) - new Date(first.eventTime || 0),
        );
  };

  const realtimeEvents = useMemo(
    () =>
      filterEvents(
        enrichedEvents.filter((event) => ['open', 'acknowledged'].includes(event.status)),
        eventFilters,
      ),
    [enrichedEvents, eventFilters],
  );

  const historyEvents = useMemo(
    () =>
      appliedHistoryFilters
        ? filterEvents(enrichedEvents, { ...appliedHistoryFilters, search: '' })
        : [],
    [enrichedEvents, appliedHistoryFilters],
  );

  const historyPending =
    !appliedHistoryFilters ||
    JSON.stringify(appliedHistoryFilters) !== JSON.stringify(historyFilters);

  const selectedEventDetail = useMemo(
    () => enrichedEvents.find((event) => event.id === selectedEvent?.id) || selectedEvent,
    [enrichedEvents, selectedEvent],
  );

  const filteredAlerts = useMemo(
    () =>
      alerts.filter((alert) => {
        const text = `${alert.name || ''} ${getTypeLabel(alert.type)}`.toLowerCase();
        const matchesSearch = text.includes(filters.search.toLowerCase());
        const matchesType = filters.type === 'all' || alert.type === filters.type;
        const matchesStatus =
          filters.status === 'all' ||
          (filters.status === 'active' && alert.active) ||
          (filters.status === 'inactive' && !alert.active);
        const matchesSeverity = filters.severity === 'all' || alert.severity === filters.severity;
        const matchesTarget =
          !filters.target ||
          filters.target.kind === 'all' ||
          (filters.target.kind === 'device' && alert.deviceIds.includes(filters.target.id)) ||
          (filters.target.kind === 'group' && alert.groupIds.includes(filters.target.id));

        return matchesSearch && matchesType && matchesStatus && matchesSeverity && matchesTarget;
      }),
    [alerts, filters],
  );

  const formValid =
    item.name.trim() &&
    item.type &&
    item.severity &&
    (item.type !== 'speed' || Number(item.limitValue) > 0) &&
    (!needsRecipients || item.recipientIds.length > 0) &&
    (!item.attributes.notifications?.includes('telegram') ||
      item.attributes.notifications?.includes('platform') ||
      recipientOptions.some(
        (recipient) => item.recipientIds.includes(recipient.userId) && recipient.telegramLinked,
      )) &&
    (!item.attributes.notifications?.includes('push') ||
      item.attributes.notifications?.includes('platform') ||
      recipientOptions.some(
        (recipient) => item.recipientIds.includes(recipient.userId) && recipient.pushDevices > 0,
      )) &&
    (!item.attributes.notifications?.includes('whatsapp') ||
      item.attributes.notifications?.includes('platform') ||
      recipientOptions.some(
        (recipient) => item.recipientIds.includes(recipient.userId) && recipient.whatsappReady,
      ));

  const loadData = async () => {
    const [
      alertsData,
      eventsData,
      devicesData,
      groupsData,
      geofencesData,
      foldersData,
      recipientsData,
    ] = await Promise.all([
      loadJson('/api/alerts'),
      loadJson(buildEventQuery({}, { limit: eventPageSize })),
      loadJson(['/api/devices?all=true', '/api/devices'], true),
      loadJson(['/api/groups?all=true', '/api/groups'], true),
      loadJson(['/api/geofences?all=true', '/api/geofences'], true),
      loadJson(['/api/geofenceFolders?all=true', '/api/geofenceFolders'], true),
      loadJson('/api/alerts/recipient-options'),
    ]);

    setAlerts(alertsData.map(normalizeAlert));
    setEvents(eventsData);
    setDevices(devicesData);
    setGroups(groupsData);
    setGeofences(geofencesData);
    setGeofenceFolders(foldersData);
    setRecipientOptions(recipientsData);
  };

  const loadEvents = useCallback(async () => {
    const [openEvents, acknowledgedEvents] = await Promise.all([
      loadJson(buildEventQuery(eventFilters, { status: 'open', limit: eventPageSize })),
      loadJson(buildEventQuery(eventFilters, { status: 'acknowledged', limit: eventPageSize })),
    ]);
    const activeEvents = [...openEvents, ...acknowledgedEvents];
    const activeEventIds = new Set(activeEvents.map((event) => event.id));
    setEvents((current) =>
      mergeById(
        current.filter(
          (event) =>
            !['open', 'acknowledged'].includes(event.status) || activeEventIds.has(event.id),
        ),
        activeEvents,
      ),
    );
  }, [eventFilters]);

  const showHistory = async () => {
    const applied = { ...historyFilters };
    setHistoryLoading(true);
    try {
      const historyData = await loadJson(
        buildEventQuery(applied, { limit: eventPageSize, defaultDays: 7 }),
      );
      setEvents((current) => mergeById(current, historyData));
      setAppliedHistoryFilters(applied);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (realtimeAlertEvents.length) {
      setEvents((current) => {
        const closed = new Set(
          current.filter((event) => !isPendingEvent(event)).map((event) => event.id),
        );
        return mergeById(
          current,
          realtimeAlertEvents.filter((event) => !closed.has(event.id)),
        );
      });
    }
  }, [realtimeAlertEvents]);

  useEffect(() => {
    if (!attendParam) {
      return;
    }
    setActiveTab(0);
    const known = events.find((event) => event.id === attendParam);
    if (known) {
      setSelectedEvent(known);
      setSearchParams({}, { replace: true });
    } else {
      fetchOrThrow(`/api/alert-events/${attendParam}`)
        .then((response) => response.json())
        .then((event) => {
          setEvents((current) => mergeById(current, [event]));
          setSelectedEvent(event);
        })
        .catch(() => {})
        .finally(() => setSearchParams({}, { replace: true }));
    }
  }, [attendParam, events, setSearchParams]);

  useEffect(() => {
    const interval = setInterval(loadEvents, eventPollInterval);
    return () => clearInterval(interval);
  }, [loadEvents]);

  const openNew = () => {
    setItem(emptyAlert);
    setActiveStep(0);
    setSaveError('');
    setDrawerOpen(true);
  };

  const openEdit = (alert) => {
    setItem(normalizeAlert(alert));
    setActiveStep(0);
    setSaveError('');
    setDrawerOpen(true);
  };

  const buildPayload = (source) => {
    const conditionlessAlert = isConditionlessAlert(source.type);
    const attributes = {
      ...(source.attributes || {}),
      notifications: normalizeNotificationChannels(source.attributes?.notifications),
    };
    if (conditionlessAlert) {
      delete attributes.minimumDuration;
      delete attributes.resolveThreshold;
    } else {
      attributes.minimumDuration = source.attributes?.minimumDuration || '';
      attributes.resolveThreshold = source.attributes?.resolveThreshold || '';
    }
    return {
      ...source,
      limitValue: conditionlessAlert ? 0 : Number(source.limitValue),
      unit: conditionlessAlert ? null : source.unit || 'km/h',
      operator: conditionlessAlert ? null : source.operator,
      groupIds: source.groupIds || [],
      deviceIds: source.deviceIds || [],
      geofenceIds: source.geofenceIds || [],
      geofenceGroupIds: source.geofenceGroupIds || [],
      attributes,
    };
  };

  const handleSave = async () => {
    if (!formValid) {
      return;
    }

    setSaving(true);
    setSaveError('');
    setSaveSuccess(false);
    try {
      const payload = buildPayload(item);
      const url = item.id ? `/api/alerts/${item.id}` : '/api/alerts';
      const method = item.id ? 'PUT' : 'POST';
      const response = await fetchOrThrow(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const saved = normalizeAlert(await response.json());
      setItem(saved);
      await fetchOrThrow(`/api/alerts/${saved.id}/recipients`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: item.recipientIds }),
      });
      saved.recipientIds = [...item.recipientIds];
      setAlerts((current) => [saved, ...current.filter((alert) => alert.id !== saved.id)]);
      setDrawerOpen(false);
      setItem(emptyAlert);
      await loadData();
      setSaveSuccess(true);
    } catch (error) {
      setSaveError(error.message || 'No se pudo guardar la alerta');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = (alert) => {
    const copy = normalizeAlert(alert);
    delete copy.id;
    setItem({ ...copy, name: `${copy.name} - copia` });
    setActiveStep(0);
    setSaveError('');
    setDrawerOpen(true);
  };

  const handleToggleActive = async (alert) => {
    const payload = buildPayload({ ...normalizeAlert(alert), active: !alert.active });
    try {
      const response = await fetchOrThrow(`/api/alerts/${alert.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const saved = normalizeAlert(await response.json());
      setAlerts((current) =>
        current.map((currentAlert) => (currentAlert.id === saved.id ? saved : currentAlert)),
      );
    } catch (error) {
      setSaveError(error.message || 'No se pudo actualizar la alerta');
    }
  };

  const handleConfirmDelete = async () => {
    if (!alertToDelete) {
      return;
    }

    setDeletingAlert(true);
    try {
      await fetchOrThrow(`/api/alerts/${alertToDelete.id}`, { method: 'DELETE' });
      setAlerts((current) => current.filter((alert) => alert.id !== alertToDelete.id));
      setAlertToDelete(null);
      await loadData();
    } catch (error) {
      setSaveError(error.message || 'No se pudo eliminar la alerta');
    } finally {
      setDeletingAlert(false);
    }
  };

  // La alerta atendida sale de tiempo real y queda en el historial con su registro.
  const handleAttendSaved = (updated, dismiss) => {
    setEvents((current) =>
      current.map((event) => (event.id === updated.id ? { ...event, ...updated } : event)),
    );
    setSelectedEvent(null);
    setAttendNotice({ event: updated, dismiss, open: true });
  };

  const openAttend = (event) => {
    setActiveTab(0);
    setSelectedEvent(event);
  };

  const openEventMap = (event) => {
    if (hasEventLocation(event)) {
      window.open(
        `https://www.google.com/maps/search/?api=1&query=${event.latitude}%2C${event.longitude}`,
        '_blank',
        'noopener,noreferrer',
      );
    }
  };

  const handleVehicleChange = (_, selected) => {
    setItem((current) => ({
      ...current,
      deviceIds: selected.filter((option) => option.kind === 'device').map((option) => option.id),
      groupIds: selected.filter((option) => option.kind === 'group').map((option) => option.id),
    }));
  };

  const handleGeofenceChange = (_, selected) => {
    setItem((current) => ({
      ...current,
      geofenceIds: selected
        .filter((option) => option.kind === 'geofence')
        .map((option) => option.id),
      geofenceGroupIds: selected
        .filter((option) => option.kind === 'folder')
        .map((option) => option.id),
    }));
  };

  const renderOption = (props, option, { selected }) => (
    <li key={optionKey(option)} {...props}>
      <Checkbox size="small" checked={selected} sx={{ mr: 1 }} />
      <Box>
        <Typography variant="body2">{option.label}</Typography>
        <Typography variant="caption" color="text.secondary">
          {option.group || (option.kind === 'all' ? 'Alcance global' : '')}
        </Typography>
      </Box>
    </li>
  );

  const updateAttributes = (patch) => {
    setItem((current) => ({
      ...current,
      attributes: {
        ...current.attributes,
        ...patch,
      },
    }));
  };

  const renderFormStep = () => {
    switch (activeStep) {
      case 0:
        return (
          <FormStepPanel
            title="Información general"
            description="Identifica la alerta y define su importancia operativa."
          >
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                gap: 2,
              }}
            >
              <TextField
                fullWidth
                label="Nombre"
                value={item.name}
                error={!item.name.trim()}
                helperText={
                  !item.name.trim()
                    ? 'Ingresa un nombre para continuar'
                    : 'Nombre visible para los operadores'
                }
                onChange={(event) => setItem({ ...item, name: event.target.value })}
              />
              <FormControl fullWidth>
                <InputLabel>Tipo de alerta</InputLabel>
                <Select
                  label="Tipo de alerta"
                  value={item.type}
                  onChange={(event) => setItem({ ...item, type: event.target.value })}
                >
                  {alertTypes.map((type) => (
                    <MenuItem key={type.value} value={type.value}>
                      {type.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                fullWidth
                multiline
                minRows={3}
                label="Descripción"
                value={item.description}
                onChange={(event) => setItem({ ...item, description: event.target.value })}
                sx={{ gridColumn: '1 / -1' }}
              />
              <FormControl fullWidth>
                <InputLabel>Severidad</InputLabel>
                <Select
                  label="Severidad"
                  value={item.severity}
                  onChange={(event) => setItem({ ...item, severity: event.target.value })}
                >
                  {severities.map((severity) => (
                    <MenuItem key={severity.value} value={severity.value}>
                      {severity.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Paper
                variant="outlined"
                sx={{
                  px: 1.5,
                  minHeight: 56,
                  display: 'flex',
                  alignItems: 'center',
                  borderRadius: 1,
                }}
              >
                <FormControlLabel
                  sx={{ m: 0, width: '100%', justifyContent: 'space-between' }}
                  labelPlacement="start"
                  control={
                    <Switch
                      checked={item.active}
                      onChange={(event) => setItem({ ...item, active: event.target.checked })}
                    />
                  }
                  label={
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 800 }}>
                        {item.active ? 'Alerta activa' : 'Alerta inactiva'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Disponible para generar eventos
                      </Typography>
                    </Box>
                  }
                />
              </Paper>
            </Box>
          </FormStepPanel>
        );
      case 1:
        if (isConditionlessAlert(item.type)) {
          const powerCut = item.type === 'powerCut';
          return (
            <FormStepPanel
              title="Condición de activacion"
              description={
                powerCut
                  ? 'El evento se genera cuando el GPS reporta la desconexión de energía externa.'
                  : 'El evento se genera por la transición de posición respecto a la geocerca.'
              }
            >
              <Alert severity="info">
                {powerCut
                  ? 'La alerta se activa al recibir la alarma powerCut del dispositivo. La velocidad, el operador, el límite y la duración no se toman en cuenta.'
                  : 'La alerta se activa cada vez que el vehículo cruza el límite de la geocerca seleccionada. La velocidad, el operador, el límite y la duración no se toman en cuenta.'}
              </Alert>
            </FormStepPanel>
          );
        }
        return (
          <FormStepPanel
            title="Condición de activacion"
            description="Define el criterio que debe cumplirse para generar el evento."
          >
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                gap: 2,
              }}
            >
              <FormControl fullWidth sx={{ gridColumn: { sm: '1 / -1' } }}>
                <InputLabel>Operador</InputLabel>
                <Select
                  label="Operador"
                  value={item.operator}
                  onChange={(event) => setItem({ ...item, operator: event.target.value })}
                  disabled={item.type !== 'speed'}
                >
                  {operators.map((operator) => (
                    <MenuItem key={operator.value} value={operator.value}>
                      {operator.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                fullWidth
                type="number"
                label="Limite"
                value={item.limitValue}
                error={item.type === 'speed' && Number(item.limitValue) <= 0}
                onChange={(event) => setItem({ ...item, limitValue: event.target.value })}
                disabled={item.type !== 'speed'}
              />
              <TextField fullWidth label="Unidad" value="km/h" disabled />
              <TextField
                fullWidth
                type="number"
                label="Tiempo mínimo opcional"
                value={item.attributes.minimumDuration}
                onChange={(event) => updateAttributes({ minimumDuration: event.target.value })}
                InputProps={{ endAdornment: <InputAdornment position="end">seg</InputAdornment> }}
              />
              <TextField
                fullWidth
                type="number"
                label="Umbral para resolver opcional"
                value={item.attributes.resolveThreshold}
                onChange={(event) => updateAttributes({ resolveThreshold: event.target.value })}
                InputProps={{ endAdornment: <InputAdornment position="end">km/h</InputAdornment> }}
              />
            </Box>
          </FormStepPanel>
        );
      case 2:
        return (
          <FormStepPanel
            title="Destinos y alcance"
            description="Selecciona los recursos a los que se aplicará esta alerta."
          >
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 1 }}>
                  Vehículos y flotas
                </Typography>
                {!vehicleOptions.length && (
                  <Alert severity="warning" sx={{ mb: 1.5 }}>
                    No tienes vehículos asignados. Solicita al administrador que te asigne recursos.
                  </Alert>
                )}
                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  options={vehicleOptions}
                  groupBy={(option) => option.group}
                  value={selectedVehicleOptions}
                  isOptionEqualToValue={(option, value) => optionKey(option) === optionKey(value)}
                  getOptionLabel={(option) => option.label}
                  renderOption={renderOption}
                  onChange={handleVehicleChange}
                  renderInput={(params) => (
                    <TextField {...params} label="Seleccionar vehículos y flotas" />
                  )}
                />
                {!selectedVehicleOptions.length && (
                  <Alert severity="info" sx={{ mt: 1.5 }}>
                    La alerta aplicará a todos los vehículos permitidos para tu usuario
                  </Alert>
                )}
              </Box>
              <Divider />
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 1 }}>
                  Geocercas y grupos
                </Typography>
                {!geofenceOptions.length && (
                  <Alert severity="warning" sx={{ mb: 1.5 }}>
                    No tienes geocercas asignadas. Solicita al administrador que te asigne recursos.
                  </Alert>
                )}
                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  options={geofenceOptions}
                  groupBy={(option) => option.group}
                  value={selectedGeofenceOptions}
                  isOptionEqualToValue={(option, value) => optionKey(option) === optionKey(value)}
                  getOptionLabel={(option) => option.label}
                  renderOption={renderOption}
                  onChange={handleGeofenceChange}
                  renderInput={(params) => (
                    <TextField {...params} label="Seleccionar geocercas y grupos" />
                  )}
                />
              </Box>
            </Stack>
          </FormStepPanel>
        );
      case 3:
        return (
          <FormStepPanel
            title="Canales de notificación"
            description="Elige por dónde se informará a los usuarios cuando ocurra el evento."
          >
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                gap: 1.5,
              }}
            >
              {notificationChannels.map((channel) => {
                const enabled = item.attributes.notifications?.includes(channel.key);
                const color = channel.color || theme.palette.primary.main;
                const ChannelIcon = channel.icon;
                return (
                  <Paper
                    key={channel.key}
                    variant="outlined"
                    sx={{
                      px: 1.5,
                      py: 1.25,
                      borderRadius: 2,
                      transition: 'border-color .15s, background-color .15s',
                      borderColor: enabled ? 'primary.main' : 'divider',
                      bgcolor: enabled
                        ? alpha(theme.palette.primary.main, 0.08)
                        : 'background.paper',
                    }}
                  >
                    <FormControlLabel
                      sx={{
                        m: 0,
                        width: '100%',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 1,
                      }}
                      labelPlacement="start"
                      control={
                        <Switch
                          checked={item.attributes.notifications?.includes(channel.key)}
                          onChange={(event) => {
                            const channels = normalizeNotificationChannels(
                              item.attributes.notifications,
                            );
                            updateAttributes({
                              notifications: event.target.checked
                                ? [...new Set([...channels, channel.key])]
                                : channels.filter((value) => value !== channel.key),
                              ...(channel.key === 'whatsapp' &&
                              event.target.checked &&
                              !item.attributes.whatsappIntervalMinutes
                                ? { whatsappIntervalMinutes: defaultWhatsappInterval }
                                : {}),
                            });
                          }}
                        />
                      }
                      label={
                        <Stack direction="row" spacing={1.5} alignItems="flex-start">
                          <Avatar
                            variant="rounded"
                            sx={{
                              width: 40,
                              height: 40,
                              borderRadius: 1.5,
                              bgcolor: alpha(color, 0.14),
                              color,
                            }}
                          >
                            <ChannelIcon fontSize="small" />
                          </Avatar>
                          <Box>
                            <Stack direction="row" spacing={0.75} alignItems="center">
                              <Typography variant="body2" sx={{ fontWeight: 800 }}>
                                {channel.label}
                              </Typography>
                              {channel.paid && <PaidTag />}
                            </Stack>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block', lineHeight: 1.35 }}
                            >
                              {channelHints[channel.key]}
                            </Typography>
                          </Box>
                        </Stack>
                      }
                    />
                  </Paper>
                );
              })}
            </Box>
            {whatsappEnabled && (
              <Paper
                variant="outlined"
                sx={{ mt: 2, borderRadius: 2, overflow: 'hidden', borderColor: '#25D366' }}
              >
                <Stack
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  sx={{ px: 1.75, py: 1.25, bgcolor: alpha('#25D366', 0.12) }}
                >
                  <WhatsAppIcon fontSize="small" sx={{ color: '#128C7E' }} />
                  <Typography variant="body2" sx={{ fontWeight: 800 }}>
                    WhatsApp · control de envíos
                  </Typography>
                </Stack>
                <Stack spacing={1.75} sx={{ p: 1.75 }}>
                  {['low', 'medium'].includes(item.severity) ? (
                    <Alert severity="warning" sx={{ py: 0.25 }}>
                      {`Esta alerta es de severidad ${getSeverity(item.severity).label}. WhatsApp se recomienda para alertas Alta o Crítica; Plataforma, Campana, Telegram y Push no tienen costo.`}
                    </Alert>
                  ) : (
                    <Alert severity="info" sx={{ py: 0.25 }}>
                      Cada WhatsApp entregado tiene costo para la empresa. Solo se envía a los
                      destinatarios con teléfono registrado.
                    </Alert>
                  )}
                  <Box>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="baseline"
                      flexWrap="wrap"
                      sx={{ columnGap: 2, mb: 0.75 }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        Máximo un WhatsApp por vehículo cada
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Las repeticiones dentro de ese tiempo siguen llegando por los demás canales
                      </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                      {whatsappIntervals.map((option) => {
                        const selected = getWhatsappInterval(item.attributes) === option.value;
                        return (
                          <Chip
                            key={option.value}
                            label={option.label}
                            clickable
                            aria-pressed={selected}
                            color={selected ? 'success' : 'default'}
                            variant={selected ? 'filled' : 'outlined'}
                            onClick={() =>
                              updateAttributes({ whatsappIntervalMinutes: option.value })
                            }
                            sx={{ fontWeight: selected ? 800 : 500 }}
                          />
                        );
                      })}
                    </Stack>
                  </Box>
                </Stack>
              </Paper>
            )}
            {needsRecipients && (
              <Stack spacing={1.5} sx={{ mt: 3 }}>
                <Box>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="baseline"
                    flexWrap="wrap"
                    sx={{ columnGap: 2 }}
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 900 }}>
                      {`Destinatarios · ${joinNames(enabledRecipientChannels)}`}
                    </Typography>
                    {!!selectedRecipients.length && (
                      <Typography variant="caption" color="text.secondary">
                        {[
                          pushEnabled && `Push: ${pushReach} de ${selectedRecipients.length}`,
                          telegramEnabled &&
                            `Telegram: ${telegramReach} de ${selectedRecipients.length}`,
                          whatsappEnabled &&
                            `WhatsApp: ${whatsappReach} de ${selectedRecipients.length}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Typography>
                    )}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    Cada usuario solo recibe por los canales que tenga vinculados y de los vehículos
                    que tenga asignados.
                  </Typography>
                </Box>
                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  options={recipientOptions}
                  value={selectedRecipients}
                  isOptionEqualToValue={(option, value) => option.userId === value.userId}
                  getOptionLabel={(option) => option.name || option.email}
                  onChange={(_, values) =>
                    setItem((current) => ({
                      ...current,
                      recipientIds: values.map((recipient) => recipient.userId),
                    }))
                  }
                  renderValue={() => null}
                  renderOption={(props, option, state) => (
                    <li key={option.userId} {...props}>
                      <Checkbox checked={state.selected} sx={{ mr: 1 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" noWrap>
                          {option.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {option.email}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={0.5}>
                        {telegramEnabled && <TelegramChip linked={option.telegramLinked} />}
                        {pushEnabled && <PushChip devices={option.pushDevices} />}
                        {whatsappEnabled && <WhatsAppChip phone={option.maskedPhone} />}
                      </Stack>
                    </li>
                  )}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Agregar destinatario"
                      placeholder="Buscar por nombre o correo…"
                    />
                  )}
                />
                {selectedRecipients.length ? (
                  <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                    {selectedRecipients.map((recipient, index) => (
                      <Box
                        key={recipient.userId}
                        sx={{
                          px: 1.5,
                          py: 1.25,
                          display: 'grid',
                          gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                          alignItems: 'center',
                          columnGap: 1.5,
                          borderTop: index ? '1px solid' : 'none',
                          borderColor: 'divider',
                        }}
                      >
                        <Avatar
                          sx={{
                            width: 34,
                            height: 34,
                            fontSize: 13,
                            fontWeight: 800,
                            bgcolor: avatarColor(recipient.userId),
                          }}
                        >
                          {initials(recipient.name || recipient.email)}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                            {recipient.name}
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.75}
                            useFlexGap
                            flexWrap="wrap"
                            sx={{ mt: 0.5 }}
                          >
                            <AccessChip
                              access={getRecipientAccessStatus(recipient.userId)}
                              hasTargets={item.deviceIds.length + item.groupIds.length > 0}
                            />
                            {telegramEnabled && <TelegramChip linked={recipient.telegramLinked} />}
                            {pushEnabled && <PushChip devices={recipient.pushDevices} />}
                            {whatsappEnabled && <WhatsAppChip phone={recipient.maskedPhone} />}
                          </Stack>
                        </Box>
                        <Tooltip title="Quitar destinatario">
                          <IconButton
                            size="small"
                            aria-label={`Quitar ${recipient.name}`}
                            onClick={() =>
                              setItem((current) => ({
                                ...current,
                                recipientIds: current.recipientIds.filter(
                                  (userId) => userId !== recipient.userId,
                                ),
                              }))
                            }
                          >
                            <CloseIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    ))}
                  </Paper>
                ) : (
                  <Alert severity="error">Agrega al menos un destinatario.</Alert>
                )}
                {!!recipientIssues.length && (
                  <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                    <Box
                      component="button"
                      type="button"
                      aria-expanded={recipientIssuesOpen}
                      onClick={() => setRecipientIssuesOpen((open) => !open)}
                      sx={{
                        width: '100%',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 1,
                        px: 1.5,
                        py: 1.25,
                        border: 0,
                        bgcolor: 'transparent',
                        color: 'text.primary',
                        cursor: 'pointer',
                        textAlign: 'left',
                        font: 'inherit',
                      }}
                    >
                      {issueErrors ? (
                        <ErrorOutlineIcon color="error" fontSize="small" />
                      ) : (
                        <WarningAmberIcon color="warning" fontSize="small" />
                      )}
                      <Typography variant="body2" sx={{ fontWeight: 800, flex: '1 1 160px' }}>
                        {`${recipientIssues.length} ${recipientIssues.length === 1 ? 'aviso' : 'avisos'} sobre destinatarios`}
                      </Typography>
                      {!!issueErrors && (
                        <Chip
                          size="small"
                          color="error"
                          variant="outlined"
                          label={`${issueErrors} no la recibirá${issueErrors > 1 ? 'n' : ''}`}
                        />
                      )}
                      {!!issueWarnings && (
                        <Chip
                          size="small"
                          color="warning"
                          variant="outlined"
                          label={`${issueWarnings} advertencia${issueWarnings > 1 ? 's' : ''}`}
                        />
                      )}
                      {recipientIssuesOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    </Box>
                    <Collapse in={recipientIssuesOpen}>
                      <Stack spacing={0.75} sx={{ px: 1.5, pb: 1.5 }}>
                        {recipientIssues.map((issue) => (
                          <Alert
                            key={issue.key}
                            severity={issue.severity}
                            sx={{ py: 0.25 }}
                            action={
                              issue.href ? (
                                <Button color="inherit" size="small" href={issue.href}>
                                  {issue.action}
                                </Button>
                              ) : null
                            }
                          >
                            {issue.content}
                          </Alert>
                        ))}
                      </Stack>
                    </Collapse>
                  </Paper>
                )}
                {telegramEnabled && (
                  <Button href="/settings/integrations/telegram" sx={{ alignSelf: 'flex-start' }}>
                    Administrar vinculaciones Telegram
                  </Button>
                )}
              </Stack>
            )}
          </FormStepPanel>
        );
      default:
        return (
          <FormStepPanel
            title="Resumen de configuración"
            description="Verifica la información antes de guardar la alerta."
          >
            <Stack spacing={2}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: alpha(eliteGreen, 0.06),
                  border: '1px solid',
                  borderColor: alpha(eliteGreen, 0.21),
                }}
              >
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  alignItems={{ sm: 'center' }}
                >
                  <Avatar sx={{ bgcolor: eliteGreen, color: '#fff' }}>
                    {eventIcon(item.type)}
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="h6" sx={{ fontWeight: 900 }}>
                      {item.name || 'Alerta sin nombre'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {getTypeLabel(item.type)}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                    <Chip
                      size="small"
                      label={item.active ? 'Activa' : 'Inactiva'}
                      color={item.active ? 'success' : 'default'}
                    />
                    <Chip
                      size="small"
                      label={getSeverity(item.severity).label}
                      color={getSeverity(item.severity).color}
                    />
                  </Stack>
                </Stack>
              </Box>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                  gap: 1.5,
                }}
              >
                {[
                  [
                    'Condición',
                    isConditionlessAlert(item.type)
                      ? item.type === 'powerCut'
                        ? 'Corte de energía reportado por el GPS; sin condición de velocidad'
                        : 'Ingreso o salida detectada por posición; sin condición de velocidad'
                      : `${operators.find((operator) => operator.value === item.operator)?.label || item.operator} ${item.limitValue} km/h`,
                  ],
                  [
                    'Vehículos / flotas',
                    selectedVehicleOptions.length
                      ? `${selectedVehicleOptions.length} seleccionados`
                      : 'Todos los permitidos',
                  ],
                  [
                    'Geocercas',
                    selectedGeofenceOptions.length
                      ? `${selectedGeofenceOptions.length} seleccionadas`
                      : 'Sin restriccion',
                  ],
                  [
                    'Canales activos',
                    notificationChannels
                      .filter((channel) => item.attributes.notifications?.includes(channel.key))
                      .map((channel) => channel.label)
                      .join(', ') || 'Ninguno',
                  ],
                  ...(pushEnabled
                    ? [
                        [
                          'Recibirán el push',
                          `${pushReach} de ${selectedRecipients.length} (con app y acceso al vehículo${
                            isGeofenceTransition(item.type) && item.geofenceIds.length
                              ? ' y a la geocerca'
                              : ''
                          })`,
                        ],
                      ]
                    : []),
                  ...(telegramEnabled
                    ? [
                        [
                          'Recibirán Telegram',
                          `${telegramReach} de ${selectedRecipients.length} (con Telegram y acceso)`,
                        ],
                      ]
                    : []),
                  ...(whatsappEnabled
                    ? [
                        [
                          'Recibirán WhatsApp · con costo',
                          `${whatsappReach} de ${selectedRecipients.length} (con teléfono y acceso) · máx. 1 por vehículo cada ${whatsappIntervalLabel(item.attributes)}`,
                        ],
                      ]
                    : []),
                ].map(([label, value]) => (
                  <Paper key={label} variant="outlined" sx={{ p: 1.5, borderRadius: 1.5 }}>
                    <Typography variant="caption" color="text.secondary">
                      {label}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 800 }}>
                      {value}
                    </Typography>
                  </Paper>
                ))}
              </Box>
              {item.description && (
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Descripción
                  </Typography>
                  <Typography variant="body2">{item.description}</Typography>
                </Box>
              )}
            </Stack>
          </FormStepPanel>
        );
    }
  };

  const conditionText = (alert) => {
    if (alert.type !== 'speed') {
      return '-';
    }
    const operator =
      operators.find((itemOperator) => itemOperator.value === alert.operator)?.label || 'Mayor que';
    return `${operator} ${alert.limitValue} km/h`;
  };

  const renderEventActions = (event) => (
    <Stack direction="row" spacing={0.5} justifyContent="flex-end">
      <Tooltip title="Ver en mapa">
        <span>
          <IconButton
            size="small"
            disabled={!hasEventLocation(event)}
            onClick={(clickEvent) => {
              clickEvent.stopPropagation();
              openEventMap(event);
            }}
          >
            <MapIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      {isPendingEvent(event) && !readonly && (
        <Tooltip title="Atender">
          <IconButton
            size="small"
            color="primary"
            onClick={(clickEvent) => {
              clickEvent.stopPropagation();
              openAttend(event);
            }}
          >
            <CheckCircleIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Stack>
  );

  const renderAttendPanel = (event) => (
    <AlertAttendPanel
      event={{
        ...event,
        timeLabel: isToday(event.eventTime)
          ? `hoy ${formatClock(event.eventTime)}`
          : formatDateTime(event.eventTime),
      }}
      severity={severityTone(event.severity)}
      icon={eventIcon(event.type)}
      facts={[
        ...(hasThreshold(event)
          ? [
              ['Valor detectado', `${formatNumber(event.value)} ${event.unit || ''}`, true],
              ['Límite', `${formatNumber(event.threshold)} ${event.unit || ''}`],
            ]
          : [
              ['Tipo', getTypeLabel(event.type), true],
              ['Detectada', formatDateTime(event.eventTime)],
            ]),
        ['Conductor', event.driverName || '-'],
        ['Flota', event.groupName || '-'],
      ]}
      location={eventLocation(event)}
      hasLocation={hasEventLocation(event)}
      user={user}
      readonly={readonly}
      onLocation={() => openEventMap(event)}
      onClose={() => setSelectedEvent(null)}
      onSaved={handleAttendSaved}
    />
  );

  // Tipo, severidad, estado y flota: comunes a «En tiempo real» y a «Historial».
  const renderFilterFields = (currentFilters, setCurrentFilters) => (
    <>
      <FormControl>
        <InputLabel>Tipo</InputLabel>
        <Select
          label="Tipo"
          value={currentFilters.type}
          onChange={(event) =>
            setCurrentFilters((current) => ({ ...current, type: event.target.value }))
          }
        >
          <MenuItem value="all">Todos</MenuItem>
          {alertTypes.map((type) => (
            <MenuItem key={type.value} value={type.value}>
              {type.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl>
        <InputLabel>Severidad</InputLabel>
        <Select
          label="Severidad"
          value={currentFilters.severity}
          onChange={(event) =>
            setCurrentFilters((current) => ({ ...current, severity: event.target.value }))
          }
        >
          <MenuItem value="all">Todas</MenuItem>
          {severities.map((severity) => (
            <MenuItem key={severity.value} value={severity.value}>
              {severity.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl>
        <InputLabel>Estado</InputLabel>
        <Select
          label="Estado"
          value={currentFilters.status}
          onChange={(event) =>
            setCurrentFilters((current) => ({ ...current, status: event.target.value }))
          }
        >
          <MenuItem value="all">Todos</MenuItem>
          {Object.entries(statusLabels).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <Autocomplete
        options={targetOptions}
        value={currentFilters.target}
        isOptionEqualToValue={(option, value) => optionKey(option) === optionKey(value)}
        getOptionLabel={(option) => option?.label || ''}
        onChange={(_, selected) =>
          setCurrentFilters((current) => ({ ...current, target: selected }))
        }
        renderInput={(params) => <TextField {...params} label="Flota / vehículo" />}
      />
    </>
  );

  const renderEventFilters = (currentFilters, setCurrentFilters, expanded = true, onToggle) => (
    <Paper
      elevation={0}
      sx={{
        px: 2,
        py: expanded ? 2 : 0.75,
        borderRadius: '14px',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: expanded ? 2 : 0 }}>
        <FilterAltIcon color="action" fontSize="small" />
        <Typography sx={{ flex: 1, fontWeight: 700, fontSize: 14 }}>Filtros</Typography>
        {onToggle && (
          <Tooltip title={expanded ? 'Contraer filtros' : 'Expandir filtros'}>
            <IconButton
              size="small"
              onClick={onToggle}
              aria-label={expanded ? 'Contraer filtros' : 'Expandir filtros'}
            >
              {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            </IconButton>
          </Tooltip>
        )}
      </Stack>
      <Collapse in={expanded} timeout="auto" unmountOnExit>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              md: '2fr repeat(5, 1fr)',
            },
            gap: 1.5,
            ...filterControlStyles,
          }}
        >
          <TextField
            label="Buscar vehículo, conductor o alerta"
            value={currentFilters.search}
            onChange={(event) =>
              setCurrentFilters((current) => ({ ...current, search: event.target.value }))
            }
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
          />
          {renderFilterFields(currentFilters, setCurrentFilters)}
          <TextField
            type="date"
            label="Fecha"
            value={currentFilters.date}
            onChange={(event) =>
              setCurrentFilters((current) => ({ ...current, date: event.target.value }))
            }
            InputLabelProps={{ shrink: true }}
          />
          <FormControlLabel
            sx={{ m: 0, minHeight: 56 }}
            control={
              <Switch
                checked={currentFilters.recent}
                onChange={(event) =>
                  setCurrentFilters((current) => ({ ...current, recent: event.target.checked }))
                }
              />
            }
            label="Mas reciente"
          />
        </Box>
      </Collapse>
    </Paper>
  );

  const renderHistoryFilters = () => (
    <FilterBar
      columns={6}
      onShow={showHistory}
      onClear={() => setHistoryFilters(defaultHistoryFilters())}
      loading={historyLoading}
      pending={historyPending}
    >
      <TextField
        type="date"
        label="Desde"
        value={historyFilters.from}
        onChange={(event) =>
          setHistoryFilters((current) => ({ ...current, from: event.target.value }))
        }
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        type="date"
        label="Hasta"
        value={historyFilters.to}
        onChange={(event) =>
          setHistoryFilters((current) => ({ ...current, to: event.target.value }))
        }
        slotProps={{ inputLabel: { shrink: true } }}
      />
      {renderFilterFields(historyFilters, setHistoryFilters)}
    </FilterBar>
  );

  const exportHistory = async () => {
    if (!historyEvents.length) {
      return;
    }
    setExportingHistory(true);
    try {
      const rows = historyEvents.map((event) => ({
        Fecha: formatDateTime(event.eventTime),
        Estado: statusLabels[event.status] || event.status,
        Severidad: getSeverity(event.severity).label,
        Alerta: event.alertName || '',
        Vehículo: event.deviceName || '',
        Conductor: event.driverName || '',
        Tipo: getTypeLabel(event.type),
        Valor: Number(event.value || 0),
        Limite: Number(event.threshold || 0),
        Unidad: event.unit || '',
        Ubicación: eventLocation(event),
        'Atendido por': attendedByLabel(event),
        'Fecha de atención': formatDateTime(event.attendedAt || event.acknowledgedAt),
        Comentario: event.attendComment || '',
        'Fecha de resolucion': formatDateTime(event.resolvedAt),
        'Fecha de descarte': formatDateTime(event.dismissedAt),
      }));
      await exportExcel(
        'Historial de eventos de alerta',
        `historial-alertas-${new Date().toISOString().slice(0, 10)}.xlsx`,
        new Map([['Eventos', rows]]),
        theme,
      );
    } catch (error) {
      setSaveError(error.message || 'No se pudo descargar el historial');
    } finally {
      setExportingHistory(false);
    }
  };

  const renderEventCards = () => (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          lg: selectedEventDetail ? 'minmax(0, 1fr) 380px' : '1fr',
        },
        gap: 1.5,
        alignItems: 'start',
      }}
    >
      <Stack spacing={1.25}>
        {realtimeEvents.map((event) => (
          <AlertEventCard
            key={event.id}
            event={event}
            severity={severityTone(event.severity)}
            icon={eventIcon(event.type)}
            fact={eventFact(event)}
            location={eventLocation(event)}
            time={formatEventTime(event.eventTime)}
            ago={relativeTime(event.eventTime).toLowerCase()}
            statusLabel={event.status === 'acknowledged' ? 'En atención' : 'Sin atender'}
            selected={selectedEventDetail?.id === event.id}
            onClick={() => setSelectedEvent(event)}
          />
        ))}
        {!realtimeEvents.length && (
          <Paper
            elevation={0}
            sx={{
              p: 5,
              textAlign: 'center',
              borderRadius: '14px',
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Avatar
              sx={{
                width: 56,
                height: 56,
                mx: 'auto',
                mb: 1.25,
                borderRadius: '16px',
                bgcolor: alpha(eliteGreen, 0.1),
                color: eliteGreen,
              }}
            >
              <CheckIcon />
            </Avatar>
            <Typography sx={{ fontWeight: 800 }}>
              {events.some(isPendingEvent) ? 'Sin resultados' : 'Todo atendido'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {events.some(isPendingEvent)
                ? 'No hay alertas pendientes con los filtros seleccionados.'
                : 'No hay alertas pendientes. Las atendidas están en Historial.'}
            </Typography>
          </Paper>
        )}
      </Stack>
      {selectedEventDetail && (
        <Paper
          elevation={0}
          sx={{
            display: { xs: 'none', lg: 'flex' },
            flexDirection: 'column',
            borderRadius: '16px',
            border: '1px solid',
            borderColor: 'divider',
            overflow: 'hidden',
            position: 'sticky',
            top: 16,
            maxHeight: 'calc(100vh - 140px)',
            boxShadow: '0 2px 6px rgba(15,23,42,.06), 0 18px 44px rgba(15,23,42,.12)',
          }}
        >
          {isPendingEvent(selectedEventDetail)
            ? renderAttendPanel(selectedEventDetail)
            : renderEventDetail(selectedEventDetail)}
        </Paper>
      )}
    </Box>
  );

  const historyCounts = useMemo(
    () =>
      historyEvents.reduce((counts, event) => {
        counts[event.status] = (counts[event.status] || 0) + 1;
        return counts;
      }, {}),
    [historyEvents],
  );

  const renderHistoryTable = () => (
    <>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 2.75,
          rowGap: 0.75,
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography sx={{ fontWeight: 700 }}>
          {`${historyEvents.length} ${historyEvents.length === 1 ? 'evento' : 'eventos'}`}
        </Typography>
        {Object.entries(statusLabels)
          .filter(([status]) => historyCounts[status])
          .map(([status, label]) => (
            <Box
              key={status}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 13 }}
            >
              <Box
                sx={(theme) => ({
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  bgcolor:
                    statusColors[status] === 'default'
                      ? theme.palette.text.disabled
                      : theme.palette[statusColors[status]].main,
                })}
              />
              <Box component="span" sx={{ color: 'text.secondary' }}>
                {label}
              </Box>
              <Box component="span" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {historyCounts[status]}
              </Box>
            </Box>
          ))}
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" color="text.secondary">
          {`${formatInputDate(appliedHistoryFilters.from)} – ${formatInputDate(appliedHistoryFilters.to)}`}
        </Typography>
      </Box>
      <TableContainer>
        <Table
          size="small"
          sx={{
            '& th': {
              fontSize: 11.5,
              fontWeight: 600,
              color: 'text.secondary',
              textTransform: 'uppercase',
              letterSpacing: '.04em',
              bgcolor: 'action.hover',
              whiteSpace: 'nowrap',
            },
            '& td': { verticalAlign: 'top', py: 1.25, borderColor: 'divider' },
            '& th, & td': { px: 2 },
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell>Fecha</TableCell>
              <TableCell>Alerta</TableCell>
              <TableCell>Vehículo</TableCell>
              <TableCell>Valor</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell>Atendido por</TableCell>
              <TableCell>Comentario</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {historyEvents.map((event) => {
              const severity = severityTone(event.severity);
              const attendedBy = attendedByLabel(event);
              const attendedAt =
                event.attendedAt || event.resolvedAt || event.dismissedAt || event.acknowledgedAt;
              return (
                <TableRow
                  key={event.id}
                  hover
                  onClick={() => setSelectedEvent(event)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    {formatDay(event.eventTime)}
                    <Typography variant="caption" color="text.disabled" sx={{ display: 'block' }}>
                      {formatClock(event.eventTime)}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ minWidth: 180 }}>
                    <SeverityMark
                      color={severity.color}
                      label={event.alertName || getTypeLabel(event.type)}
                      caption={severity.label}
                    />
                  </TableCell>
                  <TableCell sx={{ minWidth: 120 }}>
                    {event.deviceName || '-'}
                    {event.driverName && event.driverName !== '-' && (
                      <Typography variant="caption" color="text.disabled" sx={{ display: 'block' }}>
                        {event.driverName}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    {hasThreshold(event) ? `${formatNumber(event.value)} ${event.unit || ''}` : '-'}
                  </TableCell>
                  <TableCell>
                    <StatusPill
                      label={statusLabels[event.status] || event.status}
                      tone={statusColors[event.status]}
                    />
                  </TableCell>
                  <TableCell sx={{ minWidth: 160 }}>
                    {attendedBy ? (
                      <PersonCell
                        name={attendedBy}
                        caption={
                          attendedAt
                            ? `${formatDay(attendedAt).slice(0, 5)} · ${formatClock(attendedAt)}`
                            : ''
                        }
                      />
                    ) : (
                      '-'
                    )}
                  </TableCell>
                  <TableCell sx={{ minWidth: 200, maxWidth: 320 }}>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      title={event.attendComment || ''}
                      sx={{
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {event.attendComment || '-'}
                    </Typography>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );

  const renderHistory = () => (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <SectionHeader
        title="Historial de eventos"
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={exportingHistory ? <CircularProgress size={16} /> : <DownloadIcon />}
            disabled={!historyEvents.length || exportingHistory}
            onClick={exportHistory}
            sx={{ borderColor: 'divider', fontWeight: 600 }}
          >
            Descargar Excel
          </Button>
        }
      />
      {renderHistoryFilters()}
      <Paper
        elevation={0}
        sx={{
          borderRadius: '12px',
          border: '1px solid',
          borderColor: 'divider',
          overflow: 'hidden',
        }}
      >
        {!appliedHistoryFilters && (
          <EmptyState icon={<FilterAltIcon />} title="Aún no hay resultados" />
        )}
        {appliedHistoryFilters && !historyEvents.length && (
          <EmptyState icon={<SearchIcon />} title="No se encontraron eventos" />
        )}
        {appliedHistoryFilters && historyEvents.length > 0 && renderHistoryTable()}
      </Paper>
    </Box>
  );

  const renderEventDetail = (event, showClose = true) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <Box
        sx={{
          p: 2.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
          background: `linear-gradient(135deg, ${alpha(eliteGreen, 0.09)} 0%, transparent 72%)`,
        }}
      >
        <Stack direction="row" spacing={1.5} alignItems="flex-start">
          <Avatar
            sx={{ width: 44, height: 44, bgcolor: alpha(eliteGreen, 0.12), color: eliteGreen }}
          >
            {eventIcon(event.type)}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              variant="h6"
              noWrap
              title={event.alertName}
              sx={{ fontWeight: 900, lineHeight: 1.25 }}
            >
              {event.alertName}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {getTypeLabel(event.type)} · {formatDateTime(event.eventTime)}
            </Typography>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              <Chip
                size="small"
                label={statusLabels[event.status] || event.status}
                color={statusColors[event.status]}
              />
              <Chip
                size="small"
                variant="outlined"
                label={`Severidad ${getSeverity(event.severity).label}`}
                color={getSeverity(event.severity).color}
              />
            </Stack>
          </Box>
          {showClose && (
            <IconButton aria-label="Cerrar detalle" onClick={() => setSelectedEvent(null)}>
              <CloseIcon />
            </IconButton>
          )}
        </Stack>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2.5 }}>
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 800 }}>
              Vehículo
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 900, mb: 1.5 }}>
              {event.deviceName || 'Sin identificar'}
            </Typography>
            <Box
              sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}
            >
              {[
                ['Conductor', event.driverName || '-'],
                ['Flota', event.groupName || '-'],
              ].map(([label, value]) => (
                <Box key={label} sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary">
                    {label}
                  </Typography>
                  <Typography variant="body2" noWrap title={value} sx={{ fontWeight: 700 }}>
                    {value}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 1.5 }}>
              Condición detectada
            </Typography>
            <Box
              sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25 }}
            >
              <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: alpha(eliteGreen, 0.07) }}>
                <Typography variant="caption" color="text.secondary">
                  Valor detectado
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 900 }}>
                  {Number(event.value || 0).toFixed(1)} {event.unit}
                </Typography>
              </Box>
              <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover' }}>
                <Typography variant="caption" color="text.secondary">
                  Limite configurado
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 900 }}>
                  {Number(event.threshold || 0).toFixed(1)} {event.unit}
                </Typography>
              </Box>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              Alerta configurada
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {event.alertConfig?.name || event.alertName || '-'}
            </Typography>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
              <MapIcon sx={{ color: eliteGreen }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 900 }}>
                Ubicación
              </Typography>
            </Stack>
            <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
              {eventLocation(event)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {hasEventLocation(event)
                ? `${Number(event.latitude).toFixed(5)}, ${Number(event.longitude).toFixed(5)}`
                : 'Coordenadas no disponibles'}
            </Typography>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 1 }}>
              Canales notificados
            </Typography>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {notificationChannels
                .filter((channel) =>
                  normalizeNotificationChannels(
                    event.alertConfig?.attributes?.notifications,
                  ).includes(channel.key),
                )
                .map((channel) => (
                  <Chip key={channel.key} size="small" label={channel.label} />
                ))}
              {!notificationChannels.some((channel) =>
                normalizeNotificationChannels(
                  event.alertConfig?.attributes?.notifications,
                ).includes(channel.key),
              ) && (
                <Typography variant="body2" color="text.secondary">
                  Sin canales registrados
                </Typography>
              )}
            </Stack>
          </Paper>

          {event.attendedAt && (
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 1.25 }}>
                {event.status === 'dismissed' ? 'Descartada' : 'Atención'}
              </Typography>
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1.25 }}>
                <Avatar sx={{ width: 32, height: 32, fontSize: 12.5, bgcolor: 'primary.main' }}>
                  {initials(attendedByLabel(event))}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {attendedByLabel(event)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {formatDateTime(event.attendedAt)}
                  </Typography>
                </Box>
              </Stack>
              <Typography
                variant="body2"
                sx={{
                  p: 1.25,
                  borderRadius: 1.5,
                  bgcolor: 'action.hover',
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                }}
              >
                {event.attendComment}
              </Typography>
            </Paper>
          )}

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 1.25 }}>
              Línea de tiempo
            </Typography>
            {[
              ['Evento generado', event.eventTime],
              ['Notificacion enviada', event.attributes?.notificationTime],
              [
                attendedByLabel(event) ? `Atendido por ${attendedByLabel(event)}` : 'Atendido',
                event.attendedAt || event.acknowledgedAt,
              ],
              [
                event.status === 'dismissed' ? 'Descartado' : 'Resuelto',
                event.resolvedAt || event.dismissedAt,
              ],
            ].map(([label, value], index, timeline) => (
              <Stack key={label} direction="row" spacing={1.25} sx={{ minHeight: 48 }}>
                <Stack alignItems="center" sx={{ width: 12 }}>
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      mt: 0.5,
                      borderRadius: '50%',
                      bgcolor: value ? eliteGreen : 'divider',
                    }}
                  />
                  {index < timeline.length - 1 && (
                    <Box sx={{ width: 2, flex: 1, bgcolor: 'divider' }} />
                  )}
                </Stack>
                <Box sx={{ pb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {value ? formatDateTime(value) : 'Pendiente'}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Paper>
        </Stack>
      </Box>

      <Box
        sx={{ p: 1.5, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}
      >
        <Stack direction="row" justifyContent="flex-end">
          {renderEventActions(event)}
        </Stack>
      </Box>
    </Box>
  );

  return (
    <PageLayout menu={<MonitoringMenu />} breadcrumbs={['Monitoreo', 'Alertas']}>
      <Box sx={{ p: { xs: 2, md: 3 }, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Snackbar
          open={saveSuccess}
          autoHideDuration={3500}
          onClose={() => setSaveSuccess(false)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        >
          <Alert onClose={() => setSaveSuccess(false)} severity="success" variant="filled">
            Alerta guardada correctamente
          </Alert>
        </Snackbar>

        {saveError && (
          <Alert severity="error" onClose={() => setSaveError('')}>
            {saveError}
          </Alert>
        )}

        <Paper
          elevation={0}
          sx={{
            px: { xs: 1.5, md: 2 },
            pt: { xs: 1.25, md: 1.5 },
            borderRadius: '14px',
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2 }}>
                Alertas
              </Typography>
            </Box>
            {!readonly && tabConfig && (
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<AddIcon />}
                onClick={openNew}
                sx={{
                  minHeight: 36,
                  borderRadius: '10px',
                  borderColor: 'divider',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                }}
              >
                Nueva alerta
              </Button>
            )}
          </Stack>
          <Tabs
            value={activeTab}
            onChange={(_, value) => setActiveTab(value)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ mt: 0.5, minHeight: 42, '& .MuiTab-root': { minHeight: 42, fontWeight: 700 } }}
          >
            {tabRealtime && (
              <Tab
                value={0}
                iconPosition="end"
                icon={
                  eventKpis.pending ? (
                    <Box
                      component="span"
                      sx={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: '#fff',
                        bgcolor: 'error.main',
                        borderRadius: 999,
                        px: 0.75,
                        lineHeight: '18px',
                      }}
                    >
                      {eventKpis.pending}
                    </Box>
                  ) : undefined
                }
                label="En tiempo real"
              />
            )}
            {tabHistory && <Tab value={1} label="Historial" />}
            {tabConfig && <Tab value={2} label="Configuración" />}
          </Tabs>
        </Paper>

        {activeTab === 0 && tabRealtime && (
          <>
            <Paper
              elevation={0}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, 1fr)' },
                borderRadius: '14px',
                border: '1px solid',
                borderColor: 'divider',
                overflow: 'hidden',
                ...kpiStripCells,
              }}
            >
              <KpiItem
                title="Pendientes"
                value={eventKpis.pending}
                color={theme.palette.warning.main}
              />
              <KpiItem
                title="Críticas"
                value={eventKpis.critical}
                color={severityColors.critical}
              />
              <KpiItem
                title="Atendidas hoy"
                value={eventKpis.attendedToday}
                color={theme.palette.success.main}
              />
              <KpiItem
                title="Tiempo medio de atención"
                value={eventKpis.averageLabel}
                color={theme.palette.info.main}
              />
            </Paper>
            {renderEventFilters(eventFilters, setEventFilters, realtimeFiltersExpanded, () =>
              setRealtimeFiltersExpanded((current) => !current),
            )}
            {renderEventCards()}
          </>
        )}

        {activeTab === 1 && tabHistory && <>{renderHistory()}</>}

        {activeTab === 2 && tabConfig && (
          <>
            <Paper
              elevation={0}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, 1fr)' },
                borderRadius: '14px',
                border: '1px solid',
                borderColor: 'divider',
                overflow: 'hidden',
                ...kpiStripCells,
              }}
            >
              <KpiItem
                title="Alertas activas"
                value={kpis.active}
                color={theme.palette.success.main}
              />
              <KpiItem
                title="Alertas inactivas"
                value={kpis.inactive}
                color={theme.palette.text.disabled}
              />
              <KpiItem title="Eventos hoy" value={kpis.today} color={theme.palette.info.main} />
              <KpiItem title="Críticas" value={kpis.critical} color={severityColors.critical} />
              <KpiItem title="Sin atender" value={kpis.open} color={theme.palette.warning.main} />
            </Paper>

            <Paper
              elevation={0}
              sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}
            >
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
                <FilterAltIcon color="action" />
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  Filtros
                </Typography>
              </Stack>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '2fr repeat(4, 1fr)' },
                  gap: 1.5,
                  ...filterControlStyles,
                }}
              >
                <TextField
                  label="Buscar por nombre"
                  value={filters.search}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, search: event.target.value }))
                  }
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon />
                      </InputAdornment>
                    ),
                  }}
                />
                <FormControl>
                  <InputLabel>Tipo</InputLabel>
                  <Select
                    label="Tipo"
                    value={filters.type}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, type: event.target.value }))
                    }
                  >
                    <MenuItem value="all">Todos</MenuItem>
                    {alertTypes.map((type) => (
                      <MenuItem key={type.value} value={type.value}>
                        {type.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl>
                  <InputLabel>Estado</InputLabel>
                  <Select
                    label="Estado"
                    value={filters.status}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, status: event.target.value }))
                    }
                  >
                    <MenuItem value="all">Todos</MenuItem>
                    <MenuItem value="active">Activa</MenuItem>
                    <MenuItem value="inactive">Inactiva</MenuItem>
                  </Select>
                </FormControl>
                <FormControl>
                  <InputLabel>Severidad</InputLabel>
                  <Select
                    label="Severidad"
                    value={filters.severity}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, severity: event.target.value }))
                    }
                  >
                    <MenuItem value="all">Todas</MenuItem>
                    {severities.map((severity) => (
                      <MenuItem key={severity.value} value={severity.value}>
                        {severity.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Autocomplete
                  options={targetOptions}
                  value={filters.target}
                  isOptionEqualToValue={(option, value) => optionKey(option) === optionKey(value)}
                  getOptionLabel={(option) => option?.label || ''}
                  onChange={(_, selected) =>
                    setFilters((current) => ({ ...current, target: selected }))
                  }
                  renderInput={(params) => <TextField {...params} label="Vehículo / flota" />}
                />
              </Box>
            </Paper>

            <Paper
              elevation={0}
              sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}
            >
              <Typography variant="h6" sx={{ mb: 2, fontWeight: 900 }}>
                Alertas configuradas
              </Typography>
              <TableContainer>
                <Table size="small" className={tableClasses.table}>
                  <TableHead>
                    <TableRow
                      sx={{
                        '& th': {
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          color:
                            theme.palette.mode === 'dark'
                              ? theme.palette.primary.main
                              : theme.palette.primary.dark,
                          fontWeight: 900,
                          textTransform: 'uppercase',
                          letterSpacing: 0,
                          fontSize: 12,
                        },
                      }}
                    >
                      <TableCell>Estado</TableCell>
                      <TableCell>Nombre</TableCell>
                      <TableCell>Notificación</TableCell>
                      <TableCell>Tipo</TableCell>
                      <TableCell>Condición</TableCell>
                      <TableCell>Severidad</TableCell>
                      <TableCell>Vehículos / flotas</TableCell>
                      <TableCell>Geocercas / grupos</TableCell>
                      <TableCell>Ultima actualizacion</TableCell>
                      <TableCell align="right">Acciones</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredAlerts.map((alert) => (
                      <TableRow key={alert.id} hover>
                        <TableCell>
                          <Chip
                            size="small"
                            label={alert.active ? 'Activa' : 'Inactiva'}
                            color={alert.active ? 'success' : 'default'}
                            sx={{ fontWeight: 800 }}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 800 }}>
                            {alert.name}
                          </Typography>
                          {alert.description && (
                            <Typography variant="caption" color="text.secondary">
                              {alert.description}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {alert.attributes.notifications?.length ? (
                            <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                              {notificationChannels
                                .filter((channel) =>
                                  alert.attributes.notifications.includes(channel.key),
                                )
                                .map((channel) => {
                                  const usesRecipients = recipientChannels.includes(channel.key);
                                  const linked = (recipient) => {
                                    if (channel.key === 'telegram') return recipient.telegramLinked;
                                    if (channel.key === 'whatsapp') return recipient.whatsappReady;
                                    return recipient.pushDevices > 0;
                                  };
                                  const withoutRecipients =
                                    usesRecipients && !alert.recipientIds.length;
                                  const withUnlinkedRecipients =
                                    usesRecipients &&
                                    alert.recipientIds.some(
                                      (userId) =>
                                        !recipientOptions.find(
                                          (recipient) =>
                                            recipient.userId === userId && linked(recipient),
                                        ),
                                    );

                                  return (
                                    <Tooltip
                                      key={channel.key}
                                      title={
                                        withoutRecipients
                                          ? `${channel.label} sin destinatarios`
                                          : withUnlinkedRecipients
                                            ? {
                                                telegram:
                                                  'Hay destinatarios sin vincular a Telegram',
                                                whatsapp:
                                                  'Hay destinatarios sin teléfono registrado',
                                              }[channel.key] ||
                                              'Hay destinatarios sin la app vinculada'
                                            : `${channel.label} configurada correctamente`
                                      }
                                    >
                                      <Chip
                                        size="small"
                                        label={channel.label}
                                        color={
                                          withoutRecipients
                                            ? 'error'
                                            : withUnlinkedRecipients
                                              ? 'warning'
                                              : 'success'
                                        }
                                        variant="outlined"
                                      />
                                    </Tooltip>
                                  );
                                })}
                            </Stack>
                          ) : (
                            '-'
                          )}
                        </TableCell>
                        <TableCell>{getTypeLabel(alert.type)}</TableCell>
                        <TableCell>{conditionText(alert)}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={getSeverity(alert.severity).label}
                            color={getSeverity(alert.severity).color}
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell>
                          {(alert.deviceIds.length || 0) + (alert.groupIds.length || 0) || 'Todos'}
                        </TableCell>
                        <TableCell>
                          {(alert.geofenceIds.length || 0) + (alert.geofenceGroupIds.length || 0) ||
                            '-'}
                        </TableCell>
                        <TableCell>{formatDateTime(alert.updatedAt)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          {!readonly && (
                            <>
                              <Tooltip title="Editar">
                                <IconButton size="small" onClick={() => openEdit(alert)}>
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Duplicar">
                                <IconButton size="small" onClick={() => handleDuplicate(alert)}>
                                  <ContentCopyIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={alert.active ? 'Inactivar' : 'Activar'}>
                                <IconButton size="small" onClick={() => handleToggleActive(alert)}>
                                  <PowerSettingsNewIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Eliminar">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => setAlertToDelete(alert)}
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {!filteredAlerts.length && (
                      <TableRow>
                        <TableCell colSpan={9}>
                          <Box sx={{ py: 5, textAlign: 'center' }}>
                            <SpeedIcon sx={{ color: 'text.disabled', fontSize: 42, mb: 1 }} />
                            <Typography color="text.secondary">
                              No hay alertas para los filtros seleccionados
                            </Typography>
                          </Box>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </>
        )}

        <Drawer
          anchor="right"
          open={drawerOpen}
          onClose={saving ? undefined : () => setDrawerOpen(false)}
          PaperProps={{
            sx: { width: { xs: '100%', sm: 700 }, maxWidth: '100%', overflow: 'hidden' },
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              bgcolor: 'background.default',
            }}
          >
            <Stack
              direction="row"
              spacing={1.5}
              alignItems="center"
              sx={{
                px: { xs: 2, sm: 3 },
                py: 2,
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}
            >
              <Avatar sx={{ bgcolor: alpha(eliteGreen, 0.09), color: eliteGreen }}>
                {eventIcon(item.type)}
              </Avatar>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h5" sx={{ fontWeight: 900, lineHeight: 1.2 }}>
                  {item.id ? 'Editar alerta' : 'Nueva alerta'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {getTypeLabel(item.type)} · Paso {activeStep + 1} de {steps.length}
                </Typography>
              </Box>
              <IconButton
                aria-label="Cerrar formulario"
                onClick={() => setDrawerOpen(false)}
                disabled={saving}
              >
                <CloseIcon />
              </IconButton>
            </Stack>

            <Box
              sx={{
                px: { xs: 1, sm: 2 },
                py: 1.5,
                bgcolor: 'background.paper',
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Stepper
                activeStep={activeStep}
                alternativeLabel
                sx={{
                  '& .MuiStepIcon-root.Mui-active, & .MuiStepIcon-root.Mui-completed': {
                    color: eliteGreen,
                  },
                  '& .MuiStepLabel-label': { mt: 0.75, fontSize: 12, fontWeight: 700 },
                  '& .MuiStepLabel-label.Mui-active': { fontWeight: 900 },
                  '& .MuiStepConnector-line': { borderColor: 'divider' },
                }}
              >
                {steps.map((step) => (
                  <Step key={step}>
                    <StepLabel>{step}</StepLabel>
                  </Step>
                ))}
              </Stepper>
            </Box>

            <Box sx={{ flex: 1, overflowY: 'auto', p: { xs: 2, sm: 3 } }}>
              {saveError && (
                <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSaveError('')}>
                  {saveError}
                </Alert>
              )}
              {renderFormStep()}
            </Box>

            <Stack
              direction="row"
              spacing={1}
              justifyContent="space-between"
              sx={{
                px: { xs: 2, sm: 3 },
                py: 1.5,
                borderTop: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}
            >
              <Button
                variant="text"
                disabled={activeStep === 0 || saving}
                onClick={() => setActiveStep((step) => step - 1)}
              >
                Atrás
              </Button>
              {activeStep < steps.length - 1 ? (
                <Button
                  variant="contained"
                  onClick={() => setActiveStep((step) => step + 1)}
                  sx={{ minWidth: 120, bgcolor: eliteGreen }}
                >
                  Siguiente
                </Button>
              ) : (
                <Button
                  variant="contained"
                  startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                  disabled={saving || !formValid}
                  onClick={handleSave}
                  sx={{ minWidth: 120, bgcolor: eliteGreen }}
                >
                  Guardar
                </Button>
              )}
            </Stack>
          </Box>
        </Drawer>

        <Drawer
          anchor="right"
          open={
            Boolean(selectedEventDetail) && activeTab !== 2 && (compactDetail || activeTab === 1)
          }
          onClose={() => setSelectedEvent(null)}
          PaperProps={{
            sx: { width: { xs: '100%', sm: 460 }, maxWidth: '100%', overflow: 'hidden' },
          }}
        >
          {selectedEventDetail &&
            (activeTab === 0 && isPendingEvent(selectedEventDetail)
              ? renderAttendPanel(selectedEventDetail)
              : renderEventDetail(selectedEventDetail))}
        </Drawer>

        <Snackbar
          open={Boolean(attendNotice?.open)}
          autoHideDuration={6000}
          onClose={() => setAttendNotice((current) => current && { ...current, open: false })}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert
            severity="success"
            variant="filled"
            onClose={() => setAttendNotice((current) => current && { ...current, open: false })}
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  setActiveTab(1);
                  setSelectedEvent(attendNotice?.event);
                  setAttendNotice((current) => current && { ...current, open: false });
                }}
              >
                Ver en historial
              </Button>
            }
          >
            {attendNotice &&
              `${enrichedEvents.find((event) => event.id === attendNotice.event.id)?.alertName || 'Alerta'} ${
                attendNotice.dismiss ? 'descartada' : 'atendida'
              }`}
          </Alert>
        </Snackbar>

        <Dialog
          open={Boolean(alertToDelete)}
          onClose={deletingAlert ? undefined : () => setAlertToDelete(null)}
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle>Confirmar eliminacion</DialogTitle>
          <DialogContent>
            <Typography color="text.secondary">
              Esta accion eliminara permanentemente la alerta seleccionada.
            </Typography>
            <Typography sx={{ mt: 1, fontWeight: 800 }}>{alertToDelete?.name}</Typography>
          </DialogContent>
          <DialogActions>
            <Button disabled={deletingAlert} onClick={() => setAlertToDelete(null)}>
              Cancelar
            </Button>
            <Button
              color="error"
              variant="contained"
              disabled={deletingAlert}
              startIcon={
                deletingAlert ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <DeleteForeverIcon />
                )
              }
              onClick={handleConfirmDelete}
            >
              Eliminar
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </PageLayout>
  );
};

export default MonitoringAlertsPage;
