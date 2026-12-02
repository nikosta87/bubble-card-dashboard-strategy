import type { HassArea, HassDevice, HassEntity, HomeAssistant, StrategyConfig } from "../types";
import { entityBelongsToArea, getDomain, getFriendlyName, getVisibleAreaEntities } from "./entities";

export function getRoomLightChoices(
  area: HassArea, entities: HassEntity[], devices: HassDevice[],
  hass: HomeAssistant, options: StrategyConfig,
): HassEntity[] {
  const membersById = new Map(entities.map(entity => [entity.entity_id, entity]));
  const disabledDevices = new Set(devices.filter(device => device.disabled_by).map(device => device.id));
  const ignored = new Set(options.ignored_entities ?? []);
  const groupMembers = (id: string) => hass.states[id]?.attributes.entity_id;
  const isLocal = (id: string, ancestors: Set<string>): boolean => {
    const member = membersById.get(id);
    if (!member || getDomain(id) !== "light" || member.disabled_by || ignored.has(id) ||
        (member.device_id && disabledDevices.has(member.device_id)) ||
        !entityBelongsToArea(member, area.area_id, devices) || ancestors.has(id) || !hass.states[id]) return false;
    const children = groupMembers(id);
    // Hidden members of a local light group are valid: Home Assistant can hide
    // individual bulbs specifically to show only their group in dashboards.
    return !Array.isArray(children) || (children.length > 0 && children.every(child =>
      typeof child === "string" && isLocal(child, new Set([...ancestors, id])),
    ));
  };
  return getVisibleAreaEntities(area.area_id, entities, devices, hass, options)
    .filter(entity => isLocal(entity.entity_id, new Set()))
    .sort((a, b) => Number(Array.isArray(groupMembers(b.entity_id))) - Number(Array.isArray(groupMembers(a.entity_id))) ||
      getFriendlyName(a, hass).localeCompare(getFriendlyName(b, hass)) || a.entity_id.localeCompare(b.entity_id));
}

export function resolveRoomLight(area: HassArea, choices: HassEntity[], options: StrategyConfig): HassEntity | undefined {
  const configured = options.room_primary_lights?.[area.area_id];
  if (configured === null) return undefined;
  return choices.find(entity => entity.entity_id === configured) ?? choices[0];
}
