'use strict';
// Tools copied in from the Omi Toolkit library (scripts/toolkit-sync.js).
// Every saved response names its tool and definition version, so old
// responses keep reading against the wording members saw.
const registry = require('./registry');

function get(id) {
  const t = Object.prototype.hasOwnProperty.call(registry, id) ? registry[id] : null;
  return t ? { id, title: t.manifest.title, current_version: t.manifest.current_version, engine: t.engine, versions: t.versions, manifest: t.manifest } : null;
}
function definition(id, version) {
  const t = get(id);
  return t ? t.versions[String(version || t.current_version)] || null : null;
}
function list() {
  return Object.keys(registry).map(id => { const t = get(id); return { id, title: t.title, current_version: t.current_version, summary: definition(id).summary || '' }; });
}
module.exports = { get, definition, list };
