import { bubbleSeparator } from "../cards/common";
import type { Translator } from "../i18n";
import type { HassArea, HassDevice, HassEntity, HomeAssistant, LovelaceCard, StrategyConfig } from "../types";
import { getDomain, getFriendlyName, getVisibleAreaEntities } from "../utils/entities";
import { isRoomContact } from "../utils/room-status";

const HAZARDS = new Set(["smoke", "gas", "carbon_monoxide", "moisture"]);

type StateCondition = { condition: "state"; entity: string; state: string };

export function buildHomeAttention(
  areas: HassArea[], entities: HassEntity[], devices: HassDevice[],
  hass: HomeAssistant, options: StrategyConfig, t: Translator,
  representedContacts?: ReadonlySet<string>,
): LovelaceCard | undefined {
  if (options.show_security_summary === false) return;
  const seen = new Set<string>();
  const entries = areas.filter(area => !(options.hidden_areas ?? []).includes(area.area_id)).flatMap(area =>
    getVisibleAreaEntities(area.area_id, entities, devices, hass, options).flatMap(entity => {
      const id = entity.entity_id;
      const domain = getDomain(id);
      const deviceClass = String(hass.states[id]?.attributes.device_class ?? "");
      const alarm = domain === "alarm_control_panel";
      const hazard = domain === "binary_sensor" && HAZARDS.has(deviceClass);
      // Avoid repeating a contact already represented by its room's live chip.
      // Alarms and hazards keep their dedicated prominent alert.
      const contact = isRoomContact(id, deviceClass) && !representedContacts?.has(id);
      if ((!alarm && !hazard && !contact) || seen.has(id)) return [];
      seen.add(id);
      const condition: StateCondition = { condition: "state", entity: id, state: alarm ? "triggered" : "on" };
      return [{ condition, name: `${area.name}: ${getFriendlyName(entity, hass)}`, urgent: alarm || hazard }];
    }),
  ).sort((a, b) => Number(b.urgent) - Number(a.urgent));
  if (!entries.length) return;

  // Conditions are stored in the card config, not evaluated when generating it.
  // Home Assistant then updates both the whole section and each row live.
  return {
    type: "conditional",
    conditions: [{ condition: "or", conditions: entries.map(entry => entry.condition) }],
    card: {
      type: "vertical-stack",
      cards: [
        bubbleSeparator(t("attention"), "mdi:alert-circle-outline"),
        ...entries.map(({ condition, name, urgent }) => ({
          type: "conditional",
          conditions: [condition],
          card: {
            type: "custom:bubble-card",
            card_type: "button",
            button_type: "state",
            name, entity: condition.entity,
            ...(urgent ? {
              icon: "mdi:alert",
              styles: "ha-card { --bubble-button-icon-background-color: color-mix(in srgb, var(--error-color, #db4437) 22%, transparent); }",
            } : {}),
            show_state: true,
            button_action: { tap_action: { action: "more-info" }, hold_action: { action: "more-info" } },
          },
        })),
      ],
    },
  };
}
