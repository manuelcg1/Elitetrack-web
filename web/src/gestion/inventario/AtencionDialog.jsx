import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material';
import { gestionFetch } from './gestionApi';

/** Abre una atención (ticket) sobre un equipo. No cambia su estado. */
const AtencionDialog = ({ open, equipo, onClose, onHecho }) => {
  const [tipos, setTipos] = useState([]);
  const [valores, setValores] = useState({
    tipo: '',
    origen: 'CLIENTE',
    prioridad: 'MEDIA',
    descripcion: '',
  });
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValores({ tipo: '', origen: 'CLIENTE', prioridad: 'MEDIA', descripcion: '' });
    setError(null);
    gestionFetch('/tipos-atencion')
      .then(setTipos)
      .catch((e) => setError(e.message));
  }, [open]);

  const cambiar = (campo) => (e) => setValores((v) => ({ ...v, [campo]: e.target.value }));

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await gestionFetch('/atenciones', {
        method: 'POST',
        body: {
          equipo_id: equipo.id,
          tipo: valores.tipo,
          origen: valores.origen,
          prioridad: valores.prioridad,
          descripcion: valores.descripcion.trim() || null,
        },
      });
      onHecho();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Abrir atención · {equipo?.placa || equipo?.imei}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField select label="Tipo" value={valores.tipo} onChange={cambiar('tipo')} required>
            {tipos
              .filter((t) => !['SIN_REPORTE', 'BAJA_TRANSMITE'].includes(t.codigo))
              .map((t) => (
                <MenuItem key={t.codigo} value={t.codigo}>
                  {t.nombre}
                </MenuItem>
              ))}
          </TextField>
          <Stack direction="row" spacing={2}>
            <TextField
              select
              label="Origen"
              value={valores.origen}
              onChange={cambiar('origen')}
              fullWidth
            >
              <MenuItem value="CLIENTE">Cliente</MenuItem>
              <MenuItem value="INTERNO">Interno</MenuItem>
            </TextField>
            <TextField
              select
              label="Prioridad"
              value={valores.prioridad}
              onChange={cambiar('prioridad')}
              fullWidth
            >
              <MenuItem value="BAJA">Baja</MenuItem>
              <MenuItem value="MEDIA">Media</MenuItem>
              <MenuItem value="ALTA">Alta</MenuItem>
            </TextField>
          </Stack>
          <TextField
            label="Descripción"
            value={valores.descripcion}
            onChange={cambiar('descripcion')}
            multiline
            minRows={3}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={guardar} disabled={!valores.tipo || guardando}>
          Abrir atención
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AtencionDialog;
