import { ROOMS_POPUP_HASH } from "../constants";
import type { HassArea,HassDevice,HassEntity,HomeAssistant,LovelaceCard,StrategyConfig } from "../types";
import { bubblePopup,bubbleSeparator,buildFooter,buttonToHash } from "../cards/common";
import { buildRoomControls } from "../cards/room-controls";
import { buildSmartRoomCards } from "../cards/room-cards";
import { createTranslator,type Translator } from "../i18n";
import { findFirstStateEntity,findStateEntities,getRoomHash } from "../utils/entities";
import { buildHomeAttention } from "./home-attention";
import { buildSummaryNavigation,buildSummaryPopups,getActiveSummaries } from "./summaries";

export function buildHomeView(areas:HassArea[],entities:HassEntity[],devices:HassDevice[],hass:HomeAssistant,options:StrategyConfig) {
  const t=createTranslator(hass); const activeSummaries=getActiveSummaries(areas,entities,devices,hass,options);
  const { cards: roomCards, representedContacts } = buildSmartRoomCards(areas, entities, devices, hass, options);
  const attention = buildHomeAttention(areas, entities, devices, hass, options, t, representedContacts);
  return {type:"sections",max_columns:2,sections:[{type:"grid",cards:[
    ...(activeSummaries.length ? [buildSummaryNavigation(activeSummaries, t)] : []),
    ...(attention ? [attention] : []),
    ...(roomCards.length ? [
      bubbleSeparator(t("rooms"),"mdi:floor-plan"),
      ...responsiveCards(
        { type: "grid", square: false, columns: 1, cards: roomCards },
        { type: "grid", square: false, columns: 2, cards: roomCards },
      ),
    ] : []),
    ...buildAdaptiveHomeSurface(hass,options),
    ...(roomCards.length ? [
      bubblePopup({
        hash: ROOMS_POPUP_HASH, name: t("rooms"), icon: "mdi:floor-plan",
        cards: areas.map(area => buttonToHash(area.name, area.icon || "mdi:home-outline", getRoomHash(area))),
      }),
      ...areas.map(area=>buildRoomPopup(area,entities,devices,hass,options,t)),
    ] : []),
    ...buildSummaryPopups(activeSummaries,hass,options,t),
    ...(roomCards.length ? [buildFooter(areas,t("rooms"))] : []),
  ]}]};
}

/** Home Assistant evaluates screen visibility live, including after rotation. */
function responsiveCards(compact: LovelaceCard, wide: LovelaceCard): LovelaceCard[] {
  return [
    { ...compact, visibility: [{ condition: "screen", media_query: "(width < 700px)" }] },
    { ...wide, visibility: [{ condition: "screen", media_query: "(width >= 700px)" }] },
  ];
}

/** Weather and an active vacuum remain below the fixed Home shortcuts and room cards. */
function buildAdaptiveHomeSurface(hass:HomeAssistant,options:StrategyConfig):LovelaceCard[] {
  const weather=findFirstStateEntity(hass,["weather"]);
  const vacuum=findStateEntities(hass,["vacuum"]).find(id=>{const s=hass.states[id]?.state;return s&& !["docked","idle","off","unavailable","unknown"].includes(s);});
  // Treat old Media configurations as Adaptive; playback is now room-only.
  const mode=options.home_hero_mode === "media" ? "adaptive" : options.home_hero_mode??"adaptive";
  const contextual=options.contextual_home_cards??true;
  const cards:LovelaceCard[]=[];
  if(mode==="adaptive"&&vacuum) cards.push(vacuumCard(vacuum));
  else if(weather&&(mode==="adaptive"||mode==="weather")) cards.push(weatherCard(weather));

  if(!contextual && weather && (mode==="none" || (mode==="adaptive"&&vacuum))) cards.push(weatherCard(weather));
  else if(contextual && vacuum && mode!=="adaptive") cards.push(vacuumCard(vacuum));
  return cards;
}

function weatherCard(entity:string):LovelaceCard{return {type:"weather-forecast",entity,forecast_type:"daily"};}
function vacuumCard(entity:string):LovelaceCard{return {type:"custom:bubble-card",card_type:"button",button_type:"state",entity,show_state:true,card_layout:"large",rows:2,button_action:{tap_action:{action:"more-info"}},sub_button:{main:[],bottom:[{buttons_layout:"inline",justify_content:"fill",group:[
  {entity,icon:"mdi:play",show_background:false,fill_width:true,tap_action:{action:"perform-action",perform_action:"vacuum.start",target:{entity_id:entity}}},
  {entity,icon:"mdi:pause",show_background:false,fill_width:true,tap_action:{action:"perform-action",perform_action:"vacuum.pause",target:{entity_id:entity}}},
  {entity,icon:"mdi:home-map-marker",show_background:false,fill_width:true,tap_action:{action:"perform-action",perform_action:"vacuum.return_to_base",target:{entity_id:entity}}},
]}]}};}

function buildRoomPopup(area:HassArea,entities:HassEntity[],devices:HassDevice[],hass:HomeAssistant,options:StrategyConfig,t:Translator):LovelaceCard {
  const cards = buildRoomControls(area, entities, devices, hass, options, t);
  if (!cards.length) cards.push({type:"markdown",content:t("noEntities")});
  return bubblePopup({hash:getRoomHash(area),name:area.name,icon:area.icon||"mdi:home-outline",cards});
}
