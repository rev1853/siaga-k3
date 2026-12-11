"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value = "") => String(value).replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const icon = name => `<span class="icon" aria-hidden="true">${name}</span>`;
const statuses = { new: "Belum ditangani", progress: "Dalam penanganan", done: "Selesai", draft: "Draf lokal", queued: "Menunggu sinkronisasi" };
const tones = { new: "blue", progress: "amber", done: "green", draft: "neutral", queued: "amber" };
const types = { hazard: "Kondisi Berbahaya", incident: "Insiden Nyata", emergency: "Darurat" };
const areaA = "Zona Press A";
const machine = areaA + " - Mesin Stamping 04";
const areas = [areaA, "Jalur Pengelasan B", "Area Logistik C"];
const categories = ["Mesin & Peralatan Bergerak", "Listrik", "Lantai Licin / Terpeleset", "Bahan Kimia", "Sirkulasi Udara"];
const ppe = [
  ["construction", "Helm Keselamatan"], ["visibility", "Kacamata Safety"],
  ["hearing", "Penutup Telinga"], ["back_hand", "Sarung Antipotong"], ["checkroom", "Sepatu Safety Baja"]
];
const checks = [
  "Saya telah mengenakan seluruh APD wajib dan dalam kondisi bugar untuk bekerja.",
  "Saya telah memeriksa sensor keselamatan dan tombol stop darurat Zona Press A."
];
const samplePhotos = [
  { src: "assets/foto-pelindung.jpg", name: "foto_pelindung_mesin.jpg" },
  { src: "assets/foto-mesin.jpg", name: "foto_mesin_press.jpg" },
  { src: "assets/foto-baut.jpg", name: "foto_baut_pengaman.jpg" }
];
const sampleNotes = "Baut pengaman di sisi kanan longgar akibat getaran operasi, berisiko terlepas saat penekanan plat.";
const sampleUpdate = "Tim pemeliharaan sedang menuju lokasi untuk memeriksa dan mengencangkan baut pelindung mesin. Operasi dihentikan sementara demi keselamatan.";
const fieldStatuses = {
  meluncur: "Petugas sedang meluncur ke lokasi",
  dievakuasi: "Pekerja telah dievakuasi ke ruang istirahat K3",
  false_alarm: "Alarm keliru terverifikasi"
};
const storageKey = "siaga-k3-simulator-v1";
const defaults = () => ({
  online: true, consent: null, shift: false, qr: false, checked: [], fatigue: false,
  watchDismissed: false, clock: 644, nextReport: 242, nextAlert: 1044,
  alerts: [{
    id: "ALT-1043", time: "10.43", reporter: "Dimas Pratama", employee: "PKWT-7712", worker: false,
    source: "wearable", fatigue: true, status: "new", log: []
  }],
  reports: [
    { id: "K3-0241", type: "hazard", title: "Pelindung mesin longgar", location: machine, category: categories[0],
      reporter: "Anonim", time: "09.12", status: "progress", worker: true, notes: sampleNotes, photos: [samplePhotos[0]],
      log: [
        { time: "09.12", title: "Laporan masuk", text: "Tiket diterima sistem Siaga K3." },
        { time: "09.18", title: "Ditinjau Petugas K3", text: "Kategori diverifikasi oleh Hendra Kurniawan." },
        { time: "09.25", title: "Dalam Penanganan", text: sampleUpdate }
      ] },
    ...[
      ["0240", "08.45", "incident", "Percikan oli panas mengenai sarung tangan", areas[1], "Rian Hidayat", "done"],
      ["0239", "07.50", "hazard", "Kabel sensor tirai optik terkelupas", areaA + " - Stamping 02", "Anonim", "progress"],
      ["0238", "07.15", "hazard", "Ceceran cairan hidrolik di lorong inspeksi", areas[2], "Agus Setiawan", "done"],
      ["0237", "07.10", "hazard", "Pembatas jalur forklift bergeser", areas[2], "Anonim", "new"],
      ["0236", "07.05", "hazard", "Penerangan panel inspeksi redup", areas[1], "Anonim", "new"],
      ["0235", "07.02", "hazard", "Rambu akses mesin sulit terlihat", areaA, "Arif Hidayat", "new"],
      ["0234", "07.01", "hazard", "Kabel ekstensi melintasi jalur pejalan kaki", areas[1], "Anonim", "progress"],
      ["0233", "07.00", "hazard", "Tutup wadah pelumas terbuka", areaA, "Anonim", "done"],
      ["0198", "07.00", "hazard", "Ceceran oli di lorong palet", areas[2], "Anonim", "done", true],
      ["0182", "07.00", "hazard", "Lampu penerangan redup di area inspeksi", areas[1], "Anonim", "done", true]
    ].map(([id, time, type, title, location, reporter, status, worker]) => ({
      id: "K3-" + id, time, type, title, location, reporter, status, worker,
      category: categories[0], photos: [], notes: "", log: status === "done" ? [{ time, title: "Selesai", text: "Penanganan diverifikasi oleh Petugas K3." }] : []
    }))
  ]
});
let state = defaults();
try { state = JSON.parse(localStorage.getItem(storageKey)) || state; } catch { /* Storage can be unavailable in local previews. */ }

const app = $("#app");
const dialog = $("#dialog");
const ui = {
  desktop: "monitor", detail: null, filter: "all", area: "", search: "", page: 0,
  mobile: state.shift ? "home" : state.consent === null ? "consent" : "shift",
  workerFilter: "all", workerDetail: null, draft: null, receipt: null
};
let toastTimer;
let uploadingDraft;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    toast("Penyimpanan browser penuh atau tidak tersedia. Perubahan berlaku selama halaman ini terbuka.");
    return false;
  }
}

function toast(message) {
  const target = $("#toast");
  clearTimeout(toastTimer);
  target.textContent = message;
  target.classList.add("visible");
  toastTimer = setTimeout(() => target.classList.remove("visible"), 4200);
}

function stamp(advance = false) {
  if (advance) state.clock += 1;
  return [Math.floor(state.clock / 60) % 24, state.clock % 60].map(n => String(n).padStart(2, "0")).join(".");
}

