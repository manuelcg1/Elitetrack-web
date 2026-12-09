import { createSlice } from '@reduxjs/toolkit';

const { reducer, actions } = createSlice({
  name: 'devices',
  initialState: {
    items: {},
    selectedId: null,
    initialized: false,
  },
  reducers: {
    // Los dispositivos deshabilitados solo se administran en Ajustes → Dispositivos:
    // no entran a esta lista, que alimenta el mapa, las listas y los reportes.
    refresh(state, action) {
      state.items = {};
      action.payload
        .filter((item) => !item.disabled)
        .forEach((item) => (state.items[item.id] = item));
      state.initialized = true;
    },
    update(state, action) {
      action.payload.forEach((item) => {
        if (item.disabled) {
          delete state.items[item.id];
          if (state.selectedId === item.id) {
            state.selectedId = null;
          }
        } else {
          state.items[item.id] = item;
        }
      });
    },
    selectId(state, action) {
      state.selectTime = Date.now();
      state.selectedId = action.payload;
    },
    remove(state, action) {
      delete state.items[action.payload];
    },
  },
});

export { actions as devicesActions };
export { reducer as devicesReducer };
