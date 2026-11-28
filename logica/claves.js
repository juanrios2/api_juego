import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Cifra la contraseña con una "sal" aleatoria. Se guardan la sal y el hash, nunca la contraseña.
export function crearHash(clave) {
  const sal = randomBytes(16).toString("hex");
  const hash = scryptSync(clave, sal, 64).toString("hex");
  return { sal, hash };
}

// Comprueba si la contraseña escrita corresponde al hash guardado
export function claveCorrecta(clave, sal, hash) {
  const intento = scryptSync(clave, sal, 64);
  return timingSafeEqual(intento, Buffer.from(hash, "hex"));
}