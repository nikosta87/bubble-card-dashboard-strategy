import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSource, makeHass } from './helpers.mjs';

const { getRoomLightChoices, resolveRoomLight } = await loadSource('src/utils/room-lights.ts');
const { buildHomeView } = await loadSource('src/views/home-view.ts');
const area = { area_id: 'living', name: 'Living room' };
const area2 = { area_id: 'office', name: 'Office' };
const entity = (entity_id, options = {}) => ({ entity_id, area_id: area.area_id, ...options });
const entities = [
  entity('light.small'), entity('light.fixture', { hidden_by: 'integration' }),
  entity('light.living'), entity('light.cross_room'),
  entity('light.office', { area_id: area2.area_id }),
  entity('climate.living'), entity('media_player.living'),
  entity('switch.misc'),
];
function mockHass() {
  return makeHass({
    'light.small': { friendly_name: 'Accent' },
    'light.fixture': {},
    'light.living': { entity_id: ['light.fixture', 'light.small'], supported_color_modes: ['brightness'] },
    'light.cross_room': { entity_id: ['light.small', 'light.office'] },
    'light.office': {},
    'climate.living': {},
    'media_player.living': {},
    'switch.misc': {},
    'weather.home': {},
  });
}

test('automatic selection prefers a local light group, including hidden bulbs, but never a cross-room group', () => {
  const hass = mockHass();
  const choices = getRoomLightChoices(area, entities, [], hass, {});
  assert.deepEqual(choices.map(light => light.entity_id), ['light.living', 'light.small']);
  assert.equal(resolveRoomLight(area, choices, {}).entity_id, 'light.living');
  assert.equal(resolveRoomLight(area, choices, { room_primary_lights: { living: 'light.small' } }).entity_id, 'light.small');
  assert.equal(resolveRoomLight(area, choices, { room_primary_lights: { living: 'light.cross_room' } }).entity_id, 'light.living');
  assert.equal(resolveRoomLight(area, choices, { room_primary_lights: { living: null } }), undefined);
  assert.deepEqual(getRoomLightChoices(area, entities, [], hass, { ignored_entities: ['light.fixture'] }).map(e => e.entity_id), ['light.small']);
  hass.states['light.living'].attributes.entity_id = ['light.living'];
  assert.deepEqual(getRoomLightChoices(area, entities, [], hass, {}).map(e => e.entity_id), ['light.small']);
});

test('the same main light is in the room tile and first, full-width in its pop-up', () => {
  const cards = buildHomeView([area], entities, [], mockHass(), {}).sections[0].cards;
  const tile = cards.find(card => card.type === 'grid' && card.visibility).cards[0];
  const quickLight = tile.sub_button.main[0];
  const popup = cards.find(card => card.hash === tile.button_action.tap_action.navigation_path);
  assert.equal(quickLight.entity, 'light.living');
  assert.equal(quickLight.show_state, true);
  assert.equal(popup.cards[0].name, 'Main light');
  assert.equal(popup.cards[1].columns, 1);
  assert.equal(popup.cards[1].cards[0].entity, quickLight.entity);
  const mainControl = popup.cards[1].cards[0];
  assert.equal(mainControl.button_type, 'switch');
  const dimmer = mainControl.sub_button.bottom[0].group[0];
  assert.equal(dimmer.sub_button_type, 'slider');
  assert.equal(dimmer.entity, quickLight.entity);
  assert.equal(dimmer.always_visible, true);
  assert.equal(dimmer.fill_width, true);
  const controls = popup.cards.filter(card => card.type === 'grid').flatMap(card => card.cards);
  assert.equal(controls.filter(card => card.entity === quickLight.entity).length, 1);
  assert.ok(controls.findIndex(card => card.entity === 'climate.living') < controls.findIndex(card => card.entity === 'switch.misc'));
});

test('playback stays inside the room and the light override reaches both surfaces', () => {
  const hass = mockHass();
  const options = { room_primary_lights: { living: 'light.small' } };
  const stopped = buildHomeView([area], entities, [], hass, options).sections[0].cards;
  hass.states['media_player.living'].state = 'playing';
  const playing = buildHomeView([area], entities, [], hass, options).sections[0].cards;
  const index = cards => cards.findIndex(card => card.type === 'grid' && card.visibility);
  assert.equal(index(stopped), index(playing));
  assert.ok(playing.every(card => card.card_type !== 'media-player'));
  const tile = playing[index(playing)].cards[0];
  assert.equal(tile.sub_button.main[0].entity, 'light.small');
  const popup = playing.find(card => card.hash === tile.button_action.tap_action.navigation_path);
  assert.equal(popup.cards[1].cards[0].entity, 'light.small');
  assert.ok(popup.cards.some(card => card.cards?.some(control => control.entity === 'media_player.living' && control.card_type === 'media-player')));
});

test('room controls respect the entity limit and disabling a shortcut does not remove lights', () => {
  const hass = mockHass();
  const [limited, disabled] = [
    { max_entities_per_area: 1 },
    { room_primary_lights: { living: null } },
  ].map(options => {
    const cards = buildHomeView([area], entities, [], hass, options).sections[0].cards;
    const tile = cards.find(card => card.type === 'grid' && card.visibility).cards[0];
    const popup = cards.find(card => card.hash === tile.button_action.tap_action.navigation_path);
    return { tile, popup, devices: popup.cards.filter(card => card.type === 'grid').flatMap(card => card.cards) };
  });
  assert.deepEqual(limited.devices.map(card => card.entity), ['light.living']);
  assert.ok(!disabled.tile.sub_button);
  assert.ok(disabled.devices.some(card => card.entity === 'light.living'));
});

test('German room editor offers automatic, explicit and disabled light choices', async () => {
  const original = globalThis.HTMLElement;
  globalThis.HTMLElement = class { querySelectorAll() { return []; } dispatchEvent(event) { this.emitted = event; } };
  try {
    const { BubbleCardDashboardStrategyEditor } = await loadSource('src/editor.ts');
    const editor = new BubbleCardDashboardStrategyEditor();
    const hass = mockHass();
    editor._hass = { ...hass, language: 'de' };
    editor._areas = [area];
    editor._entities = entities;
    const html = editor.renderRoomLight(area);
    assert.match(html, /Hauptlicht: Automatisch/);
    assert.match(html, /value="light.living"/);
    assert.match(html, /Kein Hauptlicht/);
    assert.doesNotMatch(html, /light.cross_room/);
    editor.handleRoomLight({ currentTarget: { dataset: { roomLight: 'living' }, value: 'light.small' } });
    assert.equal(editor._config.room_primary_lights.living, 'light.small');
    editor.handleRoomLight({ currentTarget: { dataset: { roomLight: 'living' }, value: 'light.cross_room' } });
    assert.equal(editor._config.room_primary_lights.living, 'light.small');
    editor.handleRoomLight({ currentTarget: { dataset: { roomLight: 'living' }, value: 'none' } });
    assert.equal(editor._config.room_primary_lights.living, null);
    editor.handleRoomLight({ currentTarget: { dataset: { roomLight: 'living' }, value: '' } });
    assert.equal(editor._config.room_primary_lights, undefined);
  } finally { globalThis.HTMLElement = original; }
});
