const { getConfig } = require("./config");

function boolOption() {
  return {
    type: 5,
    name: "share",
    description: "結果をチャンネルに公開します",
    required: false,
  };
}

const toubanCommand = {
  name: "touban",
  description: "登板予定を確認します",
  options: [
    {
      type: 1,
      name: "today",
      description: "今日の登板予定を表示します",
      options: [boolOption()],
    },
    {
      type: 1,
      name: "next",
      description: "次の登板予定を表示します",
      options: [boolOption()],
    },
    {
      type: 1,
      name: "date",
      description: "指定日の登板予定を表示します",
      options: [
        {
          type: 3,
          name: "date",
          description: "YYYY-MM-DD または YYYY/MM/DD",
          required: true,
        },
        boolOption(),
      ],
    },
    {
      type: 1,
      name: "player",
      description: "指定ユーザーの今日以降の登板予定を表示します",
      options: [
        {
          type: 6,
          name: "user",
          description: "確認したいユーザー",
          required: true,
        },
        boolOption(),
      ],
    },
    {
      type: 1,
      name: "me",
      description: "自分の今日以降の登板予定を表示します",
      options: [boolOption()],
    },
    {
      type: 1,
      name: "week",
      description: "今後7日間の登板予定を表示します",
      options: [boolOption()],
    },
    {
      type: 1,
      name: "reload",
      description: "lineup.xlsxの読み込み状況を表示します",
    },
    {
      type: 1,
      name: "missing-id",
      description: "Discord ID未設定の登板者を表示します",
    },
    {
      type: 1,
      name: "validate",
      description: "schedule/masterの整合性を検証します",
    },
    {
      type: 1,
      name: "help",
      description: "コマンドの使い方を表示します",
    },
  ],
};

const askCommand = {
  name: "ask",
  description: "許可されたチャンネルから関連する投稿を探します",
  options: [{
    type: 3,
    name: "question",
    description: "探したい内容を自然な文章で入力してください",
    required: true,
    max_length: 300,
  }],
};

async function main() {
  const config = getConfig();
  if (!config.discordToken || !config.discordApplicationId) {
    throw new Error("DISCORD_TOKEN and DISCORD_APPLICATION_ID are required.");
  }

  const route = config.discordGuildId
    ? `applications/${config.discordApplicationId}/guilds/${config.discordGuildId}/commands`
    : `applications/${config.discordApplicationId}/commands`;

  const response = await fetch(`https://discord.com/api/v10/${route}`, {
    method: "PUT",
    headers: {
      authorization: `Bot ${config.discordToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify([toubanCommand, askCommand]),
  });

  if (!response.ok) {
    throw new Error(`Command registration failed: ${response.status} ${response.statusText} ${await response.text()}`);
  }

  console.log(config.discordGuildId ? "Registered guild commands: /touban, /ask" : "Registered global commands: /touban, /ask");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
