import { usuarios, partidas } from "../almacen.js";

export const SISTEMA_ID = 0; // el "jugador" que controla al enemigo del sistema

export const ESTADOS = {
  PENDIENTE: "pendiente",
  EN_CURSO: "en curso",
  FINALIZADA: "finalizada",
  CANCELADA: "cancelada",
};

// Copia los atributos del personaje al empezar la partida (si luego se edita, la partida no cambia)
export function crearJugador(usuario, personaje) {
  return {
    usuarioId: usuario.id,
    nombreJugador: usuario.nombre,
    personajeId: personaje.id,
    nombre: personaje.nombre,
    clase: personaje.clase,
    nivel: personaje.nivel,
    ataque: personaje.ataque,
    defensa: personaje.defensa,
    velocidad: personaje.velocidad,
    vidaMaxima: personaje.vida,
    vidaActual: personaje.vida,
    defendiendo: false,
  };
}

// Crea el enemigo del sistema, un poco más débil que el personaje del jugador
export function crearEnemigo(personaje) {
  const reducir = (valor) => Math.max(1, Math.round(valor * 0.9));
  return {
    usuarioId: SISTEMA_ID,
    nombreJugador: "Sistema",
    personajeId: null,
    nombre: "Bestia del sistema",
    clase: "enemigo",
    nivel: personaje.nivel,
    ataque: reducir(personaje.ataque),
    defensa: reducir(personaje.defensa),
    velocidad: reducir(personaje.velocidad),
    vidaMaxima: reducir(personaje.vida),
    vidaActual: reducir(personaje.vida),
    defendiendo: false,
  };
}

// Un personaje está ocupado si participa en una partida pendiente o en curso
export function personajeEnPartidaActiva(personajeId) {
  return partidas.some(
    (partida) =>
      (partida.estado === ESTADOS.PENDIENTE || partida.estado === ESTADOS.EN_CURSO) &&
      partida.jugadores.some((jugador) => jugador.personajeId === personajeId)
  );
}

// Lo que se muestra de una partida (sin la lista completa del historial)
export function vistaPartida(partida) {
  const { historial, ...resto } = partida;
  return { ...resto, eventos: historial.length };
}

// Cierra la partida con un ganador y actualiza las victorias y derrotas de los jugadores reales
export function registrarResultado(partida, ganadorId) {
  partida.estado = ESTADOS.FINALIZADA;
  partida.ganadorId = ganadorId;
  partida.turnoUsuarioId = null;

  for (const jugador of partida.jugadores) {
    if (jugador.usuarioId === SISTEMA_ID) continue;
    const usuario = usuarios.find((u) => u.id === jugador.usuarioId);
    if (jugador.usuarioId === ganadorId) usuario.victorias += 1;
    else usuario.derrotas += 1;
  }
}