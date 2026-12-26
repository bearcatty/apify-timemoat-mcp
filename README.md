# TimeMoat Historical Prices, Warranties & Supply-Chain API / MCP

Zero-proxy, zero-Playwright Apify Actor wrapping the live [TimeMoat / SupplyRadar](https://supplyradar.bearcatty.workers.dev/) historical datasets. Built on Node 20 native `fetch` with a 128 MB to 256 MB memory footprint for AI agents, MCP pipelines, and programmatic market intelligence.

## What You Can Query

1. **`anomalies`**: Daily diffs and live audits across 11 dev and AI supply-chain registries (LLM token price drops, model deprecations, registry anomalies).
2. **`market_prices`**: 2,750+ timestamped market, cloud, telco, heavy machinery, and hardware price records.
3. **`warranty_cliffs`**: 362+ structured OEM warranty and tariff traps extracted from official manufacturer PDFs with SHA-256 hashes.
4. **`catalog`**: Full index of all 47 TimeMoat datasets and 3 flagship trackers (CloudMarketDB, TourPriceDB, SLALedger).

Every returned record includes a canonical `source_url` and `verified_utc_date`.

## Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `mode` | string | `"anomalies"` | One of `anomalies`, `market_prices`, `warranty_cliffs`, `catalog`. |
| `query` | string | `""` | Case-insensitive keyword search across title, summary, brand, entity ID, and vault. |
| `radar` | string | `""` | Filter by vault or radar slug (for example `ai-model-rates`, `telco-rates`, `home-battery-warranty-pdfs`). |
| `track` | string | `""` | Filter by track (`1_supply_chain`, `2_cloud_sla`, `3_equipment_assets`, `4_travel_warranties`). |
| `brand` | string | `""` | Filter by brand, vendor, or entity name (for example `aws`, `deepseek`, `byd`). |
| `limit` | integer | `25` | Maximum records to return (`1` to `500`). |

## Pay-per-Event Pricing

| Event | Price (USD) | Trigger |
| :--- | :--- | :--- |
| `query_event` | `$0.002` | Standard query execution (`limit <= 50`). |
| `export_dataset` | `$0.01` | Bulk dataset export (`limit > 50`, up to 500 records). |

No residential proxies, no browser overhead, and predictable per-call billing.

## Example Output (`mode: "anomalies"`)

```json
{
  "mode": "anomalies",
  "id": "diff-ai-model-rates-2026-12-24-541c3661",
  "kind": "daily_diff",
  "severity": "drop",
  "vault": "ai-model-rates",
  "vault_label": "AI Model Rates",
  "entity_id": "deepseek/deepseek-v4.1-flash-1214",
  "title": "DeepSeek: DeepSeek V4.1 Flash 1214",
  "summary": "Prompt: $0.150/1M -> $0.020/1M (-86.7%) | Completion: $0.600/1M -> $0.100/1M (-83.3%)",
  "delta_badge": "-86.7%",
  "date": "2026-12-24",
  "previous_date": "2026-12-23",
  "source_url": "https://openrouter.ai/models/deepseek/deepseek-v4.1-flash-1214",
  "verified_utc_date": "2026-12-24"
}
```

## Local Development & Verification

```bash
npm install
npm test
```

## License

MIT
