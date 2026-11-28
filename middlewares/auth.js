import { sesiones, usuarios } from "../almacen.js";

// Middleware: deja pasar solo a quien envía un token válido en el encabezado Authorization
export function exigirSesion(req, res, next) {
  const cabecera = req.headers.authorization ?? "";
  const token = cabecera.startsWith("Bearer ") ? cabecera.slice(7) : "";
  const usuarioId = sesiones.get(token);
  const usuario = usuarios.find((u) => u.id === usuarioId);

  if (!usuario) {
    return res.status(401).json({
      error: "Debes iniciar sesión. Envía el token en el encabezado Authorization: Bearer <token>.",
    });
  }

  req.usuario = usuario; // las rutas siguientes saben quién hace la petición
  next();
}