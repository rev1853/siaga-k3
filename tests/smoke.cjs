// Run with playwright-core installed and a Chromium executable at CHROMIUM_PATH.
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { chromium } = require("playwright-core");

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    const button = name => page.getByRole("button", { name, exact: true });
    const heading = name => page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
    const switchTo = name => page.getByRole("navigation", { name: "Mode simulator" }).getByRole("link", { name }).click();
    const search = page.getByRole("searchbox", { name: "Cari tiket" });

    await page.goto(process.env.PROTOTYPE_URL || pathToFileURL(path.resolve(__dirname, "../index.html")).href);
    await heading("Pusat Kendali K3");
    assert.equal(await page.locator("tbody tr").count(), 5);
    await button("Selanjutnya").click();
    assert.match(await page.locator(".queue-footer").innerText(), /6–10 dari 12/);
    await search.fill("K3-0241");
    assert.match(await page.locator("tbody").innerText(), /Pelindung mesin longgar/);

    await switchTo("Mobile");
    await heading("Persetujuan Pemantauan Wearable");
    assert.equal(await button("Setuju dan Lanjut").isDisabled(), true);
    await page.getByRole("checkbox").check();
    await button("Setuju dan Lanjut").click();
    await heading("Persiapan Shift Pagi");
    await button("Pindai QR Area").click();
    await button("Simulasikan Pindai").click();
    await button("Area terverifikasi").waitFor();
    assert.equal(await button("Konfirmasi & Mulai Shift").isDisabled(), true);
    for (const checkbox of await page.getByRole("checkbox").all()) await checkbox.check();
    await button("Konfirmasi & Mulai Shift").click();
    await heading("Beranda Pekerja");

    await button("Lapor Kondisi Bahaya / Insiden").click();
    await page.getByLabel("Judul Singkat Temuan").fill("Uji Sinkronisasi <Press>");
    await button("Pakai Foto Contoh").click();
    await button("Pratinjau foto_pelindung_mesin.jpg").click();
    await page.getByRole("dialog").waitFor();
    await button("Tutup dialog").click();
    await button("Tinjau Laporan").click();
    await button("Mode offline").click();
    await button("Kirim Saat Online").click();
    await heading("Laporan Menunggu Sinkronisasi");
    await switchTo("Desktop");
    await search.fill("Uji Sinkronisasi");
    assert.match(await page.locator("tbody").innerText(), /Tidak ada tiket/);
    await button("Mode offline").click();
    assert.match(await page.locator("tbody").innerText(), /Uji Sinkronisasi <Press>/);
    await button("Lihat detail").click();
    await button("Verifikasi & mulai penanganan").click();
    await page.getByLabel("Isi pembaruan untuk pelapor").fill("Petugas sedang memeriksa mesin.");
    await button("Simpan & kirim pembaruan").click();
    const close = button("Tutup laporan secara resmi");
    assert.equal(await close.isDisabled(), true);
    for (const checkbox of await page.getByRole("checkbox").all()) await checkbox.check();
    await close.click();
    await page.getByText("Laporan telah selesai dan diverifikasi.").waitFor();
    await switchTo("Mobile");
    await heading("Laporan Berhasil Diterima");
    await button("Lihat Status Laporan").click();
    await page.getByText("Petugas sedang memeriksa mesin.").waitFor();
    await page.getByText("Selesai & diverifikasi").waitFor();

    await switchTo("Wearable");
    await button("Simulasikan Kelelahan").click();
    await heading("Indikasi Kelelahan");
    await button("Tombol fisik minta bantuan").click();
    await heading("Bantuan Diminta");
    await button("Buka ALT-1044 di Command Center").click();
    await heading("Permintaan bantuan pekerja");
    await button("Konfirmasi penerimaan sinyal").click();
    await button("Kirim tim medis & regu K3").click();
    await switchTo("Mobile");
    await button("Beranda").click();
    await page.getByText("Tim medis dan regu K3 sedang menuju lokasi.").waitFor();
    await switchTo("Desktop");
    await page.getByRole("radio", { name: "Pekerja telah dievakuasi ke ruang istirahat K3" }).check();
    await button("Simpan catatan & perbarui status").click();
    await page.getByText("Peringatan ini telah ditutup.").waitFor();
    await page.reload();
    await search.fill("ALT-1044");
    assert.match(await page.locator("tbody").innerText(), /Selesai/);

    await page.setViewportSize({ width: 375, height: 812 });
    for (const surface of ["Desktop", "Mobile", "Wearable"]) {
      await switchTo(surface);
      await page.waitForFunction(mode => document.querySelector('[data-mode="' + mode + '"]').getAttribute("aria-current") === "page", surface.toLowerCase());
      assert.equal(await page.evaluate(() => document.body.scrollWidth), 375);
    }
    assert.deepEqual(errors, []);
    console.log("Siaga K3 smoke test passed");
  } finally {
    await browser.close();
  }
}

test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
