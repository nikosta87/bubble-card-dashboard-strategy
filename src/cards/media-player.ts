import { DEFAULT_ENABLE_ADVANCED_CONTROLS } from "../constants";
import type { LovelaceCard, StrategyConfig } from "../types";

/** Home is a compact player; the volume button opens Bubble Card's native slider. */
export function homeMediaPlayerToCard(entityId: string, options: StrategyConfig): LovelaceCard {
  return {
    type: "custom:bubble-card",
    card_type: "media-player",
    entity: entityId,
    card_layout: "large",
    show_name: true,
    show_state: true,
    scrolling_effect: true,
    cover_background: options.artwork_media_surface ?? true,
    // Use the native inline player. Its speaker button swaps the metadata
    // area for volume without adding another row or hiding play/pause.
    hide: { previous_button: true },
  };
}

export function mediaPlayerToCard(entityId: string, options: StrategyConfig): LovelaceCard {
  const advanced = options.enable_advanced_controls ?? DEFAULT_ENABLE_ADVANCED_CONTROLS;
  const artwork = options.artwork_media_surface ?? true;

  return {
    type: "custom:bubble-card",
    card_type: "media-player",
    entity: entityId,
    show_state: true,
    // Bubble Card's cover surface is deliberately the visual hero: artwork gives
    // active media its own identity while the rest of Home remains calm.
    cover_background: artwork,
    main_buttons_position: "bottom",
    main_buttons_full_width: true,
    hide: { previous_button: true, next_button: true },
    ...(advanced ? {
      card_layout: "large",
      rows: 2,
      sub_button: {
        main: [],
        bottom: [{
          buttons_layout: "inline",
          justify_content: "fill",
          group: [{
            entity: entityId,
            sub_button_type: "slider",
            always_visible: true,
            show_button_info: true,
            slider_value_position: "right",
            fill_width: true,
            hide_when_parent_unavailable: true,
          }],
        }],
      },
    } : {}),
  };
}
