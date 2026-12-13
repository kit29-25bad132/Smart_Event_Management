import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const API = process.env.E2E_BACKEND_URL ?? "http://127.0.0.1:8001";
const TURNSTILE_TEST_TOKEN = "1x00000000000000000000AA";
const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@integration.example.com";
const adminPassword = process.env.E2E_ADMIN_PASSWORD;

async function installTurnstileFixture(context: BrowserContext) {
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
  await page.getByRole("button", { name: /^Log in$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

function localDateTime(offsetHours: number) {
  const date = new Date(Date.now() + offsetHours * 3_600_000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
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
    await adminPage.getByLabel("Capacity").fill("10");
    await adminPage.getByLabel("Description").fill("Browser acceptance event.");
    await adminPage.getByRole("button", { name: "Create event" }).click();
    await expect(adminPage.getByRole("status")).toContainText("Event created.");
    await expect(adminPage.getByText(eventTitle, { exact: true })).toBeVisible();
    await adminContext.close();

    const userContext = await browser.newContext();
    await installTurnstileFixture(userContext);
    const userPage = await userContext.newPage();
    await userPage.goto("/register");
    await expect(userPage.locator('[data-testid="turnstile-widget"]')).toBeVisible();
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
    await userPage.locator("label").filter({ hasText: "Event" }).locator("select").selectOption({ label: eventTitle });
    for (const label of ["Overall experience", "Event organization", "Venue"]) {
      await userPage.getByRole("radiogroup", { name: label }).getByRole("radio", { name: "5 stars" }).click();
    }
    await userPage.getByPlaceholder("What went well? What can we improve?").fill("Great browser acceptance event.");
    await userPage.getByRole("button", { name: "Submit feedback" }).click();
    await expect(userPage.getByRole("status")).toContainText("Thank you!");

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
    await page.getByRole("button", { name: /^Log in$/ }).click();
    await expect(page.getByText("Invalid email or password", { exact: true })).toBeVisible();
    await context.close();
  });
});
