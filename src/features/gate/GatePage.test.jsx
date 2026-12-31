import { describe, test, expect, vi, beforeEach } from "vitest";
import { screen, within, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device, people } from "../../test/utils";
import { generatePin } from "./pin";
import { emitServer } from "../../test/socketMock";

vi.mock("socket.io-client", async () => ({
  io: (await import("../../test/socketMock")).ioMock,
}));

const v25 = {
  version: 25,
  flatCallExample: "14#",
  pinLength: { min: 4, max: 8 },
  duress: "checkbox",
};
const v26 = {
  version: 26,
  flatCallExample: "*14#",
  pinLength: { min: 4, max: 8 },
  duress: "reversedPin",
};

const residents = [
  {
    id: 1,
    flat: "12",
    name: "Mostafa",
    phone: null,
    blocked: false,
    credentials: [{ id: 11, type: "card", value: "66927383", paused: false }],
  },
  {
    id: 3,
    flat: "15",
    name: "Khaled",
    phone: "0101 234 5678",
    blocked: true,
    credentials: [{ id: 31, type: "pin", value: "••••71", paused: false }],
  },
];
const guestPins = [
  {
    id: 1,
    name: "Delivery",
    masked: "••••",
    oneUse: true,
    expiresAt: null,
    status: "active",
    usedAt: null,
  },
  {
    id: 2,
    name: "Plumber",
    masked: "••••",
    oneUse: true,
    expiresAt: null,
    status: "used",
    usedAt: new Date().toISOString(),
  },
];

let sent;
async function setup(rules = v25, extra = {}) {
  sent = [];
  const record = (status, body) => async (req) => {
    sent.push([
      `${req.method} ${new URL(req.url).pathname}`,
      req.method === "DELETE" || !req.headers.get("content-type")
        ? null
        : await req.json().catch(() => null),
    ]);
    return [status, body];
  };
  mockFetch({
    "GET /api/me": { name: "K" },
    "GET /api/devices/1": device({ status: "unlocked", rules }),
    "GET /api/devices/1/people": people(...residents),
    "GET /api/devices/1/guest-pins": guestPins,
    "POST /api/devices/1/people": record(201, { key: "r9", residentId: 9 }),
    "PATCH /api/devices/1/people/r1": record(200, { key: "r1", residentId: 1 }),
    "PUT /api/devices/1/people/r1/blocked": record(204),
    "DELETE /api/devices/1/people/r1": record(204),
    "POST /api/devices/1/people/r1/link": record(204),
    "POST /api/devices/1/residents/1/pins": record(201, {}),
    "POST /api/devices/1/residents/1/cards": record(201, {}),
    "POST /api/devices/1/residents/1/cards/learn": record(204),
    "POST /api/devices/1/cards/learn/cancel": record(204),
    "PATCH /api/devices/1/credentials/11": record(204),
    "POST /api/devices/1/guest-pins/1/block": record(200, {}),
    "DELETE /api/devices/1/guest-pins/1": record(204),
    "POST /api/devices/1/guest-pins": record(201, {}),
    ...extra,
  });
  renderApp("/devices/1");
  return userEvent
    .setup()
    .click(await screen.findByRole("tab", { name: "Family & users" }));
}

const resident = (name) => screen.findByRole("article", { name });

