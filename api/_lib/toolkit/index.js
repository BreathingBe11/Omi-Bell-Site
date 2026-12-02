'use strict';
// Tools copied in from the Omi Toolkit library (scripts/toolkit-sync.js).
// Every saved response names its tool and definition version, so old
// responses keep reading against the wording members saw.
//
// A tool can also offer named entry points ("aliases") for later days. Day 5's
// "decision-rights" opens the Role Architect's Decision Rights & RACI module:
// same engine, same definition and, because the Role Architect is saved per
// member and cohort (manifest scope "cohort"), the same saved roles.
const registry = require('./registry');

function entry(id, t, alias, parentId) {
  const manifest = Object.assign({}, t.manifest);
  delete manifest.aliases;
  return {
    id, title: alias ? alias.title : t.manifest.title, current_version: t.manifest.current_version, engine: t.engine, versions: t.versions, manifest,
    storage_id: parentId || id, module: alias ? alias.module || null : t.manifest.module || null, summary: alias ? alias.summary || null : null,
  };
}
function get(id) {
  if (Object.prototype.hasOwnProperty.call(registry, id)) return entry(id, registry[id]);
  for (const [pid, t] of Object.entries(registry)) {
    const al = t.manifest.aliases;
    if (al && Object.prototype.hasOwnProperty.call(al, id)) return entry(id, t, al[id], pid);
  }
  return null;
}
function definition(id, version) {
  const t = get(id);
  return t ? t.versions[String(version || t.current_version)] || null : null;
}
function list() {
  const ids = Object.keys(registry).flatMap(id => [id, ...Object.keys(registry[id].manifest.aliases || {})]);
  return ids.map(id => { const t = get(id); return { id, title: t.title, current_version: t.current_version, summary: t.summary || definition(id).summary || '' }; });
}
module.exports = { get, definition, list };
