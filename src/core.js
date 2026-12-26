const MCP_ENDPOINT = 'https://supplyradar.bearcatty.workers.dev/mcp';
const FALLBACK_SOURCE_URL = 'https://supplyradar.bearcatty.workers.dev/';
const USER_AGENT = 'Apify-TimeMoat-MCP/1.1 (+https://github.com/bearcatty/apify-timemoat-mcp)';

export const MODE_TOOLS = {
  summary: 'get_supply_chain_summary',
  anomalies: 'list_verified_anomalies',
  search: 'search_supply_entities',
  catalog: 'list_timemoat_catalog',
  market_prices: 'query_market_prices',
  warranty_cliffs: 'query_warranty_cliffs',
};

const VALID_CATALOG_TRACKS = new Set([
  '1_supply_chain',
  '2_cloud_sla',
  '3_equipment_assets',
  '4_travel_warranties',
]);

const VALID_MARKET_TRACKS = new Set([
  '2_cloud_sla',
  '3_equipment_assets',
  '4_travel_warranties',
]);

const VALID_WARRANTY_CATEGORIES = new Set([
  'home_battery',
  'solar_panel',
  'minisplit_hvac',
  'water_heater',
  'med_marina',
  'mountain_rail',
  'timber_stumpage',
  'boarding_school',
]);

function normStr(val) {
  return typeof val === 'string' ? val.trim().toLowerCase() : '';
}

function parseRequestedLimit(val) {
  const n = Number.parseInt(val, 10);
  if (!Number.isFinite(n)) return 25;
  return Math.max(1, Math.min(500, n));
}

