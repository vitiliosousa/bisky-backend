import bcrypt from "bcryptjs";

const ROUNDS = 12;

export async function hashPassword(password: string) {
  return bcrypt.hash(password, ROUNDS);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

const diaDeMaputo = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Maputo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Dia de hoje em Moçambique (YYYY-MM-DD), seja qual for o fuso do servidor. */
export function todayISO(agora = new Date()) {
  return diaDeMaputo.format(agora);
}
