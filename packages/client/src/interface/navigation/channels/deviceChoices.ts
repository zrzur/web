/** One device in a list to pick from; `detail` names what "default" is now */
export type DeviceChoice = { id: string; label: string; detail?: string };

/**
 * A device name as people say it: without the USB ids Windows adds
 * ("Microphone (PD100X) (352f:010c)" → "Microphone (PD100X)") and, for the
 * system's default entry, without its "Default - " / "Standard - " prefix
 */
export function cleanDeviceName(label: string, isDefault = false): string {
  let name = label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").trim();
  if (isDefault) {
    const dash = name.indexOf(" - ");
    if (dash > 0 && dash < 24) name = name.slice(dash + 3).trim();
  }
  return name;
}

/**
 * The devices of one kind as a list to pick from: "default" first (with
 * the device it stands for, if known), then the others. Zrzur's own
 * virtual microphone is not a choice.
 *
 * @param hiddenName name (after the last ":") of the devices to leave out
 */
export function audioDeviceChoices(
  devices: Pick<MediaDeviceInfo, "deviceId" | "label">[],
  defaultLabel: string,
  hiddenName?: string,
): DeviceChoice[] {
  const list = devices.filter(
    (device) => !hiddenName || device.label.split(":").pop() !== hiddenName,
  );
  const fallback = list.find((device) => device.deviceId === "default");
  const current = fallback?.label ? cleanDeviceName(fallback.label, true) : "";
  const choices: DeviceChoice[] = [
    current
      ? { id: "default", label: defaultLabel, detail: current }
      : { id: "default", label: defaultLabel },
  ];
  // Windows also lists a "communications" device: one more name for a
  // device already in the list, which only made the menu longer
  for (const device of list)
    // (before access is allowed some browsers list devices with no id at
    // all: an empty row nobody can pick)
    if (
      device.deviceId &&
      device.deviceId !== "default" &&
      device.deviceId !== "communications"
    )
      choices.push({
        id: device.deviceId,
        label: device.label ? cleanDeviceName(device.label) : device.deviceId,
      });
  return choices;
}

/**
 * Browsers hide device names until access was allowed once: then the
 * choices carry their ids as names
 */
export function namesHidden(choices: DeviceChoice[]): boolean {
  return choices.length > 1 && choices.every((c, i) => !i || c.label === c.id);
}

/** Whether this browser can send sound to a chosen speaker (not Firefox, Safari) */
export function canChooseSpeaker(
  proto: object | undefined = typeof HTMLMediaElement === "undefined"
    ? undefined
    : HTMLMediaElement.prototype,
): boolean {
  return !!proto && "setSinkId" in proto;
}

/** A label with its shortcut in brackets, if it has keys */
export function withShortcut(label: string, keys?: string): string {
  return keys ? `${label} (${keys})` : label;
}
