const API = "https://discord.com/api/v10";

function splitChannelIds(value) {
  return String(value || "").split(/[;,]/).map((x) => x.trim()).filter(Boolean);
}

function normalize(text) {
  return String(text || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
}

function tokenize(text) {
  const source = String(text || "").normalize("NFKC").toLowerCase();
  const terms = source.match(/[a-z0-9_-]{2,}|[一-龠々ぁ-んァ-ヶー]{2,}/gu) || [];
  const compact = normalize(source);
  if (/[一-龠々ぁ-んァ-ヶー]/u.test(compact)) {
    for (let i = 0; i < compact.length - 1; i += 1) terms.push(compact.slice(i, i + 2));
  }
  return [...new Set(terms)];
}

function scoreMessage(message, terms) {
  const text = normalize(message.content);
  return terms.reduce((score, term) => text.includes(normalize(term)) ? score + Math.min(term.length, 8) : score, 0);
}

async function fetchMessages(config, channelId) {
  const limit = Math.min(Math.max(config.askMessagesPerChannel, 1), 100);
  const response = await fetch(`${API}/channels/${channelId}/messages?limit=${limit}`, {
    headers: { authorization: `Bot ${config.discordToken}` },
  });
  if (!response.ok) throw new Error(`Discord API failed for channel ${channelId} (${response.status})`);
  return (await response.json()).filter((x) => x.content && !x.author?.bot).map((x) => ({ ...x, channelId }));
}

async function collectCandidates(config, question) {
  const ids = splitChannelIds(config.askChannelIds);
  if (!ids.length) throw new Error("ASK_CHANNEL_IDS is not configured.");
  if (!config.discordToken) throw new Error("DISCORD_TOKEN is not configured.");
  const results = await Promise.allSettled(ids.map((id) => fetchMessages(config, id)));
  const messages = results.filter((x) => x.status === "fulfilled").flatMap((x) => x.value);
  const failures = results.filter((x) => x.status === "rejected");
  failures.forEach((x) => console.warn(JSON.stringify({ event: "ask_channel_skipped", message: x.reason?.message || String(x.reason) })));
  if (failures.length === results.length) throw new Error("検索対象チャンネルを読み取れません。Botの権限を確認してください。");
  const terms = tokenize(question);
  return messages.map((x) => ({ ...x, score: scoreMessage(x, terms) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, config.askResultLimit);
}

function formatResults(items, guildId) {
  if (!items.length) return "許可されたチャンネルの直近投稿に関連情報が見つかりませんでした。質問の語句や日付を変えてお試しください。";
  const lines = ["関連する投稿を見つけました。内容をご確認ください。", ""];
  items.forEach((item, i) => {
    const text = item.content.replace(/\s+/g, " ").trim();
    const excerpt = text.length > 300 ? `${text.slice(0, 299)}…` : text;
    const author = item.author?.global_name || item.author?.username || "不明";
    const url = `https://discord.com/channels/${guildId}/${item.channelId}/${item.id}`;
    lines.push(`${i + 1}. ${excerpt}`);
    lines.push(`   — ${author} / [元の投稿](${url})`);
  });
  lines.push("", "※ 検索結果です。最終判断は元の投稿をご確認ください。");
  return lines.join("\n").slice(0, 2000);
}

async function buildAskResponse(config, interaction) {
  const question = interaction.data?.options?.find((x) => x.name === "question")?.value?.trim() || "";
  if (!question) return { content: "質問を入力してください。", share: false };
  if (!interaction.guild_id) return { content: "サーバー内で使用してください。", share: false };
  return { content: formatResults(await collectCandidates(config, question), interaction.guild_id), share: false };
}

module.exports = { buildAskResponse, collectCandidates, formatResults, normalize, scoreMessage, splitChannelIds, tokenize };
