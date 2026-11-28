import { useEffect, useMemo, useRef } from 'react';
import { useTheme } from '@mui/material';
import { map } from '../core/MapView';
import './notification.css';

const statusClass = (status) =>
  `maplibregl-ctrl-icon maplibre-ctrl-notification maplibre-ctrl-notification-${status}`;

class NotificationControl {
  constructor(eventHandler) {
    this.eventHandler = eventHandler;
  }

  onAdd() {
    this.button = document.createElement('button');
    this.button.className = statusClass('off');
    this.button.type = 'button';
    this.button.onclick = () => this.eventHandler(this);

    // Cantidad sin ver, con el color de la alerta más grave.
    this.badge = document.createElement('span');
    this.badge.className = 'maplibre-ctrl-notification-badge';
    this.badge.hidden = true;
    this.button.appendChild(this.badge);

    this.container = document.createElement('div');
    this.container.className =
      'maplibregl-ctrl-group maplibregl-ctrl maplibre-ctrl-notification-group';
    this.container.appendChild(this.button);

    return this.container;
  }

  onRemove() {
    this.container.parentNode.removeChild(this.container);
  }

  setEnabled(enabled) {
    const ringing = this.button.classList.contains('maplibre-ctrl-notification-ring');
    this.button.className = statusClass(enabled ? 'on' : 'off');
    if (ringing) {
      this.button.classList.add('maplibre-ctrl-notification-ring');
    }
  }

  setBadge(count, color) {
    this.badge.hidden = !count;
    this.badge.textContent = count > 99 ? '99+' : String(count);
    this.badge.style.backgroundColor = color;
  }

  ring() {
    this.button.classList.remove('maplibre-ctrl-notification-ring');
    // Fuerza el reinicio de la animación.
    this.button.getBoundingClientRect();
    this.button.classList.add('maplibre-ctrl-notification-ring');
  }
}

const MapNotification = ({ enabled, count = 0, color, onClick }) => {
  const theme = useTheme();
  const control = useMemo(() => new NotificationControl(onClick), [onClick]);
  const previousCountRef = useRef(count);

  useEffect(() => {
    map.addControl(control, theme.direction === 'rtl' ? 'top-left' : 'top-right');
    return () => map.removeControl(control);
  }, [onClick]);

  useEffect(() => {
    control.setEnabled(enabled);
  }, [enabled]);

  useEffect(() => {
    control.setBadge(count, color);
    // No suena al cargar la página (eventos recuperados), solo con lo que llega después.
    if (count > previousCountRef.current && performance.now() > 8000) {
      control.ring();
    }
    previousCountRef.current = count;
  }, [control, count, color]);

  return null;
};

export default MapNotification;
