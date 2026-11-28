# API REST de videojuego por turnos

API REST para un videojuego de combate por turnos, hecha con Node.js y Express. Permite registrar jugadores, crear personajes, organizar partidas entre dos jugadores (o contra el sistema) y jugar el combate turno por turno. Incluye una interfaz web sencilla para usarla desde el navegador.

**Autor:** Juan Ríos — Desarrollo Web, Universidad de la Costa (CUC)

## Tecnologías

- Node.js y Express
- `cors` para permitir peticiones desde otras páginas
- Almacenamiento **en memoria** (arreglos): no usa base de datos, así que al reiniciar el servidor los datos se borran
- Contraseñas con hash (`scrypt` de `crypto`) y sesiones con token
- Interfaz web con HTML, CSS y JavaScript puro (sin librerías)

## Cómo ejecutarla

```bash
git clone https://github.com/juanrios2/api_juego.git
cd api_juego
npm install
npm start
```

El servidor queda en `http://localhost:4000`. También existe `npm run dev`, que reinicia el servidor al guardar cambios.

Al arrancar, abre `http://localhost:4000` en el navegador para usar la interfaz web (registro, personajes, partidas y combate). La API sigue disponible en `/api`.

## Estructura

```
api_juego/
├── server.js          # arranque y rutas
├── almacen.js         # datos en memoria
├── logica/            # reglas del juego (claves, personajes, partidas, combate)
├── middlewares/       # autenticación
├── rutas/             # endpoints (usuarios, personajes, partidas, combate)
└── public/            # interfaz web (index.html, styles.css, app.js)
```

## Autenticación

Al iniciar sesión se recibe un `token`. Todas las rutas, excepto `register` y `login`, lo piden en el encabezado:

```
Authorization: Bearer <token>
```

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/register` | Registrar un jugador |
| POST | `/api/login` | Iniciar sesión y recibir el token |
| GET | `/api/players` | Listar jugadores |
| GET | `/api/players/:id` | Ver un jugador |
| PUT | `/api/players/:id` | Actualizar el propio perfil |
| GET | `/api/players/:id/statistics` | Victorias, derrotas y porcentaje |
| GET | `/api/characters` | Listar mis personajes (`?jugadorId=` para otro jugador) |
| POST | `/api/characters` | Crear personaje |
| PUT | `/api/characters/:id` | Editar personaje |
| DELETE | `/api/characters/:id` | Eliminar personaje |
| POST | `/api/games` | Crear partida (abierta, con invitado o contra el sistema) |
| GET | `/api/games` | Listar partidas (`?disponibles=true`, `?mias=true`, `?estado=`) |
| GET | `/api/games/:id` | Ver el estado de una partida |
| POST | `/api/games/:id/join` | Unirse a una partida pendiente |
| POST | `/api/games/:id/actions` | Jugar un turno |
| POST | `/api/games/:id/finish` | Cancelar o abandonar la partida |
| GET | `/api/games/:id/history` | Historial de la partida |

### Cuerpos de ejemplo

```json
// POST /api/register
{ "nombre": "Juan", "correo": "juan@correo.com", "clave": "123456" }

// POST /api/login
{ "correo": "juan@correo.com", "clave": "123456" }

// POST /api/characters
{ "nombre": "Thorin", "clase": "guerrero", "nivel": 1 }

// POST /api/games (abierta, con invitado o contra el sistema)
{ "personajeId": 1 }
{ "personajeId": 1, "oponenteId": 2 }
{ "personajeId": 1, "contraSistema": true }

// POST /api/games/:id/join
{ "personajeId": 3 }

// POST /api/games/:id/actions
{ "accion": "atacar" }
```

## Personajes

Clases: `guerrero`, `mago` y `arquero`. Los atributos base cambian según la clase y suben un 10% por cada nivel por encima del 1 (nivel máximo 10). Cada jugador puede tener hasta 5 personajes, con nombres distintos.

| Clase | Vida | Ataque | Defensa | Velocidad |
|---|---|---|---|---|
| guerrero | 120 | 14 | 10 | 5 |
| mago | 80 | 18 | 4 | 7 |
| arquero | 95 | 15 | 6 | 10 |

## Reglas del combate

- Estados de una partida: `pendiente`, `en curso`, `finalizada` y `cancelada`.
- Empieza el personaje con más velocidad (si empatan, el creador).
- Acciones: `atacar`, `defender`, `habilidad` y `curar`.
  - **atacar:** daño = ataque − defensa/2 (mínimo 1).
  - **defender:** reduce a la mitad el daño del próximo ataque recibido.
  - **habilidad:** daño especial según la clase (Golpe furioso, Bola de fuego o Flecha certera), con 2 turnos de recarga.
  - **curar:** recupera el 30% de la vida máxima, sin pasar del máximo.
- Solo puede jugar quien tenga el turno y solo una acción por turno. Tras cada acción válida cambia el turno.
- Un personaje con vida 0 está derrotado: el servidor declara al ganador y actualiza las estadísticas.
- Contra el sistema, un enemigo controlado por el servidor responde automáticamente.
- Un personaje no puede estar en dos partidas activas a la vez.
- La partida guarda una copia de los atributos al empezar, así que editar un personaje no afecta partidas en curso.

## Códigos de respuesta

`200` y `201` correcto, `400` datos inválidos, `401` sin sesión, `403` sin permiso o no es tu turno, `404` no existe, `409` conflicto (duplicado o estado no permitido).

## Notas

- Al no usar base de datos, reiniciar el servidor borra usuarios, personajes y partidas.
- La interfaz web es opcional usa la misma API y consulta el servidor cada 2 segundos para mostrar las jugadas del rival.