function buildSearchableText(record) {
  return [
    record.id,
    record.slug,
    record.name,
    record.title,
    record.summary,
    record.description,
    record.brand,
    record.brand_or_entity,
    record.entity_id,
    record.vault,
    record.vault_label,
    record.radar,
    record.radar_label,
    record.category,
    record.track,
    Array.isArray(record.key_traps_or_rates) ? record.key_traps_or_rates.join(' ') : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function normalizeRecord(mode, raw, defaultDate) {
  const verifiedDate =
    raw.verified_utc_date ||
    raw.date ||
    defaultDate ||
    new Date().toISOString().slice(0, 10);

  const sourceUrl =
    raw.source_url ||
    raw.canonical_source_url ||
    raw.pdf_url ||
    raw.source_home ||
    raw.rss_url ||
    FALLBACK_SOURCE_URL;

  const extra = {};
  if (mode === 'anomalies' && raw.radar && !raw.vault) {
    extra.vault = raw.radar;
    if (raw.radar_label && !raw.vault_label) {
      extra.vault_label = raw.radar_label;
    }
  }

  return {
    mode,
    ...raw,
    ...extra,
    source_url: sourceUrl,
    verified_utc_date: verifiedDate,
  };
}

export async function callMcpTool(toolName, args = {}, timeoutMs = 15000) {
  const res = await fetch(MCP_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: toolName,
        arguments: args,
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`Upstream MCP HTTP ${res.status} calling ${toolName}`);
  }

  const rpc = await res.json();
  if (rpc.error) {
    throw new Error(`MCP JSON-RPC error ${rpc.error.code}: ${rpc.error.message}`);
  }

  if (rpc.result && rpc.result.structuredContent) {
    return rpc.result.structuredContent;
  }

  const text = rpc.result?.content?.[0]?.text;
  if (typeof text === 'string') {
    return JSON.parse(text);
  }
  return {};
}

export async function runTimeMoatQuery(rawInput = {}) {
  const mode = MODE_TOOLS[rawInput.mode] ? rawInput.mode : 'anomalies';
  const toolName = MODE_TOOLS[mode];
  const query = normStr(rawInput.query);
  const radar = normStr(rawInput.radar);
  const track = normStr(rawInput.track);
  const brand = normStr(rawInput.brand);
  const kind = normStr(rawInput.kind);
  const requestedLimit = parseRequestedLimit(rawInput.limit);
  const maxPerTool = mode === 'market_prices' || mode === 'warranty_cliffs' ? 40 : 50;
  const effectiveLimit = Math.min(requestedLimit, maxPerTool);

  const toolArgs = {};
  if (mode === 'anomalies') {
    if (radar) toolArgs.radar = radar;
    if (kind === 'daily_diff' || kind === 'live_audit') toolArgs.kind = kind;
    toolArgs.limit = query || brand ? 50 : effectiveLimit;
  } else if (mode === 'search') {
    toolArgs.query = query || brand || radar || 'ai';
    if (radar) toolArgs.radar = radar;
    toolArgs.limit = effectiveLimit;
  } else if (mode === 'catalog') {
    if (VALID_CATALOG_TRACKS.has(track)) toolArgs.track = track;
  } else if (mode === 'market_prices') {
    if (VALID_MARKET_TRACKS.has(track)) toolArgs.track = track;
    if (radar) toolArgs.vault = radar;
    if (query || brand) toolArgs.query = query || brand;
    toolArgs.limit = effectiveLimit;
  } else if (mode === 'warranty_cliffs') {
    if (VALID_WARRANTY_CATEGORIES.has(radar)) toolArgs.category = radar;
    if (brand) toolArgs.brand = brand;
    if (query) toolArgs.query = query;
    toolArgs.limit = effectiveLimit;
  }

  const payload = await callMcpTool(toolName, toolArgs);
  const defaultDate =
    payload.latest_snapshot_utc ||
    (typeof payload.generated_at_utc === 'string' ? payload.generated_at_utc.slice(0, 10) : '') ||
    new Date().toISOString().slice(0, 10);

  let rawItems = [];
  if (mode === 'summary') {
    rawItems = Array.isArray(payload.radars) ? payload.radars : [];
  } else if (mode === 'anomalies') {
    rawItems = Array.isArray(payload.items) ? payload.items : [];
  } else if (mode === 'search') {
    rawItems = Array.isArray(payload.results) ? payload.results : [];
  } else if (mode === 'catalog') {
    rawItems = Array.isArray(payload.datasets) ? payload.datasets : [];
  } else if (mode === 'market_prices' || mode === 'warranty_cliffs') {
    rawItems = Array.isArray(payload.records) ? payload.records : [];
  }

  let items = rawItems.map((item) => normalizeRecord(mode, item, defaultDate));

  // Local refinement when client passes extra filters beyond server-side MCP params
  if (radar && (mode === 'catalog' || mode === 'summary' || (mode === 'warranty_cliffs' && !VALID_WARRANTY_CATEGORIES.has(radar)))) {
    items = items.filter((item) => {
      const candidates = [item.vault, item.vault_label, item.radar, item.slug, item.id, item.category]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase());
      return candidates.some((c) => c.includes(radar));
    });
  }

  if (track && mode === 'catalog' && !VALID_CATALOG_TRACKS.has(track)) {
    items = items.filter((item) => normStr(item.track).includes(track));
  }

  if (brand && mode !== 'warranty_cliffs') {
    items = items.filter((item) => {
      const candidates = [item.brand, item.brand_or_entity, item.title, item.name, item.entity_id]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase());
      return candidates.some((c) => c.includes(brand));
    });
  }

  if (query && (mode === 'anomalies' || mode === 'catalog' || mode === 'summary')) {
    const tokens = query.split(/\s+/).filter(Boolean);
    items = items.filter((item) => {
      const haystack = buildSearchableText(item);
      return tokens.every((t) => haystack.includes(t));
    });
  }

  const sliced = items.slice(0, effectiveLimit);
  const totalMatched =
    typeof payload.total_matched === 'number' && items.length === rawItems.length
      ? payload.total_matched
      : items.length;
  const totalSourceRecords =
    payload.indexed_total ??
    payload.total_datasets ??
    payload.total_matched ??
    rawItems.length;

  return {
    meta: {
      mode,
      mcp_tool: toolName,
      endpoint: MCP_ENDPOINT,
      generated_at_utc: payload.generated_at_utc || null,
      latest_snapshot_utc: defaultDate || null,
      total_source_records: totalSourceRecords,
      total_matched: totalMatched,
      returned: sliced.length,
      limit: effectiveLimit,
      filters: {
        query: query || null,
        radar: radar || null,
        track: track || null,
        brand: brand || null,
      },
      billing_event: requestedLimit > 50 ? 'export_dataset' : 'query_event',
    },
    items: sliced,
  };
}
