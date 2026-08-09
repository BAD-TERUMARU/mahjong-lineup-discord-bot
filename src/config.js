const fs = require("node:fs");
const path = require("node:path");

function loadDotEnv(filePath = path.join(process.cwd(), ".env")) {
  if (!fs.existsSync(filePath)) return;

  const text = fs.readFileSync(filePath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const index = line.indexOf("=");
    if (index === -1) continue;

    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function getConfig() {
  loadDotEnv();

  return {
    discordToken: process.env.DISCORD_TOKEN,
    discordApplicationId: process.env.DISCORD_APPLICATION_ID || process.env.DISCORD_CLIENT_ID,
    discordGuildId: process.env.DISCORD_GUILD_ID || "",
    discordPublicKey: process.env.DISCORD_PUBLIC_KEY || "",
    discordChannelId: process.env.DISCORD_CHANNEL_ID,
    timezone: process.env.TIMEZONE || "Asia/Tokyo",
    targetDate: process.env.TARGET_DATE || "",
    lineupSource: process.env.LINEUP_SOURCE || "local",
    lineupLocalPath: process.env.LINEUP_LOCAL_PATH || "./data/lineup.xlsx",
    gcsBucket: process.env.GCS_BUCKET || "",
    gcsObject: process.env.GCS_OBJECT || "lineup/lineup.xlsx",
    spreadsheetId: process.env.SPREADSHEET_ID || "",
    scheduleSheet: process.env.SCHEDULE_SHEET || "schedule",
    masterSheet: process.env.MASTER_SHEET || "master",
    dryRun: String(process.env.DRY_RUN || "").toLowerCase() === "true",
    askChannelIds: process.env.ASK_CHANNEL_IDS || "",
    askMessagesPerChannel: Number(process.env.ASK_MESSAGES_PER_CHANNEL || 50),
    askResultLimit: Math.min(Math.max(Number(process.env.ASK_RESULT_LIMIT || 3), 1), 5),
    commandChannelIds: String(process.env.COMMAND_CHANNEL_IDS || "").split(/[;,]/).map((id) => id.trim()).filter(Boolean),
  };
}

module.exports = {
  getConfig,
};
