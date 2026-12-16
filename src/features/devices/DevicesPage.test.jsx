import { describe, test, expect, vi, beforeEach } from "vitest";
import { screen, within, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device } from "../../test/utils";
import { emitServer } from "../../test/socketMock";

vi.mock("socket.io-client", async () => ({
  io: (await import("../../test/socketMock")).ioMock,
}));

const devices = [
  device(),
  device({
    id: 2,
    name: "Side Door",
    status: "open",
    last: {
      id: 9,
      time: "2026-12-14T12:32:00.000Z",
      source: "p",
      result: 1,
      who: "Omar (flat 14)",
      value: null,
    },
  }),
  device({
    id: 3,
    name: "Garage",
    status: "unlocked",
    location: { id: 2, name: "Damietta" },
  }),
  device({
    id: 4,
    name: "Garden Gate",
    status: "offline",
    online: false,
    location: { id: 3, name: "Cairo" },
  }),
];
const locations = [
  { id: 1, name: "Alex" },
  { id: 2, name: "Damietta" },
  { id: 3, name: "Cairo" },
];

let calls;
beforeEach(() => {
  calls = mockFetch({
    "GET /api/devices": devices,
    "GET /api/locations": locations,
    "GET /api/me": { name: "Khaled Mohamed", email: "k@test.local" },
  });
});

const tile = (name) => screen.getByRole("article", { name });

