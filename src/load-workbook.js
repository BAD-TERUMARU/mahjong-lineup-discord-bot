const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Storage } = require("@google-cloud/storage");
const ExcelJS = require("exceljs");

async function downloadFromGcs(config) {
  if (!config.gcsBucket || !config.gcsObject) {
    throw new Error("GCS_BUCKET and GCS_OBJECT are required when LINEUP_SOURCE=gcs.");
  }

  const storage = new Storage();
  const tmpPath = path.join(os.tmpdir(), `lineup-${Date.now()}.xlsx`);
  await storage.bucket(config.gcsBucket).file(config.gcsObject).download({ destination: tmpPath });
  return tmpPath;
}

async function resolveWorkbookPath(config) {
  if (config.lineupSource === "gcs") return downloadFromGcs(config);
  if (config.lineupSource === "local") return config.lineupLocalPath;
  throw new Error(`Unsupported LINEUP_SOURCE: ${config.lineupSource}`);
}

function readSheet(workbook, sheetName) {
  const sheet = workbook.getWorksheet(sheetName);
  if (!sheet) {
    throw new Error(`Sheet not found: ${sheetName}`);
  }

  const headerRow = sheet.getRow(1);
  const headers = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = String(cell.value || "").trim();
  });

  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const record = {};
    headers.forEach((header, colNumber) => {
      if (!header) return;
      const cell = row.getCell(colNumber);
      record[header] = cell.value?.text || cell.value?.result || cell.value || "";
    });
    rows.push(record);
  });

  return rows;
}

async function loadWorkbookData(config) {
  const workbookPath = await resolveWorkbookPath(config);
  await fs.access(workbookPath);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(workbookPath);

  return {
    scheduleRows: readSheet(workbook, config.scheduleSheet),
    masterRows: readSheet(workbook, config.masterSheet),
  };
}

module.exports = {
  loadWorkbookData,
};
