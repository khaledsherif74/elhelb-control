import { api } from "../../app/api";

const adminApi = api
  .enhanceEndpoints({
    addTagTypes: ["AdminGate", "AdminUser", "Audit", "Perms"],
  })
  .injectEndpoints({
    endpoints: (b) => ({
      getOverview: b.query({
        query: () => "/admin/overview",
        providesTags: ["AdminGate", "AdminUser", "Audit"],
      }),
      getAdminGates: b.query({
        query: (params = {}) => ({ url: "/admin/gates", params }),
        providesTags: ["AdminGate"],
      }),
      getAdminGate: b.query({
        query: (id) => `/admin/gates/${id}`,
        providesTags: ["AdminGate"],
      }),
      getAdminResidents: b.query({
        query: (id) => `/admin/gates/${id}/residents`,
        keepUnusedDataFor: 0,
      }),
      getAdminLog: b.query({
        query: (id) => `/admin/gates/${id}/log?n=100`,
        keepUnusedDataFor: 0,
      }),
      getAdminSettings: b.query({
        query: (id) => `/admin/gates/${id}/settings`,
        keepUnusedDataFor: 0,
      }),
      updateAdminSettings: b.mutation({
        query: ({ id, ...body }) => ({
          url: `/admin/gates/${id}/settings`,
          method: "PATCH",
          body,
        }),
      }),
      gateAction: b.mutation({
        query: ({ id, action, body }) => ({
          url: `/admin/gates/${id}/${action}`,
          method: "POST",
          body,
        }),
        invalidatesTags: ["AdminGate", "Audit"],
      }),
      setGateKey: b.mutation({
        query: ({ id, ...body }) => ({
          url: `/admin/gates/${id}/key`,
          method: "POST",
          body,
        }),
        invalidatesTags: ["AdminGate", "Audit"],
      }),
      registerBatch: b.mutation({
        query: (body) => ({ url: "/admin/gates/batch", method: "POST", body }),
        invalidatesTags: ["AdminGate", "Audit"],
      }),
      getAdminUsers: b.query({
        query: (params = {}) => ({ url: "/admin/users", params }),
        providesTags: ["AdminUser"],
      }),
      addAdminUser: b.mutation({
        query: (body) => ({ url: "/admin/users", method: "POST", body }),
        invalidatesTags: ["AdminUser", "Audit"],
      }),
      getFirmware: b.query({ query: () => "/admin/firmware" }),
      getAudit: b.query({
        query: () => "/admin/audit",
        providesTags: ["Audit"],
      }),
      getPermissions: b.query({
        query: (gateId = 0) => ({
          url: "/admin/permissions",
          params: { gateId },
        }),
        providesTags: ["Perms"],
      }),
      setPermission: b.mutation({
        query: (body) => ({ url: "/admin/permissions", method: "PUT", body }),
        invalidatesTags: ["Perms", "Audit"],
      }),
      setPerson: b.mutation({
        query: ({ gateId, deviceId, ...body }) => ({
          url: `/admin/gates/${gateId}/people/${deviceId}`,
          method: "PATCH",
          body,
        }),
        invalidatesTags: ["AdminGate", "Audit"],
      }),
    }),
  });

export const {
  useGetOverviewQuery,
  useGetAdminGatesQuery,
  useGetAdminGateQuery,
  useGetAdminResidentsQuery,
  useGetAdminLogQuery,
  useGetAdminSettingsQuery,
  useUpdateAdminSettingsMutation,
  useGateActionMutation,
  useSetGateKeyMutation,
  useRegisterBatchMutation,
  useGetAdminUsersQuery,
  useAddAdminUserMutation,
  useGetFirmwareQuery,
  useGetAuditQuery,
  useGetPermissionsQuery,
  useSetPermissionMutation,
  useSetPersonMutation,
} = adminApi;
