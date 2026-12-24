// Accounts: an admin approves an email, the person joins with a one-time code.
// There is no open sign-up, and no email has to be sent.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const ORIGINS = ['https://aldogordoni.github.io', 'http://localhost:4200'];
const DAY = 86_400_000;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
};
const hash = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
const newCode = () => {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map((b) => letters[b % letters.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
};
const cleanEmail = (v: unknown) => {
  const email = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200 ? email : '';
};

Deno.serve(async (req) => {
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });

  try {
    const body = await req.json().catch(() => ({}));

    if (body.action === 'join') {
      const refused = () => reply(400, { error: 'That email and code don’t match an open invite.' });
      const email = cleanEmail(body.email);
      const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email || !code) return refused();
      if (password.length < 10 || password.length > 72) return reply(400, { error: 'Use a password of 10 to 72 characters.' });

      const { data: invite } = await admin.from('invites').select('*').eq('email', email).maybeSingle();
      if (!invite || invite.used_at || Date.parse(invite.expires_at) < Date.now() || invite.attempts >= 8) return refused();
      // Count the try first, so that parallel guesses cannot pass the limit
      const { data: counted } = await admin.from('invites').update({ attempts: invite.attempts + 1 })
        .eq('email', email).eq('attempts', invite.attempts).select('email');
      if (!counted?.length) return refused();
      if ((await hash(email + ':' + code)) !== invite.code_hash) return refused();

      const { data: member } = await admin.from('members').select('user_id').eq('email', email).maybeSingle();
      let userId = member?.user_id as string | undefined;
      if (!userId) {
        const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        if (made.data.user) userId = made.data.user.id;
        else {
          // Somebody has started a sign-up with this email and never confirmed it
          const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
          userId = list?.users.find((u) => u.email?.toLowerCase() === email)?.id;
        }
        if (!userId) throw made.error ?? new Error('No user');
      }
      const set = await admin.auth.admin.updateUserById(userId, { password, email_confirm: true });
      if (set.error) return reply(400, { error: 'That password was not accepted. Try a longer, less common one.' });

      if (!member) {
        const added = await admin.from('members').insert({ user_id: userId, email, role: invite.role });
        if (added.error) throw added.error;
        if (Array.isArray(invite.starter) && invite.starter.length) {
          const rows = invite.starter.map((h: Record<string, unknown>) => ({ ...h, user_id: userId }));
          const put = await admin.from('holdings').upsert(rows, { onConflict: 'user_id,symbol', ignoreDuplicates: true });
          if (put.error) console.error('starter holdings', put.error.message);
        }
      }
      await admin.from('invites').update({ used_at: new Date().toISOString(), starter: null }).eq('email', email);
      return reply(200, { ok: true });
    }

    // Everything else is for an admin
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return reply(401, { error: 'Sign in first.' });
    const { data: me } = await admin.from('members').select('role').eq('user_id', who.user.id).maybeSingle();
    if (me?.role !== 'admin') return reply(403, { error: 'Only an admin can do this.' });

    if (body.action === 'list') {
      const [members, invites] = await Promise.all([
        admin.from('members').select('user_id,email,role,created_at').order('created_at'),
        admin.from('invites').select('email,expires_at,used_at').is('used_at', null).order('created_at'),
      ]);
      return reply(200, { members: members.data ?? [], invites: invites.data ?? [] });
    }
    // A new person, or a password reset for a member: both get a one-time code
    if (body.action === 'invite') {
      const email = cleanEmail(body.email);
      if (!email) return reply(400, { error: 'Enter a full email address.' });
      const code = newCode();
      const { data: member } = await admin.from('members').select('role').eq('email', email).maybeSingle();
      const { error } = await admin.from('invites').upsert({
        email, code_hash: await hash(email + ':' + code), role: member?.role ?? 'member', attempts: 0, used_at: null,
        expires_at: new Date(Date.now() + 7 * DAY).toISOString(),
      });
      if (error) throw error;
      return reply(200, { email, code });
    }
    if (body.action === 'cancel') {
      await admin.from('invites').delete().eq('email', cleanEmail(body.email)).is('used_at', null);
      return reply(200, { ok: true });
    }
    return reply(400, { error: 'Unknown action' });
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'Something went wrong. Try again in a minute.' });
  }
});
