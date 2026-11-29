const STATUS_OPTIONS = ["未設定", "出勤", "有休", "欠勤", "休日"];
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
const CSV_HEADERS = [
  "date", "employeeId", "employeeName", "status", "startTime", "endTime", "workContent",
  "overtimeStartTime", "overtimeEndTime", "overtime", "nightHours",
  "holidayStartTime", "holidayEndTime",
  "standardStart", "standardEnd", "breakMinutes", "nightStart", "nightEnd",
];
const DEFAULT_SETTINGS = {
  standardStart: "09:00",
  standardEnd: "17:30",
  breakMinutes: 60,
  nightStart: "22:00",
  nightEnd: "05:00",
};

const now = new Date();
const state = {
  employeeId: "",
  employeeName: "",
  records: new Map(),
  settings: { ...DEFAULT_SETTINGS },
  year: now.getFullYear(),
  month: now.getMonth() + 1,
  dirty: false,
  loadedFile: "",
  messageTimer: 0,
};

const elements = {
  fileInput: document.querySelector("#file-input"),
  fileStatus: document.querySelector("#file-status"),
  employeeId: document.querySelector("#employee-id"),
  employeeName: document.querySelector("#employee-name"),
  message: document.querySelector("#message"),
  monthLabel: document.querySelector("#month-label"),
  rows: document.querySelector("#attendance-rows"),
  workdays: document.querySelector("#summary-workdays"),
  hours: document.querySelector("#summary-hours"),
  overtime: document.querySelector("#summary-overtime"),
  night: document.querySelector("#summary-night"),
  leaveDays: document.querySelector("#summary-leave"),
  tableOvertime: document.querySelector("#table-overtime-total"),
  tableNight: document.querySelector("#table-night-total"),
  settingInputs: {
    standardStart: document.querySelector("#standard-start"),
    standardEnd: document.querySelector("#standard-end"),
    breakMinutes: document.querySelector("#break-minutes"),
    nightStart: document.querySelector("#night-start"),
    nightEnd: document.querySelector("#night-end"),
  },
};

function pad(value) {
  return String(value).padStart(2, "0");
}

function dateKey(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function defaultRecord(date) {
  const weekday = new Date(`${date}T00:00:00`).getDay();
  const isWeekend = weekday === 0 || weekday === 6;
  return {
    date,
    status: isWeekend ? "休日" : "出勤",
    startTime: isWeekend ? "" : state.settings.standardStart,
    endTime: isWeekend ? "" : state.settings.standardEnd,
    workContent: "",
  };
}

function getRecord(date) {
  return state.records.get(date) ?? defaultRecord(date);
}

function currentMonthRecords() {
  const count = new Date(state.year, state.month, 0).getDate();
  return Array.from({ length: count }, (_, index) => getRecord(dateKey(state.year, state.month, index + 1)));
}

function setDirty() {
  state.dirty = true;
  renderFileStatus();
}

function renderFileStatus() {
  if (!state.dirty && !state.loadedFile) {
    elements.fileStatus.textContent = "新しい記録を作成中。ダウンロードして保存してください。";
    return;
  }
  elements.fileStatus.textContent = state.dirty
    ? state.loadedFile
      ? `${state.loadedFile} を編集中。変更をダウンロードして保存してください。`
      : "新しい記録を作成中。ダウンロードして保存してください。"
    : `${state.loadedFile || "勤怠データ"} を保存しました。`;
}

function showMessage(text, kind) {
  window.clearTimeout(state.messageTimer);
  elements.message.textContent = text;
  elements.message.className = `message ${kind}`;
  elements.message.hidden = false;
  state.messageTimer = window.setTimeout(() => {
    elements.message.hidden = true;
  }, 6000);
}

function makeInput(record, field, type, label, minWidth = "") {
  const input = document.createElement("input");
  input.type = type;
  input.name = field;
  input.value = type === "number" ? String(record[field] ?? 0) : record[field] ?? "";
  input.setAttribute("aria-label", `${label}`);
  if (type === "number") {
    input.min = "0";
    input.max = "24";
    input.step = "0.5";
  }
  if (minWidth) input.classList.add(minWidth);
  input.addEventListener("input", () => updateRecord(record.date, field, input.value, type));
  return input;
}

function renderRows() {
  const rows = currentMonthRecords().map((record) => {
    const weekday = new Date(`${record.date}T00:00:00`).getDay();
    const row = document.createElement("tr");
    row.dataset.date = record.date;
    row.className = weekday === 0 ? "sunday-row" : weekday === 6 ? "saturday-row" : "";

    const dateCell = document.createElement("th");
    dateCell.scope = "row";
    dateCell.className = "date-cell";
    dateCell.innerHTML = `<span class="date-number">${Number(record.date.slice(-2))}</span><span class="date-weekday">(${WEEKDAYS[weekday]})</span>`;
    row.append(dateCell);

    const statusCell = document.createElement("td");
    const status = document.createElement("select");
    status.name = "status";
    status.setAttribute("aria-label", `${record.date} 勤怠区分`);
    STATUS_OPTIONS.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      status.append(option);
    });
    status.value = record.status;
    status.addEventListener("change", () => updateRecord(record.date, "status", status.value));
    statusCell.append(status);
    row.append(statusCell);

    for (const [field, label] of [["startTime", "始業時刻"], ["endTime", "終業時刻"]]) {
      const cell = document.createElement("td");
      cell.append(makeInput(record, field, "time", `${record.date} ${label}`));
      row.append(cell);
    }

    const contentCell = document.createElement("td");
    contentCell.className = "work-content-cell";
    const content = document.createElement("input");
    content.type = "text";
    content.name = "workContent";
    content.value = record.workContent;
    content.placeholder = "所定外等勤務内容";
    content.setAttribute("aria-label", `${record.date} 所定外等勤務内容`);
    content.addEventListener("input", () => updateRecord(record.date, "workContent", content.value));
    contentCell.append(content);
    row.append(contentCell);

    for (const field of ["overtimeStartTime", "overtimeEndTime", "overtime", "nightHours", "holidayStartTime", "holidayEndTime"]) {
      const cell = document.createElement("td");
      cell.dataset.calculated = field;
      cell.setAttribute("aria-label", `${record.date} ${field}`);
      row.append(cell);
    }

    updateCalculatedRow(row, record);
    return row;
  });
  elements.rows.replaceChildren(...rows);
  renderSummary();
}

