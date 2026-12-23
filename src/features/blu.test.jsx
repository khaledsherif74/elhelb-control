import { describe, test, expect, vi } from "vitest";
import { act, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  mockFetch,
  renderApp,
  device,
  openGateSettings,
  people,
} from "../test/utils";
import { emitServer } from "../test/socketMock";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const rules = {
  version: 30,
  flatCallExample: "*14#",
  pinLength: { min: 4, max: 12 },
  duress: "reversedPin",
  features: {
    cloudLink: true,
    installerSettings: true,
    network: true,
    bluAdd: true,
    ownPins: true,
  },
};
const MAC = "AA:BB:CC:00:00:07";
const button = (over) => ({
  id: 1,
  kind: "button",
  mac: null,
  name: "Car",
  resident: "Sara (flat 12)",
  blocked: false,
  battery: 90,
  signal: -60,
  lastHeardSec: 5,
  press: null,
  btn: 0,
  testing: false,
  unreadable: false,
  lastPress: null,
  ...over,
});
const setup = (dev, handlers) => {
  const sent = [];
  const rec = (name, after) => async (req) => {
    sent.push([name, await req.json().catch(() => null)]);
    after?.();
    return [204];
  };
  mockFetch({
    "GET /api/me": {
      name: "Khaled",
      email: "k@test.local",
      language: "EN",
      theme: "SYSTEM",
      openStyle: "TAP",
    },
    "GET /api/devices": [device(dev)],
    "GET /api/devices/1": device(dev),
    "GET /api/devices/1/log": [],
    "GET /api/devices/1/residents": { residents: [] },
    "GET /api/devices/1/guest-pins": [],
    "GET /api/devices/1/system": {
      network: null,
      time: null,
      health: null,
      bluetooth: {
        on: true,
        advertising: true,
        today: { connected: 0, opened: 0, refused: 0 },
        phones: [],
      },
    },
    ...handlers(rec),
  });
  return sent;
};
const gate = (role, over) => ({
  firmware: "30.14",
  rules,
  gateId: 3,
  role,
  linked: true,
  ...over,
});

