// ============================================================
//  RUTAS — cada vista tiene su dirección
// ============================================================
// Antes toda la app vivía en "/": cambiar de pestaña no tocaba la URL, así
// que abrir en otra ventana, compartir un maestro o darle Atrás siempre te
// devolvía al inicio (usuario, 2026-11-26). Ahora:
//
//   /                      Mi avance (y la portada, la primera vez)
//   /maestros              la lista de maestros
//   /maestro/<nombre>      la ficha de un maestro
//   /horario · /optativas · /historial · /calendario
//
// Cómo funciona: Apache manda **cualquier** ruta que no sea un archivo a
// index.html (apache/seguridad.conf), la app arranca igual que siempre y
// aquí decidimos qué pintar. Por eso index.html lleva <base href="/">: sin
// eso, en /maestro/x el navegador buscaría /maestro/styles.css.
//
// La pestaña Admin NO tiene dirección, a propósito: que no quede rastro de
// que existe. Los horarios compartidos siguen viajando en el hash (#h=…),
// que es otra cosa y no se toca.
//
// Buscadores: index.html lleva noindex y hay robots.txt. Las fichas son
// enlazables, pero no salen en Google (usuario, 2026-11-26).

// Pestaña ↔ ruta. "plan" (Mi avance) es la raíz.
const RUTA_DE_TAB = {
  plan: "/",
  maestros: "/maestros",
  horario: "/horario",
  optativas: "/optativas",
  historial: "/historial",
  calendario: "/calendario",
};
const TAB_DE_RUTA = Object.fromEntries(
  Object.entries(RUTA_DE_TAB).map(([tab, ruta]) => [ruta, tab]).concat([["/avance", "plan"]])
);

// Mientras el enrutador pinta, nadie vuelve a empujar al historial.
let aplicandoRuta = false;

