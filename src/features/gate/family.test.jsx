import { beforeEach, describe, expect, test, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { device, mockFetch, people, renderApp } from "../../test/utils";

vi.mock("socket.io-client", async () => ({
  io: (await import("../../test/socketMock")).ioMock,
}));

const me = { name: "K", email: "k@test.local" };
const rules = { pinLength: { min: 4, max: 8 }, features: {} };
const limits = { familyMax: 5, guestMax: 5, guestHours: 168, codeMax: 5 };
const khaled = {
  id: 1,
  key: "m1",
  memberId: 1,
  name: "Khaled",
  flat: "15",
  app: true,
  email: "kh@test.local",
};
const omar = { id: 2, name: "Omar", flat: "15", family: true, familyOf: "m1" };
const gate = (over) =>
  device({ role: "OWNER", gateId: 3, rules, limits, ...over });
const body = (sent) => async (req) => {
  sent.push(await req.json().catch(() => null));
};
const openPeople = async (user) => {
  renderApp("/devices/1");
  await user.click(await screen.findByRole("tab", { name: "Family & users" }));
};

describe("flat owners and family", () => {
  beforeEach(() => localStorage.clear());

  test("a taken flat asks, adds the person as family, and shows the one-time password once", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": gate(),
      "GET /api/devices/1/people": people(khaled),
      "POST /api/devices/1/people": async (req) => {
        const b = await req.json();
        posted.push(b);
        return b.familyOf
          ? [201, { key: "m2", residentId: 2, password: "K7RM-4XQP" }]
          : [
              409,
              {
                error: {
                  message: "This flat already has an owner",
                  details: { owner: { key: "m1", name: "Khaled", flat: "15" } },
                },
              },
            ];
      },
    });
    await openPeople(user);
    await user.click(await screen.findByRole("button", { name: "Add person" }));
    let dlg = screen.getByRole("dialog", { name: "Add person" });
    await user.type(within(dlg).getByLabelText("Flat"), "15");
    await user.type(within(dlg).getByLabelText("Full name"), "Omar");
    await user.type(within(dlg).getByLabelText(/^Email/), "o@test.local");
    await user.click(within(dlg).getByRole("button", { name: "+ PIN" }));
    dlg = await screen.findByRole("dialog", {
      name: "Flat 15 already has an owner",
    });
    await user.click(
      within(dlg).getByRole("button", { name: "Change the flat number" }),
    );
    dlg = await screen.findByRole("dialog", { name: "Add person" });
    expect(within(dlg).getByLabelText("Full name")).toHaveValue("Omar");
    await user.click(within(dlg).getByRole("button", { name: "+ PIN" }));
    await user.click(
      await screen.findByRole("button", { name: "Add as Khaled's family" }),
    );
    dlg = await screen.findByRole("dialog", { name: "Omar is added" });
    expect(within(dlg).getByText("K7RM-4XQP")).toBeInTheDocument();
    expect(posted.at(-1)).toEqual({
      role: "MEMBER",
      name: "Omar",
      email: "o@test.local",
      familyOf: "m1",
    });
    await user.click(within(dlg).getByRole("button", { name: "Done" }));
    expect(
      await screen.findByRole("dialog", { name: "New PIN for Omar" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("K7RM-4XQP")).toBeNull();
  });

  test("family sits under its owner; deleting the owner asks about the family", async () => {
    const user = userEvent.setup();
    const calls = mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": gate(),
      "GET /api/devices/1/people": people(khaled, omar),
      "DELETE /api/devices/1/people/m1": () => [204],
    });
    await openPeople(user);
    const owner = await screen.findByRole("article", {
      name: "Flat 15, Khaled",
    });
    const kid = within(owner).getByRole("article", { name: "Flat 15, Omar" });
    expect(within(kid).getByText("Family")).toBeInTheDocument();
    expect(within(kid).queryByRole("button", { name: /family/i })).toBeNull();
    expect(within(owner).getByText("1 of 5")).toBeInTheDocument();
    await user.click(
      within(owner).getAllByRole("button", { name: "Delete" }).at(0),
    );
    const dlg = await screen.findByRole("dialog", { name: "Delete Khaled?" });
    expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);
    await user.click(
      within(dlg).getByRole("button", { name: "Keep the family" }),
    );
    await waitFor(() =>
      expect(calls).toContain("DELETE /api/devices/1/people/m1"),
    );
    const last = fetch.mock.calls
      .map(([r]) => r)
      .find((r) => r.method === "DELETE");
    expect(new URL(last.url).search).toBe("?family=keep");
  });

  test("a flat owner adds family to their own flat, email optional", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": gate({
        role: "MEMBER",
        flat: "15",
        can: { openGate: "all", addFamily: "own", credentials: "own" },
      }),
      "GET /api/devices/1/people": people({ ...khaled, you: true }, omar),
      "POST /api/devices/1/people": async (req) => {
        await body(posted)(req);
        return [201, { key: "r3", residentId: 3 }];
      },
    });
    await openPeople(user);
    await user.click(
      await screen.findByRole("button", { name: "Add family of Khaled" }),
    );
    expect(screen.queryByRole("button", { name: "Add person" })).toBeNull();
    const dlg = screen.getByRole("dialog", { name: "Add family" });
    expect(within(dlg).getByText("Flat 15, Khaled's family")).toBeVisible();
    await user.type(within(dlg).getByLabelText("Full name"), "Sara");
    expect(within(dlg).getByLabelText(/^Email/)).not.toBeRequired();
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(posted).toEqual([
        { role: "MEMBER", name: "Sara", familyOf: "m1" },
      ]),
    );
  });

  test("a flat with two old residents asks who owns it", async () => {
    const user = userEvent.setup();
    const calls = mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": gate(),
      "GET /api/devices/1/people": people(khaled, {
        ...omar,
        family: false,
        familyOf: null,
      }),
      "POST /api/devices/1/people/r2/owner": () => [204],
    });
    await openPeople(user);
    expect(await screen.findByText("Who owns flat 15?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Omar" }));
    await waitFor(() =>
      expect(calls).toContain("POST /api/devices/1/people/r2/owner"),
    );
  });

  test("rules: switches save at once, numbers wait for Save", async () => {
    const user = userEvent.setup();
    const sent = [];
    let now = {
      familyGuests: false,
      familyLog: true,
      guestsAllowed: true,
      ...limits,
    };
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices": [gate()],
      "GET /api/devices/1": gate(),
      "GET /api/devices/1/family-rules": () => [200, now],
      "PATCH /api/devices/1/family-rules": async (req) => {
        const b = await req.json();
        sent.push(b);
        now = { ...now, ...b };
        return [200, now];
      },
    });
    renderApp("/settings/gate/1/family");
    await user.click(
      await screen.findByRole("checkbox", { name: "Can invite guests" }),
    );
    await waitFor(() => expect(sent).toEqual([{ familyGuests: true }]));
    const max = screen.getByLabelText("Most family members per flat");
    await user.clear(max);
    await user.type(max, "8");
    expect(sent).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent.at(-1)).toEqual({ familyMax: 8 }));
    await user.selectOptions(
      screen.getByLabelText("Longest guest PIN"),
      "1 day",
    );
    await waitFor(() => expect(sent.at(-1)).toEqual({ guestHours: 24 }));
  });

  test("a one-time password only opens the page to choose a new one", async () => {
    const user = userEvent.setup();
    const token = (p) => `h.${btoa(JSON.stringify(p))}.s`;
    const sent = [];
    const calls = mockFetch({
      "POST /api/auth/refresh": () => [
        200,
        { accessToken: token(sent.length ? { sub: "1" } : { chg: true }) },
      ],
      "GET /api/me": me,
      "GET /api/devices": [],
      "GET /api/locations": [],
      "PATCH /api/me/password": async (req) => {
        sent.push(await req.json());
        return [204];
      },
    });
    renderApp("/", { signedIn: false });
    await user.type(await screen.findByLabelText("New password"), "my-pass-12");
    await user.type(screen.getByLabelText("Repeat password"), "my-pass-1x");
    const go = screen.getByRole("button", { name: "Save and continue" });
    await user.click(go);
    expect(
      screen.getByText("The passwords are not the same"),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    expect(calls).not.toContain("GET /api/devices");
    await user.type(screen.getByLabelText("Repeat password"), "{Backspace}2");
    await user.click(go);
    expect(
      await screen.findByRole("heading", { name: "My devices" }),
    ).toBeInTheDocument();
    expect(sent).toEqual([{ newPassword: "my-pass-12" }]);
  });
});
