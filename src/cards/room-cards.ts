import { bubbleRoomAmbientStyles } from "../design";
import type { HassArea, HassDevice, HassEntity, HomeAssistant, LovelaceCard, StrategyConfig } from "../types";
import { getDomain, getRoomHash, getVisibleAreaEntities } from "../utils/entities";
import { getRoomLightChoices, resolveRoomLight } from "../utils/room-lights";

export function buildSmartRoomCards(
  areas: HassArea[], entities: HassEntity[], devices: HassDevice[], hass: HomeAssistant, options: StrategyConfig,
): LovelaceCard[] {
  return areas.map((area) => smartRoomCard(area, entities, devices, hass, options));
}

function smartRoomCard(
  area: HassArea, entities: HassEntity[], devices: HassDevice[], hass: HomeAssistant, options: StrategyConfig,
): LovelaceCard {
  const areaEntities = getVisibleAreaEntities(area.area_id, entities, devices, hass, options);
  const lightIds = areaEntities.filter((entity) => getDomain(entity.entity_id) === "light").map((entity) => entity.entity_id);
  const light = resolveRoomLight(area, getRoomLightChoices(area, entities, devices, hass, options), options);
  const statusEntities = findRoomStatusEntities(areaEntities, hass, light);
  const ambient = options.ambient_room_colors ?? true;
  const intensity = options.visual_intensity ?? "balanced";

  // The card opens the room. One reserved shortcut controls a light directly.
  return {
    type: "custom:bubble-card",
    card_type: "button",
    button_type: "name",
    name: area.name,
    icon: area.icon || "mdi:home-outline",
    ...(ambient && lightIds.length ? { styles: bubbleRoomAmbientStyles(lightIds, intensity) } : {}),
    card_layout: "large",
    rows: 2,
    show_name: true,
    show_state: false,
    button_action: { tap_action: { action: "navigate", navigation_path: getRoomHash(area) } },
    ...(statusEntities.length ? {
      sub_button: {
        main: [],
        bottom: [{ buttons_layout: "inline", justify_content: "start", group: statusEntities.map(roomStatusSubButton) }],
      },
    } : {}),
  };
}

function findRoomStatusEntities(entities: HassEntity[], hass: HomeAssistant, light?: HassEntity): HassEntity[] {
  const findByDeviceClass = (domain: string, deviceClasses: string[]) => entities.find((entity) => {
    const state = hass.states[entity.entity_id];
    return getDomain(entity.entity_id) === domain && deviceClasses.includes(String(state?.attributes.device_class || ""));
  });
  const temperature = findByDeviceClass("sensor", ["temperature"]);
  const contact = findByDeviceClass("binary_sensor", ["door", "window", "opening"]);
  const presence = findByDeviceClass("binary_sensor", ["occupancy", "presence", "motion"]);
  return [light, temperature, contact ?? presence].filter((entity): entity is HassEntity => Boolean(entity));
}

function roomStatusSubButton(entity: HassEntity): LovelaceCard {
  const domain = getDomain(entity.entity_id);
  return {
    entity: entity.entity_id,
    show_state: true,
    show_name: false,
    show_background: true,
    state_background: domain !== "sensor",
    light_background: domain === "light",
    fill_width: false,
    ...(domain === "light" ? { icon: "mdi:lightbulb", hold_action: { action: "more-info" } } : {}),
    tap_action: { action: domain === "light" ? "toggle" : "more-info" },
  };
}
