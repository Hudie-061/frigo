// npm run codes [-- 3]: new access codes for the ACCESS_CODES secret.
import { randomInt } from "node:crypto";
import { resolve } from "node:path";

// No 0/o or 1/l/i, so a code can be read aloud and typed on a phone.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** xxxx-xxxx-xxxx, every character picked without bias. */
export const makeCode = () => [group(), group(), group()].join("-");

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const count = Number.parseInt(process.argv[2], 10) || 5;
  for (let i = 0; i < count; i += 1) console.log(makeCode());
}
