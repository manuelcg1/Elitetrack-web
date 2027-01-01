import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import FolderIcon from '@mui/icons-material/Folder';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import RestoreIcon from '@mui/icons-material/Restore';
import { useDispatch } from 'react-redux';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { errorsActions } from '../store';

// Lo que el usuario quitó de su cuenta. Solo aparece lo que todavía le está asignado.
const GeofenceHiddenDialog = ({ open, onClose, onChanged }) => {
  const dispatch = useDispatch();
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    const response = await fetchOrThrow('/api/geofences/hidden');
    const data = await response.json();
    setItems([
      ...data.folders.map((folder) => ({ kind: 'folder', id: folder.id, name: folder.name })),
      ...data.geofences.map((entry) => ({
        kind: 'geofence',
        id: entry.geofence.id,
        name: entry.geofence.name,
      })),
    ]);
  }, []);

  useEffect(() => {
    if (open) {
      setItems(null);
      load().catch((error) => dispatch(errorsActions.push(error.message)));
    }
  }, [open, load, dispatch]);

  const restore = async (item) => {
    setBusy(`${item.kind}-${item.id}`);
    try {
      const base = item.kind === 'folder' ? '/api/geofenceFolders' : '/api/geofences';
      await fetchOrThrow(`${base}/${item.id}/hide`, { method: 'DELETE' });
      setItems((current) => current.filter((other) => other !== item));
      onChanged?.();
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 700, pb: 0.5 }}>Geocercas ocultas</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Lo que quitaste de tu cuenta. Al recuperarla vuelve a tu mapa, reportes y alertas.
        </Typography>
        {items === null && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
            <CircularProgress size={24} />
          </Box>
        )}
        {items?.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
            No tienes geocercas ocultas.
          </Typography>
        )}
        {items?.map((item) => (
          <Box
            key={`${item.kind}-${item.id}`}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              py: 0.75,
              px: 1,
              borderRadius: 1,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Box sx={{ color: 'text.secondary', display: 'flex' }}>
              {item.kind === 'folder' ? (
                <FolderIcon fontSize="small" />
              ) : (
                <PlaceOutlinedIcon fontSize="small" />
              )}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                {item.name}
              </Typography>
              {item.kind === 'folder' && (
                <Typography variant="caption" color="text.secondary">
                  Carpeta completa
                </Typography>
              )}
            </Box>
            <Button
              size="small"
              startIcon={
                busy === `${item.kind}-${item.id}` ? (
                  <CircularProgress size={14} color="inherit" />
                ) : (
                  <RestoreIcon fontSize="small" />
                )
              }
              disabled={Boolean(busy)}
              onClick={() => restore(item)}
            >
              Recuperar
            </Button>
          </Box>
        ))}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
};

export default GeofenceHiddenDialog;
