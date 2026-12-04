import { bubbleRoomAmbientStyles } from "../design";
import { createTranslator } from "../i18n";
import type { HassArea, HassDevice, HassEntity, HomeAssistant, LovelaceCard, StrategyConfig } from "../types";
import { getDomain, getRoomHash, getVisibleAreaEntities } from "../utils/entities";
import { getRoomLightChoices, resolveRoomLight } from "../utils/room-lights";
import { isRoomContact } from "../utils/room-status";

export function buildSmartRoomCards(
  areas: HassArea[], entities: HassEntity[], devices: HassDevice[], hass: HomeAssistant, options: StrategyConfig,
): { cards: LovelaceCard[]; representedContacts: ReadonlySet<string> } {
  const representedContacts = new Set<string>();
  const cards = areas.map((area) => {
    const areaEntities = getVisibleAreaEntities(area.area_id, entities, devices, hass, options);
    const contacts = options.show_security_summary === false ? [] : areaEntities.filter(entity => isRoomContact(
      entity.entity_id, String(hass.states[entity.entity_id]?.attributes.device_class ?? ""),
    )).map(entity => entity.entity_id);
    for (const contact of contacts) representedContacts.add(contact);
    return smartRoomCard(area, areaEntities, contacts, entities, devices, hass, options);
  });
  return { cards, representedContacts };
}

function smartRoomCard(
  area: HassArea, areaEntities: HassEntity[], contacts: string[], entities: HassEntity[],
  devices: HassDevice[], hass: HomeAssistant, options: StrategyConfig,
): LovelaceCard {
  const lightIds = areaEntities.filter((entity) => getDomain(entity.entity_id) === "light").map((entity) => entity.entity_id);
  const mainLight = resolveRoomLight(area, getRoomLightChoices(area, entities, devices, hass, options), options);
  const ambient = options.ambient_room_colors ?? true;
  const intensity = options.visual_intensity ?? "balanced";
  const t = createTranslator(hass);
  const navigate = { action: "navigate", navigation_path: getRoomHash(area) };
  const main: LovelaceCard[] = [];

  if (contacts.length) {
    // One chip for the entire room. Bubble Card reevaluates it without
    // regenerating the dashboard and the main-light control remains last.
    main.push({
      name: t("openContact"),
      icon: "mdi:door-open",
      show_icon: true, show_name: false, show_state: false,
      show_background: true, state_background: false, fill_width: false,
      visibility: [{ condition: "or", conditions: contacts.map(entity => ({
        condition: "state", entity, state: "on",
      })) }],
      tap_action: navigate,
      hold_action: { action: "none" },
    });
  }
  if (mainLight) main.push({
    entity: mainLight.entity_id,
    name: t("mainLight"),
    icon: "mdi:lightbulb",
    show_icon: true, show_name: false, show_state: true,
    show_background: true, state_background: true, light_background: true, fill_width: false,
    visibility: [{ condition: "state", entity: mainLight.entity_id, state_not: ["unknown", "unavailable"] }],
    tap_action: { action: "toggle" },
    hold_action: { action: "more-info" },
  });

  // Like the room picker: navigation on the row, no second line of controls.
  return {
    type: "custom:bubble-card",
    card_type: "button",
    button_type: "name",
    name: area.name,
    icon: area.icon || "mdi:home-outline",
    ...(ambient && lightIds.length ? { styles: bubbleRoomAmbientStyles(lightIds, intensity) } : {}),
    card_layout: "normal",
    rows: 1,
    scrolling_effect: true,
    show_name: true,
    show_state: false,
    button_action: { tap_action: navigate },
    ...(main.length ? { sub_button: { main, bottom: [] } } : {}),
  };
}