function clockMinutes(value) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function intervalFor(startTime, endTime) {
  if (!startTime || !endTime) return null;
  const start = clockMinutes(startTime);
  let end = clockMinutes(endTime);
  if (end <= start) end += 24 * 60;
  return { start, end };
}

function overlapMinutes(startA, endA, startB, endB) {
  return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}

function getCalculated(record) {
  const interval = intervalFor(record.startTime, record.endTime);
  const empty = {
    overtimeRanges: [],
    overtimeHours: 0,
    nightHours: 0,
    holidayStartTime: "",
    holidayEndTime: "",
    totalHours: 0,
  };
  if (!interval) return empty;

  const standardStart = clockMinutes(state.settings.standardStart);
  let standardEnd = clockMinutes(state.settings.standardEnd);
  if (standardEnd <= standardStart) standardEnd += 24 * 60;
  const actualStart = interval.start;
  const actualEnd = interval.end;

  const overtimeRanges = [];
  if (record.status !== "休日") {
    const beforeStart = overlapMinutes(actualStart, actualEnd, 0, standardStart);
    if (beforeStart > 0) {
      overtimeRanges.push({
        start: Math.max(actualStart, 0),
        end: Math.min(actualEnd, standardStart),
      });
    }
    const afterEnd = overlapMinutes(actualStart, actualEnd, standardEnd, 48 * 60);
    if (afterEnd > 0) {
      overtimeRanges.push({
        start: Math.max(actualStart, standardEnd),
        end: Math.min(actualEnd, 48 * 60),
      });
    }
  }
  const overtimeMinutes = overtimeRanges.reduce((sum, range) => sum + range.end - range.start, 0);

  const nightStart = clockMinutes(state.settings.nightStart);
  let nightEnd = clockMinutes(state.settings.nightEnd);
  if (nightEnd <= nightStart) nightEnd += 24 * 60;
  let nightMinutes = 0;
  for (const offset of [-24 * 60, 0, 24 * 60]) {
    nightMinutes += overlapMinutes(actualStart, actualEnd, nightStart + offset, nightEnd + offset);
  }

  let scheduledOverlap = 0;
  for (const offset of [-24 * 60, 0, 24 * 60]) {
    scheduledOverlap += overlapMinutes(actualStart, actualEnd, standardStart + offset, standardEnd + offset);
  }
  const breakMinutes = Math.min(Number(state.settings.breakMinutes), scheduledOverlap);
  const totalMinutes = Math.max(0, actualEnd - actualStart - breakMinutes);
  const holiday = record.status === "休日";

  return {
    overtimeRanges,
    overtimeHours: overtimeMinutes / 60,
    nightHours: nightMinutes / 60,
    holidayStartTime: holiday ? record.startTime : "",
    holidayEndTime: holiday ? record.endTime : "",
    totalHours: totalMinutes / 60,
  };
}

