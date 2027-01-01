import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';

const GeofenceFolderDeleteDialog = ({
  open,
  folder,
  onClose,
  onConfirm,
  note = null,
  confirmLabel = 'Eliminar carpeta con geocercas',
}) => (
  <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
    <DialogTitle>Eliminar carpeta</DialogTitle>

    <DialogContent>
      <DialogContentText>
        ¿Deseas eliminar la carpeta "{folder?.name}" junto con todas sus subcarpetas y geocercas?
      </DialogContentText>
      {note && (
        <DialogContentText sx={{ mt: 1.5, color: 'warning.dark', fontWeight: 500 }}>
          {note}
        </DialogContentText>
      )}
    </DialogContent>

    <DialogActions>
      <Button onClick={onClose}>Cancelar</Button>
      <Button color="error" variant="contained" onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </DialogActions>
  </Dialog>
);

export default GeofenceFolderDeleteDialog;
