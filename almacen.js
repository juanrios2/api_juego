// Datos en memoria del servidor (se pierden al apagarlo o reiniciarlo)
export const usuarios = [];
export const sesiones = new Map(); // token -> id del usuario
export const personajes = [];
export const partidas = [];

const contadores = { usuario: 1, personaje: 1, partida: 1 };

// Entrega el siguiente id disponible: "usuario", "personaje" o "partida"
export function nuevoId(tipo) {
  return contadores[tipo]++;
}