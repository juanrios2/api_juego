"use strict";

// ================= Utilidades =================
const API = "/api";
const ICONOS = { guerrero: "⚔️", mago: "🔮", arquero: "🏹", enemigo: "👹" };
const estado = { token: null, usuario: null, timer: null, vista: "personajes" };
const app = document.getElementById("app");

// Crea elementos del DOM sin usar innerHTML (así el texto de los usuarios no puede inyectar código)
function el(etiqueta, props = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(props)) {
    if (clave === "class") nodo.className = valor;
    else if (clave.startsWith("on")) nodo.addEventListener(clave.slice(2), valor);
    else if (valor !== false && valor !== null && valor !== undefined) {
      nodo.setAttribute(clave, valor === true ? "" : valor);
    }
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    nodo.append(hijo.nodeType ? hijo : document.createTextNode(String(hijo)));
  }
  return nodo;
}

function aviso(texto, tipo = "info") {
  const caja = el("div", { class: `aviso ${tipo}` }, texto);
  document.getElementById("avisos").append(caja);
  setTimeout(() => caja.remove(), 4200);
}

async function api(ruta, { metodo = "GET", cuerpo } = {}) {
  const cabeceras = {};
  if (cuerpo) cabeceras["Content-Type"] = "application/json";
  if (estado.token) cabeceras.Authorization = `Bearer ${estado.token}`;

  const respuesta = await fetch(API + ruta, {
    method: metodo,
    headers: cabeceras,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    // Si el servidor se reinició, el token ya no existe: volvemos al inicio de sesión
    if (respuesta.status === 401 && estado.token) cerrarSesion("Tu sesión expiró. Inicia sesión de nuevo.");
    throw new Error(datos?.error ?? `Error ${respuesta.status}`);
  }
  return datos;
}

function guardarSesion() {
  try {
    sessionStorage.setItem("sesion", JSON.stringify({ token: estado.token, usuario: estado.usuario }));
  } catch {}
}
function leerSesion() {
  try {
    const guardada = JSON.parse(sessionStorage.getItem("sesion"));
    if (guardada?.token && guardada?.usuario) {
      estado.token = guardada.token;
      estado.usuario = guardada.usuario;
    }
  } catch {}
}

function detenerPolling() {
  clearInterval(estado.timer);
  estado.timer = null;
}

function cerrarSesion(mensaje) {
  detenerPolling();
  estado.token = null;
  estado.usuario = null;
  try { sessionStorage.removeItem("sesion"); } catch {}
  pintarAuth();
  if (mensaje) aviso(mensaje, "error");
}

// ================= Acceso (login / registro) =================
function pintarAuth() {
  let modo = "login";
  const caja = el("div", { class: "tarjeta auth-caja fija" });

  function formulario() {
    const nombre = el("input", { id: "f-nombre", placeholder: "Tu nombre de jugador", autocomplete: "username" });
    const correo = el("input", { id: "f-correo", type: "email", placeholder: "correo@ejemplo.com", autocomplete: "email" });
    const clave = el("input", { id: "f-clave", type: "password", placeholder: "Mínimo 6 caracteres", autocomplete: "current-password" });

    return el("form", {
      onsubmit: async (e) => {
        e.preventDefault();
        try {
          if (modo === "registro") {
            await api("/register", { metodo: "POST", cuerpo: { nombre: nombre.value.trim(), correo: correo.value.trim(), clave: clave.value } });
          }
          const sesion = await api("/login", { metodo: "POST", cuerpo: { correo: correo.value.trim(), clave: clave.value } });
          estado.token = sesion.token;
          estado.usuario = sesion.jugador;
          guardarSesion();
          iniciar();
        } catch (error) {
          aviso(error.message, "error");
        }
      },
    },
      modo === "registro" && el("div", { class: "campo" }, el("label", {}, "Nombre"), nombre),
      el("div", { class: "campo" }, el("label", {}, "Correo"), correo),
      el("div", { class: "campo" }, el("label", {}, "Contraseña"), clave),
      el("button", { class: "btn", type: "submit", style: "width:100%" }, modo === "login" ? "Entrar a la arena" : "Crear cuenta y entrar"),
    );
  }

  function pintar() {
    const pestana = (id, texto) => el("button", { type: "button", class: modo === id ? "activo" : "", onclick: () => { modo = id; pintar(); } }, texto);
    caja.replaceChildren(
      el("h1", { class: "logo" }, "ARENA", el("span", {}, "//"), "TURNOS"),
      el("p", { class: "sub" }, "combate por turnos · API REST"),
      el("div", { class: "tabs" }, pestana("login", "Entrar"), pestana("registro", "Crear cuenta")),
      formulario(),
    );
  }

  pintar();
  app.replaceChildren(el("div", { class: "auth" }, caja));
}

// ================= Estructura principal =================
const VISTAS = { personajes: "Personajes", lobby: "Lobby", ranking: "Ranking" };

function pintarBase() {
  const nav = el("nav", { class: "nav" },
    Object.entries(VISTAS).map(([id, texto]) =>
      el("button", { "data-vista": id, onclick: () => ir(id) }, texto)));

  app.replaceChildren(
    el("header", { class: "barra" },
      el("h1", { class: "logo" }, "ARENA", el("span", {}, "//"), "TURNOS"),
      nav,
      el("div", { class: "perfil" },
        el("span", { class: "nombre" }, estado.usuario.nombre),
        el("span", { class: "chip", id: "chip-stats" }, "…"),
        el("button", { class: "btn suave chico", onclick: () => cerrarSesion() }, "Salir"))),
    el("main", { id: "contenido" }));
}

async function refrescarStats() {
  try {
    const s = await api(`/players/${estado.usuario.id}/statistics`);
    const chip = document.getElementById("chip-stats");
    if (chip) chip.textContent = `🏆 ${s.victorias}V · ☠ ${s.derrotas}D`;
  } catch {}
}

function marcarNav(vista) {
  const activa = vista === "combate" ? "lobby" : vista;
  document.querySelectorAll(".nav button").forEach((b) =>
    b.classList.toggle("activo", b.dataset.vista === activa));
}

async function ir(vista, parametro) {
  detenerPolling();
  estado.vista = vista;
  marcarNav(vista);
  const contenido = document.getElementById("contenido");
  contenido.replaceChildren(el("p", { class: "cargando" }, "Cargando…"));
  const constructores = { personajes: vistaPersonajes, lobby: vistaLobby, ranking: vistaRanking, combate: vistaCombate };
  try {
    const nodo = await constructores[vista](parametro);
    if (estado.vista === vista) contenido.replaceChildren(nodo);
  } catch (error) {
    if (estado.token) contenido.replaceChildren(el("p", { class: "error" }, error.message));
  }
}

function iniciar() {
  pintarBase();
  refrescarStats();
  ir("personajes");
}

// ================= Personajes =================
function barraStat(nombre, valor, maximo) {
  return el("div", { class: "stat" },
    el("span", {}, nombre),
    el("div", { class: "mini" }, el("i", { style: `width:${Math.min(100, (valor / maximo) * 100)}%` })),
    el("b", {}, valor));
}

function tarjetaPersonaje(p) {
  return el("div", { class: "tarjeta" },
    el("div", { class: "pj-cabecera" },
      el("div", { class: "pj-icono" }, ICONOS[p.clase] ?? "❓"),
      el("div", {},
        el("div", { class: "pj-nombre" }, p.nombre),
        el("div", { class: "pj-clase" }, `${p.clase} · nivel ${p.nivel}`))),
    barraStat("VIDA", p.vida, 250),
    barraStat("ATQ", p.ataque, 40),
    barraStat("DEF", p.defensa, 30),
    barraStat("VEL", p.velocidad, 30),
    el("div", { class: "pj-pie" },
      el("button", {
        class: "btn peligro chico",
        onclick: async () => {
          if (!confirm(`¿Eliminar a ${p.nombre}?`)) return;
          try {
            await api(`/characters/${p.id}`, { metodo: "DELETE" });
            aviso(`${p.nombre} fue eliminado.`, "ok");
            ir("personajes");
          } catch (error) { aviso(error.message, "error"); }
        },
      }, "Eliminar")));
}

async function vistaPersonajes() {
  const lista = await api("/characters");

  const nombre = el("input", { placeholder: "Ej: Thorin", maxlength: "20" });
  const clase = el("select", {},
    el("option", { value: "guerrero" }, "⚔️ Guerrero"),
    el("option", { value: "mago" }, "🔮 Mago"),
    el("option", { value: "arquero" }, "🏹 Arquero"));
  const nivel = el("input", { type: "number", min: "1", max: "10", value: "1" });

  const formulario = el("form", {
    class: "tarjeta fija",
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api("/characters", { metodo: "POST", cuerpo: { nombre: nombre.value.trim(), clase: clase.value, nivel: Number(nivel.value) } });
        aviso("Personaje creado.", "ok");
        ir("personajes");
      } catch (error) { aviso(error.message, "error"); }
    },
  },
    el("div", { class: "fila-campos" },
      el("div", {}, el("label", {}, "Nombre"), nombre),
      el("div", {}, el("label", {}, "Clase"), clase),
      el("div", {}, el("label", {}, "Nivel (1-10)"), nivel),
      el("button", { class: "btn", type: "submit" }, "Crear personaje")));

  return el("div", {},
    el("section", { class: "seccion" }, el("h2", {}, "Nuevo personaje"), formulario),
    el("section", { class: "seccion" },
      el("h2", {}, `Mis personajes (${lista.length}/5)`),
      lista.length
        ? el("div", { class: "rejilla" }, lista.map(tarjetaPersonaje))
        : el("p", { class: "vacio" }, "Aún no tienes personajes. Crea el primero arriba.")));
}

