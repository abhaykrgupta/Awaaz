import 'dotenv/config';

async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('Set TELEGRAM_BOT_TOKEN in .env first.');
    process.exit(1);
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
  const payload = await res.json();

  if (!payload.ok) {
    console.error('Telegram API error:', JSON.stringify(payload));
    process.exit(1);
  }

  const seen = new Map();
  for (const update of payload.result) {
    const chat = update.message?.chat ?? update.channel_post?.chat ?? update.my_chat_member?.chat;
    if (!chat) continue;
    seen.set(chat.id, chat.title ?? chat.username ?? chat.first_name ?? '(unknown)');
  }

  if (seen.size === 0) {
    console.log('No chats found yet.');
    console.log('Add the bot to each team group, send any message in it, then run this script again.');
    return;
  }

  for (const [id, title] of seen) {
    console.log(`${title}  ->  ${id}`);
  }
}

main();
