function getTodayIsoDate(timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(dateIso, days) {
  const date = new Date(`${dateIso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function normalizeDate(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);

  const text = String(value).trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(text)) {
    const [year, month, day] = text.split("-");
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(text)) {
    const [year, month, day] = text.split("/");
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return text;
}

function getPlayerName(row) {
  return String(row.player || row.name || row.display_name || "").trim();
}

function getDiscordUserId(row) {
  return String(row.discord_user_id || row.discordUserId || "").trim();
}

function buildMasterMap(masterRows) {
  const map = new Map();
  for (const row of masterRows) {
    const player = getPlayerName(row);
    const discordUserId = getDiscordUserId(row);
    if (!player || !discordUserId) continue;
    map.set(player, discordUserId);
  }
  return map;
}

function formatDateWithWeekday(dateIso, weekday) {
  return weekday ? `${dateIso}(${weekday})` : dateIso;
}

function buildOpponentLines(row) {
  return [row.opponent_1, row.opponent_2, row.opponent_3]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(" / ");
}

function getRoundLabel(row) {
  return row.round ? `第${row.round}試合` : "試合";
}

function findScheduleRows(scheduleRows, targetDate) {
  return scheduleRows.filter((row) => normalizeDate(row.date) === targetDate);
}

function sortScheduleRows(rows) {
  return [...rows].sort((a, b) => {
    const dateDiff = normalizeDate(a.date).localeCompare(normalizeDate(b.date));
    if (dateDiff !== 0) return dateDiff;
    return Number(a.round || 0) - Number(b.round || 0);
  });
}

function findNextScheduleDate(scheduleRows, today) {
  return scheduleRows
    .map((row) => normalizeDate(row.date))
    .filter((date) => date && date >= today)
    .sort()[0] || "";
}

function findPlayerNameByDiscordId(masterRows, discordUserId) {
  const target = String(discordUserId || "").trim();
  const row = masterRows.find((item) => getDiscordUserId(item) === target);
  return row ? getPlayerName(row) : "";
}

function buildLineupBlock({ row, discordUserId }) {
  const note = String(row.note || "").trim();

  return [
    `■ ${getRoundLabel(row)}`,
    `登板者: <@${discordUserId}>`,
    note,
  ].filter(Boolean).join("\n");
}

function buildByeMessage(targetDate, { mention = true } = {}) {
  return [
    mention ? "@channel" : "",
    `【抜け番】${targetDate}`,
    "本日は抜け番です。",
  ].filter(Boolean).join("\n");
}

function buildLineupMessage({ rows, targetDate, playerToDiscordId }) {
  const firstRow = rows[0];
  const dateLabel = formatDateWithWeekday(targetDate, firstRow.weekday);
  const sortedRows = sortScheduleRows(rows);
  const opponentGroups = [...new Set(sortedRows.map((row) => buildOpponentLines(row)).filter(Boolean))];
  const sharedOpponents = opponentGroups.length === 1 ? opponentGroups[0] : "";
  const blocks = sortedRows.map((row) => {
    const player = String(row.player || "").trim();
    const block = buildLineupBlock({ row, discordUserId: playerToDiscordId.get(player) });
    if (sharedOpponents) return block;
    return [
      block,
      `対戦相手: ${buildOpponentLines(row) || "未定"}`,
    ].join("\n");
  });

  return [
    `【登板予定】${dateLabel}`,
    sharedOpponents ? `対戦相手: ${sharedOpponents}` : "",
    ...blocks,
  ].filter(Boolean).join("\n\n");
}

function validateRowsForMessage(rows, masterRows, targetDate) {
  const masterMap = buildMasterMap(masterRows);
  for (const row of rows) {
    const player = String(row.player || "").trim();
    if (!player) {
      const round = row.round ? ` round ${row.round}` : "";
      throw new Error(`player is empty for ${targetDate}${round}.`);
    }
    if (!masterMap.get(player)) {
      throw new Error(`discord_user_id not found for player: ${player}`);
    }
  }
  return masterMap;
}

function buildScheduleMessage(scheduleRows, masterRows, targetDate, options = {}) {
  const rows = findScheduleRows(scheduleRows, targetDate);
  if (rows.length === 0) {
    return {
      kind: "bye",
      content: buildByeMessage(targetDate, { mention: options.mentionBye !== false }),
    };
  }

  const masterMap = validateRowsForMessage(rows, masterRows, targetDate);
  return {
    kind: "lineup",
    content: buildLineupMessage({ rows, targetDate, playerToDiscordId: masterMap }),
  };
}

function buildNotification(scheduleRows, masterRows, targetDate) {
  return buildScheduleMessage(scheduleRows, masterRows, targetDate, { mentionBye: true });
}

function buildTodayCommandResponse(scheduleRows, masterRows, timezone) {
  const targetDate = getTodayIsoDate(timezone);
  return buildScheduleMessage(scheduleRows, masterRows, targetDate, { mentionBye: false });
}

function buildDateCommandResponse(scheduleRows, masterRows, targetDate) {
  return buildScheduleMessage(scheduleRows, masterRows, normalizeDate(targetDate), { mentionBye: false });
}

function buildNextCommandResponse(scheduleRows, masterRows, timezone) {
  const today = getTodayIsoDate(timezone);
  const targetDate = findNextScheduleDate(scheduleRows, today);
  if (!targetDate) {
    return {
      kind: "none",
      content: "今後の登板予定はありません。",
    };
  }
  return buildScheduleMessage(scheduleRows, masterRows, targetDate, { mentionBye: false });
}

function buildPlayerCommandResponse(scheduleRows, masterRows, discordUserId, timezone) {
  const today = getTodayIsoDate(timezone);
  const player = findPlayerNameByDiscordId(masterRows, discordUserId);
  if (!player) {
    return {
      kind: "player",
      content: "指定ユーザーはmasterシートに登録されていません。",
    };
  }

  const rows = sortScheduleRows(scheduleRows)
    .filter((row) => normalizeDate(row.date) >= today)
    .filter((row) => String(row.player || "").trim() === player);

  if (rows.length === 0) {
    return {
      kind: "player",
      content: `${player}さんの今日以降の登板予定はありません。`,
    };
  }

  const blocks = rows.map((row) => {
    const date = formatDateWithWeekday(normalizeDate(row.date), row.weekday);
    const opponents = buildOpponentLines(row) || "未定";
    const note = String(row.note || "").trim();
    return [
      `${date} ${getRoundLabel(row)}`,
      `対戦相手: ${opponents}`,
      note,
    ].filter(Boolean).join("\n");
  });

  return {
    kind: "player",
    content: [
      `【${player}さんの登板予定】`,
      ...blocks,
    ].join("\n\n"),
  };
}

function buildMeCommandResponse(scheduleRows, masterRows, discordUserId, timezone) {
  return buildPlayerCommandResponse(scheduleRows, masterRows, discordUserId, timezone);
}

function buildWeekCommandResponse(scheduleRows, masterRows, timezone) {
  const today = getTodayIsoDate(timezone);
  const endDate = addDays(today, 6);
  const masterMap = buildMasterMap(masterRows);
  const rows = sortScheduleRows(scheduleRows).filter((row) => {
    const date = normalizeDate(row.date);
    return date >= today && date <= endDate;
  });

  if (rows.length === 0) {
    return {
      kind: "week",
      content: `【今後7日間の登板予定】\n${today} 〜 ${endDate}\n予定はありません。`,
    };
  }

  const blocks = rows.map((row) => {
    const date = formatDateWithWeekday(normalizeDate(row.date), row.weekday);
    const player = String(row.player || "").trim();
    const discordUserId = masterMap.get(player);
    const playerLabel = discordUserId ? `<@${discordUserId}>` : player || "未設定";
    const opponents = buildOpponentLines(row) || "未定";
    const note = String(row.note || "").trim();
    return [
      `${date} ${getRoundLabel(row)}`,
      `登板者: ${playerLabel}`,
      `対戦相手: ${opponents}`,
      note,
    ].filter(Boolean).join("\n");
  });

  return {
    kind: "week",
    content: [
      `【今後7日間の登板予定】${today} 〜 ${endDate}`,
      ...blocks,
    ].join("\n\n"),
  };
}

function buildReloadCommandResponse(scheduleRows, masterRows) {
  const dates = scheduleRows.map((row) => normalizeDate(row.date)).filter(Boolean).sort();
  const latestDate = dates[dates.length - 1] || "-";
  const today = getTodayIsoDate("Asia/Tokyo");
  const upcomingCount = dates.filter((date) => date >= today).length;

  return {
    kind: "reload",
    content: [
      "【lineup.xlsx 読み込み結果】",
      `schedule: ${scheduleRows.length}行`,
      `master: ${masterRows.length}行`,
      `最終予定日: ${latestDate}`,
      `今日以降の予定: ${upcomingCount}件`,
    ].join("\n"),
  };
}

function buildMissingIdCommandResponse(scheduleRows, masterRows) {
  const masterMap = buildMasterMap(masterRows);
  const players = [...new Set(scheduleRows.map((row) => String(row.player || "").trim()).filter(Boolean))].sort();
  const missing = players.filter((player) => !masterMap.get(player));

  if (missing.length === 0) {
    return {
      kind: "missing-id",
      content: "Discord ID未設定の登板者はいません。",
    };
  }

  return {
    kind: "missing-id",
    content: [
      "【Discord ID未設定】",
      ...missing.map((player) => `- ${player}`),
    ].join("\n"),
  };
}

function buildValidateCommandResponse(scheduleRows, masterRows) {
  const errors = [];
  const masterMap = buildMasterMap(masterRows);
  const seen = new Set();

  for (const row of scheduleRows) {
    const date = normalizeDate(row.date);
    const round = String(row.round || "").trim();
    const label = `${date || "日付未設定"}${round ? ` 第${round}試合` : ""}`;
    const player = String(row.player || "").trim();
    const key = `${date}:${round}`;

    if (!date) errors.push(`${label}: dateが空、または日付として読めません`);
    if (seen.has(key)) errors.push(`${label}: date + round が重複しています`);
    seen.add(key);
    if (!player) errors.push(`${label}: playerが空です`);
    else if (!masterMap.get(player)) errors.push(`${label}: player "${player}" がmasterに存在しない、またはdiscord_user_id未設定です`);
    if (!buildOpponentLines(row)) errors.push(`${label}: 対戦相手が未設定です`);
  }

  if (errors.length === 0) {
    return {
      kind: "validate",
      content: [
        "【検証結果】",
        "OK",
        `schedule: ${scheduleRows.length}行`,
        `master: ${masterRows.length}行`,
      ].join("\n"),
    };
  }

  return {
    kind: "validate",
    content: [
      "【検証結果】",
      `エラー: ${errors.length}件`,
      ...errors.slice(0, 20).map((error) => `- ${error}`),
      errors.length > 20 ? `...ほか${errors.length - 20}件` : "",
    ].filter(Boolean).join("\n"),
  };
}

module.exports = {
  buildDateCommandResponse,
  buildMeCommandResponse,
  buildMissingIdCommandResponse,
  buildNextCommandResponse,
  buildNotification,
  buildPlayerCommandResponse,
  buildReloadCommandResponse,
  buildTodayCommandResponse,
  buildValidateCommandResponse,
  buildWeekCommandResponse,
  getTodayIsoDate,
  normalizeDate,
};
