const http = require("node:http");
const nacl = require("tweetnacl");
const { buildAskResponse } = require("./ask");
const { getConfig } = require("./config");
const { loadWorkbookData } = require("./load-workbook");
const {
  buildDateCommandResponse,
  buildMeCommandResponse,
  buildMissingIdCommandResponse,
  buildNextCommandResponse,
  buildPlayerCommandResponse,
  buildReloadCommandResponse,
  buildTodayCommandResponse,
  buildValidateCommandResponse,
  buildWeekCommandResponse,
} = require("./lineup");

const config = getConfig();
const port = Number(process.env.PORT || 8080);

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readRawBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function verifyDiscordSignature(request, rawBody) {
  if (!config.discordPublicKey) {
    throw new Error("DISCORD_PUBLIC_KEY is required.");
  }

  const signature = request.headers["x-signature-ed25519"];
  const timestamp = request.headers["x-signature-timestamp"];
  if (!signature || !timestamp) return false;

  return nacl.sign.detached.verify(
    Buffer.from(timestamp + rawBody.toString("utf8")),
    Buffer.from(signature, "hex"),
    Buffer.from(config.discordPublicKey, "hex"),
  );
}

function getSubcommand(interaction) {
  return interaction.data?.options?.find((option) => option.type === 1);
}

function getStringOption(subcommand, name) {
  return subcommand?.options?.find((option) => option.name === name)?.value || "";
}

function getUserOption(subcommand, name) {
  return subcommand?.options?.find((option) => option.name === name)?.value || "";
}

function getBooleanOption(subcommand, name) {
  return Boolean(subcommand?.options?.find((option) => option.name === name)?.value);
}

function writeUsageLog(fields) {
  console.log(JSON.stringify({
    event: fields.command === "ask" ? "ask_command_usage" : "touban_command_usage",
    timestamp: new Date().toISOString(),
    ...fields,
  }));
}

function buildHelpResponse() {
  return [
    "【/touban 使い方】",
    "",
    "`/touban today [share:true]`",
    "今日の登板予定を表示します。",
    "",
    "`/touban next [share:true]`",
    "今日以降で一番近い登板予定を表示します。",
    "",
    "`/touban date date:2026-07-21 [share:true]`",
    "指定日の登板予定を表示します。",
    "",
    "`/touban player user:@ユーザー [share:true]`",
    "指定ユーザーの今日以降の登板予定を表示します。",
    "",
    "`/touban me [share:true]`",
    "自分の今日以降の登板予定を表示します。",
    "",
    "`/touban week [share:true]`",
    "今後7日間の登板予定を表示します。",
    "",
    "`/touban reload`",
    "lineup.xlsxの読み込み状況を表示します。",
    "",
    "`/touban missing-id`",
    "Discord ID未設定の登板者を表示します。",
    "",
    "`/touban validate`",
    "schedule/masterの整合性を検証します。",
    "",
    "※通常は自分だけに表示されます。`share:true` を付けるとチャンネルに公開されます。",
  ].join("\n");
}

function buildUserHelpResponse(config = {}) {
  const channelLabel = config.commandChannelIds && config.commandChannelIds.length > 0
    ? config.commandChannelIds.map((id) => `<#${id}>`).join(" / ")
    : "管理者が指定したチャンネル";

  return [
    "【登板予定の確認方法】",
    `このBotは、次のチャンネルで利用できます：${channelLabel}`,
    "",
    "■ 今日の予定を見る",
    "`/touban today`",
    "",
    "■ 次の予定を見る",
    "`/touban next`",
    "",
    "■ 自分の予定を見る",
    "`/touban me`",
    "",
    "■ 今後7日間の予定を見る",
    "`/touban week`",
    "",
    "■ 日付を指定する",
    "`/touban date date:2026-07-21`",
    "※ 日付部分を確認したい日に変更してください。",
    "",
    "■ メンバーを指定する",
    "`/touban player user:@ユーザー`",
    "※ @ユーザー部分で対象メンバーを選択してください。",
    "",
    "【結果の公開範囲】",
    "通常は実行した本人だけに表示されます。",
    "チャンネル全員に見せる場合は `share:true` を付けます。",
    "例：`/touban next share:true`",
  ].join("\n");
}

