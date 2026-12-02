import { getDomain } from "./entities";

const CONTACT_DEVICE_CLASSES = new Set(["door", "window", "opening", "garage_door"]);

export function isRoomContact(entityId: string, deviceClass: string): boolean {
  return getDomain(entityId) === "binary_sensor" && CONTACT_DEVICE_CLASSES.has(deviceClass);
}
