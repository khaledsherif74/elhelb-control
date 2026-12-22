import { api } from "../../app/api";

const residents = ({ deviceId }) => [{ type: "Residents", id: deviceId }];
const guests = ({ deviceId }) => [{ type: "GuestPins", id: deviceId }];
const base = (deviceId) => `/devices/${deviceId}`;

const gateApi = api.injectEndpoints({
  endpoints: (b) => ({
    getDevice: b.query({
      query: (id) => base(id),
      providesTags: (_r, _e, id) => [{ type: "Device", id }, "Device"],
    }),
    getLive: b.query({
      query: (id) => `${base(id)}/live`,
      keepUnusedDataFor: 0,
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const before = gateApi.endpoints.getDevice.select(id)(getState()).data;
          if (data.last && data.last.id !== before?.last?.id)
            dispatch(gateApi.util.invalidateTags([{ type: "Log", id }]));
          dispatch(
            gateApi.util.updateQueryData("getDevice", id, (d) => {
              Object.assign(d, data);
            }),
          );
        } catch {
          /* the page shows the error */
        }
      },
    }),
    getLog: b.query({
      query: (id) => `${base(id)}/log`,
      providesTags: (_r, _e, id) => [{ type: "Log", id }],
    }),
    updateDevice: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: base(deviceId),
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Device", "Location"],
    }),
    getDeviceSettings: b.query({
      query: (deviceId) => `${base(deviceId)}/settings`,
      providesTags: (_r, _e, deviceId) => [
        { type: "DeviceSettings", id: deviceId },
      ],
    }),
    updateDeviceSettings: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/settings`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "DeviceSettings", id: deviceId },
        { type: "Device", id: deviceId },
      ],
    }),
    tamperOk: b.mutation({
      query: (deviceId) => ({
        url: `${base(deviceId)}/tamper-ok`,
        method: "POST",
      }),
      invalidatesTags: (_r, _e, deviceId) => [{ type: "Device", id: deviceId }],
    }),
    getDeviceSystem: b.query({
      query: (deviceId) => `${base(deviceId)}/system`,
      providesTags: (_r, _e, deviceId) => [
        { type: "DeviceSystem", id: deviceId },
      ],
      keepUnusedDataFor: 0,
    }),
    setBluetooth: b.mutation({
      query: ({ deviceId, on }) => ({
        url: `${base(deviceId)}/bluetooth`,
        method: "POST",
        body: { on },
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "DeviceSystem", id: deviceId },
        { type: "Device", id: deviceId },
      ],
    }),
    setWifi: b.mutation({
      query: ({ deviceId, slot, ...body }) => ({
        url: `${base(deviceId)}/wifi/${slot}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "DeviceSystem", id: deviceId },
      ],
    }),
    removeWifi: b.mutation({
      query: ({ deviceId, slot }) => ({
        url: `${base(deviceId)}/wifi/${slot}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "DeviceSystem", id: deviceId },
      ],
    }),
    scanWifi: b.mutation({
      query: (deviceId) => ({
        url: `${base(deviceId)}/wifi-scan`,
        method: "POST",
      }),
    }),
    getWifiScan: b.query({
      query: (deviceId) => `${base(deviceId)}/wifi-scan`,
      keepUnusedDataFor: 0,
    }),
    setHotspot: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/hotspot`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "DeviceSystem", id: deviceId },
      ],
    }),
    getBluButtons: b.query({
      query: (deviceId) => `${base(deviceId)}/blu-buttons`,
      providesTags: (_r, _e, deviceId) => [
        { type: "BluButtons", id: deviceId },
      ],
      keepUnusedDataFor: 0,
    }),
    editBluButton: b.mutation({
      query: ({ deviceId, id, ...body }) => ({
        url: `${base(deviceId)}/blu-buttons/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "BluButtons", id: deviceId },
      ],
    }),
    removeBluButton: b.mutation({
      query: ({ deviceId, id, key }) => ({
        url: `${base(deviceId)}/blu-buttons/${id}`,
        method: "DELETE",
        params: key ? { key } : undefined,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "BluButtons", id: deviceId },
      ],
    }),
    getBluNearby: b.query({
      query: (deviceId) => `${base(deviceId)}/blu-nearby`,
      keepUnusedDataFor: 0,
    }),
    listenBlu: b.mutation({
      query: ({ deviceId, on }) => ({
        url: `${base(deviceId)}/blu-listen`,
        method: "POST",
        body: { on },
      }),
    }),
    addBlu: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/blu-buttons`,
        method: "POST",
        body,
      }),
    }),
    cancelBlu: b.mutation({
      query: ({ deviceId }) => ({
        url: `${base(deviceId)}/blu-buttons/adding`,
        method: "DELETE",
      }),
    }),
    setBluPress: b.mutation({
      query: ({ deviceId, id, ...body }) => ({
        url: `${base(deviceId)}/blu-buttons/${id}/press`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "BluButtons", id: deviceId },
      ],
    }),
    testBlu: b.mutation({
      query: ({ deviceId, id, ...body }) => ({
        url: `${base(deviceId)}/blu-buttons/${id}/test`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "BluButtons", id: deviceId },
      ],
    }),
    getOwnPins: b.query({
      query: ({ deviceId, residentId }) =>
        `${base(deviceId)}/residents/${residentId}/pins`,
      keepUnusedDataFor: 0,
    }),
    getKeypad: b.query({
      query: (deviceId) => `${base(deviceId)}/keypad`,
      providesTags: (_r, _e, deviceId) => [{ type: "Keypad", id: deviceId }],
      keepUnusedDataFor: 0,
    }),
    setRing: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/keypad/ring`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "Keypad", id: deviceId },
      ],
    }),
    keypadAction: b.mutation({
      query: ({ deviceId, action, ...body }) => ({
        url: `${base(deviceId)}/keypad/${action}`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "Keypad", id: deviceId },
      ],
    }),
    restartDevice: b.mutation({
      query: (deviceId) => ({
        url: `${base(deviceId)}/restart`,
        method: "POST",
      }),
      invalidatesTags: (_r, _e, deviceId) => [{ type: "Device", id: deviceId }],
    }),
    switchToAppLogin: b.mutation({
      query: ({ deviceId, password }) => ({
        url: `${base(deviceId)}/app-login`,
        method: "POST",
        body: { password },
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "Device", id: deviceId },
        { type: "DeviceSettings", id: deviceId },
      ],
    }),
    getBackup: b.query({
      query: (deviceId) => `${base(deviceId)}/backup`,
      keepUnusedDataFor: 0,
    }),
    getMembers: b.query({
      query: (deviceId) => `${base(deviceId)}/members`,
      providesTags: (_r, _e, deviceId) => [{ type: "Members", id: deviceId }],
    }),
    addMember: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/members`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "Members", id: deviceId },
        "Device",
      ],
    }),
    updateMember: b.mutation({
      query: ({ deviceId, memberId, ...body }) => ({
        url: `${base(deviceId)}/members/${memberId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "Members", id: deviceId },
        "Device",
      ],
    }),
    removeMember: b.mutation({
      query: ({ deviceId, memberId }) => ({
        url: `${base(deviceId)}/members/${memberId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "Members", id: deviceId },
        "Device",
      ],
    }),
    getResidents: b.query({
      query: (deviceId) => `${base(deviceId)}/residents`,
      transformResponse: (data) => data.residents,
      providesTags: (_r, _e, deviceId) => [{ type: "Residents", id: deviceId }],
    }),
    addResident: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/residents`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    editResident: b.mutation({
      query: ({ deviceId, residentId, ...body }) => ({
        url: `${base(deviceId)}/residents/${residentId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    setResidentBlocked: b.mutation({
      query: ({ deviceId, residentId, blocked }) => ({
        url: `${base(deviceId)}/residents/${residentId}/${blocked ? "block" : "unblock"}`,
        method: "POST",
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    deleteResident: b.mutation({
      query: ({ deviceId, residentId }) => ({
        url: `${base(deviceId)}/residents/${residentId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    addPin: b.mutation({
      query: ({ deviceId, residentId, ...body }) => ({
        url: `${base(deviceId)}/residents/${residentId}/pins`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    addCard: b.mutation({
      query: ({ deviceId, residentId, ...body }) => ({
        url: `${base(deviceId)}/residents/${residentId}/cards`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    learnCard: b.mutation({
      query: ({ deviceId, residentId }) => ({
        url: `${base(deviceId)}/residents/${residentId}/cards/learn`,
        method: "POST",
      }),
    }),
    cancelLearn: b.mutation({
      query: ({ deviceId }) => ({
        url: `${base(deviceId)}/cards/learn/cancel`,
        method: "POST",
      }),
    }),
    setCredentialPaused: b.mutation({
      query: ({ deviceId, credentialId, paused }) => ({
        url: `${base(deviceId)}/credentials/${credentialId}`,
        method: "PATCH",
        body: { paused },
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    removeCredential: b.mutation({
      query: ({ deviceId, credentialId }) => ({
        url: `${base(deviceId)}/credentials/${credentialId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    getGuestPins: b.query({
      query: (deviceId) => `${base(deviceId)}/guest-pins`,
      providesTags: (_r, _e, deviceId) => [{ type: "GuestPins", id: deviceId }],
    }),
    addGuestPin: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/guest-pins`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => guests(a),
    }),
    setGuestPinStatus: b.mutation({
      query: ({ deviceId, guestPinId, allow }) => ({
        url: `${base(deviceId)}/guest-pins/${guestPinId}/${allow ? "allow" : "block"}`,
        method: "POST",
      }),
      invalidatesTags: (_r, _e, a) => guests(a),
    }),
    deleteGuestPin: b.mutation({
      query: ({ deviceId, guestPinId }) => ({
        url: `${base(deviceId)}/guest-pins/${guestPinId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, a) => guests(a),
    }),
    issuePass: b.mutation({
      query: (deviceId) => ({ url: `${base(deviceId)}/pass`, method: "POST" }),
    }),
  }),
});

export const {
  useGetDeviceQuery,
  useGetLiveQuery,
  useGetLogQuery,
  useGetDeviceSettingsQuery,
  useUpdateDeviceSettingsMutation,
  useUpdateDeviceMutation,
  useGetResidentsQuery,
  useAddResidentMutation,
  useEditResidentMutation,
  useSetResidentBlockedMutation,
  useDeleteResidentMutation,
  useAddPinMutation,
  useAddCardMutation,
  useLearnCardMutation,
  useCancelLearnMutation,
  useSetCredentialPausedMutation,
  useRemoveCredentialMutation,
  useGetGuestPinsQuery,
  useAddGuestPinMutation,
  useSetGuestPinStatusMutation,
  useDeleteGuestPinMutation,
  useTamperOkMutation,
  useRestartDeviceMutation,
  useGetDeviceSystemQuery,
  useSetBluetoothMutation,
  useSetWifiMutation,
  useRemoveWifiMutation,
  useScanWifiMutation,
  useLazyGetWifiScanQuery,
  useSetHotspotMutation,
  useGetBluButtonsQuery,
  useEditBluButtonMutation,
  useRemoveBluButtonMutation,
  useGetBluNearbyQuery,
  useListenBluMutation,
  useAddBluMutation,
  useCancelBluMutation,
  useSetBluPressMutation,
  useTestBluMutation,
  useLazyGetOwnPinsQuery,
  useGetKeypadQuery,
  useSetRingMutation,
  useKeypadActionMutation,
  useSwitchToAppLoginMutation,
  useLazyGetBackupQuery,
  useGetMembersQuery,
  useAddMemberMutation,
  useUpdateMemberMutation,
  useRemoveMemberMutation,
  useIssuePassMutation,
} = gateApi;
