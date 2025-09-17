import { Telegraf, Markup } from 'telegraf';
import { createClient } from '@supabase/supabase-js';

// Environment variables
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!BOT_TOKEN) throw new Error('Missing TELEGRAM_BOT_TOKEN env var');
if (!SUPABASE_URL) throw new Error('Missing SUPABASE_URL env var');
if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY (preferred) or SUPABASE_ANON_KEY env var');

// Supabase client (server-side key only, do NOT expose to clients)
export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Init bot (do NOT start polling here; exported for both dev and webhook)
export const bot = new Telegraf(BOT_TOKEN);

// --- Helpers ---
export function displayNameFromTelegramUser(user) {
  if (!user) return 'Unknown';
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  return name || user.username || `User ${user.id}`;
}

async function getOrCreateUser(telegramUser) {
  // 1) Try to find existing
  const { data: existing, error: selErr } = await supabase
    .from('users')
    .select('*')
    .eq('telegram_id', telegramUser.id)
    .maybeSingle();

  if (selErr && selErr.code !== 'PGRST116') {
    // PGRST116 often indicates no rows; ignore that
    console.error('Supabase select error:', selErr);
  }

  if (existing) {
    // Optionally update profile fields (without touching balance)
    await supabase
      .from('users')
      .update({
        first_name: telegramUser.first_name || null,
        last_name: telegramUser.last_name || null,
        username: telegramUser.username || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);
    return existing;
  }

  // 2) Create with initial balance 100
  const { data: created, error: insErr } = await supabase
    .from('users')
    .insert({
      telegram_id: telegramUser.id,
      first_name: telegramUser.first_name || null,
      last_name: telegramUser.last_name || null,
      username: telegramUser.username || null,
      balance: 100,
    })
    .select('*')
    .single();

  if (insErr) {
    console.error('Supabase insert error:', insErr);
    throw insErr;
  }
  return created;
}

async function getUserAvatarFileId(ctx, userId) {
  try {
    const photos = await ctx.telegram.getUserProfilePhotos(userId, 0, 1);
    if (photos.total_count > 0 && photos.photos?.length > 0) {
      const sizes = photos.photos[0];
      const best = sizes[sizes.length - 1];
      return best.file_id;
    }
    return null;
  } catch (err) {
    console.warn('Could not get user profile photos:', err.message);
    return null;
  }
}

function homeKeyboard(name, balance) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(`👤 ${name}`, 'noop'),
      Markup.button.callback(`Balance: ${balance} Pixels`, 'noop'),
    ],
    [
      Markup.button.callback('➕ Earn +10', 'earn'),
      Markup.button.callback('➖ Spend -10', 'spend'),
    ],
    [Markup.button.callback('🔄 Refresh', 'refresh')],
  ]);
}

function homeCaption(name, balance) {
  return `📱 ${name}\n💰 Balance: ${balance} Pixels`;
}

async function sendHome(ctx, userRecord) {
  const name = displayNameFromTelegramUser(ctx.from);
  const balance = userRecord.balance ?? 0;
  const avatarFileId = await getUserAvatarFileId(ctx, ctx.from.id);

  const keyboard = homeKeyboard(name, balance);
  const caption = homeCaption(name, balance);

  if (avatarFileId) {
    return ctx.replyWithPhoto(avatarFileId, {
      caption,
      ...keyboard,
    });
  } else {
    return ctx.reply(caption, {
      ...keyboard,
    });
  }
}

async function updateBalance(telegramId, delta) {
  // Fetch current
  const { data: user, error: errSel } = await supabase
    .from('users')
    .select('*')
    .eq('telegram_id', telegramId)
    .single();
  if (errSel) throw errSel;

  const newBalance = Math.max(0, (user.balance || 0) + delta);
  const { data: updated, error: errUpd } = await supabase
    .from('users')
    .update({ balance: newBalance, updated_at: new Date().toISOString() })
    .eq('id', user.id)
    .select('*')
    .single();
  if (errUpd) throw errUpd;
  return updated;
}

async function refreshHome(ctx) {
  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('telegram_id', ctx.from.id)
    .single();
  if (error) {
    await ctx.answerCbQuery('Could not load user');
    return;
  }

  const name = displayNameFromTelegramUser(ctx.from);
  const caption = homeCaption(name, user.balance ?? 0);
  const keyboard = homeKeyboard(name, user.balance ?? 0);

  const hasPhoto = Boolean(ctx.callbackQuery?.message?.photo);
  try {
    if (hasPhoto) {
      await ctx.editMessageCaption(caption, keyboard);
    } else {
      await ctx.editMessageText(caption, keyboard);
    }
  } catch (e) {
    // If edit fails (e.g. message too old), send a new one
    await sendHome(ctx, user);
  }
}

// --- Commands & Actions ---
bot.start(async (ctx) => {
  const userRecord = await getOrCreateUser(ctx.from);
  await sendHome(ctx, userRecord);
});

bot.command('home', async (ctx) => {
  const userRecord = await getOrCreateUser(ctx.from);
  await sendHome(ctx, userRecord);
});

bot.action('noop', async (ctx) => ctx.answerCbQuery(''));

bot.action('earn', async (ctx) => {
  try {
    const updated = await updateBalance(ctx.from.id, +10);
    await ctx.answerCbQuery('Earned +10!');
    await refreshHome(ctx);
  } catch (e) {
    console.error(e);
    await ctx.answerCbQuery('Failed to update balance');
  }
});

bot.action('spend', async (ctx) => {
  try {
    const updated = await updateBalance(ctx.from.id, -10);
    await ctx.answerCbQuery('Spent -10!');
    await refreshHome(ctx);
  } catch (e) {
    console.error(e);
    await ctx.answerCbQuery('Failed to update balance');
  }
});

bot.action('refresh', async (ctx) => refreshHome(ctx));