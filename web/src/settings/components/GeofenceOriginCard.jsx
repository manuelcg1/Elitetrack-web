import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { errorsActions } from '../../store';

const personName = (person) => person?.name || person?.email || `Usuario ${person?.id}`;

const formatDate = (value) =>
  value ? new Date(value).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' }) : null;

const Row = ({ label, children }) => (
  <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
    <Typography variant="body2" color="text.secondary" sx={{ width: 96, flexShrink: 0 }}>
      {label}
    </Typography>
    <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
  </Box>
);

const People = ({ people, empty }) =>
  people.length ? (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
      {people.map((person) => (
        <Chip key={person.id} size="small" label={personName(person)} variant="outlined" />
      ))}
    </Stack>
  ) : (
    <Typography variant="body2" color="text.disabled">
      {empty}
    </Typography>
  );

// Solo para administradores: autor, quién la tiene y quién la quitó de su cuenta.
const GeofenceOriginCard = ({ kind = 'geofence', id, onReviewed }) => {
  const dispatch = useDispatch();
  const [origin, setOrigin] = useState(null);
  const [saving, setSaving] = useState(false);
  const base = kind === 'folder' ? '/api/geofenceFolders' : '/api/geofences';

  const load = useCallback(async () => {
    const response = await fetchOrThrow(`${base}/${id}/origin`);
    setOrigin(await response.json());
  }, [base, id]);

  useEffect(() => {
    if (id) {
      load().catch((error) => dispatch(errorsActions.push(error.message)));
    }
  }, [id, load, dispatch]);

  const review = async () => {
    setSaving(true);
    try {
      const response = await fetchOrThrow(`${base}/${id}/review`, { method: 'POST' });
      const { reviewedAt } = await response.json();
      onReviewed?.(reviewedAt);
      window.dispatchEvent(new Event('geofences-reviewed'));
      await load();
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    } finally {
      setSaving(false);
    }
  };

  const fromUser = Boolean(origin?.createdBy);
  const pending = fromUser && !origin?.reviewedAt;

  return (
    <Accordion defaultExpanded>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="subtitle1">Origen</Typography>
          {pending && (
            <Chip
              label="NUEVA"
              size="small"
              color="warning"
              sx={{ height: 20, fontSize: 11, fontWeight: 700 }}
            />
          )}
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {!origin ? (
          <Skeleton height={96} />
        ) : (
          <>
            <Row label="Creada por">
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {fromUser ? personName(origin.createdBy) : 'EliteTrack'}
              </Typography>
              {origin.createdAt && (
                <Typography variant="caption" color="text.secondary">
                  {formatDate(origin.createdAt)}
                </Typography>
              )}
            </Row>
            <Row label="La ven">
              <People people={origin.viewers} empty="Nadie más la tiene asignada" />
            </Row>
            <Row label="La ocultaron">
              <People people={origin.hiddenBy} empty="Nadie" />
            </Row>
            {kind === 'folder' && (
              <Row label="Contiene">
                <Typography variant="body2">
                  {origin.geofences} {origin.geofences === 1 ? 'geocerca' : 'geocercas'}
                </Typography>
              </Row>
            )}
            {fromUser && (
              <Row label="Revisión">
                {pending ? (
                  <Button
                    size="small"
                    variant="contained"
                    color="warning"
                    startIcon={<DoneAllIcon />}
                    onClick={review}
                    disabled={saving}
                  >
                    Marcar como revisada
                  </Button>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {`Revisada${origin.reviewedBy ? ` por ${personName(origin.reviewedBy)}` : ''}`}
                    {origin.reviewedAt ? ` · ${formatDate(origin.reviewedAt)}` : ''}
                  </Typography>
                )}
              </Row>
            )}
          </>
        )}
      </AccordionDetails>
    </Accordion>
  );
};

export default GeofenceOriginCard;
