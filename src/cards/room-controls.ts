import { DEFAULT_MAX_ENTITIES_PER_AREA } from "../constants";
import type { Translator } from "../i18n";
import type { HassArea, HassDevice, HassEntity, HomeAssistant, LovelaceCard, StrategyConfig } from "../types";
import { getAreaEntities, getDomain } from "../utils/entities";
import { getRoomLightChoices, resolveRoomLight } from "../utils/room-lights";
import { bubbleSeparator } from "./common";
import { entityToCard, getEntityPresentation, groupRoomEntities, type EntityPresentation } from "./entity-cards";

export function buildRoomControls(
  area: HassArea, entities: HassEntity[], devices: HassDevice[],
  hass: HomeAssistant, options: StrategyConfig, t: Translator,
): LovelaceCard[] {
  const visible = getAreaEntities(area.area_id, entities, devices, hass, options);
  const primary = resolveRoomLight(area, getRoomLightChoices(area, entities, devices, hass, options), options);
  let remaining = Math.max(1, options.max_entities_per_area ?? DEFAULT_MAX_ENTITIES_PER_AREA);
  const cards: LovelaceCard[] = [];
  if (primary) {
    cards.push(bubbleSeparator(t("mainLight"), "mdi:lightbulb"),
      { type: "grid", square: false, columns: 1, cards: [entityToCard(primary, options, hass)] });
    remaining -= 1;
  }
  const otherEntities = visible.filter(entity => entity.entity_id !== primary?.entity_id);
  for (const group of groupRoomEntities(otherEntities)) {
    const controls = group.entities.slice(0, remaining);
    if (!controls.length) continue;
    remaining -= controls.length;
    cards.push(bubbleSeparator(t(group.titleKey), group.icon), ...responsiveGrids(controls, options, hass));
  }
  const readings = otherEntities.filter(entity => getDomain(entity.entity_id) === "sensor").slice(0, remaining);
  if (readings.length) cards.push(bubbleSeparator(t("readings"), "mdi:gauge"),
    { type: "grid", square: false, columns: 2, cards: readings.map(entity => entityToCard(entity, options, hass)) });
  return cards;
}

function responsiveGrids(entities: HassEntity[], options: StrategyConfig, hass: HomeAssistant): LovelaceCard[] {
  const runs: Array<{ presentation: EntityPresentation; cards: LovelaceCard[] }> = [];
  for (const entity of entities) {
    const presentation = getEntityPresentation(entity, options, hass);
    const card = entityToCard(entity, options, hass);
    const current = runs[runs.length - 1];
    if (current?.presentation === presentation) current.cards.push(card);
    else runs.push({ presentation, cards: [card] });
  }
  return runs.map(run => ({ type: "grid", square: false, columns: run.presentation === "wide" ? 1 : 2, cards: run.cards }));
}
