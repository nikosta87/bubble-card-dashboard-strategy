import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSource, makeHass } from './helpers.mjs';

const { buildHomeView } = await loadSource('src/views/home-view.ts');
const { mediaPlayerToCard } = await loadSource('src/cards/media-player.ts');
const id = 'media_player.radio';
const homeCards = (state, options = {}, vacuum = 'docked') => {
  const hass = makeHass({
    [id]: { media_title: 'Radio show', volume_level: 0.08 },
    'weather.home': {},
    'vacuum.home': {},
  });
  hass.states[id].state = state;
  hass.states['vacuum.home'].state = vacuum;
  return buildHomeView([], [], [], hass, options).sections[0].cards;
};

test('no Home context mode shows active or paused media, including legacy Media', () => {
  for (const home_hero_mode of ['adaptive', 'media', 'weather', 'none']) {
    for (const contextual_home_cards of [false, true]) {
      for (const state of ['playing', 'paused']) {
        const cards = homeCards(state, { home_hero_mode, contextual_home_cards });
        assert.ok(cards.every(card => card.card_type !== 'media-player'));
      }
    }
  }
});

test('legacy Media uses Adaptive weather and vacuum fallback', () => {
  const config = { home_hero_mode: 'media' };
  assert.deepEqual(homeCards('playing', config).map(card => card.entity), ['weather.home']);
  assert.deepEqual(homeCards('playing', config, 'cleaning').map(card => card.entity), ['vacuum.home']);
  assert.deepEqual(homeCards('playing', { ...config, contextual_home_cards: false }, 'cleaning').map(card => card.entity), ['vacuum.home', 'weather.home']);
});

test('advanced room media retains direct volume access', () => {
  const card = mediaPlayerToCard(id, { enable_advanced_controls: true });
  assert.equal(card.sub_button.bottom[0].group[0].sub_button_type, 'slider');
});
