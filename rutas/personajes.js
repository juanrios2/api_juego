import { Router } from "express";
import { personajes, partidas, nuevoId } from "../almacen.js";
import { exigirSesion } from "../middlewares/auth.js";
import { CLASES, MAX_PERSONAJES, NIVEL_MAXIMO, calcularAtributos } from "../logica/personajes.js";

const router = Router();

// Valida nombre, clase y nivel. Si "exigirTodo" es false, solo valida lo que venga en el cuerpo
function validarCampos({ nombre, clase, nivel }, exigirTodo) {
  if (exigirTodo || nombre !== undefined) {
    if (typeof nombre !== "string" || nombre.trim().length < 2 || nombre.trim().length > 20) {
      return "El nombre debe tener entre 2 y 20 caracteres.";
    }
  }
  if (exigirTodo || clase !== undefined) {
    if (typeof clase !== "string" || !Object.hasOwn(CLASES, clase.trim().toLowerCase())) {
      return "La clase debe ser guerrero, mago o arquero.";
    }
  }
  if (nivel !== undefined) {
    if (!Number.isInteger(nivel) || nivel < 1 || nivel > NIVEL_MAXIMO) {
      return `El nivel debe ser un número entero entre 1 y ${NIVEL_MAXIMO}.`;
    }
  }
  return null;
}

// Un personaje no se puede editar ni eliminar si está en una partida pendiente o en curso
function enPartidaActiva(personajeId) {
  return partidas.some(
    (partida) =>
      (partida.estado === "pendiente" || partida.estado === "en curso") &&
      partida.jugadores.some((jugador) => jugador.personajeId === personajeId)
  );
}

// Busca un personaje y comprueba que exista y sea del jugador. Devuelve { personaje } o { error, codigo }
function obtenerPersonajePropio(req) {
  const personaje = personajes.find((p) => p.id === Number(req.params.id));
  if (!personaje) return { error: "El personaje no existe.", codigo: 404 };
  if (personaje.usuarioId !== req.usuario.id) {
    return { error: "Solo puedes modificar tus propios personajes.", codigo: 403 };
  }
  return { personaje };
}

// GET /api/characters -> consultar personajes (los tuyos, o los de otro jugador con ?jugadorId=2)
router.get("/characters", exigirSesion, (req, res) => {
  const jugadorId =
    req.query.jugadorId === undefined ? req.usuario.id : Number(req.query.jugadorId);
  res.json(personajes.filter((p) => p.usuarioId === jugadorId));
});

// POST /api/characters -> crear personaje
router.post("/characters", exigirSesion, (req, res) => {
  const cuerpo = req.body ?? {};
  const error = validarCampos(cuerpo, true);
  if (error) return res.status(400).json({ error });

  const propios = personajes.filter((p) => p.usuarioId === req.usuario.id);
  if (propios.length >= MAX_PERSONAJES) {
    return res.status(400).json({ error: `Solo puedes tener hasta ${MAX_PERSONAJES} personajes.` });
  }

  const nombre = cuerpo.nombre.trim();
  if (propios.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) {
    return res.status(409).json({ error: "Ya tienes un personaje con ese nombre." });
  }

  const clase = cuerpo.clase.trim().toLowerCase();
  const nivel = cuerpo.nivel ?? 1;

  const personaje = {
    id: nuevoId("personaje"),
    usuarioId: req.usuario.id,
    nombre,
    clase,
    nivel,
    ...calcularAtributos(clase, nivel),
  };
  personajes.push(personaje);

  res.status(201).json(personaje);
});

// PUT /api/characters/:id -> actualizar personaje
router.put("/characters/:id", exigirSesion, (req, res) => {
  const { personaje, error: errorAcceso, codigo } = obtenerPersonajePropio(req);
  if (errorAcceso) return res.status(codigo).json({ error: errorAcceso });

  if (enPartidaActiva(personaje.id)) {
    return res.status(409).json({ error: "No puedes modificar un personaje que está en una partida activa." });
  }

  const cuerpo = req.body ?? {};
  const error = validarCampos(cuerpo, false);
  if (error) return res.status(400).json({ error });

  if (cuerpo.nombre !== undefined) {
    const nombre = cuerpo.nombre.trim();
    const repetido = personajes.some(
      (p) =>
        p.id !== personaje.id &&
        p.usuarioId === req.usuario.id &&
        p.nombre.toLowerCase() === nombre.toLowerCase()
    );
    if (repetido) {
      return res.status(409).json({ error: "Ya tienes un personaje con ese nombre." });
    }
    personaje.nombre = nombre;
  }

  // Si cambia la clase o el nivel, se recalculan los atributos
  if (cuerpo.clase !== undefined) personaje.clase = cuerpo.clase.trim().toLowerCase();
  if (cuerpo.nivel !== undefined) personaje.nivel = cuerpo.nivel;
  if (cuerpo.clase !== undefined || cuerpo.nivel !== undefined) {
    Object.assign(personaje, calcularAtributos(personaje.clase, personaje.nivel));
  }

  res.json(personaje);
});

// DELETE /api/characters/:id -> eliminar personaje
router.delete("/characters/:id", exigirSesion, (req, res) => {
  const { personaje, error, codigo } = obtenerPersonajePropio(req);
  if (error) return res.status(codigo).json({ error });

  if (enPartidaActiva(personaje.id)) {
    return res.status(409).json({ error: "No puedes eliminar un personaje que está en una partida activa." });
  }

  personajes.splice(personajes.indexOf(personaje), 1);
  res.json({ mensaje: "Personaje eliminado." });
});

export default router;