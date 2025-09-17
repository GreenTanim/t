import 'dotenv/config';
import fetch from 'node-fetch';

const token = process.env.TELEGRAM_BOT_TOKEN;
const webhookUrl = process.env.WEBHOOK_URL; // e.g. https://your-vercel-app.vercel.app/api/telegram-webhook

if (!token || !webhookUrl) {
  console.error('Missing TELEGRAM_BOT_TOKEN or WEBHOOK_URL');
  process.exit(1);
}

const url = `https://api.telegram.org/bot${token}/setWebhook`;

fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url: webhookUrl })
})
  .then(res => res.json())
  .then(json => {
    console.log('setWebhook result:', json);
  })
  .catch(err => {
    console.error('Error setting webhook:', err);
    process.exit(1);
  });