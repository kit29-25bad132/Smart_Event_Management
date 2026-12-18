import { expect, test } from '@playwright/test';

const questions = [
  'Find upcoming events',
  'What is the registration policy?',
  'Find events and explain the registration policy',
  'Cancel event',
  'Who won the football world cup?',
];
for (const question of questions) {
  test(`live Phase 6: ${question}`, async ({ page, request }) => {
    test.setTimeout(150_000);
    const api = process.env.E2E_BACKEND_URL ?? 'http://127.0.0.1:8001';
    const email = `phase6-live-${Date.now()}@integration.example.com`;
    const response = await request.post(`${api}/api/auth/register`, { data: { email, password: 'Phase6LivePass123!', turnstile_token: '1x00000000000000000000AA' } });
    expect(response.status()).toBe(201);
    const body = await response.json();
    await page.addInitScript((token) => localStorage.setItem('token', token), body.access_token);
    await page.goto('/ai-assistant');
    const pending = page.waitForResponse(r => r.url().endsWith('/api/agent/chat') && r.request().method() === 'POST', { timeout: 110_000 });
    await page.getByLabel('Message').fill(question);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const result = await pending;
    expect(result.status()).toBe(200);
    const answer = await result.json();
    console.log(JSON.stringify({ question, intent: answer.intent, answer: answer.final_response }));
    await expect(page.getByText(answer.final_response.split('\n')[0], { exact: true }).last()).toBeVisible();
    if (question === 'Cancel event') expect(answer.final_response).toContain('Only an administrator');
    if (question === 'What is the registration policy?') expect(answer.final_response).toContain('[S1]');
    if (question === 'Find upcoming events') expect(answer.tool_results.some((r: { events?: unknown[] }) => Array.isArray(r.events))).toBe(true);
    if (question.includes('and explain')) {
      expect(answer.intent).toBe('hybrid');
      expect(answer.tool_results.some((r: { events?: unknown[] }) => Array.isArray(r.events))).toBe(true);
      expect(answer.final_response).not.toContain('unavailable');
    }
    if (question.startsWith('Who')) {
      expect(answer.tool_results).toHaveLength(0);
      expect(answer.final_response).toContain("couldn't determine");
    }
  });
}

test('live Phase 6: policy and confirmed backend registration', async ({ page, request }) => {
  test.setTimeout(150_000);
  const api = process.env.E2E_BACKEND_URL ?? 'http://127.0.0.1:8001';
  const email = `phase6-hybrid-${Date.now()}@integration.example.com`;
  const response = await request.post(`${api}/api/auth/register`, { data: { email, password: 'Phase6LivePass123!', turnstile_token: '1x00000000000000000000AA' } });
  expect(response.status()).toBe(201);
  const { access_token } = await response.json();
  const events = await (await request.get(`${api}/api/events`)).json();
  const event = events.find((e: { title: string }) => e.title.startsWith('Browser Event'));
  expect(event, 'Run the isolated browser fixture suite first').toBeTruthy();
  await page.addInitScript((token) => localStorage.setItem('token', token), access_token);
  await page.goto('/ai-assistant');
  const pending = page.waitForResponse(r => r.url().endsWith('/api/agent/chat') && r.request().method() === 'POST', { timeout: 110_000 });
  await page.getByLabel('Message').fill(`Explain the registration policy and register me for event ${event.id}`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const result = await pending;
  const answer = await result.json();
  console.log(JSON.stringify({ question: 'policy plus registration', answer: answer.final_response }));
  expect(result.status()).toBe(200);
  expect(answer.intent).toBe('hybrid');
  expect(answer.final_response).toContain('Registration successful');
  const registrations = await (await request.get(`${api}/api/registrations/me`, { headers: { Authorization: `Bearer ${access_token}` } })).json();
  expect(registrations.some((r: { event_id: string; status: string }) => r.event_id === event.id && r.status === 'ACTIVE')).toBe(true);
  await expect(page.getByText(`Registration successful for event ${event.id}.`, { exact: true })).toBeVisible();
});