describe("Gate page", () => {
  beforeEach(() => vi.restoreAllMocks());

  test("status card, guest PINs and residents as in the design", async () => {
    await setup();
    expect(
      await screen.findByRole("button", { name: "Open Main Gate" }),
    ).toBeEnabled();
    expect(screen.getByText("Unlocked")).toBeInTheDocument();
    const active = await screen.findByRole("article", {
      name: "Guest PIN Delivery",
    });
    expect(within(active).getByText("One use, no expiry")).toBeInTheDocument();
    expect(
      within(active).getByRole("button", { name: "Block" }),
    ).toBeInTheDocument();
    const used = screen.getByRole("article", { name: "Guest PIN Plumber" });
    expect(
      within(used).getByText(/^Used at \d\d:\d\d today$/),
    ).toBeInTheDocument();
    expect(
      within(used).getByRole("button", { name: "Allow again" }),
    ).toBeInTheDocument();
    const k = await resident("Flat 15, Khaled");
    expect(within(k).getByText("Blocked")).toBeInTheDocument();
    expect(
      within(k).getByRole("button", { name: "Unblock" }),
    ).toBeInTheDocument();
    expect(
      within(await resident("Flat 12, Mostafa")).getByText(/No app, keypad only/),
    ).toBeInTheDocument();
  });

  test("resident search matches name, flat or phone", async () => {
    const user = userEvent.setup();
    await setup();
    await resident("Flat 12, Mostafa");
    await user.type(
      screen.getByRole("searchbox", { name: "Search people" }),
      "0101",
    );
    expect(
      screen.queryByRole("article", { name: "Flat 12, Mostafa" }),
    ).toBeNull();
    expect(
      screen.getByRole("article", { name: "Flat 15, Khaled" }),
    ).toBeInTheDocument();
  });

  test("add resident sends flat, name and phone; edit is prefilled", async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(
      await screen.findByRole("button", { name: "Add person" }),
    );
    let dlg = screen.getByRole("dialog", { name: "Add person" });
    await user.type(within(dlg).getByLabelText(/Flat/), "21");
    await user.type(within(dlg).getByLabelText("Full name"), "Test Person");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent).toContainEqual([
        "POST /api/devices/1/people",
        { role: "MEMBER", flat: "21", name: "Test Person" },
      ]),
    );

    await user.click(
      within(await resident("Flat 12, Mostafa")).getByRole("button", {
        name: "Edit",
      }),
    );
    dlg = screen.getByRole("dialog", { name: "Edit person" });
    expect(within(dlg).getByLabelText("Full name")).toHaveValue("Mostafa");
    expect(within(dlg).getByLabelText("Country")).toHaveDisplayValue("Egypt (+20)");
    await user.selectOptions(within(dlg).getByLabelText("Country"), "TR");
    await user.type(within(dlg).getByLabelText("Phone (optional)"), "532 123 4567");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent).toContainEqual([
        "PATCH /api/devices/1/people/r1",
        { phone: "+905321234567" },
      ]),
    );
  });

  test("a new renter with a PIN: one form, then the PIN dialog; the matching account can be merged", async () => {
    const user = userEvent.setup();
    const shared = { role: "OWNER", gateId: 3, rules: v25 };
    const list = people(
      { ...residents[0], maybe: { key: "m7", name: "Mostafa Ali", email: "m@test.local" } },
      { id: 4, flat: "9", name: "Rana", email: "r@test.local", app: true, endsAt: "2099-06-30T12:00:00Z" },
    );
    await setup(v25, {
      "GET /api/devices/1": device(shared),
      "GET /api/devices/1/people": list,
    });
    const rana = await resident("Flat 9, Rana");
    expect(within(rana).getByText("Renter until 30 Jun")).toBeInTheDocument();
    const m = await resident("Flat 12, Mostafa");
    await user.click(within(m).getByRole("button", { name: "Merge" }));
    let ask = await screen.findByRole("dialog", { name: "Are you sure?" });
    await user.click(within(ask).getByRole("button", { name: "Merge" }));
    await waitFor(() =>
      expect(sent).toContainEqual(["POST /api/devices/1/people/r1/link", { with: "m7" }]),
    );
    await user.click(within(m).getByRole("button", { name: "Block" }));
    await waitFor(() =>
      expect(sent).toContainEqual(["PUT /api/devices/1/people/r1/blocked", { blocked: true }]),
    );
    await user.click(within(m).getByRole("button", { name: "Delete" }));
    ask = await screen.findByRole("dialog", { name: "Are you sure?" });
    await user.click(within(ask).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(sent.map((x) => x[0])).toContain("DELETE /api/devices/1/people/r1"),
    );

    await user.click(screen.getByRole("button", { name: "Add person" }));
    const dlg = screen.getByRole("dialog", { name: "Add person" });
    await user.selectOptions(within(dlg).getByLabelText("Role"), "Guard");
    expect(within(dlg).getByLabelText(/^Email/)).toBeRequired();
    expect(within(dlg).getByLabelText(/^Flat/)).not.toBeRequired();
    await user.selectOptions(within(dlg).getByLabelText("Role"), "Renter");
    await user.type(within(dlg).getByLabelText("Full name"), "Omar");
    await user.type(within(dlg).getByLabelText(/^Flat/), "21");
    await user.type(within(dlg).getByLabelText(/^Rent ends on/), "2099-01-01");
    await user.type(within(dlg).getByLabelText(/^Email/), "omar@test.local");
    await user.click(within(dlg).getByRole("button", { name: "+ PIN" }));
    expect(
      await screen.findByRole("dialog", { name: "New PIN for Omar" }),
    ).toBeInTheDocument();
    expect(sent.find((x) => x[0] === "POST /api/devices/1/people")[1]).toEqual({
      role: "MEMBER",
      name: "Omar",
      email: "omar@test.local",
      flat: "21",
      endsAt: new Date("2099-01-01T23:59:59").toISOString(),
    });
  });

  test("v25: PIN with duress checkbox", async () => {
    const user = userEvent.setup();
    await setup(v25);
    await user.click(
      within(await resident("Flat 12, Mostafa")).getByRole("button", {
        name: "+ PIN",
      }),
    );
    const dlg = screen.getByRole("dialog", { name: "New PIN for Mostafa" });
    await user.click(within(dlg).getByRole("button", { name: "Generate" }));
    expect(within(dlg).getByLabelText("PIN (digits only)").value).toMatch(
      /^\d{6}$/,
    );
    await user.clear(within(dlg).getByLabelText("PIN (digits only)"));
    await user.type(within(dlg).getByLabelText("PIN (digits only)"), "44a55");
    await user.click(within(dlg).getByRole("checkbox", { name: /Duress PIN/ }));
    await user.click(within(dlg).getByRole("button", { name: "Save PIN" }));
    await waitFor(() =>
      expect(sent).toContainEqual([
        "POST /api/devices/1/residents/1/pins",
        { pin: "4455", duress: true },
      ]),
    );
  });

  test("v26: no duress checkbox, explains the reversed PIN instead", async () => {
    const user = userEvent.setup();
    await setup(v26);
    await user.click(
      within(await resident("Flat 12, Mostafa")).getByRole("button", {
        name: "+ PIN",
      }),
    );
    const dlg = screen.getByRole("dialog", { name: "New PIN for Mostafa" });
    expect(within(dlg).queryByRole("checkbox")).toBeNull();
    expect(
      within(dlg).getByText(/type this PIN backwards/),
    ).toBeInTheDocument();
  });

  test("card: the keypad enrols it; progress comes from live updates", async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(
      within(await resident("Flat 12, Mostafa")).getByRole("button", {
        name: "+ Card",
      }),
    );
    const dlg = screen.getByRole("dialog", { name: "Add card for Mostafa" });
    await user.click(within(dlg).getByRole("button", { name: "Start (30 s)" }));
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain(
        "POST /api/devices/1/residents/1/cards/learn",
      ),
    );
    const live = (enroll) =>
      act(() =>
        emitServer("device:state", {
          id: 1,
          status: "closed",
          online: true,
          enroll,
        }),
      );
    live({ active: true, residentId: 1, left: 24, last: null });
    expect(
      await within(dlg).findByRole("button", {
        name: "Waiting for card… 24 s",
      }),
    ).toBeDisabled();
    live({ active: false, residentId: 1, left: 0, last: "3245383709" });
    expect(
      await within(dlg).findByText("Card added: 3245383709"),
    ).toBeInTheDocument();
    expect(within(dlg).queryByRole("textbox")).toBeNull();
    expect(within(dlg).queryByRole("button", { name: "Save card" })).toBeNull();
    await user.click(within(dlg).getByRole("button", { name: "Done" }));
    expect(
      screen.queryByRole("dialog", { name: "Add card for Mostafa" }),
    ).toBeNull();
    expect(sent.map((s) => s[0])).not.toContain(
      "POST /api/devices/1/residents/1/cards",
    );
  });

  test("card: closing while the keypad waits cancels the enrolment; typed number is saved", async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(
      within(await resident("Flat 12, Mostafa")).getByRole("button", {
        name: "+ Card",
      }),
    );
    let dlg = screen.getByRole("dialog", { name: "Add card for Mostafa" });
    await user.click(within(dlg).getByRole("button", { name: "Start (30 s)" }));
    await within(dlg).findByRole("button", { name: /Waiting for card/ });
    await user.click(within(dlg).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain(
        "POST /api/devices/1/cards/learn/cancel",
      ),
    );

    await user.click(
      within(await resident("Flat 12, Mostafa")).getByRole("button", {
        name: "+ Card",
      }),
    );
    dlg = screen.getByRole("dialog", { name: "Add card for Mostafa" });
    await user.type(
      within(dlg).getByRole("textbox", { name: /Or type the card number/ }),
      "3245383709",
    );
    await user.click(within(dlg).getByRole("button", { name: "Save card" }));
    await waitFor(() =>
      expect(sent).toContainEqual([
        "POST /api/devices/1/residents/1/cards",
        { card: "3245383709" },
      ]),
    );
  });

  test("pause a card; block a guest PIN; delete needs confirmation", async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(
      within(await resident("Flat 12, Mostafa")).getByRole("button", {
        name: "Pause Card 66927383",
      }),
    );
    await waitFor(() =>
      expect(sent).toContainEqual([
        "PATCH /api/devices/1/credentials/11",
        { paused: true },
      ]),
    );

    const g = screen.getByRole("article", { name: "Guest PIN Delivery" });
    await user.click(within(g).getByRole("button", { name: "Block" }));
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain(
        "POST /api/devices/1/guest-pins/1/block",
      ),
    );

    await user.click(within(g).getByRole("button", { name: "Delete" }));
    let ask = await screen.findByRole("dialog", { name: "Are you sure?" });
    expect(
      within(ask).getByText(/Delete guest PIN "Delivery"/),
    ).toBeInTheDocument();
    await user.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(sent.map((s) => s[0])).not.toContain(
      "DELETE /api/devices/1/guest-pins/1",
    );
    await user.click(within(g).getByRole("button", { name: "Delete" }));
    ask = await screen.findByRole("dialog", { name: "Are you sure?" });
    await user.click(within(ask).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain(
        "DELETE /api/devices/1/guest-pins/1",
      ),
    );
  });

  test("v26 tamper latch: banner until Keypad checked; default installer code warning", async () => {
    const user = userEvent.setup();
    await setup(v26, {
      "GET /api/devices/1": device({
        status: "closed",
        rules: v26,
        tamper: { active: true, since: new Date().toISOString() },
        installerDefault: true,
      }),
      "POST /api/devices/1/tamper-ok": async (req) => {
        sent.push([`${req.method} ${new URL(req.url).pathname}`, null]);
        return [204];
      },
    });
    expect(await screen.findByText("Keypad tampered")).toBeInTheDocument();
    expect(screen.getByText(/installer code is still the factory default/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keypad checked" }));
    const ask = await screen.findByRole("dialog", { name: "Are you sure?" });
    await user.click(within(ask).getByRole("button", { name: "Keypad checked" }));
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain("POST /api/devices/1/tamper-ok"),
    );
  });

  test("new guest PIN sends name, PIN and a future expiry", async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(await screen.findByRole("button", { name: "+ New PIN" }));
    const dlg = screen.getByRole("dialog", { name: "New guest PIN" });
    await user.type(within(dlg).getByLabelText("Name"), "Courier");
    await user.click(within(dlg).getByRole("button", { name: "Save PIN" }));
    await waitFor(() =>
      expect(
        sent.find((s) => s[0] === "POST /api/devices/1/guest-pins"),
      ).toBeTruthy(),
    );
    const body = sent.find((s) => s[0] === "POST /api/devices/1/guest-pins")[1];
    expect(body.name).toBe("Courier");
    expect(body.pin).toMatch(/^\d{6}$/);
    expect(new Date(body.expiresAt) > new Date()).toBe(true);
  });
});

test("generatePin respects limits and avoids palindromes under reversed-PIN duress", () => {
  expect(generatePin({ pinLength: { min: 4, max: 5 } })).toMatch(/^\d{5}$/);
  expect(generatePin({ pinLength: { min: 8, max: 10 } })).toMatch(/^\d{8}$/);
  for (let i = 0; i < 200; i++) {
    const p = generatePin({ ...v26, pinLength: { min: 4, max: 4 } });
    expect([...p].reverse().join("")).not.toBe(p);
  }
});