// ================= Lobby =================
function nombreRival(partida) {
  const otro = partida.jugadores.find((j) => j.usuarioId !== estado.usuario.id);
  return otro ? `${otro.nombre} (${otro.nombreJugador})` : "esperando oponente…";
}

function insignia(texto) {
  return el("span", { class: `insignia ${texto.replace(" ", "-")}` }, texto);
}

async function vistaLobby() {
  const [personajes, disponibles, mias, jugadores] = await Promise.all([
    api("/characters"),
    api("/games?disponibles=true"),
    api("/games?mias=true"),
    api("/players"),
  ]);

  if (!personajes.length) {
    return el("div", { class: "vacio" }, "Necesitas al menos un personaje para jugar. ",
      el("button", { class: "btn chico", onclick: () => ir("personajes") }, "Crear personaje"));
  }

  const selPersonaje = el("select", {}, personajes.map((p) =>
    el("option", { value: p.id }, `${ICONOS[p.clase]} ${p.nombre} · Nv ${p.nivel}`)));
  const selModo = el("select", {},
    el("option", { value: "abierta" }, "Partida abierta"),
    el("option", { value: "sistema" }, "Contra el sistema"),
    el("option", { value: "invitar" }, "Invitar a un jugador"));
  const selRival = el("select", { disabled: true },
    jugadores.filter((j) => j.id !== estado.usuario.id).map((j) => el("option", { value: j.id }, j.nombre)));
  selModo.addEventListener("change", () => { selRival.disabled = selModo.value !== "invitar"; });

  async function crearPartida() {
    const cuerpo = { personajeId: Number(selPersonaje.value) };
    if (selModo.value === "sistema") cuerpo.contraSistema = true;
    if (selModo.value === "invitar") {
      if (!selRival.value) return aviso("No hay otros jugadores registrados.", "error");
      cuerpo.oponenteId = Number(selRival.value);
    }
    try {
      const partida = await api("/games", { metodo: "POST", cuerpo });
      if (partida.estado === "en curso") ir("combate", partida.id);
      else { aviso(`Partida #${partida.id} creada. Esperando oponente…`, "ok"); ir("lobby"); }
    } catch (error) { aviso(error.message, "error"); }
  }

  async function unirse(id) {
    try {
      await api(`/games/${id}/join`, { metodo: "POST", cuerpo: { personajeId: Number(selPersonaje.value) } });
      ir("combate", id);
    } catch (error) { aviso(error.message, "error"); }
  }

  async function cancelar(id) {
    try {
      await api(`/games/${id}/finish`, { metodo: "POST" });
      aviso("Partida cancelada.", "ok");
      ir("lobby");
    } catch (error) { aviso(error.message, "error"); }
  }

  const filaDisponible = (p) => {
    const creador = p.jugadores[0];
    return el("div", { class: "tarjeta fila-partida" },
      el("div", { class: "info" },
        el("div", { class: "titulo" }, `#${p.id} · ${creador.nombreJugador}`),
        el("div", { class: "detalle" }, `${ICONOS[creador.clase]} ${creador.nombre} · Nv ${creador.nivel} · ${p.invitadoId ? "te invitó" : "abierta"}`)),
      insignia(p.estado),
      el("button", { class: "btn chico", onclick: () => unirse(p.id) }, "Unirse"));
  };

  const filaMia = (p) => {
    const acciones = el("div", { class: "acciones-fila" });
    if (p.estado === "en curso" || p.estado === "finalizada") {
      acciones.append(el("button", { class: "btn chico", onclick: () => ir("combate", p.id) }, p.estado === "en curso" ? "Jugar" : "Ver"));
    }
    if (p.estado === "pendiente") {
      acciones.append(el("button", { class: "btn peligro chico", onclick: () => cancelar(p.id) }, "Cancelar"));
    }
    const resultado = p.estado === "finalizada"
      ? (p.ganadorId === estado.usuario.id ? " · ganaste 🏆" : " · perdiste")
      : "";
    return el("div", { class: "tarjeta fila-partida" },
      el("div", { class: "info" },
        el("div", { class: "titulo" }, `#${p.id} · vs ${nombreRival(p)}`),
        el("div", { class: "detalle" }, `${p.contraSistema ? "contra el sistema" : "jugador vs jugador"}${resultado}`)),
      insignia(p.estado),
      acciones);
  };

  const misOrdenadas = [...mias].sort((a, b) => b.id - a.id);

  return el("div", {},
    el("section", { class: "seccion" },
      el("h2", {}, "Nueva partida"),
      el("div", { class: "tarjeta fija" },
        el("div", { class: "fila-campos" },
          el("div", {}, el("label", {}, "Tu personaje"), selPersonaje),
          el("div", {}, el("label", {}, "Modo"), selModo),
          el("div", {}, el("label", {}, "Jugador invitado"), selRival),
          el("button", { class: "btn", onclick: crearPartida }, "Crear partida")))),
    el("section", { class: "seccion" },
      el("h2", {}, "Partidas disponibles"),
      disponibles.length
        ? el("div", { class: "lista" }, disponibles.map(filaDisponible))
        : el("p", { class: "vacio" }, "No hay partidas esperando oponente. Crea una o pide a un amigo que cree la suya.")),
    el("section", { class: "seccion" },
      el("h2", {}, "Mis partidas"),
      misOrdenadas.length
        ? el("div", { class: "lista" }, misOrdenadas.map(filaMia))
        : el("p", { class: "vacio" }, "Todavía no has jugado ninguna partida.")),
    el("button", { class: "btn suave chico", onclick: () => ir("lobby") }, "↻ Actualizar"));
}

