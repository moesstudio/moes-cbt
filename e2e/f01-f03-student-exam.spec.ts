import { test, expect } from "@playwright/test";
import {
  attachErrorGuards,
  checkA11y,
  loginAsStudent,
  resetBrowserSession,
} from "./helpers";

test.describe("F01-F03 Student Login, Exam Execution, and Anti-Cheat", () => {
  test.beforeEach(async ({ page }) => {
    await resetBrowserSession(page);
  });

  test("F01-H1 & F01-H2 happy path login, start exam with token, logout & re-login", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    // S01 Landing
    await page.goto("/#/");
    await expect(
      page.getByRole("heading", { name: /Portal Ujian Berbasis Komputer Modern/i })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Akun Demo Siswa" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Akun Demo Admin & Pengawas" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Download Aplikasi \(\.zip\)/i })
    ).toHaveAttribute(
      "href",
      "https://github.com/moesstudio/moes-cbt/archive/refs/heads/main.zip"
    );
    await checkA11y(page, "S01 LandingPage");

    await page.getByRole("link", { name: /Masuk sebagai Siswa/i }).click();

    // S02 Student Login
    await expect(
      page.getByRole("heading", { name: "Login Peserta Ujian" })
    ).toBeVisible();
    await checkA11y(page, "S02 StudentLoginPage");

    await page.getByLabel("Nomor Induk Siswa (NIS)").fill("2026001");
    await page.getByLabel("PIN / Kata Sandi").fill("123456");
    await page.getByRole("button", { name: "Masuk ke Ruang Siswa" }).click();

    // S03 Student Dashboard
    await expect(
      page.getByRole("heading", { name: "Daftar Ujian Aktif" })
    ).toBeVisible();
    await checkA11y(page, "S03 StudentDashboardPage");

    // F01-H2 Logout releases device lock & allows re-login
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(
      page.getByRole("heading", { name: "Login Peserta Ujian" })
    ).toBeVisible();

    await loginAsStudent(page, "2026001", "123456");
    await expect(
      page.getByRole("heading", { name: "Daftar Ujian Aktif" })
    ).toBeVisible();

    // Open primary exam requiring token MOES26
    await page.getByRole("button", { name: "Mulai Ujian" }).first().click();
    await page.getByLabel("Token dari Pengawas / Admin").fill("MOES26");
    await page.getByRole("button", { name: "Verifikasi & Mulai" }).click();

    // S04 Exam Room
    await expect(
      page.getByRole("heading", { name: /Penilaian Akhir Semester/i })
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Navigasi Nomor Soal" })
    ).toBeVisible();
    await checkA11y(page, "S04 ExamRoomPage");

    assertNoErrors();
  });

  test("F01-N1, F01-N2, F01-N3 negative cases: wrong PIN, locked device, wrong token", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    // F01-N1 Wrong PIN
    await loginAsStudent(page, "2026001", "999999");
    await expect(page.getByText("Gagal Masuk")).toBeVisible();

    // F01-N2 Locked Device (2026003 is pre-locked in seed)
    await loginAsStudent(page, "2026003", "123456");
    await expect(
      page.getByText(/sedang aktif di perangkat lain/i)
    ).toBeVisible();

    // F01-N3 Wrong exam token
    await loginAsStudent(page, "2026001", "123456");
    await page.getByRole("button", { name: "Mulai Ujian" }).first().click();
    await page.getByLabel("Token dari Pengawas / Admin").fill("SALAH");
    await page.getByRole("button", { name: "Verifikasi & Mulai" }).click();
    await expect(
      page.getByRole("heading", { name: "Tidak Dapat Membuka Ujian" })
    ).toBeVisible();
    await expect(page.getByText(/Token ujian salah/i)).toBeVisible();

    assertNoErrors();
  });

  test("F02-H1 & F02-E1 answer exam, preserve deterministic order on reload, and submit", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStudent(page, "2026001", "123456");
    await page.getByRole("button", { name: "Mulai Ujian" }).first().click();
    await page.getByLabel("Token dari Pengawas / Admin").fill("MOES26");
    await page.getByRole("button", { name: "Verifikasi & Mulai" }).click();

    await expect(page.getByText("Soal 1 / 8")).toBeVisible();

    // Record question 1 text before reload
    const firstQuestionBadge = page.getByText(/Bobot:/);
    await expect(firstQuestionBadge).toBeVisible();
    const initialBody = await page.locator("section").first().innerText();

    // Answer or flag question 1, then move to question 2 to trigger server save
    const radioButtons = page.getByRole("radio");
    if ((await radioButtons.count()) > 0) {
      await radioButtons.first().click();
    } else {
      const textbox = page.getByRole("textbox");
      if ((await textbox.count()) > 0) {
        await textbox.first().fill("Jawaban Uji");
      }
    }
    await page.getByRole("button", { name: "Tandai Ragu" }).click();
    await page.getByRole("button", { name: /Selanjutnya/i }).click();
    await expect(page.getByText("Soal 2 / 8")).toBeVisible();

    // Reload mid-exam and verify deterministic question order & saved progress
    await page.reload();
    await expect(page.getByText("Soal 1 / 8")).toBeVisible();
    const reloadedBody = await page.locator("section").first().innerText();
    expect(reloadedBody.slice(0, 120)).toBe(initialBody.slice(0, 120));

    // Submit exam
    await page.getByRole("button", { name: /Kumpulkan Ujian/i }).click();
    await page.getByRole("button", { name: "Ya, Kumpulkan" }).click();

    await expect(
      page.getByRole("heading", { name: "Ujian Berhasil Dikumpulkan" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Kembali ke Dashboard Siswa" }).click();
    await expect(page.getByText("Selesai", { exact: true })).toBeVisible();

    assertNoErrors();
  });

  test("F02-E2 mobile viewport (390px) inspector & navigation", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await loginAsStudent(page, "2026001", "123456");
    await expect(
      page.getByRole("heading", { name: "Daftar Ujian Aktif" })
    ).toBeVisible();

    // Start tokenless exam (Simulasi Literasi)
    await page.getByRole("button", { name: "Mulai Ujian" }).nth(1).click();
    await expect(page.getByText("Soal 1 / 1")).toBeVisible();

    // Toggle mobile inspector button "1/1"
    await page.getByRole("button", { name: "1/1" }).click();
    await expect(
      page.getByRole("region", { name: "Navigasi Nomor Soal" })
    ).toBeVisible();

    assertNoErrors();
  });

  test("F03-H1 anti-cheat violation detection triggers auto-disqualification at max limit", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStudent(page, "2026001", "123456");
    await page.getByRole("button", { name: "Mulai Ujian" }).first().click();
    await page.getByLabel("Token dari Pengawas / Admin").fill("MOES26");
    await page.getByRole("button", { name: "Verifikasi & Mulai" }).click();
    await expect(page.getByText("Soal 1 / 8")).toBeVisible();

    // Trigger violation 1
    await page.keyboard.press("F12");
    await expect(
      page.getByRole("heading", { name: "Peringatan Anti-Nyontek" })
    ).toBeVisible();
    await expect(page.getByText("Pelanggaran ke-1 dari 3")).toBeVisible();
    await page
      .getByRole("button", { name: "Saya Mengerti, Kembali ke Ujian" })
      .click();

    // Respect 1500ms cooldown before next violation
    await page.waitForTimeout(1600);
    await page.keyboard.press("F12");
    await expect(page.getByText("Pelanggaran ke-2 dari 3")).toBeVisible();
    await page
      .getByRole("button", { name: "Saya Mengerti, Kembali ke Ujian" })
      .click();

    // 3rd violation triggers auto-disqualification
    await page.waitForTimeout(1600);
    await page.keyboard.press("F12");
    await expect(
      page.getByRole("heading", {
        name: "Ujian Dihentikan (Pelanggaran Maksimal)",
      })
    ).toBeVisible();

    assertNoErrors();
  });

  test("Dark Mode toggle switches theme, persists across reload, and restores Light Mode", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await page.goto("/");
    await page.getByRole("button", { name: "Ganti ke Mode Gelap" }).click();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).toBe("rgb(14, 16, 20)");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByRole("button", { name: "Ganti ke Mode Terang" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    assertNoErrors();
  });
});
