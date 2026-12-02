import type {
  HassArea,
  HassDevice,
  HassEntity,
  HomeAssistant,
  StrategyConfig,
} from "../types";
import { bubbleSeparator, buildFooter } from "../cards/common";
import { buildRoomControls } from "../cards/room-controls";
import { createTranslator } from "../i18n";

export function buildAreaView(
  area: HassArea,
  entities: HassEntity[],
  devices: HassDevice[],
  hass: HomeAssistant,
  options: StrategyConfig,
) {
  const t = createTranslator(hass);
  const cards = buildRoomControls(area, entities, devices, hass, options, t);

  return {
    type: "sections",
    max_columns: 2,
    sections: [
      {
        type: "grid",
        cards: [
          bubbleSeparator(area.name, area.icon || "mdi:home-outline"),
          cards.length
            ? { type: "vertical-stack", cards }
            : {
                type: "markdown",
                content: t("noEntities"),
              },
          buildFooter([]),
        ],
      },
    ],
  };
}
