import { Router } from "express";
import { partidas } from "../almacen.js";
import { exigirSesion } from "../middlewares/auth.js";
import { ESTADOS, vistaPartida } from "../logica/partidas.js";
import { ACCIONES, ejecutarAccion, jugarTurnoSistema } from "../logica/combate.js";

const router = Router();

// POST /api/games/:id/actions -> jugar un turno. Body: { "accion": "atacar" }
router.post("/games/:id/actions", exigirSesion, (req, res) => {
  const partida = partidas.find((p) => p.id === Number(req.params.id));
  if (!partida) return res.status(404).json({ error: "La partida no existe." });

  const actor = partida.jugadores.find((j) => j.usuarioId === req.usuario.id);
  if (!actor) {
    return res.status(403).json({ error: "No participas en esta partida." });
  }

  if (partida.estado === ESTADOS.PENDIENTE) {
    return res.status(409).json({ error: "La partida aún no empieza: falta un oponente." });
  }
  if (partida.estado !== ESTADOS.EN_CURSO) {
    return res.status(409).json({ error: `La partida está ${partida.estado}.` });
  }

  const { accion } = req.body ?? {};
  if (!ACCIONES.includes(accion)) {
    return res.status(400).json({ error: `La acción debe ser: ${ACCIONES.join(", ")}.` });
  }

  if (partida.turnoUsuarioId !== req.usuario.id) {
    return res.status(403).json({ error: "No es tu turno." });
  }

  const eventosAntes = partida.historial.length;

  const resultado = ejecutarAccion(partida, actor, accion);
  if (resultado.error) return res.status(resultado.codigo).json({ error: resultado.error });

  jugarTurnoSistema(partida); // si juegas contra el sistema, responde de inmediato

  res.json({
    eventos: partida.historial.slice(eventosAntes),
    partida: vistaPartida(partida),
  });
});

// GET /api/games/:id/history -> historial completo de la partida
router.get("/games/:id/history", exigirSesion, (req, res) => {
  const partida = partidas.find((p) => p.id === Number(req.params.id));
  if (!partida) return res.status(404).json({ error: "La partida no existe." });

  res.json({
    partidaId: partida.id,
    estado: partida.estado,
    ganadorId: partida.ganadorId,
    eventos: partida.historial,
  });
});

export default router;