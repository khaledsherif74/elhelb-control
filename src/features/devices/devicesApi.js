import { api } from "../../app/api";

const devicesApi = api.injectEndpoints({
  endpoints: (b) => ({
    getDevices: b.query({ query: () => "/devices", providesTags: ["Device"] }),
    getLocations: b.query({
      query: () => "/locations",
      providesTags: ["Location"],
    }),
    addLocation: b.mutation({
      query: (body) => ({ url: "/locations", method: "POST", body }),
      invalidatesTags: ["Location"],
    }),
    renameLocation: b.mutation({
      query: ({ id, name }) => ({
        url: `/locations/${id}`,
        method: "PATCH",
        body: { name },
      }),
      invalidatesTags: ["Location", "Device"],
    }),
    deleteLocation: b.mutation({
      query: (id) => ({ url: `/locations/${id}`, method: "DELETE" }),
      invalidatesTags: ["Location"],
    }),
    addDevice: b.mutation({
      query: (body) => ({ url: "/devices", method: "POST", body }),
      invalidatesTags: ["Device", "Location"],
    }),
    claimByCode: b.mutation({
      query: (body) => ({ url: "/devices/claim", method: "POST", body }),
      invalidatesTags: ["Device", "Location"],
    }),
    claimByButton: b.mutation({
      query: (body) => ({ url: "/devices/claim/button", method: "POST", body }),
      invalidatesTags: ["Device", "Location"],
    }),
    openDevice: b.mutation({
      query: (id) => ({ url: `/devices/${id}/open`, method: "POST" }),
    }),
  }),
});

export const {
  useGetDevicesQuery,
  useGetLocationsQuery,
  useAddLocationMutation,
  useRenameLocationMutation,
  useDeleteLocationMutation,
  useAddDeviceMutation,
  useClaimByCodeMutation,
  useClaimByButtonMutation,
  useOpenDeviceMutation,
} = devicesApi;
