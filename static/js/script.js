const $ = (id) => document.getElementById(id);
const list = $("device-list");
const tariffGroup = $("tariff-group");
const customWrap = $("custom-wrap");
const customTariff = $("custom-tariff");
const toast = $("toast");
const storageKey = "voltwise.household-notes.v2";
const rooms = ["Ruang tamu", "Ruang keluarga", "Kamar tidur", "Dapur", "Ruang kerja", "Lainnya"];
let devices = [];
let currentResult = null;
let toastTimer;
let calculateTimer;

const tariffDescriptions = {
  "415": "Tarif rumah tangga 450 VA subsidi. Cocokkan kembali dengan golongan pada tagihan terakhir.",
  "605": "Tarif rumah tangga 900 VA subsidi. Cocokkan kembali dengan golongan pada tagihan terakhir.",
  "1352": "Tarif rumah tangga 900 VA RTM nonsubsidi. Cocokkan kembali dengan golongan pada tagihan terakhir.",
  "1444.70": "Tarif rumah tangga 1.300 VA atau 2.200 VA nonsubsidi. Cocokkan kembali dengan tagihan terakhir.",
  "1699.53": "Tarif rumah tangga 3.500 VA ke atas nonsubsidi. Cocokkan kembali dengan golongan pada tagihan terakhir."
};

function readDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!saved || typeof saved !== "object") return null;
    return saved;
  } catch {
    return null;
  }
}
const savedDraft = readDraft();
function normalizeDevice(item) {
  if (!item || typeof item !== "object") return null;
  const room = rooms.includes(item.ruang) ? item.ruang : "Lainnya";
  return {
    id: String(item.id || makeId()),
    nama: String(item.nama || "").slice(0, 60),
    watt: Number.isFinite(Number(item.watt)) ? Math.max(0, Number(item.watt)) : 0,
    jumlah: Number.isInteger(Number(item.jumlah)) && Number(item.jumlah) > 0 ? Number(item.jumlah) : 1,
    jam: Number.isFinite(Number(item.jam)) ? Math.max(0, Math.min(24, Number(item.jam))) : 1,
    ruang: room
  };
}
devices = savedDraft && Array.isArray(savedDraft.devices)
  ? savedDraft.devices.map(normalizeDevice).filter(Boolean)
  : [];

