import { configureStore } from "@reduxjs/toolkit";
import userReducer from "./userSlice";
import navigationReducer from "./navigationSlice";
import videoProgressReducer from "./videoProgressSlice";
import videoCacheReducer from "./videoCacheSlice";
import loadGenerationReducer from "./loadGenerationSlice";

export const store = configureStore({
  reducer: {
    user: userReducer,
    navigation: navigationReducer,
    videoProgress: videoProgressReducer,
    videoCache: videoCacheReducer,
    loadGeneration: loadGenerationReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
