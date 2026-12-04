import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSource, makeHass } from './helpers.mjs';

const { buildHomeView } = await loadSource('src/views/home-view.ts');
const { buildHomeAttention } = await loadSource('src/views/home-attention.ts');
const living = { area_id: 'living', name: 'Living room' };
const office = { area_id: 'office', name: 'Office' };
const registry = (id, area_id = living.area_id, config = {}) => ({ entity_id: id, area_id, ...config });

test('compact room row has separate actions and one live contact hint instead of persistent status chips', () => {
  const ids = ['light.lamp', 'sensor.temp', 'binary_sensor.window', 'binary_sensor.door', 'binary_sensor.motion', 'binary_sensor.hidden'];
  const hass = makeHass({
    'light.lamp': { supported_color_modes: ['brightness'] },
    'sensor.temp': { device_class: 'temperature' },
    'binary_sensor.window': { device_class: 'window' },
    'binary_sensor.door': { device_class: 'door' },
    'binary_sensor.motion': { device_class: 'motion' },
    'binary_sensor.hidden': { device_class: 'window' },
  });
  const view = buildHomeView([living], ids.map(id => registry(id, living.area_id, id.endsWith('.hidden') ? { hidden_by: 'user' } : {})), [], hass, {});
  const cards = view.sections[0].cards;
  const grids = cards.filter(card => card.type === 'grid' && card.visibility);
  assert.deepEqual(grids.map(card => card.columns), [1, 2]);
  assert.deepEqual(grids.map(card => card.visibility[0].media_query), ['(width < 700px)', '(width >= 700px)']);
  const tile = grids[0].cards[0];
  const roomHash = tile.button_action.tap_action.navigation_path;
  assert.equal(tile.button_action.tap_action.action, 'navigate');
  assert.equal(tile.card_layout, 'normal');
  assert.equal(tile.rows, 1);
  assert.deepEqual(tile.sub_button.bottom, []);
  const [hint, light] = tile.sub_button.main;
  assert.equal(tile.sub_button.main.length, 2);
  assert.equal(hint.icon, 'mdi:door-open');
  assert.deepEqual(hint.tap_action, tile.button_action.tap_action);
  assert.deepEqual(hint.visibility, [{ condition: 'or', conditions: ['binary_sensor.window', 'binary_sensor.door'].map(entity => ({ condition: 'state', entity, state: 'on' })) }]);
  assert.equal(light.entity, 'light.lamp');
  assert.equal(light.tap_action.action, 'toggle');
  assert.equal(light.hold_action.action, 'more-info');
  const popup = cards.find(card => card.card_type === 'pop-up' && card.hash === roomHash);
  assert.ok(popup.cards.some(card => card.cards?.some(control => control.entity === 'sensor.temp')));
});

test('footer quick links are limited and the room picker links to every visible room', () => {
  const areas = [living, office, ...['hall','bath','kitchen'].map(id => ({ area_id: id, name: id }))];
  const cards = buildHomeView(areas, [], [], makeHass(), {}).sections[0].cards;
  const footer = cards.find(card => card.footer_mode);
  const links = footer.sub_button.bottom[0].group;
  assert.equal(links.length, 3);
  const picker = cards.find(card => card.hash === links[0].tap_action.navigation_path);
  assert.equal(picker.cards.length, areas.length);
  assert.ok(picker.cards.every(room => cards.some(card => card.hash === room.button_action.tap_action.navigation_path)));
  const empty = buildHomeView([], [], [], makeHass(), {}).sections[0].cards;
  assert.ok(!empty.some(card => card.footer_mode || card.hash === '#rooms'));
});

test('attention is live, read-only, scoped to visible areas and prioritizes hazards', () => {
  const t = key => key;
  const hass = makeHass({
    'binary_sensor.window': { device_class: 'window' },
    'binary_sensor.smoke': { device_class: 'smoke' },
    'binary_sensor.hidden': { device_class: 'window' },
    'binary_sensor.office': { device_class: 'window' },
    'binary_sensor.ignored': { device_class: 'moisture' },
    'binary_sensor.motion': { device_class: 'motion' },
    'alarm_control_panel.home': {},
  });
  const entities = [
    registry('binary_sensor.window'), registry('binary_sensor.smoke'),
    registry('binary_sensor.hidden', living.area_id, { hidden_by: 'user' }),
    registry('binary_sensor.ignored'), registry('binary_sensor.office', office.area_id),
    registry('binary_sensor.motion'), registry('alarm_control_panel.home'),
  ];
  const options = { hidden_areas: [office.area_id], ignored_entities: ['binary_sensor.ignored'] };
  const card = buildHomeAttention([living, office], entities, [], hass, options, t);
  const conditions = card.conditions[0].conditions;
  assert.deepEqual(conditions.map(({ entity, state }) => [entity, state]), [
    ['binary_sensor.smoke', 'on'], ['alarm_control_panel.home', 'triggered'], ['binary_sensor.window', 'on'],
  ]);
  assert.equal(card.conditions[0].condition, 'or');
  const rows = card.card.cards.slice(1);
  assert.deepEqual(rows.map(row => row.conditions[0]), conditions);
  assert.ok(rows.every(row => row.card.button_action.tap_action.action === 'more-info'));
  assert.equal(buildHomeAttention([living], entities, [], hass, { show_security_summary: false }, t), undefined);
});

