import 'dotenv/config';
import { bot } from './bot.js';

// Local development: long polling
bot.launch().then(() => {
  console.log('Bot started with long polling (dev mode)');
});

// Enable graceful stop
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));