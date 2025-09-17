import { bot } from '../src/bot.js';

// Vercel Serverless Function entry
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      return res.status(200).json({ ok: true, message: 'Use POST to receive updates from Telegram' });
    }
    if (req.method !== 'POST') {
      return res.status(405).json({ ok: false, error: 'Method not allowed' });
    }

    // Pass the update to Telegraf's webhook callback
    await bot.handleUpdate(req.body);
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Webhook handler error:', error);
    return res.status(500).json({ ok: false });
  }
}