import { describe, test, expect, vi } from "vitest";
import { screen, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device, people } from "../../test/utils";

vi.mock("socket.io-client", async () => ({
  io: (await import("../../test/socketMock")).ioMock,
}));

const rules = {
  version: 30,
  flatCallExample: "*14#",
  pinLength: { min: 4, max: 12 },
  duress: "reversedPin",
  features: { guestDates: true, logPages: true, codeLabels: true },
};
const setup = (tab, routes, over) => {
  mockFetch({
    "GET /api/me": { name: "K" },
    "GET /api/devices/1": device({ firmware: "30.14", rules, ...over }),
    "GET /api/devices/1/people": people(
        {
          id: 1,
          flat: "7",
          name: "Ann",
          blocked: false,
          credentials: [
            { id: 11, type: "card", value: "1234", label: "Blue card" },
          ],
        },
    ),
    "GET /api/devices/1/guest-pins": [
      {
        id: 3,
        name: "Cleaner",
        masked: "•••3",
        oneUse: false,
        startsAt: "2030-01-01T10:00:00Z",
        expiresAt: "2030-02-01T10:00:00Z",
        status: "scheduled",
      },
      {
        id: 5,
        name: "Old",
        masked: "•••8",
        oneUse: false,
        startsAt: null,
        expiresAt: null,
        status: "active",
      },
    ],
    ...routes,
  });
  renderApp("/devices/1");
  const user = userEvent.setup();
  return screen
    .findByRole("tab", { name: tab })
    .then((t) => user.click(t))
    .then(() => user);
};
const row = (id, over) => ({
  id,
  time: "2026-12-22T10:00:00Z",
  source: "r",
  result: 4,
  who: `Person ${id}`,
  value: null,
  acked: null,
  system: false,
  ...over,
});

describe("guest PINs, labels and activity (v30.14)", () => {
  test("a guest PIN can start on a date and work many times, but then needs an end", async () => {
    let sent;
    const user = await setup("Family & users", {
      "POST /api/devices/1/guest-pins": async (req) => {
        sent = await req.json();
        return [201, { id: 4, name: sent.name, pin: sent.pin, ...sent }];
      },
    });
    const card = await screen.findByRole("article", {
      name: "Guest PIN Cleaner",
    });
    expect(
      within(card).getByText(/^Works many times · from .* · until /),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Works many times · no expiry"),
    ).toBeInTheDocument();
    expect(within(card).getByText("Not started")).toBeInTheDocument();
    expect(
      within(card).getByRole("button", { name: "Block" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Card 1234 · Blue card")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "+ New PIN" }));
    const dlg = await screen.findByRole("dialog", { name: "New guest PIN" });
    await user.type(within(dlg).getByLabelText("Name"), "Nurse");
    await user.click(within(dlg).getByLabelText("Works once only"));
    expect(within(dlg).getByLabelText(/^Expires/)).toBeRequired();
    fireEvent.change(within(dlg).getByLabelText(/^Starts/), {
      target: { value: "2030-03-01T08:00" },
    });
    fireEvent.change(within(dlg).getByLabelText(/^Expires/), {
      target: { value: "2030-04-01T08:00" },
    });
    await user.click(within(dlg).getByRole("button", { name: "Save PIN" }));
    await waitFor(() => expect(sent).toBeDefined());
    expect(sent).toMatchObject({
      name: "Nurse",
      oneUse: false,
      startsAt: new Date("2030-03-01T08:00").toISOString(),
      expiresAt: new Date("2030-04-01T08:00").toISOString(),
    });
  });

  test("a card is saved with its label", async () => {
    let sent;
    const user = await setup("Family & users", {
      "POST /api/devices/1/residents/1/cards": async (req) => {
        sent = await req.json();
        return [201, {}];
      },
    });
    await user.click(await screen.findByRole("button", { name: "+ Card" }));
    const dlg = await screen.findByRole("dialog", { name: "Add card for Ann" });
    await user.type(within(dlg).getByLabelText(/^Label/), "Car");
    await user.type(
      within(dlg).getByLabelText(/^Or type the card number/),
      "998877",
    );
    await user.click(within(dlg).getByRole("button", { name: "Save card" }));
    await waitFor(() => expect(sent).toEqual({ card: "998877", label: "Car" }));
  });

  test("activity: older pages stay in order when new entries arrive, filters start again, alarms can be handled", async () => {
    let top = [row(50), row(49)];
    const asked = [];
    const acks = [];
    const user = await setup("History", {
      "GET /api/devices/1/log/page": (req) => {
        const q = new URL(req.url).searchParams;
        asked.push(q.toString());
        if (q.get("g") === "s")
          return [
            200,
            {
              entries: [
                row(20, {
                  who: "Restarted",
                  result: 5,
                  source: "e",
                  acked: acks.length > 0,
                }),
              ],
              next: null,
              alarms: { waiting: 2, system: 1 },
            },
          ];
        if (q.get("before"))
          return [200, { entries: [row(48), row(47)], next: null }];
        return [
          200,
          {
            entries: top,
            next: top.at(-1).id,
            alarms: { waiting: 2, system: 1 },
          },
        ];
      },
      "POST /api/devices/1/log/20/ack": () => {
        acks.push(20);
        return [204];
      },
    });
    expect(
      await screen.findByText("Alarms waiting: 2 · system problems: 1"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText(/Person 47/);
    top = [row(51), row(50)];
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await screen.findByText(/Person 51/);
    expect(
      screen
        .getAllByText(/Person \d+/)
        .map((e) => e.textContent.match(/\d+/)[0]),
    ).toEqual(["51", "50", "49", "48", "47"]);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "System" }));
    expect(await screen.findByText("Restarted")).toBeInTheDocument();
    expect(screen.queryByText(/Person 51/)).toBeNull();
    expect(asked).toContain("g=s");
    await user.click(screen.getByRole("button", { name: "Acknowledge" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Acknowledge" })).toBeNull(),
    );
    expect(acks).toEqual([20]);
  });
});
