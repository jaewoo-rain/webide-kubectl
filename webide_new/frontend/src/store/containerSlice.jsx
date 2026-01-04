import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import config from "./config";
const fastBase = config.fastapiUrl;

const persisted = (() => {
    try {
        return JSON.parse(localStorage.getItem("container.current") || "null");
    } catch { return null; }
})();

const slice = createSlice({
    name: "container",
    initialState: {
        current: persisted,            // { cid, wsUrl, vncUrl, name, image, projectName }
    },
    reducers: {
        setContainer(state, action) {
            state.current = action.payload || null;
            if (state.current) {
                localStorage.setItem("container.current", JSON.stringify(state.current));
                // 복구 키
                if (state.current.cid) {
                    sessionStorage.setItem("lastCid", state.current.cid);
                }
            } else {
                localStorage.removeItem("container.current");
                sessionStorage.removeItem("lastCid");
            }
        },
        updateContainerUrls(state, action) {
            if (!state.current) state.current = {};
            state.current.wsUrl = action.payload.wsUrl;
            state.current.vncUrl = action.payload.vncUrl;
            localStorage.setItem("container.current", JSON.stringify(state.current));
        },
        clearContainer(state) {
            state.current = null;
            localStorage.removeItem("container.current");
            sessionStorage.removeItem("lastCid");
        },
        resetCurrentContainer(state) {
            state.current = null;
            localStorage.removeItem("container.current");
            sessionStorage.removeItem("lastCid");
        }
    }
});

export const { setContainer, updateContainerUrls, clearContainer, resetCurrentContainer } = slice.actions;
export default slice.reducer;
