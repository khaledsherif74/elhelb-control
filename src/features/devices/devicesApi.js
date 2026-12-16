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
    // v27: a gate reached only by its cloud link (no Pi). Returns { device, link: { url, key } }.
    addCloudDevice: b.mutation({
      query: (body) => ({ url: "/devices/cloud", method: "POST", body }),
      invalidatesTags: ["Device", "Location"],
    }),
    openDevice: b.mutation({
      query: (id) => ({ url: `/devices/${id}/open`, method: "POST" }),
    }),
    discoverDevices: b.query({
      query: () => "/devices/discover",
      keepUnusedDataFor: 0,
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
  useAddCloudDeviceMutation,
  useOpenDeviceMutation,
  useLazyDiscoverDevicesQuery,
} = devicesApi;
