import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSource, makeHass } from './helpers.mjs';

const { buildHomeView } = await loadSource('src/views/home-view.ts');
const { mediaPlayerToCard } = await loadSource('src/cards/media-player.ts');
const id = 'media_player.radio';
const homeCards = (state, options = {}) => {
  const hass = makeHass({ [id]: { media_title: 'A very long radio programme title', media_artist: 'Test radio', volume_level: 0.08 } });
  hass.states[id].state = state;
  return buildHomeView([], [], [], hass, options).sections[0].cards;
};

test('Home uses the native inline player with on-demand volume', () => {
  for (const [state, options] of [
    ['playing', { enable_advanced_controls: true }],
    ['paused', { enable_advanced_controls: false, home_hero_mode: 'media', artwork_media_surface: false }],
    ['playing', { enable_advanced_controls: true, home_hero_mode: 'weather', contextual_home_cards: false }],
  ]) {
    const players = homeCards(state, options).filter(card => card.card_type === 'media-player');
    assert.equal(players.length, 1);
    const [card] = players;
    assert.equal(card.entity, id);
    assert.equal(card.show_name, true);
    assert.equal(card.show_state, true);
    assert.equal(card.cover_background, options.artwork_media_surface ?? true);
    assert.equal(card.main_buttons_position, undefined);
    assert.equal(card.main_buttons_full_width, undefined);
    assert.equal(card.hide.next_button, undefined);
    assert.equal(card.hide.volume_button, undefined);
    assert.equal(card.hide.play_pause_button, undefined);
    assert.equal(card.sub_button, undefined);
    assert.equal(card.rows, undefined);
  }
  assert.ok(homeCards('idle').every(card => card.card_type !== 'media-player'));
});

test('advanced room media retains direct volume access', () => {
  const card = mediaPlayerToCard(id, { enable_advanced_controls: true });
  assert.equal(card.sub_button.bottom[0].group[0].sub_button_type, 'slider');
});
