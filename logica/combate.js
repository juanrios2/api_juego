import { ESTADOS, SISTEMA_ID, registrarResultado } from "./partidas.js";

export const ACCIONES = ["atacar", "defender", "habilidad", "curar"];

const HABILIDADES = {
  guerrero: { nombre: "Golpe furioso", multiplicador: 1.5, ignoraDefensa: false },
  mago: { nombre: "Bola de fuego", multiplicador: 1.8, ignoraDefensa: true },
  arquero: { nombre: "Flecha certera", multiplicador: 1.5, ignoraDefensa: true },
  enemigo: { nombre: "Rugido salvaje", multiplicador: 1.4, ignoraDefensa: false },
};

const ENFRIAMIENTO_HABILIDAD = 2;
const PORCENTAJE_CURACION = 0.3;

function calcularDanio(atacante, objetivo, multiplicador = 1, ignoraDefensa = false) {
  const reduccion = ignoraDefensa ? 0 : objetivo.defensa / 2;
  let danio = Math.max(1, Math.round(atacante.ataque * multiplicador - reduccion));
  if (objetivo.defendiendo) danio = Math.max(1, Math.floor(danio / 2));
  return danio;
}

function registrar(partida, actor, accion, mensaje) {
  partida.historial.push({
    turno: partida.historial.length,
    usuarioId: actor.usuarioId,
    jugador: actor.nombre,
    accion,
    mensaje,
  });
}

// Empieza el combate: pasa a "en curso" y decide quién juega primero (el más veloz)
export function iniciarCombate(partida) {
  const [primero, segundo] = partida.jugadores;
  partida.estado = ESTADOS.EN_CURSO;
  partida.turnoUsuarioId =
    segundo.velocidad > primero.velocidad ? segundo.usuarioId : primero.usuarioId;

  const quienEmpieza = partida.jugadores.find((j) => j.usuarioId === partida.turnoUsuarioId);
  partida.historial.push({
    turno: 0,
    mensaje: `La partida comenzó. Empieza ${quienEmpieza.nombre} por tener más velocidad.`,
  });

  // Si el enemigo del sistema es más veloz, juega primero
  jugarTurnoSistema(partida);
}

// Ejecuta una acción del jugador "actor". Devuelve { error, codigo } o { ok: true }
export function ejecutarAccion(partida, actor, accion) {
  if (actor.vidaActual <= 0) {
    return { error: "Un personaje derrotado no puede actuar.", codigo: 409 };
  }
  if (accion === "habilidad" && (actor.enfriamiento ?? 0) > 0) {
    return {
      error: `La habilidad se está recargando: faltan ${actor.enfriamiento} turno(s) tuyos.`,
      codigo: 409,
    };
  }

  const rival = partida.jugadores.find((j) => j !== actor);
  actor.defendiendo = false; // la defensa anterior dura solo un turno del rival

  if (accion === "atacar") {
    const danio = calcularDanio(actor, rival);
    rival.vidaActual = Math.max(0, rival.vidaActual - danio);
    registrar(partida, actor, accion,
      `${actor.nombre} ataca a ${rival.nombre} y le causa ${danio} de daño${rival.defendiendo ? " (se estaba defendiendo)" : ""}.`);
  } else if (accion === "defender") {
    actor.defendiendo = true;
    registrar(partida, actor, accion,
      `${actor.nombre} se defiende: recibirá la mitad del daño en el próximo ataque.`);
  } else if (accion === "habilidad") {
    const h = HABILIDADES[actor.clase] ?? HABILIDADES.enemigo;
    const danio = calcularDanio(actor, rival, h.multiplicador, h.ignoraDefensa);
    rival.vidaActual = Math.max(0, rival.vidaActual - danio);
    actor.enfriamiento = ENFRIAMIENTO_HABILIDAD + 1; // se descuenta al final de este mismo turno
    registrar(partida, actor, accion,
      `${actor.nombre} usa ${h.nombre} sobre ${rival.nombre} y le causa ${danio} de daño${rival.defendiendo ? " (se estaba defendiendo)" : ""}.`);
  } else if (accion === "curar") {
    const antes = actor.vidaActual;
    const cura = Math.round(actor.vidaMaxima * PORCENTAJE_CURACION);
    actor.vidaActual = Math.min(actor.vidaMaxima, actor.vidaActual + cura);
    registrar(partida, actor, accion,
      `${actor.nombre} se cura ${actor.vidaActual - antes} de vida (${actor.vidaActual}/${actor.vidaMaxima}).`);
  }

  if ((actor.enfriamiento ?? 0) > 0) actor.enfriamiento -= 1;

  // ¿Terminó el combate?
  if (rival.vidaActual <= 0) {
    registrarResultado(partida, actor.usuarioId);
    registrar(partida, actor, "fin",
      `${rival.nombre} fue derrotado. ¡Gana ${actor.nombre} (${actor.nombreJugador})!`);
  } else {
    partida.turnoUsuarioId = rival.usuarioId; // cambia el turno
  }

  return { ok: true };
}

// Turno automático del enemigo controlado por el sistema
export function jugarTurnoSistema(partida) {
  if (partida.estado !== ESTADOS.EN_CURSO || partida.turnoUsuarioId !== SISTEMA_ID) return;

  const enemigo = partida.jugadores.find((j) => j.usuarioId === SISTEMA_ID);
  const porcentajeVida = enemigo.vidaActual / enemigo.vidaMaxima;
  const azar = Math.random();

  let accion = "atacar";
  if (porcentajeVida < 0.3 && azar < 0.5) accion = "curar";
  else if ((enemigo.enfriamiento ?? 0) === 0 && azar < 0.35) accion = "habilidad";
  else if (azar > 0.85) accion = "defender";

  ejecutarAccion(partida, enemigo, accion);
}