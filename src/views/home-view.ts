import { ROOMS_POPUP_HASH } from "../constants";
import type { HassArea,HassDevice,HassEntity,HomeAssistant,LovelaceCard,StrategyConfig } from "../types";
import { bubblePopup,bubbleSeparator,buildFooter,buttonToHash } from "../cards/common";
import { mediaPlayerToCard } from "../cards/media-player";
import { buildRoomControls } from "../cards/room-controls";
import { buildTopNavigation } from "../cards/navigation";
import { buildSmartRoomCards } from "../cards/room-cards";
import { createTranslator,type Translator } from "../i18n";
import { findFirstStateEntity,findLastUsedMediaPlayer,findStateEntities,getRoomHash } from "../utils/entities";
import { buildHomeAttention } from "./home-attention";
import { buildSummaryNavigation,buildSummaryPopups,getActiveSummaries } from "./summaries";

export function buildHomeView(areas:HassArea[],entities:HassEntity[],devices:HassDevice[],hass:HomeAssistant,options:StrategyConfig) {
  const t=createTranslator(hass); const activeSummaries=getActiveSummaries(areas,entities,devices,hass,options);
  const roomCards = buildSmartRoomCards(areas, entities, devices, hass, options);
  const attention = buildHomeAttention(areas, entities, devices, hass, options, t);
  const summaryRows = [];
  for (let i = 0; i < activeSummaries.length; i += 2) {
    summaryRows.push(buildSummaryNavigation(activeSummaries.slice(i, i + 2), t));
  }
  return {type:"sections",max_columns:2,sections:[{type:"grid",cards:[
    buildTopNavigation(hass,options),
    ...(activeSummaries.length ? responsiveCards(
      { type: "vertical-stack", cards: summaryRows },
      buildSummaryNavigation(activeSummaries, t),
    ) : []),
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

/** Media and weather can change without moving the fixed Home shortcuts and room cards. */
function buildAdaptiveHomeSurface(hass:HomeAssistant,options:StrategyConfig):LovelaceCard[] {
  const weather=findFirstStateEntity(hass,["weather"]);
  const mediaCandidate=findLastUsedMediaPlayer(hass);
  const media=mediaCandidate&&["playing","paused"].includes(hass.states[mediaCandidate]?.state)?mediaCandidate:undefined;
  const vacuum=findStateEntities(hass,["vacuum"]).find(id=>{const s=hass.states[id]?.state;return s&&!["docked","idle","off","unavailable","unknown"].includes(s);});
  const mode=options.home_hero_mode??"adaptive"; const contextual=options.contextual_home_cards??true;
  const cards:LovelaceCard[]=[];

  if(mode==="media"&&media) cards.push(mediaPlayerToCard(media,options));
  else if(mode==="weather"&&weather) cards.push(weatherCard(weather));
  else if(mode==="adaptive") {
    if(media) cards.push(mediaPlayerToCard(media,options));
    else if(vacuum) cards.push(vacuumCard(vacuum));
    else if(weather) cards.push(weatherCard(weather));
  }

  if(!contextual) {
    if(weather&&!(mode==="weather"||(!media&&!vacuum&&mode==="adaptive"))) cards.push(weatherCard(weather));
    if(media&&!(mode==="media"||(mode==="adaptive"))) cards.push(mediaPlayerToCard(media,options));
  } else if(vacuum && !(mode==="adaptive"&&!media)) cards.push(vacuumCard(vacuum));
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