async function buildToubanResponse(interaction) {
  const subcommand = getSubcommand(interaction);
  const share = getBooleanOption(subcommand, "share");
  const { scheduleRows, masterRows } = await loadWorkbookData(config);
  const invokingUserId = interaction.member?.user?.id || interaction.user?.id || "";
  let content;

  if (subcommand?.name === "today") {
    content = buildTodayCommandResponse(scheduleRows, masterRows, config.timezone).content;
    return { content, share };
  }

  if (subcommand?.name === "next") {
    content = buildNextCommandResponse(scheduleRows, masterRows, config.timezone).content;
    return { content, share };
  }

  if (subcommand?.name === "date") {
    content = buildDateCommandResponse(scheduleRows, masterRows, getStringOption(subcommand, "date")).content;
    return { content, share };
  }

  if (subcommand?.name === "player") {
    content = buildPlayerCommandResponse(scheduleRows, masterRows, getUserOption(subcommand, "user"), config.timezone).content;
    return { content, share };
  }

  if (subcommand?.name === "me") {
    content = buildMeCommandResponse(scheduleRows, masterRows, invokingUserId, config.timezone).content;
    return { content, share };
  }

  if (subcommand?.name === "week") {
    content = buildWeekCommandResponse(scheduleRows, masterRows, config.timezone).content;
    return { content, share };
  }

  if (subcommand?.name === "reload") {
    return { content: buildReloadCommandResponse(scheduleRows, masterRows).content, share: false };
  }

  if (subcommand?.name === "missing-id") {
    return { content: buildMissingIdCommandResponse(scheduleRows, masterRows).content, share: false };
  }

  if (subcommand?.name === "validate") {
    return { content: buildValidateCommandResponse(scheduleRows, masterRows).content, share: false };
  }

  return { content: buildUserHelpResponse(config), share: false };
}

function buildUsageLogBase(interaction) {
  const subcommand = getSubcommand(interaction);
  return {
    interactionId: interaction.id,
    guildId: interaction.guild_id || "",
    channelId: interaction.channel_id || "",
    userId: interaction.member?.user?.id || interaction.user?.id || "",
    username: interaction.member?.user?.username || interaction.user?.username || "",
    globalName: interaction.member?.user?.global_name || interaction.user?.global_name || "",
    command: interaction.data?.name || "",
    subcommand: subcommand?.name || "",
    share: getBooleanOption(subcommand, "share"),
    dateOption: getStringOption(subcommand, "date"),
    userOption: getUserOption(subcommand, "user"),
  };
}

async function handleInteraction(request, response) {
  const rawBody = await readRawBody(request);
  if (!verifyDiscordSignature(request, rawBody)) {
    json(response, 401, { error: "invalid request signature" });
    return;
  }

  const interaction = JSON.parse(rawBody.toString("utf8"));

  if (interaction.type === 1) {
    json(response, 200, { type: 1 });
    return;
  }

  if (interaction.type !== 2 || !["touban", "ask"].includes(interaction.data?.name)) {
    json(response, 200, {
      type: 4,
      data: { content: "未対応のコマンドです。", flags: 64 },
    });
    return;
  }

  if (config.commandChannelIds.length && !config.commandChannelIds.includes(interaction.channel_id)) {
    json(response, 200, {
      type: 4,
      data: {
        content: "このチャンネルではBotコマンドを実行できません。指定されたコマンド用チャンネルで実行してください。",
        flags: 64,
      },
    });
    return;
  }

  try {
    const usageBase = buildUsageLogBase(interaction);
    const result = interaction.data.name === "ask"
      ? await buildAskResponse(config, interaction)
      : await buildToubanResponse(interaction);
    writeUsageLog({
      ...usageBase,
      status: "success",
      responseLength: result.content.length,
    });
    const data = {
      content: result.content,
      allowed_mentions: { parse: ["users"] },
    };
    if (!result.share) data.flags = 64;

    json(response, 200, {
      type: 4,
      data,
    });
  } catch (error) {
    console.error(error);
    writeUsageLog({
      ...buildUsageLogBase(interaction),
      status: "error",
      errorMessage: error.message,
    });
    json(response, 200, {
      type: 4,
      data: {
        content: `予定の取得に失敗しました: ${error.message}`,
        flags: 64,
      },
    });
  }
}

const server = http.createServer((request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    json(response, 200, { ok: true });
    return;
  }

  if (request.method === "POST" && request.url === "/interactions") {
    handleInteraction(request, response).catch((error) => {
      console.error(error);
      json(response, 500, { error: "internal server error" });
    });
    return;
  }

  json(response, 404, { error: "not found" });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Discord interactions server listening on ${port}`);
});
