// 4.5.0 Smart home (HIGH BETA): Home Assistant first. Nexus talks to your Home Assistant with a long-lived access token
// (Home Assistant → your profile → Security → Long-lived access tokens) over its REST API. Agents can list devices and
// turn things on and off, set scenes and so on. Locks, garage doors, gates and alarms ALWAYS ask you first.
//   const ha = new SmartHome({ url, token }) · ha.check() · ha.list() · ha.control(entity_id, action, data)
'use strict';
const DOMAINS = ['light', 'switch', 'scene', 'script', 'fan', 'cover', 'lock', 'climate', 'media_player', 'sensor', 'binary_sensor', 'alarm_control_panel', 'vacuum', 'input_boolean'];
// what each action means for Home Assistant: [service domain or null = the entity's own domain, service]
const ACTIONS = {
  on: [null, 'turn_on'], off: [null, 'turn_off'], toggle: [null, 'toggle'],
  open: [null, 'open_cover'], close: [null, 'close_cover'], stop: [null, 'stop_cover'],
  lock: ['lock', 'lock'], unlock: ['lock', 'unlock'],
  arm_home: ['alarm_control_panel', 'alarm_arm_home'], arm_away: ['alarm_control_panel', 'alarm_arm_away'], disarm: ['alarm_control_panel', 'alarm_disarm'],
  activate: ['scene', 'turn_on'], run: ['script', 'turn_on'],
  set_temperature: ['climate', 'set_temperature'], brightness: ['light', 'turn_on'],
  play: ['media_player', 'media_play'], pause: ['media_player', 'media_pause'], start: ['vacuum', 'start'], dock: ['vacuum', 'return_to_base']
};
const SECURITY = /garage|gate|door|entry|front|back ?door/i;
// locks, alarms, garage doors and gates: always ask
function sensitive(entityId = '', name = '') {
  const d = String(entityId).split('.')[0];
  return d === 'lock' || d === 'alarm_control_panel' || (d === 'cover' && SECURITY.test(entityId + ' ' + name));
}

class SmartHome {
  constructor({ url = '', token = '' } = {}) { this.url = String(url || '').trim().replace(/\/+$/, '').replace(/\/api$/, ''); this.token = token; }
  async req(method, p, body) {
    if (!this.url || !this.token) throw new Error('Connect Home Assistant first (Settings → Home → Smart home).');
    let r; try { r = await fetch(this.url + '/api' + p, { method, headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) }); }
    catch { throw new Error(`Can't reach Home Assistant at ${this.url}.`); }
    if (r.status === 401) throw new Error('Home Assistant didn\'t accept the token.');
    if (!r.ok) throw new Error(`Home Assistant: ${r.status} ${(await r.text()).slice(0, 120)}`);
    const t = await r.text(); try { return t ? JSON.parse(t) : {}; } catch { return { text: t }; }
  }
  async check() { const j = await this.req('GET', '/'); return { ok: true, message: j.message || 'API running.' }; }
  async list(filter = '') {
    const all = await this.req('GET', '/states'), f = String(filter || '').toLowerCase();
    return all.filter(s => DOMAINS.includes(s.entity_id.split('.')[0]))
      .map(s => ({ id: s.entity_id, name: s.attributes?.friendly_name || s.entity_id, state: s.state, domain: s.entity_id.split('.')[0], unit: s.attributes?.unit_of_measurement || '', area: s.attributes?.area || '' }))
      .filter(s => !f || (s.id + ' ' + s.name + ' ' + s.domain).toLowerCase().includes(f)).slice(0, 200);
  }
  async control(entityId, action, data = {}) {
    const id = String(entityId || '').trim(), d = id.split('.')[0];
    if (!/^[a-z_]+\.[a-z0-9_]+$/.test(id) || !DOMAINS.includes(d)) throw new Error('Pick a device by its entity id, like light.kitchen.');
    const a = ACTIONS[action]; if (!a) throw new Error(`Unknown action "${action}". Try on, off, toggle, open, close, lock, unlock, activate, set_temperature.`);
    const svcDomain = a[0] || d, body = { entity_id: id };
    if (action === 'set_temperature') body.temperature = +data.temperature;
    if (action === 'brightness') body.brightness_pct = Math.max(1, Math.min(100, +data.brightness || 100));
    if (data.code && svcDomain === 'alarm_control_panel') body.code = String(data.code);
    await this.req('POST', `/services/${svcDomain}/${a[1]}`, body);
    return { ok: true, entity: id, action };
  }
}
const describeList = list => list.length ? list.map(s => `${s.name} (${s.id}): ${s.state}${s.unit ? ' ' + s.unit : ''}`).join('\n') : 'No devices found.';
module.exports = { SmartHome, sensitive, ACTIONS, DOMAINS, describeList };
