import { render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { vi } from "vitest";
import { makeStore } from "../app/store";
import { routes } from "../app/routes";
import { tokenReceived } from "../features/auth/authSlice";

export function mockFetch(handlers) {
  const calls = [];
  const fn = vi.fn(async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const key = `${req.method} ${new URL(req.url).pathname}`;
    calls.push(key);
    const h = handlers[key];
    if (h === undefined)
      return new Response(JSON.stringify({ error: { message: "no mock" } }), {
        status: 404,
      });
    const [status, body] = typeof h === "function" ? await h(req) : [200, h];
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

export function renderApp(path = "/", { signedIn = true } = {}) {
  const store = makeStore();
  if (signedIn) store.dispatch(tokenReceived("test-token"));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { store, router };
}

export const device = (over = {}) => ({
  id: 1,
  name: "Main Gate",
  status: "closed",
  online: true,
  last: null,
  enroll: null,
  lastSeenAt: "2026-12-14T10:40:00.000Z",
  location: { id: 1, name: "Alex" },
  ...over,
});

const PAGE_OF = {
  Network: "network",
  Bluetooth: "bluetooth",
  "Buttons and door sensors": "bluetooth",
  "Lock & door": "lock",
  "Keypad & codes": "lock",
  "Alarms and sounds": "alarms",
  Device: "device",
  Time: "device",
};
const TITLE = {
  network: "Network",
  bluetooth: "Bluetooth",
  lock: "Lock and keypad",
  alarms: "Alarms and sounds",
  device: "Device",
};
const linkTo = (test) =>
  screen.getAllByRole("link").find((l) => test(l.getAttribute("href")));
export async function openGateSettings(user, section) {
  const here = () =>
    screen.queryByRole("region", { name: TITLE[PAGE_OF[section]] });
  if (here()) return here();
  const back = screen.queryByRole("link", { name: "Back" });
  if (back?.getAttribute("href").startsWith("/settings"))
    await user.click(back);
  const row = await waitFor(() => {
    const l = linkTo((h) => h.endsWith(`/${PAGE_OF[section]}`));
    if (!l) throw new Error(`No settings page for ${section}`);
    return l;
  });
  await user.click(row);
  return screen.findByRole("region", { name: TITLE[PAGE_OF[section]] });
}

export const people = (...residents) => ({
  offline: false,
  people: residents.map(({ id, ...r }) => ({
    key: `r${id}`,
    memberId: null,
    residentId: id,
    email: null,
    app: false,
    role: "MEMBER",
    phone: null,
    endsAt: null,
    blocked: false,
    you: false,
    credentials: [],
    ...r,
  })),
});
