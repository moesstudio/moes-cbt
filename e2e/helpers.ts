import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export function attachErrorGuards(page: Page): () => void {
  const errors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      errors.push(`HTTP ${res.status()} on ${res.url()}`);
    }
  });

  return () => {
    expect(errors, `Runtime errors detected:\n${errors.join("\n")}`).toEqual([]);
  };
}

export async function checkA11y(page: Page, screenName: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();

  const summary = results.violations.map(
    (v) =>
      `[${v.impact ?? "unknown"}] ${v.id}: ${v.help} (${v.nodes.length} nodes)\n` +
      v.nodes.map((n) => `  - ${n.html}\n    ${n.failureSummary}`).join("\n")
  );
  expect(
    summary,
    `Accessibility violations on ${screenName}:\n${summary.join("\n")}`
  ).toEqual([]);
}

export async function resetBrowserSession(page: Page): Promise<void> {
  await page.goto("/#/");
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
}

export async function loginAsStudent(
  page: Page,
  nis: string,
  pin: string
): Promise<void> {
  await page.goto("/#/login");
  await page.getByLabel("Nomor Induk Siswa (NIS)").fill(nis);
  await page.getByLabel("PIN / Kata Sandi").fill(pin);
  await page.getByRole("button", { name: "Masuk ke Ruang Siswa" }).click();
}

export async function loginAsStaff(
  page: Page,
  email: string,
  password: string
): Promise<void> {
  await page.goto("/#/admin-login");
  await page.getByLabel("Email atau Username Staf", { exact: true }).fill(email);
  await page.getByLabel("Kata Sandi", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Masuk ke Panel Kontrol" }).click();
}
