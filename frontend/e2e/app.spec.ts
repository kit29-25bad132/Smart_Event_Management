import { expect, request as requestFactory, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";

const API = process.env.E2E_BACKEND_URL ?? "http://127.0.0.1:8001";
const TURNSTILE_TEST_TOKEN = "1x00000000000000000000AA";
const REAL_TURNSTILE = process.env.E2E_REAL_TURNSTILE === "1";
const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@integration.example.com";
const adminPassword = process.env.E2E_ADMIN_PASSWORD;

async function installTurnstileFixture(context: BrowserContext) {
  if (REAL_TURNSTILE) {
    return;
  }
  await context.addInitScript((token) => {
    (window as unknown as { turnstile: unknown }).turnstile = {
      render(element: HTMLElement, options: { callback?: (value: string) => void }) {
        element.setAttribute("data-testid", "turnstile-widget");
        element.textContent = "Local Turnstile test widget";
        queueMicrotask(() => options.callback?.(token));
        return "local-e2e-widget";
      },
      reset() {},
    };
  }, TURNSTILE_TEST_TOKEN);
}

async function loginThroughUi(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await expect(page.locator('[data-turnstile-ready="true"]')).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /^Log in$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function loginThroughUiToken(browser: Browser, email: string, password: string) {
  const context = await browser.newContext();
  try {
    await installTurnstileFixture(context);
    const page = await context.newPage();
    await loginThroughUi(page, email, password);
    const token = await page.evaluate(() => localStorage.getItem("token"));
    expect(token).toBeTruthy();
    return token!;
  } finally {
    await context.close();
  }
}

async function registerThroughUi(browser: Browser, email: string, password: string) {
  const context = await browser.newContext();
  try {
    await installTurnstileFixture(context);
    const page = await context.newPage();
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("checkbox").check();
    await expect(page.locator('[data-turnstile-ready="true"]')).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    const token = await page.evaluate(() => localStorage.getItem("token"));
    expect(token).toBeTruthy();
    return token!;
  } finally {
    await context.close();
  }
}

function localDateTime(offsetHours: number) {
  const date = new Date(Date.now() + offsetHours * 3_600_000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function openContextWithToken(browser: Browser, token: string) {
  const context = await browser.newContext();
  await context.addInitScript((value) => localStorage.setItem("token", value), token);
  const page = await context.newPage();
  return { context, page };
}

async function provisionEvent(api: APIRequestContext, adminToken: string, title: string, capacity: number) {
  const headers = { Authorization: `Bearer ${adminToken}` };
  const venueResponse = await api.post("/api/venues", { headers, data: { name: `${title} Venue`, location: "Targeted E2E location", capacity: 25 } });
  expect(venueResponse.ok()).toBeTruthy();
  const venue = await venueResponse.json();
  const start = new Date(Date.now() + 48 * 3_600_000);
  const eventResponse = await api.post("/api/events", {
    headers,
    data: { title, description: "Targeted browser regression event.", venue_id: venue.id, starts_at: start.toISOString(), ends_at: new Date(+start + 2 * 3_600_000).toISOString(), capacity, status: "PUBLISHED" },
  });
  expect(eventResponse.ok()).toBeTruthy();
  return await eventResponse.json() as { id: string; title: string };
}

test.describe("Smart Event Management browser acceptance", () => {
  test("public access, authentication, admin setup, registration, persistence, review and attendance", async ({ browser }) => {
    test.skip(!adminPassword, "Set E2E_ADMIN_PASSWORD to the isolated local admin password.");
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const venueName = `Browser Venue ${suffix}`;
    const eventTitle = `Browser Event ${suffix}`;
    const userEmail = `browser-user-${suffix}@integration.example.com`;
    const userPassword = "BrowserPass123!";

    const publicContext = await browser.newContext();
    await installTurnstileFixture(publicContext);
    const publicPage = await publicContext.newPage();
    await publicPage.goto("/");
    await expect(publicPage.getByRole("link", { name: "Explore All Events" })).toBeVisible();
    await publicPage.goto("/events");
    await expect(publicPage.getByRole("textbox", { name: "Search events" })).toBeVisible();
    await publicPage.goto("/registrations");
    await expect(publicPage).toHaveURL(/\/login$/);
    await publicContext.close();

    const adminContext = await browser.newContext();
    await installTurnstileFixture(adminContext);
    const adminPage = await adminContext.newPage();
    await loginThroughUi(adminPage, adminEmail, adminPassword!);
    await expect(adminPage.getByRole("link", { name: "Admin panel" })).toBeVisible();

    await adminPage.goto("/admin/venues");
    await adminPage.getByRole("button", { name: /New venue/ }).click();
    await adminPage.getByLabel("Name").fill(venueName);
    await adminPage.getByLabel("Location").fill("Browser test location");
    await adminPage.getByLabel("Capacity").fill("25");
    await adminPage.getByRole("button", { name: "Save" }).click();
    await expect(adminPage.getByRole("status")).toContainText("Venue saved.");
    await expect(adminPage.getByText(venueName, { exact: true })).toBeVisible();

    await adminPage.goto("/admin/events");
    await adminPage.getByRole("button", { name: /New event/ }).click();
    await adminPage.getByLabel("Title").fill(eventTitle);
    await adminPage.getByLabel("Venue").selectOption({ label: venueName });
    await adminPage.getByLabel("Starts").fill(localDateTime(48));
    await adminPage.getByLabel("Ends").fill(localDateTime(50));
    await adminPage.getByRole("spinbutton", { name: "Capacity" }).fill("10");
    await adminPage.getByLabel("Description").fill("Browser acceptance event.");
    await adminPage.getByRole("button", { name: "Create event" }).click();
    await expect(adminPage.getByRole("status")).toContainText("Event created.");
    await expect(adminPage.getByText(eventTitle, { exact: true })).toBeVisible();
    await adminContext.close();

    const userContext = await browser.newContext();
    await installTurnstileFixture(userContext);
    const userPage = await userContext.newPage();
    await userPage.goto("/register");
    await expect(userPage.locator('[data-turnstile-ready="true"]')).toBeVisible({ timeout: 60_000 });
    await userPage.getByLabel("Email").fill(userEmail);
    await userPage.locator('input[name="password"]').fill(userPassword);
    await userPage.getByLabel("Confirm password").fill(userPassword);
    await userPage.getByRole("checkbox").check();
    await userPage.getByRole("button", { name: "Create account" }).click();
    await expect(userPage).toHaveURL(/\/dashboard$/);
    await expect(userPage.getByText(new RegExp(userEmail.split("@")[0]))).toBeVisible();

    await userPage.goto("/events");
    const eventCard = userPage.locator("article").filter({ hasText: eventTitle });
    await expect(eventCard).toBeVisible();
    const saveButton = eventCard.getByRole("button", { name: "Save event" });
    await saveButton.click();
    await expect(saveButton).toHaveAttribute("aria-pressed", "true");
    await userPage.reload();
    await expect(eventCard.getByRole("button", { name: "Save event" })).toHaveAttribute("aria-pressed", "true");
    await eventCard.getByRole("button", { name: "Save event" }).click();
    await expect(eventCard.getByRole("button", { name: "Save event" })).toHaveAttribute("aria-pressed", "false");

    const eventHref = await eventCard.getByRole("link", { name: eventTitle }).getAttribute("href");
    const eventId = eventHref!.split("/").pop()!;
    await eventCard.getByRole("link", { name: eventTitle }).click();
    await expect(userPage.getByRole("heading", { name: eventTitle })).toBeVisible();
    await userPage.getByRole("button", { name: "Register Now" }).click();
    await userPage.getByRole("button", { name: "Confirm free registration" }).click();
    await expect(userPage).toHaveURL(/\/registrations$/);
    let ticketCard = userPage.locator("article").filter({ hasText: eventTitle });
    await expect(ticketCard.getByText("Server ticket")).toBeVisible();
    const ticketCode = (await ticketCard.getByText(/^SE-/).first().textContent())!.trim();
    await userPage.reload();
    await expect(userPage.locator("article").filter({ hasText: ticketCode })).toBeVisible();

    const profileResponse = userPage.waitForResponse((response) => response.url().endsWith("/api/users/me") && response.status() === 200);
    await userPage.goto("/profile");
    await profileResponse;
    await userPage.getByLabel("Full name").fill("Browser User");
    await userPage.getByLabel("Phone number").fill("9876543210");
    await expect(userPage.getByLabel("Full name")).toHaveValue("Browser User");
    await userPage.getByLabel("Full name").press("Tab");
    await userPage.getByRole("button", { name: "Save changes" }).click();
    await expect(userPage.locator("form").filter({ hasText: "Personal details" }).getByRole("status")).toContainText("Profile saved.");
    await userPage.reload();
    await expect(userPage.getByLabel("Full name")).toHaveValue("Browser User");
    await expect(userPage.getByLabel("Phone number")).toHaveValue("9876543210");

    await userPage.goto("/notifications");
    await expect(userPage.getByText(new RegExp(`Your registration for ${eventTitle}`))).toBeVisible();
    await userPage.getByRole("button", { name: "Mark all read" }).click();
    await userPage.getByRole("button", { name: "Unread", exact: true }).click();
    await expect(userPage.getByText("You are all caught up.")).toBeVisible();

    await userPage.goto("/dashboard/feedback");
    const eventSelect = userPage.locator("label").filter({ hasText: "Event" }).locator("select");
    await expect(eventSelect).toContainText(eventTitle);
    await eventSelect.selectOption({ label: eventTitle });
    await expect(eventSelect).toHaveValue(eventId);
    for (const label of ["Overall experience", "Event organization", "Venue"]) {
      await userPage.getByRole("radiogroup", { name: label }).getByRole("radio", { name: "5 stars" }).click();
    }
    await userPage.getByPlaceholder("What went well? What can we improve?").fill("Great browser acceptance event.");
    await userPage.getByRole("button", { name: "Submit feedback" }).click();
    await expect(userPage.getByRole("status")).toContainText("Thank you!");
    await userPage.goto(`/events/${eventId}`);
    await expect(userPage.getByText("Great browser acceptance event.")).toBeVisible();

    await userPage.goto("/registrations");
    await userPage.getByRole("button", { name: "Cancel registration" }).click();
    await userPage.getByRole("button", { name: "Tap again to cancel" }).click();
    await expect(userPage.getByText("No tickets yet.")).toBeVisible();

    await userPage.goto("/events");
    await userPage.locator("article").filter({ hasText: eventTitle }).getByRole("link", { name: eventTitle }).click();
    await userPage.getByRole("button", { name: "Register Now" }).click();
    await userPage.getByRole("button", { name: "Confirm free registration" }).click();
    await expect(userPage).toHaveURL(/\/registrations$/);
    ticketCard = userPage.locator("article").filter({ hasText: eventTitle });
    const reactivatedTicketCode = (await ticketCard.getByText(/^SE-/).first().textContent())!.trim();

    const attendanceAdminContext = await browser.newContext();
    await installTurnstileFixture(attendanceAdminContext);
    const attendanceAdminPage = await attendanceAdminContext.newPage();
    await loginThroughUi(attendanceAdminPage, adminEmail, adminPassword!);
    await attendanceAdminPage.goto("/admin/scan");
    await attendanceAdminPage.getByLabel("Ticket code").fill(reactivatedTicketCode);
    await attendanceAdminPage.getByRole("button", { name: "Verify" }).click();
    await expect(attendanceAdminPage.getByRole("status")).toContainText("Valid ticket");
    await attendanceAdminPage.getByLabel("Ticket code").fill(reactivatedTicketCode);
    await attendanceAdminPage.getByRole("button", { name: "Verify" }).click();
    await expect(attendanceAdminPage.getByRole("status")).toContainText("already been checked in");
    await attendanceAdminPage.getByLabel("Ticket code").fill("SE-not-a-real-ticket");
    await attendanceAdminPage.getByRole("button", { name: "Verify" }).click();
    await expect(attendanceAdminPage.getByRole("status")).toContainText("Active ticket not found");
    await attendanceAdminContext.close();

    await userPage.goto("/admin/scan");
    await expect(userPage).toHaveURL(/\/dashboard$/);
    await userContext.close();
  });

  test("invalid credentials show a truthful failure", async ({ browser }) => {
    const context = await browser.newContext();
    await installTurnstileFixture(context);
    const page = await context.newPage();
    await page.goto("/login");
    await page.getByLabel("Email").fill("does-not-exist@integration.example.com");
    await page.getByLabel("Password").fill("WrongPass123!");
    await expect(page.locator('[data-turnstile-ready="true"]')).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: /^Log in$/ }).click();
    await expect(page.getByText("Invalid email or password", { exact: true })).toBeVisible();
    await context.close();
  });

  test("expired sessions are invalidated without exposing protected data", async ({ browser }) => {
    const context = await browser.newContext();
    const expired = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${Buffer.from(JSON.stringify({ sub: "00000000-0000-0000-0000-000000000000", exp: 1 })).toString("base64url")}.expired`;
    await context.addInitScript((token) => localStorage.setItem("token", token), expired);
    const page = await context.newPage();
    await page.goto("/registrations");
    await expect(page).toHaveURL(/\/login\?expired=1/);
    await expect(page.getByText("Your session expired. Please log in again.", { exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(/\/registrations$/);
    await context.close();
  });

  test("full-capacity registration reports the backend failure and creates no ticket", async ({ browser }) => {
    test.skip(!adminPassword, "Set E2E_ADMIN_PASSWORD to the isolated local admin password.");
    const api = await requestFactory.newContext({ baseURL: API });
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const adminToken = await loginThroughUiToken(browser, adminEmail, adminPassword!);
    const event = await provisionEvent(api, adminToken, `Capacity Event ${suffix}`, 1);
    const firstEmail = `capacity-first-${suffix}@integration.example.com`;
    const secondEmail = `capacity-second-${suffix}@integration.example.com`;
    const firstPassword = "CapacityPass123!";
    const secondPassword = "CapacityPass123!";
    const firstToken = await registerThroughUi(browser, firstEmail, firstPassword);
    const secondToken = await registerThroughUi(browser, secondEmail, secondPassword);

    const { context: firstContext, page: firstPage } = await openContextWithToken(browser, firstToken);
    await firstPage.goto(`/events/${event.id}`);
    await firstPage.getByRole("button", { name: "Register Now" }).click();
    await firstPage.getByRole("button", { name: "Confirm free registration" }).click();
    await expect(firstPage).toHaveURL(/\/registrations$/);
    await firstContext.close();

    const { context: secondContext, page: secondPage } = await openContextWithToken(browser, secondToken);
    await secondPage.goto(`/events/${event.id}`);
    await expect(secondPage.getByRole("heading", { name: event.title })).toBeVisible();
    await secondPage.getByRole("button", { name: "Register Now" }).click();
    await secondPage.getByRole("button", { name: "Confirm free registration" }).click();
    await expect(secondPage.getByText("Event is full", { exact: true })).toBeVisible();
    await secondPage.goto("/registrations");
    await expect(secondPage.getByText("No tickets yet.")).toBeVisible();
    const tickets = await api.get("/api/tickets/me", { headers: { Authorization: `Bearer ${secondToken}` } });
    expect(await tickets.json()).toHaveLength(0);
    await secondContext.close();
    await api.dispose();
  });

  test("frontend reports controlled backend and assistant failures without mock success", async ({ browser }) => {
    const publicContext = await browser.newContext();
    const publicPage = await publicContext.newPage();
    await publicPage.route("**/api/events*", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Controlled backend failure" }) }));
    await publicPage.goto("/events");
    await expect(publicPage.getByText("Controlled backend failure", { exact: true })).toBeVisible();
    await publicContext.close();

    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const email = `assistant-failure-${suffix}@integration.example.com`;
    const password = "AssistantPass123!";
    const userToken = await registerThroughUi(browser, email, password);
    const { context, page } = await openContextWithToken(browser, userToken);
    await page.goto("/ai-assistant");
    await page.route("**/api/agent/chat", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "Event assistant provider unavailable" } }) }));
    await page.getByLabel("Message").fill("Find upcoming events");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Event assistant provider unavailable", { exact: true })).toBeVisible();
    await expect(page.getByText(/\[S\d+\]/)).not.toBeVisible();
    await context.close();
  });

  test("canceled tickets and invalid tickets are rejected in the admin scanner", async ({ browser }) => {
    test.skip(!adminPassword, "Set E2E_ADMIN_PASSWORD to the isolated local admin password.");
    const api = await requestFactory.newContext({ baseURL: API });
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const adminToken = await loginThroughUiToken(browser, adminEmail, adminPassword!);
    const event = await provisionEvent(api, adminToken, `Canceled Ticket Event ${suffix}`, 2);
    const userEmail = `canceled-ticket-${suffix}@integration.example.com`;
    const userPassword = "CanceledPass123!";
    const userToken = await registerThroughUi(browser, userEmail, userPassword);
    const userHeaders = { Authorization: `Bearer ${userToken}` };
    const joined = await api.post(`/api/events/${event.id}/register`, { headers: userHeaders });
    expect(joined.ok()).toBeTruthy();
    const tickets = await api.get("/api/tickets/me", { headers: userHeaders });
    const ticketCode = (await tickets.json())[0].public_code as string;
    const canceled = await api.post(`/api/events/${event.id}/cancel`, { headers: { Authorization: `Bearer ${adminToken}` } });
    expect(canceled.ok()).toBeTruthy();

    const { context, page } = await openContextWithToken(browser, adminToken);
    await page.goto("/admin/scan");
    await page.getByLabel("Ticket code").fill(ticketCode);
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByRole("status")).toContainText("Active ticket not found");
    await page.getByLabel("Ticket code").fill("SE-invalid-canceled-check");
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByRole("status")).toContainText("Active ticket not found");
    await context.close();
    await api.dispose();
  });
});

test('assistant histories are isolated between accounts in the same browser', async ({ page, browser }) => {
  const suffix = Date.now();
  const tokens: string[] = [];
  for (const name of ['first', 'second']) {
    tokens.push(await registerThroughUi(browser, `history-${name}-${suffix}@integration.example.com`, 'HistoryPass123!'));
  }
  await page.goto('/');
  await page.evaluate((token) => localStorage.setItem('token', token), tokens[0]);
  await page.goto('/ai-assistant');
  await page.route('**/api/agent/chat', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ intent: null, tool_results: [], final_response: 'Private first account answer' }) }));
  await page.getByLabel('Message').fill('Private first account question');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Private first account answer', { exact: true })).toBeVisible();
  await page.evaluate((token) => localStorage.setItem('token', token), tokens[1]);
  await page.goto('/ai-assistant');
  await expect(page.getByText('No chats yet.', { exact: true })).toBeVisible();
  await expect(page.getByText('Private first account answer', { exact: true })).not.toBeVisible();
  await page.evaluate((token) => localStorage.setItem('token', token), tokens[0]);
  await page.goto('/ai-assistant');
  await expect(page.getByText('Private first account answer', { exact: true })).toBeVisible();
});
