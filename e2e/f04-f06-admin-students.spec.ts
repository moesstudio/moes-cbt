import { test, expect } from "@playwright/test";
import {
  attachErrorGuards,
  checkA11y,
  loginAsStaff,
  loginAsStudent,
  resetBrowserSession,
} from "./helpers";

test.describe("F04-F06 Admin Device Reset, Settings, Students, Rooms & Cards", () => {
  test.beforeEach(async ({ page }) => {
    await resetBrowserSession(page);
  });

  test("F04-H1 admin resets locked student device so student can login", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await expect(
      page.getByRole("heading", { name: "Ringkasan Pelaksanaan" })
    ).toBeVisible();
    await checkA11y(page, "S06 OverviewPage");

    await page.getByRole("button", { name: "Daftar Siswa" }).click();
    await expect(
      page.getByRole("heading", { name: "Daftar Siswa" })
    ).toBeVisible();
    await checkA11y(page, "S07 StudentsPage");

    // Locate locked student 2026003 (Aldi Pratama) and click Reset
    const row = page.locator("tr", { hasText: "2026003" });
    await expect(row.getByText("Terkunci")).toBeVisible();
    await row.getByRole("button", { name: "Reset" }).click();
    await expect(row.getByText("Bebas")).toBeVisible();

    // Log out as admin and verify 2026003 can log in
    await page.getByRole("button", { name: "Keluar" }).click();
    await loginAsStudent(page, "2026003", "123456");
    await expect(
      page.getByRole("heading", { name: "Daftar Ujian Aktif" })
    ).toBeVisible();

    assertNoErrors();
  });

  test("F05-H1 admin updates school name in settings and reflects on landing", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await page.goto("/#/admin-login");
    await checkA11y(page, "S05 StaffLoginPage");
    await loginAsStaff(page, "admin@moescbt.local", "admin123");

    await page.getByRole("button", { name: "Pengaturan" }).click();
    await expect(
      page.getByRole("heading", { name: "Profil Sekolah" })
    ).toBeVisible();
    await checkA11y(page, "S16 SettingsPage");

    await page.getByLabel("Nama Sekolah / Instansi").fill("SMA Moes Nusantara");
    await page
      .getByRole("button", { name: "Simpan Pengaturan Sekolah" })
      .click();
    await expect(
      page.getByText("Pengaturan sekolah berhasil disimpan.")
    ).toBeVisible();

    await page.goto("/#/");
    await expect(page.getByText("SMA Moes Nusantara")).toBeVisible();

    assertNoErrors();
  });

  test("F06-H1 & F06-N1 add student, reject duplicate NIS, verify Rooms and Cards", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await page.getByRole("button", { name: "Daftar Siswa" }).click();

    // Add new student
    await page.getByRole("button", { name: "Tambah Siswa" }).click();
    await page.getByLabel("NIS", { exact: true }).fill("2026999");
    await page.getByLabel("Nama Lengkap", { exact: true }).fill("Zaki Ramadhan");
    await page.getByLabel("Kelas", { exact: true }).fill("XII IPA 1");
    await page.getByLabel("Ruang Ujian", { exact: true }).fill("Ruang 01");
    await page.getByLabel("PIN Login", { exact: true }).fill("654321");
    await page.getByRole("button", { name: "Simpan" }).click();

    await expect(page.getByText("Zaki Ramadhan")).toBeVisible();

    // F06-N1 Duplicate NIS rejected
    await page.getByRole("button", { name: "Tambah Siswa" }).click();
    await page.getByLabel("NIS", { exact: true }).fill("2026999");
    await page.getByLabel("Nama Lengkap", { exact: true }).fill("Duplikat");
    await page.getByLabel("Kelas", { exact: true }).fill("XII IPA 1");
    await page.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText(/NIS 2026999 sudah terdaftar/i)).toBeVisible();
    await page.getByRole("button", { name: "Batal" }).click();

    // Check Rooms S08
    await page.getByRole("button", { name: "Ruang Ujian" }).click();
    await expect(
      page.getByRole("heading", { name: "Ruang 01" })
    ).toBeVisible();

    // Check Kartu Peserta S09
    await page.getByRole("button", { name: "Kartu Peserta" }).click();
    await expect(page.getByText("Zaki Ramadhan")).toBeVisible();
    await expect(page.getByText(": 654321")).toBeVisible();

    assertNoErrors();
  });

  test("Student sort, per-page selector, and template/PIN controls work cleanly", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await page.getByRole("button", { name: "Daftar Siswa" }).click();

    // Sort Nama Lengkap Z–A
    await page.getByLabel("Urutkan").selectOption("name_desc");
    await page.waitForTimeout(150);
    const firstRowTextDesc = await page.locator("tbody tr").first().innerText();

    // Sort Nama Lengkap A–Z
    await page.getByLabel("Urutkan").selectOption("name_asc");
    await page.waitForTimeout(150);
    const firstRowTextAsc = await page.locator("tbody tr").first().innerText();
    expect(firstRowTextDesc).not.toBe(firstRowTextAsc);

    // Change page size
    await page.getByLabel("Jumlah data per halaman").selectOption("50");
    await expect(page.getByLabel("Jumlah data per halaman")).toHaveValue("50");

    // Blanko / Template button is available in toolbar
    await expect(page.getByRole("button", { name: "Blanko / Template" })).toBeVisible();

    // Import Excel modal exposes auto-PIN generator option + template download
    await page.getByRole("button", { name: "Import Excel" }).click();
    await expect(
      page.getByText(/Buat PIN acak 6 digit otomatis/i)
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Download Blanko & Template/i })
    ).toBeVisible();
    await page.getByRole("button", { name: "Tutup jendela dialog" }).click();

    // Kartu Peserta exposes Urutkan & Tampilkan
    await page.getByRole("button", { name: "Kartu Peserta" }).click();
    await page.getByLabel("Urutkan").selectOption("nis_desc");
    await page.getByLabel("Tampilkan").selectOption("10");

    assertNoErrors();
  });
});
