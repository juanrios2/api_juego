import { Router } from "express";
import { usuarios, personajes, partidas, nuevoId } from "../almacen.js";
import { exigirSesion } from "../middlewares/auth.js";
import {
  ESTADOS,
  SISTEMA_ID,
  crearJugador,
  crearEnemigo,
  personajeEnPartidaActiva,
  vistaPartida,
  registrarResultado,
} from "../logica/partidas.js";
import { iniciarCombate } from "../logica/combate.js";

const router = Router();

// Comprueba que el personaje exista, sea del jugador y no esté en otra partida activa
function validarPersonajeDeJugador(usuario, personajeId) {
  if (!Number.isInteger(personajeId)) {
    return { error: "Debes indicar el personajeId (un número entero).", codigo: 400 };
  }
  const personaje = personajes.find((p) => p.id === personajeId);
  if (!personaje) return { error: "El personaje no existe.", codigo: 404 };
  if (personaje.usuarioId !== usuario.id) {
    return { error: "Ese personaje no es tuyo.", codigo: 403 };
  }
  if (personajeEnPartidaActiva(personaje.id)) {
    return { error: "Ese personaje ya está en una partida activa.", codigo: 409 };
  }
  return { personaje };
}

// POST /api/games -> crear partida
router.post("/games", exigirSesion, (req, res) => {
  const { personajeId, oponenteId, contraSistema } = req.body ?? {};

  const { personaje, error, codigo } = validarPersonajeDeJugador(req.usuario, personajeId);
  if (error) return res.status(codigo).json({ error });

  if (contraSistema && oponenteId !== undefined) {
    return res
      .status(400)
      .json({ error: "Elige un oponente o juega contra el sistema, pero no ambos." });
  }

  if (oponenteId !== undefined) {
    if (!Number.isInteger(oponenteId) || !usuarios.some((u) => u.id === oponenteId)) {
      return res.status(404).json({ error: "El oponente indicado no existe." });
    }
    if (oponenteId === req.usuario.id) {
      return res.status(400).json({ error: "No puedes invitarte a ti mismo." });
    }
  }

  const partida = {
    id: nuevoId("partida"),
    estado: ESTADOS.PENDIENTE,
    creadorId: req.usuario.id,
    invitadoId: oponenteId ?? null, // si es null, cualquier jugador puede unirse
    contraSistema: contraSistema === true,
    jugadores: [crearJugador(req.usuario, personaje)],
    turnoUsuarioId: null,
    ganadorId: null,
    historial: [],
    creadaEn: new Date().toISOString(),
  };

  // Contra el sistema: el enemigo entra solo y el combate empieza de inmediato
  if (partida.contraSistema) {
    partida.jugadores.push(crearEnemigo(personaje));
    iniciarCombate(partida);
  }

  partidas.push(partida);
  res.status(201).json(vistaPartida(partida));
});

// GET /api/games -> listar partidas
//   ?disponibles=true  partidas pendientes a las que puedes unirte
//   ?mias=true         partidas en las que participas
//   ?estado=pendiente  filtra por estado (pendiente, en curso, finalizada, cancelada)
router.get("/games", exigirSesion, (req, res) => {
  const { disponibles, mias, estado } = req.query;
  let lista = partidas;

  if (disponibles === "true") {
    lista = lista.filter(
      (p) =>
        p.estado === ESTADOS.PENDIENTE &&
        p.creadorId !== req.usuario.id &&
        (p.invitadoId === null || p.invitadoId === req.usuario.id)
    );
  }

  if (mias === "true") {
    lista = lista.filter((p) => p.jugadores.some((j) => j.usuarioId === req.usuario.id));
  }

  if (estado !== undefined) {
    if (!Object.values(ESTADOS).includes(estado)) {
      return res.status(400).json({
        error: "El estado debe ser pendiente, en curso, finalizada o cancelada.",
      });
    }
    lista = lista.filter((p) => p.estado === estado);
  }

  res.json(lista.map(vistaPartida));
});

// GET /api/games/:id -> consultar el estado de una partida
router.get("/games/:id", exigirSesion, (req, res) => {
  const partida = partidas.find((p) => p.id === Number(req.params.id));
  if (!partida) return res.status(404).json({ error: "La partida no existe." });
  res.json(vistaPartida(partida));
});

// POST /api/games/:id/join -> unirse a una partida pendiente
router.post("/games/:id/join", exigirSesion, (req, res) => {
  const partida = partidas.find((p) => p.id === Number(req.params.id));
  if (!partida) return res.status(404).json({ error: "La partida no existe." });

  if (partida.estado !== ESTADOS.PENDIENTE) {
    return res.status(409).json({ error: "Solo puedes unirte a partidas pendientes." });
  }
  if (partida.creadorId === req.usuario.id) {
    return res.status(400).json({ error: "No puedes unirte a tu propia partida." });
  }
  if (partida.invitadoId !== null && partida.invitadoId !== req.usuario.id) {
    return res.status(403).json({ error: "Esta partida es una invitación para otro jugador." });
  }

  const { personaje, error, codigo } = validarPersonajeDeJugador(
    req.usuario,
    (req.body ?? {}).personajeId
  );
  if (error) return res.status(codigo).json({ error });

  partida.jugadores.push(crearJugador(req.usuario, personaje));
  iniciarCombate(partida);

  res.json(vistaPartida(partida));
});

// POST /api/games/:id/finish -> finalizar una partida
//   pendiente -> la cancela su creador
//   en curso  -> quien la finaliza abandona y pierde
router.post("/games/:id/finish", exigirSesion, (req, res) => {
  const partida = partidas.find((p) => p.id === Number(req.params.id));
  if (!partida) return res.status(404).json({ error: "La partida no existe." });

  const participa = partida.jugadores.some((j) => j.usuarioId === req.usuario.id);
  if (!participa) {
    return res.status(403).json({ error: "Solo los participantes pueden finalizar la partida." });
  }

  if (partida.estado === ESTADOS.PENDIENTE) {
    partida.estado = ESTADOS.CANCELADA;
    partida.historial.push({ turno: 0, mensaje: "La partida fue cancelada antes de empezar." });
  } else if (partida.estado === ESTADOS.EN_CURSO) {
    const quienAbandona = partida.jugadores.find((j) => j.usuarioId === req.usuario.id);
    const ganador = partida.jugadores.find((j) => j.usuarioId !== req.usuario.id);
    registrarResultado(partida, ganador.usuarioId);
    partida.historial.push({
      turno: partida.historial.length,
      mensaje: `${quienAbandona.nombre} abandonó la partida. Gana ${ganador.nombre}.`,
    });
  } else {
    return res.status(409).json({ error: "La partida ya terminó." });
  }

  res.json(vistaPartida(partida));
});

export default router;