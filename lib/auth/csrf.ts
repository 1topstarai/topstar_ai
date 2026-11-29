import { hmac256, safeEqual } from "../crypto";
import { env } from "../config";

type P = Record<string, string | undefined>;
const seq = (userId: string, p: P) => [userId, p.client_id, p.redirect_uri, p.code_challenge, p.state ?? "", p.resource ?? "", p.scope ?? ""].join("|");

/** Binds the consent form to the signed-in user and the exact authorization request. */
export const csrfToken = (userId: string, p: P) => hmac256(env("OAUTH_SIGNING_SECRET"), seq(userId, p));
export const csrfValid = (userId: string, p: P, token: string) => safeEqual(csrfToken(userId, p), token);
