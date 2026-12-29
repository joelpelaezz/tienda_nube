import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { db } from '@/lib/db';
import { users } from '@/drizzle/schema';
import { desc, eq, sql } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import type { User } from 'next-auth';
import { startLoginAttempt } from '@/lib/login-attempts';
import { getPasswordStamp } from '@/lib/password-stamp';
import { TOO_MANY_ATTEMPTS } from '@/lib/sign-in';

class TooManyAttempts extends CredentialsSignin {
  code = TOO_MANY_ATTEMPTS;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials: Partial<Record<'email' | 'password', unknown>>, request) {
        const email = typeof credentials?.email === 'string' ? credentials.email.trim() : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        if (!email || !password) return null;

        try {
          // C4-TRACE: before looking for the account, so the limit is the same whether it exists or not.
          const attempt = await startLoginAttempt(email, request.headers);
          if (!attempt) throw new TooManyAttempts();

          const result = await db
            .select()
            .from(users)
            .where(eq(sql`lower(${users.email})`, email.toLowerCase()))
            // Old accounts may differ only in capitals; the exact address wins.
            .orderBy(desc(eq(users.email, email)))
            .limit(1);

          const user = result[0];

          if (!user || !user.password) {
            return null;
          }

          const isValid = await bcrypt.compare(password, user.password);

          if (!isValid) {
            return null;
          }

          await attempt.succeed();

          return {
            id: String(user.id),
            name: user.name ?? null,
            email: user.email,
            image: user.image ?? null,
            role: user.role ?? 'customer',
            passwordStamp: getPasswordStamp(user.password),
          } as User;
        } catch (error) {
          if (error instanceof TooManyAttempts) throw error;
          // Returning null would report a database failure as wrong credentials.
          console.error('Auth error:', error);
          throw error;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
        token.passwordStamp = (user as any).passwordStamp;
        return token;
      }
      // C4-TRACE: changing the password ends every session opened with the old one. Sessions older than
      // this check have no stamp, so they must log in again.
      if (!token.passwordStamp) return null;
      try {
        const [current] = await db.select({ password: users.password, role: users.role }).from(users).where(eq(users.id, Number(token.id))).limit(1);
        if (!current?.password || getPasswordStamp(current.password) !== token.passwordStamp) return null;
        // C4-TRACE: the saved role wins over the one in the cookie, so giving or taking access works at once.
        token.role = current.role ?? 'customer';
        return token;
      } catch (error) {
        // Throwing here would delete the cookie, so a short database failure would log everyone out.
        console.error('Session check error:', error);
        return token;
      }
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        (session.user as any).role = token.role;
      }
      return session;
    },
  },
  pages: {
    signIn: '/ingresar',
    newUser: '/registro',
  },
  session: {
    strategy: 'jwt',
  },
  trustHost: true,
});
