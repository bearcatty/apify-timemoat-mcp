import assert from 'node:assert/strict';
import { runTimeMoatQuery } from './core.js';

const MODES = ['anomalies', 'market_prices', 'warranty_cliffs', 'catalog'];

async function main() {
  const summary = [];

  for (const mode of MODES) {
    const res = await runTimeMoatQuery({ mode, limit: 5 });
    assert.ok(res.items.length > 0, `Expected non-empty results for mode=${mode}`);

    for (const item of res.items) {
      assert.ok(
        typeof item.source_url === 'string' && item.source_url.startsWith('http'),
        `Missing valid source_url in mode=${mode}`,
      );
      assert.ok(
        typeof item.verified_utc_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(item.verified_utc_date),
        `Missing valid verified_utc_date in mode=${mode}`,
      );
    }

    summary.push({
      mode,
      total_source_records: res.meta.total_source_records,
      returned: res.meta.returned,
      latest_snapshot_utc: res.meta.latest_snapshot_utc,
      sample_title:
        res.items[0].title ||
        res.items[0].name ||
        res.items[0].brand_or_entity ||
        res.items[0].id,
      sample_source_url: res.items[0].source_url,
      sample_verified_utc_date: res.items[0].verified_utc_date,
    });
  }

  // Test filtered query + bulk billing event trigger
  const filtered = await runTimeMoatQuery({
    mode: 'market_prices',
    brand: 'aws',
    limit: 60,
  });
  assert.ok(filtered.items.length > 0, 'Expected filtered aws market_prices to return records');
  assert.equal(filtered.meta.billing_event, 'export_dataset', 'Expected limit > 50 to trigger export_dataset');

  console.log(JSON.stringify({ ok: true, modes: summary, filtered_test: { matched: filtered.meta.total_matched, returned: filtered.meta.returned, billing_event: filtered.meta.billing_event } }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
