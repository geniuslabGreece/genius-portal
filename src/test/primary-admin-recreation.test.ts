// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../../drizzle/migrations/0005_restore_primary_admins_on_verified_signup.sql', import.meta.url), 'utf8');
const db = new PGlite();
const id = '00000000-0000-4000-8000-000000000001';
const recreatedId = '00000000-0000-4000-8000-000000000002';
const expectedRoles = ['admin', 'customer_admin', 'customer_user'];

async function signup(email: string, verified = true, userId = id) {
  await db.query(`INSERT INTO auth.users (id, email, email_confirmed_at)
    VALUES ($1, $2, $3)`, [userId, email, verified ? '2026-12-07T00:00:00Z' : null]);
}
async function roles(userId = id) {
  const result = await db.query<{ role: string }>(
    'SELECT role::text FROM public.user_roles WHERE user_id = $1 ORDER BY role::text', [userId]);
  return result.rows.map(row => row.role);
}

beforeAll(async () => {
  // Execute the shipped migration against real PostgreSQL semantics in isolation.
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TYPE public.app_role AS ENUM ('admin', 'customer_admin', 'customer_user');
    CREATE TABLE auth.users (
      id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz,
      raw_user_meta_data jsonb DEFAULT '{}', raw_app_meta_data jsonb DEFAULT '{}'
    );
    CREATE TABLE public.profiles (
      id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
      email text NOT NULL, full_name text, avatar_url text, customer_id uuid, provider text
    );
    CREATE TABLE public.user_roles (
      user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
      role public.app_role NOT NULL, UNIQUE(user_id, role)
    );
  `);
  await db.exec(migration);
  await db.exec(`CREATE TRIGGER protect_primary_portal_admin_roles_trigger
    BEFORE UPDATE OR DELETE ON public.user_roles FOR EACH ROW
    EXECUTE FUNCTION public.protect_primary_portal_admin_roles();`);
}, 30000);
beforeEach(async () => { await db.exec('DELETE FROM auth.users'); });
afterAll(async () => { await db.close(); });

describe('verified primary administrator lifecycle', () => {
  for (const email of ['john.zontos@gmail.com', 'johnz@geniusnet.gr']) {
    it(`restores all roles after deleting and recreating ${email}`, async () => {
      await signup(email);
      expect(await roles()).toEqual(expectedRoles);
      await db.query('DELETE FROM auth.users WHERE id = $1', [id]);
      expect(await roles()).toEqual([]);
      expect((await db.query('SELECT id FROM public.profiles WHERE id = $1', [id])).rows).toEqual([]);
      await signup(email, true, recreatedId);
      expect(await roles(recreatedId)).toEqual(expectedRoles);
      const profile = await db.query<{ customer_id: string | null }>(
        'SELECT customer_id FROM public.profiles WHERE id = $1', [recreatedId]);
      expect(profile.rows).toEqual([{ customer_id: null }]);
    });
    it(`waits for email confirmation before granting ${email} administrator access`, async () => {
      await signup(email, false);
      expect(await roles()).toEqual([]);
      await db.query('UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1', [id]);
      expect(await roles()).toEqual(expectedRoles);
    });
  }
  it('does not grant primary roles to another verified account or spoofed metadata', async () => {
    await signup('ordinary@example.com');
    await db.query(`UPDATE auth.users SET raw_user_meta_data =
      '{"email":"john.zontos@gmail.com","role":"admin"}' WHERE id = $1`, [id]);
    expect(await roles()).toEqual([]);
  });
  it('normalizes email case and remains idempotent on repeated confirmation updates', async () => {
    await signup('JOHN.ZONTOS@GMAIL.COM');
    await db.query('UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1', [id]);
    expect(await roles()).toEqual(expectedRoles);
  });
  it('repairs an existing profile without binding the portal admin to one company', async () => {
    await signup('john.zontos@gmail.com', false);
    await db.query(`INSERT INTO public.profiles (id, email, customer_id)
      VALUES ($1, 'john.zontos@gmail.com', $2)`, [id, recreatedId]);
    await db.query('UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1', [id]);
    expect((await db.query('SELECT customer_id FROM public.profiles WHERE id = $1', [id])).rows)
      .toEqual([{ customer_id: null }]);
    expect(await roles()).toEqual(expectedRoles);
  });
  for (const role of ['admin', 'customer_admin']) {
    it(`blocks direct deletion of protected ${role} while the account exists`, async () => {
      await signup('johnz@geniusnet.gr');
      await expect(db.query('DELETE FROM public.user_roles WHERE user_id = $1 AND role = $2', [id, role]))
        .rejects.toThrow('cannot be removed or changed');
      expect(await roles()).toEqual(expectedRoles);
    });
  }
  it('prevents ordinary clients from executing the restoration function', async () => {
    const result = await db.query<{ allowed: boolean }>(`SELECT
      has_function_privilege('authenticated', 'public.restore_primary_portal_admin_on_auth_change()', 'EXECUTE') AS allowed`);
    expect(result.rows).toEqual([{ allowed: false }]);
  });
});