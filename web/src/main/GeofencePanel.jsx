import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Collapse,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import AddIcon from '@mui/icons-material/Add';
import CenterFocusStrongOutlinedIcon from '@mui/icons-material/CenterFocusStrongOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import FolderRoundedIcon from '@mui/icons-material/FolderRounded';
import PentagonOutlinedIcon from '@mui/icons-material/PentagonOutlined';
import PlaceIcon from '@mui/icons-material/Place';
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked';
import RefreshIcon from '@mui/icons-material/Refresh';
import RouteIcon from '@mui/icons-material/Route';
import SearchIcon from '@mui/icons-material/Search';
import { useDispatch, useSelector } from 'react-redux';
import { errorsActions, geofencesActions } from '../store';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { map } from '../map/core/MapView';
import { geofenceToFeature } from '../map/core/mapUtil';
import { readView } from '../common/util/geofenceReadView';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useMenuAccess } from '../common/util/permissions';
import { PanelHeader, ShowAllRow, VisibilitySwitch } from './components/PanelHeader';

const ROOT_ID = 0;

const getGeometry = (area = '') => {
  const sx = { fontSize: 18 };
  if (area.startsWith('CIRCLE')) {
    return { label: 'Círculo', icon: <RadioButtonCheckedIcon sx={sx} /> };
  }
  if (area.startsWith('LINESTRING')) return { label: 'Ruta', icon: <RouteIcon sx={sx} /> };
  return { label: 'Polígono', icon: <PentagonOutlinedIcon sx={sx} /> };
};

const buildTree = (folders, geofences) => {
  const root = { id: ROOT_ID, children: [], geofences: [] };
  const nodes = Object.fromEntries(
    folders.map((folder) => [folder.id, { ...folder, children: [], geofences: [] }]),
  );

  Object.values(nodes).forEach((folder) => {
    const parent = nodes[folder.parentid] || root;
    parent.children.push(folder);
  });
  geofences.forEach((geofence) => {
    const parent = nodes[Number(geofence.attributes?.folderId)] || root;
    parent.geofences.push(geofence);
  });
  return root;
};

const filterTree = (node, keyword) => {
  if (!keyword) return node;
  const search = keyword.toLocaleLowerCase();
  const children = node.children.map((child) => filterTree(child, keyword)).filter(Boolean);
  const geofences = node.geofences.filter((item) =>
    item.name?.toLocaleLowerCase().includes(search),
  );
  if (
    node.id === ROOT_ID ||
    node.name?.toLocaleLowerCase().includes(search) ||
    children.length ||
    geofences.length
  ) {
    return { ...node, children, geofences };
  }
  return null;
};

const getGeofenceIds = (node) => [
  ...node.geofences.map((item) => item.id),
  ...node.children.flatMap(getGeofenceIds),
];

const getCoordinates = (coordinates) =>
  coordinates.flatMap((value) => (Array.isArray(value?.[0]) ? getCoordinates(value) : [value]));

const rowSx = (theme) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 1.25,
  minHeight: 50,
  px: 1,
  borderRadius: '12px',
  transition: theme.transitions.create('background-color', { duration: 120 }),
  '&:hover': { backgroundColor: theme.palette.action.hover },
  '&:hover .geofence-focus, & .geofence-focus:focus-visible': { opacity: 1 },
});

const iconBoxSx = {
  width: 34,
  height: 34,
  flex: 'none',
  borderRadius: '10px',
  display: 'grid',
  placeItems: 'center',
};

const GeofenceRow = ({ geofence, visible, onToggle, onFocus }) => {
  const theme = useTheme();
  const { label, icon } = getGeometry(geofence.area);
  let color = theme.palette.geometry.main;
  try {
    color = geofenceToFeature(theme, geofence).properties.color;
  } catch {
    // geometría inválida: color por defecto
  }

  return (
    <Box sx={(th) => ({ ...rowSx(th), minHeight: 44 })}>
      {/* El tipo se reconoce por la forma del ícono; el nombre del tipo queda en la ayuda. */}
      <Tooltip title={label} placement="left">
        <Box
          aria-label={label}
          sx={{
            ...iconBoxSx,
            width: 30,
            height: 30,
            color,
            border: `1.5px solid ${alpha(color, 0.35)}`,
            backgroundColor: alpha(color, 0.08),
          }}
        >
          {icon}
        </Box>
      </Tooltip>
      <Typography variant="body2" fontWeight={600} noWrap sx={{ flex: 1, minWidth: 0 }}>
        {geofence.name}
      </Typography>
      <Tooltip title="Centrar en el mapa">
        <IconButton
          size="small"
          className="geofence-focus"
          aria-label={`Centrar ${geofence.name}`}
          onClick={() => onFocus(geofence.id)}
          sx={{
            opacity: 0,
            '@media (hover: none)': { opacity: 1 },
            color: 'text.disabled',
            '&:hover': { color: 'success.main' },
          }}
        >
          <CenterFocusStrongOutlinedIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Tooltip>
      <VisibilitySwitch
        checked={visible}
        label={`Mostrar geocerca ${geofence.name}`}
        onChange={(event) => onToggle(geofence.id, event.target.checked)}
      />
    </Box>
  );
};