function timeText(minutes) {
  const normalized = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${pad(Math.floor(normalized / 60))}:${pad(normalized % 60)}`;
}

function updateCalculatedRow(row, record) {
  const calculated = getCalculated(record);
  const ranges = calculated.overtimeRanges;
  const values = {
    overtimeStartTime: ranges.map((range) => timeText(range.start)).join("\n"),
    overtimeEndTime: ranges.map((range) => timeText(range.end)).join("\n"),
    overtime: calculated.overtimeHours.toFixed(2).replace(/\.?0+$/, ""),
    nightHours: calculated.nightHours.toFixed(2).replace(/\.?0+$/, ""),
    holidayStartTime: calculated.holidayStartTime,
    holidayEndTime: calculated.holidayEndTime,
  };
  for (const [field, value] of Object.entries(values)) {
    const cell = row.querySelector(`[data-calculated="${field}"]`);
    if (cell) cell.textContent = value || "—";
  }
}

function renderSummary() {
  const records = currentMonthRecords();
  const workdays = records.filter((record) => record.startTime && record.endTime).length;
  const calculations = records.map(getCalculated);
  const workHours = calculations.reduce((sum, record) => sum + record.totalHours, 0);
  const overtime = calculations.reduce((sum, record) => sum + record.overtimeHours, 0);
  const night = calculations.reduce((sum, record) => sum + record.nightHours, 0);
  const leaveDays = records.filter((record) => record.status === "有休").length;
  elements.workdays.querySelector("span").textContent = "日";
  elements.workdays.firstChild.textContent = String(workdays);
  elements.hours.firstChild.textContent = workHours.toFixed(1);
  elements.overtime.firstChild.textContent = overtime.toFixed(1);
  elements.night.firstChild.textContent = night.toFixed(1);
  elements.leaveDays.firstChild.textContent = String(leaveDays);
  elements.tableOvertime.textContent = overtime.toFixed(1);
  elements.tableNight.textContent = night.toFixed(1);
}

function updateRecord(date, field, value, type = "text") {
  const record = { ...getRecord(date) };
  record[field] = value;
  state.records.set(date, record);
  setDirty();
  const row = elements.rows.querySelector(`[data-date="${date}"]`);
  if (row) updateCalculatedRow(row, record);
  renderSummary();
}

function renderMonth() {
  elements.monthLabel.textContent = `${state.year}年 ${state.month}月`;
  renderRows();
}

function moveMonth(offset) {
  const next = new Date(state.year, state.month - 1 + offset, 1);
  state.year = next.getFullYear();
  state.month = next.getMonth() + 1;
  renderMonth();
}

function validateTime(value, date, label) {
  if (value !== "" && (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))) {
    throw new Error(`${date} の${label}が正しくありません。`);
  }
  return value ?? "";
}

function validateRecord(input, index) {
  const row = index + 1;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error(`${row}件目の勤怠データの形式が正しくありません。`);
  }
  const { date } = input;
  if (typeof date !== "string" || !isValidDate(date)) {
    throw new Error(`${row}件目の日付が正しくありません (YYYY-MM-DD)。`);
  }
  const status = input.status ?? "未設定";
  if (!STATUS_OPTIONS.includes(status)) throw new Error(`${date} の勤怠区分が正しくありません。`);
  const record = { ...defaultRecord(date), status };
  for (const [field, label] of [["startTime", "始業時刻"], ["endTime", "終業時刻"]]) {
    record[field] = validateTime(input[field] ?? "", date, label);
  }
  const workContent = input.workContent ?? input.note ?? "";
  if (typeof workContent !== "string") throw new Error(`${date} の勤務内容は文字列で入力してください。`);
  record.workContent = workContent;
  return record;
}

function validateSettings(input = {}) {
  const settings = { ...DEFAULT_SETTINGS, ...input };
  for (const [field, label] of [
    ["standardStart", "所定始業時刻"],
    ["standardEnd", "所定終業時刻"],
    ["nightStart", "深夜時間の開始"],
    ["nightEnd", "深夜時間の終了"],
  ]) {
    if (typeof settings[field] !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(settings[field])) {
      throw new Error(`${label}は時刻を入力してください。`);
    }
  }
  if (settings.standardStart === settings.standardEnd) {
    throw new Error("所定始業時刻と所定終業時刻には異なる時刻を設定してください。");
  }
  const breakMinutes = Number(settings.breakMinutes);
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > 720) {
    throw new Error("休憩時間は0〜720分の整数で入力してください。");
  }
  settings.breakMinutes = breakMinutes;
  return settings;
}

function parseJson(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.records)) {
    throw new Error("JSONの形式が正しくありません。records配列を含むJSONファイルを選択してください。");
  }
  if (![1, 2, 3].includes(data.schemaVersion)) {
    throw new Error("対応していないJSON形式です。勤怠ノートから保存したファイルを選択してください。");
  }
  const records = data.records.map(validateRecord);
  const recordMap = new Map(records.map((record) => [record.date, record]));
  if (recordMap.size !== records.length) throw new Error("同じ日付の勤怠データが重複しています。");
  const employee = data.employee ?? {};
  if (typeof employee !== "object" || Array.isArray(employee)) {
    throw new Error("JSONの社員情報の形式が正しくありません。");
  }
  return {
    records: recordMap,
    settings: validateSettings(data.settings),
    employeeId: typeof employee.employeeId === "string" ? employee.employeeId : "",
    employeeName: typeof employee.name === "string" ? employee.name : "",
  };
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("CSVの引用符が閉じられていません。");
  row.push(field);
  if (row.some((cell) => cell !== "")) rows.push(row);
  return rows;
}

function parseCsv(text) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) throw new Error("CSVに勤怠データがありません。");
  const headers = rows[0].map((header) => header.trim());
  const positions = Object.fromEntries(headers.map((header, index) => [header, index]));
  for (const required of ["date", "status", "startTime", "endTime"]) {
    if (!(required in positions)) throw new Error(`CSVに必須列 "${required}" がありません。`);
  }
  if (!("workContent" in positions) && !("note" in positions)) {
    throw new Error('CSVに必須列 "workContent" がありません。');
  }
  const records = new Map();
  let employeeId = "";
  let employeeName = "";
  let settings = { ...DEFAULT_SETTINGS };
  rows.slice(1).forEach((cells, index) => {
    const value = (key) => positions[key] === undefined ? "" : cells[positions[key]] ?? "";
    const record = validateRecord({
      date: value("date"),
      status: value("status") || "未設定",
      startTime: value("startTime"),
      endTime: value("endTime"),
      workContent: value("workContent") || value("note"),
    }, index + 1);
    if (records.has(record.date)) throw new Error(`${record.date} の勤怠データが重複しています。`);
    records.set(record.date, record);
    if (!employeeId && positions.employeeId !== undefined) employeeId = value("employeeId");
    if (!employeeName && positions.employeeName !== undefined) employeeName = value("employeeName");
    if (index === 0) {
      settings = validateSettings({
        standardStart: value("standardStart") || DEFAULT_SETTINGS.standardStart,
        standardEnd: value("standardEnd") || DEFAULT_SETTINGS.standardEnd,
        breakMinutes: value("breakMinutes") || DEFAULT_SETTINGS.breakMinutes,
        nightStart: value("nightStart") || DEFAULT_SETTINGS.nightStart,
        nightEnd: value("nightEnd") || DEFAULT_SETTINGS.nightEnd,
      });
    }
  });
  return { records, employeeId, employeeName, settings };
}

async function loadFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const imported = file.name.toLowerCase().endsWith(".csv") ? parseCsv(text) : parseJson(text);
    if (state.dirty && !window.confirm("未保存の変更があります。破棄してファイルを読み込みますか？")) return;
    state.records = imported.records;
    state.settings = imported.settings;
    state.employeeId = imported.employeeId;
    state.employeeName = imported.employeeName;
    state.loadedFile = file.name;
    state.dirty = false;
    elements.employeeId.value = state.employeeId;
    elements.employeeName.value = state.employeeName;
    for (const [key, input] of Object.entries(elements.settingInputs)) {
      input.value = String(state.settings[key]);
    }
    const firstDate = Array.from(state.records.keys()).sort()[0];
    if (firstDate) {
      const [year, month] = firstDate.split("-").map(Number);
      state.year = year;
      state.month = month;
    }
    renderMonth();
    renderFileStatus();
    showMessage(`${file.name} を読み込みました。`, "success");
  } catch (error) {
    showMessage(error instanceof Error ? error.message : "ファイルを読み込めませんでした。", "error");
  } finally {
    elements.fileInput.value = "";
  }
}

function quoteCsv(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function getExportRecords() {
  const monthKeys = new Set([`${state.year}-${pad(state.month)}`]);
  for (const date of state.records.keys()) monthKeys.add(date.slice(0, 7));
  const records = [];
  for (const monthKey of Array.from(monthKeys).sort()) {
    const [year, month] = monthKey.split("-").map(Number);
    const days = new Date(year, month, 0).getDate();
    for (let day = 1; day <= days; day += 1) {
      const date = dateKey(year, month, day);
      records.push(state.records.get(date) ?? defaultRecord(date));
    }
  }
  return records;
}

function canExport() {
  try {
    state.settings = validateSettings(state.settings);
  } catch (error) {
    showMessage(error instanceof Error ? error.message : "計算設定を確認してください。", "error");
    return false;
  }
  return true;
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  state.loadedFile = filename;
  state.dirty = false;
  renderFileStatus();
  showMessage(`${filename} をダウンロードしました。`, "success");
}

function fileBaseName() {
  const employee = state.employeeId.trim() || "勤怠";
  return `${employee}_${state.year}-${pad(state.month)}`;
}

function exportJson() {
  if (!canExport()) return;
  const data = {
    schemaVersion: 3,
    employee: { employeeId: state.employeeId, name: state.employeeName },
    settings: state.settings,
    records: getExportRecords(),
  };
  downloadFile(`${fileBaseName()}.json`, `${JSON.stringify(data, null, 2)}\n`, "application/json;charset=utf-8");
}

function exportCsv() {
  if (!canExport()) return;
  const rows = [CSV_HEADERS];
  getExportRecords().forEach((record) => {
    const calculated = getCalculated(record);
    rows.push([
      record.date,
      state.employeeId,
      state.employeeName,
      record.status,
      record.startTime,
      record.endTime,
      record.workContent,
      calculated.overtimeRanges.map((range) => timeText(range.start)).join(" / "),
      calculated.overtimeRanges.map((range) => timeText(range.end)).join(" / "),
      calculated.overtimeHours,
      calculated.nightHours,
      calculated.holidayStartTime,
      calculated.holidayEndTime,
      state.settings.standardStart,
      state.settings.standardEnd,
      state.settings.breakMinutes,
      state.settings.nightStart,
      state.settings.nightEnd,
    ]);
  });
  const csv = rows.map((row) => row.map(quoteCsv).join(",")).join("\r\n");
  downloadFile(`${fileBaseName()}.csv`, `\uFEFF${csv}\r\n`, "text/csv;charset=utf-8");
}

elements.fileInput.addEventListener("change", (event) => {
  const [file] = event.currentTarget.files;
  loadFile(file);
});
elements.employeeId.addEventListener("input", () => {
  state.employeeId = elements.employeeId.value;
  setDirty();
});
elements.employeeName.addEventListener("input", () => {
  state.employeeName = elements.employeeName.value;
  setDirty();
});
document.querySelector("#previous-month").addEventListener("click", () => moveMonth(-1));
document.querySelector("#next-month").addEventListener("click", () => moveMonth(1));
document.querySelector("#export-json").addEventListener("click", exportJson);
document.querySelector("#export-csv").addEventListener("click", exportCsv);
for (const [key, input] of Object.entries(elements.settingInputs)) {
  input.addEventListener("change", () => {
    try {
      const settings = validateSettings({
        ...state.settings,
        [key]: input.type === "number" ? Number(input.value) : input.value,
      });
      state.settings = settings;
      input.value = String(settings[key]);
      setDirty();
      renderRows();
    } catch (error) {
      input.value = String(state.settings[key]);
      showMessage(error instanceof Error ? error.message : "計算設定を確認してください。", "error");
    }
  });
}

renderMonth();
renderFileStatus();
