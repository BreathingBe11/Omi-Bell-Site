'use strict';
// Smooth Operators API + server-rendered public pages.
// Reached through rewrites in vercel.json:
//   /api/so/<path>            -> ?route=<path>
//   /smoothoperators          -> ?route=page/landing
//   /smoothoperators/terms    -> ?route=page/terms
//   /smoothoperators/privacy  -> ?route=page/privacy
// One function keeps the deployment under Vercel's per-project function limits.

const { getSqlReady } = require('./_lib/so/db');
const H = require('./_lib/so/http');
const { requireAdmin } = require('./_lib/so/identity');

const table = [];
function register(routes) {
  for (const [key, fn] of Object.entries(routes)) {
    const [method, pattern] = key.split(' ');
    const names = [];
    const re = new RegExp('^' + pattern.split('/').map(seg => {
      if (seg.startsWith(':')) { names.push(seg.slice(1)); return '([^/]+)'; }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('/') + '$');
    table.push({ method, re, names, fn });
  }
}
register(require('./_lib/so/member').routes);
register(require('./_lib/so/payments').routes);
register(require('./_lib/so/intake').routes);
register(require('./_lib/so/workspace').routes);
register(require('./_lib/so/support').routes);
register(require('./_lib/so/admin').routes);
register(require('./_lib/so/pages').routes);
register(require('./_lib/so/leads').routes);
register(require('./_lib/so/daily').routes);
register(require('./_lib/so/tools').routes);
register(require('./_lib/so/blueprint').routes);
register(require('./_lib/so/business-profile').routes);
// Fixed paths win over parameterized ones (e.g. admin/members/export vs admin/members/:id).
table.sort((a, b) => a.names.length - b.names.length);

function routeOf(req) {
  let r = req.query && req.query.route;
  if (Array.isArray(r)) r = r.join('/');
  return String(r || '').replace(/^\/+|\/+$/g, '');
}

module.exports = async function handler(req, res) {
  const path = routeOf(req);
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  let matched = null;
  let methodMismatch = false;
  for (const r of table) {
    const m = r.re.exec(path);
    if (!m) continue;
    if (r.method !== method) { methodMismatch = true; continue; }
    matched = { r, params: Object.fromEntries(r.names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) };
    break;
  }
  if (!matched) return H.sendJson(res, methodMismatch ? 405 : 404, { error: methodMismatch ? 'method_not_allowed' : 'not_found' });
  try {
    // If the database isn't configured, routes still run and get an error on first use,
    // so public pages (landing, terms, privacy) can fall back to built-in text.
    let sql;
    try { sql = await getSqlReady(); } catch (e) {
      const fail = () => { throw e; };
      sql = new Proxy(fail, { apply: fail, get: () => fail });
    }
    // Admin "Member view": verified admins can load member pages as a read-only
    // stand-in member, optionally on a chosen date ("what do members see on Jan 10?").
    let now = new Date();
    if (req.headers['x-so-preview'] === '1') {
      await requireAdmin(req, sql, 'view');
      if (method !== 'GET') throw new H.HttpError(409, 'preview_read_only', 'You’re in member view, so nothing is saved.');
      const at = req.headers['x-so-preview-at'];
      if (req.headers['x-so-preview-all'] === '1') req.soPreviewAll = true;
      else if (at) { const d = new Date(String(at)); if (!Number.isNaN(d.getTime())) now = d; }
      req.soPreview = true;
    }
    const out = await matched.r.fn({ req, res, sql, now, params: matched.params, query: req.query || {} });
    if (out === H.HANDLED) return;
    H.sendJson(res, 200, out);
  } catch (err) {
    H.sendError(res, err);
  }
};
