import { test, expect } from "vitest";
import ar from "./ar";
import { translate } from ".";

const sources = import.meta.glob(
  ["/src/**/*.{js,jsx}", "!/src/**/*.test.{js,jsx}", "!/src/test/**"],
  { query: "?raw", import: "default", eager: true },
);

test("every t() phrase has an Arabic translation", () => {
  const missing = new Set();
  let found = 0;
  for (const [file, code] of Object.entries(sources)) {
    for (const m of code.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
      const key = m[2].replace(/\\(['"])/g, "$1");
      found++;
      if (!(key in ar)) missing.add(`${file}: ${key}`);
    }
  }
  expect(found).toBeGreaterThan(150);
  expect([...missing]).toEqual([]);
});

test("placeholders survive translation", () => {
  expect(translate("AR", "Open {name}", { name: "Main Gate" })).toBe(
    "فتح Main Gate",
  );
  expect(translate("EN", "{on} online, {off} offline", { on: 3, off: 1 })).toBe(
    "3 online, 1 offline",
  );
  expect(translate("AR", "not in dictionary")).toBe("not in dictionary");
  for (const [en, arText] of Object.entries(ar)) {
    const ph = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    expect(ph(arText), en).toBe(ph(en));
  }
});
