export const scopeOf = (device, perm) =>
  device.can
    ? (device.can[perm] ?? "none")
    : device.role === "MEMBER"
      ? "none"
      : "all";
export const canDo = (device, ...perms) =>
  perms.some((p) => scopeOf(device, p) !== "none");

export const installerHere = (device) =>
  !!device.rules?.features?.installerSettings &&
  (device.role === "INSTALLER" || !!device.adminView || !!device.admin);

export const isManager = (device) =>
  !!device.adminView ||
  !!device.admin ||
  device.role === "INSTALLER" ||
  (device.role === "OWNER" && !device.flat);
