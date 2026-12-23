import { expect } from '@playwright/test';
import { api, unique, userId } from './app.mjs';
import { readState } from './state.mjs';
import { objectId, withDb } from './mongo.mjs';

const CATEGORIES = ['application', 'database', 'network', 'security', 'infrastructure', 'other'];
const PRIORITIES = ['P1', 'P2', 'P3', 'P4'];
const SERVICES = ['Checkout API', 'Payments worker', 'Identity service', 'Search cluster'];
const PREFIX = `E2E ${unique('set')}`;

/**
 * Create incidents through the real API, then backdate their creation time in
 * the isolated database so date-range and trend checks have stable data.
 */
export async function seedIncidentSet(token, count = 30) {
  const created = [];

  for (let index = 0; index < count; index += 1) {
    const payload = {
      title: buildTitle(index),
      description: `Seed description ${index} for the phase 7C data set.`,
      category: CATEGORIES[index % CATEGORIES.length],
      affectedService: SERVICES[index % SERVICES.length],
      priority: PRIORITIES[index % PRIORITIES.length],
      assignedTo: index % 3 === 0 ? userId('engineerB') : null,
    };

    if (index === 4) {
      payload.title = `${PREFIX} Cache [v1].* failure`;
      payload.description = 'Literal punctuation search target: 100% (draft) + retry.';
      payload.affectedService = 'Cache layer';
      payload.category = 'database';
    }

    if (index === 5) {
      payload.title = `${PREFIX} Unicode notice — café ☕ rollback`;
      payload.description = 'Multi line description.\nSecond line with ünïcödé and 日本語 text.';
    }

    const response = await api('/incidents', { method: 'POST', token, body: payload });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    created.push(response.body.data.incident);
  }

  // Backdate creation times across the last ten UTC days.
  const daysAgo = (incident, index) => {
    const date = new Date(Date.now() - (index % 10) * 24 * 60 * 60 * 1000);
    date.setUTCHours(9, 30, 0, 0);
    return date;
  };

  await withDb(readState().mongoUri, async (connection) => {
    const incidents = connection.collection('incidents');
    for (const [index, incident] of created.entries()) {
      await incidents.updateOne(
        { _id: objectId(incident.id) },
        { $set: { createdAt: daysAgo(incident, index) } }
      );
    }
  });

  return { incidents: created, prefix: PREFIX };
}

function buildTitle(index) {
  const titles = [
    'Payment gateway latency above threshold',
    'Login page blank after certificate rotation',
    'Search results missing for EU tenants',
    'Kafka consumer lag on order events',
    'Database failover completed',
    'CDN cache purge delayed',
    'Auth token refresh loop',
    'Billing export job stuck',
    'Notification worker restarts',
    'Object storage timeout',
  ];
  return `${PREFIX} ${titles[index % titles.length]} #${index}`;
}

/** Read the expected dashboard numbers straight from the isolated database. */
export async function expectedDashboard() {
  return withDb(readState().mongoUri, async (connection) => {
    const incidents = connection.collection('incidents');
    const all = await incidents.find({}).toArray();
    const active = all.filter((row) => row.status !== 'resolved');
    return { all, active };
  });
}
