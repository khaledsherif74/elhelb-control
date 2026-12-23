import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { refreshSession } from "../features/auth/refreshSession";

const rawBaseQuery = fetchBaseQuery({
  baseUrl: "/api",
  credentials: "include",
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.accessToken;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

async function baseQuery(args, api, extra) {
  let result = await rawBaseQuery(args, api, extra);
  const url = typeof args === "string" ? args : args.url;
  if (result.error?.status === 401 && !url.startsWith("/auth/")) {
    if (await refreshSession(api.dispatch))
      result = await rawBaseQuery(args, api, extra);
  }
  return result;
}

export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: [
    "Me",
    "DeviceSystem",
    "BluButtons",
    "Keypad",
    "Device",
    "Location",
    "Residents",
    "GuestPins",
    "Notifications",
    "Log",
    "DeviceSettings",
    "Prefs",
    "FamilyRules",
  ],
  endpoints: () => ({}),
});

export const errorMessage = (err, fallback = "Something went wrong") =>
  err?.data?.error?.message ??
  (err?.status === "FETCH_ERROR" ? "Cannot reach the server" : fallback);
