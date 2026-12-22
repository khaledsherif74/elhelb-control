import { describe, test, expect, vi } from "vitest";
import { screen, within, fireEvent } from "@testing-library/react";
import { mockFetch, renderApp, device } from "../test/utils";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const me = (role) => ({
  name: "Sam Staff",
  email: "s@test.local",
  role,
  language: "EN",
  theme: "SYSTEM",
  openStyle: "TAP",
});

describe("staff screens", () => {
  test("an installer account's home lists gates in setup and handed over, with a new install", async () => {
    mockFetch({
      "GET /api/me": me("INSTALLER"),
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [
        device({ id: 1, name: "Tower A", role: "INSTALLER", handedOver: false }),
        device({ id: 2, name: "Tower B", role: "INSTALLER", handedOver: true }),
      ],
    });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "My sites" })).toBeInTheDocument();
    const setup = screen.getByRole("region", { name: "In setup" });
    expect(within(setup).getByRole("link", { name: /Tower A/ })).toHaveAttribute("href", "/install/1");
    const done = screen.getByRole("region", { name: "Handed over" });
    expect(within(done).getByRole("link", { name: /Tower B/ })).toHaveAttribute("href", "/devices/2");
    expect(screen.getByRole("link", { name: "Install a new gate" })).toHaveAttribute("href", "/install");
  });

  test("the admin console has its own top bar, not the app's", async () => {
    mockFetch({
      "GET /api/me": me("ADMIN"),
      "GET /api/admin/overview": { gates: 0, online: 0, unclaimed: 0, blocked: 0, firmware: [], attention: [], recent: [] },
    });
    renderApp("/admin");
    const nav = await screen.findByRole("navigation", { name: "Admin" });
    expect(within(nav).getByRole("link", { name: "Gates" })).toHaveAttribute("href", "/admin/gates");
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open app" })).toBeNull();
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute("href", "/admin/account");
  });

  test("the admin's account page stays in the console: profile, language, password, no locations or gates", async () => {
    mockFetch({ "GET /api/me": me("ADMIN") });
    renderApp("/admin/account");
    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Admin" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(screen.getByRole("button", { name: /Change password/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "العربية" })).toBeInTheDocument();
    expect(screen.queryByText("Locations")).toBeNull();
    expect(screen.queryByText("Gate settings")).toBeNull();
  });
});

