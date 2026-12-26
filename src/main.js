import { Actor } from 'apify';
import { runTimeMoatQuery } from './core.js';

async function safeCharge(eventName, count = 1) {
  try {
    if (typeof Actor.charge === 'function') {
      await Actor.charge({ eventName, count });
    }
  } catch (err) {
    console.log(`[PPE] Skipping charge (${eventName} x${count}) in local/non-PPE runtime: ${err?.message || err}`);
  }
}

await Actor.init();

try {
  const input = (await Actor.getInput()) || {};
  const result = await runTimeMoatQuery(input);

  const eventName = result.meta.billing_event;
  await safeCharge(eventName, 1);

  if (result.items.length > 0) {
    await Actor.pushData(result.items);
  }

  await Actor.setValue('OUTPUT', {
    ...result.meta,
    sample: result.items.slice(0, 3),
  });

  console.log(
    `[TimeMoat] mode=${result.meta.mode} matched=${result.meta.total_matched} returned=${result.meta.returned} event=${eventName}`,
  );
} finally {
  await Actor.exit();
}
