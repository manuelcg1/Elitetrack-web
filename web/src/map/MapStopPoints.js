import { useCallback, useEffect, useId } from 'react';
import { useTheme } from '@mui/material/styles';
import { map } from './core/MapView';
import { findFonts } from './core/mapUtil';

// Color según el tiempo detenido: < 15 min, 15–60 min y más de 1 h.
export const stopTones = {
  short: '#3B82F6',
  medium: '#F59E0B',
  long: '#DC2626',
};

export const stopTone = (duration) => {
  if (duration < 15 * 60000) {
    return 'short';
  }
  return duration <= 60 * 60000 ? 'medium' : 'long';
};

const carPath = new Path2D(
  'M18.9 6a1.5 1.5 0 0 0-1.4-1h-11a1.5 1.5 0 0 0-1.4 1L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11z',
);

// Ícono de vehículo detenido: círculo de color con un auto y una señal de pausa.
const drawStopIcon = (color, selected) => {
  const ratio = window.devicePixelRatio || 1;
  const size = selected ? 56 : 40;
  const radius = 15;
  const canvas = document.createElement('canvas');
  canvas.width = size * ratio;
  canvas.height = size * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const c = size / 2;

  if (selected) {
    ctx.beginPath();
    ctx.arc(c, c, radius + 9, 0, Math.PI * 2);
    ctx.fillStyle = `${color}47`;
    ctx.fill();
  }
  ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.beginPath();
  ctx.arc(c, c, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.save();
  ctx.translate(c - 8.5, c - 9);
  ctx.scale(0.72, 0.72);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill(carPath);
  ctx.restore();

  const bx = c + radius * 0.68;
  const by = c + radius * 0.68;
  ctx.beginPath();
  ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(bx - 2.75, by - 3, 2, 6);
  ctx.fillRect(bx + 0.75, by - 3, 2, 6);

  return {
    image: ctx.getImageData(0, 0, canvas.width, canvas.height),
    pixelRatio: ratio,
  };
};

const addImages = () => {
  Object.entries(stopTones).forEach(([tone, color]) => {
    [false, true].forEach((selected) => {
      const key = `stop-${tone}${selected ? '-selected' : ''}`;
      if (!map.hasImage(key)) {
        const { image, pixelRatio } = drawStopIcon(color, selected);
        map.addImage(key, image, { pixelRatio });
      }
    });
  });
};

// Paradas en el mapa con su etiqueta «dispositivo / tiempo detenido».
// stops: [{ latitude, longitude, name, duration (ms), label }], selectedIndex y onClick(index).
const MapStopPoints = ({ stops, selectedIndex, onClick }) => {
  const id = useId();
  const theme = useTheme();
  const textColor = theme.palette.text.primary;
  const secondaryColor = theme.palette.text.secondary;
  const haloColor = theme.palette.background.paper;

  const onMouseEnter = () => (map.getCanvas().style.cursor = 'pointer');
  const onMouseLeave = () => (map.getCanvas().style.cursor = '');

  const onMarkerClick = useCallback(
    (event) => {
      event.preventDefault();
      if (onClick) {
        onClick(event.features[0].properties.index);
      }
    },
    [onClick],
  );

  useEffect(() => {
    addImages();
    map.addSource(id, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
    // Íconos y etiquetas van en capas separadas: los íconos más largos se dibujan encima y,
    // si las etiquetas chocan, se muestran primero las de las paradas más largas.
    const iconLayout = {
      'icon-image': ['get', 'icon'],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'symbol-sort-key': ['get', 'duration'],
    };
    const textLayout = {
      'symbol-sort-key': ['-', ['get', 'duration']],
      'text-field': [
        'format',
        ['get', 'name'],
        { 'font-scale': 1 },
        '\n',
        {},
        ['get', 'label'],
        { 'font-scale': 0.92, 'text-color': secondaryColor },
      ],
      'text-font': findFonts(map),
      'text-size': 12,
      'text-justify': 'auto',
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
      'text-radial-offset': 1.55,
    };
    const textPaint = {
      'text-color': textColor,
      'text-halo-color': haloColor,
      'text-halo-width': 2,
    };
    // La parada elegida va al final para quedar encima del resto.
    const layers = [];
    [false, true].forEach((selected) => {
      const filter = ['==', ['get', 'selected'], selected];
      const suffix = selected ? '-selected' : '';
      layers.push(`${id}-icon${suffix}`, `${id}-text${suffix}`);
      map.addLayer({
        id: `${id}-icon${suffix}`,
        type: 'symbol',
        source: id,
        filter,
        layout: iconLayout,
      });
      map.addLayer({
        id: `${id}-text${suffix}`,
        type: 'symbol',
        source: id,
        filter,
        layout: textLayout,
        paint: textPaint,
      });
    });
    layers.forEach((layer) => {
      map.on('mouseenter', layer, onMouseEnter);
      map.on('mouseleave', layer, onMouseLeave);
      map.on('click', layer, onMarkerClick);
    });

    return () => {
      layers.forEach((layer) => {
        map.off('mouseenter', layer, onMouseEnter);
        map.off('mouseleave', layer, onMouseLeave);
        map.off('click', layer, onMarkerClick);
        if (map.getLayer(layer)) {
          map.removeLayer(layer);
        }
      });
      if (map.getSource(id)) {
        map.removeSource(id);
      }
    };
  }, [id, onMarkerClick, textColor, secondaryColor, haloColor]);

  useEffect(() => {
    map.getSource(id)?.setData({
      type: 'FeatureCollection',
      features: stops.map((stop, index) => {
        const selected = index === selectedIndex;
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [stop.longitude, stop.latitude] },
          properties: {
            index,
            name: stop.name,
            label: stop.label,
            selected,
            duration: stop.duration,
            icon: `stop-${stopTone(stop.duration)}${selected ? '-selected' : ''}`,
          },
        };
      }),
    });
  }, [id, stops, selectedIndex, onMarkerClick, textColor, secondaryColor, haloColor]);

  return null;
};

export default MapStopPoints;
