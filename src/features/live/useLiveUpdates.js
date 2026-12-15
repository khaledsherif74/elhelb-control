import { useEffect } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { io } from "socket.io-client";
import { api } from "../../app/api";
import { refreshSession } from "../auth/refreshSession";

export default function useLiveUpdates() {
  const signedIn = useSelector((s) => s.auth.status === "in");
  const dispatch = useDispatch();
  const store = useStore();

  useEffect(() => {
    if (!signedIn) return;
    // On Vercel the API goes through its /api rewrite, but WebSockets can't, so the socket goes straight to the
    // backend (VITE_SOCKET_URL). It signs in with the access token, not the cookie, so cross-site is fine.
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      auth: (cb) => cb({ token: store.getState().auth.accessToken }),
    });

    socket.on("device:state", (update) => {
      const state = store.getState();
      const before =
        api.endpoints.getDevice.select(update.id)(state).data ??
        api.endpoints.getDevices
          .select()(state)
          .data?.find((x) => x.id === update.id);
      if (update.last && update.last.id !== before?.last?.id)
        dispatch(api.util.invalidateTags([{ type: "Log", id: update.id }]));
      dispatch(
        api.util.updateQueryData("getDevices", undefined, (draft) => {
          const d = draft.find((x) => x.id === update.id);
          if (d) Object.assign(d, update);
        }),
      );
      dispatch(
        api.util.updateQueryData(
          "getDevice",
          update.id,
          (d) => void Object.assign(d, update),
        ),
      );
    });
    socket.on("notification:new", () =>
      dispatch(api.util.invalidateTags(["Notifications"])),
    );
    socket.io.on("reconnect", () =>
      dispatch(api.util.invalidateTags(["Device", "Notifications"])),
    );
    socket.on("connect_error", async (err) => {
      if (err.message === "Unauthorized" && (await refreshSession(dispatch)))
        socket.connect();
    });

    return () => socket.disconnect();
  }, [signedIn, dispatch, store]);
}
