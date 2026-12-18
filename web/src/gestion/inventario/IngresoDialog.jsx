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

const VACIO = { imei: '', modeloId: '', serie: '', documentoCompra: '' };

/** Ingreso de un equipo propio al almacén. */
const IngresoDialog = ({ open, onClose, onHecho }) => {
  const [modelos, setModelos] = useState([]);
  const [valores, setValores] = useState(VACIO);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValores(VACIO);
    setError(null);
    gestionFetch('/modelos')
      .then(setModelos)
      .catch((e) => setError(e.message));
  }, [open]);

  const cambiar = (campo) => (e) => setValores((v) => ({ ...v, [campo]: e.target.value }));
  const imeiValido = /^[0-9]{15}$/.test(valores.imei.trim());

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const equipo = await gestionFetch('/equipos', {
        method: 'POST',
        body: {
          imei: valores.imei.trim(),
          modelo_id: Number(valores.modeloId),
          serie: valores.serie.trim() || null,
          datos: valores.documentoCompra.trim()
            ? { documento_compra: valores.documentoCompra.trim() }
            : {},
        },
      });
      onHecho(equipo);
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Ingresar equipo al almacén</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="IMEI"
            value={valores.imei}
            onChange={cambiar('imei')}
            error={valores.imei !== '' && !imeiValido}
            helperText={valores.imei !== '' && !imeiValido ? 'Deben ser 15 dígitos' : ' '}
            slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 15 } }}
            autoFocus
            required
          />
          <TextField
            select
            label="Modelo"
            value={valores.modeloId}
            onChange={cambiar('modeloId')}
            required
          >
            {modelos.map((m) => (
              <MenuItem key={m.id} value={m.id}>
                {m.marca} {m.modelo}
              </MenuItem>
            ))}
          </TextField>
          <TextField label="N.º de serie" value={valores.serie} onChange={cambiar('serie')} />
          <TextField
            label="Documento de compra"
            placeholder="Factura o guía"
            value={valores.documentoCompra}
            onChange={cambiar('documentoCompra')}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button
          variant="contained"
          onClick={guardar}
          disabled={!imeiValido || !valores.modeloId || guardando}
        >
          Ingresar
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default IngresoDialog;