// ---------- nombre del maestro ↔ texto de la dirección ----------
// "SÁNCHEZ MORENO ADRIANA DE LA P" → "sanchez-moreno-adriana-de-la-p".
// Usa el mismo norm() que cruza nombres en toda la app (sin acentos, Ñ→N).
function slugDeMaestro(nombre) {
  return norm(nombre).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// slug → nombre. Si dos maestros dieran el mismo texto (solo pasaría si se
// distinguen por puntuación), el segundo lleva -2, -3… por orden alfabético,
// para que la dirección de cada uno sea siempre la misma.
const MAESTRO_DE_SLUG = (() => {
  const mapa = {};
  const usados = {};
  // TEACHERS trae objetos { name, materias, grupos… } (core.js, allTeachers).
  const nombres = (typeof TEACHERS !== "undefined" ? TEACHERS : []).map((t) => t.name).sort();
  nombres.forEach((nombre) => {
    const base = slugDeMaestro(nombre);
    if (!base) return;
    usados[base] = (usados[base] || 0) + 1;
    mapa[usados[base] === 1 ? base : base + "-" + usados[base]] = nombre;
  });
  return mapa;
})();
const SLUG_DE_MAESTRO = Object.fromEntries(
  Object.entries(MAESTRO_DE_SLUG).map(([slug, nombre]) => [nombre, slug])
);

function rutaDeMaestro(nombre) {
  const slug = SLUG_DE_MAESTRO[nombre] || slugDeMaestro(nombre);
  return slug ? "/maestro/" + slug : null;
}

function hrefMaestro(nombre) {
  const r = rutaDeMaestro(nombre);
  return r ? _urlConVista(r, false) : "#";
}

// ---------- leer la dirección (modo estático: parámetro ?v=...) ----------
function rutaActual() {
  const sp = new URLSearchParams(location.search);
  const raw = sp.get("v") || "/";
  const p = decodeURIComponent(raw).replace(/\/+$/, "").toLowerCase() || "/";
  const normP = p.startsWith("/") ? p : "/" + p;
  if (TAB_DE_RUTA[normP]) return { tab: TAB_DE_RUTA[normP] };
  const m = /^\/maestro\/(.+)$/.exec(normP);
  if (m) {
    const nombre = MAESTRO_DE_SLUG[m[1]];
    return nombre ? { maestro: nombre } : { desconocida: normP };
  }
  return normP === "/" ? { tab: "plan" } : { desconocida: normP };
}

function rutaCanonica(r) {
  if (r.maestro) return rutaDeMaestro(r.maestro);
  return RUTA_DE_TAB[r.tab] || "/";
}

function hayRutaEnURL() {
  const r = rutaActual();
  return !!(r.maestro || (r.tab && r.tab !== "plan"));
}

// ---------- escribir la dirección ----------
function tituloDeRuta(r) {
  if (r.maestro) return r.maestro + " — Gestorix";
  const nombres = {
    plan: "Mi avance", maestros: "Maestros", horario: "Generar horario",
    optativas: "Optativas", historial: "Historial", calendario: "Calendario",
  };
  return (nombres[r.tab] ? nombres[r.tab] + " — " : "") + "Gestorix";
}

function _urlConVista(ruta, incluirHash) {
  const sp = new URLSearchParams(location.search);
  if (!ruta || ruta === "/") sp.delete("v");
  else sp.set("v", ruta);
  const qs = sp.toString();
  return location.pathname + (qs ? "?" + qs : "") + (incluirHash ? location.hash : "");
}

function rutaEmpujar(ruta, r) {
  if (!ruta || aplicandoRuta) return;
  const destino = _urlConVista(ruta, false);
  const actual = location.pathname + location.search;
  document.title = tituloDeRuta(r || rutaActual());
  if (actual === destino) return;
  history.pushState(null, "", destino);
}

function rutaDePestana(tab) {
  if (tab === "admin") return;
  rutaEmpujar(RUTA_DE_TAB[tab], { tab });
}
function rutaDeFicha(nombre) {
  rutaEmpujar(rutaDeMaestro(nombre), { maestro: nombre });
}

// ---------- pintar lo que diga la dirección ----------
function aplicarRuta() {
  let r = rutaActual();
  if (r.desconocida) r = { tab: "plan" };

  const pideVista = !!r.maestro || r.tab !== "plan";
  if (pideVista && typeof portadaEl !== "undefined" && portadaEl && !portadaEl.hidden
      && typeof entrarApp === "function") {
    entrarApp();
  }

  aplicandoRuta = true;
  try {
    if (r.maestro) {
      showProfDetail(r.maestro);
    } else {
      if (typeof hideProfDetail === "function") hideProfDetail();
      pintarPestana(r.tab);
    }
    const canonica = rutaCanonica(r);
    const destino = _urlConVista(canonica, true);
    const actual = location.pathname + location.search + location.hash;
    if (destino !== actual) {
      history.replaceState(null, "", destino);
    }
    const conPortada = typeof portadaEl !== "undefined" && portadaEl && !portadaEl.hidden;
    document.title = conPortada && !pideVista
      ? "Gestorix — avance, maestros y horario de ESCOM"
      : tituloDeRuta(r);
  } finally {
    aplicandoRuta = false;
  }
}

// Al cargar la página: pinta lo que diga la dirección.
function aplicarRutaInicial() {
  aplicarRuta();
}

// Atrás y Adelante del navegador.
addEventListener("popstate", aplicarRuta);

// La portada (🏠 o la tecla H) es la puerta de entrada: su dirección es la
// raíz, así lo que ves y lo que dice la barra coinciden, y recargar desde ahí
// no te devuelve a la vista que acabas de dejar.
function rutaPortada() {
  rutaEmpujar("/", { tab: "plan" });
  document.title = "Gestorix — avance, maestros y horario de ESCOM";
}

// Al entrar a la app desde la portada, el título pasa a ser el de la vista.
function rutaEntrar() {
  document.title = tituloDeRuta(rutaActual());
}

// Volver a la lista desde la ficha de un maestro (botón ← de la ficha).
function volverAListaDeMaestros() {
  hideProfDetail();
  rutaEmpujar(RUTA_DE_TAB.maestros, { tab: "maestros" });
}
