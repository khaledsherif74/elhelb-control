import { api } from "../../app/api";

const notificationsApi = api.injectEndpoints({
  endpoints: (b) => ({
    getNotifications: b.query({
      query: ({ type } = {}) => ({
        url: "/notifications",
        params: type ? { type } : undefined,
      }),
      providesTags: ["Notifications"],
    }),
    markRead: b.mutation({
      query: (id) => ({ url: `/notifications/${id}/read`, method: "POST" }),
      invalidatesTags: ["Notifications"],
    }),
    markAllRead: b.mutation({
      query: () => ({ url: "/notifications/read-all", method: "POST" }),
      invalidatesTags: ["Notifications"],
    }),
    ackAlarm: b.mutation({
      query: (id) => ({ url: `/notifications/${id}/ack`, method: "POST" }),
      invalidatesTags: ["Notifications"],
    }),
    answerCall: b.mutation({
      query: ({ id, open }) => ({
        url: `/notifications/${id}/answer`,
        method: "POST",
        body: { open },
      }),
      invalidatesTags: ["Notifications"],
    }),
    getPrefs: b.query({
      query: () => "/notifications/prefs",
      providesTags: ["Prefs"],
    }),
    setPref: b.mutation({
      query: (body) => ({ url: "/notifications/prefs", method: "PUT", body }),
      invalidatesTags: ["Prefs"],
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useMarkReadMutation,
  useMarkAllReadMutation,
  useAckAlarmMutation,
  useAnswerCallMutation,
  useGetPrefsQuery,
  useSetPrefMutation,
} = notificationsApi;
