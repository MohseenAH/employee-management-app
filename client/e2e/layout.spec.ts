import { test, expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const widths = [360, 390, 768, 1024, 1440, 1920];
const captures = new Set([
  "landing",
  "login",
  "directory",
  "profile",
  "leaves",
  "departments",
  "reports",
  "activity",
  "calendar",
]);
const screenDir = "../docs/screenshots";

for (const [role, label] of [
  ["admin", "Administrator"],
  ["hr", "HR Manager"],
  ["employee", "Employee"],
] as const) {
  test(
    role + " pages fit all six viewport widths in both themes",
    async ({ page }) => {
      test.setTimeout(180000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/");
      await page.getByRole("button", { name: "Try demo" }).click();
      const session = page.waitForResponse(
        (r) => r.url().endsWith("/auth/demo") && r.status() === 200,
      );
      await page.getByRole("button", { name: new RegExp("^" + label) }).click();
      const person = (await (await session).json()).data.user.employee;
      const profile = "/app/employees/" + person;
      const common = [
        ["overview", "/app"],
        ["attendance", "/app/attendance"],
        ["leaves", "/app/leaves"],
        ["profile", profile],
        ["calendar", profile, "Attendance"],
        ["history", profile, "Leave history"],
        ["profile-activity", profile, "Activity"],
      ];
      const routes =
        role === "employee"
          ? common
          : [
              ...common,
              ["directory", "/app/employees"],
              ["departments", "/app/departments"],
              ["reports", "/app/reports"],
              ["activity", "/app/activity"],
            ];
      if (role === "admin")
        routes.push(
          ["landing", "/"],
          ["login", "/login"],
          ["missing", "/unavailable"],
        );
      if (process.env.CAPTURE_SCREENSHOTS === "1")
        await mkdir(screenDir, { recursive: true });
      for (const theme of ["light", "dark"]) {
        await page.goto("/app");
        const toggle = page.getByRole("button", { name: "Change theme" });
        await toggle.waitFor();
        if ((await page.locator("html").getAttribute("data-theme")) !== theme)
          await toggle.click();
        for (const [name, path, tab] of routes) {
          await page.goto(path);
          if (tab)
            await page.getByRole("button", { name: tab, exact: true }).click();
          await page.locator("h1").first().waitFor();
          await page.waitForLoadState("networkidle");
          expect(new URL(page.url()).pathname).toBe(path);
          if ((await page.locator("html").getAttribute("data-theme")) !== theme)
            errors.push(name + " lost " + theme + " theme");
          for (const width of widths) {
            await page.setViewportSize({
              width,
              height: width < 600 ? 844 : 960,
            });
            const extra = await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            );
            if (
              name === "calendar" &&
              width <= 390 &&
              (await page
                .locator(".day")
                .evaluateAll((days) =>
                  days.some((d) => d.scrollWidth > d.clientWidth + 1),
                ))
            )
              errors.push("Calendar labels clip at " + width);
            if (extra > 1)
              errors.push(
                name + " " + theme + " " + width + "px overflows by " + extra,
              );
            if (process.env.CAPTURE_SCREENSHOTS === "1" && role === "admin") {
              if (width === 1440 && theme === "light" && captures.has(name))
                await capture(page, name);
              if (width === 390 && theme === "dark" && name === "overview")
                await capture(page, "overview-mobile-dark");
            }
          }
          await expect(page.locator("main .error")).toHaveCount(0);
        }
      }
      expect(errors).toEqual([]);
    },
  );
}
async function capture(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: screenDir + "/" + name + ".png",
    animations: "disabled",
  });
}
