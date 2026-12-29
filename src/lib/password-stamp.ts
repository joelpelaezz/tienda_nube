import { createHash } from 'crypto';

/** Changes with the password. It is a hash of a hash, so the session cookie reveals nothing useful. */
export const getPasswordStamp = (passwordHash: string) => createHash('sha256').update(passwordHash).digest('base64url').slice(0, 22);
