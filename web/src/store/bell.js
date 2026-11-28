import { createSlice } from '@reduxjs/toolkit';

// Alertas del módulo Alertas que van a la campana del mapa (canal "bell").
// Las repeticiones de una misma alerta en un mismo vehículo se agrupan en una sola entrada
// para que la lista no se llene: se guarda cuántas fueron, la primera, la última y el valor máximo.
// "seenAt" marca hasta cuándo el usuario ya vio la campana (eventos y alertas).

export const BELL_LIMIT = 50;

const ACTIVE_STATUSES = ['open', 'acknowledged'];

export const bellAlertKey = (event) => `${event.alertId}-${event.deviceId}`;

const time = (value) => Date.parse(value) || 0;

const mergeEvent = (items, event) => {
  if (!event?.id || !ACTIVE_STATUSES.includes(event.status || 'open')) {
    return;
  }
  const key = bellAlertKey(event);
  const entry = items.find((item) => item.key === key);
  if (!entry) {
    items.push({
      ...event,
      key,
      ids: [event.id],
      count: 1,
      firstTime: event.eventTime,
      maxValue: event.value || 0,
      status: event.status || 'open',
    });
    return;
  }
  if (entry.ids.includes(event.id)) {
    return;
  }
  entry.ids.push(event.id);
  entry.count += 1;
  entry.maxValue = Math.max(entry.maxValue || 0, event.value || 0);
  if (time(event.eventTime) < time(entry.firstTime)) {
    entry.firstTime = event.eventTime;
  }
  if (event.status === 'open') {
    entry.status = 'open';
  }
  if (time(event.eventTime) >= time(entry.eventTime)) {
    const { firstTime, ids, count, maxValue, status } = entry;
    Object.assign(entry, event, { key, firstTime, ids, count, maxValue, status });
  }
};

const { reducer, actions } = createSlice({
  name: 'bell',
  initialState: {
    alerts: [],
    seenAt: 0,
  },
  reducers: {
    addAlerts(state, action) {
      [...action.payload]
        .sort((a, b) => time(a.eventTime) - time(b.eventTime))
        .forEach((event) => mergeEvent(state.alerts, event));
      state.alerts.sort((a, b) => time(b.eventTime) - time(a.eventTime));
      state.alerts.splice(BELL_LIMIT);
    },
    setAlertStatus(state, action) {
      const entry = state.alerts.find((item) => item.key === action.payload.key);
      if (entry) {
        entry.status = action.payload.status;
      }
    },
    removeAlert(state, action) {
      state.alerts = state.alerts.filter((item) => item.key !== action.payload);
    },
    removeAllAlerts(state) {
      state.alerts = [];
    },
    setSeen(state, action) {
      state.seenAt = action.payload;
    },
  },
});

export { actions as bellActions };
export { reducer as bellReducer };
