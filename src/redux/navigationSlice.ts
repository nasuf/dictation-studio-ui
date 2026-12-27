import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { LANGUAGES } from "@/utils/const";
import { savedLearningLanguage } from "@/utils/learningLanguage";

interface NavigationState {
  channelName: string;
  videoName: string;
  selectedLanguage: string;
  // Whether the learner has said which language to practise. "All" is an answer too.
  languageChosen: boolean;
}

const initialState: NavigationState = {
  channelName: "",
  videoName: "",
  selectedLanguage: savedLearningLanguage() ?? LANGUAGES.All,
  languageChosen: savedLearningLanguage() !== null,
};

const navigationSlice = createSlice({
  name: "navigation",
  initialState,
  reducers: {
    setChannelName: (state, action: PayloadAction<string>) => {
      state.channelName = action.payload;
    },
    setVideoName: (state, action: PayloadAction<string>) => {
      state.videoName = action.payload;
    },
    setSelectedLanguage: (state, action: PayloadAction<string>) => {
      state.selectedLanguage = action.payload;
    },
    setLanguageChosen: (state, action: PayloadAction<boolean>) => {
      state.languageChosen = action.payload;
    },
    resetNavigation: (state) => {
      state.channelName = "";
      state.videoName = "";
      // Keep selected language unchanged when resetting navigation
    },
  },
});

export const {
  setChannelName,
  setVideoName,
  setSelectedLanguage,
  setLanguageChosen,
  resetNavigation,
} = navigationSlice.actions;
export default navigationSlice.reducer;
