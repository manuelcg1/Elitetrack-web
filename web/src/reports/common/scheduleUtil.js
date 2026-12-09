import dayjs from 'dayjs';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import TimelineIcon from '@mui/icons-material/Timeline';
import PlayCircleFilledIcon from '@mui/icons-material/PlayCircleFilled';
import PauseCircleFilledIcon from '@mui/icons-material/PauseCircleFilled';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import PlaceIcon from '@mui/icons-material/Place';
import StarIcon from '@mui/icons-material/Star';
import MyLocationIcon from '@mui/icons-material/MyLocation';

export const REPORT_TYPES = [
  { key: 'events', label: 'reportEvents', icon: NotificationsActiveIcon, color: '#e11d48' },
  { key: 'route', label: 'reportPositions', icon: TimelineIcon, color: '#0ea5e9' },
  { key: 'trips', label: 'reportTrips', icon: PlayCircleFilledIcon, color: '#16a34a' },
  { key: 'stops', label: 'reportStops', icon: PauseCircleFilledIcon, color: '#d97706' },
  { key: 'summary', label: 'reportSummary', icon: FormatListBulletedIcon, color: '#6366f1' },
  { key: 'geofences', label: 'sharedGeofences', icon: PlaceIcon, color: '#7c3aed' },
  { key: 'combined', label: 'reportCombined', icon: StarIcon, color: '#0891b2' },
  { key: 'latest', label: 'reportLatestPosition', icon: MyLocationIcon, color: '#0f766e' },
];

export const reportType = (key) =>
  REPORT_TYPES.find((item) => item.key === key) || {
    key,
    label: key,
    icon: FormatListBulletedIcon,
    color: '#64748b',
  };

export const RANGES = ['today', 'previousDay', 'last7Days', 'previousWeek', 'previousMonth'];

export const rangeLabel = (range) =>
  `scheduledRange${range.charAt(0).toUpperCase()}${range.slice(1)}`;

const DEFAULT_RANGE = { daily: 'previousDay', weekly: 'previousWeek', monthly: 'previousMonth' };

export const defaultRange = (frequency) => DEFAULT_RANGE[frequency] || 'previousDay';

const list = (value) =>
  (value === undefined || value === null ? '' : String(value))
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const ids = (value) =>
  list(value)
    .map(Number)
    .filter((id) => id > 0);

const join = (values) => (values && values.length ? values.join(',') : undefined);

// Días ISO: 1 = lunes … 7 = domingo.
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export const isCustom = (report) => Boolean(report?.attributes?.frequency);

export const toForm = (report) => {
  const attributes = report?.attributes || {};
  const frequency = attributes.frequency || 'daily';
  const days = ids(attributes.days);
  const formats = list(attributes.formats);
  return {
    id: report?.id,
    type: report?.type || 'trips',
    description: report?.description || '',
    deviceIds: ids(attributes.deviceIds),
    groupIds: ids(attributes.groupIds),
    types: list(attributes.types),
    alarms: list(attributes.alarms),
    daily: attributes.daily === true || attributes.daily === 'true',
    frequency,
    days: days.length ? days : frequency === 'weekly' ? [1] : [1, 2, 3, 4, 5],
    monthDay: Number(attributes.monthDay) || 1,
    time: attributes.time || '07:00',
    range: attributes.range || defaultRange(frequency),
    userIds: ids(attributes.userIds),
    emails: list(attributes.emails),
    xlsx: formats.length ? formats.includes('xlsx') : true,
    link: formats.length ? formats.includes('link') : true,
    disabled: attributes.disabled === true,
    base: report,
  };
};

export const toReport = (form) => {
  const attributes = { ...(form.base?.attributes || {}) };
  const set = (key, value) => {
    if (value === undefined || value === null || value === '' || value === false) {
      delete attributes[key];
    } else {
      attributes[key] = value;
    }
  };
  set('frequency', form.frequency);
  set('days', form.frequency === 'monthly' ? undefined : join(form.days));
  set('monthDay', form.frequency === 'monthly' ? form.monthDay : undefined);
  set('time', form.time);
  set('range', form.range);
  set('deviceIds', join(form.deviceIds));
  set('groupIds', join(form.groupIds));
  set('types', form.type === 'events' ? join(form.types) : undefined);
  set('alarms', form.type === 'events' ? join(form.alarms) : undefined);
  set('daily', form.type === 'summary' && form.daily);
  set('userIds', join(form.userIds));
  set('emails', join(form.emails));
  set('formats', join([form.xlsx && 'xlsx', form.link && 'link'].filter(Boolean)));
  set('disabled', form.disabled);
  return {
    ...(form.base || {}),
    id: form.id || 0,
    type: form.type,
    description: form.description.trim(),
    calendarId: 0,
    attributes,
  };
};

const matches = (form, date) => {
  if (form.frequency === 'monthly') {
    const day = Math.max(1, Math.min(form.monthDay, date.daysInMonth()));
    return date.date() === day;
  }
  const days = form.days.length ? form.days : form.frequency === 'weekly' ? [1] : ALL_DAYS;
  const isoDay = date.day() === 0 ? 7 : date.day();
  return days.includes(isoDay);
};

// Próximo envío en la hora local del navegador (la misma regla que el servidor).
export const nextSlot = (form, now = dayjs()) => {
  const [hour, minute] = (form.time || '07:00').split(':').map(Number);
  for (let i = 0; i <= 62; i += 1) {
    const date = now.add(i, 'day').hour(hour).minute(minute).second(0).millisecond(0);
    if (matches(form, date) && date.isAfter(now)) {
      return date;
    }
  }
  return null;
};

// Periodo que cubriría un envío hecho en «slot» (para la vista previa).
export const previewPeriod = (form, slot) => {
  const today = slot.startOf('day');
  switch (form.range) {
    case 'today':
      return [today, slot];
    case 'last7Days':
      return [today.subtract(7, 'day'), today.subtract(1, 'second')];
    case 'previousWeek': {
      const monday = today.subtract((today.day() + 6) % 7, 'day');
      return [monday.subtract(7, 'day'), monday.subtract(1, 'second')];
    }
    case 'previousMonth': {
      const first = today.startOf('month');
      return [first.subtract(1, 'month'), first.subtract(1, 'second')];
    }
    default:
      return [today.subtract(1, 'day'), today.subtract(1, 'second')];
  }
};

export const isEmail = (value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
