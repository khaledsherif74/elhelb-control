import { api } from "../../app/api";
import { tokenReceived, loggedOut } from "./authSlice";
import { clearPasses } from "../gate/bleOpen";

const storeToken = async (_arg, { dispatch, queryFulfilled }) => {
  try {
    const { data } = await queryFulfilled;
    dispatch(tokenReceived(data.accessToken));
  } catch {
    /* error shown by the form */
  }
};

const authApi = api.injectEndpoints({
  endpoints: (b) => ({
    login: b.mutation({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      onQueryStarted: storeToken,
    }),
    signup: b.mutation({
      query: (body) => ({ url: "/auth/signup", method: "POST", body }),
      onQueryStarted: storeToken,
    }),
    logout: b.mutation({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await queryFulfilled.catch(() => {});
        clearPasses();
        dispatch(loggedOut());
        dispatch(api.util.resetApiState());
      },
    }),
    getMe: b.query({ query: () => "/me", providesTags: ["Me"] }),
    updateMe: b.mutation({
      query: (body) => ({ url: "/me", method: "PATCH", body }),
      async onQueryStarted(body, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          api.util.updateQueryData(
            "getMe",
            undefined,
            (me) => void Object.assign(me, body),
          ),
        );
        await queryFulfilled.catch(patch.undo);
      },
    }),
    changePassword: b.mutation({
      query: (body) => ({ url: "/me/password", method: "PATCH", body }),
    }),
    deleteAccount: b.mutation({
      query: (body) => ({ url: "/me", method: "DELETE", body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        clearPasses();
        dispatch(loggedOut());
        dispatch(api.util.resetApiState());
      },
    }),
  }),
});

export const {
  useLoginMutation,
  useSignupMutation,
  useLogoutMutation,
  useGetMeQuery,
  useUpdateMeMutation,
  useChangePasswordMutation,
  useDeleteAccountMutation,
} = authApi;