function makeId() {
  return window.crypto && window.crypto.randomUUID
    ? window.crypto.randomUUID()
    : String(Date.now()) + "-" + Math.random().toString(16).slice(2);
}
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function number(value, digits = 2) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: digits }).format(Number(value) || 0);
}
function rupiah(value) {
  return "Rp" + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(value) || 0);
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[character]));
}
function getTariff() {
  if (tariffGroup.value === "custom") {
    if (!customTariff.value.trim()) return NaN;
    return Number(customTariff.value);
  }
  return Number(tariffGroup.value);
}
function setSaveState(message, failed = false) {
  const state = $("save-state");
  state.classList.toggle("save-error", failed);
  state.querySelector("span:last-child").textContent = message;
}
function persistDraft() {
  const snapshot = {
    devices,
    tariffGroup: tariffGroup.value,
    customTariff: customTariff.value,
    period: $("period").value
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(snapshot));
    setSaveState("Tersimpan di perangkat ini");
  } catch {
    setSaveState("Penyimpanan browser penuh", true);
  }
}
function restoreSettings() {
  if (!savedDraft) return;
  if (savedDraft.tariffGroup && [...tariffGroup.options].some(option => option.value === savedDraft.tariffGroup)) {
    tariffGroup.value = savedDraft.tariffGroup;
  }
  if (savedDraft.customTariff !== undefined) customTariff.value = savedDraft.customTariff;
  if (["28", "30", "31"].includes(String(savedDraft.period))) $("period").value = String(savedDraft.period);
}
function scheduleCalculate() {
  clearTimeout(calculateTimer);
  calculateTimer = setTimeout(() => calculate(false), 320);
}
function renderDevices() {
  list.innerHTML = "";
  $("device-counter").textContent = devices.length + (devices.length === 1 ? " perangkat" : " perangkat");
  if (!devices.length) {
    list.innerHTML = '<div class="empty-state"><span class="empty-symbol" aria-hidden="true">⌁</span><b>Belum ada catatan alat</b><span>Pilih contoh cepat atau tambahkan alat satu per satu.</span></div>';
    syncScenarioOptions();
    return;
  }
  devices.forEach((device, index) => {
    const row = document.createElement("div");
    row.className = "device-row";
    const roomOptions = rooms.map(room => '<option value="' + escapeHTML(room) + '"' + (device.ruang === room ? " selected" : "") + '>' + escapeHTML(room) + "</option>").join("");
    row.innerHTML =
      '<div class="device-field name-field"><label for="device-name-' + index + '">Nama perangkat</label><input id="device-name-' + index + '" data-key="nama" maxlength="60" value="' + escapeHTML(device.nama) + '" placeholder="Contoh: lampu teras"></div>' +
      '<div class="device-field"><label for="device-watt-' + index + '">Daya (W)</label><input id="device-watt-' + index + '" data-key="watt" type="number" min="0" step="1" value="' + device.watt + '"></div>' +
      '<div class="device-field"><label for="device-qty-' + index + '">Jumlah</label><input id="device-qty-' + index + '" data-key="jumlah" type="number" min="1" step="1" value="' + device.jumlah + '"></div>' +
      '<div class="device-field"><label for="device-hours-' + index + '">Jam / hari</label><input id="device-hours-' + index + '" data-key="jam" type="number" min="0" max="24" step="0.5" value="' + device.jam + '"></div>' +
      '<div class="device-field room-field"><label for="device-room-' + index + '">Ruang</label><select id="device-room-' + index + '" data-key="ruang">' + roomOptions + '</select></div>' +
      '<button class="remove-device" type="button" aria-label="Hapus ' + escapeHTML(device.nama || "perangkat") + '">×</button>';

    row.querySelectorAll("[data-key]").forEach(input => {
      const eventName = input.dataset.key === "ruang" ? "change" : "input";
      input.addEventListener(eventName, () => {
        const key = input.dataset.key;
        device[key] = key === "nama" || key === "ruang" ? input.value : Number(input.value);
        persistDraft();
        syncScenarioOptions();
        scheduleCalculate();
      });
    });
    row.querySelector(".remove-device").addEventListener("click", () => {
      devices = devices.filter(item => item.id !== device.id);
      persistDraft();
      renderDevices();
      calculate(false);
      notify("Catatan perangkat dihapus.");
    });
    list.appendChild(row);
  });
  syncScenarioOptions();
}
function addDevice(preset = {}) {
  const device = normalizeDevice({
    id: makeId(),
    nama: preset.nama || "",
    watt: preset.watt === undefined ? 0 : preset.watt,
    jumlah: preset.jumlah || 1,
    jam: preset.jam === undefined ? 1 : preset.jam,
    ruang: preset.ruang || "Lainnya"
  });
  devices.push(device);
  persistDraft();
  renderDevices();
  calculate(false);
  const newName = list.querySelector(".device-row:last-child input[data-key='nama']");
  if (newName) newName.focus();
}
function syncTariffUI() {
  const custom = tariffGroup.value === "custom";
  customWrap.hidden = !custom;
  $("tariff-description").textContent = custom
    ? "Masukkan angka tarif dari tagihan terakhir atau informasi resmi penyedia listrik."
    : (tariffDescriptions[tariffGroup.value] || "Cocokkan pilihan dengan golongan pada tagihan terakhirmu.");
  const tariff = getTariff();
  $("selected-rate").textContent = Number.isFinite(tariff) && tariff >= 0 ? "Rp" + number(tariff, 2) : "Belum diisi";
}
function drawChart(rows) {
  const canvas = $("usage-chart");
  const empty = $("chart-empty");
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, rect.width * dpr);
  canvas.height = Math.max(1, rect.height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const width = rect.width;
  const height = rect.height;
  ctx.clearRect(0, 0, width, height);
  if (!rows.length || rows.every(row => row.energi_bulan === 0)) {
    empty.style.display = "grid";
    return;
  }
  empty.style.display = "none";
  const visible = rows.slice(0, 6);
  const top = 10;
  const left = 8;
  const labelWidth = Math.min(118, width * 0.34);
  const right = 44;
  const rowHeight = Math.min(32, Math.max(25, (height - 10) / visible.length));
  const barHeight = 9;
  const max = Math.max(...visible.map(row => row.energi_bulan), 0.01);
  ctx.font = '10px "DM Sans", sans-serif';
  visible.forEach((row, index) => {
    const y = top + index * rowHeight;
    const label = row.nama.length > 16 ? row.nama.slice(0, 15) + "…" : row.nama;
    ctx.fillStyle = "#5c675c";
    ctx.textAlign = "left";
    ctx.fillText(label, left, y + 8);
    const x = left + labelWidth;
    const barWidth = Math.max(0, width - x - right);
    ctx.fillStyle = "#e6e9df";
    ctx.fillRect(x, y + 13, barWidth, barHeight);
    ctx.fillStyle = "#ed6b4a";
    ctx.fillRect(x, y + 13, barWidth * row.energi_bulan / max, barHeight);
    ctx.fillStyle = "#657165";
    ctx.textAlign = "right";
    ctx.fillText(number(row.energi_bulan, 1), width - 2, y + 8);
  });
}
function renderRooms(rows) {
  const container = $("room-breakdown");
  container.innerHTML = "";
  const totals = new Map();
  rows.forEach(row => totals.set(row.ruang || "Lainnya", (totals.get(row.ruang || "Lainnya") || 0) + row.energi_bulan));
  const groups = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  if (!groups.length) {
    container.innerHTML = '<div class="room-empty">Belum ada ruang yang tercatat.</div>';
    return;
  }
  const max = Math.max(...groups.map(group => group[1]), 0.01);
  groups.forEach(([room, energy]) => {
    const row = document.createElement("div");
    row.className = "room-row";
    const label = document.createElement("span");
    label.className = "room-name";
    label.textContent = room;
    const track = document.createElement("span");
    track.className = "room-track";
    const fill = document.createElement("span");
    fill.className = "room-fill";
    fill.style.width = Math.max(energy > 0 ? 3 : 0, energy / max * 100) + "%";
    track.appendChild(fill);
    const value = document.createElement("b");
    value.textContent = number(energy, 2) + " kWh";
    row.append(label, track, value);
    container.appendChild(row);
  });
}
function updateScenario() {
  const select = $("scenario-device");
  const slider = $("scenario-reduction");
  const device = devices.find(item => item.id === select.value);
  const before = currentResult ? currentResult.biaya : 0;
  const tariff = getTariff();
  if (!device) {
    $("scenario-hours").textContent = "0 jam / hari";
    $("scenario-max").textContent = "0 jam tersedia";
    $("scenario-before").textContent = rupiah(before);
    $("scenario-after").textContent = rupiah(before);
    $("scenario-saving").textContent = rupiah(0);
    $("scenario-note").textContent = "Tambahkan alat untuk mulai mencoba satu perubahan kecil.";
    $("apply-scenario").disabled = true;
    return;
  }
  const available = Math.max(0, Number(device.jam) || 0);
  slider.max = String(available);
  if (Number(slider.value) > available) slider.value = String(available);
  const reduction = Math.max(0, Math.min(available, Number(slider.value) || 0));
  const savingKwh = Number(device.watt) * Number(device.jumlah) * reduction * Number($("period").value) / 1000;
  const savingMoney = Number.isFinite(tariff) ? savingKwh * tariff : 0;
  const after = Math.max(0, before - savingMoney);
  $("scenario-hours").textContent = number(reduction, 1) + " jam / hari";
  $("scenario-max").textContent = number(available, 1) + " jam tersedia";
  $("scenario-before").textContent = rupiah(before);
  $("scenario-after").textContent = rupiah(after);
  $("scenario-saving").textContent = rupiah(Math.max(0, before - after));
  $("scenario-note").textContent = reduction > 0
    ? "Perkiraan jika " + (device.nama || "perangkat ini") + " dipakai " + number(reduction, 1) + " jam lebih singkat setiap hari."
    : "Geser pengatur untuk memilih berapa jam pemakaian yang ingin dicoba.";
  $("apply-scenario").disabled = reduction <= 0;
}
function syncScenarioOptions() {
  const select = $("scenario-device");
  if (!select) return;
  const previous = select.value;
  select.innerHTML = "";
  if (!devices.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Tambahkan perangkat dahulu";
    select.appendChild(option);
    select.disabled = true;
    $("scenario-reduction").value = "0";
    $("scenario-reduction").max = "0";
    updateScenario();
    return;
  }
  select.disabled = false;
  devices.forEach(device => {
    const option = document.createElement("option");
    option.value = device.id;
    option.textContent = (device.nama || "Perangkat tanpa nama") + " · " + device.ruang;
    select.appendChild(option);
  });
  select.value = devices.some(device => device.id === previous) ? previous : devices[0].id;
  const selected = devices.find(device => device.id === select.value);
  if (selected) {
    const max = Math.max(0, Number(selected.jam) || 0);
    $("scenario-reduction").max = String(max);
    if (Number($("scenario-reduction").value) > max) $("scenario-reduction").value = String(max);
  }
  updateScenario();
}
function updateView(result) {
  $("metric-watt").innerHTML = number(result.total_watt, 0) + " <small>W</small>";
  $("metric-daily").innerHTML = number(result.kwh_hari, 3) + " <small>kWh</small>";
  $("metric-cost").textContent = rupiah(result.biaya);
  $("hero-kwh").textContent = number(result.kwh_hari, 3);
  $("hero-watt").textContent = number(result.total_watt, 0) + " W";
  $("hero-cost").textContent = rupiah(result.biaya);
  $("monthly-kwh").innerHTML = number(result.kwh_bulan) + " <small>kWh</small>";
  $("total-watt").textContent = number(result.total_watt, 0) + " W";
  $("selected-rate").textContent = "Rp" + number(result.tarif, 2);
  $("estimated-cost").textContent = rupiah(result.biaya);

  const tbody = $("detail-body");
  tbody.innerHTML = "";
  if (!result.rincian.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-table">Belum ada hasil hitung.</td></tr>';
  }
  result.rincian.forEach(row => {
    const tr = document.createElement("tr");
    [row.nama, row.ruang || "Lainnya", number(row.daya_total, 0) + " W", number(row.energi_hari, 3), number(row.energi_bulan, 2)].forEach(value => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  drawChart(result.rincian);
  renderRooms(result.rincian);
  const sorted = [...result.rincian].sort((a, b) => b.energi_bulan - a.energi_bulan);
  if (sorted.length && result.kwh_bulan > 0) {
    const top = sorted[0];
    const share = top.energi_bulan / result.kwh_bulan * 100;
    $("insight-title").textContent = top.nama + " paling banyak memakai energi.";
    $("insight-text").textContent = top.nama + " di " + (top.ruang || "Lainnya") + " menyumbang sekitar " + number(share, 1) + "% dari catatan periode ini. Uji perubahan jam pakainya sebelum mengubah kebiasaan lain.";
  } else {
    $("insight-title").textContent = "Belum ada konsumsi tercatat.";
    $("insight-text").textContent = "Tambahkan perangkat dan isi lama pemakaian untuk melihat bagian rumah yang paling banyak memakai energi.";
  }
  updateScenario();
}
function inputIsValid() {
  const tariff = getTariff();
  if (!Number.isFinite(tariff) || tariff < 0) return false;
  return devices.every(device =>
    device.nama.trim() &&
    Number.isFinite(device.watt) && device.watt >= 0 &&
    Number.isInteger(device.jumlah) && device.jumlah >= 1 &&
    Number.isFinite(device.jam) && device.jam >= 0 && device.jam <= 24
  );
}
function calculate(showMessage = true) {
  const tariff = getTariff();
  const days = Number($("period").value);
  if (!Number.isFinite(tariff) || tariff < 0) {
    if (showMessage) {
      notify("Masukkan tarif listrik yang valid.");
      customTariff.focus();
    }
    return;
  }
  if (!inputIsValid()) {
    if (showMessage) notify("Periksa nama, daya, jumlah, dan jam pemakaian perangkat.");
    return;
  }
  let totalWatt = 0;
  let dailyKwh = 0;
  const details = devices.map(device => {
    const deviceWatt = device.watt * device.jumlah;
    const energy = deviceWatt * device.jam / 1000;
    totalWatt += deviceWatt;
    dailyKwh += energy;
    return {
      nama: device.nama,
      ruang: device.ruang,
      daya_total: Math.round(deviceWatt * 100) / 100,
      energi_hari: Math.round(energy * 1000) / 1000,
      energi_bulan: Math.round(energy * days * 100) / 100
    };
  });
  const monthlyKwh = dailyKwh * days;
  const result = {
    total_watt: Math.round(totalWatt * 100) / 100,
    kwh_hari: Math.round(dailyKwh * 1000) / 1000,
    kwh_bulan: Math.round(monthlyKwh * 100) / 100,
    tarif: tariff,
    biaya: Math.round(monthlyKwh * tariff),
    rincian: details
  };
  currentResult = result;
  updateView(result);
  if (showMessage) notify("Catatan hitung diperbarui.");
}

$("add-device").addEventListener("click", () => addDevice());
document.querySelectorAll("[data-preset]").forEach(button => button.addEventListener("click", () => {
  const [nama, watt, jumlah, jam, ruang] = button.dataset.preset.split("|");
  addDevice({ nama, watt: Number(watt), jumlah: Number(jumlah), jam: Number(jam), ruang });
}));
$("calculate").addEventListener("click", () => calculate(true));
tariffGroup.addEventListener("change", () => {
  syncTariffUI();
  persistDraft();
  calculate(false);
});
customTariff.addEventListener("input", () => {
  persistDraft();
  syncTariffUI();
  scheduleCalculate();
});
$("period").addEventListener("change", () => {
  persistDraft();
  calculate(false);
});
$("scenario-device").addEventListener("change", () => {
  const selected = devices.find(device => device.id === $("scenario-device").value);
  $("scenario-reduction").value = selected ? String(Math.min(1, Number(selected.jam) || 0)) : "0";
  updateScenario();
});
$("scenario-reduction").addEventListener("input", updateScenario);
$("apply-scenario").addEventListener("click", () => {
  const device = devices.find(item => item.id === $("scenario-device").value);
  const reduction = Number($("scenario-reduction").value);
  if (!device || reduction <= 0) return;
  device.jam = Math.max(0, Number(device.jam) - reduction);
  persistDraft();
  renderDevices();
  calculate(false);
  notify("Perubahan jam pakai diterapkan ke daftar.");
});
$("export-csv").addEventListener("click", () => {
  if (!currentResult || !currentResult.rincian.length) {
    notify("Belum ada catatan untuk diunduh.");
    return;
  }
  const rows = [
    ["Perangkat", "Ruang", "Daya total (W)", "Energi (kWh/hari)", "Energi (kWh/periode)"],
    ...currentResult.rincian.map(row => [row.nama, row.ruang || "Lainnya", row.daya_total, row.energi_hari, row.energi_bulan])
  ];
  const csv = rows.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(";")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "voltwise-catatan-listrik.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
  notify("Catatan CSV sudah disiapkan.");
});
window.addEventListener("resize", () => {
  if (currentResult) drawChart(currentResult.rincian);
});
const today = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
$("current-date").textContent = today.toLocaleUpperCase("id-ID");
document.querySelectorAll("[data-nav]").forEach(link => {
  link.addEventListener("click", () => {
    document.querySelectorAll("[data-nav]").forEach(item => item.classList.remove("active"));
    link.classList.add("active");
  });
});
if ("IntersectionObserver" in window) {
  const navObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      document.querySelectorAll("[data-nav]").forEach(link => {
        link.classList.toggle("active", link.getAttribute("href") === "#" + entry.target.id);
      });
    });
  }, { rootMargin: "-25% 0px -65% 0px" });
  document.querySelectorAll(".section-block, #dashboard").forEach(section => navObserver.observe(section));
}
restoreSettings();
renderDevices();
syncTariffUI();
persistDraft();
calculate(false);

