import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import rutasUsuarios from "./rutas/usuarios.js";
import rutasPersonajes from "./rutas/personajes.js";
import rutasPartidas from "./rutas/partidas.js";
import rutasCombate from "./rutas/combate.js";

const app = express();
const PUERTO = 4000;

app.use(cors()); // permite que otras páginas consulten esta API
app.use(express.json()); // permite leer el cuerpo JSON de las peticiones
app.use(express.static(path.join(path.dirname(fileURLToPath(import.meta.url)), "public"))); // sirve la página web

// Rutas de la API
app.use("/api", rutasUsuarios);
app.use("/api", rutasPersonajes);
app.use("/api", rutasPartidas);
app.use("/api", rutasCombate);

app.listen(PUERTO, () => {
  console.log(`API lista en http://localhost:${PUERTO}`);
});