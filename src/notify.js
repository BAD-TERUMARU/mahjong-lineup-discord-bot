const { getConfig } = require("./config");
const { loadWorkbookData } = require("./load-workbook");
const { buildNotification, getTodayIsoDate } = require("./lineup");
const { postDiscordMessage } = require("./discord");

async function main() {
  const config = getConfig();
  const targetDate = config.targetDate || getTodayIsoDate(config.timezone);
  const { scheduleRows, masterRows } = await loadWorkbookData(config);
  const notification = buildNotification(scheduleRows, masterRows, targetDate);

  await postDiscordMessage(config, notification.content);
  console.log(`Notification completed: ${notification.kind} ${targetDate}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

