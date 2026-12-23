import { api } from "../../app/api";

const residents = ({ deviceId }) => [{ type: "Residents", id: deviceId }];
const people = (a) => [...residents(a), "Device"];
const person = ({ deviceId, key }) => `${base(deviceId)}/people/${key}`;
const guests = ({ deviceId }) => [{ type: "GuestPins", id: deviceId }];
const base = (deviceId) => `/devices/${deviceId}`;
const owner = (deviceId, residentId) =>
  `${base(deviceId)}/${residentId === "installer" ? "installer" : `residents/${residentId}`}`;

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
    getLogPage: b.query({
      query: ({ deviceId, ...params }) => ({
        url: `${base(deviceId)}/log/page`,
        params,
      }),
      providesTags: (_r, _e, { deviceId }) => [{ type: "Log", id: deviceId }],
      keepUnusedDataFor: 0,
    }),
    ackLogAlarm: b.mutation({
      query: ({ deviceId, seq }) => ({
        url: `${base(deviceId)}/log/${seq}/ack`,
        method: "POST",
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "Log", id: deviceId },
      ],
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
    addMember: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/members`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => people(a),
    }),
    getPeople: b.query({
      query: (deviceId) => `${base(deviceId)}/people`,
      providesTags: (_r, _e, deviceId) => [{ type: "Residents", id: deviceId }],
    }),
    addPerson: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/people`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => people(a),
    }),
    editPerson: b.mutation({
      query: ({ deviceId, key, ...body }) => ({
        url: person({ deviceId, key }),
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, a) => people(a),
    }),
    blockPerson: b.mutation({
      query: ({ blocked, ...a }) => ({
        url: `${person(a)}/blocked`,
        method: "PUT",
        body: { blocked },
      }),
      invalidatesTags: (_r, _e, a) => people(a),
    }),
    deletePerson: b.mutation({
      query: ({ family, ...a }) => ({
        url: person(a),
        method: "DELETE",
        params: family && { family },
      }),
      invalidatesTags: (_r, _e, a) => people(a),
    }),
    setFlatOwner: b.mutation({
      query: (a) => ({ url: `${person(a)}/owner`, method: "POST" }),
      invalidatesTags: (_r, _e, a) => people(a),
    }),
    newPersonPassword: b.mutation({
      query: (a) => ({ url: `${person(a)}/password`, method: "POST" }),
    }),
    getFamilyRules: b.query({
      query: (deviceId) => `${base(deviceId)}/family-rules`,
      providesTags: ["FamilyRules"],
    }),
    setFamilyRules: b.mutation({
      query: ({ deviceId, ...body }) => ({
        url: `${base(deviceId)}/family-rules`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["FamilyRules", "Device"],
    }),
    linkPerson: b.mutation({
      query: ({ with: other, ...a }) => ({
        url: `${person(a)}/link`,
        method: "POST",
        body: { with: other },
      }),
      invalidatesTags: (_r, _e, a) => people(a),
    }),
    getResidents: b.query({
      query: (deviceId) => `${base(deviceId)}/residents`,
      transformResponse: (data) => data.residents,
      providesTags: (_r, _e, deviceId) => [{ type: "Residents", id: deviceId }],
    }),
    addPin: b.mutation({
      query: ({ deviceId, residentId, ...body }) => ({
        url: `${owner(deviceId, residentId)}/pins`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    addCard: b.mutation({
      query: ({ deviceId, residentId, ...body }) => ({
        url: `${owner(deviceId, residentId)}/cards`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    getInstallerCodes: b.query({
      query: (deviceId) => `${base(deviceId)}/installer/codes`,
      providesTags: (_r, _e, deviceId) => [{ type: "Residents", id: deviceId }],
    }),
    removeInstallerCode: b.mutation({
      query: ({ deviceId, credentialId }) => ({
        url: `${base(deviceId)}/installer/codes/${credentialId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, a) => residents(a),
    }),
    changeBlu: b.mutation({
      query: ({ deviceId, id, ...body }) => ({
        url: `${base(deviceId)}/blu-buttons/${id}/change`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { deviceId }) => [
        { type: "BluButtons", id: deviceId },
      ],
    }),
    learnCard: b.mutation({
      query: ({ deviceId, residentId, ...body }) => ({
        url: `${owner(deviceId, residentId)}/cards/learn`,
        method: "POST",
        body,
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
  useGetLogPageQuery,
  useLazyGetLogPageQuery,
  useAckLogAlarmMutation,
  useGetDeviceSettingsQuery,
  useUpdateDeviceSettingsMutation,
  useUpdateDeviceMutation,
  useGetResidentsQuery,
  useGetPeopleQuery,
  useAddPersonMutation,
  useEditPersonMutation,
  useBlockPersonMutation,
  useDeletePersonMutation,
  useLinkPersonMutation,
  useSetFlatOwnerMutation,
  useNewPersonPasswordMutation,
  useGetFamilyRulesQuery,
  useSetFamilyRulesMutation,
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
  useChangeBluMutation,
  useGetInstallerCodesQuery,
  useRemoveInstallerCodeMutation,
  useLazyGetOwnPinsQuery,
  useGetKeypadQuery,
  useSetRingMutation,
  useKeypadActionMutation,
  useSwitchToAppLoginMutation,
  useLazyGetBackupQuery,
  useAddMemberMutation,
  useIssuePassMutation,
} = gateApi;
