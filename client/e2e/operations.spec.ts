import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function downloadCsv(page: Page, button: string) {
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: button, exact: true }).click();
  const path = await (await downloaded).path();
  if (!path) throw Error("CSV download unavailable");
  return readFile(path, "utf8");
}
test("directory, register, archive, audit, CSV and department controls work together", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try demo" }).click();
  await page.getByRole("button", { name: /^Administrator/ }).click();
  await page.getByRole("heading", { name: "Workforce overview" }).waitFor();
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await expect(page.locator("aside")).toHaveCSS("width", "70px");
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await page.getByRole("link", { name: "Departments", exact: true }).click();
  await page.getByRole("button", { name: "Add department" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Department name").fill("Audit group");
  await dialog.getByRole("button", { name: "Save department" }).click();
  const dept = page
    .locator("article")
    .filter({
      has: page.getByRole("heading", { name: "Audit group", exact: true }),
    });
  await dept.getByRole("button", { name: "Edit" }).click();
  await dialog.getByLabel("Department name").fill("Audit team");
  await dialog.getByRole("button", { name: "Save department" }).click();
  await page.getByRole("link", { name: "Employees", exact: true }).click();
  await page.getByRole("button", { name: "Add employee" }).click();
  const name = '- Team, "Alpha"';
  await dialog.getByLabel("Full name").fill(name);
  await dialog.getByLabel("Employee code").fill("QA-CSV");
  await dialog.getByLabel("Work email").fill("audit@example.test");
  await dialog.getByLabel("Designation").fill("Analyst");
  await dialog
    .getByRole("combobox", { name: "Department", exact: true })
    .selectOption({ label: "Audit team" });
  await dialog.getByRole("button", { name: "Save employee" }).click();
  await page.getByRole("button", { name: "Search employees" }).click();
  await dialog.getByRole("textbox").fill("QA-CSV");
  await dialog.getByRole("button", { name: "Search directory" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "QA-CSV" }),
  ).toContainText(name);
  expect(await downloadCsv(page, "CSV")).toContain('"\'- Team, ""Alpha"""');
  await page.getByRole("link", { name: "Attendance", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: "Mark", exact: true }).click();
  await dialog.getByLabel("Check in").fill("09:10");
  await dialog.getByRole("button", { name: "Save attendance" }).click();
  await expect(row).toContainText("09:10");
  await row.getByRole("button", { name: "Correct" }).click();
  await dialog.getByRole("combobox").selectOption("Absent");
  await dialog.getByLabel("Correction reason").fill("Supervisor confirmation");
  await dialog.getByRole("button", { name: "Save attendance" }).click();
  await expect(row).toContainText("Absent");
  await row.getByRole("link").click();
  await page.getByRole("button", { name: "Archive employee" }).click();
  await dialog.getByRole("button", { name: "Confirm archive" }).click();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  await expect(page.locator(".day").filter({ hasText: "Absent" })).toHaveCount(
    1,
  );
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(page.getByText("Attendance corrected")).toBeVisible();
  await expect(page.getByText("Employee archived")).toBeVisible();
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  expect(await downloadCsv(page, "Export CSV")).toContain(
    '"Date","Present","Absent","Approved leave"',
  );
});