// ================= Combate =================
function tarjetaLuchador(j, { esMio, tieneTurno, golpe }) {
  const porcentaje = Math.max(0, (j.vidaActual / j.vidaMaxima) * 100);
  const clases = ["tarjeta", "fija", "luchador"];
  if (tieneTurno) clases.push("turno");
  if (j.vidaActual <= 0) clases.push("caido");
  if (golpe) clases.push("golpe");

  return el("div", { class: clases.join(" ") },
    el("div", { class: "dueno" }, esMio ? "Tú" : j.usuarioId === 0 ? "Sistema" : j.nombreJugador),
    el("div", { class: "grande" }, ICONOS[j.clase] ?? "❓"),
    el("div", { class: "pj-nombre" }, j.nombre),
    el("div", { class: "pj-clase" }, `${j.clase} · nivel ${j.nivel}`),
    el("div", { class: `barra-vida ${porcentaje < 30 ? "baja" : ""}` },
      el("i", { style: `width:${porcentaje}%` }),
      el("span", {}, `${j.vidaActual} / ${j.vidaMaxima}`)),
    el("div", { class: "estados" },
      j.defendiendo && el("span", { class: "etiqueta" }, "🛡 defendiendo"),
      (j.enfriamiento ?? 0) > 0 && el("span", { class: "etiqueta" }, `⏳ habilidad en ${j.enfriamiento}`)),
    el("div", { class: "fila-stats" },
      el("span", {}, "ATQ ", el("b", {}, j.ataque)),
      el("span", {}, "DEF ", el("b", {}, j.defensa)),
      el("span", {}, "VEL ", el("b", {}, j.velocidad))));
}