const mode = () => ["mobile", "wearable"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "desktop";
const workerAlert = () => state.alerts.find(alert => alert.worker && alert.status !== "done");
const findReport = id => state.reports.find(report => report.id === id);
const findAlert = id => state.alerts.find(alert => alert.id === id);
const activeAlert = () => state.alerts.find(alert => alert.status === "new") || state.alerts.find(alert => alert.status === "progress");
const button = (label, action, { kind = "secondary", symbol = "", value = "", disabled = false } = {}) =>
  `<button type="button" class="btn ${kind}" data-action="${action}" data-value="${esc(value)}"${disabled ? " disabled" : ""}>${symbol ? icon(symbol) : ""}<span>${label}</span></button>`;
const submit = (label, symbol, kind = "primary", disabled = false) =>
  `<button class="btn ${kind}" type="submit"${disabled ? " disabled" : ""}>${icon(symbol)}<span>${label}</span></button>`;
const badge = (label, tone = "neutral", symbol = "") =>
  `<span class="badge ${tone}">${symbol ? icon(symbol) : ""}${esc(label)}</span>`;
const statusBadge = item => badge(item.type === "emergency" && item.status === "new" ? "Perlu tindakan" : statuses[item.status],
  item.type === "emergency" && item.status === "new" ? "red" : tones[item.status]);
const sectionTitle = (symbol, title) => `<h2 class="section-title">${icon(symbol)}${title}</h2>`;
const check = (text, { value = "", selected = false, name = "check", symbol = "" } = {}) =>
  `<label class="check-row"><input type="checkbox" name="${name}" value="${esc(value)}"${selected ? " checked" : ""}>${symbol ? icon(symbol) : ""}<span>${text}</span></label>`;
const info = (symbol, text, tone = "blue") => `<div class="notice ${tone}">${icon(symbol)}<div>${text}</div></div>`;
const directoryLabel = "Gedung Perakitan A";

function render(focus = false) {
  const current = mode();
  document.querySelectorAll("[data-mode]").forEach(link => {
    if (link.dataset.mode === current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const connection = $("#connection");
  connection.setAttribute("aria-pressed", String(!state.online));
  connection.lastElementChild.textContent = state.online ? "Online" : "Offline";
  app.innerHTML = current === "desktop" ? desktop() : current === "mobile" ? mobile() : wearable();
  if (focus) {
    const heading = $("h1", app);
    heading?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function goDesktop(page, id = null) {
  ui.desktop = page;
  ui.detail = id;
  if (mode() !== "desktop") location.hash = "desktop";
  else render(true);
}

function goMobile(page) {
  ui.mobile = page;
  if (mode() !== "mobile") location.hash = "mobile";
  else render(true);
}

function desktop() {
  const navigation = [["monitor", "Pemantauan"], ["reports", "Laporan"], ["alerts", "Peringatan"]];
  const active = ui.desktop === "report" ? "reports" : ui.desktop === "alert" ? "alerts" : ui.desktop;
  return `<div class="desktop">
    <header class="command-bar"><div class="command-inner">
      <div class="command-brand"><span class="brand-icon icon" aria-hidden="true">health_and_safety</span>
        <div><strong>SIAGA K3</strong><span class="command-tag">COMMAND</span><small>Keselamatan Kerja Pabrik</small></div>
      </div>
      <nav aria-label="Command Center">${navigation.map(([page, name]) => `<button type="button" data-action="desktop-nav" data-value="${page}"${active === page ? ' aria-current="page"' : ""}>${name}</button>`).join("")}</nav>
      <div class="command-user">${badge(directoryLabel, "neutral", "factory")}<span class="avatar">HK</span>
        <div><strong>Hendra Kurniawan</strong><small>Petugas K3 Lapangan</small></div>
      </div>
    </div></header>
    <main class="command-main">
      ${ui.desktop === "alert" ? alertDetail(findAlert(ui.detail)) :
        ui.desktop === "report" ? reportDetail(findReport(ui.detail)) : dashboard()}
    </main>
    <footer class="command-footer"><div><span>${icon("support_agent")} Petugas jaga <strong>Hendra Kurniawan</strong><span class="footer-separator">·</span> Radio saluran 04</span>
      <span>${icon(state.online ? "sync" : "cloud_off")} ${state.online ? "Sinkronisasi simulasi " + stamp() + " WIB" : "Mode simulasi offline"}</span></div></footer>
  </div>`;
}

function dashboard() {
  const alert = activeAlert();
  const activeCount = state.alerts.filter(item => item.status !== "done" && item.status !== "queued").length;
  const filtered = queueBase();
  const headings = { monitor: "Pusat Kendali K3", reports: "Laporan Keselamatan", alerts: "Peringatan Darurat" };
  return `<div class="dashboard-heading">
    <div><p class="eyebrow">${icon("factory")} ${directoryLabel}</p><h1 tabindex="-1">${headings[ui.desktop]}</h1>
      <p>${ui.desktop === "monitor" ? "Pantau laporan bahaya dan kondisi darurat pada shift aktif." :
        ui.desktop === "reports" ? "Verifikasi temuan dan pantau tindak lanjut laporan pekerja." : "Tinjau dan tangani permintaan bantuan dari lapangan."}</p></div>
    <div class="shift-badge"><span class="dot"></span><span><strong>Shift 1 · Pagi</strong><small>07.00 – 15.00 WIB</small></span></div>
  </div>
  ${ui.desktop !== "reports" ? `<section class="alert-banner ${alert ? "" : "clear"}" aria-label="Peringatan prioritas">
    <div class="alert-emblem">${icon(alert ? "emergency_home" : "verified_user")}</div>
    <div class="alert-copy"><div class="alert-title">${badge(alert ? "Darurat tinggi" : "Aman", alert ? "red filled" : "green")}<h2>${alert ? "Permintaan bantuan aktif" : "Tidak ada bantuan darurat aktif"}</h2></div>
    <p>${alert ? `Sinyal bantuan diterima dari ${alert.source === "wearable" ? "unit wearable" : "aplikasi mobile"} pekerja.` : "Permintaan bantuan baru akan tampil di antrean."}</p>
    ${alert ? `<div class="alert-meta"><span>${icon("person")} ${esc(alert.reporter)} (${esc(alert.employee)})</span>
      <span>${icon("location_on")} Zona Press A · Lini Stamping 04</span><span>${icon("schedule")} ${alert.time} WIB</span></div>` : ""}</div>
    ${alert ? button("Buka peringatan", "open-alert", { kind: "danger", symbol: "arrow_forward", value: alert.id }) : ""}
  </section>` : ""}
  <section class="overview" aria-label="Ringkasan antrean">
    ${[["all", "Total antrean", "list_alt"], ["new", "Belum ditangani", "pending_actions"], ["progress", "Dalam penanganan", "engineering"], ["done", "Selesai", "task_alt"]].map(([key, label, symbol]) =>
      `<button type="button" class="overview-card" data-action="queue-filter" data-value="${key}" aria-pressed="${ui.filter === key}">
        <span class="overview-icon ${key}">${icon(symbol)}</span><span><small>${label}</small><strong>${key === "all" ? filtered.length : filtered.filter(x => x.status === key).length}</strong></span>
      </button>`).join("")}
  </section>
  <section class="queue-section" aria-label="Antrean penanganan">
    <div class="queue-heading"><div><h2>Antrean penanganan</h2><p>${ui.desktop === "alerts" ? activeCount + " peringatan aktif pada shift ini" : "Laporan dan peringatan lapangan pada shift aktif"}</p></div>
      ${badge("Darurat → Insiden → Kondisi berbahaya", "neutral", "low_priority")}</div>
    <div class="queue panel">
      <div class="queue-tools"><div class="segments" aria-label="Status penanganan">
        ${[["all", "Semua"], ["new", "Belum ditangani"], ["progress", "Dalam penanganan"], ["done", "Selesai"]].map(([key, label]) =>
          `<button type="button" data-action="queue-filter" data-value="${key}" aria-pressed="${ui.filter === key}">${label}</button>`).join("")}
      </div><div class="queue-inputs">
        <select id="queue-area" aria-label="Pilih area operasional"><option value="">Semua area kerja</option>${areas.map(area => `<option${area === ui.area ? " selected" : ""}>${area}</option>`).join("")}</select>
        <label class="search">${icon("search")}<input id="queue-search" type="search" aria-label="Cari tiket" placeholder="Cari ID, pelapor, atau mesin" value="${esc(ui.search)}"></label>
      </div></div>
      <div id="queue-results">${queueResults()}</div>
    </div>
  </section>`;
}

function queueBase() {
  const reports = state.reports.filter(item => item.status !== "draft" && item.status !== "queued");
  const alerts = state.alerts.filter(item => item.status !== "queued").map(item => ({
    ...item, type: "emergency", title: "Permintaan bantuan darurat manual", location: machine
  }));
  const orderedReports = [...reports.filter(item => item.type === "incident"), ...reports.filter(item => item.type === "hazard")];
  if (ui.desktop === "reports") return orderedReports;
  if (ui.desktop === "alerts") return alerts;
  return [...alerts, ...orderedReports];
}

function queueResults() {
  const query = ui.search.trim().toLowerCase();
  const rows = queueBase().filter(row => (ui.filter === "all" || row.status === ui.filter) &&
    (!ui.area || row.location.startsWith(ui.area)) &&
    [row.id, row.title, row.reporter, row.location].some(value => value.toLowerCase().includes(query)));
  const pageSize = 5;
  const first = ui.page * pageSize;
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="Tabel antrean keselamatan"><table>
    <thead><tr>${["ID TIKET", "WAKTU", "TINGKAT BAHAYA", "KATEGORI & JUDUL", "LOKASI FISIK", "PELAPOR", "STATUS", "AKSI"].map(name => `<th scope="col">${name}</th>`).join("")}</tr></thead>
    <tbody>${rows.slice(first, first + pageSize).map(row => `<tr${row.type === "emergency" && row.status !== "done" ? ' class="critical-row"' : ""}>
      <td class="ticket-id">${row.id}</td><td class="nowrap">${row.time} WIB</td><td>${badge(types[row.type],
        row.type === "emergency" ? "red filled" : row.type === "incident" ? "red" : "amber",
        row.type === "hazard" ? "warning" : "emergency_home")}</td>
      <td><strong>${esc(row.title)}</strong></td><td>${esc(row.location)}</td><td>${row.reporter === "Anonim" ? "<em>Anonim</em>" : esc(row.reporter)}</td>
      <td>${statusBadge(row)}</td><td>${button(row.type === "emergency" && row.status === "new" ? "Tangani" : "Lihat detail",
        row.type === "emergency" ? "open-alert" : "open-report", { kind: row.type === "emergency" && row.status === "new" ? "danger compact" : "secondary compact", value: row.id })}</td>
    </tr>`).join("") || '<tr><td class="empty-table" colspan="8">Tidak ada tiket yang sesuai dengan filter.</td></tr>'}</tbody>
  </table></div>
  <div class="queue-footer"><span aria-live="polite">${rows.length ? `Menampilkan ${first + 1}–${Math.min(first + pageSize, rows.length)} dari ${rows.length} tiket` : "0 tiket"}</span>
    <div>${button("Sebelumnya", "queue-page", { kind: "secondary compact", value: -1, disabled: ui.page === 0 })}
      ${button("Selanjutnya", "queue-page", { kind: "secondary compact", value: 1, disabled: first + pageSize >= rows.length })}</div></div>`;
}

const detailBack = (label, target) => `<div class="breadcrumb">${button("Kembali ke antrean", "desktop-nav", { kind: "plain", symbol: "arrow_back", value: target })}<span>/</span><span>${label}</span></div>`;
const timeline = logs => logs.length ? `<ol class="timeline">${logs.map(({ time, title, text }) =>
  `<li><div><strong>${esc(title)}</strong><time>${time} WIB</time></div>${text ? `<p>${esc(text)}</p>` : ""}</li>`).join("")}</ol>` :
  '<p class="muted">Belum ada tindakan yang dicatat.</p>';
const meta = (label, value) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
const alertSource = alert => alert.source === "wearable" ? "Tombol fisik SmartBand K3-W12" : "Tombol bantuan aplikasi pekerja";

function alertDetail(alert) {
  return `${detailBack(alert.id, "alerts")}
  <div class="detail-heading panel emergency-heading">
    <div><p class="eyebrow">${icon("emergency_home")} Peringatan darurat · ${alert.id}</p>
      <h1 tabindex="-1">Permintaan bantuan pekerja</h1><p>${esc(alert.reporter)} · ${esc(alert.employee)} · Zona Press A</p></div>
    <div class="detail-status">${statusBadge({ ...alert, type: "emergency" })}<small>Diterima ${alert.time} WIB</small></div>
  </div>
  <div class="detail-grid">
    <div class="stack">
      <section class="panel section-panel">${sectionTitle("sensors", "Pemicu bantuan darurat")}
        <dl class="meta-grid">${meta("Sumber sinyal", alertSource(alert))}${meta("Waktu sinyal", alert.time + " WIB")}
          ${meta("Lokasi tugas", machine)}${meta("Supervisor shift", "Agus Prasetyo · Radio 04")}</dl>
      </section>
      ${alert.fatigue ? `<section class="panel section-panel">${sectionTitle("monitor_heart", "Telemetri Sensor Wearable")}
        <div class="row-between wrap"><strong>Modul Telemetri K3-W12</strong>${badge("Indikasi Kelelahan", "amber", "warning")}</div>
        <p>Detak jantung meningkat lebih lama dari biasanya.</p>
        ${info("privacy_tip", "Indikasi sensor perlu diverifikasi langsung oleh Petugas K3. Data ini disimulasikan.")}</section>` : ""}
      <section class="panel section-panel">${sectionTitle("history", "Log tindakan Petugas K3")}${timeline(alert.log)}</section>
      <section class="panel section-panel"><div class="row-between wrap"><div><h2>Temuan terkait di Zona Press A</h2><p>K3-0241 · Pelindung mesin longgar</p></div>
        ${button("Periksa laporan", "open-report", { value: "K3-0241" })}</div></section>
    </div>
    <div class="stack">
      <section class="panel section-panel">${sectionTitle("emergency", "Tindakan Lapangan")}
        ${button("Konfirmasi penerimaan sinyal", "alert-step", { kind: "primary", symbol: "check_circle", value: "ack", disabled: alert.status === "done" || alert.ack })}
        ${button("Kirim tim medis & regu K3", "alert-step", { kind: "danger", symbol: "medical_services", value: "dispatch", disabled: alert.status === "done" || alert.dispatch })}
        ${button("Panggil pekerja via radio (Saluran 04)", "alert-step", { symbol: "settings_input_antenna", value: "radio", disabled: alert.status === "done" })}
      </section>
      <form class="panel section-panel" data-form="alert-update">${sectionTitle("edit_note", "Pembaruan Situasi Lapangan")}
        ${alert.status === "done" ? info("task_alt", "Peringatan ini telah ditutup.", "green") : `
          <fieldset><legend>Status di lokasi</legend>${Object.entries(fieldStatuses).map(([key, label]) => `<label class="check-row">
            <input type="radio" name="fieldStatus" value="${key}"${alert.fieldStatus === key ? " checked" : ""} required><span>${label}</span></label>`).join("")}</fieldset>
          <label class="field">Catatan Penanganan Lapangan<textarea name="note" maxlength="500" placeholder="Tuliskan tindakan penanganan darurat…"></textarea></label>
          ${submit("Simpan catatan & perbarui status", "save")}`}</form>
    </div>
  </div>`;
}

function reportDetail(report) {
  const active = report.status !== "done";
  return `${detailBack(report.id, "reports")}
  <div class="detail-heading panel">
    <div><p class="eyebrow">${icon("assignment")} Tiket operasional K3 · ${report.id}</p>
      <h1 tabindex="-1">${esc(report.title)}</h1><p>${esc(report.location)} · ${esc(report.reporter)}</p></div>
    <div class="detail-status">${statusBadge(report)}${badge(types[report.type], report.type === "incident" ? "red" : "amber")}</div>
  </div>
  <div class="detail-grid">
    <div class="stack">
      <section class="panel section-panel">${sectionTitle("fact_check", "Informasi Laporan Lapangan")}
        <dl class="meta-grid">${meta("Lokasi spesifik", report.location)}${meta("Kategori bahaya", report.category)}
          ${meta("Waktu diterima", report.time + " WIB")}${meta("Pelapor", report.reporter)}</dl>
        ${info("notes", "<strong>Catatan dari pelapor</strong><p>" + (esc(report.notes) || "Tidak ada catatan.") + "</p>")}
        ${report.photos.length ? `<h3>Bukti Lapangan</h3>${photoList(report.photos, "officer")}` : ""}
      </section>
      <section class="panel section-panel">${sectionTitle("history", "Riwayat Perkembangan & Tindakan")}${timeline(report.log)}</section>
      ${active ? `<form class="panel section-panel" data-form="report-update">
        ${sectionTitle("send", "Kirim Pembaruan ke Aplikasi Pekerja")}
        <label class="field">Isi pembaruan untuk pelapor<textarea name="note" maxlength="500" required placeholder="Tuliskan perkembangan penanganan…"></textarea></label>
        ${submit("Simpan & kirim pembaruan", "send")}
      </form>` : ""}
    </div>
    <div class="stack">
      <section class="panel section-panel">${sectionTitle("engineering", "Kontrol Penugasan")}
        <dl class="meta-grid single">${meta("Tim penanganan", "Tim Pemeliharaan Mekanik")}${meta("Estimasi perbaikan", "30 menit")}
        ${meta("Petugas penanggung jawab", "Hendra Kurniawan")}</dl>
        ${active ? `${report.status === "new" ? button("Verifikasi & mulai penanganan", "report-step", { kind: "primary", symbol: "verified", value: "verify" }) : ""}
          ${button("Hubungi tim (Radio Ch. 02)", "report-step", { symbol: "settings_input_antenna", value: "radio" })}
          ${button("Eskalasi ke manajer pabrik", "report-step", { symbol: "north_east", value: "escalate" })}` : ""}
      </section>
      <form class="panel section-panel" data-form="close-report">${sectionTitle("assignment_turned_in", "Penutupan Tiket")}
        ${active ? `<p>Verifikasi kedua persyaratan sebelum menutup tiket.</p>
          ${check("Tim pemeliharaan telah memverifikasi perbaikan sesuai prosedur area.", { value: "repair" })}
          ${check("Pengujian fungsi keselamatan telah selesai dan hasilnya diverifikasi.", { value: "test" })}
          <label class="field">Catatan teknis<textarea name="note" maxlength="500" placeholder="Tuliskan hasil verifikasi…"></textarea></label>
          ${submit("Tutup laporan secara resmi", "lock", "primary", true)}` :
          info("task_alt", "Laporan telah selesai dan diverifikasi.", "green")}
      </form>
    </div>
  </div>`;
}

const phoneTitles = {
  consent: "Izin Perangkat", shift: "Mulai Shift", home: "Beranda",
  form: "Buat Laporan Bahaya", review: "Tinjau Laporan", receipt: "Laporan Diterima",
  reports: "Laporan Saya", "worker-report": "Status Laporan", settings: "Pengaturan"
};

function mobile() {
  const phoneViews = {
    consent: phoneConsent, shift: phoneShift, home: phoneHome, form: phoneForm,
    review: phoneReview, receipt: phoneReceipt, reports: phoneReports,
    "worker-report": phoneReportDetail, settings: phoneSettings
  };
  const back = { form: "home", review: "form", "worker-report": "reports" }[ui.mobile];
  const hasNav = ["home", "reports", "worker-report", "settings"].includes(ui.mobile);
  return `<main class="device-stage phone-stage">
    <div class="phone" aria-label="Simulator aplikasi pekerja">
      <div class="phone-status"><span>${stamp().replace(".", ":")}</span><span>${icon(state.online ? "signal_cellular_alt" : "signal_cellular_off")}${icon("battery_full")}</span></div>
      <header class="phone-header">
        ${back ? `<button type="button" class="phone-back" data-action="mobile-nav" data-value="${back}" aria-label="Kembali">${icon("arrow_back")}</button>` :
          '<span class="brand-icon icon" aria-hidden="true">health_and_safety</span>'}
        <div><small>SIAGA K3</small><strong>${phoneTitles[ui.mobile]}</strong></div>
        ${state.shift ? badge("Shift 1", "green") : ""}
      </header>
      <div class="phone-content" data-view="${ui.mobile}" tabindex="0" role="region" aria-label="Layar ponsel">${phoneViews[ui.mobile]()}</div>
      ${ui.mobile === "consent" ? `<form class="phone-flow phone-consent-actions" data-form="consent">
        ${check("Saya menyetujui pemantauan sensor wearable selama shift.", { value: "consent" })}
        ${submit("Setuju dan Lanjut", "arrow_forward", "primary", true)}
        ${button("Lewati Pemantauan (Tanpa Sensor)", "consent-skip")}
      </form>` : ""}
      ${hasNav ? `<nav class="phone-nav" aria-label="Aplikasi pekerja">
        ${[["home", "home", "Beranda"], ["reports", "assignment", "Laporan Saya"], ["settings", "settings", "Pengaturan"]].map(([page, symbol, label]) =>
          `<button type="button" data-action="mobile-nav" data-value="${page}"${(ui.mobile === page || (page === "reports" && ui.mobile === "worker-report")) ? ' aria-current="page"' : ""}>${icon(symbol)}<span>${label}</span></button>`).join("")}</nav>` : ""}
      <div class="home-indicator" aria-hidden="true"></div>
    </div>
    <aside class="device-aside">
      <p class="eyebrow">${icon("smartphone")} Simulator aplikasi pekerja</p>
      <h2>Aplikasi Pekerja</h2>
      <p>Jalankan persiapan shift, kirim laporan bahaya, lalu lihat tindak lanjut dari Command Center.</p>
      <div class="device-identity"><span class="avatar">BS</span><div><strong>Budi Santoso</strong><small>PKWT-8841 · Zona Press A</small></div></div>
      <ol class="scenario-steps">${[
        ["Izin pemantauan", state.consent !== null, ui.mobile === "consent"],
        ["Persiapan shift", state.shift, ui.mobile === "shift"],
        ["Laporan & bantuan", state.reports.some(report => report.worker && Number(report.id.slice(3)) >= 242 && report.status !== "draft") || state.alerts.some(alert => alert.worker), state.shift]
      ].map(([label, complete, active]) => `<li class="${complete ? "complete" : active ? "current" : ""}">${icon(complete ? "check_circle" : active ? "radio_button_checked" : "radio_button_unchecked")}${label}</li>`).join("")}</ol>
      <div class="device-links"><a href="#desktop">${icon("desktop_windows")} Buka Command Center ${icon("arrow_forward")}</a>
        <a href="#wearable">${icon("watch")} Buka wearable ${icon("arrow_forward")}</a></div>
    </aside>
  </main>`;
}

function phoneConsent() {
  return `<div class="phone-hero"><span class="hero-icon">${icon("monitor_heart")}</span>
    <p class="eyebrow">Modul Sensor Siaga K3</p><h1 tabindex="-1">Persetujuan Pemantauan Wearable</h1>
    <p>Aktifkan pemantauan untuk menerima peringatan keselamatan selama bekerja.</p></div>
  <section class="panel phone-card">${sectionTitle("privacy_tip", "Penggunaan Data")}
    <ul class="info-list">
      <li>${icon("monitor_heart")}<div><strong>Data yang dipantau</strong><p>Detak jantung dan pola gerak untuk indikasi dini kelelahan atau kejadian jatuh.</p></div></li>
      <li>${icon("location_on")}<div><strong>Batas pemantauan</strong><p>Selama shift aktif di area kerja yang Anda pilih.</p></div></li>
      <li>${icon("lock")}<div><strong>Akses petugas</strong><p>Petugas K3 melihat status yang relevan. Saat darurat, nama dan area Anda diteruskan.</p></div></li>
    </ul>
  </section>
  ${info("verified_user", "<strong>Jaminan Hak Pekerja</strong><p>Data sensor digunakan untuk keselamatan kerja. Data dikecualikan dari evaluasi kinerja dan keputusan upah.</p>", "green")}`;
}

function phoneShift() {
  return `<div class="phone-title"><p class="eyebrow">Log kerja lapangan · Zona A</p>
    <h1 tabindex="-1">Persiapan Shift Pagi</h1><p>07.00 – 15.00 WIB</p></div>
  <section class="panel phone-card">
    <div class="row-between"><div><small class="muted">Lokasi Tugas</small><h2>Zona Press A</h2><p>Unit 04 · Lini Stamping Cepat</p></div>${badge("Risiko Tinggi", "amber", "warning")}</div>
    ${button(state.qr ? "Area terverifikasi" : "Pindai QR Area", "scan", { kind: state.qr ? "secondary" : "primary", symbol: state.qr ? "verified" : "qr_code_scanner" })}
    ${info("warning", "Mesin press hidrolik, bahaya jepitan logam, dan kebisingan.", "amber")}
  </section>
  <form class="phone-flow" data-form="shift">
    <fieldset class="panel phone-card"><legend>Kewajiban APD Terverifikasi</legend>
      ${ppe.map(([symbol, label], i) => check(label, { value: i, selected: state.checked.includes(String(i)), name: "shift-check", symbol })).join("")}
    </fieldset>
    <section class="panel phone-card">${sectionTitle("fact_check", "Prosedur Singkat Mesin")}
      <ol class="procedure"><li>Periksa tombol stop darurat sesuai SOP area.</li><li>Pastikan sensor tirai cahaya siap digunakan.</li><li>Lakukan pemeriksaan akhir area kerja.</li></ol></section>
    ${checks.map((label, i) => check(label, { value: i + ppe.length, selected: state.checked.includes(String(i + ppe.length)), name: "shift-check" })).join("")}
    ${submit("Konfirmasi & Mulai Shift", "play_arrow", "primary", state.checked.length !== ppe.length + checks.length)}
  </form>`;
}

function workerAlertNotice(alert) {
  if (!alert) return "";
  const message = alert.status === "queued" ? "Permintaan menunggu koneksi." :
    alert.fieldStatus ? fieldStatuses[alert.fieldStatus] :
    alert.dispatch ? "Tim medis dan regu K3 sedang menuju lokasi." :
    alert.ack ? "Petugas K3 telah mengonfirmasi permintaan." : "Permintaan terkirim ke Petugas K3.";
  return info("emergency_home", `<strong>Bantuan Diminta · ${alert.id}</strong><p>${message}</p>`, "red");
}

function phoneHome() {
  const latest = state.reports.find(item => item.worker && item.status !== "draft");
  const alert = workerAlert();
  const latestAlert = state.alerts.find(item => item.worker);
  return `<h1 class="sr-only" tabindex="-1">Beranda Pekerja</h1>
  <section class="panel phone-card">${badge("Shift Aktif · Pagi (07.00 – 15.00)", "green", "schedule")}
    <h2>Zona Press A · Jalur Produksi 2</h2><p>Budi Santoso · PKWT-8841</p></section>
  ${workerAlertNotice(alert) || (latestAlert?.status === "done" ? info("task_alt", "<strong>Penanganan bantuan selesai</strong><p>" + fieldStatuses[latestAlert.fieldStatus] + "</p>", "green") : "")}
  <section class="panel phone-card">
    <div class="row-between"><div>${sectionTitle("watch", "Telemetri Lapangan")}<p>SmartBand K3-W12</p></div>
    ${badge(state.consent ? (state.online ? "Terhubung" : "Offline") : "Sensor nonaktif", state.consent && state.online ? "green" : "neutral")}</div>
    ${state.consent ? `<div class="vitals">
      <div>${icon("favorite")}<strong>${state.fatigue ? 112 : 78}</strong><small>Detak / mnt</small></div>
      <div>${icon("device_thermostat")}<strong>36.6°</strong><small>Suhu Tubuh</small></div>
      <div>${icon("directions_walk")}<strong>Normal</strong><small>Aktivitas</small></div>
    </div><p>Status wearable · <strong>${state.fatigue ? "Waspada" : "Aman"}</strong></p>` : "<p>Pemantauan dapat diaktifkan melalui Pengaturan.</p>"}
  </section>
  <div class="plant-photo"><span>${icon("shield_with_heart")} 184 hari tanpa kecelakaan di Gedung Perakitan A</span></div>
  ${button("Lapor Kondisi Bahaya / Insiden", "new-report", { kind: "primary", symbol: "assignment_late" })}
  ${button(alert ? "Bantuan Sedang Diproses" : "Minta Bantuan Darurat", "mobile-sos", { kind: "danger", symbol: "emergency", disabled: Boolean(alert) })}
  <section class="panel phone-card">${sectionTitle("fact_check", "Pemeriksaan & Pantauan Shift")}
    <div class="row-between"><strong>Pemeriksaan Keselamatan</strong>${badge("Selesai", "green")}</div>
    <p>APD dan prosedur keselamatan telah dikonfirmasi.</p>
    ${latest ? button("Lihat laporan terbaru", "worker-report", { value: latest.id, symbol: "assignment" }) : ""}
  </section>
  <section class="panel phone-card">${sectionTitle("support_agent", "Pengawas K3 Bertugas")}
    <strong>Hendra Kurniawan</strong><p>Pos Utama Gedung A · Radio Saluran 04</p>
    ${button("Hubungi Petugas K3", "worker-radio", { symbol: "settings_input_antenna" })}
  </section>`;
}

const freshDraft = () => ({ type: "hazard", title: "Pelindung mesin longgar", location: machine,
  category: categories[0], notes: "", photos: [], identity: "anonymous" });

function phoneForm() {
  const draft = ui.draft;
  const loading = uploadingDraft === draft;
  return `<div class="phone-title"><div class="row-between"><p class="eyebrow">Shift 1 · 07.00 – 15.00 WIB</p>
    ${state.online ? "" : badge("Mode Offline", "amber", "cloud_off")}</div><h1 tabindex="-1">Buat Laporan Bahaya</h1></div>
  <form class="phone-flow" data-form="report-review">
    <fieldset><legend>Tipe Pelaporan</legend><div class="type-choices">
      ${[["hazard", "warning", "Near-miss / Potensi"], ["incident", "emergency", "Kecelakaan / Cedera"]].map(([type, symbol, caption]) =>
        `<label><input type="radio" name="type" value="${type}"${draft.type === type ? " checked" : ""}>
          ${icon(symbol)}<strong>${types[type]}</strong><small>${caption}</small></label>`).join("")}
    </div></fieldset>
    <div id="incident-message"${draft.type === "hazard" ? " hidden" : ""}>${info("emergency",
      "Untuk kondisi yang membutuhkan bantuan segera, gunakan tombol Minta Bantuan Darurat di Beranda.", "red")}</div>
    <label class="field">Lokasi / Area<input name="location" value="${esc(draft.location)}" maxlength="100" required></label>
    <label class="field">Kategori Bahaya<select name="category" required><option value="">Pilih kategori</option>
      ${categories.map(category => `<option${draft.category === category ? " selected" : ""}>${esc(category)}</option>`).join("")}</select></label>
    <label class="field">Judul Singkat Temuan<input name="title" value="${esc(draft.title)}" maxlength="100" required></label>
    <fieldset><legend>Foto Bukti <small class="muted">Opsional · Maks. 3</small></legend>
      <div class="photo-controls">
        <label class="btn secondary file-button">${icon("add_a_photo")}<span>${loading ? "Memuat Foto…" : "Pilih Foto"}</span><input type="file" id="photos" accept="image/*" multiple${loading || draft.photos.length >= 3 ? " disabled" : ""}></label>
        ${button("Pakai Foto Contoh", "sample-photo", { symbol: "photo_library", disabled: loading || draft.photos.length >= 3 || samplePhotos.every(sample => draft.photos.some(photo => photo.src === sample.src)) })}
      </div>
      ${photoList(draft.photos, "draft")}
    </fieldset>
    <label class="field">Catatan Tambahan<textarea name="notes" rows="3" maxlength="500" placeholder="Tuliskan rincian kondisi bahaya…">${esc(draft.notes)}</textarea></label>
    ${submit("Tinjau Laporan", "arrow_forward", "primary", loading)}
  </form>`;
}

function photoList(photos, context) {
  return photos.length ? `<div class="photo-list">${photos.map((photo, index) => `<div class="photo-item">
    <button type="button" data-action="photo-preview" data-value="${context}:${index}" aria-label="Pratinjau ${esc(photo.name)}"><img src="${esc(photo.src)}" alt=""></button>
    ${context === "draft" ? `<button class="remove-photo" type="button" data-action="remove-photo" data-value="${index}" aria-label="Hapus ${esc(photo.name)}">${icon("close")}</button>` : ""}
  </div>`).join("")}</div>` : "";
}

function phoneReview() {
  const draft = ui.draft;
  const incident = draft.type === "incident";
  return `<div class="phone-title"><p class="eyebrow">Draf Lokal · Belum Terkirim</p><h1 tabindex="-1">Tinjau Laporan</h1></div>
    ${state.online ? "" : info("cloud_off", "Mode offline aktif. Laporan dalam antrean akan terkirim saat koneksi pulih.", "amber")}
    <section class="panel phone-card">${sectionTitle("summarize", "Ringkasan Laporan Bahaya")}
      ${badge(types[draft.type], incident ? "red" : "amber")}
      <dl class="meta-grid single">${meta("Lokasi Fisik", draft.location)}${meta("Kategori Risiko", draft.category)}
        ${meta("Judul Temuan", draft.title)}${meta("Deskripsi & Catatan Lapangan", draft.notes || "Tidak ada catatan.")}</dl>
      ${draft.photos.length ? `<strong>Lampiran Dokumentasi (${draft.photos.length})</strong>${photoList(draft.photos, "review")}` : ""}
    </section>
    <form class="phone-flow" data-form="report-send">
      <fieldset class="panel phone-card"><legend>Opsi Identitas Pelapor</legend>
        ${incident ? info("info", "Untuk insiden cedera, identitas disertakan agar petugas dapat menindaklanjuti.", "amber") : `
          <label class="check-row"><input type="radio" name="identity" value="anonymous"${draft.identity === "anonymous" ? " checked" : ""}><span><strong>Anonim</strong><small>Nama dan ID disembunyikan dari tampilan petugas.</small></span></label>`}
        <label class="check-row"><input type="radio" name="identity" value="named"${incident || draft.identity === "named" ? " checked" : ""}><span><strong>Tampilkan Identitas</strong><small>Petugas K3 dapat menghubungi Anda untuk konfirmasi.</small></span></label>
      </fieldset>
      ${info("verified_user", "<strong>Perlindungan Pelapor</strong><p>Laporan dipakai untuk pencegahan kecelakaan kerja.</p>", "green")}
      ${submit(state.online ? "Kirim Laporan Sekarang" : "Kirim Saat Online", "send")}
      ${button("Simpan sebagai Draf Offline", "save-draft", { symbol: "save" })}
    </form>`;
}

function phoneReceipt() {
  const report = findReport(ui.receipt);
  const pending = report.status === "queued";
  return `<div class="phone-hero"><span class="hero-icon">${icon(pending ? "cloud_off" : "task_alt")}</span>
    ${badge(pending ? "Mode Offline" : "Tersinkronisasi Online", pending ? "amber" : "green")}
    <h1 tabindex="-1">${pending ? "Laporan Menunggu Sinkronisasi" : "Laporan Berhasil Diterima"}</h1>
    <p>${pending ? "Tiket disimpan di browser dan akan dikirim saat koneksi simulasi kembali online." : "Tiket tercatat di sistem pusat K3 pada " + report.time + " WIB."}</p>
  </div>
  <section class="panel phone-card"><div class="row-between"><div><small>Nomor Tiket</small><h2 class="mono">${report.id}</h2></div>
    ${button("Salin ID", "copy-ticket", { symbol: "content_copy", value: report.id })}</div>
    <dl class="meta-grid single">${meta("Judul Bahaya", report.title)}${meta("Lokasi Insiden", report.location)}
      ${meta("Shift Operasional", "Pagi (07.00 – 15.00)")}</dl>
    ${statusBadge(report)}</section>
  <section class="panel phone-card">${sectionTitle("route", "Tahapan Penanganan K3")}
    <div class="stage-progress" aria-label="Tahapan penanganan">${["Diterima", "Verifikasi", "Perbaikan", "Selesai"].map((label, index) =>
      `<span class="${index === 0 && !pending ? "complete" : ""}"><b>${index === 0 && !pending ? "✓" : index + 1}</b>${label}</span>`).join("")}</div></section>
    ${button("Lihat Status Laporan", "worker-report", { kind: "primary", symbol: "assignment", value: report.id })}
    ${button("Kembali ke Beranda", "mobile-nav", { symbol: "home", value: "home" })}`;
}

function phoneReports() {
  const reports = state.reports.filter(item => item.worker);
  const counts = { all: reports.length, active: reports.filter(item => item.status !== "done").length, done: reports.filter(item => item.status === "done").length };
  const visible = reports.filter(item => ui.workerFilter === "all" ||
    (ui.workerFilter === "active" && item.status !== "done") || (ui.workerFilter === "done" && item.status === "done"));
  return `<div class="phone-title"><h1 tabindex="-1">Laporan Saya</h1><p>Pantau perkembangan laporan keselamatan.</p></div>
    <div class="segments phone-segments" aria-label="Filter laporan saya">
      ${[["all", "Semua"], ["active", "Aktif"], ["done", "Selesai"]].map(([key, label]) => `<button type="button"
        data-action="worker-filter" data-value="${key}" aria-pressed="${ui.workerFilter === key}">${label} (${counts[key]})</button>`).join("")}</div>
    ${visible.map(report => `<button type="button" class="panel report-card" data-action="${report.status === "draft" ? "edit-draft" : "worker-report"}" data-value="${report.id}">
      <span class="row-between"><span class="ticket-id">${report.id}</span>${statusBadge(report)}</span>
      <strong>${esc(report.title)}</strong><span class="row-between"><small>${esc(report.location)}</small>${icon("chevron_right")}</span>
    </button>`).join("") || info("assignment", "Belum ada laporan untuk status ini.")}`;
}

function phoneReportDetail() {
  const report = findReport(ui.workerDetail);
  if (!report) return phoneReports();
  const canAmend = report.status === "new" || report.status === "progress";
  return `<div class="phone-title"><p class="eyebrow">${report.id} · ${esc(report.category)}</p>
    <h1 tabindex="-1">${esc(report.title)}</h1><p>${esc(report.location)}</p></div>
    ${statusBadge(report)}
    ${report.photos.length ? `<section class="panel phone-card">${sectionTitle("photo_library", "Bukti Lapangan")}${photoList(report.photos, "worker")}</section>` : ""}
    <section class="panel phone-card">${sectionTitle("history", "Perkembangan Laporan")}${timeline(report.log)}</section>
    ${canAmend ? button("Perbarui Informasi Tambahan", "worker-amend", { kind: "primary", symbol: "edit_note" }) : ""}
    ${button("Hubungi Petugas K3 Lapangan", "worker-radio", { symbol: "settings_input_antenna" })}`;
}

function phoneSettings() {
  return `<div class="phone-title"><h1 tabindex="-1">Pengaturan</h1><p>Izin perangkat dan koneksi simulasi.</p></div>
    <section class="panel phone-card">${sectionTitle("privacy_tip", "Izin Perangkat")}
      <div class="row-between"><strong>Pemantauan Wearable</strong>${badge(state.consent ? "Aktif" : "Nonaktif", state.consent ? "green" : "neutral")}</div>
      ${button(state.consent ? "Nonaktifkan Pemantauan" : "Aktifkan Pemantauan", state.consent ? "disable-watch" : "mobile-nav",
        { symbol: "watch", value: "consent" })}
    </section>
    <section class="panel phone-card">${sectionTitle("wifi", "Koneksi Simulasi")}
      <p>Status koneksi · <strong>${state.online ? "Online" : "Offline"}</strong></p>
      ${button(state.online ? "Coba Mode Offline" : "Kembali Online", "connection", { symbol: state.online ? "cloud_off" : "sync" })}
    </section>`;
}

function wearable() {
  const alert = workerAlert();
  const requested = alert && !state.watchDismissed;
  const fatigue = state.fatigue && state.consent !== false;
  const waiting = alert?.status === "queued";
  const watchTitle = requested ? "Bantuan Diminta" : fatigue ? "Indikasi Kelelahan" : "Status Wearable";
  const watchStatus = waiting ? "Offline" : requested ? "Terkoneksi" :
    !state.online ? "Offline" : fatigue ? "Waspada" : "Terkoneksi";
  return `<main class="device-stage watch-stage">
    <div class="watch-display" aria-label="Simulator SmartBand K3-W12">
      <div class="watch-strap upper"></div><div class="watch-strap lower"></div>
      <div class="watch-case"><div class="watch-screen">
        <div class="watch-status"><span class="${watchStatus === "Terkoneksi" ? "watch-green" : "watch-amber"}">${icon(watchStatus === "Terkoneksi" ? "sensors" : "warning")}${watchStatus}</span><time>${stamp()}</time></div>
        ${requested ? `<div class="watch-request"><span class="watch-confirm">${icon(waiting ? "cloud_off" : "check")}</span><h1 tabindex="-1">${watchTitle}</h1>
          <p>${waiting ? "Menunggu koneksi" : alert.ack ? "Dikonfirmasi Petugas K3" : "Permintaan terkirim ke Petugas K3"}</p></div>
          <div class="watch-info"><strong>Lokasi Tugas</strong><span>Zona Press A</span><p>Tetap di posisi aman & tunggu arahan petugas K3.</p></div>
          ${button("Selesai", "dismiss-watch", { kind: "primary" })}` :
          fatigue ? `<div class="watch-heading"><h1 tabindex="-1">${watchTitle}</h1><span>112 bpm</span></div>
          <p>Detak jantung meningkat lebih lama dari biasanya.</p><div class="watch-info">${icon("check_circle")} Ambil jeda di area aman</div>
          ${button(alert ? "Bantuan Sedang Diproses" : "Minta Bantuan", "watch-sos", { kind: "danger", symbol: "emergency", disabled: Boolean(alert) })}` :
          `<div class="watch-request"><span class="watch-confirm">${icon("monitor_heart")}</span><h1 tabindex="-1">${watchTitle}</h1>
          <p>${state.consent === false ? "Pemantauan dinonaktifkan" : "Aman · 78 bpm"}</p></div>
          <div class="watch-info"><strong>Lokasi Tugas</strong><span>Zona Press A</span></div>
          ${button(alert ? "Bantuan Sedang Diproses" : "Minta Bantuan", "watch-sos", { kind: "danger", symbol: "emergency", disabled: Boolean(alert) })}`}
      </div><span class="watch-model">SMARTBAND K3-W12</span></div>
      <button class="watch-side-button" type="button" data-action="watch-sos" aria-label="Tombol fisik minta bantuan" title="Tombol fisik minta bantuan"${alert ? " disabled" : ""}></button>
    </div>
    <aside class="device-aside">
      <p class="eyebrow">${icon("watch")} Simulator perangkat</p><h2>Wearable K3</h2>
      <p>Uji indikasi kelelahan dan kirim permintaan bantuan dari tombol layar atau tombol fisik di sisi SmartBand.</p>
      <div class="device-identity"><span class="avatar">${icon("watch")}</span><div><strong>SmartBand K3-W12</strong><small>Budi Santoso · Zona Press A</small></div></div>
      <div class="watch-controls">
      ${button("Simulasikan Kelelahan", "fatigue", { kind: "primary", symbol: "monitor_heart", disabled: state.consent === false || fatigue || Boolean(alert) })}
      ${button("Pulihkan Pembacaan Normal", "recover", { symbol: "refresh", disabled: !fatigue })}
      ${state.consent === false ? info("privacy_tip", "Izin pemantauan dapat diaktifkan kembali melalui aplikasi pekerja.") : ""}
      </div>
      ${alert && waiting ? info("cloud_off", "Aktifkan koneksi untuk mengirim permintaan bantuan.", "amber") : ""}
      <div class="device-links">${alert && !waiting ? `<button type="button" data-action="open-alert" data-value="${alert.id}">${icon("desktop_windows")} Buka ${alert.id} di Command Center ${icon("arrow_forward")}</button>` :
        `<a href="#desktop">${icon("desktop_windows")} Buka Command Center ${icon("arrow_forward")}</a>`}
        <a href="#mobile">${icon("smartphone")} Buka aplikasi pekerja ${icon("arrow_forward")}</a></div>
    </aside>
  </main>`;
}

function showDialog(title, content, footer = "") {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>
    <button type="button" class="icon-btn" data-action="dialog-close" aria-label="Tutup dialog">${icon("close")}</button></div>
    <div class="dialog-content">${content}</div>${footer ? `<div class="dialog-actions">${footer}</div>` : ""}`;
  dialog.showModal();
}

function confirm(title, message, label, action, kind = "primary") {
  showDialog(title, `<p>${message}</p>`, button("Batal", "dialog-close") + button(label, action, { kind }));
}

function requestHelp(source) {
  if (workerAlert()) return;
  const time = stamp(true);
  const alert = {
    id: "ALT-" + state.nextAlert++, time, reporter: "Budi Santoso", employee: "PKWT-8841",
    worker: true, source, fatigue: state.fatigue && state.consent !== false, status: state.online ? "new" : "queued", log: []
  };
  if (state.online) alert.log.push({ time, title: "Sinyal bantuan diterima", text: alertSource(alert) });
  state.alerts.unshift(alert);
  state.watchDismissed = false;
  if (dialog.open) dialog.close();
  if (save()) toast(state.online ? `Permintaan ${alert.id} masuk ke Command Center.` : "Permintaan tersimpan, menunggu koneksi simulasi.");
  render();
}

function addLog(item, title, text = "") {
  item.log.push({ time: stamp(true), title, text });
}

function saveReport(status, form) {
  const draft = ui.draft;
  const identity = draft.type === "incident" ? "named" : new FormData(form).get("identity");
  const existing = draft.id ? findReport(draft.id) : null;
  const time = stamp(true);
  const report = {
    ...draft, identity, id: existing?.id || "K3-" + String(state.nextReport++).padStart(4, "0"), time,
    reporter: identity === "named" ? "Budi Santoso" : "Anonim", status, worker: true, log: []
  };
  if (status !== "draft") report.log.push({
    time, title: status === "queued" ? "Menunggu sinkronisasi" : "Laporan masuk",
    text: status === "queued" ? "Tersimpan di antrean lokal." : "Tiket diterima sistem Siaga K3."
  });
  if (existing) state.reports.splice(state.reports.indexOf(existing), 1);
  state.reports.unshift(report);
  const persisted = save();
  ui.draft = null;
  ui.receipt = report.id;
  if (status === "draft") {
    ui.workerFilter = "all";
    goMobile("reports");
    if (persisted) toast(`Draf ${report.id} tersimpan di browser.`);
  } else goMobile("receipt");
}

const actions = {
  "desktop-nav"(page) {
    if (ui.desktop !== page) Object.assign(ui, { filter: "all", area: "", search: "", page: 0 });
    goDesktop(page);
  },
  "queue-filter"(value, target) {
    ui.filter = value;
    ui.page = 0;
    render();
    const scope = target.closest(".overview") ? ".overview" : ".queue-tools";
    $(`${scope} [data-value="${value}"]`)?.focus({ preventScroll: true });
  },
  "queue-page"(value) {
    ui.page += Number(value);
    $("#queue-results").innerHTML = queueResults();
    const next = $(`[data-action="queue-page"][data-value="${value}"]:enabled`) || $('[data-action="queue-page"]:enabled');
    next?.focus({ preventScroll: true });
  },
  "open-alert": id => goDesktop("alert", id),
  "open-report": id => goDesktop("report", id),
  "alert-step"(step) {
    const alert = findAlert(ui.detail);
    if (step === "ack") {
      alert.ack = true;
      alert.status = "progress";
      addLog(alert, "Penerimaan sinyal dikonfirmasi", "Konfirmasi oleh Hendra Kurniawan.");
    } else if (step === "dispatch") {
      alert.dispatch = true;
      alert.status = "progress";
      addLog(alert, "Tim medis & regu K3 ditugaskan", "Tujuan simulasi: Zona Press A.");
    } else addLog(alert, "Pekerja dipanggil lewat radio", "Saluran 04 · Panggilan simulasi.");
    if (save()) toast("Tindakan dicatat.");
    render();
  },
  "report-step"(step) {
    const report = findReport(ui.detail);
    if (step === "verify") {
      report.status = "progress";
      addLog(report, "Dalam penanganan", "Laporan diverifikasi dan diteruskan ke Tim Pemeliharaan Mekanik.");
    } else if (step === "radio") addLog(report, "Tim dihubungi lewat radio", "Saluran 02 · Panggilan simulasi.");
    else addLog(report, "Dilaporkan ke manajer pabrik", "Eskalasi simulasi dicatat oleh Petugas K3.");
    if (save()) toast("Tindakan dicatat.");
    render();
  },
  "mobile-nav": goMobile,
  "consent-skip"() {
    state.consent = false;
    state.fatigue = false;
    save();
    goMobile(state.shift ? "home" : "shift");
  },
  "disable-watch"() {
    state.consent = false;
    state.fatigue = false;
    if (save()) toast("Pemantauan wearable dinonaktifkan.");
    render();
  },
  scan() {
    showDialog("Pindai QR Area", `<div class="scan-demo">${icon("qr_code_2")}<strong>Zona Press A · Stamping 04</strong></div>`,
      button("Batal", "dialog-close") + button("Simulasikan Pindai", "scan-done", { kind: "primary" }));
  },
  "scan-done"() {
    state.qr = true;
    dialog.close();
    if (save()) toast("QR Zona Press A terverifikasi.");
    render();
    $('[data-action="scan"]')?.focus();
  },
  "new-report"() {
    ui.draft = freshDraft();
    goMobile("form");
  },
  "save-draft"(_value, target) { saveReport("draft", target.form ?? target.closest("form")); },
  "edit-draft"(id) {
    ui.draft = structuredClone(findReport(id));
    goMobile("form");
  },
  "sample-photo"() {
    const { photos } = ui.draft;
    const sample = samplePhotos.find(item => !photos.some(photo => item.src === photo.src));
    if (sample && photos.length < 3) photos.push(sample);
    refreshPhotos();
  },
  "remove-photo"(index) {
    ui.draft.photos.splice(Number(index), 1);
    refreshPhotos();
  },
  "photo-preview"(value) {
    const [context, index] = value.split(":");
    const report = context === "officer" ? findReport(ui.detail) :
      context === "worker" ? findReport(ui.workerDetail) : ui.draft;
    const photo = report.photos[Number(index)];
    showDialog(esc(photo.name), `<img class="preview-img" src="${esc(photo.src)}" alt="${esc(photo.name)}">`);
  },
  "worker-filter"(value) {
    ui.workerFilter = value;
    render();
    $(`[data-action="worker-filter"][data-value="${value}"]`)?.focus();
  },
  "worker-report"(id) {
    ui.workerDetail = id;
    goMobile("worker-report");
  },
  "worker-amend"() {
    showDialog("Perbarui Informasi Tambahan", `<form data-form="worker-amend" class="stack">
      <label class="field">Informasi tambahan<textarea name="note" maxlength="500" required></textarea></label>${submit("Kirim Informasi", "send")}</form>`);
  },
  "worker-radio"() {
    showDialog("Hubungi Petugas K3", `<p>Hendra Kurniawan · Pos Utama Gedung A</p><p>Radio Saluran 04</p>`,
      button("Simulasikan Panggilan", "radio-done", { kind: "primary", symbol: "settings_input_antenna" }));
  },
  "radio-done"() {
    dialog.close();
    toast("Simulasi panggilan radio ke Petugas K3 selesai.");
  },
  async "copy-ticket"(id) {
    try {
      await navigator.clipboard.writeText(id);
      toast("Nomor tiket disalin.");
    } catch {
      showDialog("Nomor tiket", `<label class="field">Salin nomor ini<input value="${esc(id)}" readonly autofocus></label>`);
      $("input", dialog).select();
    }
  },
  "mobile-sos"() {
    confirm("Minta Bantuan Darurat", "Kirim permintaan bantuan simulasi atas nama Budi Santoso di Zona Press A?", "Kirim Permintaan", "confirm-mobile-sos", "danger");
  },
  "confirm-mobile-sos": () => requestHelp("mobile"),
  "watch-sos": () => requestHelp("wearable"),
  "dismiss-watch"() {
    state.watchDismissed = true;
    save();
    render(true);
  },
  fatigue() {
    state.fatigue = true;
    state.watchDismissed = false;
    save();
    render(true);
  },
  recover() {
    state.fatigue = false;
    save();
    render(true);
  },
  connection() {
    state.online = !state.online;
    let synced = 0;
    if (state.online) {
      for (const item of [...state.reports, ...state.alerts]) {
        if (item.status !== "queued") continue;
        item.status = "new";
        item.time = stamp(true);
        item.log.push({ time: item.time, title: "Tersinkronisasi", text: "Diterima di Command Center setelah koneksi pulih." });
        synced++;
      }
    }
    if (save()) toast(state.online ? (synced ? `${synced} tiket tersinkronisasi ke Command Center.` : "Koneksi simulasi online.") :
      "Mode offline simulasi aktif.");
    render();
  },
  reset() {
    confirm("Atur ulang simulasi?", "Seluruh perubahan, laporan, dan foto demo yang disimpan di browser ini akan dikembalikan ke kondisi awal.",
      "Atur Ulang", "reset-done", "danger");
  },
  "reset-done"() {
    state = defaults();
    Object.assign(ui, { desktop: "monitor", detail: null, filter: "all", area: "", search: "", page: 0, mobile: "consent",
      workerFilter: "all", workerDetail: null, draft: null, receipt: null });
    dialog.close();
    if (save()) toast("Simulasi kembali ke kondisi awal.");
    goDesktop("monitor");
  },
  "dialog-close": () => dialog.close()
};

function refreshPhotos() {
  const content = $(".phone-content");
  const top = content.scrollTop;
  render();
  $(".phone-content").scrollTop = top;
}

const forms = {
  consent() {
    state.consent = true;
    save();
    goMobile(state.shift ? "home" : "shift");
  },
  shift() {
    if (state.checked.length !== ppe.length + checks.length) return;
    state.shift = true;
    if (save()) toast("Shift pagi dimulai.");
    goMobile("home");
  },
  "report-review"(_form, data) {
    if (uploadingDraft === ui.draft) return;
    const title = data.get("title").trim();
    const place = data.get("location").trim();
    if (!title || !place || !data.get("category")) {
      toast("Isi judul, lokasi, dan kategori laporan.");
      return;
    }
    goMobile("review");
  },
  "report-send"(form) { saveReport(state.online ? "new" : "queued", form); },
  "alert-update"(_form, data) {
    const alert = findAlert(ui.detail);
    const status = data.get("fieldStatus");
    if (!fieldStatuses[status]) return;
    alert.fieldStatus = status;
    alert.status = status === "meluncur" ? "progress" : "done";
    addLog(alert, fieldStatuses[status], data.get("note").trim());
    if (save()) toast("Situasi lapangan diperbarui.");
    render();
  },
  "report-update"(form, data) {
    const note = data.get("note").trim();
    if (!note) return form.elements.note.focus();
    addLog(findReport(ui.detail), "Pembaruan Petugas K3", note);
    if (save()) toast("Pembaruan tampil di Laporan Saya.");
    render();
  },
  "close-report"(_form, data) {
    if (data.getAll("check").length !== 2) return;
    const report = findReport(ui.detail);
    report.status = "done";
    addLog(report, "Selesai & diverifikasi", data.get("note").trim());
    if (save()) toast("Tiket resmi ditutup.");
    render(true);
  },
  "worker-amend"(form, data) {
    const note = data.get("note").trim();
    if (!note) return form.elements.note.focus();
    if (!state.online) return toast("Aktifkan koneksi untuk mengirim informasi tambahan.");
    addLog(findReport(ui.workerDetail), "Informasi tambahan dari pelapor", note);
    dialog.close();
    if (save()) toast("Informasi tambahan tampil di Command Center.");
    render();
  }
};

document.addEventListener("click", event => {
  const target = event.target.closest("[data-action]");
  if (target && !target.disabled) actions[target.dataset.action]?.(target.dataset.value, target);
});

document.addEventListener("submit", event => {
  const form = event.target;
  const handler = forms[form.dataset.form];
  if (!handler) return;
  event.preventDefault();
  handler(form, new FormData(form));
});

document.addEventListener("input", event => {
  const target = event.target;
  if (target.id === "queue-search") {
    ui.search = target.value;
    ui.page = 0;
    $("#queue-results").innerHTML = queueResults();
  }
  if (target.form?.dataset.form === "report-review" && ["location", "title", "notes", "category", "type"].includes(target.name)) {
    ui.draft[target.name] = target.value;
    $("#incident-message").hidden = ui.draft.type !== "incident";
  }
  if (target.form?.dataset.form === "report-send" && target.name === "identity") ui.draft.identity = target.value;
});

document.addEventListener("change", async event => {
  const target = event.target;
  const form = target.form;
  if (target.id === "queue-area") {
    ui.area = target.value;
    ui.page = 0;
    $("#queue-results").innerHTML = queueResults();
  }
  if (target.type === "checkbox" && form) {
    const checked = [...form.querySelectorAll("input:checked")].map(input => input.value);
    const type = form.dataset.form;
    if (type === "shift") {
      state.checked = checked;
      save();
    }
    const required = { consent: 1, shift: ppe.length + checks.length, "close-report": 2 }[type];
    if (required) $('button[type="submit"]', form).disabled = checked.length !== required;
  }
  if (target.id === "photos" && target.files.length) {
    const draft = ui.draft;
    const files = [...target.files];
    uploadingDraft = draft;
    refreshPhotos();
    let skipped = 0;
    for (const file of files) {
      if (draft.photos.length >= 3 || !file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) {
        skipped++;
        continue;
      }
      try {
        const bitmap = await createImageBitmap(file);
        const ratio = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
        canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        if (draft.photos.length < 3) draft.photos.push({ src: canvas.toDataURL("image/jpeg", 0.76), name: file.name });
        else skipped++;
      } catch {
        skipped++;
      }
    }
    if (uploadingDraft === draft) uploadingDraft = null;
    if (mode() === "mobile" && ui.mobile === "form" && ui.draft === draft) refreshPhotos();
    if (skipped) toast("Maksimal 3 foto. Gunakan gambar yang didukung hingga 12 MB per berkas.");
  }
});

window.addEventListener("hashchange", () => render(true));
render();
