export const scopeOf = (device, perm) =>
  device.can
    ? (device.can[perm] ?? "none")
    : device.role === "MEMBER"
      ? "none"
      : "all";
export const canDo = (device, ...perms) =>
  perms.some((p) => scopeOf(device, p) !== "none");
