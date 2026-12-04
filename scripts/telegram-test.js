import 'dotenv/config';
import { sendTeamMessage, logTelegramConfig } from '../server/src/notify/telegram.js';

logTelegramConfig();

// 'test' has no team-specific env mapping, so this always targets TELEGRAM_CHAT_DEFAULT.
const ok = await sendTeamMessage('test', `Awaaz Telegram test message - ${new Date().toLocaleString()}`);

if (ok) {
  console.log('Sent successfully to TELEGRAM_CHAT_DEFAULT.');
} else {
  console.log('Not sent - check TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_DEFAULT in .env.');
  process.exitCode = 1;
}
