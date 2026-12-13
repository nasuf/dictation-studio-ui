import { createSlice } from "@reduxjs/toolkit";

// Counts how many pages have loaded again. Images only have to load when this changes: a card with
// the same picture again (the cache shown, then the fresh copy behind it) keeps it on screen.
const loadGenerationSlice = createSlice({
  name: "loadGeneration",
  initialState: 0,
  reducers: {
    nextLoadGeneration: (state) => state + 1,
  },
});

export const { nextLoadGeneration } = loadGenerationSlice.actions;

export default loadGenerationSlice.reducer;
