import { test, expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
async function enter(page: Page, role: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try demo" }).click();
  await page.getByRole("button", { name: new RegExp("^" + role) }).click();
  await expect(
    page.getByRole("heading", {
      name: role === "Employee" ? "My overview" : "Workforce overview",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Attendance trend" }),
  ).toBeVisible();
}
test("admin can restore a session, create and edit a directory record, and export", async ({
  page,
}) => {
  await enter(page, "Administrator");
  if (process.env.CAPTURE_SCREENSHOTS === "1") {
    await page.mouse.move(0, 0);
    await mkdir("../docs/screenshots", { recursive: true });
    await page.screenshot({ path: "../docs/screenshots/overview.png" });
    await page
      .locator(".workspace")
      .screenshot({ path: "public/workspace-preview.png" });
  }
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Workforce overview" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Employees", exact: true }).click();
  await page.getByRole("button", { name: "Add employee" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Full name").fill("Jordan Grey");
  await dialog.getByLabel("Employee code").fill("QA-200");
  await dialog.getByLabel("Work email").fill("jordan@example.test");
  await dialog.getByLabel("Designation").fill("Analyst");
  await dialog
    .getByRole("combobox", { name: "Department", exact: true })
    .selectOption({ label: "Operations" });
  await dialog.getByRole("button", { name: "Save employee" }).click();
  await page.getByLabel("Search directory").fill("QA-200");
  await page.getByRole("link", { name: /Jordan Grey/ }).click();
  await page.getByRole("button", { name: "Edit employee" }).click();
  await dialog.getByLabel("Designation").fill("Senior Analyst");
  await dialog.getByRole("button", { name: "Save employee" }).click();
  await expect(page.getByText("Senior Analyst · Operations")).toBeVisible();
  await page.getByRole("link", { name: "Attendance", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Attendance register" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^register-/);
  if (process.env.CAPTURE_SCREENSHOTS === "1")
    await page.screenshot({ path: "../docs/screenshots/attendance.png" });
});
test("employee mobile navigation supports personal leave submission and cancellation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, "Employee");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Leave requests" }).click();
  await page.getByRole("button", { name: "Request leave" }).click();
  const dialog = page.getByRole("dialog");
  const date = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  await dialog.getByLabel("From").fill(date);
  await dialog.getByLabel("To", { exact: true }).fill(date);
  await dialog.getByLabel("Reason").fill("Conference travel");
  await dialog.getByRole("button", { name: "Submit request" }).click();
  const row = page.getByRole("row").filter({ hasText: "Conference travel" });
  await expect(row).toContainText("Pending");
  await row.getByRole("button", { name: "Cancel" }).click();
  await dialog.getByRole("button", { name: "Confirm decision" }).click();
  await expect(row).toContainText("Cancelled");
  await page.goto("/app/employees");
  await expect(
    page.getByRole("heading", { name: "My overview" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("HR manager can approve a pending request and use scoped reports", async ({
  page,
}) => {
  await enter(page, "HR Manager");
  await page.getByRole("link", { name: "Leave requests", exact: true }).click();
  await page
    .getByRole("button", { name: "Approve", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Confirm decision" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Attendance report" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Departments", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Add department" }),
  ).toHaveCount(0);
});
