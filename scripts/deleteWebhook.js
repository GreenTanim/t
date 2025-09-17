import 'dotenv/config';
import fetch from 'node-fetch';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('Missing TELEGRAM_BOT_TOKEN');
  process.exit(1);
}

const url = `https://api.telegram.org/bot${token}/deleteWebhook`;

fetch(url)
  .then(res => res.json())
  .then(json => {
    console.log('deleteWebhook result:', json);
  })
  .catch(err => {
    console.error('Error deleting webhook:', err);
    process.exit(1);
  });