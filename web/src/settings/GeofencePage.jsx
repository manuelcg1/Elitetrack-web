import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Typography,
  TextField,
  FormControlLabel,
  Checkbox,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import EditItemView from './components/EditItemView';
import EditAttributesAccordion from './components/EditAttributesAccordion';
import { useTranslation } from '../common/components/LocalizationProvider';
import useGeofenceAttributes from '../common/attributes/useGeofenceAttributes';
import SettingsMenu from './components/SettingsMenu';
import SelectField from '../common/components/SelectField';
import { geofencesActions } from '../store';
import useSettingsStyles from './common/useSettingsStyles';
import GeofenceOriginCard from './components/GeofenceOriginCard';
import { useAdministrator } from '../common/util/permissions';

const GeofencePage = () => {
  const { classes } = useSettingsStyles();
  const dispatch = useDispatch();
  const t = useTranslation();
  const [searchParams] = useSearchParams();

  const folderPath = searchParams.get('folderPath') || '';

  const geofenceAttributes = useGeofenceAttributes(t);

  const [item, setItem] = useState();

  const admin = useAdministrator();
  const userId = useSelector((state) => state.session.user.id);
  // Lo asignado por EliteTrack solo lo modifica quien lo creó o un administrador.
  const owned = !item?.id || admin || (Boolean(item.createdBy) && item.createdBy === userId);
  const readOnly = !owned;

  useEffect(() => {
    if (item && folderPath && item.attributes?.folderPath !== folderPath) {
      setItem({
        ...item,
        attributes: {
          ...item.attributes,
          folderPath,
        },
      });
    }
  }, [item, folderPath]);

  const onItemSaved = (result) => {
    dispatch(geofencesActions.update([result]));
  };

  const validate = () => owned && item && item.name && item.area;

  return (
    <EditItemView
      endpoint="geofences"
      item={item}
      setItem={setItem}
      validate={validate}
      onItemSaved={onItemSaved}
      menu={<SettingsMenu />}
      breadcrumbs={['settingsTitle', 'sharedGeofence']}
    >
      {item && (
        <>
          {readOnly && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Asignada por EliteTrack: puedes verla, pero no modificarla. Si ya no la necesitas,
              quítala de tu cuenta desde Geo-Zonas.
            </Alert>
          )}
          {admin && item.id && (
            <GeofenceOriginCard
              id={item.id}
              onReviewed={(reviewedAt) => {
                setItem({ ...item, reviewedAt, reviewedBy: userId });
                dispatch(geofencesActions.update([{ ...item, reviewedAt, reviewedBy: userId }]));
              }}
            />
          )}
          <Accordion defaultExpanded>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('sharedRequired')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <TextField
                value={item.name || ''}
                onChange={(event) => setItem({ ...item, name: event.target.value })}
                label={t('sharedName')}
                disabled={readOnly}
              />

              {folderPath && <TextField value={folderPath} label="Carpeta" disabled />}
            </AccordionDetails>
          </Accordion>

          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('sharedExtra')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <TextField
                value={item.description || ''}
                onChange={(event) => setItem({ ...item, description: event.target.value })}
                label={t('sharedDescription')}
                disabled={readOnly}
              />
              <SelectField
                value={item.calendarId}
                onChange={(event) => setItem({ ...item, calendarId: Number(event.target.value) })}
                endpoint="/api/calendars"
                label={t('sharedCalendar')}
                disabled={readOnly}
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={item.attributes?.hide || false}
                    disabled={readOnly}
                    onChange={(e) =>
                      setItem({
                        ...item,
                        attributes: {
                          ...item.attributes,
                          hide: e.target.checked,
                        },
                      })
                    }
                  />
                }
                label={t('sharedFilterMap')}
              />
            </AccordionDetails>
          </Accordion>

          <EditAttributesAccordion
            attributes={item.attributes}
            setAttributes={(attributes) => setItem({ ...item, attributes })}
            definitions={geofenceAttributes}
          />
        </>
      )}
    </EditItemView>
  );
};

export default GeofencePage;