async function vistaCombate(id) {
  const raiz = el("section", {});
  const vidasPrevias = {};
  let clave = "";
  let yaPintado = false;

  async function actualizar() {
    const [partida, historial] = await Promise.all([api(`/games/${id}`), api(`/games/${id}/history`)]);
    const nuevaClave = `${partida.estado}|${partida.turnoUsuarioId}|${historial.eventos.length}`;
    if (nuevaClave === clave) return partida;
    clave = nuevaClave;
    pintar(partida, historial.eventos, !yaPintado);
    yaPintado = true;
    return partida;
  }

  function pintar(partida, eventos, primeraVez) {
    const yo = partida.jugadores.find((j) => j.usuarioId === estado.usuario.id) ?? partida.jugadores[0];
    const rival = partida.jugadores.find((j) => j !== yo);
    const enCurso = partida.estado === "en curso";
    const miTurno = enCurso && partida.turnoUsuarioId === yo.usuarioId;

    let banner;
    if (partida.estado === "finalizada") {
      const gane = partida.ganadorId === yo.usuarioId;
      banner = el("div", { class: `estado-turno ${gane ? "victoria" : "derrota"}` }, gane ? "🏆 Victoria" : "Derrota");
      refrescarStats();
    } else if (partida.estado === "cancelada") {
      banner = el("div", { class: "estado-turno" }, "Partida cancelada");
    } else if (partida.estado === "pendiente") {
      banner = el("div", { class: "estado-turno" }, "Esperando a un oponente…");
    } else {
      banner = el("div", { class: `estado-turno ${miTurno ? "mio" : ""}` },
        miTurno ? "⚡ Es tu turno" : `Turno de ${rival?.nombre ?? "…"}`);
    }

    const golpeo = (j) => !primeraVez && vidasPrevias[j.usuarioId] !== undefined && j.vidaActual < vidasPrevias[j.usuarioId];

    const boton = (accion, titulo, detalle, deshabilitado = false) =>
      el("button", {
        class: "btn", disabled: !miTurno || deshabilitado,
        onclick: async () => {
          try { await api(`/games/${id}/actions`, { metodo: "POST", cuerpo: { accion } }); clave = ""; await actualizar(); }
          catch (error) { aviso(error.message, "error"); }
        },
      }, titulo, el("small", {}, detalle));

    const registro = el("section", { class: "tarjeta fija registro" },
      el("h3", {}, "Registro de combate"),
      el("ul", {}, [...eventos].reverse().map((e, i) =>
        el("li", { class: i === 0 && !primeraVez ? "nuevo" : "" }, el("em", {}, `#${e.turno}`), el("span", {}, e.mensaje)))));

    raiz.replaceChildren(
      el("div", { class: "pie-combate" },
        el("button", { class: "btn suave chico", onclick: () => ir("lobby") }, "← Volver al lobby"),
        enCurso && el("button", {
          class: "btn peligro chico",
          onclick: async () => {
            if (!confirm("Si abandonas, pierdes la partida. ¿Seguro?")) return;
            try { await api(`/games/${id}/finish`, { metodo: "POST" }); clave = ""; await actualizar(); }
            catch (error) { aviso(error.message, "error"); }
          },
        }, "Abandonar")),
      banner,
      rival
        ? el("div", { class: "duelo" },
            tarjetaLuchador(yo, { esMio: true, tieneTurno: miTurno, golpe: golpeo(yo) }),
            el("div", { class: "vs" }, "VS"),
            tarjetaLuchador(rival, { esMio: false, tieneTurno: enCurso && !miTurno, golpe: golpeo(rival) }))
        : el("div", { class: "duelo" }, tarjetaLuchador(yo, { esMio: true, tieneTurno: false, golpe: false })),
      enCurso && el("div", { class: "panel-acciones" },
        boton("atacar", "⚔️ Atacar", "daño normal"),
        boton("defender", "🛡 Defender", "recibes la mitad"),
        boton("habilidad", "✨ Habilidad", (yo.enfriamiento ?? 0) > 0 ? `recarga: ${yo.enfriamiento}` : "daño especial", (yo.enfriamiento ?? 0) > 0),
        boton("curar", "💚 Curar", "+30% de vida")),
      registro);

    for (const j of partida.jugadores) vidasPrevias[j.usuarioId] = j.vidaActual;
  }

  const inicial = await actualizar();

  // Mientras la partida siga en curso, se consulta el servidor cada 2 segundos
  // (así ves la jugada de tu rival sin recargar la página)
  if (inicial.estado === "en curso" || inicial.estado === "pendiente") {
    estado.timer = setInterval(async () => {
      if (estado.vista !== "combate") return detenerPolling();
      try {
        const p = await actualizar();
        if (p.estado !== "en curso" && p.estado !== "pendiente") detenerPolling();
      } catch {}
    }, 2000);
  }
  return raiz;
}

// ================= Ranking =================
async function vistaRanking() {
  const jugadores = await api("/players");
  const filas = await Promise.all(jugadores.map((j) => api(`/players/${j.id}/statistics`)));
  filas.sort((a, b) => b.victorias - a.victorias || a.derrotas - b.derrotas);

  return el("section", { class: "seccion" },
    el("h2", {}, "Ranking de jugadores"),
    el("div", { class: "tarjeta fija", style: "padding:6px 10px; overflow-x:auto" },
      el("table", {},
        el("thead", {}, el("tr", {}, ["#", "Jugador", "Victorias", "Derrotas", "Partidas", "% victorias"].map((t) => el("th", {}, t)))),
        el("tbody", {}, filas.map((f, i) =>
          el("tr", { class: f.jugadorId === estado.usuario.id ? "yo" : "" },
            el("td", {}, i + 1), el("td", {}, f.nombre), el("td", {}, f.victorias),
            el("td", {}, f.derrotas), el("td", {}, f.partidasJugadas), el("td", {}, `${f.porcentajeVictorias}%`)))))));
}

// ================= Arranque =================
leerSesion();
if (estado.token) iniciar();
else pintarAuth();