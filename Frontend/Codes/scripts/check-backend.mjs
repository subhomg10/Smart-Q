/**
 * Check that the SMART-Q API is online and publishes every REST endpoint
 * consumed by the current React application.
 *
 * Run with: npm run check:backend
 */

const baseUrl = (process.env.SMARTQ_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const requiredEndpoints = [
  ['GET', '/api/health'],
  ['POST', '/api/auth/visitor'],
  ['POST', '/api/auth/admin'],
  ['GET', '/api/push/public-key'],
  ['POST', '/api/push/subscriptions'],
  ['DELETE', '/api/push/subscriptions'],
  ['GET', '/api/services'],
  ['GET', '/api/services/{service_ref}'],
  ['GET', '/api/services/{service_ref}/queue-status'],
  ['POST', '/api/tickets'],
  ['GET', '/api/tickets/{public_id}'],
  ['GET', '/api/tickets/mine'],
  ['POST', '/api/tickets/{public_id}/cancel'],
  ['GET', '/api/admin/dashboard'],
  ['GET', '/api/admin/queues/{service_ref}'],
  ['POST', '/api/admin/queues/{service_ref}/call-next'],
  ['POST', '/api/admin/tickets/{ticket_ref}/start'],
  ['POST', '/api/admin/tickets/{ticket_ref}/complete'],
  ['POST', '/api/admin/tickets/{ticket_ref}/skip'],
  ['POST', '/api/admin/tickets/{ticket_ref}/cancel'],
  ['PATCH', '/api/admin/counters/{counter_ref}'],
];

function log(message) {
  console.log(`[SMART-Q][CHECK] ${message}`);
}

try {
  log(`Checking backend at ${baseUrl}`);
  const healthResponse = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(5000) });
  if (!healthResponse.ok) throw new Error(`Health check returned HTTP ${healthResponse.status}`);
  log('Health endpoint responded successfully.');

  const openApiResponse = await fetch(`${baseUrl}/openapi.json`, { signal: AbortSignal.timeout(5000) });
  if (!openApiResponse.ok) throw new Error(`OpenAPI returned HTTP ${openApiResponse.status}`);
  const openApi = await openApiResponse.json();
  const missing = requiredEndpoints.filter(([method, path]) => !openApi.paths?.[path]?.[method.toLowerCase()]);

  if (missing.length) {
    console.error('\nMissing endpoint definitions:');
    missing.forEach(([method, path]) => console.error(`  - ${method} ${path}`));
    process.exitCode = 1;
  } else {
    log(`All ${requiredEndpoints.length} frontend REST endpoints (including citizen push registration) are present.`);
    log('WebSocket routes: /ws/queue/{service_ref} and /ws/admin/queues/{service_ref}');
    log('Backend API contract check passed. Authentication and live queue actions are covered by the Backend pytest suite.');
  }
} catch (error) {
  console.error(`[SMART-Q][CHECK !] ${error instanceof Error ? error.message : String(error)}`);
  console.error('Start the backend first: open the Backend folder and run start-backend.bat.');
  process.exitCode = 1;
}
