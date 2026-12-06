/** One device in a list to pick from */
export type DeviceChoice = { id: string; label: string };

/**
 * The devices of one kind as a list to pick from: "default" first (named
 * after what the system calls it, if known), then the others. Zrzur's own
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
  const choices: DeviceChoice[] = [
    { id: "default", label: fallback?.label || defaultLabel },
  ];
  for (const device of list)
    if (device.deviceId !== "default")
      choices.push({
        id: device.deviceId,
        label: device.label || device.deviceId,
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
