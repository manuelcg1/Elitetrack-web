import {
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';

// Quitar de mi cuenta: solo para lo asignado por EliteTrack; no elimina nada.
const GeofenceHideDialog = ({ open, target, onClose, onConfirm, loading = false }) => {
  const folder = target?.kind === 'folder';
  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      PaperProps={{ sx: { borderRadius: 2, boxShadow: '0 18px 60px rgba(15, 23, 42, 0.22)' } }}
    >
      <DialogTitle sx={{ pb: 0.5, fontWeight: 700 }}>Quitar de mi cuenta</DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mt: 1.5 }}>
          <Avatar
            sx={{ bgcolor: 'action.selected', color: 'text.secondary', width: 48, height: 48 }}
          >
            <VisibilityOffOutlinedIcon />
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="subtitle2"
              sx={{
                fontWeight: 700,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {target?.name || (folder ? 'Carpeta' : 'Geocerca')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {folder
                ? 'La carpeta y todo lo que contiene dejarán de aparecer en tu mapa, reportes y alertas.'
                : 'Dejará de aparecer en tu mapa, reportes y alertas.'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              No se elimina: sigue existiendo para EliteTrack y para los demás usuarios. Puedes
              recuperarla cuando quieras desde «Geocercas ocultas».
            </Typography>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, pt: 1 }}>
        <Button variant="outlined" onClick={onClose} disabled={loading}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={onConfirm}
          disabled={loading}
          startIcon={
            loading ? <CircularProgress size={16} color="inherit" /> : <VisibilityOffOutlinedIcon />
          }
        >
          Quitar de mi cuenta
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default GeofenceHideDialog;