test('Home shows room contacts only in their room and preserves live urgent attention', () => {
  const hass = makeHass({
    'binary_sensor.window': { device_class: 'window' },
    'binary_sensor.door': { device_class: 'door' },
    'binary_sensor.smoke': { device_class: 'smoke' },
    'binary_sensor.ignored': { device_class: 'moisture' },
    'binary_sensor.hidden_area': { device_class: 'gas' },
    'alarm_control_panel.home': {},
  });
  const entities = [
    registry('binary_sensor.window'), registry('binary_sensor.door'),
    registry('binary_sensor.smoke'), registry('binary_sensor.ignored'),
    registry('binary_sensor.hidden_area', office.area_id), registry('alarm_control_panel.home'),
  ];
  hass.states['binary_sensor.window'].state = 'on';
  const options = { hidden_areas: [office.area_id], ignored_entities: ['binary_sensor.ignored'] };
  const cards = buildHomeView([living, office], entities, [], hass, options).sections[0].cards;
  const room = cards.find(card => card.type === 'grid' && card.visibility).cards[0];
  const attention = cards.find(card => card.type === 'conditional');
  assert.deepEqual(room.sub_button.main[0].visibility[0].conditions.map(condition => condition.entity), [
    'binary_sensor.window', 'binary_sensor.door',
  ]);
  assert.deepEqual(attention.conditions[0].conditions.map(({ entity, state }) => [entity, state]), [
    ['binary_sensor.smoke', 'on'], ['alarm_control_panel.home', 'triggered'],
  ]);
  assert.equal(attention.card.cards.length, 3);

  // The condition is a live state check rather than a snapshot of the state at build time.
  const contactConditions = room.sub_button.main[0].visibility[0].conditions;
  const isContactHintVisible = () => contactConditions.some(({ entity, state }) => hass.states[entity].state === state);
  assert.equal(isContactHintVisible(), true);
  hass.states['binary_sensor.window'].state = 'off';
  assert.equal(isContactHintVisible(), false);
  hass.states['binary_sensor.door'].state = 'on';
  assert.equal(isContactHintVisible(), true);
});

test('Home does not build an empty attention section when all contacts have room hints', () => {
  const window = 'binary_sensor.window';
  const hass = makeHass({ [window]: { device_class: 'window' } });
  hass.states[window].state = 'on';
  const cards = buildHomeView([living], [registry(window)], [], hass, {}).sections[0].cards;
  assert.ok(!cards.some(card => card.type === 'conditional'));
  const room = cards.find(card => card.type === 'grid' && card.visibility).cards[0];
  assert.equal(room.sub_button.main[0].visibility[0].conditions[0].entity, window);
});

test('Home opens with one labeled overview row, with no profile or settings strip', () => {
  const ids = ['light.lamp', 'climate.thermostat', 'binary_sensor.window', 'sensor.battery'];
  const hass = makeHass({
    'light.lamp': {}, 'climate.thermostat': {},
    'binary_sensor.window': { device_class: 'window' },
    'sensor.battery': { device_class: 'battery' },
  });
  const cards = buildHomeView([living], ids.map(id => registry(id)), [], hass, {
    profile_image: '/local/legacy-avatar.jpg',
  }).sections[0].cards;
  const nav = cards[0];
  assert.equal(nav.card_type, 'sub-buttons');
  assert.equal(nav.visibility, undefined, 'the same row is used at all widths');
  assert.equal(nav.sub_button.bottom.length, 1);
  const [row] = nav.sub_button.bottom;
  assert.equal(row.buttons_layout, 'inline');
  assert.equal(row.justify_content, 'start');
  assert.deepEqual(row.group.map(button => button.name), ['Lights', 'Security', 'Climate', 'Batteries']);
  assert.ok(row.group.every(button => button.show_name));
  assert.deepEqual(row.group.map(button => button.tap_action.navigation_path), ['#lights', '#security', '#climate', '#batteries']);
  assert.ok(row.group.every(button => cards.some(card => card.hash === button.tap_action.navigation_path)));
  assert.match(nav.styles, /overflow-x:\s*auto/);
  assert.match(nav.styles, /flex-wrap:\s*nowrap/);
  assert.doesNotMatch(JSON.stringify(cards), /legacy-avatar|\/config\/dashboard/);
  assert.ok(!buildHomeView([], [], [], makeHass(), {}).sections[0].cards.length);
});

test('rows without any actionable controls still navigate and may hide contact hints', () => {
  const area = { ...living, name: 'Living room with a deliberately long name' };
  const hass = makeHass({ 'binary_sensor.window': { device_class: 'window' } });
  const entities = [registry('binary_sensor.window')];
  const row = options => buildHomeView([area], entities, [], hass, options).sections[0].cards
    .find(card => card.type === 'grid' && card.visibility).cards[0];
  const enabled = row({});
  assert.equal(enabled.name, area.name);
  assert.equal(enabled.scrolling_effect, true);
  assert.equal(enabled.sub_button.main.length, 1);
  const disabled = row({ show_security_summary: false });
  assert.equal(disabled.sub_button, undefined);
  assert.equal(disabled.button_action.tap_action.action, 'navigate');
});
