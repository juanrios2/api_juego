import { Router } from "express";
import { randomUUID } from "node:crypto";
import { usuarios, sesiones, nuevoId } from "../almacen.js";
import { crearHash, claveCorrecta } from "../logica/claves.js";
import { exigirSesion } from "../middlewares/auth.js";

const router = Router();

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Lo que cualquier jugador autenticado puede ver de otro
function datosPublicos(usuario) {
  return {
    id: usuario.id,
    nombre: usuario.nombre,
    victorias: usuario.victorias,
    derrotas: usuario.derrotas,
  };
}

// Lo que el propio jugador puede ver de sí mismo
function datosPrivados(usuario) {
  return { ...datosPublicos(usuario), correo: usuario.correo };
}

// Valida nombre, correo y clave. Si "exigirTodo" es false, solo valida lo que venga en el cuerpo
function validarDatos({ nombre, correo, clave }, exigirTodo) {
  if (exigirTodo || nombre !== undefined) {
    if (typeof nombre !== "string" || nombre.trim().length < 3) {
      return "El nombre debe tener al menos 3 caracteres.";
    }
  }
  if (exigirTodo || correo !== undefined) {
    if (typeof correo !== "string" || !CORREO_VALIDO.test(correo.trim())) {
      return "El correo no es válido.";
    }
  }
  if (exigirTodo || clave !== undefined) {
    if (typeof clave !== "string" || clave.length < 6) {
      return "La contraseña debe tener al menos 6 caracteres.";
    }
  }
  return null;
}

// POST /api/register -> registrar usuario
router.post("/register", (req, res) => {
  const cuerpo = req.body ?? {};
  const error = validarDatos(cuerpo, true);
  if (error) return res.status(400).json({ error });

  const nombre = cuerpo.nombre.trim();
  const correo = cuerpo.correo.trim().toLowerCase();

  if (usuarios.some((u) => u.nombre.toLowerCase() === nombre.toLowerCase())) {
    return res.status(409).json({ error: "Ese nombre de jugador ya está en uso." });
  }
  if (usuarios.some((u) => u.correo === correo)) {
    return res.status(409).json({ error: "Ese correo ya está registrado." });
  }

  const { sal, hash } = crearHash(cuerpo.clave);
  const usuario = { id: nuevoId("usuario"), nombre, correo, sal, hash, victorias: 0, derrotas: 0 };
  usuarios.push(usuario);

  res.status(201).json(datosPrivados(usuario));
});

// POST /api/login -> iniciar sesión (devuelve un token)
router.post("/login", (req, res) => {
  const { correo, clave } = req.body ?? {};
  const usuario = usuarios.find((u) => u.correo === String(correo ?? "").trim().toLowerCase());

  if (!usuario || typeof clave !== "string" || !claveCorrecta(clave, usuario.sal, usuario.hash)) {
    return res.status(401).json({ error: "Correo o contraseña incorrectos." });
  }

  const token = randomUUID();
  sesiones.set(token, usuario.id);
  res.json({ token, jugador: datosPrivados(usuario) });
});

// GET /api/players -> listar jugadores
router.get("/players", exigirSesion, (req, res) => {
  res.json(usuarios.map(datosPublicos));
});

// GET /api/players/:id -> consultar información de un jugador
router.get("/players/:id", exigirSesion, (req, res) => {
  const usuario = usuarios.find((u) => u.id === Number(req.params.id));
  if (!usuario) return res.status(404).json({ error: "El jugador no existe." });

  // Solo el propio jugador ve su correo
  res.json(usuario.id === req.usuario.id ? datosPrivados(usuario) : datosPublicos(usuario));
});

// PUT /api/players/:id -> actualizar el perfil (solo el propio jugador)
router.put("/players/:id", exigirSesion, (req, res) => {
  const id = Number(req.params.id);
  if (id !== req.usuario.id) {
    return res.status(403).json({ error: "Solo puedes actualizar tu propio perfil." });
  }

  const cuerpo = req.body ?? {};
  const error = validarDatos(cuerpo, false);
  if (error) return res.status(400).json({ error });

  const usuario = req.usuario;

  if (cuerpo.nombre !== undefined) {
    const nombre = cuerpo.nombre.trim();
    if (usuarios.some((u) => u.id !== id && u.nombre.toLowerCase() === nombre.toLowerCase())) {
      return res.status(409).json({ error: "Ese nombre de jugador ya está en uso." });
    }
    usuario.nombre = nombre;
  }

  if (cuerpo.correo !== undefined) {
    const correo = cuerpo.correo.trim().toLowerCase();
    if (usuarios.some((u) => u.id !== id && u.correo === correo)) {
      return res.status(409).json({ error: "Ese correo ya está registrado." });
    }
    usuario.correo = correo;
  }

  if (cuerpo.clave !== undefined) {
    const { sal, hash } = crearHash(cuerpo.clave);
    usuario.sal = sal;
    usuario.hash = hash;
  }

  res.json(datosPrivados(usuario));
});

// GET /api/players/:id/statistics -> estadísticas de victorias y derrotas
router.get("/players/:id/statistics", exigirSesion, (req, res) => {
  const usuario = usuarios.find((u) => u.id === Number(req.params.id));
  if (!usuario) return res.status(404).json({ error: "El jugador no existe." });

  const partidasJugadas = usuario.victorias + usuario.derrotas;
  res.json({
    jugadorId: usuario.id,
    nombre: usuario.nombre,
    victorias: usuario.victorias,
    derrotas: usuario.derrotas,
    partidasJugadas,
    porcentajeVictorias: partidasJugadas === 0 ? 0 : Math.round((usuario.victorias / partidasJugadas) * 100),
  });
});

export default router;