describe("Devices page", () => {
  test("shows each gate with its status and the online count", async () => {
    renderApp("/");
    expect(await screen.findByText("3 online, 1 offline")).toBeInTheDocument();
    expect(
      within(tile("Main Gate")).getByRole("img", { name: "Closed" }),
    ).toBeInTheDocument();
    expect(
      within(tile("Side Door")).getByRole("img", { name: "Open" }),
    ).toBeInTheDocument();
    expect(
      within(tile("Garage")).getByRole("img", {
        name: "Unlocked, still closed",
      }),
    ).toBeInTheDocument();
    expect(
      within(tile("Side Door")).getByText(/^Opened with PIN at \d\d:\d\d$/),
    ).toBeInTheDocument();
    expect(within(tile("Main Gate")).getByText("Closed")).toBeInTheDocument();
    const off = tile("Garden Gate");
    expect(
      within(off).getByRole("img", { name: "Offline" }),
    ).toBeInTheDocument();
    expect(within(off).getByText(/^No connection since/)).toBeInTheDocument();
    expect(
      within(off).getByRole("button", { name: "Open Garden Gate" }),
    ).toBeDisabled();
    expect(screen.getAllByText("KM").length).toBeGreaterThan(0);
  });

  test("filters by location and search", async () => {
    const user = userEvent.setup();
    renderApp("/");
    await screen.findByText("Main Gate");
    await user.click(screen.getByRole("button", { name: "Damietta" }));
    expect(
      screen.getAllByRole("article").map((a) => a.getAttribute("aria-label")),
    ).toEqual(["Garage"]);
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.queryByRole("searchbox")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Search devices" }));
    await user.type(
      screen.getByRole("searchbox", { name: "Search devices" }),
      "gate",
    );
    expect(
      screen.getAllByRole("article").map((a) => a.getAttribute("aria-label")),
    ).toEqual(["Main Gate", "Garden Gate"]);
    await user.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText("No devices match.")).toBeInTheDocument();
  });

  test("tapping anywhere on a card opens its gate page; Open does not", async () => {
    const user = userEvent.setup();
    const { router } = renderApp("/");
    const card = await screen.findByRole("article", { name: "Main Gate" });
    await user.click(
      within(card).getByRole("button", { name: "Open Main Gate" }),
    );
    expect(router.state.location.pathname).toBe("/");
    await user.click(within(card).getByRole("img", { name: "Closed" }));
    expect(router.state.location.pathname).toBe("/devices/1");
  });

  test("live status from the socket updates the tile", async () => {
    renderApp("/");
    await screen.findByText("Main Gate");
    act(() =>
      emitServer("device:state", {
        id: 1,
        status: "unlocked",
        online: true,
        last: { id: 5, time: null, source: "r", result: 4 },
      }),
    );
    expect(
      await within(tile("Main Gate")).findByRole("img", {
        name: "Unlocked, still closed",
      }),
    ).toBeInTheDocument();
    expect(
      within(tile("Main Gate")).getByText(
        "Lock released, the gate has not been pushed open",
      ),
    ).toBeInTheDocument();
  });

  test("Open sends one request and shows a device error without retrying", async () => {
    const user = userEvent.setup();
    let release;
    mockFetch({
      "GET /api/devices": devices,
      "GET /api/locations": locations,
      "GET /api/me": { name: "K" },
      "POST /api/devices/1/open": () =>
        new Promise((r) => {
          release = () =>
            r([502, { error: { message: "The gate did not respond." } }]);
        }),
    });
    renderApp("/");
    const btn = await screen.findByRole("button", { name: "Open Main Gate" });
    await user.click(btn);
    expect(btn).toHaveTextContent("Opening…");
    expect(btn).toBeDisabled();
    release();
    expect(
      await within(tile("Main Gate")).findByRole("alert"),
    ).toHaveTextContent("The gate did not respond.");
    expect(
      fetch.mock.calls.filter(([r]) => r.url?.endsWith("/open")).length,
    ).toBe(1);
  });

  test("Add device: search the network and pick a found gate (sent with its bridge)", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/devices": [],
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/me": { name: "K" },
      "GET /api/devices/discover": [
        { bridgeId: 4, url: "http://192.168.1.53", uid: "gc-e465b8f46f78", name: "Gate Controller", firmware: "26", deviceId: null },
        { bridgeId: 4, url: "http://192.168.1.60", uid: "gc-aaaaaaaaaaaa", name: "Back Gate", firmware: "26", deviceId: 7 },
      ],
      "POST /api/devices": async (req) => {
        posted.push(await req.json());
        return [201, device({ id: 5 })];
      },
    });
    renderApp("/");
    await user.click((await screen.findAllByRole("button", { name: "Add device" }))[0]);
    const dlg = screen.getByRole("dialog", { name: "Add device" });
    await user.click(within(dlg).getByRole("button", { name: "Search the network" }));
    const list = await within(dlg).findByRole("list", { name: "Gates found" });
    expect(within(list).getByRole("button", { name: /Back Gate/ })).toBeDisabled();
    await user.click(within(list).getByRole("button", { name: /gc-e465b8f46f78/ }));
    expect(within(dlg).getByLabelText(/Device address/)).toHaveValue("http://192.168.1.53");
    expect(within(dlg).getByLabelText("Name")).toHaveValue("Gate Controller");
    await user.type(within(dlg).getByLabelText("Web password"), "pw");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ url: "http://192.168.1.53", bridgeId: 4, locationId: 1 });
  });

  test("Add device creates a new location first, then the device", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/devices": [],
      "GET /api/locations": [],
      "GET /api/me": { name: "K" },
      "POST /api/locations": async (req) => {
        posted.push(["loc", await req.json()]);
        return [201, { id: 9, name: "Alex" }];
      },
      "POST /api/devices": async (req) => {
        posted.push(["dev", await req.json()]);
        return [201, device({ id: 5 })];
      },
    });
    renderApp("/");
    await user.click(
      (await screen.findAllByRole("button", { name: "Add device" }))[0],
    );
    const dlg = screen.getByRole("dialog", { name: "Add device" });
    await user.type(within(dlg).getByLabelText("Name"), "Main Gate");
    await user.type(within(dlg).getByLabelText("New location name"), "Alex");
    await user.clear(within(dlg).getByLabelText(/Device address/));
    await user.type(
      within(dlg).getByLabelText(/Device address/),
      "http://192.168.1.166",
    );
    await user.type(within(dlg).getByLabelText("Web password"), "pw");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(posted).toHaveLength(2));
    expect(posted).toEqual([
      ["loc", { name: "Alex" }],
      [
        "dev",
        {
          name: "Main Gate",
          locationId: 9,
          url: "http://192.168.1.166",
          username: "admin",
          password: "pw",
        },
      ],
    ]);
  });
});
