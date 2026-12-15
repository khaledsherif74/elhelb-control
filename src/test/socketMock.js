import { vi } from "vitest";

export const handlers = {};
export const emitServer = (ev, data) => handlers[ev]?.(data);
export const ioMock = vi.fn(() => ({
  on: (ev, fn) => {
    handlers[ev] = fn;
  },
  io: { on: () => {} },
  connect: () => {},
  disconnect: () => {},
}));