describe("admin gate page", () => {
  test("an unclaimed gate shows Details and Installer settings on one page, no tabs", async () => {
    mockFetch({
      "GET /api/me": me("ADMIN"),
      "GET /api/admin/gates/2": { id: 2, uid: "gc-abc", name: null, online: false, firmware: "27", registeredAt: "2026-12-17T16:31:00Z", people: [] },
    });
    renderApp("/admin/gates/2");
    expect(await screen.findByRole("heading", { level: 1, name: "Unclaimed gate" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("Not yet")).toBeInTheDocument();
    const inst = screen.getByRole("region", { name: "Installer settings" });
    expect(within(inst).getByText("The gate is offline.")).toBeInTheDocument();
  });
});

describe("admin user page", () => {
  test("shows the account, its gates and actions; the admin can't change their own type", async () => {
    mockFetch({
      "GET /api/me": { ...me("ADMIN"), id: 7 },
      "GET /api/admin/users/7": {
        id: 7,
        name: "Sam Staff",
        email: "s@test.local",
        role: "ADMIN",
        createdAt: "2026-12-01T10:00:00Z",
        devices: [{ id: 3, name: "Main Gate", uid: "gc-1", role: "OWNER", flat: null, endsAt: null, gateId: 9 }],
      },
    });
    renderApp("/admin/users/7");
    expect(await screen.findByRole("heading", { name: "Sam Staff" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Account type" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Main Gate" })).toHaveAttribute("href", "/admin/gates/9");
    expect(screen.getByRole("button", { name: "Reset password" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete account" })).not.toBeInTheDocument();
  });
});

describe("install guide", () => {
  test("with nothing in setup, My sites shows a start card", async () => {
    mockFetch({
      "GET /api/me": me("INSTALLER"),
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/devices": [],
    });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "No gate is being set up." })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Install a new gate" })).toHaveLength(1);
  });

  test("Next says why it is off and turns on once the checklist is done", async () => {
    mockFetch({
      "GET /api/me": me("INSTALLER"),
      "GET /api/notifications": { unreadCount: 0, items: [] },
    });
    renderApp("/install");
    expect(await screen.findByRole("heading", { name: "Before you start" })).toBeInTheDocument();
    expect(screen.getByText(/next: Connect to Wi-Fi/)).toBeInTheDocument();
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("0 of 6 checked");
    for (const box of screen.getAllByRole("checkbox")) fireEvent.click(box);
    expect(next).toBeEnabled();
  });
});

describe("firmware v29.1", () => {
  test("the keypad tile shows tamper in red; v29 flats take 1-4 digits", async () => {
    const { flatProps } = await import("./gate/ResidentDialog");
    const t = (s) => s;
    expect(flatProps({ rules: { features: { flatDigits: true } } }, t)).toMatchObject({ maxLength: 4, pattern: "[0-9]{1,4}" });
    expect(flatProps({ rules: { features: {} } }, t).maxLength).toBe(10);
    const { StatusIcons } = await import("./gate/StatusCard");
    const { render } = await import("@testing-library/react");
    const { Provider } = await import("react-redux");
    const { makeStore } = await import("../app/store");
    render(
      <Provider store={makeStore()}>
        <StatusIcons device={{ role: "OWNER", keypad: { online: true, tamper: true } }} />
      </Provider>,
    );
    expect(screen.getByTitle("Keypad: Tamper")).toHaveClass("tile-bad");
  });

  test.each(["offline", "unknown"])("a gate that is %s keeps its connection icons, in grey", async (status) => {
    const { StatusIcons } = await import("./gate/StatusCard");
    const { render } = await import("@testing-library/react");
    const { Provider } = await import("react-redux");
    const { makeStore } = await import("../app/store");
    const offline = {
      role: "OWNER",
      status,
      cloud: status === "offline" ? { on: true, connected: true } : null,
      ble: null,
      keypad: null,
      rules: { features: { cloudLink: true, ble: true } },
    };
    render(
      <Provider store={makeStore()}>
        <StatusIcons device={offline} />
      </Provider>,
    );
    for (const name of ["Keypad", "Cloud", "Bluetooth"])
      expect(screen.getByTitle(`${name}: Unknown`)).toHaveClass("tile-unknown");
  });

  test("an unknown door says so, not Checking or Closed", async () => {
    const { default: StatusCard } = await import("./gate/StatusCard");
    const { device } = await import("../test/utils");
    const { render } = await import("@testing-library/react");
    const { Provider } = await import("react-redux");
    const { makeStore } = await import("../app/store");
    render(
      <Provider store={makeStore()}>
        <StatusCard
          device={device({ status: "unknown", doorNote: "Door sensor not heard" })}
          route="cloud"
        />
      </Provider>,
    );
    expect(screen.getByText("Door status unknown")).toBeInTheDocument();
    expect(screen.getByText("Door sensor not heard")).toBeInTheDocument();
    expect(screen.queryByText("Checking…")).toBeNull();
    expect(screen.getByRole("button", { name: "Open Main Gate" })).toBeEnabled();
  });

  test("the admin page shows the gate card without Bluetooth", async () => {
    const { default: StatusCard } = await import("./gate/StatusCard");
    const { device, mockFetch } = await import("../test/utils");
    const { render } = await import("@testing-library/react");
    const { Provider } = await import("react-redux");
    const { makeStore } = await import("../app/store");
    mockFetch({ "GET /api/me": { name: "A", settings: {} } });
    render(
      <Provider store={makeStore()}>
        <StatusCard device={device({ gateId: 7, adminView: true })} />
      </Provider>,
    );
    expect(screen.getByRole("button", { name: "Open Main Gate" })).toBeEnabled();
  });
});
