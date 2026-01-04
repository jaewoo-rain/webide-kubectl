import { configureStore } from '@reduxjs/toolkit'
// import user from "./userSlice.jsx" // Removed
import project from "./projectSlice.jsx"
import openPageSlice from "./openPageSlice.jsx"
import containerReducer from "./containerSlice.jsx";

export default configureStore({
  reducer: {
    // user: user.reducer, // Removed
    project: project.reducer,
    openPage: openPageSlice.reducer,
    container: containerReducer,
  }
}) 