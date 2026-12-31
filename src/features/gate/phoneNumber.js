import countries from "../../countries.json";

export const COUNTRIES = countries.map(([iso, dial, digits, example, EN, AR, TR]) => ({
  iso,
  dial,
  digits,
  example,
  names: { EN, AR, TR },
}));
// Numbers saved without a country code are Egyptian; the server reads them the same way.
const HOME = COUNTRIES.find((c) => c.iso === "EG");

export const digitsOf = (text) =>
  text.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) & 15).replace(/\D/g, "");

// "+201012345678" → Egypt and "1012345678".
export function splitPhone(phone) {
  const digits = digitsOf(phone ?? "");
  if (!/^\s*(\+|00)/.test(phone ?? "")) return { country: HOME, digits };
  const all = digits.replace(/^00/, "");
  const country = [3, 2, 1]
    .map((n) => COUNTRIES.find((c) => c.dial === all.slice(0, n)))
    .find(Boolean);
  return country
    ? { country, digits: all.slice(country.dial.length) }
    : { country: HOME, digits: all };
}
// What was typed or pasted, as the country writes it: without the 0 in front (010… is +20 10…)
// and never longer than its numbers. A few countries do keep the 0; their example shows it.
export function typedPhone(text, chosen) {
  const { country, digits } = /^\s*(\+|00)\d/.test(text)
    ? splitPhone(text)
    : { country: chosen, digits: digitsOf(text) };
  const national = country.example[0] === "0" ? digits : digits.replace(/^0+/, "");
  return { country, digits: national.slice(0, maxDigits(country)) };
}
const lengths = (country) => country.digits.split("-").map(Number);
export const maxDigits = (country) => lengths(country).at(-1);
export function phoneFits(phone) {
  const { country, digits } = splitPhone(phone);
  return !digits || (digits.length >= lengths(country)[0] && digits.length <= maxDigits(country));
}
export const joinPhone = ({ country, digits }) => (digits ? `+${country.dial}${digits}` : "");