const TreeNode = ({ node, visibleIds, onToggleOne, onToggleMany, onFocus, searching = false }) => {
  const [open, setOpen] = useState(false);
  const root = node.id === ROOT_ID;
  const ids = getGeofenceIds(node);
  const visibleCount = ids.filter((id) => visibleIds.includes(id)).length;
  const allVisible = ids.length > 0 && visibleCount === ids.length;
  const expanded = root || searching || open;

  return (
    <Box>
      {!root && (
        <Box
          role="button"
          tabIndex={0}
          aria-expanded={expanded}
          aria-label={node.name}
          sx={(theme) => ({ ...rowSx(theme), cursor: 'pointer', pl: 0.5 })}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (
              event.target === event.currentTarget &&
              (event.key === 'Enter' || event.key === ' ')
            ) {
              event.preventDefault();
              setOpen((value) => !value);
            }
          }}
        >
          <ChevronRightIcon
            fontSize="small"
            sx={{
              color: 'text.disabled',
              transition: 'transform .2s',
              transform: expanded ? 'rotate(90deg)' : 'none',
            }}
          />
          <Box
            sx={(theme) => ({
              ...iconBoxSx,
              color: theme.palette.warning.main,
              backgroundColor: alpha(theme.palette.warning.main, 0.14),
            })}
          >
            <FolderRoundedIcon sx={{ fontSize: 18 }} />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" fontWeight={700} noWrap>
              {node.name}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="caption" color="text.secondary" noWrap>
                {`${visibleCount} de ${ids.length} visibles`}
              </Typography>
              {ids.length > 0 && (
                <Box
                  sx={{
                    width: 46,
                    height: 4,
                    borderRadius: 2,
                    bgcolor: 'divider',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      height: '100%',
                      width: `${(visibleCount / ids.length) * 100}%`,
                      bgcolor: 'success.main',
                      transition: 'width .2s',
                    }}
                  />
                </Box>
              )}
            </Box>
          </Box>
          <VisibilitySwitch
            checked={allVisible}
            partial={visibleCount > 0 && !allVisible}
            disabled={!ids.length}
            label={`Mostrar carpeta ${node.name}`}
            onChange={() => onToggleMany(ids, !allVisible)}
          />
        </Box>
      )}
      <Collapse in={expanded} timeout={180}>
        <Box sx={{ pl: root ? 0 : 2.5 }}>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              visibleIds={visibleIds}
              onToggleOne={onToggleOne}
              onToggleMany={onToggleMany}
              onFocus={onFocus}
              searching={searching}
            />
          ))}
          {node.geofences.map((geofence) => (
            <GeofenceRow
              key={geofence.id}
              geofence={geofence}
              visible={visibleIds.includes(geofence.id)}
              onToggle={onToggleOne}
              onFocus={onFocus}
            />
          ))}
        </Box>
      </Collapse>
    </Box>
  );
};

