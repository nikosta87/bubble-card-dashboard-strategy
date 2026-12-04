export type HassEntity = {
  entity_id: string;
  device_id?: string | null;
  area_id?: string | null;
  platform?: string | null;
  hidden_by?: string | null;
  disabled_by?: string | null;
  name?: string | null;
  original_name?: string | null;
};

export type HassDevice = {
  id: string;
  area_id?: string | null;
  via_device_id?: string | null;
  disabled_by?: string | null;
};

export type HassArea = {
  area_id: string;
  name: string;
  icon?: string | null;
};

export type HassStateObject = {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
};

export type HomeAssistant = {
  config: { location_name?: string };
  user?: { name?: string };
  language?: string;
  locale?: { language?: string };
  states: Record<string, HassStateObject>;
  callWS<T>(message: Record<string, unknown>): Promise<T>;
  connection?: {
    subscribeEvents(callback: (event: unknown) => void, eventType: string): Promise<() => void>;
  };
};

export type ThemeGrouping = "area" | "state" | "none";
export type RoomOrder = "home_assistant" | "alphabetical" | "custom";
// "media" is accepted for legacy dashboards and shown as Adaptive.
export type HomeHeroMode = "adaptive" | "media" | "weather" | "none";
export type VisualIntensity = "subtle" | "balanced" | "vivid";

export type StrategyConfig = {
  title?: string;
  profile_image?: string;
  ignored_entities?: string[];
  ignored_domains?: string[];
  max_entities_per_area?: number;
  enable_advanced_controls?: boolean;
  theme_grouping?: ThemeGrouping;
  room_order?: RoomOrder;
  hidden_areas?: string[];
  room_primary_lights?: Record<string, string | null>;
  custom_room_order?: string[];
  show_light_summary?: boolean;
  show_security_summary?: boolean;
  show_climate_summary?: boolean;
  show_battery_summary?: boolean;
  hide_mobile_app_batteries?: boolean;
  battery_critical_below?: number;
  battery_low_below?: number;
  show_alarm_controls?: boolean;

  // Adaptive Home Surface visual/UX options. Defaults intentionally require no
  // configuration so existing dashboards gain the new hierarchy automatically.
  home_hero_mode?: HomeHeroMode;
  visual_intensity?: VisualIntensity;
  ambient_room_colors?: boolean;
  artwork_media_surface?: boolean;
  contextual_home_cards?: boolean;
};

export type LovelaceCard = Record<string, unknown>;
