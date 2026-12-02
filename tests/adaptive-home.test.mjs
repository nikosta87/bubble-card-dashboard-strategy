import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSource, makeHass } from './helpers.mjs';

const { buildHomeView } = await loadSource('src/views/home-view.ts');
const { buildHomeAttention } = await loadSource('src/views/home-attention.ts');
const living = { area_id: 'living', name: 'Living room' };
const office = { area_id: 'office', name: 'Office' };
const registry = (id, area_id = living.area_id, config = {}) => ({ entity_id: id, area_id, ...config });

test('room tile reserves the direct light action and keeps navigation, temperature and contact', () => {
  const ids = ['light.lamp', 'sensor.temp', 'binary_sensor.window'];
  const hass = makeHass({
    'light.lamp': { supported_color_modes: ['brightness'] },
    'sensor.temp': { device_class: 'temperature' },
    'binary_sensor.window': { device_class: 'window' },
  });
  const view = buildHomeView([living], ids.map(id => registry(id)), [], hass, {});
  const cards = view.sections[0].cards;
  const grids = cards.filter(card => card.type === 'grid' && card.visibility);
  assert.deepEqual(grids.map(card => card.columns), [1, 2]);
  assert.deepEqual(grids.map(card => card.visibility[0].media_query), ['(width < 700px)', '(width >= 700px)']);
  const tile = grids[0].cards[0];
  const roomHash = tile.button_action.tap_action.navigation_path;
  assert.equal(tile.button_action.tap_action.action, 'navigate');
  const controls = tile.sub_button.bottom[0].group;
  assert.deepEqual(controls.map(control => control.entity), ids);
  assert.equal(controls[0].tap_action.action, 'toggle');
  assert.equal(controls[0].hold_action.action, 'more-info');
  assert.ok(controls.slice(1).every(control => control.tap_action.action === 'more-info'));
  assert.ok(cards.some(card => card.card_type === 'pop-up' && card.hash === roomHash));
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

test('narrow overview navigation has at most two labeled shortcuts per row', () => {
  const ids = ['light.lamp', 'climate.thermostat', 'binary_sensor.window', 'sensor.battery'];
  const hass = makeHass({
    'light.lamp': {}, 'climate.thermostat': {},
    'binary_sensor.window': { device_class: 'window' },
    'sensor.battery': { device_class: 'battery' },
  });
  const cards = buildHomeView([living], ids.map(id => registry(id)), [], hass, {}).sections[0].cards;
  const rows = cards.find(card => card.type === 'vertical-stack' && card.visibility).cards;
  assert.deepEqual(rows.map(row => row.sub_button.bottom[0].group.length), [2, 2]);
  assert.ok(rows.every(row => row.sub_button.bottom[0].group.every(button => button.show_name)));
});
