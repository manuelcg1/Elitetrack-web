import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import BlockIcon from '@mui/icons-material/Block';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import fetchOrThrow from '../../common/util/fetchOrThrow';

export const COMMENT_MIN = 3;
export const COMMENT_MAX = 500;

const quickComments = [
  'Se contactó al conductor',
  'Se verificó en el mapa',
  'Se notificó al supervisor',
];

export const initials = (name = '') =>
  name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';

const formatNow = () =>
  new Date()
    .toLocaleString('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    .replace(',', '');

// Panel derecho para atender una alerta: comentario obligatorio; el servidor guarda el usuario
// logueado y la fecha y hora, y cierra la alerta (resuelta o descartada).
const AlertAttendPanel = ({
  event,
  severity,
  icon,
  facts,
  location,
  hasLocation,
  user,
  readonly,
  onLocation,
  onClose,
  onSaved,
}) => {
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [menuAnchor, setMenuAnchor] = useState(null);
  const inputRef = useRef();

  useEffect(() => {
    setComment('');
    setError('');
    setMenuAnchor(null);
    inputRef.current?.focus();
  }, [event.id]);

  const trimmed = comment.trim();
  const valid = trimmed.length >= COMMENT_MIN && trimmed.length <= COMMENT_MAX;
  const userName = user?.name || user?.email || 'Usuario';

  const save = async (dismiss) => {
    setMenuAnchor(null);
    if (!valid || saving) {
      return;
    }
    setSaving(true);
    setError('');
    try {
      const response = await fetchOrThrow(`/api/alert-events/${event.id}/attend`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: trimmed, dismiss }),
      });
      onSaved(await response.json(), dismiss);
    } catch (saveError) {
      const messages = {
        'Not Found': 'No se encontró la alerta o el servidor aún no tiene esta función.',
        Conflict: 'Otro usuario ya atendió esta alerta.',
        'Bad Request': `El comentario debe tener entre ${COMMENT_MIN} y ${COMMENT_MAX} caracteres.`,
      };
      setError(
        messages[saveError.message] || saveError.message || 'No se pudo guardar la atención',
      );
    } finally {
      setSaving(false);
    }
  };

  const addQuick = (text) => {
    setComment((current) => (current.trim() ? `${current.trim()}. ${text}` : text));
    inputRef.current?.focus();
  };

  return (
    <Box
      role="region"
      aria-label="Atender alerta"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}
    >
      <Box
        sx={{
          position: 'relative',
          display: 'flex',
          gap: 1.25,
          alignItems: 'flex-start',
          pt: 1.75,
          pb: 1.5,
          pl: 2,
          pr: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          '&::before': {
            content: '""',
            position: 'absolute',
            inset: '0 0 auto 0',
            height: 3,
            bgcolor: severity.color,
          },
        }}
      >
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: '11px',
            display: 'grid',
            placeItems: 'center',
            flex: 'none',
            color: severity.color,
            bgcolor: alpha(severity.color, 0.13),
          }}
        >
          {icon}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: 15.5, fontWeight: 800, lineHeight: 1.3 }}>
            {event.alertName}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {`${severity.label} · ${event.deviceName} · ${event.timeLabel}`}
          </Typography>
        </Box>
        <IconButton aria-label="Cerrar" onClick={onClose} size="small">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', px: 2, py: 1.75 }}>
        <Stack spacing={1.75}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '12px',
              overflow: 'hidden',
            }}
          >
            {facts.map(([label, value, hot], index) => (
              <Box
                key={label}
                sx={{
                  px: 1.5,
                  py: 1,
                  minWidth: 0,
                  borderRight: index % 2 === 0 ? '1px solid' : 0,
                  borderTop: index > 1 ? '1px solid' : 0,
                  borderColor: 'divider',
                }}
              >
                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{label}</Typography>
                <Typography
                  noWrap
                  title={String(value)}
                  sx={{
                    fontWeight: 700,
                    fontSize: hot ? 16 : 13.5,
                    color: hot ? severity.color : 'text.primary',
                  }}
                >
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>

          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '12px',
              px: 1.25,
              py: 1,
            }}
          >
            <PlaceOutlinedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 0 }}>
              {location}
            </Typography>
            {hasLocation && (
              <Button size="small" onClick={onLocation} sx={{ fontWeight: 700, flex: 'none' }}>
                Ver ubicación
              </Button>
            )}
          </Stack>

          {readonly ? (
            <Alert severity="info">Tu usuario es de solo lectura: no puede atender alertas.</Alert>
          ) : (
            <>
              <Typography
                sx={{
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '.06em',
                  textTransform: 'uppercase',
                  color: 'text.secondary',
                  mb: -0.75,
                }}
              >
                Atención
              </Typography>
              <TextField
                inputRef={inputRef}
                label="Comentario"
                required
                multiline
                minRows={4}
                maxRows={10}
                value={comment}
                onChange={(changeEvent) => setComment(changeEvent.target.value)}
                placeholder="¿Qué se hizo? Ej.: se llamó al conductor y confirmó que redujo la velocidad."
                slotProps={{ htmlInput: { maxLength: COMMENT_MAX } }}
                helperText={
                  <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{valid ? ' ' : `Escribe al menos ${COMMENT_MIN} caracteres`}</span>
                    <span>{`${comment.length}/${COMMENT_MAX}`}</span>
                  </Box>
                }
              />
              <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ mt: -0.5 }}>
                {quickComments.map((text) => (
                  <Chip
                    key={text}
                    size="small"
                    variant="outlined"
                    label={`+ ${text}`}
                    onClick={() => addQuick(text)}
                    sx={{ borderStyle: 'dashed' }}
                  />
                ))}
              </Stack>
              <Stack
                direction="row"
                spacing={1.25}
                alignItems="center"
                sx={{
                  bgcolor: 'action.hover',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: '12px',
                  px: 1.5,
                  py: 1.25,
                }}
              >
                <Avatar
                  sx={{
                    width: 32,
                    height: 32,
                    fontSize: 12.5,
                    fontWeight: 800,
                    bgcolor: 'primary.main',
                  }}
                >
                  {initials(userName)}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                    {userName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {`Se registrará como responsable · ${formatNow()}`}
                  </Typography>
                </Box>
              </Stack>
              {error && <Alert severity="error">{error}</Alert>}
            </>
          )}
        </Stack>
      </Box>

      {!readonly && (
        <Stack
          direction="row"
          spacing={1}
          sx={{ p: 1.5, borderTop: '1px solid', borderColor: 'divider' }}
        >
          <Tooltip title="Más acciones">
            <span>
              <IconButton
                aria-label="Más acciones"
                aria-haspopup="menu"
                aria-expanded={Boolean(menuAnchor)}
                disabled={saving}
                onClick={(clickEvent) => setMenuAnchor(clickEvent.currentTarget)}
                sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '10px' }}
              >
                <MoreVertIcon />
              </IconButton>
            </span>
          </Tooltip>
          <Menu
            open={Boolean(menuAnchor)}
            anchorEl={menuAnchor}
            onClose={() => setMenuAnchor(null)}
            anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
            transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          >
            <MenuItem disabled={!valid} onClick={() => save(true)}>
              <ListItemIcon>
                <BlockIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary="Descartar como falsa alarma"
                secondary="También guarda el comentario y el usuario"
              />
            </MenuItem>
          </Menu>
          <Button
            fullWidth
            variant="contained"
            disableElevation
            disabled={!valid || saving}
            onClick={() => save(false)}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <CheckIcon />}
            sx={{ fontWeight: 700, borderRadius: '10px' }}
          >
            Guardar atención
          </Button>
        </Stack>
      )}
    </Box>
  );
};

export default AlertAttendPanel;