describe("buttons and door sensors (v30.14)", () => {
  test("an installer finds a button, adds it and sees the result of this add", async () => {
    const user = userEvent.setup();
    let state = { adding: 0, busy: false, result: "failed" };
    const near = [
      {
        mac: MAC,
        signal: -52,
        model: "SBBT-002C",
        pressMs: 800,
        canReturn: false,
      },
    ];
    const sent = setup(gate("INSTALLER"), (rec) => ({
      "GET /api/devices/1/blu-buttons": [],
      "GET /api/devices/1/blu-nearby": () => [
        200,
        { full: false, near, ...state },
      ],
      "POST /api/devices/1/blu-listen": rec("listen"),
      "POST /api/devices/1/blu-buttons": rec("add", () => {
        state = { adding: 60, busy: false, result: null };
      }),
    }));
    renderApp("/settings");
    const form = await openGateSettings(user, "Buttons and door sensors");
    await user.click(
      await within(form.parentElement).findByRole("button", {
        name: "+ Add button or door sensor",
      }),
    );
    const dlg = await screen.findByRole("dialog", {
      name: "Add a button or door sensor",
    });
    await user.click(
      await within(dlg).findByRole("button", { name: `Choose ${MAC}` }),
    );
    await user.type(within(dlg).getByLabelText("Name"), "Car");
    await user.click(within(dlg).getByRole("button", { name: "Add" }));
    expect(
      await within(dlg).findByText(/^Hold the device's button for about 10/),
    ).toBeInTheDocument();
    expect(sent).toContainEqual([
      "add",
      { kind: "button", name: "Car", mac: MAC, mode: "new" },
    ]);
    expect(within(dlg).queryByRole("alert")).toBeNull();
    state = { adding: 0, busy: false, result: "added" };
    expect(
      await within(dlg).findByText("Car was added.", {}, { timeout: 4000 }),
    ).toBeInTheDocument();
  }, 15000);

  test("building management chooses the press and blocks, but can't add, test or remove", async () => {
    const user = userEvent.setup();
    const sent = setup(gate("OWNER"), (rec) => ({
      "GET /api/devices/1/blu-buttons": [
        button({ id: 0, kind: "door", name: "Main door", resident: null }),
        button(),
      ],
      "PUT /api/devices/1/blu-buttons/1/press": rec("press"),
      "PATCH /api/devices/1/blu-buttons/1": rec("block"),
    }));
    renderApp("/settings");
    await openGateSettings(user, "Bluetooth");
    const door = (await screen.findByText("Main door")).closest("li");
    expect(within(door).getByText(/Door sensor/)).toBeInTheDocument();
    expect(within(door).queryByRole("button")).toBeNull();
    for (const name of ["Test", "Remove", "+ Add button or door sensor"])
      expect(screen.queryByRole("button", { name })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Press" }));
    const dlg = await screen.findByRole("dialog", {
      name: "Which press opens: Car",
    });
    await user.selectOptions(within(dlg).getByLabelText("Press"), "double");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent).toContainEqual([
        "press",
        { key: "Car", press: "double", btn: 0 },
      ]),
    );
    await user.click(screen.getByRole("button", { name: "Block" }));
    await waitFor(() =>
      expect(sent).toContainEqual(["block", { blocked: true, key: "Car" }]),
    );
  });

  test("the test says the gate won't open only while the gate confirms it", async () => {
    const user = userEvent.setup();
    let b = button({ mac: MAC, press: "single" });
    const sent = setup(gate("INSTALLER"), (rec) => ({
      "GET /api/devices/1/blu-buttons": () => [200, [b]],
      "POST /api/devices/1/blu-buttons/1/test": rec("test", () => {
        b = {
          ...b,
          testing: true,
          lastPress: { press: "double", btn: 0, ms: 0 },
        };
      }),
    }));
    renderApp("/settings");
    await openGateSettings(user, "Buttons and door sensors");
    await user.click(await screen.findByRole("button", { name: "Test" }));
    const dlg = await screen.findByRole("dialog", { name: "Test Car" });
    expect(
      await within(dlg).findByText(/won't open during/),
    ).toBeInTheDocument();
    expect(
      await within(dlg).findByText("Heard: Double press"),
    ).toBeInTheDocument();
    expect(sent[0]).toEqual(["test", { key: MAC, on: true }]);
    b = { ...b, testing: false };
    expect(
      await within(dlg).findByText(/The test is over/, {}, { timeout: 4000 }),
    ).toBeInTheDocument();
  }, 15000);
});

test("a resident shows and hides the PIN digits of their own flat", async () => {
  const user = userEvent.setup();
  setup(
    gate("MEMBER", {
      flat: "12",
      can: { credentials: "own", seePinDigits: "own", activityLog: "own" },
    }),
    () => ({
      "GET /api/devices/1/people": people({
        id: 5,
        flat: "12",
        name: "Sara",
        blocked: false,
        credentials: [{ id: 9, type: "pin", value: "••••", paused: false }],
      }),
      "GET /api/devices/1/residents/5/pins": [{ id: 9, value: "482913" }],
    }),
  );
  renderApp("/devices/1");
  await user.click(await screen.findByRole("tab", { name: "Family & users" }));
  await user.click(
    await screen.findByRole("button", { name: "Show PIN digits" }),
  );
  expect(await screen.findByText("482913")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Hide PIN digits" }));
  expect(screen.queryByText("482913")).toBeNull();
});

describe("installer features (v30.14)", () => {
  const extras = (role, over) =>
    gate(role, {
      rules: {
        ...rules,
        features: { ...rules.features, installerCodes: true, codeLabels: true },
      },
      ...over,
    });
  const settings = {
    exitOpens: true,
    exitWaitMs: 2000,
    exitWaitDefaultMs: 2000,
    keypadAlarmSec: 120,
    quietOn: false,
    quietFrom: 1320,
    quietTo: 360,
    lockAfter: 5,
    lockFirstMin: 1,
    lockMaxMin: 15,
    minPin: 5,
    pulseMs: 1000,
    doorSensor: true,
    keyUse: false,
    doorSource: 0,
    doorTilt: 0,
    keypadInstalled: true,
    bluSignal: 90,
    alarms: [
      { id: 1, on: true, keypad: true, quiet: false, limit: 1 },
      { id: 3, on: true, keypad: false, quiet: false, limit: 0 },
    ],
  };

  test("the installer sets where the door state comes from and which alarms sound at night", async () => {
    const user = userEvent.setup();
    const sent = setup(extras("INSTALLER"), (rec) => ({
      "GET /api/devices/1/settings": settings,
      "PATCH /api/devices/1/settings": async (req) => {
        sent.push(["save", await req.json()]);
        return [200, settings];
      },
    }));
    renderApp("/settings");
    const lock = await openGateSettings(user, "Lock & door");
    expect(screen.queryByLabelText(/Not fully closed/)).toBeNull();
    await user.selectOptions(
      await screen.findByLabelText("Door state comes from"),
      "Wired and BLU",
    );
    const tilt = screen.getByLabelText(/Not fully closed/);
    await user.clear(tilt);
    await user.type(tilt, "10");
    await user.click(screen.getByLabelText("Keypad installed"));
    await user.click(within(lock).getByRole("button", { name: /^Save to/ }));
    await waitFor(() =>
      expect(sent).toContainEqual(["save", { doorTilt: 10 }]),
    );
    expect(sent).toContainEqual(["save", { doorSource: 2 }]);
    expect(sent).toContainEqual(["save", { keypadInstalled: false }]);
    const alarms = await openGateSettings(user, "Alarms and sounds");
    expect(within(alarms).queryAllByText("Tamper")).toHaveLength(1);
    await user.click(within(alarms).getByLabelText("Door left open"));
    await waitFor(() =>
      expect(sent).toContainEqual([
        "save",
        { alarms: [{ id: 1, quiet: true }] },
      ]),
    );
  });

  test("installer codes: the factory one is marked, a new one needs 6 digits, a full gate is not 'added'", async () => {
    const user = userEvent.setup();
    const sent = setup(extras("INSTALLER"), (rec) => ({
      "GET /api/devices/1/settings": settings,
      "GET /api/devices/1/keypad": {
        ring: null,
        keypadLockSec: 0,
        installerModeSec: 0,
      },
      "GET /api/devices/1/installer/codes": [
        { id: 50, type: "pin", value: "••••••", paused: false, factory: true },
      ],
      "POST /api/devices/1/installer/pins": rec("pin"),
      "POST /api/devices/1/installer/cards/learn": rec("learn"),
      "POST /api/devices/1/keypad/alarm-test": rec("alarm"),
    }));
    renderApp("/settings");
    await openGateSettings(user, "Keypad & codes");
    expect(await screen.findByText(/^Factory default/)).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Test alarm" }));
    await user.click(screen.getByRole("button", { name: "+ PIN" }));
    const dlg = await screen.findByRole("dialog", {
      name: "New installer PIN",
    });
    await user.click(within(dlg).getByRole("button", { name: "Generate" }));
    expect(within(dlg).getByLabelText("PIN (digits only)").value).toMatch(
      /^\d{6}$/,
    );
    const pin = within(dlg).getByLabelText("PIN (digits only)").value;
    await user.click(within(dlg).getByRole("button", { name: "Save PIN" }));
    await waitFor(() => expect(sent).toContainEqual(["pin", { pin }]));
    expect(sent.map((x) => x[0])).toContain("alarm");

    await user.click(screen.getByRole("button", { name: "+ Card" }));
    const cards = await screen.findByRole("dialog", {
      name: "Add an installer card",
    });
    await user.click(
      within(cards).getByRole("button", { name: "Start (30 s)" }),
    );
    await within(cards).findByRole("button", { name: /Waiting for card/ });
    const live = (enroll) =>
      act(() =>
        emitServer("device:state", {
          id: 1,
          status: "closed",
          online: true,
          enroll,
        }),
      );
    live({ active: true, residentId: 0, left: 24, last: null });
    live({ active: false, residentId: 0, left: 0, last: "full:3245383709" });
    expect(await within(cards).findByRole("alert")).toHaveTextContent(
      "no room",
    );
    expect(within(cards).queryByText(/Card added/)).toBeNull();
  });

  test("turning encryption on waits for the gate to confirm it", async () => {
    const user = userEvent.setup();
    let b = button({ mac: MAC, plain: true, beep: true });
    let rekey = "failed";
    const sent = setup(extras("INSTALLER"), (rec) => ({
      "GET /api/devices/1/blu-buttons": () => [200, [b]],
      "GET /api/devices/1/blu-nearby": () => [
        200,
        { near: [], items: [b], rekey },
      ],
      "POST /api/devices/1/blu-buttons/1/change": rec("change", () => {
        rekey = "checking";
      }),
    }));
    renderApp("/settings");
    await openGateSettings(user, "Buttons and door sensors");
    await user.click(await screen.findByRole("button", { name: "More" }));
    const dlg = await screen.findByRole("dialog", { name: "Car" });
    await user.click(within(dlg).getByRole("button", { name: "Turn on" }));
    expect(
      await within(dlg).findByText(/^Hold the device/),
    ).toBeInTheDocument();
    expect(sent).toEqual([["change", { key: MAC, action: "encrypt" }]]);
    expect(within(dlg).queryByRole("alert")).toBeNull();
    b = { ...b, plain: false };
    rekey = "rekeyed";
    expect(
      await within(dlg).findByText("Done", {}, { timeout: 5000 }),
    ).toBeInTheDocument();
  }, 15000);
});
