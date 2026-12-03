import { useEffect, useMemo, useRef } from 'react';
import { useTheme } from '@mui/material';
import { map } from './core/MapView';
import './summaryControl.css';

const summaryIcon =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>';

class SummaryControl {
  constructor(onClick, icon) {
    this.onClick = onClick;
    this.icon = icon;
  }

  onAdd() {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'maplibre-ctrl-summary';
    this.button.innerHTML = this.icon;
    this.badge = document.createElement('span');
    this.badge.className = 'maplibre-ctrl-summary-badge';
    this.badge.hidden = true;
    this.button.appendChild(this.badge);
    this.button.onclick = () => this.onClick();

    this.container = document.createElement('div');
    this.container.className = 'maplibregl-ctrl-group maplibregl-ctrl';
    this.container.appendChild(this.button);
    return this.container;
  }

  onRemove() {
    this.container.parentNode?.removeChild(this.container);
  }

  update({ open, label, badge }) {
    this.button.setAttribute('aria-pressed', String(open));
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    this.badge.hidden = badge == null;
    this.badge.textContent = badge == null ? '' : String(badge);
  }
}

// Botón de los controles del mapa que activa o desactiva algo del reporte, por defecto la
// tarjeta de resumen (MapReportSummary). icon: SVG en texto; badge: número opcional.
const MapSummaryControl = ({ open, label, onClick, icon = summaryIcon, badge }) => {
  const theme = useTheme();
  const handlerRef = useRef(onClick);
  handlerRef.current = onClick;
  const control = useMemo(() => new SummaryControl(() => handlerRef.current(), icon), [icon]);

  useEffect(() => {
    map.addControl(control, theme.direction === 'rtl' ? 'top-left' : 'top-right');
    return () => map.removeControl(control);
  }, [control, theme.direction]);

  useEffect(() => {
    control.update({ open, label, badge });
  }, [control, open, label, badge]);

  return null;
};

export default MapSummaryControl;
