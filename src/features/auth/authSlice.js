import { createSlice } from "@reduxjs/toolkit";

const authSlice = createSlice({
  name: "auth",
  initialState: { accessToken: null, status: "checking" },
  reducers: {
    tokenReceived: (state, { payload }) => {
      state.accessToken = payload;
      state.status = "in";
    },
    loggedOut: (state) => {
      state.accessToken = null;
      state.status = "out";
    },
    serverUnreachable: (state) => {
      state.status = "unreachable";
    },
  },
});

export const { tokenReceived, loggedOut, serverUnreachable } =
  authSlice.actions;
export default authSlice.reducer;
