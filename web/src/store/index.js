import { combineReducers, configureStore } from '@reduxjs/toolkit';

import { errorsReducer as errors } from './errors';
import { sessionReducer as session } from './session';
import { devicesReducer as devices } from './devices';
import { eventsReducer as events } from './events';
import { alertEventsReducer as alertEvents } from './alertEvents';
import { bellReducer as bell } from './bell';
import { motionReducer as motion } from './motion';
import { geofencesReducer as geofences } from './geofences';
import { groupsReducer as groups } from './groups';
import { driversReducer as drivers } from './drivers';
import { maintenancesReducer as maintenances } from './maintenances';
import { calendarsReducer as calendars } from './calendars';
import { gpsInventoryReducer as gpsInventory } from './gpsInventory';
import { deviceVisibilityReducer as deviceVisibility } from './deviceVisibility';
import throttleMiddleware from './throttleMiddleware';

const reducer = combineReducers({
  errors,
  session,
  devices,
  events,
  alertEvents,
  bell,
  motion,
  geofences,
  groups,
  drivers,
  maintenances,
  calendars,
  gpsInventory,
  deviceVisibility,
});

export { errorsActions } from './errors';
export { sessionActions } from './session';
export { devicesActions } from './devices';
export { eventsActions } from './events';
export { alertEventsActions } from './alertEvents';
export { bellActions } from './bell';
export { motionActions } from './motion';
export { geofencesActions } from './geofences';
export { groupsActions } from './groups';
export { driversActions } from './drivers';
export { maintenancesActions } from './maintenances';
export { calendarsActions } from './calendars';
export { gpsInventoryActions } from './gpsInventory';
export { deviceVisibilityActions } from './deviceVisibility';

export default configureStore({
  reducer,
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(throttleMiddleware),
});