const GeofencePanel = () => {
  const t = useTranslation();
  const dispatch = useDispatch();
  const theme = useTheme();
  const geofences = useSelector((state) => state.geofences.items);
  const visibleIds = useSelector((state) => state.geofences.visibleIds);
  const [folders, setFolders] = useState([]);
  const [keyword, setKeyword] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const userId = useSelector((state) => state.session.user?.id);
  const canManage = useMenuAccess('settings');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFolders([]);
    dispatch(geofencesActions.refresh([]));
    fetchOrThrow('/api/geofences/read-access')
      .then((response) => response.json())
      .then(readView)
      .then((data) => {
        if (!active) return;
        setFolders(data.folders);
        dispatch(geofencesActions.refresh(data.geofences));
      })
      .catch((error) => {
        if (!active) return;
        dispatch(geofencesActions.clearVisible());
        dispatch(errorsActions.push(error.message));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dispatch, userId, revision]);

  const tree = useMemo(
    () => filterTree(buildTree(folders, Object.values(geofences)), keyword),
    [folders, geofences, keyword],
  );
  const allIds = useMemo(() => Object.values(geofences).map((item) => item.id), [geofences]);
  const visibleCount = allIds.filter((id) => visibleIds.includes(id)).length;
  const allVisible = allIds.length > 0 && visibleCount === allIds.length;
  const empty = tree && !tree.children.length && !tree.geofences.length;

  const focusGeofences = useCallback(
    (ids) => {
      const coordinates = ids.flatMap((id) => {
        const geofence = geofences[id];
        if (!geofence?.area) return [];
        try {
          return getCoordinates(geofenceToFeature(theme, geofence).geometry.coordinates);
        } catch {
          return [];
        }
      });
      if (!coordinates.length) return;

      const lngs = coordinates.map(([lng]) => lng);
      const lats = coordinates.map(([, lat]) => lat);
      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: 48, maxZoom: 16, duration: 700 },
      );
    },
    [geofences, theme],
  );

  const toggleMany = (ids, visible) => {
    dispatch(geofencesActions.setVisibleMany({ ids, visible }));
    if (visible) focusGeofences(ids);
  };

  const toggleOne = (id, visible) => {
    dispatch(geofencesActions.setVisible({ id, visible }));
    if (visible) focusGeofences([id]);
  };

  // Centrar también la muestra si estaba oculta.
  const focusOne = (id) => {
    dispatch(geofencesActions.setVisible({ id, visible: true }));
    focusGeofences([id]);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', width: '100%', minHeight: 0 }}>
      <PanelHeader
        icon={<PlaceIcon sx={{ fontSize: 20 }} />}
        title="Geocercas"
        subtitle={
          loading ? t('sharedLoading') : `${visibleCount} de ${allIds.length} visibles en el mapa`
        }
      >
        <Tooltip title={t('geofenceRetry')}>
          <span>
            <IconButton
              size="small"
              disabled={loading}
              aria-label={t('geofenceRetry')}
              onClick={() => setRevision((value) => value + 1)}
              sx={{
                '@keyframes geofence-spin': { to: { transform: 'rotate(360deg)' } },
                ...(loading && { '& svg': { animation: 'geofence-spin .8s linear infinite' } }),
              }}
            >
              <RefreshIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        {canManage && (
          <Tooltip title="Nueva geocerca">
            <IconButton
              size="small"
              component={RouterLink}
              to="/geofences"
              aria-label="Nueva geocerca"
              sx={(th) => ({
                color: '#fff',
                bgcolor: 'success.main',
                boxShadow: `0 4px 12px ${alpha(th.palette.success.main, 0.35)}`,
                '&:hover': { bgcolor: 'success.dark' },
              })}
            >
              <AddIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </PanelHeader>
      <Box sx={{ px: 2 }}>
        <TextField
          size="small"
          fullWidth
          placeholder="Buscar geocercas o carpetas"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="disabled" />
                </InputAdornment>
              ),
            },
          }}
          sx={(th) => ({
            '& .MuiInputBase-root': { height: 34, minHeight: 34, borderRadius: '12px' },
            '& .MuiInputBase-input': { py: 0.75 },
            '& .Mui-focused': { boxShadow: `0 0 0 4px ${alpha(th.palette.success.main, 0.12)}` },
            '& .Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: th.palette.success.main,
            },
          })}
        />
      </Box>
      <ShowAllRow
        label="Mostrar todas las geocercas"
        checked={allVisible}
        partial={visibleCount > 0 && !allVisible}
        disabled={!allIds.length}
        onChange={() => toggleMany(allIds, !allVisible)}
      />
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', px: 1, pt: 0.5, pb: 1 }}>
        {tree && (
          <TreeNode
            node={tree}
            visibleIds={visibleIds}
            onToggleOne={toggleOne}
            onToggleMany={toggleMany}
            onFocus={focusOne}
            searching={Boolean(keyword)}
          />
        )}
        {empty && !loading && (
          <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 4, px: 2 }}>
            {keyword
              ? 'Ninguna geocerca coincide con la búsqueda.'
              : 'No hay geocercas disponibles.'}
          </Typography>
        )}
      </Box>
      {canManage && (
        <Box
          sx={{
            borderTop: 1,
            borderColor: 'divider',
            px: 2,
            py: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
            Activa una geocerca para verla
          </Typography>
          <Typography
            component={RouterLink}
            to="/geofences"
            variant="caption"
            fontWeight={700}
            sx={{
              color: 'success.main',
              flex: 'none',
              textDecoration: 'none',
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            Administrar →
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default GeofencePanel;
