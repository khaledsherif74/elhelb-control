import { render, screen } from "@testing-library/react";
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

// eslint-disable-next-line no-unused-vars
export async function openGateSettings(_user, section) {
  return screen.findByRole("region", { name: section });
}
