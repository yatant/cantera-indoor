// Recorrido animado de la app y la web (/presentacion). Estilos en css/presentacion.css.
// Solo muestra las partes del rol de quien tiene la sesión abierta (la misma del panel /admin): el admin ve
// todo; árbitro y cajero, el acceso, su parte y la web; sin sesión, solo la web y la TV. Ocultar no es
// seguridad: son datos de ejemplo; los permisos reales están en firestore.rules.
(() => {
const LOGO = "/icons/logo.svg";
/* ================= Datos de ejemplo ================= */
const TOR = {
  inf: { n: "Liga Infantil 2026", c: "#6366F1" },
  var: { n: "Libre Varonil", c: "#10B981" },
  vet: { n: "Veteranos +40", c: "#F59E0B" },
  fem: { n: "Femenil Jueves", c: "#F43F5E" },
};
const ms = (n, o) => `<span class="ms${o ? " o" : ""}">${n}</span>`;
const $ = (n) => "$" + n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ================= Piezas Android ================= */
const sb = (dark) => `<div class="sb"><span>9:41</span><span class="ic">${ms("signal_cellular_alt")}${ms("wifi")}${ms("battery_full")}</span></div>`;
const top = (t, st, icons = ["account_circle"], back) =>
  `<div class="top${back ? " back" : ""}">${back ? `<span class="ib" style="color:var(--on)">${ms(back === true ? "arrow_back" : back)}</span>` : ""}<div class="t"><b>${t}</b>${st ? `<small>${st}</small>` : ""}</div>${icons.map(i => `<span class="ib" data-ic="${i}">${ms(i)}</span>`).join("")}</div>`;
const seg = (opts, sel, cls = "") => `<div class="seg ${cls}" data-seg><i class="ind"></i>${opts.map((o, i) => `<span class="${i === sel ? "sel" : ""}">${o}</span>`).join("")}</div>`;
const cbar = (sel = 0) => `<div class="cbar">${seg(["Rápido", "6vs6 (SOCCA)", "7 vs 7"], sel, "team")}</div>`;
const chip = (t, sel, extra = "") => `<span class="chip${sel ? " sel" : ""}" ${extra}>${t}</span>`;
const ptabs = (opts, sel) => `<div class="pills">${opts.map((o, i) => `<span class="ptab${i === sel ? " sel" : ""}">${ms(o[1])}${o[0]}</span>`).join("")}</div>`;
const navp = (label, extra = "") => `<div class="navp"><span class="ib tonal">${ms("chevron_left")}</span><b data-np>${label}</b>${extra}<span class="ib tonal">${ms("chevron_right")}</span></div>`;
const pill = (t, cls) => `<span class="pill ${cls}">${t}</span>`;
const SECC = {
  Torneos: "emoji_events", Jornada: "calendar_month", Partidos: "sports_soccer", Tienda: "point_of_sale", Caja: "point_of_sale",
  Cobros: "request_quote", Escuela: "school", Jugadores: "groups", Cuenta: "account_circle", Más: "more_horiz",
};
const BARRA = { admin: ["Torneos", "Jornada", "Partidos", "Tienda", "Más"], arbitro: ["Partidos", "Cuenta"], cajero: ["Caja", "Cobros", "Cuenta"] };
const nav = (rol, sel, badge) => {
  const b = BARRA[rol]; const enMas = rol === "admin" && !b.includes(sel);
  return `<div class="nav">${b.map(s => {
    const on = s === sel || (s === "Más" && enMas); const nm = s === "Más" && enMas ? sel : s;
    return `<div class="it${on ? " sel" : ""}" data-nav="${s}"><i>${ms(SECC[nm], !on)}${badge && s === "Jornada" ? `<span class="badge" data-badge>${badge}</span>` : ""}</i>${nm}</div>`;
  }).join("")}</div>`;
};
const fab = (icon, t, extra = "") => `<div class="fab" data-fab ${extra}>${ms(icon)}${t}</div>`;
const lst = (inner, cls = "") => `<div class="lst"><div class="lv ${cls}">${inner}</div></div>`;
const tf = (icon, label, val = "", extra = "", cls = "") => `<div class="tf${val ? " fill" : ""}${icon ? "" : " nl"} ${cls}" ${extra}>${icon ? ms(icon) : ""}<label>${label}</label><span class="v">${val}</span></div>`;
const scard = (t, inner, trailing = "", extra = "") => `<div class="scard" ${extra}><div class="h"><span class="grow">${t}</span>${trailing}</div>${inner}</div>`;
const dlg = (id, title, inner, acts, icon) => `<div class="dlg${icon ? " ctr" : ""}" data-dlg="${id}">${icon ? `<span class="ic">${ms(icon)}</span>` : ""}<div class="dt">${title}</div>${inner}<div class="acts">${acts}</div></div>`;
const sheet = (id, inner) => `<div class="sheet" data-sheet="${id}"><i class="grab"></i><div class="sb-in">${inner}</div></div>`;
const snack = (t, hi) => `<div class="snack${hi ? " hi" : ""}" data-snack>${t}</div>`;
const scrim = `<div class="scrim" data-scrim></div>`;
const tet = (k) => `<span class="tet" style="--c:${TOR[k].c}"><span>${TOR[k].n}</span></span>`;
const enf = (a, b, g) => `<div class="enf${g ? " g" : ""}"><b>${a}</b><b><i>vs </i>${b ?? `<span style="color:var(--ter)">Falta rival</span>`}</b></div>`;
const screenA = (inner, opts = {}) => `<div class="scr${opts.dark ? " dark" : ""}${opts.nonav ? " nonav" : ""}">${sb()}<div class="body">${inner}</div>${opts.nav || ""}<div class="gest"></div><i class="tap"></i></div>`;

/* ================= Pantallas Android ================= */
const S = {};

S.login = () => screenA(`
  <div class="brand"><img src="${LOGO}" alt=""><div class="ca">CANTERA<span>ADMIN</span></div><small>PANEL DE CONTROL · CANTERA INDOOR</small></div>
  <div class="lform" data-form>
    <div class="t-hm">Iniciar sesión</div>
    <div class="t-bm mut" style="margin-top:-8px">Si no tienes cuenta, pídela a un administrador.</div>
    ${tf("mail", "Correo", "", 'data-f="mail"')}
    <div class="tf" data-f="pass">${ms("lock")}<label>Contraseña</label><span class="v"></span>${ms("visibility")}</div>
    <div class="t-bm errc" data-err hidden>Credenciales incorrectas. Intenta de nuevo.</div>
    <div class="btn big full" data-go><span data-gol>ENTRAR</span><i class="spin sm" data-sp hidden></i></div>
  </div>
  <div class="load" data-loading hidden style="position:absolute;inset:0;background:var(--bg);z-index:5"><i class="spin"></i><span class="t-ls mut">CARGANDO TU CUENTA…</span></div>`, { nonav: true });

const tcard = (k, st, eq, jug, sem, dest, extra = "") => {
  const inact = st === "Inactivo";
  return `<div class="tcard" style="--c:${TOR[k].c};${inact ? "opacity:.6" : ""}" ${extra}><i class="fr" style="${inact ? "background:var(--ov)" : ""}"></i><div class="b">
  <div class="row"><b class="t-tm team grow ell">${TOR[k].n}</b>${pill(st, st === "Activo" ? "p-ok" : st === "Liguilla" ? "p-amb" : "p-gray")}</div>
  <div class="cifras"><div class="cf"><b>${eq}</b><small>equipos</small></div><i class="sp"></i><div class="cf"><b>${jug}</b><small>jugados</small></div>${inact ? "" : `<i class="sp"></i><div class="cf"><b style="${sem === 0 ? "color:var(--ter)" : ""}">${sem}</b><small>esta semana</small></div>`}</div>
  ${inact ? "" : `<div class="row"><span class="t-lm grow ell" style="color:${st === "Liguilla" ? "var(--ter)" : "var(--on2)"}">${dest}</span><span class="jbtn" data-jbtn>${ms("calendar_month")}Jornada${ms("arrow_forward")}</span></div>`}
  </div></div>`;
};
S.torneos = (o = {}) => screenA(`${cbar(0)}${top("Torneos", "Categorías y plantillas")}
  ${lst(`<div class="chips">${chip(ms("visibility_off") + "Mostrar inactivos", false, "data-inact")}</div>
    <div data-cards style="display:flex;flex-direction:column;gap:10px">
    ${tcard("inf", "Activo", 8, 24, 4, "1° TIGRES · 19 pts", "data-t=0")}
    ${tcard("var", "Liguilla", 12, 66, 2, "Liguilla · Semifinal", "data-t=1")}
    ${tcard("vet", "Activo", 10, 30, 0, "1° REAL CANTERA · 21 pts", "data-t=2")}
    ${tcard("fem", "Inactivo", 6, 18, 0, "", "data-t=3 hidden")}
    </div>`)}
  ${fab("add", "Nuevo torneo")}
  ${scrim}
  ${sheet("mas", `<div style="margin:-6px -20px 0">${["Cobros", "Escuela", "Jugadores", "Cuenta"].map(s => `<div class="li" data-mas="${s}">${ms(SECC[s], true)}${s}</div>`).join("")}</div>`)}
  <div class="menu" data-menu="cuenta" style="top:96px;right:12px"><div class="t-ll" style="padding:8px 16px">antonio@lacantera.mx</div><div class="hr"></div><div class="mi">${ms("logout")}Cerrar sesión</div></div>`,
  { nav: nav("admin", "Torneos") });

S.editor = () => screenA(`${top("Editar torneo", "", ["delete"], true)}
  ${lst(`
    <div class="card lg" style="border-color:color-mix(in srgb,${TOR.inf.c} 40%,transparent)"><div class="in" style="display:flex;flex-direction:column;gap:12px">
      <div class="row"><span style="width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,${TOR.inf.c} 15%,transparent);color:${TOR.inf.c}">${ms("emoji_events")}</span><span class="t-ls" style="color:${TOR.inf.c}">NOMBRE DEL TORNEO</span></div>
      <div class="tf nl fill" data-name><label>Nombre</label><span class="v" data-nv>Liga Infantil 2026</span></div>
      <div class="row" style="gap:0">${[["groups", "8", "equipos"], ["person", "96", "jugadores"], ["schedule", "12", "horarios"]].map(([i, v, l]) => `<div class="grow row" style="gap:6px"><span style="color:var(--on2)">${ms(i)}</span><div><b class="t-tm" ${l === "horarios" ? "data-nh" : ""}>${v}</b><div class="t-bs">${l}</div></div></div>`).join("")}</div>
      <div class="t-ls mut" data-cfg>CONFIGURACIÓN · 4 DE 5</div>
      <div class="chips wrap" style="gap:6px">${[["Nombre", 1], ["Estado", 1], ["Horarios", 1], ["Equipos", 1], ["Plantillas", 0]].map(([t, ok]) => `<span class="row t-lm" style="gap:4px;margin-right:8px;color:${ok ? "var(--pri)" : "var(--on2)"}" ${t === "Plantillas" ? "data-plt" : ""}>${ms(ok ? "check_circle" : "radio_button_unchecked")}${t}</span>`).join("")}</div>
    </div></div>
    ${scard("Estado", `<div class="estados" style="--c:${TOR.inf.c}">${[["play_circle", "Activo", "Temporada regular: aparece en Jornada y en la página pública."], ["pause_circle", "Inactivo", "Pausado u oculto: no se programa ni se muestra."], ["emoji_events", "Liguilla", "Fase final por eliminación."]].map(([i, t, d], k) => `<div class="est${k === 0 ? " sel" : ""}" data-est="${k}"><span style="color:${TOR.inf.c}">${ms(i)}</span><b>${t}</b><small>${d}</small></div>`).join("")}</div>`)}
    ${scard("Horarios permitidos", `<div class="t-bs" style="margin-top:-6px">¿Cuándo puede jugar este torneo? Usa un atajo o toca cada horario.</div>
      <div class="chips wrap">${["Toda la semana", "Lun a Vie", "Solo sábado", "Desde 18:00"].map((a, i) => `<span class="chip sm" data-atajo="${i}">${a}</span>`).join("")}<span class="chip sm">${ms("content_copy")}Copiar de…</span><span class="chip sm">${ms("close")}Limpiar</span></div>
      <div class="row"><b class="t-ts grow">Lunes</b><span class="btn txt" style="height:32px">Todos</span></div>
      <div class="horas" style="--c:${TOR.inf.c}">${["15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40", "22:30"].map((h, i) => `<span class="hora${[5, 6, 7].includes(i) ? " sel" : ""}" data-hora="${i}">${h}</span>`).join("")}</div>`, `<span class="t-lm" style="letter-spacing:0">12 de 54</span>`)}
  `, "g16")}
  <div class="row" data-save style="position:absolute;left:0;right:0;bottom:0;padding:12px 16px;background:var(--card);box-shadow:0 -2px 8px rgba(0,0,0,.08);gap:12px;transform:translateY(110%);transition:transform .4s;z-index:7">
    <span class="btn out big">${ms("undo")}Descartar</span><span class="btn big grow" data-guardar>${ms("save")}Guardar</span></div>
  ${snack("Torneo guardado")}`, { nav: nav("admin", "Torneos") });

S.equipos = () => screenA(`${top("Editar torneo", "", ["delete"], true)}
  ${lst(`${scard("Equipos", `
      <div class="row"><div class="tf nl grow" data-neq><label>Nombre del equipo…</label><span class="v"></span></div><span class="btn ton" style="height:56px;width:56px;padding:0;border-radius:16px">${ms("add")}</span></div>
      <span class="btn txt" style="align-self:flex-start;padding:0 4px;height:32px">${ms("playlist_add")}Agregar varios a la vez</span>
      <div data-eqs style="display:flex;flex-direction:column;gap:8px">
      ${["TIGRES", "HALCONES", "PUMAS FC", "LEONES"].map((e, i) => eqFila(i + 1, e, i)).join("")}
      </div>`, `<span class="t-ll" style="color:${TOR.inf.c};letter-spacing:0" data-neqc>4</span>`)}`)}
  <div class="menu" data-menu="eq" style="top:330px;right:20px">${[["person", "Editar plantilla"], ["edit", "Renombrar"], ["delete", "Quitar equipo"]].map(([i, t]) => `<div class="mi" ${t === "Quitar equipo" ? 'style="color:var(--err)"' : ""}>${ms(i, true)}${t}</div>`).join("")}</div>
  ${scrim}
  ${sheet("plantilla", `<div class="row"><span class="avatar" style="background:color-mix(in srgb,${TOR.inf.c} 15%,transparent);color:${TOR.inf.c}">1</span><div class="grow"><b class="t-tm team">TIGRES</b><div class="t-bs" data-njug>3 jugadores</div></div></div>
    <div class="tf r28" data-bj>${ms("search")}<span class="v ph" data-bjt>Buscar o crear jugador…</span></div>
    <div data-res hidden class="card" style="overflow:hidden"><div class="li" style="height:60px">${ms("person")}<div class="grow"><div class="t-bm" style="font-weight:700">ÍKER RAMÍREZ</div><div class="t-bs">2014 · 12 años · 4 PJ · 2 goles · 1 faltas</div></div><span style="color:var(--pri)">${ms("add")}</span></div><div class="li" style="height:60px">${ms("person_add")}<div class="grow"><div class="t-bm" style="font-weight:800">Crear “RAM”</div><div class="t-bs">Si no es ninguno de los de arriba</div></div></div></div>
    <div data-pl style="display:flex;flex-direction:column">${["DIEGO HERNÁNDEZ", "LUIS RAMÍREZ", "EMILIO CASTRO"].map((j, i) => plFila(i + 1, j)).join("")}</div>
    <span class="btn big full">Listo</span>`)}`, { nav: nav("admin", "Torneos") });
function eqFila(pos, nm, i) { return `<div class="row card" style="padding:4px 4px 4px 10px;border-radius:12px" data-eq="${i}"><span class="avatar" style="width:32px;height:32px;font-size:14px;background:color-mix(in srgb,${TOR.inf.c} 15%,transparent);color:${TOR.inf.c}">${pos}</span><div class="grow"><b class="team t-ts">${nm}</b><div class="t-bs">${[12, 10, 11, 9][i % 4]} jugadores</div></div><div style="display:flex;flex-direction:column;color:var(--on2)"><span class="ms" style="font-size:20px">keyboard_arrow_up</span><span class="ms" style="font-size:20px">keyboard_arrow_down</span></div><span class="ib" data-more>${ms("more_vert")}</span></div>`; }
function plFila(n, nm) { return `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--ov)"><span class="avatar" style="width:28px;height:28px;font-size:12px">${n}</span><b class="grow team t-ts">${nm}</b><span class="ib" style="width:36px;height:36px">${ms("close")}</span></div>`; }

S.cobranza = () => screenA(`${top("Editar torneo", "", ["delete"], true)}
  ${lst(`${scard("Cobranza y refuerzos", `
      <div class="row" style="gap:12px"><div class="tf nl fill grow" data-insc><label>Inscripción</label><span class="pre">$</span><span class="v" data-iv>1,200</span></div><div class="tf nl fill grow"><label>Arbitraje / partido</label><span class="pre">$</span><span class="v">250</span></div></div>
      <div class="t-bs">Cada equipo debe la inscripción más el arbitraje de cada partido que juegue. Se cobra en la sección Cobros.</div>
      <div class="row"><div class="grow"><div class="t-ts">Límite para refuerzos</div><div class="t-bs" data-lim>Sin límite</div></div><span class="btn out" data-plim>Poner límite</span></div>`)}
    ${scard("Liguilla", `
      <div data-bk class="bracket" hidden>${[["TIGRES", "LEONES"], ["HALCONES", "PUMAS FC"]].map(([a, b]) => `<div class="bk"><span class="w">${a}</span><span class="t-bs">vs</span><span class="w">${b}</span></div>`).join("")}</div>
      <div class="t-bs" data-lgtx>Cuando termine la temporada regular, inicia la liguilla con los mejores de la tabla.</div>
      <div class="row" style="justify-content:flex-end;gap:8px"><span class="btn out" data-ini>${ms("emoji_events")}Iniciar</span><span class="btn dis" data-av>${ms("keyboard_double_arrow_right")}Avanzar ronda</span></div>`, `<span data-lgst>${pill("Activo", "p-ok")}</span>`)}`, "g16")}
  ${scrim}
  ${dlg("liga", "Iniciar liguilla", `<div class="t-lm">Equipos clasificados</div>
    <div class="row" style="justify-content:center;gap:18px"><span class="ib">${ms("remove")}</span><b class="t-hs" data-cant>4</b><span class="ib" data-mas4>${ms("add")}</span></div>
    <div class="t-bs" style="line-height:20px" data-clas>1. TIGRES · 2. HALCONES · 3. PUMAS FC · 4. LEONES</div>`, `<span class="btn txt">Cancelar</span><span class="btn txt" data-com>Comenzar</span>`, "emoji_events")}
  <div class="dlg" data-dlg="fecha" style="padding:0;overflow:hidden;gap:0">
    <div style="padding:20px 24px;background:var(--c1)"><div class="t-lm mut">Elige la fecha</div><div class="t-hs" style="font-style:normal;font-weight:400">sáb, 28 nov</div></div>
    <div style="padding:8px 16px 16px;display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:13px">${["D", "L", "M", "M", "J", "V", "S"].map(d => `<b class="mut">${d}</b>`).join("")}${Array.from({ length: 30 }, (_, i) => `<span style="height:34px;display:grid;place-items:center;border-radius:50%;${i + 1 === 28 ? "background:var(--pri);color:#fff" : ""}">${i + 1}</span>`).join("")}</div>
    <div class="acts" style="padding:0 12px 12px"><span class="btn txt">Cancelar</span><span class="btn txt" data-eleg>Elegir</span></div></div>`, { nav: nav("admin", "Torneos") });

const SLOTS_LUN = [["15:00", "p", "inf", "TIGRES", "HALCONES", 0], ["15:50", "p", "inf", "PUMAS FC", "LEONES", 0], ["16:40", "l", ["inf", "var"]], ["17:30", "r", "Renta · Ramírez 17:30–19:00"], ["18:20", "p", "var", "REAL CANTERA", "SAN JUDAS", 1], ["19:10", "l", ["var", "vet"]], ["20:00", "l", ["vet"]]];
const slotHtml = ([h, t, a, b, c, ch]) => t === "p"
  ? `<div class="mcard${ch ? " cambio" : ""}" style="--c:${TOR[a].c}" data-slot="${h}"><i class="fr"></i><div class="b"><div class="row"><b class="t-tm">${h}</b>${tet(a)}<span class="grow"></span>${ch ? pill("Sin publicar", "p-amb") : ""}</div>${enf(b, c)}</div></div>`
  : t === "r" ? `<div class="slot renta" data-slot="${h}"><span class="h">${h}</span><span class="lb">Rentada · ${a}</span><span style="color:var(--ter)">${ms("event_busy")}</span></div>`
  : `<div class="slot" data-slot="${h}"><span class="h">${h}</span><span class="lb">Libre</span><span class="pdots">${a.map(k => `<i style="background:${TOR[k].c}"></i>`).join("")}</span><span style="color:var(--out)">${ms("add")}</span></div>`;
const days = (sel, data) => `<div class="days">${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map((d, i) => `<div class="day${i === sel ? " sel" : ""}${i === 5 ? " hoy" : ""}" data-day="${i}"><small>${i === 5 ? "HOY" : d.toUpperCase()}</small><b>${data[i][0]}/${data[i][1]}</b><span class="bar"><i style="width:${(data[i][0] / data[i][1]) * 100}%"></i></span></div>`).join("")}</div>`;
S.jornada = () => screenA(`${cbar(0)}${top("Jornada", "Semana 45", ["groups", "auto_awesome", "more_vert"])}
  <div class="card" style="margin:4px 16px;padding:12px 14px;display:flex;flex-direction:column;gap:8px">
    <div class="row"><b class="t-tl" data-ocup>31</b><span class="t-ll mut grow"> / 54 horarios</span><span data-pub>${pill("1 sin publicar", "p-amb")}</span></div>
    <div class="prog"><i data-pg style="width:57%"></i></div>
    <div class="row t-lm errc" data-choque hidden>${ms("warning")}1 partido choca con una renta</div>
    <div class="row t-lm" style="color:var(--ter)" data-sinp>${ms("groups")}3 equipos sin partido esta semana<span class="prc"> · Ver</span></div>
  </div>
  <div class="chips" style="padding:4px 16px">${chip("Todos", true, 'data-tf="0"')}${["inf", "var", "vet"].map((k, i) => `<span class="chip tc" style="--c:${TOR[k].c}" data-tf="${i + 1}">${TOR[k].n}</span>`).join("")}</div>
  ${days(0, [[5, 9], [6, 8], [4, 8], [7, 9], [5, 9], [4, 11]])}
  ${lst(SLOTS_LUN.map(slotHtml).join(""), "g8")}
  ${fab("cloud_upload", "Publicar (1)", "data-pubfab")}
  ${scrim}
  <div class="menu" data-menu="jor" style="top:96px;right:8px">${[["auto_awesome", "Autogenerar partidos"], ["undo", "Descartar cambios"], ["delete_sweep", "Limpiar tablero"]].map(([i, t]) => `<div class="mi">${ms(i)}${t}</div>`).join("")}</div>
  ${dlg("pub", "¿Publicar jornada?", `<div class="dx" data-pubtx>Se guardarán 34 partidos para la semana 45 (4 cambios). La página pública y la pestaña Partidos se actualizarán al instante.</div>`, `<span class="btn txt">Cancelar</span><span class="btn txt" data-pubok>Publicar</span>`, "cloud_upload")}
  ${snack("Jornada publicada")}`, { nav: nav("admin", "Jornada", 1) });

S.slotEditor = () => screenA(`${cbar(0)}${top("Jornada", "Semana 45", ["groups", "auto_awesome", "more_vert"])}
  ${days(0, [[5, 9], [6, 8], [4, 8], [7, 9], [5, 9], [4, 11]])}
  ${lst(SLOTS_LUN.map(slotHtml).join(""), "g8")}
  ${scrim}
  ${sheet("slot", `
    <div class="row"><div class="grow"><div class="t-ls" style="color:var(--pri)" data-sk>NUEVO PARTIDO</div><div class="t-hs" data-sh>LUNES · 16:40</div><div class="t-lm terc" data-mov hidden>Se moverá desde Lunes 16:40</div></div><span class="btn txt" data-mover>${ms("edit_calendar")}Horario</span></div>
    <div data-selh hidden class="chips wrap" style="gap:6px">${["15:00", "15:50", "16:40", "19:10", "20:00", "20:50"].map((h, i) => `<span class="chip sm${i === 2 ? " sel" : ""}" data-sh2="${i}" style="${i < 2 ? "opacity:.35" : ""}">${h}</span>`).join("")}</div>
    <div class="row" style="--c:${TOR.inf.c}"><div class="lado act" data-lado="0"><span class="t-ls mut">LOCAL</span><b class="team t-tm" data-lv>Elige…</b></div><span style="width:36px;height:36px;border-radius:50%;background:var(--inv);color:var(--oninv);display:grid;place-items:center;font-size:11px;font-weight:900;flex:none">VS</span><div class="lado" data-lado="1"><span class="t-ls mut">VISITANTE</span><b class="team t-tm" data-vv>Elige…</b></div></div>
    <div class="t-ls mut">TORNEO</div>
    <div class="chips">${["inf", "var", "vet"].map((k, i) => `<span class="chip tc${i === 0 ? " sel" : ""}" style="--c:${TOR[k].c}">${TOR[k].n}</span>`).join("")}</div>
    <div class="t-ls mut" data-elige>ELIGE AL LOCAL</div>
    <div style="display:flex;flex-direction:column;gap:8px;--c:${TOR.inf.c}">${[["ÁGUILAS", "COBRAS"], ["TIGRES", "LEONES"]].map((f, fi) => `<div class="row">${f.map((e, ei) => `<div class="eqop" data-eqo="${fi * 2 + ei}"><b class="team t-ts grow ell">${e}</b>${fi === 0 ? `<span class="t-ls terc">LIBRE</span>` : `<span class="pill p-pri" style="height:20px;padding:0 7px">1</span>`}</div>`).join("")}</div>`).join("")}</div>
    <div class="hr" style="margin:0 -20px"></div>
    <div class="row" style="gap:12px"><span class="btn big grow dis" data-gsl>${ms("check")}<span data-gslt>Guardar</span></span></div>`)}`, { nav: nav("admin", "Jornada", 1) });

const pcard = (h, k, a, b, st, i) => {
  const cls = st === "dest" ? " dest" : st === "sinr" ? " sinr" : st === "fin" ? " fin" : "";
  const [ic, tx, col] = st === "fin" ? ["check_circle", "Finalizado", "var(--pri)"] : st === "sinr" ? ["edit_calendar", i === "arb" ? "Falta asignar rival" : "Asignar rival en Jornada", "var(--ter)"] : ["scoreboard", "Abrir marcador", "var(--pri)"];
  return `<div class="pcard${cls}" style="--c:${TOR[k].c}" data-pc="${h}"><i class="fr"></i><div class="hb"><b>${h}</b><small>HRS</small></div><div class="b"><div class="row">${tet(k)}<span class="grow"></span>${st === "dest" ? pill("Siguiente", "p-pri") : ""}</div>${enf(a, b, true)}<div class="act" style="color:${col}">${ms(ic)}<span class="grow">${tx}</span>${st === "fin" ? "" : ms("arrow_forward")}</div></div></div>`;
};
S.partidos = (rol = "admin") => screenA(`${cbar(0)}${top("Partidos", "Semana 45 · marcador y resultados")}
  ${rol === "admin" ? `<div class="row" data-aviso style="margin:4px 16px;padding:10px 14px;border-radius:12px;background:var(--terc);color:var(--onterc)">${ms("cloud_upload")}<span class="t-ll grow">2 cambios en Jornada sin publicar</span><span class="t-ls">PUBLICAR</span>${ms("arrow_forward")}</div>` : ""}
  ${days(5, [[5, 5], [6, 6], [4, 4], [7, 7], [5, 5], [3, 8]])}
  ${lst(`<div class="t-ls mut" style="padding:8px 4px 0">POR JUGAR · 4</div>
    ${pcard("18:20", "var", "REAL CANTERA", "SAN JUDAS", "dest")}
    ${pcard("19:10", "inf", "TIGRES", "HALCONES", "")}
    ${pcard("20:00", "vet", "COBRAS", null, "sinr", rol === "arbitro" ? "arb" : "")}
    <div class="t-ls mut" style="padding:8px 4px 0">JUGADOS · 3</div>
    ${pcard("16:40", "inf", "PUMAS FC", "LEONES", "fin")}`, "g12")}`, { nav: nav(rol, "Partidos") });

const JUG_L = [["D. HERNÁNDEZ", 1, 0, 1, 0], ["L. RAMÍREZ", 1, 1, 0, 0], ["E. CASTRO", 1, 0, 2, 1], ["M. TORRES", 0, 0, 0, 0]];
const jfila = ([n, a, g, f, y], i, col) => `<div class="jfila${a ? "" : " aus"}" data-jf="${i}"><div class="nm"><b>${n}</b>${y ? `<span class="tarj ty"></span>` : ""}<div class="row" style="margin-top:4px;gap:6px"><span class="sw${a ? " on" : ""}" style="--swc:${col}" data-asis></span><span class="t-bs" style="color:var(--on2)">Más opciones</span></div></div>
  <div class="suma" style="background:#3F3E3D;color:#fff" data-falta><b class="n" data-fv>${f}</b><small>+ FALTA</small></div><div class="suma" style="background:color-mix(in srgb,${col} 20%,transparent);color:${col}" data-gol><b class="n" data-gv>${g}</b><small>+ GOL</small></div></div>`;
S.marcador = (rol = "admin") => screenA(`
  <div class="sboard"><div class="tb"><span class="ib" style="color:#fff">${ms("close")}</span><div class="mid"><span class="t-ls" style="color:rgba(255,255,255,.7)">LIBRE VARONIL</span><span class="t-lm" style="color:rgba(255,255,255,.5)" data-when>Sábado · 18:20</span><span class="live" data-live hidden>EN VIVO EN TV</span></div><span class="ib" style="color:rgba(255,255,255,.3)" data-undo>${ms("undo")}</span></div>
    <div class="sides"><div class="side l sel" style="--sc:#22D3EE" data-side="0"><div class="nm"><small>LOCAL</small><b>REAL CANTERA</b><em data-fl>2 faltas</em></div><b class="g" data-gl>1</b></div><span style="color:rgba(255,255,255,.3);font-size:22px;font-weight:800">–</span><div class="side v" style="--sc:#E879F9" data-side="1"><b class="g" data-gvv>0</b><div class="nm"><small>VISITANTE</small><b>SAN JUDAS</b><em>3 faltas</em></div></div></div></div>
  ${lst(`<div class="grp">VINIERON · 3</div>${JUG_L.slice(0, 3).map((j, i) => jfila(j, i, "#22D3EE")).join("")}<div class="grp">NO VINIERON · 1</div>${jfila(JUG_L[3], 3, "#22D3EE")}
    <span class="btn out big full" style="border-color:#3F3E3D;color:#F0484C" data-addj>${ms("person_add")}Agregar jugador</span>`, "g8")}
  <div class="botact"><span class="btn out big grow" style="border-color:#10B981;color:#10B981" data-tv>${ms("tv")}Pasar a TV</span><span class="btn big grow" data-fin>${ms("flag")}<span data-fint>Finalizar 1–0</span></span></div>
  ${scrim}
  ${sheet("jug", `<div><div class="t-ls" style="color:#22D3EE">LOCAL</div><div class="t-hs team">L. RAMÍREZ</div></div>
    <div class="row" style="background:#262626;border-radius:12px;padding:12px 16px"><div class="grow"><div class="t-ts">Vino al partido</div><div class="t-bs">Aparece en la TV y en el resultado</div></div><span class="sw on"></span></div>
    <div class="cont"><span class="bx" style="background:#3F3E3D">${ms("remove")}</span><div class="mid"><b style="color:#22D3EE" data-cg>1</b><span class="t-ls mut">GOLES</span></div><span class="bx" style="background:rgba(34,211,238,.22);color:#22D3EE" data-cgp>${ms("add")}</span></div>
    <div class="cont"><span class="bx" style="background:#3F3E3D">${ms("remove")}</span><div class="mid"><b data-cf>2</b><span class="t-ls mut">FALTAS</span></div><span class="bx" style="background:rgba(255,255,255,.12)" data-cfp>${ms("add")}</span></div>
    <div class="t-ls mut">TARJETAS</div>
    <div class="row" style="gap:12px"><span class="btn big grow" style="background:#FACC15;color:#000;border-radius:8px" data-am>Amarilla</span><span class="btn big grow" style="background:#EF4444;border-radius:8px">Roja</span></div>
    <div class="t-bs">Automático: 3 faltas = amarilla · 6 faltas o 2 amarillas = roja</div>
    <span class="btn big full">Listo</span>`)}
  ${dlg("tv", "¿Iniciar transmisión en TV?", `<div class="dx">El marcador de este partido aparecerá en la pantalla de la cancha y se actualizará en vivo.</div>`, `<span class="btn txt">Cancelar</span><span class="btn txt" data-tvok>Transmitir</span>`, "tv")}
  ${dlg("ref", rol === "admin" ? "¿Autorizar refuerzo?" : "No se puede agregar", `<div class="dx">${rol === "admin" ? "ÓSCAR PÉREZ ya jugó con COBRAS este torneo. Si lo autorizas, quedará registrado en la bitácora con tu nombre." : "ÓSCAR PÉREZ ya jugó con COBRAS este torneo. Solo un administrador puede autorizarlo."}</div>`, rol === "admin" ? `<span class="btn txt">Cancelar</span><span class="btn txt" data-refok>Autorizar</span>` : `<span class="btn txt" data-refok>Entendido</span>`)}
  ${dlg("mvp", "Jugador del partido", `<div style="display:flex;flex-direction:column;gap:2px">${[["Sin MVP", ""], ["L. RAMÍREZ", "REAL CANTERA · 2 goles"], ["D. HERNÁNDEZ", "REAL CANTERA"], ["J. SOTO", "SAN JUDAS · 1 gol"]].map(([n, d], i) => `<div class="row" style="padding:8px 0" data-mv="${i}"><span class="radio${i === 0 ? " on" : ""}"></span><div class="grow"><div class="t-bm ${i ? "team" : ""}">${n}</div>${d ? `<div class="t-bs">${d}</div>` : ""}</div></div>`).join("")}</div>`, `<span class="btn txt">Cancelar</span><span class="btn" data-mvok>Guardar y finalizar</span>`, "star")}
  ${dlg("emp", "¡Empate! Define al ganador", `<div class="dx">¿Quién ganó los shootouts?</div><span class="btn ton big full" style="background:rgba(34,211,238,.18);color:#22D3EE">REAL CANTERA</span><span class="btn ton big full" style="background:rgba(232,121,249,.18);color:#E879F9">SAN JUDAS</span>`, `<span class="btn txt">Cancelar</span>`, "emoji_events")}
  <div class="dlg" data-dlg="addj" style="gap:12px"><span class="ic">${ms("person_add")}</span><div class="dt" style="text-align:center">Agregar jugador</div><div class="tf r28 foc">${ms("search")}<span class="v" data-adt></span></div><div class="row" style="padding:8px 4px" data-adr hidden><span class="avatar" style="background:#262626">${ms("person")}</span><div class="grow"><div class="t-bm team">ÓSCAR PÉREZ</div><div class="t-bs">En COBRAS</div></div></div><div class="acts"><span class="btn txt">Cancelar</span></div></div>
  ${snack("Resultado guardado · la web ya lo muestra")}`, { dark: true, nonav: true });

const PRODS = [["Agua 1 L", 2000, 42], ["Bebida isotónica", 3500, 18], ["Refresco 600 ml", 2500, 30], ["Papas", 2200, 3], ["Paleta helada", 1800, 25], ["Renta de balón", 3000, 6]];
S.caja = () => screenA(`${top("Caja", "", ["account_circle"])}
  <div class="row" style="padding:0 8px 0 20px"><span class="t-ls mut grow" data-turno>TURNO DESDE 14:02 · 12 VENTAS · $1,284.00</span><span class="btn txt" data-salida>Salida</span><span class="btn txt" data-corte>Corte</span></div>
  <div style="padding:4px 16px 0"><div class="tf r28" data-bus>${ms("search")}<span class="v ph" data-bust>Buscar o escanear código…</span>${ms("barcode_scanner")}</div></div>
  <div class="chips" style="padding:12px 16px 0">${chip("Más vendidos", true, 'data-cc="0"')}${chip("Todos (46)", false, 'data-cc="1"')}${chip("Bebidas", false, 'data-cc="2"')}${chip("Botanas")}</div>
  ${lst(`<div class="prods">${PRODS.map(([n, p, s], i) => `<div class="prod" data-pr="${i}"><div class="t-ts">${n}</div><div><div class="t-tl">${$(p / 100)}</div><div class="t-ls" style="color:${s <= 5 ? "var(--err)" : "var(--on2)"}">STOCK ${s}</div></div></div>`).join("")}</div>`, "")}
  <div class="cbarra"><span class="btn out" data-cart>${ms("shopping_cart")}<span data-uni>0</span></span><b class="t-tl grow n" data-tot>$0.00</b><span class="btn dis" data-cobrar>COBRAR</span></div>
  ${scrim}
  ${dlg("cobrar", `<span data-ct>Cobrar $0.00</span>`, `${seg(["Efectivo", "Tarjeta", "Transferencia"], 0, "sm")}
    <div class="tf nl foc" style="background:var(--c1)"><label style="background:var(--c1)">Pagó con</label><span class="pre">$</span><span class="v n" data-paid></span></div>
    <div class="keys">${["$100.00", "$150.00", "$200.00", "$500.00"].map((k, i) => `<span class="btn out" style="height:36px;padding:0 14px" data-bill="${i}">${k}</span>`).join("")}</div>
    <div class="row"><span class="t-ls mut grow">CAMBIO</span><b class="t-hs n" data-chg style="font-style:normal">$0.00</b></div>`, `<span class="btn txt">Cancelar</span><span class="btn" data-conf>Confirmar</span>`)}
  ${dlg("salida", "Salida de efectivo", `${tf("", "Monto", "", 'data-sm', "")}
    <div class="chips wrap" style="gap:6px">${["Insumos y compras", "Arbitraje", "Limpieza", "Mantenimiento", "Otros"].map((c, i) => `<span class="chip sm${i === 0 ? " sel" : ""}">${c}</span>`).join("")}</div>
    ${tf("", "¿En qué se gastó?", "", 'data-sd', "")}`, `<span class="btn txt">Cancelar</span><span class="btn" data-sok>Registrar <span data-smv></span></span>`)}
  ${dlg("corte", `<span data-cot>Corte de caja</span>`, `<div data-c1 style="display:flex;flex-direction:column;gap:10px"><div class="t-bs">Cuenta billetes y monedas, o escribe el total.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">${["$500", "$200", "$100", "$50", "$20", "Monedas"].map((d, i) => `<div class="tf nl fill" style="height:48px;font-size:14px"><label style="background:var(--c1);font-size:11px">${d}</label><span class="v n" data-den="${i}">0</span></div>`).join("")}</div>
      <div class="rn f"><span>Efectivo contado</span><span class="n" data-cont>$0.00</span></div></div>
    <div data-c2 hidden style="display:flex;flex-direction:column;gap:6px"><div class="t-hs" style="font-style:normal;color:#10B981">La caja cuadra</div>
      ${[["Fondo inicial", "$500.00"], ["Efectivo de ventas", "$954.00"], ["Salidas", "−$120.00"], ["Debía haber", "$1,334.00"], ["Contado", "$1,334.00"], ["Ventas del turno (12)", "$1,284.00"], ["Tarjeta", "$330.00"], ["Transferencia", "$0.00"]].map(([a, b], i) => `<div class="rn${i === 4 ? " f" : ""}"><span>${a}</span><span class="n">${b}</span></div>`).join("")}</div>`,
    `<span class="btn txt" data-cvol>Cancelar</span><span class="btn" data-cbtn>Ver diferencia</span>`)}
  ${snack("Venta registrada")}`, { nav: nav("cajero", "Caja") });

S.turno = () => screenA(`${top("Caja", "", ["account_circle"])}
  <div class="load" style="justify-content:center;padding:24px"><div class="card el" style="padding:24px;display:flex;flex-direction:column;gap:16px;width:100%">
    <span style="color:var(--pri)">${ms("point_of_sale")}</span><div class="t-hs">Abre tu turno</div>
    <div class="t-bm mut">Cuenta el efectivo con que empieza la caja. Sin turno abierto no se puede cobrar.</div>
    <div class="tf nl" data-fondo><label>Fondo inicial</label><span class="pre" data-pre hidden>$</span><span class="v n" data-fv></span></div>
    <span class="btn big full" data-abrir><span data-abt>Abrir turno con $0.00</span></span></div></div>`, { nav: nav("cajero", "Caja") });

const KPIS = [["Ventas", "$18,640.00", "+12%"], ["Tickets", "214", "+8%"], ["Ticket promedio", "$87.10", "+4%"], ["Piezas vendidas", "512", "+10%"], ["Gastos", "$6,200.00", ""], ["Ganancia real", "$5,830.00", ""]];
const tiendaTabs = (sel) => ptabs([["Caja", "point_of_sale"], ["Estadísticas", "bar_chart"], ["Ventas", "receipt_long"], ["Cortes", "calculate"], ["Gastos", "payments"], ["Resultados", "account_balance"], ["Catálogo", "sell"], ["Inventario", "inventory"]], sel);
S.stats = () => screenA(`${top("Tienda")}${tiendaTabs(1)}<div class="hr"></div>
  ${lst(`${seg(["Día", "Semana", "Mes", "Año"], 1)}
    ${navp("2 – 8 nov 2026")}
    <div class="kpis">${KPIS.map(([l, v, d], i) => `<div class="kpi"><span class="t-ls mut">${l}</span><span class="v n" data-kv="${i}">${v}</span>${d ? `<span class="t-lm kup">${ms("trending_up")} ${d} <span class="t-bs" style="font-weight:400">vs semana anterior</span></span>` : `<span class="t-bs">${i === 4 ? "Sueldos, renta, compras" : "Ventas − costo − gastos"}</span>`}</div>`).join("")}</div>
    <div class="scard"><div class="h">Ventas por día</div><div class="t-bm" data-best>Mejor día: Sáb · $4,210.00</div><div class="vbars" data-bars>${[38, 52, 44, 61, 70, 100, 82].map((h, i) => `<i data-h="${h}" class="${i === 5 ? "sel" : ""}"></i>`).join("")}</div><div class="row" style="justify-content:space-around;font-size:11px;color:var(--on2)">${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(d => `<span>${d}</span>`).join("")}</div></div>
    <div class="scard"><div class="h">Tickets por día y hora</div><div class="t-bm mut" data-heatx>Toca una celda para ver sus ventas</div><div class="heat">${["Lun", "Mié", "Vie", "Sáb"].map(d => `<span>${d}</span>${Array.from({ length: 8 }, (_, i) => `<i data-o="${(((d.length * 7 + i * 13) % 10) / 10 + .1).toFixed(2)}"></i>`).join("")}`).join("")}</div></div>
    <div class="scard"><div class="h">Productos más vendidos</div>${seg(["Piezas", "Dinero", "Ganancia"], 0, "sm")}${[["Agua 1 L", "132 pzas", 100], ["Bebida isotónica", "88 pzas", 66], ["Refresco 600 ml", "71 pzas", 54]].map(([a, b, w]) => `<div class="hbar"><div class="row t-bm"><span class="grow">${a}</span><b>${b}</b></div><div class="tr2"><i data-w="${w}"></i></div></div>`).join("")}</div>
    <div class="scard"><div class="h">Formas de pago</div>${[["Efectivo", "$14,120.00 · 76%", 76], ["Tarjeta", "$3,610.00 · 19%", 19], ["Transferencia", "$910.00 · 5%", 5]].map(([a, b, w]) => `<div class="hbar"><div class="row t-bm"><span class="grow">${a}</span><b>${b}</b></div><div class="tr2"><i data-w="${w}"></i></div></div>`).join("")}</div>`, "g12")}`, { nav: nav("admin", "Tienda") });

S.ventas = () => screenA(`${top("Tienda")}${tiendaTabs(2)}<div class="hr"></div>
  <div data-vv1 style="flex:1;display:flex;flex-direction:column;min-height:0">
  <div style="padding:8px 16px">${navp("Sáb 7 de noviembre")}</div>
  ${lst([["19:42", "$97.00", "Efectivo · Carla", "2 × Agua 1 L ($20.00) · 1 × Bebida isotónica ($35.00) · 1 × Papas ($22.00)", "Pagó con $100.00 · cambio $3.00"], ["19:10", "$55.00", "Tarjeta · Carla", "", ""], ["18:31", "$40.00", "Efectivo · Carla", "", ""]].map(([h, t, m, d, p], i) => `<div class="card el" data-vt="${i}"><div class="in" style="display:flex;flex-direction:column;gap:4px"><div class="row"><b class="t-tm grow">${h}</b><b class="t-tm n">${t}</b></div><div class="row"><span class="t-bs grow">${m}</span><span data-vcan hidden>${pill("Cancelada", "p-err")}</span></div><div data-vdet hidden style="display:flex;flex-direction:column;gap:4px"><span class="t-bs" style="color:var(--on)">${d}</span><span class="t-bs">${p}</span><span class="t-bs">Ticket 7f3a91c2</span><span class="btn txt" style="align-self:flex-start;padding:0;color:var(--err)" data-vcb>${ms("block")} Cancelar venta</span></div></div></div>`).join(""))}
  </div>
  <div data-vv2 hidden style="flex:1;display:flex;flex-direction:column;min-height:0">${lst([["Carla López", "sáb 7 nov · 14:02 – 22:10", "Cuadra", "#10B981", "$1,334.00", "$1,334.00"], ["Jorge Méndez", "vie 6 nov · 15:00 – 22:30", "Faltan $40.00", "var(--err)", "$980.00", "$940.00"], ["Carla López", "jue 5 nov · 14:00 – 22:00", "Sobran $10.00", "#F59E0B", "$1,120.00", "$1,130.00"]].map(([n, h, r, c, e, k]) => `<div class="card el"><div class="in" style="display:flex;flex-direction:column;gap:8px"><div class="row"><div class="grow"><b class="t-tm">${n}</b><div class="t-bs">${h}</div></div><b class="t-tm" style="color:${c}">${r}</b></div><div class="row" style="gap:0">${[["Debía haber", e], ["Contado", k], ["Fondo", "$500.00"]].map(([a, b]) => `<div class="grow"><div class="t-bs">${a}</div><b class="t-ts n">${b}</b></div>`).join("")}</div></div></div>`).join(""))}</div>
  ${scrim}
  ${dlg("canc", "Cancelar venta", `<div class="dx">$97.00 de las 19:42. Se resta de las estadísticas y los productos regresan al stock.</div><div class="tf nl foc" style="background:var(--c1)"><label style="background:var(--c1)">Motivo (opcional)</label><span class="v" data-mot></span></div>`, `<span class="btn txt">Volver</span><span class="btn txt" style="color:var(--err)" data-cok>Cancelar venta</span>`)}`, { nav: nav("admin", "Tienda") });

S.gastos = () => screenA(`${top("Tienda")}${tiendaTabs(4)}<div class="hr"></div>
  <div data-gv1 style="flex:1;display:flex;flex-direction:column;min-height:0">
  ${lst(`<div class="row">${navp("Noviembre 2026")}<span class="ib">${ms("group")}</span></div>
    ${scard("Total del mes", `<div class="t-hm n" data-gt>$6,200.00</div><div class="t-bs">$420.00 salieron de la caja</div>${[["Sueldos", "$3,600.00"], ["Renta", "$1,800.00"], ["Insumos y compras", "$420.00"], ["Luz, agua e internet", "$380.00"]].map(([a, b]) => `<div class="rn"><span>${a}</span><span class="n">${b}</span></div>`).join("")}`)}
    <div data-gl style="display:flex;flex-direction:column;gap:10px">${[["Renta", "$1,800.00", "lun 2 nov · Renta de noviembre"], ["Sueldos", "$1,200.00", "sáb 7 nov · Carla López · Semana 2–7 nov"]].map(([c, m, d]) => `<div class="card el"><div class="in" style="display:flex;flex-direction:column;gap:4px"><div class="row"><b class="t-tm grow">${c}</b><b class="t-tm n">${m}</b></div><span class="t-bs">${d}</span><div class="row"><span class="t-bs grow">Registró Antonio</span><span class="btn txt" style="height:28px;color:var(--err)">Cancelar</span></div></div></div>`).join("")}</div>`)}
  ${fab("add", "Nuevo gasto")}</div>
  <div data-gv2 hidden style="flex:1;display:flex;flex-direction:column;min-height:0">${lst(`${navp("Noviembre 2026")}
    ${scard("Utilidad del mes", `<div class="t-hm n" style="color:#10B981">$21,480.00</div><div class="t-bs">Margen 38.4% sobre $55,920.00 de ingresos</div>`)}
    ${scard("Ingresos", `${[["Tienda", "$18,640.00"], ["Inscripciones", "$14,400.00"], ["Arbitrajes y abonos", "$12,250.00"], ["Rentas de cancha", "$6,480.00"], ["Escuelita", "$4,150.00"]].map(([a, b]) => `<div class="rn"><span>${a}</span><span class="n">${b}</span></div>`).join("")}<div class="hr"></div><div class="rn f"><span>Total ingresos</span><span class="n">$55,920.00</span></div>`)}
    ${scard("Costos y gastos", `<div class="rn"><span>Costo de lo vendido en la tienda</span><span class="n">$9,240.00</span></div><div class="rn"><span>Gastos</span><span class="n">$25,200.00</span></div>`)}`)}</div>
  ${scrim}
  ${dlg("gasto", "Nuevo gasto", `<div class="chips wrap" style="gap:6px">${["Insumos y compras", "Arbitraje", "Limpieza", "Mantenimiento", "Luz, agua e internet", "Sueldos", "Renta", "Otros"].map((c, i) => `<span class="chip sm" data-gc="${i}">${c}</span>`).join("")}</div>
    <div data-quien hidden style="display:flex;flex-direction:column;gap:6px"><span class="t-lm">¿A quién?</span><div class="chips">${chip("Carla López · Cajero", false, 'data-pq="0"')}${chip("Jorge Méndez")}</div></div>
    ${tf("", "Monto", "", 'data-gm', "")}
    <span class="t-lm">¿Cómo se pagó?</span><div class="chips wrap" style="gap:6px">${["Efectivo de la caja", "Efectivo", "Transferencia"].map((c, i) => `<span class="chip sm${i === 2 ? " sel" : ""}">${c}</span>`).join("")}</div>`, `<span class="btn txt">Cancelar</span><span class="btn" data-gok>Registrar</span>`)}
  ${snack("Gasto registrado", true)}`, { nav: nav("admin", "Tienda") });

S.catalogo = () => screenA(`${top("Tienda")}${tiendaTabs(6)}<div class="hr"></div>
  <div data-ca1 style="flex:1;display:flex;flex-direction:column;min-height:0">
  ${lst(`<div class="tf r28">${ms("search")}<span class="v ph">Buscar por nombre, código o categoría…</span></div><div class="chips">${chip("Ver inactivos")}</div>
    ${PRODS.slice(0, 4).map(([n, p, s], i) => `<div class="card el" data-cp="${i}"><div class="in row"><div class="grow"><b class="t-ts">${n}</b><div class="t-bs">${["Bebidas", "Bebidas", "Bebidas", "Botanas"][i]} · costo ${$(p / 200)}</div></div><div style="text-align:right"><b class="t-tm n">${$(p / 100)}</b><div class="t-ls" style="color:${s <= 5 ? "var(--err)" : "var(--on2)"}">STOCK ${s}</div></div></div></div>`).join("")}`)}
  ${fab("add", "Nuevo")}</div>
  <div data-ca2 hidden style="flex:1;display:flex;flex-direction:column;min-height:0">${lst(`<div class="tf r28">${ms("search")}<span class="v ph">Buscar producto o código…</span></div>
    <div class="row"><span class="t-ls mut grow">VALOR A COSTO $4,862.00</span>${chip("Solo stock bajo", false, "data-bajo")}</div>
    ${PRODS.map(([n, p, s], i) => `<div class="card el" data-ip="${i}" ${s > 5 ? 'data-ok="1"' : ""}><div class="in row"><div class="grow"><b class="t-ts">${n}</b><div class="t-bs" style="color:${s <= 5 ? "var(--err)" : "var(--on2)"}" data-st>Stock <span data-sn>${s}</span> · mínimo 6</div></div><span class="ib tonal" data-ent>${ms("add")}</span><span class="ib tonal">${ms("remove")}</span><span class="ib tonal">${ms("tune")}</span></div></div>`).join("")}
    ${scard("Últimos movimientos", `<div class="row t-bm" data-mov1 hidden><span class="grow">Entrada · Papas</span><b class="t-ts" style="color:#10B981">+24</b></div><div class="row t-bm"><span class="grow">Venta · Agua 1 L</span><b class="t-ts">−2</b></div><div class="row t-bm"><span class="grow">Merma · Paleta helada</span><b class="t-ts">−1</b></div>`)}`)}</div>
  ${scrim}
  ${dlg("prod", "Nuevo producto", `${tf("", "Nombre", "", 'data-pn', "")}${tf("", "Código de barras (opcional)", "", "", "")}${tf("", "Categoría", "", 'data-pcat', "")}<div class="row" style="gap:8px">${tf("", "Precio", "", 'data-pp', "grow")}${tf("", "Costo", "", 'data-pco', "grow")}</div><div class="row" style="gap:8px">${tf("", "Stock inicial", "", 'data-ps', "grow")}${tf("", "Stock mínimo", "", "", "grow")}</div>`, `<span class="btn txt">Cancelar</span><span class="btn txt" data-pok>Guardar</span>`)}
  ${dlg("ent", "Entrada", `<div class="t-bm">Papas · stock actual 3</div>${tf("", "Piezas que entran", "", 'data-epz', "")}${tf("", "Costo por pieza (opcional)", "", "", "")}${tf("", "Nota (opcional)", "", "", "")}`, `<span class="btn txt">Cancelar</span><span class="btn txt" data-eok>Guardar</span>`)}`, { nav: nav("admin", "Tienda") });

S.cobros = (rol = "admin") => screenA(`${top("Cobros")}${ptabs([["Equipos", "groups"], ["Rentas", "event_available"], ["Historial", "history"]], 0)}<div class="hr"></div>
  <div data-cv1 style="flex:1;display:flex;flex-direction:column;min-height:0">${lst(`
    ${rol === "cajero" ? `<div class="row t-bm" style="padding:10px 14px;border-radius:12px;background:var(--c1)">${ms("point_of_sale")}<span class="grow">Lo que cobres entra al corte de tu turno.</span></div>` : `<div class="row t-bm" style="padding:10px 14px;border-radius:12px;background:var(--c1)">${ms("info", true)}<span class="grow">No tienes turno de caja abierto: lo que cobres queda fuera del corte.</span></div>`}
    <div class="chips">${["inf", "var", "vet"].map((k, i) => chip(`${TOR[k].n} · ${[3, 5, 1][i]}`, i === 0)).join("")}</div>
    ${scard("Por cobrar", `<div class="t-hm n" data-pc>$4,350.00</div><div class="t-bs">Inscripción $1,200.00 · arbitraje $250.00 por partido · <span data-pcn>3</span> de 8 equipos deben</div>`, `<span style="color:var(--on2)">${ms("share")}</span>`)}
    ${[["HALCONES", "3 partidos · cargos $1,950.00 · pagó $0.00", "$1,950.00"], ["LEONES", "3 partidos · cargos $1,950.00 · pagó $1,200.00", "$750.00"], ["TIGRES", "3 partidos · cargos $1,950.00 · pagó $1,950.00", "Al corriente"]].map(([e, d, s], i) => `<div class="card el" data-ec="${i}"><div class="in" style="display:flex;flex-direction:column;gap:6px"><div class="row"><div class="grow"><b class="t-tm">${e}</b><div class="t-bs" data-ed>${d}</div></div><div style="text-align:right"><b class="t-tm" style="color:${s === "Al corriente" ? "var(--pri)" : "var(--err)"}" data-es>${s}</b><div style="color:var(--on2)">${ms("expand_more")}</div></div></div>
      <div data-edet hidden style="display:flex;flex-direction:column;gap:8px"><div class="t-bs" style="color:var(--on)">Inscripción $1,200.00 + arbitraje $750.00</div><div class="t-bs">Sin pagos registrados.</div><span class="btn ton" style="align-self:flex-end" data-cob>Cobrar</span></div></div></div>`).join("")}`)}</div>
  <div data-cv2 hidden style="flex:1;display:flex;flex-direction:column;min-height:0">${lst(`<div class="row">${navp("Semana 2 – 8 nov")}${rol === "admin" ? `<span class="ib">${ms("sell")}</span>` : ""}</div>
    ${[["Sábado 7 de noviembre", "Familia Ramírez", "7 vs 7 · 17:30–19:00", "Precio $900.00 · pagado $400.00 · apartó Carla", "Falta $500.00", "55 1234 5678"], ["Domingo 8 de noviembre", "Oficina Norte", "Rápido · 10:00–11:00", "Precio $600.00 · pagado $600.00 · apartó Antonio", "Pagada", ""]].map(([d, c, h, x, s, t], i) => `<div class="t-ls mut">${d.toUpperCase()}</div><div class="card el" data-rc="${i}"><div class="in" style="display:flex;flex-direction:column;gap:6px"><div class="row"><div class="grow"><b class="t-tm">${c}</b><div class="t-bs" style="color:var(--on)">${h}</div><div class="t-bs" data-rx>${x}</div></div>${s === "Pagada" ? pill("Pagada", "p-sec") : `<b class="t-ts errc" data-rs>${s}</b>`}</div><div class="row" style="justify-content:flex-end;gap:0">${t ? `<span class="ib">${ms("call")}</span>` : ""}<span class="btn txt">Cambiar</span><span class="btn txt" style="color:var(--err)">Cancelar</span>${s === "Pagada" ? "" : `<span class="btn ton" data-rcob>Cobrar</span>`}</div></div></div>`).join("")}`)}
    ${fab("event_available", "Apartar renta", "data-apartar")}</div>
  <div data-cv3 hidden style="flex:1;display:flex;flex-direction:column;min-height:0">${lst(`${navp("Noviembre 2026")}
    ${scard("Cobrado en el mes", `<div class="t-hm n">$33,130.00</div>${[["Inscripción", "$14,400.00"], ["Arbitraje", "$11,500.00"], ["Abono", "$750.00"], ["Renta de cancha", "$6,480.00"]].map(([a, b]) => `<div class="rn"><span>${a}</span><span class="n">${b}</span></div>`).join("")}`)}
    ${[["HALCONES · Inscripción", "$1,200.00", "sáb 7 nov · Efectivo · Carla"], ["Familia Ramírez · Renta de cancha", "$400.00", "vie 6 nov · Transferencia · Carla"]].map(([a, b, c]) => `<div class="card el"><div class="in" style="display:flex;flex-direction:column;gap:4px"><div class="row"><b class="t-ts grow">${a}</b><b class="t-ts n">${b}</b></div><span class="t-bs">${c}</span><div class="row" style="justify-content:flex-end"><span class="btn txt" style="height:28px">Recibo</span>${rol === "admin" ? `<span class="btn txt" style="height:28px;color:var(--err)">Cancelar</span>` : ""}</div></div></div>`).join("")}`)}</div>
  ${scrim}
  ${dlg("cob", "Cobrar a HALCONES", `<div class="chips">${["Inscripción", "Arbitraje", "Abono"].map((c, i) => chip(c, i === 0, `data-cc="${i}"`)).join("")}</div>
    <div class="tf nl fill sup" data-sup="Debe $1,950.00" style="background:var(--c1)"><label style="background:var(--c1)">Monto</label><span class="pre">$</span><span class="v n" data-cm>1,200.00</span></div>
    <span class="t-lm" style="margin-top:12px">Forma de pago</span>${seg(["Efectivo", "Tarjeta", "Transferencia"], 0, "sm")}
    ${tf("", "Nota (opcional)", "", "", "")}`, `<span class="btn txt">Cancelar</span><span class="btn" data-cok>Cobrar</span>`)}
  ${dlg("ok", "Cobro registrado", `<div class="dx">HALCONES · Inscripción · $1,200.00 en efectivo.<br>Saldo pendiente: $750.00</div><div class="card" style="padding:14px;display:flex;gap:12px;align-items:center;background:#171717;color:#fff;border:0"><img src="${LOGO}" style="width:40px;height:40px" alt=""><div><b style="font-size:13px;letter-spacing:1px">LA CANTERA INDOOR</b><div style="font-size:12px;opacity:.7">Recibo de pago · Folio C-0412</div></div></div>`, `<span class="btn txt">Listo</span><span class="btn">Enviar recibo</span>`)}
  ${dlg("renta", "Apartar renta", `${seg(["Rápido", "6vs6 (SOCCA)", "7 vs 7"], 2, "team sm")}
    <div class="tf nl fill" style="background:var(--c1)"><label style="background:var(--c1)">Fecha</label><span class="v">Sábado 14 de noviembre</span><span class="btn txt" style="padding:0">Cambiar</span></div>
    <div class="row" style="gap:8px"><div class="tf nl fill grow" style="background:var(--c1)"><label style="background:var(--c1)">Hora</label><span class="v" data-rh>18:00</span></div><div class="tf nl fill grow" style="background:var(--c1)"><label style="background:var(--c1)">Precio</label><span class="pre">$</span><span class="v n" data-rp>600.00</span></div></div>
    ${seg(["1 h", "1 h 30", "2 h", "3 h"], 0, "sm")}
    <div class="tf nl" style="background:var(--c1)" data-rn><label style="background:var(--c1)">A nombre de</label><span class="v" data-rnv></span></div>
    <div class="t-ls mut">OCUPADO ESE DÍA EN 7 VS 7</div><div class="t-bs" data-rocu>17:30–19:00 · Familia Ramírez</div>
    <div class="t-bm errc" data-rch>Ese horario choca. Elige otra hora o duración.</div>`, `<span class="btn txt">Cancelar</span><span class="btn txt dis" data-rok>Apartar</span>`)}`, { nav: rol === "admin" ? nav("admin", "Cobros") : nav("cajero", "Cobros") });

S.escuela = () => screenA(`${top("Escuela", "", ["share", "settings"])}<div class="hr"></div>
  ${lst(`${navp("Noviembre 2026")}
    <div class="card el"><div class="in" style="display:flex;flex-direction:column;gap:8px"><div class="row" style="align-items:flex-end;gap:4px"><b class="t-hm n" data-pag>23</b><span class="t-ts" style="padding-bottom:4px"> de 31 pagaron</span></div><div class="prog"><i data-prg style="width:74%;background:#10B981"></i></div><div class="t-bs">Cuota $600.00 · vence el día 10 · <span class="errc" data-falt>Faltan 8</span></div></div></div>
    <div class="chips">${chip("Faltan (8)", true, 'data-ef="0"')}${chip("Pagaron (23)", false, 'data-ef="1"')}${chip("Todos (31)")}${chip("Bajas (2)")}</div>
    <div class="tf r28">${ms("search")}<span class="v ph">Buscar alumno o tutor…</span></div>
    ${[["Mateo González", "Nació en 2016 · Tutor: Sandra", "Vencido", "p-err", "Debe 1 mes más: oct 26"], ["Sofía Ruiz", "Nació en 2015 · Tutor: Javier", "Pendiente", "p-amb", ""], ["Íker López", "Nació en 2017 · Tutor: Paola", "Pendiente", "p-amb", ""]].map(([n, d, e, c, x], i) => `<div class="card el" data-al="${i}"><div class="in" style="display:flex;flex-direction:column;gap:2px"><div class="row"><div class="grow"><b class="t-tm">${n}</b><div class="t-bs">${d}</div></div><span data-ep>${pill(e, c)}</span></div>${x ? `<div class="t-bs errc">${x}</div>` : ""}</div></div>`).join("")}`)}
  ${fab("person_add", "Inscribir")}
  ${scrim}
  ${sheet("alumno", `<div class="row"><div class="grow"><div class="t-hs">Mateo González</div><div class="t-bs">Nació en 2016 · inscrito desde ago 26</div><div class="t-bs">Tutor: Sandra · 55 9876 5432</div></div><span class="ib">${ms("edit")}</span></div>
    <div class="row" style="gap:8px"><span class="btn out">${ms("call")}  Llamar</span><span data-aep>${pill("Vencido", "p-err")}</span></div>
    <span class="btn full big" data-reg>Registrar pago de noviembre 2026</span>
    <div class="t-ls errc">TAMBIÉN DEBE</div><div class="row"><span class="t-bm grow">oct 26</span><span class="btn txt">Registrar pago</span></div>`)}
  ${dlg("pago", "Pago de noviembre 2026", `<div class="tf nl fill" style="background:var(--c1)"><label style="background:var(--c1)">Monto</label><span class="pre">$</span><span class="v n">600.00</span></div>${seg(["Efectivo", "Tarjeta", "Transferencia"], 0, "sm")}${tf("", "Nota (opcional)", "", "", "")}`, `<span class="btn txt">Cancelar</span><span class="btn" data-pok>Registrar</span>`)}
  ${dlg("cfg", "Cuota de la escuelita", `<div class="tf nl fill" style="background:var(--c1)"><label style="background:var(--c1)">Cuota mensual</label><span class="pre">$</span><span class="v n">600.00</span></div><div class="tf nl fill sup" data-sup="Después de este día, quien no ha pagado aparece como vencido." style="background:var(--c1)"><label style="background:var(--c1)">Día límite de pago</label><span class="v">10</span></div><div style="height:12px"></div>`, `<span class="btn txt">Cancelar</span><span class="btn txt">Guardar</span>`)}
  ${dlg("insc", "Inscribir alumno", `${tf("", "Nombre completo", "", 'data-in', "")}${tf("", "Año de nacimiento", "", 'data-ia', "")}${tf("", "Mamá, papá o tutor (opcional)", "", "", "")}${tf("", "Teléfono (opcional)", "", "", "")}<div class="t-ls mut">SE LE COBRA DESDE</div><div class="chips">${["nov 26", "dic 26", "ene 27"].map((m, i) => chip(m, i === 0)).join("")}</div>`, `<span class="btn txt">Cancelar</span><span class="btn txt">Guardar</span>`)}`, { nav: nav("admin", "Escuela") });

S.jugadores = () => screenA(`${top("Jugadores")}<div class="hr"></div>
  ${lst(`<div class="tf r28" data-bus>${ms("search")}<span class="v ph" data-bt>Buscar jugador…</span></div>
    ${[["DIEGO HERNÁNDEZ", "2012 · 14 años", [24, 18, 9, 3, 1, 1, 4]], ["DANIELA REYES", "2010 · 16 años", [19, 22, 4, 2, 1, 1, 6]], ["LUIS RAMÍREZ", "1995 · 31 años", [41, 30, 21, 5, 2, 0, 3]], ["ÓSCAR PÉREZ", "1988 · 38 años", [15, 6, 11, 2, 0, 0, 1]]].map(([n, d, s]) => `<div class="card el" data-j="${n}"><div class="in" style="display:flex;flex-direction:column;gap:12px;padding:16px"><div><b class="t-tm team">${n}</b><div class="t-bs">${d}</div></div><div class="stats7">${["PJ", "Goles", "Faltas", "Torneos", "Campeón", "Goleador", "MVP"].map((l, i) => `<div><b>${s[i]}</b><small>${l.toUpperCase()}</small></div>`).join("")}</div></div></div>`).join("")}`)}
  ${fab("add", "Nuevo")}
  ${scrim}
  ${dlg("nj", "Nuevo jugador", `${tf("", "Nombre completo", "", 'data-njn', "")}<div class="tf nl sup" data-sup="Solo el año: no guardamos la fecha completa." data-nja style="background:var(--c1)"><label style="background:var(--c1)">Año de nacimiento</label><span class="v" data-njav></span></div><div style="height:12px"></div>`, `<span class="btn txt">Cancelar</span><span class="btn txt" data-njok>Crear y agregar</span>`, "person_add")}`, { nav: nav("admin", "Jugadores") });

S.cuenta = (rol = "admin") => {
  const yo = { admin: ["Antonio", "Administrador"], arbitro: ["Jorge Méndez", "Árbitro"], cajero: ["Carla López", "Cajero"] }[rol];
  return screenA(`${top("Cuenta", rol === "admin" ? "Tu perfil y los usuarios de la app" : "Tu perfil y tu contraseña", [])}
  ${lst(`${scard("Mi perfil", `<div class="row" style="gap:14px"><span class="avatar" style="width:52px;height:52px;font-size:20px;background:var(--inv);color:var(--oninv)">${yo[0][0]}</span><div class="grow"><b class="t-tm" data-yn>${yo[0]}</b><div class="t-bs">${yo[0].split(" ")[0].toLowerCase()}@lacantera.mx</div></div>${pill(yo[1], "p-sec")}<span class="ib" data-edn>${ms("edit")}</span></div>`)}
    ${scard("Seguridad", `<span class="btn out full" data-cpw>${ms("key")}Cambiar contraseña</span><span class="btn txt" style="align-self:center">¿Olvidaste tu contraseña? Envíame un correo</span><span class="btn ton full">${ms("logout")}Cerrar sesión</span>`)}
    ${rol === "admin" ? `${scard("Bitácora", `<div class="t-bs">Quién canceló, ajustó o autorizó algo, y cuándo.</div><span class="btn ton full" data-vb>Ver bitácora</span>`)}
    <div class="row"><span class="t-ls mut grow">USUARIOS · <span data-nu>3</span></span><span class="btn ton" style="height:36px" data-nus>${ms("person_add")}Nuevo usuario</span></div>
    <div data-us style="display:flex;flex-direction:column;gap:8px">${[["Jorge Méndez", "Árbitro", "p-sec"], ["Carla López", "Cajero", "p-sec"], ["Ana Torres", "Administrador", "p-pri"]].map(([n, r, c], i) => `<div class="card" data-u="${i}"><div class="in row"><span class="avatar">${n[0]}</span><div class="grow"><b class="t-ts">${n}</b><div class="t-bs">${n.split(" ")[0].toLowerCase()}@lacantera.mx</div></div><span data-ur>${pill(r, c)}</span></div></div>`).join("")}</div>` : ""}`, "g16")}
  ${scrim}
  ${dlg("pw", "Cambiar contraseña", `${["Contraseña actual", "Contraseña nueva (mínimo 8)", "Repite la contraseña nueva"].map((l, i) => `<div class="tf nl" data-pw="${i}" style="background:var(--c1)"><label style="background:var(--c1)">${l}</label><span class="v"></span>${i === 0 ? ms("visibility") : ""}</div>`).join("")}`, `<span class="btn txt">Cancelar</span><span class="btn" data-pwok>Cambiar</span>`)}
  ${rol === "admin" ? `${dlg("nu", "Nuevo usuario", `${tf("", "Nombre", "", 'data-nun', "")}${tf("", "Correo", "", 'data-nue', "")}<div class="tf nl" style="background:var(--c1)"><label style="background:var(--c1)">Contraseña (mínimo 8)</label><span class="v"></span>${ms("visibility")}</div>${seg(["Admin", "Árbitro", "Cajero"], 2, "sm")}<div class="t-bs" data-rold>Solo la caja de la tienda: cobrar ventas. No ve torneos, inventario ni estadísticas.</div>`, `<span class="btn txt">Cancelar</span><span class="btn" data-nuok>Crear</span>`)}
  ${dlg("eu", "Jorge Méndez", `${tf("", "Nombre", "Jorge Méndez", "", "")}${seg(["Admin", "Árbitro", "Cajero"], 1, "sm")}<div class="row"><div class="grow"><div class="t-ts">Cuenta activa</div><div class="t-bs" data-act>Puede entrar a la app</div></div><span class="sw on" data-asw></span></div><span class="btn txt" style="align-self:flex-start;padding:0">${ms("mail")}Enviarle correo para cambiar contraseña</span>`, `<span class="btn txt">Cancelar</span><span class="btn" data-euok>Guardar</span>`)}
  <div data-bit class="sheet" style="top:0;max-height:none;border-radius:0;background:var(--bg)"><div class="top back"><span class="ib" style="color:var(--on)">${ms("arrow_back")}</span><div class="t"><b>Bitácora</b></div></div>
    <div class="chips" style="padding:0 16px 8px">${["Todo", "Venta cancelada", "Cobro cancelado", "Usuario modificado"].map((c, i) => chip(c, i === 0, `data-bf="${i}"`)).join("")}</div>
    <div style="display:flex;flex-direction:column;gap:8px;padding:8px 16px">${[["Usuario modificado", "Jorge Méndez quedó desactivado", "Antonio", "sáb 7 nov · 22:14"], ["Venta cancelada", "$97.00 · Motivo: cobro duplicado", "Antonio", "sáb 7 nov · 20:02"], ["Jugador autorizado fuera de regla", "ÓSCAR PÉREZ en SAN JUDAS", "Antonio", "sáb 7 nov · 18:25"], ["Cobro cancelado", "LEONES · Arbitraje $250.00", "Ana Torres", "vie 6 nov · 19:40"]].map(([a, d, p, f], i) => `<div class="card el" data-be="${i}"><div class="in" style="display:flex;flex-direction:column;gap:2px"><div class="row"><b class="t-ts grow">${a}</b><span class="t-bs">${f}</span></div><span class="t-bm">${d}</span><span class="t-bs">Por ${p}</span></div></div>`).join("")}</div></div>` : ""}
  ${snack("Contraseña cambiada")}`, { nav: rol === "admin" ? nav("admin", "Cuenta") : nav(rol, "Cuenta") });
};

S.sinAcceso = () => screenA(`<div class="load" style="padding:32px;text-align:center"><span style="color:var(--out)"><span class="ms" style="font-size:56px">lock_person</span></span><div class="t-hs">SIN ACCESO</div><div class="t-bm mut">Tu cuenta está desactivada. Pide a un administrador que la active.</div><span class="btn">Reintentar</span><span class="btn out">Cerrar sesión</span></div>`, { nonav: true });

/* ================= Pantallas web ================= */
const urlbar = (u) => `<div class="url">${ms("home", 1)}<div class="u">${ms("lock")}<span class="ell">${u}</span></div>${ms("more_vert")}</div>`;
const wheader = `<div class="wh"><img src="${LOGO}" alt=""><b>Cantera <span>Indoor</span></b><span class="ms o" style="font-size:20px">dark_mode</span></div>`;
const wnav = (sel) => `<div class="wnav">${[["Partidos", "calendar_today"], ["Torneos", "emoji_events"], ["Jugadores", "groups"]].map(([t, i], k) => `<span class="${k === sel ? "sel" : ""}" data-wn="${k}">${ms(i, k !== sel)}${t}</span>`).join("")}</div>`;
const screenW = (inner, u = "cantera-indoor.web.app") => `<div class="web">${sb()}${urlbar(u)}<div class="body">${inner}</div><i class="tap"></i></div>`;
const wmatch = (h, k, a, b, sa, sb2, st) => `<div class="wcard wmatch" style="--c:${TOR[k].c}" data-wm="${h}"><div class="tm">${ms("schedule", 1)}${h}<span class="tg">${TOR[k].n}</span></div><div class="wteam"><i>${a.slice(0, 2)}</i><b>${a}</b>${sa != null ? `<span class="sc">${sa}</span>` : ""}</div><div class="wteam"><i>${b.slice(0, 2)}</i><b>${b}</b>${sb2 != null ? `<span class="sc">${sb2}</span>` : ""}</div><div class="wst${st === "En vivo" ? " wlive" : ""}"><span>${st}</span>${ms("chevron_right")}</div></div>`;
S.webPartidos = () => screenW(`${wheader}<div class="wbanner" data-wb hidden>EN VIVO · REAL CANTERA 1 – 0 SAN JUDAS</div><div class="wseg">${["Rápido", "6vs6 (SOCCA)", "7 vs 7"].map((t, i) => `<span class="${i === 0 ? "sel" : ""}" data-wc="${i}">${t}</span>`).join("")}</div>
  <div class="wlst"><div class="wv" data-wv>
    <div class="wmi" data-mieq>${ms("star", 1)}<span class="grow" data-mit>Elige tu equipo para ver primero su próximo partido y su lugar en la tabla</span>${ms("chevron_right")}</div>
    <div><h3 class="wh1">Partidos de la semana</h3></div><p class="wsub">Toca un partido para ver goles, plantillas y la tabla del torneo.</p>
    <div class="row" style="gap:10px"><span class="wbt" style="background:#fff;color:#333;width:32px;height:32px">${ms("chevron_left")}</span><b style="font-size:14px" class="grow" >2 – 7 nov</b></div>
    <div class="wsearch">${ms("search")}Buscar equipo o torneo</div>
    <div class="wdays">${["LUN", "MAR", "MIÉ", "JUE", "VIE", "HOY"].map((d, i) => `<div class="wday${i === 5 ? " sel" : ""}" data-wd="${i}"><small>${d}</small><b>${i + 2}</b><em>${[8, 6, 6, 6, 8, 13][i]} partidos</em></div>`).join("")}</div>
    ${wmatch("16:40", "inf", "PUMAS FC", "LEONES", 2, 3, "Final")}
    ${wmatch("18:20", "var", "REAL CANTERA", "SAN JUDAS", null, null, "Programado")}
    ${wmatch("19:10", "inf", "TIGRES", "HALCONES", null, null, "Programado")}
  </div></div>${wnav(0)}
  <div class="scrim" data-scrim></div>
  <div class="wsheet" data-ws style="--c:${TOR.inf.c}"><div class="wsh-h"><div class="row"><span style="font-size:12.5px;font-weight:600;flex:1">Liga Infantil 2026 · Sábado 16:40</span><span class="wbt">${ms("share")}</span><span class="wbt">${ms("close")}</span></div>
    <div class="vs"><div><b>PUMAS FC</b><small>3° en la tabla</small></div><span class="sc">2–3</span><div><b>LEONES</b><small>4° en la tabla</small></div></div></div>
    <div class="wtabs">${["Resumen", "Plantillas", "Tabla", "Historial"].map((t, i) => `<span class="${i === 0 ? "sel" : ""}" data-wt="${i}">${t}</span>`).join("")}</div>
    <div style="padding:14px 16px;display:flex;flex-direction:column;gap:12px">
      <div data-wtv="0" style="display:flex;flex-direction:column;gap:10px"><div class="wsec">Goles</div>${[["P. SOTO", "PUMAS FC", 2], ["J. VEGA", "LEONES", 2], ["R. GIL", "LEONES", 1]].map(([n, e, g]) => `<div class="wcard" style="padding:12px 14px;display:flex;align-items:center;gap:10px"><div class="grow"><b style="font-size:14px">${n}</b><div style="font-size:12px;color:#777">${e}</div></div><b style="font-family:'Barlow Condensed';font-size:22px">${ms("sports_soccer")} ${g}</b></div>`).join("")}<div class="wcard" style="padding:12px 14px;display:flex;align-items:center;gap:10px;background:#fef3c7"><span style="color:#d97706">${ms("star")}</span><b class="grow" style="font-size:14px">MVP · J. VEGA</b></div><span class="btn" style="background:#121212;border-radius:12px;font-family:Inter">${ms("download")}Descargar imagen del resultado</span></div>
      <div data-wtv="2" hidden><div class="wcard"><table class="wtable"><tr><th>#</th><th>EQUIPO</th><th>PJ</th><th>PTS</th></tr>${[["TIGRES", 8, 19], ["HALCONES", 8, 16], ["PUMAS FC", 8, 12], ["LEONES", 8, 12]].map(([e, p, t], i) => `<tr class="${i < 2 ? "tp" : ""}"><td>${i + 1}</td><td>${e}</td><td>${p}</td><td>${t}</td></tr>`).join("")}</table></div></div>
    </div></div>
  <div class="wsheet" data-wmi style="top:220px;padding:18px 16px;gap:10px;background:#fff"><b style="font-family:'Barlow Condensed';font-weight:900;font-style:italic;font-size:24px;text-transform:uppercase">Elige tu equipo</b>${["TIGRES", "HALCONES", "PUMAS FC", "LEONES"].map((e, i) => `<div class="wcard" style="padding:12px 14px;display:flex;align-items:center;gap:10px;border:1px solid #eee" data-wme="${i}"><b class="grow" style="font-family:'Barlow Condensed';font-weight:900;font-style:italic;font-size:18px">${e}</b><span style="font-size:12px;color:#777">Liga Infantil 2026</span></div>`).join("")}</div>`);

S.webTorneos = () => screenW(`${wheader}<div class="wseg">${["Rápido", "6vs6 (SOCCA)", "7 vs 7"].map((t, i) => `<span class="${i === 0 ? "sel" : ""}">${t}</span>`).join("")}</div>
  <div class="wlst"><div class="wv" data-wv>
    <h3 class="wh1">Torneos</h3><p class="wsub">Tabla de posiciones, goleadores, liguilla y resultados.</p>
    <div class="row" style="gap:8px;overflow:hidden">${["inf", "var", "vet"].map((k, i) => `<span class="wtchip${i === 0 ? " sel" : ""}" style="--c:${TOR[k].c}" data-wtc="${i}">${TOR[k].n}</span>`).join("")}</div>
    <div class="whero" style="--c:${TOR.inf.c}" data-hero><span class="pl" data-hpl>TEMPORADA REGULAR</span><h4 data-hn>Liga Infantil 2026</h4><div class="st"><div><b data-he>8</b><small>EQUIPOS</small></div><div><b data-hj>24</b><small>JUGADOS</small></div><div><b data-hg>86</b><small>GOLES</small></div></div></div>
    <div class="wsec">Tabla de posiciones</div>
    <div class="wcard"><table class="wtable"><tr><th>#</th><th>EQUIPO</th><th>PJ</th><th>DG</th><th>PTS</th></tr>${[["TIGRES", 8, "+14", 19], ["HALCONES", 8, "+9", 16], ["PUMAS FC", 8, "+2", 12], ["LEONES", 8, "0", 12], ["ÁGUILAS", 8, "−6", 7]].map(([e, p, d, t], i) => `<tr class="${i < 2 ? "tp" : ""}"><td>${i + 1}</td><td>${e}</td><td>${p}</td><td>${d}</td><td>${t}</td></tr>`).join("")}</table></div>
    <div class="wsec">Goleadores</div>
    ${[["DIEGO HERNÁNDEZ", "Tigres", 12], ["PABLO SOTO", "Pumas FC", 9]].map(([n, e, g], i) => `<div class="wcard" style="padding:12px 14px;display:flex;align-items:center;gap:12px"><span style="width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-weight:800;font-size:12px;background:${i ? "#f1f1f1" : "#fef3c7"};color:${i ? "#555" : "#d97706"}">${i + 1}</span><div class="grow"><b style="font-size:14px">${n}</b><div style="font-size:12px;color:#777">${e}</div></div><b style="font-family:'Barlow Condensed';font-size:24px">${g}</b></div>`).join("")}
    <div class="wsec">Últimos resultados</div>
    ${wmatch("16:40", "inf", "PUMAS FC", "LEONES", 2, 3, "Final")}
  </div></div>${wnav(1)}`, "cantera-indoor.web.app/?s=torneos");

S.webJugadores = () => screenW(`${wheader}
  <div class="wlst"><div class="wv" data-wv>
    <h3 class="wh1">Jugadores</h3><p class="wsub">Busca a cualquier jugador y abre su ficha.</p>
    <div class="wsearch" data-wbus>${ms("search")}<span data-wbt>Buscar jugador</span></div>
    <div class="wsec" data-lid>Líderes</div>
    <div class="row" style="gap:8px" data-lids>${[["Goles", "L. RAMÍREZ", 30], ["MVP", "D. REYES", 6], ["Partidos", "L. RAMÍREZ", 41]].map(([a, b, c]) => `<div class="wcard grow" style="padding:10px 12px"><div style="font-size:10px;font-weight:700;letter-spacing:.08em;color:#888">${a.toUpperCase()}</div><b style="font-family:'Barlow Condensed';font-weight:900;font-size:24px">${c}</b><div style="font-size:11.5px;font-weight:600" class="ell">${b}</div></div>`).join("")}</div>
    <div class="wsec" data-azar>Al azar · 4 de 418</div>
    ${[["LR", "LUIS RAMÍREZ", "31 años · Real Cantera", [41, 30, 5], "3× MVP"], ["DR", "DANIELA REYES", "16 años · Águilas", [19, 22, 2], "6× MVP"], ["DH", "DIEGO HERNÁNDEZ", "14 años · Tigres", [24, 18, 3], ""]].map(([i, n, d, s, m]) => `<div class="wcard wjug" data-wj="${n}"><div class="row" style="gap:12px"><span class="av">${i}</span><div><div class="nm">${n}</div><div style="font-size:12.5px;color:#777">${d}</div></div></div><div class="tiles">${["Partidos", "Goles", "Torneos"].map((l, k) => `<div><b>${s[k]}</b><small>${l.toUpperCase()}</small></div>`).join("")}</div>${m ? `<span class="wmvp">★ ${m}</span>` : ""}</div>`).join("")}
  </div></div>${wnav(2)}
  <div class="wsheet" data-wf style="top:60px;background:#f6f5f4"><div style="padding:16px;display:flex;flex-direction:column;gap:12px"><div class="row"><span style="font-size:12px;color:#777" class="grow">cantera-indoor.web.app/jugador/luis-ramirez</span><span class="wbt" style="background:#fff;color:#333">${ms("share")}</span><span class="wbt" style="background:#fff;color:#333">${ms("close")}</span></div>
    <div class="row" style="gap:12px"><span class="av" style="width:52px;height:52px;border-radius:14px;background:#fdecec;color:#d22a2d;display:grid;place-items:center;font-weight:800">LR</span><div><div style="font-family:'Barlow Condensed';font-weight:900;font-style:italic;font-size:28px;line-height:1">LUIS RAMÍREZ</div><div style="font-size:13px;color:#777">31 años · Real Cantera</div></div></div>
    <div class="wcard wjug"><div class="tiles">${[["41", "PARTIDOS"], ["30", "GOLES"], ["21", "FALTAS"], ["5", "TORNEOS"], ["2", "TÍTULOS"], ["3", "MVP"]].map(([a, b]) => `<div><b>${a}</b><small>${b}</small></div>`).join("")}</div></div>
    <div class="wsec">Torneos jugados</div>${[["Libre Varonil 2026", "Real Cantera · 🏆 Campeón"], ["Libre Varonil 2025", "Real Cantera"]].map(([a, b]) => `<div class="wcard" style="padding:12px 14px"><b style="font-size:14px">${a}</b><div style="font-size:12px;color:#777">${b}</div></div>`).join("")}
  </div></div>`, "cantera-indoor.web.app/?s=jugadores");

S.tv = () => `<div class="tv"><div class="tvh"><img src="${LOGO}" alt=""><b>CANTERA <span>INDOOR</span></b><span class="cp">FÚTBOL RÁPIDO</span><span class="clk">18:24</span></div>
  <div class="tvwait" data-tvw><div><h1>Bienvenidos a <span>Cantera Indoor</span></h1><p>El marcador aparecerá aquí automáticamente cuando empiece el siguiente partido.</p></div>
    <div style="display:flex;flex-direction:column;gap:18px"><div class="tvbox"><h3>Próximos partidos · Sábado</h3>${[["18:20", "REAL CANTERA", "SAN JUDAS", "Libre Varonil"], ["19:10", "TIGRES", "HALCONES", "Liga Infantil 2026"]].map(([h, a, b, t]) => `<div style="display:grid;grid-template-columns:90px 1fr;gap:12px;padding:12px 0;border-top:1px solid rgba(255,255,255,.06)"><b style="font-family:'Barlow Condensed';font-size:32px;color:#f87171">${h}</b><div><div style="font-family:'Barlow Condensed';font-weight:900;font-style:italic;font-size:28px">${a} <em style="font-style:normal;color:#737373;font-size:.7em">vs</em> ${b}</div><div style="font-size:13px;color:#737373;font-weight:700">${t}</div></div></div>`).join("")}</div>
    <div class="tvbox"><h3>Últimos resultados</h3><div class="tvrs"><span class="t">PUMAS FC</span><span class="s">2<span style="color:#737373;margin:0 6px">–</span>3</span><span class="t r">LEONES</span><span class="m">16:40 · Liga Infantil 2026 · ⭐ J. VEGA</span></div></div></div></div>
  <div class="tvlive" data-tvl><div class="tvl-top"><span class="tvpill">EN VIVO</span><span style="color:#a3a3a3;font-weight:700;letter-spacing:.1em;font-size:14px">LIBRE VARONIL · 18:20</span></div>
    <div class="board"><div class="bside l"><span class="crest">RC</span><div><div class="nm">REAL CANTERA</div><div class="fouls"><span>FALTAS</span>${[1, 1, 0, 0, 0].map(o => `<i class="${o ? "on" : ""}"></i>`).join("")}</div></div></div>
      <div class="bscore"><b data-tl>0</b><span class="x">–</span><b data-tvv>0</b></div>
      <div class="bside v"><span class="crest">SJ</span><div><div class="nm">SAN JUDAS</div><div class="fouls" data-fv><span>FALTAS</span>${[1, 1, 1, 0, 0].map(o => `<i class="${o ? "on" : ""}"></i>`).join("")}</div></div></div></div>
    <div class="rosters"><div class="roster l">${["D. HERNÁNDEZ", "L. RAMÍREZ", "E. CASTRO"].map((n, i) => `<div class="rp" data-rp="${i}">${n}${i === 0 ? `<span class="g">${ms("sports_soccer")}1</span>` : ""}</div>`).join("")}</div><div class="roster v">${["J. SOTO", "M. ÁVILA", "R. CRUZ"].map(n => `<div class="rp">${n}</div>`).join("")}</div></div></div>
  <div class="goaltv" data-gtv></div></div>`;

S.pos = () => `<div class="lap"><div class="chrome"><div class="lights"><i></i><i></i><i></i></div><div class="tabs"><span><img src="${LOGO}" alt="">Cantera POS</span></div><div class="bar">${ms("arrow_back")}${ms("refresh")}<div class="u">${ms("lock")}cantera-indoor.web.app/pos</div></div></div>
  <div class="posin" data-pin><div class="poslogin"><img src="${LOGO}" alt=""><h3>Punto de venta</h3><p>Estadísticas, ventas, cortes, gastos, catálogo e inventario. Entra con tu cuenta de administrador.</p><label>Correo</label><div class="in" data-pe></div><label>Contraseña</label><div class="in" data-pp></div><div class="go" data-pgo>Entrar</div><b style="text-align:center;color:#d22a2d;font-size:13px">Olvidé mi contraseña</b></div></div>
  <div class="posapp" data-papp><div class="poshd"><img src="${LOGO}" alt=""><b>Cantera <span>POS</span></b><div class="postabs">${[["Estadísticas", "bar_chart"], ["Ventas", "receipt_long"], ["Cortes", "calculate"], ["Gastos", "payments"], ["Catálogo", "sell"], ["Inventario", "inventory"]].map(([t, i], k) => `<span class="${k === 0 ? "sel" : ""}" data-pt="${k}">${ms(i)}${t}</span>`).join("")}</div><span style="margin-left:auto;font-size:13px;color:#555">antonio@lacantera.mx</span></div>
    <div style="flex:1;position:relative">
    <div class="posview up" data-pv="0"><h1>Estadísticas</h1><div class="poskpis">${KPIS.map(([l, v, d]) => `<div><small>${l}</small><b>${v}</b>${d ? `<em>▲ ${d}</em>` : `<em style="color:#888">del periodo</em>`}</div>`).join("")}</div>
      <div class="posgrid"><div class="pospanel"><h4>Ventas por día</h4><div class="posbars">${[38, 52, 44, 61, 70, 100, 82].map((h, i) => `<i data-h="${h}" class="${i === 5 ? "hi" : ""}"></i>`).join("")}</div></div><div class="pospanel"><h4>Formas de pago</h4>${[["Efectivo", 76], ["Tarjeta", 19], ["Transferencia", 5]].map(([a, w]) => `<div><div style="display:flex;justify-content:space-between;font-size:14px;font-weight:600"><span>${a}</span><span>${w}%</span></div><div style="height:9px;background:#f1efed;border-radius:5px;margin-top:6px"><div style="height:100%;width:${w}%;background:#d22a2d;border-radius:5px"></div></div></div>`).join("")}<h4 style="margin-top:8px">Por cajero</h4>${[["Carla López", "$12,410.00"], ["Jorge Méndez", "$6,230.00"]].map(([a, b]) => `<div style="display:flex;justify-content:space-between;font-size:14px"><span>${a}</span><b>${b}</b></div>`).join("")}</div></div></div>
    <div class="posview" data-pv="1"><h1>Ventas</h1><div class="postb"><table><tr><th>HORA</th><th>TICKET</th><th>CAJERO</th><th>FORMA DE PAGO</th><th>TOTAL</th></tr>${[["19:42", "7f3a91c2", "Carla López", "Efectivo", "$97.00"], ["19:10", "a2c4e801", "Carla López", "Tarjeta", "$55.00"], ["18:31", "93bd7710", "Carla López", "Efectivo", "$40.00"], ["17:55", "1e88f0a3", "Jorge Méndez", "Transferencia", "$120.00"]].map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div></div>
    <div class="posview" data-pv="5"><h1>Inventario</h1><div class="postb"><table><tr><th>PRODUCTO</th><th>CATEGORÍA</th><th>STOCK</th><th>MÍNIMO</th><th>VALOR A COSTO</th></tr>${PRODS.map(([n, p, s]) => `<tr><td><b>${n}</b></td><td>${p > 2500 ? "Bebidas" : "Botanas"}</td><td style="color:${s <= 5 ? "#d22a2d" : "inherit"};font-weight:700">${s}</td><td>6</td><td>${$(p * s / 200)}</td></tr>`).join("")}</table></div></div>
    </div></div></div>`;

/* ================= Marcos ================= */
const phone = (html, cap = "Android", icon = "android") => `<figure class="device"><div class="frame f-phone"><div class="fb">${html}</div></div><figcaption>${ms(icon)}${cap}</figcaption></figure>`;
const tvFrame = (html) => `<figure class="device"><div class="frame f-tv"><div class="fb">${html}</div></div><figcaption>${ms("tv")}Pantalla de la cancha · /tv</figcaption></figure>`;
const lapFrame = (html) => `<figure class="device"><div class="frame f-lap"><div class="fb">${html}</div></div><figcaption>${ms("computer")}Computadora · /pos</figcaption></figure>`;

/* ================= Diapositivas ================= */
const ROLE = { admin: ["shield_person", "Administrador"], arbitro: ["sports", "Árbitro"], cajero: ["point_of_sale", "Cajero"], todos: ["groups", "Todos"], web: ["public", "Web pública"], tv: ["tv", "Modo TV"], pos: ["computer", "POS web"] };
const eyebrow = (rol, txt) => `<div class="eyebrow">${rol ? `<span class="role${["web", "tv", "pos"].includes(rol) ? " rw" : ""}">${ms(ROLE[rol][0])}${ROLE[rol][1]}</span>` : ""}<span>${txt}</span></div>`;
const steps = (arr) => `<ol class="steps">${arr.map(s => `<li><span>${s}</span></li>`).join("")}</ol>`;
const SL = [];
const add = (o) => SL.push(o);
const dev = (o) => o.dev === "tv" ? tvFrame(o.screen) : o.dev === "pos" ? lapFrame(o.screen) : o.dev === "web" ? phone(o.screen, "Celular · navegador", "smartphone") : phone(o.screen);
const screenSlide = (o) => add({ rol: o.rol, cls: o.dev === "tv" || o.dev === "pos" ? "wide-dev" : "", play: o.play, group: o.group, html: `<div class="copy">${eyebrow(o.rol, o.eb)}<h2>${o.t}</h2><p class="lead">${o.lead}</p>${steps(o.steps)}</div><div class="stage">${dev(o)}</div>` });
const seccionHtml = (rol, n, title, lead) => `<div class="copy">${eyebrow(rol, n)}<h1>${title}</h1><p class="lead">${lead}</p></div><div class="section-n">${n.match(/\d+/)[0].padStart(2, "0").replace(/(\d)$/, "<em>$1</em>")}</div>`;
const sectionSlide = (rol, n, title, lead, group) => add({ rol, cls: "dark", group, sec: [title, lead], html: seccionHtml(rol, n, title, lead) });

/* ---- Portada, perfiles, diseño ---- */
add({ cls: "dark", play: "cover", vis: "todos", html: `<div class="copy"><div class="mark"><img src="${LOGO}" alt=""><span>La Cantera Indoor<br>App Android y web</span></div><h1>Todo el <em>club</em> en tu mano</h1><p class="lead">Recorrido completo por la app de administración y la web: cada pantalla, cada botón y cada perfil, con datos de ejemplo.</p></div><div class="stage">${phone(S.torneos())}</div>` });
add({ cls: "wide", play: "profiles", vis: "admin", html: `<div class="copy">${eyebrow(null, "Quién ve qué")}<h2>Cada quien entra a <em>lo suyo</em></h2></div>
  <div class="profiles">${[
    ["shield_person", "Administrador", "Todo: torneos, jornada, partidos, tienda, cobros, escuela, jugadores y usuarios. También el POS web.", ["Torneos", "Jornada", "Partidos", "Tienda", "Cobros", "Escuela", "Jugadores", "Cuenta"]],
    ["sports", "Árbitro", "Solo partidos: abrir el marcador, goles, faltas, tarjetas y refuerzos. Transmite a la TV.", ["Partidos", "Cuenta"]],
    ["point_of_sale", "Cajero", "La caja de la tienda, su turno y corte, y los cobros de cuotas y rentas.", ["Caja", "Cobros", "Cuenta"]],
    ["public", "Público", "Sin cuenta: partidos, resultados, tablas, goleadores, fichas de jugadores y la TV de la cancha.", ["Partidos", "Torneos", "Jugadores", "TV"]]]
    .map(([i, n, d, t], k) => `<div class="prof${k === 3 ? " webp" : ""}" style="--i:${k}"><span class="pi">${ms(i)}</span><h3>${n}</h3><p>${d}</p><div class="tags">${t.map(x => `<span>${ms(SECC[x] || "tv", 1)}${x}</span>`).join("")}</div></div>`).join("")}</div>` });
add({ cls: "wide", play: "toc", vis: "toc", html: `<div class="copy">${eyebrow(null, "Contenido")}<h2>Elige por <em>dónde</em> empezar</h2></div>
  <div class="toc">${[["Acceso", "Entrar y moverse", "acceso"], ["Administrador", "Torneos a usuarios", "admin"], ["Árbitro", "Marcador en la cancha", "arbitro"], ["Cajero", "Turno, caja y corte", "cajero"], ["Web pública", "Partidos, tablas, fichas", "web"], ["Modo TV", "Marcador en vivo", "tv"], ["POS web", "Tienda en la computadora", "pos"], ["Diseño", "Controles de la app", "diseno"]].map(([a, b, g]) => `<button data-go="${g}"><b>${a}</b><small>${b}</small></button>`).join("")}</div>` });

/* ---- Acceso ---- */
sectionSlide("todos", "Parte 1", "Acceso", "Una sola app para todos. Al entrar, el rol decide qué pestañas aparecen.", "acceso");
screenSlide({ rol: "todos", eb: "Iniciar sesión", t: "Entra con tu <em>correo</em>", screen: S.login(), play: "login",
  lead: "Las cuentas las da de alta un administrador. Si una cuenta está desactivada o sin rol, la app muestra “Sin acceso”.",
  steps: ["Escribe tu <b>correo</b>.", "Escribe tu <b>contraseña</b>; el ojo la muestra.", "Toca <b>Entrar</b>; si falla avisa “Credenciales incorrectas”.", "La app abre en la primera pestaña de tu rol."] });
screenSlide({ rol: "admin", eb: "Navegación", t: "Barra, cancha y <em>Más</em>", screen: S.torneos(), play: "navegacion",
  lead: "En el teléfono la barra de abajo muestra 4 secciones y “Más”. Torneos, Jornada y Partidos se filtran por la cancha elegida arriba.",
  steps: ["Cambia de cancha: <b>Rápido</b>, <b>6vs6 (SOCCA)</b> o <b>7 vs 7</b>.", "<b>Más</b> abre Cobros, Escuela, Jugadores y Cuenta.", "El ícono de cuenta muestra tu correo y <b>Cerrar sesión</b>.", "En tablet la barra se vuelve un riel lateral con todo."] });

/* ---- Administrador ---- */
sectionSlide("admin", "Parte 2", "Admin&shy;istrador", "Arma torneos, programa la semana, publica, lleva el dinero de la tienda, cuotas, rentas y escuelita, y administra usuarios.", "admin");
screenSlide({ rol: "admin", eb: "Torneos", t: "Torneos de <em>cada cancha</em>", screen: S.torneos(), play: "torneos",
  lead: "Cada tarjeta muestra estado, equipos, partidos jugados, cuántos tiene esta semana y el líder o la ronda de liguilla.",
  steps: ["Revisa el estado: <b>Activo</b>, <b>Liguilla</b> o <b>Inactivo</b>.", "<b>Mostrar inactivos</b> enseña los pausados.", "<b>Jornada →</b> abre la semana con ese torneo resaltado.", "<b>Nuevo torneo</b> o toca la tarjeta para editar."] });
screenSlide({ rol: "admin", eb: "Torneos · editor", t: "Nombre, estado y <em>horarios</em>", screen: S.editor(), play: "editor",
  lead: "El editor dice qué falta para dejar el torneo listo. La barra de guardar aparece en cuanto cambias algo.",
  steps: ["Cambia el <b>nombre</b>.", "Elige el <b>estado</b> con las tres tarjetas.", "Marca <b>horarios permitidos</b> con atajos o uno por uno.", "<b>Guardar</b> o <b>Descartar</b>; salir con cambios pregunta antes."] });
screenSlide({ rol: "admin", eb: "Torneos · equipos", t: "Equipos y <em>plantillas</em>", screen: S.equipos(), play: "equipos",
  lead: "Agrega equipos uno por uno o pega una lista. Cada equipo tiene su plantilla, ligada a la base de jugadores.",
  steps: ["Escribe el equipo y toca <b>+</b>.", "Ordénalos con las flechas; el menú ⋮ renombra o quita.", "<b>Editar plantilla</b>: busca o crea jugadores.", "Quien no cumple la regla solo entra si el admin lo autoriza."] });
screenSlide({ rol: "admin", eb: "Torneos · cobranza y liguilla", t: "Cuotas y <em>liguilla</em>", screen: S.cobranza(), play: "cobranza",
  lead: "Las cuotas alimentan la sección Cobros. La liguilla toma a los mejores de la tabla y avanza ronda por ronda.",
  steps: ["Pon <b>inscripción</b> y <b>arbitraje por partido</b>.", "<b>Poner límite</b> de fecha para refuerzos.", "<b>Iniciar</b> liguilla y elige cuántos clasifican.", "<b>Avanzar ronda</b> hasta coronar al campeón."] });
screenSlide({ rol: "admin", eb: "Jornada", t: "Programa <em>la semana</em>", screen: S.jornada(), play: "jornada",
  lead: "Arriba el avance de la semana y lo que falta; abajo los horarios del día. Nada se ve en la web hasta publicar.",
  steps: ["Filtra por torneo: se resaltan sus horarios libres.", "Cambia de día con la tira o deslizando.", "<b>Autogenerar</b> llena horarios libres.", "<b>Publicar</b>; avisa si algo choca con una renta."] });
screenSlide({ rol: "admin", eb: "Jornada · horario", t: "Asigna, mueve o <em>quita</em>", screen: S.slotEditor(), play: "slot",
  lead: "Toca un horario para elegir torneo, local y visitante. Los equipos que aún no juegan esta semana salen primero.",
  steps: ["Toca un horario <b>Libre</b>.", "Elige al <b>local</b> y al <b>visitante</b>.", "<b>Horario</b> mueve el partido a otro espacio.", "<b>Guardar</b>, <b>Guardar sin rival</b> o <b>Quitar</b>."] });
screenSlide({ rol: "admin", eb: "Partidos", t: "Los partidos <em>publicados</em>", screen: S.partidos("admin"), play: "partidos",
  lead: "Lo que ya está en la web, por día. El siguiente partido se destaca en rojo y los jugados quedan abajo.",
  steps: ["El aviso ámbar lleva a <b>publicar</b> cambios de Jornada.", "Elige el día en la tira.", "<b>Abrir marcador</b> en el partido que va a empezar.", "Sin rival: <b>Asignar rival en Jornada</b>."] });
screenSlide({ rol: "admin", eb: "Marcador", t: "Gol y falta con <em>un toque</em>", screen: S.marcador("admin"), play: "marcador",
  lead: "Siempre en modo oscuro, como la TV. Local en cian y visitante en magenta; toca su lado del marcador para cambiar de equipo.",
  steps: ["El switch marca quién <b>vino</b>.", "<b>+ GOL</b> y <b>+ FALTA</b> por jugador.", "Toca el nombre para tarjetas y correcciones.", "<b>Deshacer</b> arriba a la derecha."] });
screenSlide({ rol: "admin", eb: "Marcador · cierre", t: "TV, refuerzos y <em>final</em>", screen: S.marcador("admin"), play: "marcador2",
  lead: "Transmite a la pantalla de la cancha, agrega refuerzos y cierra el partido con el jugador del partido.",
  steps: ["<b>Pasar a TV</b> pone el marcador en vivo.", "<b>Agregar jugador</b>; fuera de regla el admin lo <b>autoriza</b>.", "<b>Finalizar</b> y elige al <b>MVP</b> (o sin MVP).", "Empate: define al ganador por shootouts o penales."] });
screenSlide({ rol: "admin", eb: "Tienda · estadísticas", t: "Ventas <em>de un vistazo</em>", screen: S.stats(), play: "stats",
  lead: "Por día, semana, mes o año, comparado con el periodo anterior. Incluye gastos y ganancia real.",
  steps: ["Elige <b>Día</b>, <b>Semana</b>, <b>Mes</b> o <b>Año</b> y muévete con las flechas.", "Toca una barra para ver ese día.", "El mapa de calor muestra horas fuertes y flojas.", "Más vendidos por piezas, dinero o ganancia."] });
screenSlide({ rol: "admin", eb: "Tienda · ventas y cortes", t: "Tickets y <em>cortes</em>", screen: S.ventas(), play: "ventas",
  lead: "Cada ticket con su detalle. Cancelar regresa los productos al stock y queda en la bitácora.",
  steps: ["Elige el día; toca un ticket para ver qué se vendió.", "<b>Cancelar venta</b> con motivo.", "<b>Cortes</b>: cada turno con lo que debía haber y lo contado.", "Cuadra, sobra o falta, por cajero."] });
screenSlide({ rol: "admin", eb: "Tienda · gastos y resultados", t: "Gastos y <em>utilidad</em>", screen: S.gastos(), play: "gastos",
  lead: "Gastos del mes por categoría, sueldos por persona y el estado de resultados con todos los ingresos del club.",
  steps: ["<b>Nuevo gasto</b>: categoría, monto, fecha y cómo se pagó.", "Sueldos: elige a la persona del <b>Personal</b>.", "Las salidas de caja aparecen aquí solas.", "<b>Resultados</b>: ingresos − costo − gastos."] });
screenSlide({ rol: "admin", eb: "Tienda · catálogo e inventario", t: "Productos y <em>stock</em>", screen: S.catalogo(), play: "catalogo",
  lead: "Da de alta productos con precio, costo y código de barras. El inventario avisa lo que está por acabarse.",
  steps: ["<b>Nuevo</b> producto con precio y costo.", "<b>Inventario</b>: valor a costo y <b>Solo stock bajo</b>.", "<b>+</b> entrada, <b>−</b> merma, ajuste por conteo.", "Últimos movimientos con quién y cuándo."] });
screenSlide({ rol: "admin", eb: "Cobros · equipos", t: "Cuotas <em>de los equipos</em>", screen: S.cobros("admin"), play: "cobros",
  lead: "Lo que debe cada equipo según inscripción y arbitrajes jugados. Al cobrar sale un recibo para mandar por WhatsApp.",
  steps: ["Elige el torneo; arriba el total <b>por cobrar</b>.", "Comparte la lista de adeudos.", "Abre un equipo y toca <b>Cobrar</b>.", "Concepto, monto, forma de pago y <b>Enviar recibo</b>."] });
screenSlide({ rol: "admin", eb: "Cobros · rentas e historial", t: "Rentas de <em>cancha</em>", screen: S.cobros("admin"), play: "rentas",
  lead: "Aparta la cancha por hora; la app muestra lo ocupado ese día y no deja guardar si choca.",
  steps: ["<b>Apartar renta</b>: cancha, fecha, hora y duración.", "Precio sugerido por hora (etiqueta de precio).", "Cobra anticipo o completo; llama al cliente.", "<b>Historial</b>: todo lo cobrado en el mes."] });
screenSlide({ rol: "admin", eb: "Escuela", t: "La <em>escuelita</em>", screen: S.escuela(), play: "escuela",
  lead: "Alumnos y pagos del mes: pendiente, vencido después del día límite o pagado.",
  steps: ["Revisa quién falta y comparte la lista.", "Abre al alumno: <b>Llamar</b> o <b>Registrar pago</b>.", "Recibo por WhatsApp; quitar pago si fue error.", "<b>Inscribir</b> y configura cuota y día límite."] });
screenSlide({ rol: "admin", eb: "Jugadores", t: "La base de <em>jugadores</em>", screen: S.jugadores(), play: "jugadores",
  lead: "Todos los jugadores con sus números de carrera. Es la misma base que usan las plantillas y la web.",
  steps: ["Busca mientras escribes.", "PJ, goles, faltas, torneos, títulos, goleador y MVP.", "<b>Nuevo</b>: nombre y año de nacimiento.", "Solo se guarda el año, no la fecha completa."] });
screenSlide({ rol: "admin", eb: "Cuenta", t: "Usuarios y <em>bitácora</em>", screen: S.cuenta("admin"), play: "cuenta",
  lead: "Tu perfil y contraseña, y la lista de usuarios para darlos de alta, cambiar su rol o desactivarlos.",
  steps: ["<b>Nuevo usuario</b> con su rol.", "Toca un usuario: rol, cuenta activa o correo para cambiar contraseña.", "<b>Bitácora</b>: quién canceló, ajustó o autorizó.", "Cambia tu nombre o contraseña."] });

/* ---- Árbitro ---- */
sectionSlide("arbitro", "Parte 3", "Árbitro", "Solo ve los partidos. Lleva el marcador en la cancha y lo transmite a la TV y a la web.", "arbitro");
screenSlide({ rol: "arbitro", eb: "Partidos", t: "Solo <em>sus partidos</em>", screen: S.partidos("arbitro"), play: "partidosArb",
  lead: "Abajo solo hay Partidos y Cuenta. No programa ni ve dinero: si falta rival, lo asigna un administrador.",
  steps: ["Elige el día y la cancha.", "El partido <b>Siguiente</b> va en rojo.", "<b>Abrir marcador</b>."] });
screenSlide({ rol: "arbitro", eb: "Marcador", t: "En la <em>cancha</em>", screen: S.marcador("arbitro"), play: "marcadorArb",
  lead: "Igual que el administrador, con una diferencia: un refuerzo fuera de regla no se puede agregar sin un administrador.",
  steps: ["Marca asistencia, goles y faltas.", "Tarjetas automáticas por faltas.", "Refuerzo fuera de regla: “Solo un administrador puede autorizarlo”.", "<b>Pasar a TV</b> y <b>Finalizar</b>."] });
screenSlide({ rol: "arbitro", eb: "Cuenta", t: "Su <em>cuenta</em>", screen: S.cuenta("arbitro"), play: "cuentaSimple",
  lead: "Nombre, contraseña y cerrar sesión.",
  steps: ["Cambia su nombre.", "<b>Cambiar contraseña</b> o pide el correo.", "<b>Cerrar sesión</b> al terminar."] });

/* ---- Cajero ---- */
sectionSlide("cajero", "Parte 4", "Cajero", "Cobra en la tienda y recibe cuotas y rentas. Abre turno con su fondo y lo cierra con el corte.", "cajero");
screenSlide({ rol: "cajero", eb: "Caja · turno", t: "Abre tu <em>turno</em>", screen: S.turno(), play: "turno",
  lead: "Sin turno abierto no se cobra. El fondo inicial es el efectivo con que empieza la caja.",
  steps: ["Cuenta el efectivo inicial.", "Escribe el <b>fondo</b>.", "<b>Abrir turno</b>."] });
screenSlide({ rol: "cajero", eb: "Caja · venta", t: "Cobra <em>en segundos</em>", screen: S.caja(), play: "caja",
  lead: "Abre en los 20 más vendidos. Toca productos o escanea el código; la app calcula el cambio. Sin internet, las ventas se suben solas.",
  steps: ["Busca, escanea o toca productos.", "<b>COBRAR</b>: efectivo, tarjeta o transferencia.", "Elige el billete con que pagó.", "Entrega el <b>cambio</b> y <b>Confirmar</b>."] });
screenSlide({ rol: "cajero", eb: "Caja · salida y corte", t: "Salidas y <em>corte</em>", screen: S.caja(), play: "corte",
  lead: "Lo que se paga con efectivo de la caja se registra como salida. Al final, el corte compara lo contado con lo esperado.",
  steps: ["<b>Salida</b>: monto, categoría y en qué se gastó.", "<b>Corte</b>: cuenta por billete o escribe el total.", "<b>Ver diferencia</b>: cuadra, sobra o falta.", "<b>Cerrar turno</b> con nota si no cuadra."] });
screenSlide({ rol: "cajero", eb: "Cobros", t: "Cuotas <em>y rentas</em>", screen: S.cobros("cajero"), play: "cobrosCaj",
  lead: "El mismo flujo que el administrador; lo cobrado entra al corte de su turno. No puede cancelar cobros.",
  steps: ["Abre el equipo que viene a pagar.", "<b>Cobrar</b> con concepto y forma de pago.", "<b>Enviar recibo</b>."] });
screenSlide({ rol: "cajero", eb: "Cuenta", t: "Su <em>cuenta</em>", screen: S.cuenta("cajero"), play: "cuentaSimple",
  lead: "Nombre, contraseña y cerrar sesión al entregar el turno.",
  steps: ["Cambia su nombre.", "<b>Cambiar contraseña</b>.", "<b>Cerrar sesión</b>."] });

/* ---- Web ---- */
sectionSlide("web", "Parte 5", "La web", "Para jugadores y familias, sin cuenta: partidos, resultados, tablas y fichas. Se instala como app y funciona sin internet.", "web");
screenSlide({ rol: "web", dev: "web", eb: "Partidos", t: "La semana <em>en vivo</em>", screen: S.webPartidos(), play: "webPartidos",
  lead: "Elige cancha y día. Cuando el árbitro transmite aparece el banner En vivo. “Mi equipo” se guarda en el teléfono, sin cuenta.",
  steps: ["Elige la cancha y el día.", "<b>Elige tu equipo</b> para verlo primero.", "Toca un partido: resumen, plantillas, tabla e historial.", "Comparte o descarga la imagen del resultado."] });
screenSlide({ rol: "web", dev: "web", eb: "Torneos", t: "Tablas y <em>goleadores</em>", screen: S.webTorneos(), play: "webTorneos",
  lead: "Cada torneo con su color: tabla de posiciones, goleadores, partidos de la semana, liguilla e historial.",
  steps: ["Elige el torneo.", "Tabla con PJ, diferencia de goles y puntos.", "Goleadores y últimos resultados.", "<b>Compartir</b> manda el enlace del torneo."] });
screenSlide({ rol: "web", dev: "web", eb: "Jugadores", t: "Fichas de <em>jugador</em>", screen: S.webJugadores(), play: "webJugadores",
  lead: "Busca a cualquiera y abre su ficha con torneos, títulos, MVP y todos sus partidos. Cada ficha tiene su propio enlace.",
  steps: ["Revisa los <b>líderes</b>.", "Busca por nombre.", "Abre la ficha y compártela."] });
screenSlide({ rol: "tv", group: "tv", dev: "tv", eb: "Pantalla de la cancha", t: "Marcador <em>en la TV</em>", screen: S.tv(), play: "tv",
  lead: "Abre /tv en la pantalla de la cancha. Espera con próximos partidos y resultados; cuando el árbitro transmite, cambia sola al marcador.",
  steps: ["Abre <b>/tv</b> y elige la cancha.", "Muestra próximos partidos y resultados.", "En vivo: marcador, faltas y plantillas.", "Suena en cada gol."] });
screenSlide({ rol: "pos", group: "pos", dev: "pos", eb: "Tienda en la computadora", t: "El <em>POS</em> web", screen: S.pos(), play: "pos",
  lead: "Lo mismo que la Tienda de la app, en pantalla grande. Solo entran administradores.",
  steps: ["Entra en <b>/admin</b> con tu cuenta.", "Estadísticas, ventas, cortes y gastos.", "Catálogo e inventario."] });

/* ---- Diseño y cierre ---- */
add({ cls: "wide", play: "kit", group: "diseno", vis: "admin", html: `<div class="copy">${eyebrow(null, "Sistema de diseño")}<h2>Los mismos controles <em>en toda la app</em></h2><p class="lead">Lo elegido va en negro; el rojo del escudo es solo para acciones. Así se lee igual Torneos que la Caja.</p></div>
  <div class="kit">
    <div class="cell"><span class="k">Control segmentado</span><div class="demo">${seg(["Rápido", "6vs6 (SOCCA)", "7 vs 7"], 0, "team")}</div><p>Cancha, periodo, forma de pago, duración y rol.</p></div>
    <div class="cell"><span class="k">Pestañas píldora</span><div class="demo"><div class="pills" style="padding:0">${[["Equipos", "groups"], ["Rentas", "event_available"], ["Historial", "history"]].map((o, i) => `<span class="ptab${i === 0 ? " sel" : ""}">${ms(o[1])}${o[0]}</span>`).join("")}</div></div><p>Secciones dentro de Tienda y Cobros.</p></div>
    <div class="cell"><span class="k">Chips de filtro</span><div class="demo"><div class="chips">${["Faltan", "Pagaron", "Todos"].map((c, i) => chip(c, i === 0)).join("")}</div></div><p>Filtran la lista sin salir de ella.</p></div>
    <div class="cell"><span class="k">Acción principal</span><div class="demo"><span class="fab">${ms("add")}Nuevo torneo</span></div><p>Botón flotante rojo, uno por pantalla.</p></div>
  </div>` });
add({ cls: "dark", play: "cover", vis: "todos", html: `<div class="copy"><div class="mark"><img src="${LOGO}" alt=""><span>La Cantera Indoor</span></div><h1>Misma liga, <em>cada uno</em> lo suyo</h1><p class="lead">App Android para administrar, árbitros y caja; web y TV para todos. Los permisos son los mismos en la app, la web y el servidor.</p></div><div class="stage">${phone(S.marcador("arbitro"))}</div>` });

/* ================= Rol ================= */
const NOMBRE_ROL = { admin: "Administrador", arbitro: "Árbitro", cajero: "Cajero" };
/** ¿La diapositiva [s] le toca a [rol]? (null = sin sesión) */
function ver(s, rol) {
  if (rol === "admin") return true;
  if (s.vis) return s.vis === "todos" || (s.vis === "toc" && !!rol);
  if (s.rol === "web" || s.rol === "tv") return true;
  if (s.rol === "todos") return !!rol;
  return !!rol && s.rol === rol;
}
/** Rol de la sesión abierta en este navegador (la del panel), o null. */
async function rolDeLaSesion() {
  try {
    const { escucharSesion } = await import("/js/admin/comun/firebase.js");
    return await new Promise((ok) => {
      const t = setTimeout(() => ok(null), 8000);
      let quitar = null;
      quitar = escucharSesion((r) => { clearTimeout(t); setTimeout(() => quitar && quitar()); ok(r?.perfil?.activo && NOMBRE_ROL[r.perfil.rol] ? r.perfil.rol : null); });
    });
  } catch (e) { return null; }
}

rolDeLaSesion().then((rol) => {
const visibles = SL.filter(s => ver(s, rol));
SL.length = 0; SL.push(...visibles);
// Índice: solo las partes que quedaron; si queda una sola, sobra
const grupos = new Set(SL.map(s => s.group).filter(Boolean));
const toc = SL.findIndex(s => s.play === "toc");
if (toc >= 0) {
  const tmp = document.createElement("div"); tmp.innerHTML = SL[toc].html;
  tmp.querySelectorAll("[data-go]").forEach(b => { if (!grupos.has(b.dataset.go)) b.remove(); });
  if (tmp.querySelectorAll("[data-go]").length < 2) SL.splice(toc, 1); else SL[toc].html = tmp.innerHTML;
}
// Las partes se numeran según lo que ve cada rol
let parte = 0;
SL.forEach(s => { if (s.sec) s.html = seccionHtml(s.rol, `Parte ${++parte}`, ...s.sec); });
const nota = document.querySelector(".topnote span");
if (nota) nota.textContent = rol ? `Datos de ejemplo · ${NOMBRE_ROL[rol]}` : "Datos de ejemplo · Web pública (entra al panel para ver tu parte)";

/* ================= Motor ================= */
const deck = document.getElementById("deck");
const dotsEl = document.getElementById("dots");
deck.innerHTML = SL.map((s, i) => `<section class="slide ${s.cls || ""}" data-i="${i}" aria-roledescription="diapositiva" aria-label="${i + 1} de ${SL.length}">${s.html}</section>`).join("");
dotsEl.innerHTML = SL.map((_, i) => `<button aria-label="Ir a la diapositiva ${i + 1}"></button>`).join("");
const els = [...deck.children];
const original = els.map(e => e.innerHTML);
let cur = -1, timers = [];

function fit(root = document) {
  const vw = innerWidth, vh = innerHeight, narrow = vw <= 900;
  root.querySelectorAll(".frame").forEach(f => {
    const fw = parseFloat(getComputedStyle(f).getPropertyValue("--fw")), fh = parseFloat(getComputedStyle(f).getPropertyValue("--fh"));
    const wide = f.classList.contains("f-tv") || f.classList.contains("f-lap");
    const availW = narrow ? vw - 40 : (wide ? vw * 0.62 : vw * 0.5) - 40;
    const availH = narrow ? (wide ? vh * 0.45 : vh * 0.66) : vh - 190;
    f.style.setProperty("--s", Math.max(0.2, Math.min(availW / fw, availH / fh, wide ? 1 : 1.1)).toFixed(3));
  });
}
const segTo = (seg, i) => {
  const spans = [...seg.querySelectorAll(":scope>span")], sp = spans[i]; if (!sp) return;
  const ind = seg.querySelector(".ind");
  ind.style.width = sp.offsetWidth + "px"; ind.style.transform = `translateX(${sp.offsetLeft - 3}px)`;
  spans.forEach((x, k) => x.classList.toggle("sel", k === i));
};
const initSegs = (r) => r.querySelectorAll("[data-seg]").forEach(s => { const i = [...s.querySelectorAll(":scope>span")].findIndex(x => x.classList.contains("sel")); if (i >= 0) segTo(s, i); else s.querySelector(".ind").style.width = "0"; });

function kit(r) {
  const q = (s) => [...r.querySelectorAll(s)];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const k = {
    q, at,
    tap(sel, i = 0) {
      const t = q(sel)[i]; if (!t) return;
      const scr = t.closest(".scr,.web,.tv,.lap"); if (!scr) return;
      let dot = scr.querySelector(":scope>.tap"); if (!dot) { dot = document.createElement("i"); dot.className = "tap"; scr.appendChild(dot); }
      const sr = scr.getBoundingClientRect(), tr = t.getBoundingClientRect(), z = sr.width / scr.offsetWidth || 1;
      dot.style.left = (tr.left - sr.left + tr.width / 2) / z + "px"; dot.style.top = (tr.top - sr.top + tr.height / 2) / z + "px";
      dot.classList.remove("go"); void dot.offsetWidth; dot.classList.add("go");
      t.classList.add("press"); setTimeout(() => t.classList.remove("press"), 170);
    },
    add: (sel, c) => q(sel).forEach(e => e.classList.add(c)),
    rm: (sel, c) => q(sel).forEach(e => e.classList.remove(c)),
    show: (sel) => q(sel).forEach(e => { e.hidden = false; }),
    hide: (sel) => q(sel).forEach(e => { e.hidden = true; }),
    txt: (sel, t) => q(sel).forEach(e => { e.textContent = t; }),
    html: (sel, h) => q(sel).forEach(e => { e.innerHTML = h; }),
    up: (sel) => { q(sel).forEach(e => e.classList.add("up")); const s = q("[data-scrim]")[0]; if (s && !sel.includes("menu") && !sel.includes("snack")) s.classList.add("up"); },
    down: (sel) => { q(sel).forEach(e => e.classList.remove("up")); if (!q(".sheet.up,.dlg.up,.wsheet.up").length) q("[data-scrim]").forEach(s => s.classList.remove("up")); },
    seg: (sel, i) => q(sel).forEach(s => segTo(s, i)),
    pick: (sel, i, c = "sel") => q(sel).forEach((e, n) => e.classList.toggle(c, n === i)),
    type(sel, text, t0, speed = 70) { for (let i = 1; i <= text.length; i++) at(t0 + i * speed, () => q(sel).forEach(e => { e.textContent = text.slice(0, i); })); return t0 + text.length * speed; },
    count(sel, to, t0, dur = 900, fmt = (n) => n) { const st = 16; for (let i = 1; i <= st; i++) at(t0 + i * dur / st, () => q(sel).forEach(e => { e.textContent = fmt(Math.round(to * i / st)); })); },
    step: (i) => q(".steps li").forEach((li, n) => li.classList.toggle("now", n === i)),
    anim(sel, c) { q(sel).forEach(e => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }); },
    scroll: (sel, px) => q(sel).forEach(e => { e.style.transform = `translateY(-${px}px)`; }),
    snack(t0, dur = 1800) { at(t0, () => k.add("[data-snack]", "up")); at(t0 + dur, () => k.rm("[data-snack]", "up")); },
    focus: (sel) => { q(".tf.foc").forEach(e => e.classList.remove("foc")); q(".caret").forEach(e => e.classList.remove("caret")); q(sel).forEach(e => { e.classList.add("foc", "fill"); const v = e.querySelector(".v"); v && v.classList.add("caret"); }); },
    blur: () => { q(".tf.foc").forEach(e => e.classList.remove("foc")); q(".caret").forEach(e => e.classList.remove("caret")); },
    end: (ms) => at(ms, () => restart(r)),
  };
  return k;
}
const money = (n) => "$" + n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rise = (k, sel, base = 100, gap = 90) => k.q(sel).forEach((e, i) => { e.style.animationDelay = base + i * gap + "ms"; e.classList.add("rise"); });

const PLAY = {
  cover(r) { const k = kit(r); rise(k, ".tcard", 300, 140); [1, 2, 0].forEach((v, i) => k.at(1600 + i * 1400, () => { k.tap(".cbar [data-seg] span", v); k.seg(".cbar [data-seg]", v); })); k.end(6600); },
  profiles(r) { kit(r).q(".prof").forEach((p, i) => { p.style.animationDelay = i * 110 + "ms"; p.classList.add("rise"); }); },
  toc(r) { const k = kit(r); k.q(".toc button").forEach((b, i) => { b.style.animationDelay = i * 60 + "ms"; b.classList.add("rise"); }); },
  kit(r) {
    const k = kit(r); let n = 0;
    const loop = () => { n++; k.seg("[data-seg]", n % 3); k.pick(".kit .ptab", n % 3); k.pick(".kit .chip", n % 3); k.anim(".kit .fab", "press"); k.at(1400, loop); };
    k.at(900, loop);
  },
  login(r) {
    const k = kit(r); k.step(0);
    k.at(500, () => { k.tap('[data-f="mail"]'); k.focus('[data-f="mail"]'); });
    let t = k.type('[data-f="mail"] .v', "antonio@lacantera.mx", 700, 55);
    k.at(t + 400, () => { k.step(1); k.tap('[data-f="pass"]'); k.focus('[data-f="pass"]'); });
    for (let i = 1; i <= 9; i++) k.at(t + 500 + i * 80, () => k.txt('[data-f="pass"] .v', "•".repeat(i)));
    t += 1500;
    k.at(t, () => { k.tap('[data-f="pass"] .ms', 1); k.txt('[data-f="pass"] .v', "cantera26"); k.html('[data-f="pass"] .ms:last-child', "visibility_off"); });
    k.at(t + 1000, () => { k.tap('[data-f="pass"] .ms', 1); k.txt('[data-f="pass"] .v', "•••••••••"); k.html('[data-f="pass"] .ms:last-child', "visibility"); });
    k.at(t + 1700, () => { k.step(2); k.blur(); k.tap("[data-go]"); k.hide("[data-gol]"); k.show("[data-sp]"); });
    k.at(t + 2600, () => { k.show("[data-gol]"); k.hide("[data-sp]"); k.show("[data-err]"); });
    k.at(t + 3600, () => { k.focus('[data-f="pass"]'); k.txt('[data-f="pass"] .v', ""); k.hide("[data-err]"); });
    for (let i = 1; i <= 10; i++) k.at(t + 3700 + i * 70, () => k.txt('[data-f="pass"] .v', "•".repeat(i)));
    k.at(t + 4700, () => { k.blur(); k.tap("[data-go]"); k.hide("[data-gol]"); k.show("[data-sp]"); });
    k.at(t + 5400, () => { k.step(3); k.show("[data-loading]"); });
    k.end(t + 7600);
  },
  navegacion(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap(".cbar [data-seg] span", 1); k.seg(".cbar [data-seg]", 1); });
    k.at(1700, () => { k.tap(".cbar [data-seg] span", 2); k.seg(".cbar [data-seg]", 2); });
    k.at(2700, () => { k.tap(".cbar [data-seg] span", 0); k.seg(".cbar [data-seg]", 0); });
    k.at(3600, () => { k.step(1); k.tap('[data-nav="Más"]'); k.up('[data-sheet="mas"]'); });
    k.at(5200, () => { k.down('[data-sheet="mas"]'); });
    k.at(5900, () => { k.step(2); k.tap('[data-ic="account_circle"]'); k.up('[data-menu="cuenta"]'); });
    k.at(7600, () => { k.down('[data-menu="cuenta"]'); k.step(3); });
    k.end(9000);
  },
  torneos(r) {
    const k = kit(r); k.step(0); rise(k, ".tcard", 150, 110);
    k.at(1600, () => { k.step(1); k.tap("[data-inact]"); k.add("[data-inact]", "sel"); k.show("[data-t='3']"); k.anim("[data-t='3']", "pop"); });
    k.at(3000, () => { k.tap("[data-inact]"); k.rm("[data-inact]", "sel"); k.hide("[data-t='3']"); });
    k.at(4000, () => { k.step(2); k.tap("[data-jbtn]", 0); });
    k.at(4300, () => { k.rm('[data-nav]', "sel"); k.add('[data-nav="Jornada"]', "sel"); });
    k.at(5200, () => { k.rm('[data-nav]', "sel"); k.add('[data-nav="Torneos"]', "sel"); });
    k.at(5900, () => { k.step(3); k.tap("[data-fab]"); });
    k.end(7600);
  },
  editor(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap("[data-name]"); k.focus("[data-name]"); k.txt("[data-nv]", ""); });
    const t = k.type("[data-nv]", "Liga Infantil Otoño 2026", 900, 55);
    k.at(t, () => k.add("[data-save]", "up"));
    k.at(t + 200, () => { k.q("[data-save]").forEach(e => e.style.transform = "none"); });
    k.at(t + 700, () => { k.blur(); k.step(1); k.scroll(".lv", 250); });
    k.at(t + 1600, () => { k.tap('[data-est="2"]'); k.pick("[data-est]", 2); });
    k.at(t + 2500, () => { k.tap('[data-est="0"]'); k.pick("[data-est]", 0); });
    k.at(t + 3300, () => { k.step(2); k.scroll(".lv", 470); });
    k.at(t + 4300, () => { k.tap('[data-atajo="3"]'); k.add('[data-atajo="3"]', "sel"); [4, 5, 6, 7, 8, 9].forEach(i => k.add(`[data-hora="${i}"]`, "sel")); k.txt("[data-nh]", "18"); });
    k.at(t + 5300, () => { k.tap('[data-hora="9"]'); k.rm('[data-hora="9"]', "sel"); k.rm('[data-atajo="3"]', "sel"); k.txt("[data-nh]", "17"); });
    k.at(t + 6300, () => { k.step(3); k.tap("[data-guardar]"); });
    k.at(t + 6600, () => { k.q("[data-save]").forEach(e => e.style.transform = "translateY(110%)"); });
    k.snack(t + 6800);
    k.end(t + 9200);
  },
  equipos(r) {
    const k = kit(r); k.step(0);
    k.at(600, () => { k.tap("[data-neq]"); k.focus("[data-neq]"); });
    const t = k.type("[data-neq] .v", "ÁGUILAS", 800, 90);
    k.at(t + 400, () => { k.tap("[data-neq] + .btn"); k.blur(); k.txt("[data-neq] .v", ""); k.rm("[data-neq]", "fill"); k.q("[data-eqs]").forEach(e => e.insertAdjacentHTML("beforeend", eqFila(5, "ÁGUILAS", 4))); k.anim("[data-eq='4']", "pop"); k.txt("[data-neqc]", "5"); });
    k.at(t + 1500, () => { k.step(1); k.tap("[data-more]", 0); k.up('[data-menu="eq"]'); });
    k.at(t + 2600, () => { k.step(2); k.tap('[data-menu="eq"] .mi', 0); k.down('[data-menu="eq"]'); k.up('[data-sheet="plantilla"]'); });
    k.at(t + 3600, () => { k.tap("[data-bj]"); k.add("[data-bj]", "foc"); k.rm("[data-bjt]", "ph"); k.txt("[data-bjt]", ""); k.add("[data-bjt]", "caret"); });
    const t2 = k.type("[data-bjt]", "RAM", t + 3800, 150);
    k.at(t2 + 200, () => k.show("[data-res]"));
    k.at(t2 + 1300, () => { k.step(3); k.tap("[data-res] .li", 0); k.hide("[data-res]"); k.txt("[data-bjt]", ""); k.q("[data-pl]").forEach(e => e.insertAdjacentHTML("beforeend", plFila(4, "ÍKER RAMÍREZ"))); k.txt("[data-njug]", "4 jugadores"); });
    k.at(t2 + 2800, () => { k.tap('[data-sheet="plantilla"] .btn.big'); k.down('[data-sheet="plantilla"]'); });
    k.end(t2 + 4200);
  },
  cobranza(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap("[data-insc]"); k.focus("[data-insc]"); k.txt("[data-iv]", ""); });
    const t = k.type("[data-iv]", "1,350", 900, 120);
    k.at(t + 500, () => { k.blur(); k.step(1); k.tap("[data-plim]"); k.up('[data-dlg="fecha"]'); });
    k.at(t + 1800, () => { k.tap("[data-eleg]"); k.down('[data-dlg="fecha"]'); k.txt("[data-lim]", "Hasta el sábado 28 de noviembre"); k.txt("[data-plim]", "Cambiar"); });
    k.at(t + 2800, () => { k.step(2); k.tap("[data-ini]"); k.up('[data-dlg="liga"]'); });
    k.at(t + 3800, () => { k.tap("[data-mas4]"); k.txt("[data-cant]", "6"); k.anim("[data-cant]", "bump"); k.txt("[data-clas]", "1. TIGRES · 2. HALCONES · 3. PUMAS FC · 4. LEONES · 5. ÁGUILAS · 6. COBRAS"); });
    k.at(t + 4800, () => { k.tap("[data-com]"); k.down('[data-dlg="liga"]'); k.show("[data-bk]"); k.anim("[data-bk]", "pop"); k.html("[data-lgst]", pill("Liguilla", "p-amb")); k.txt("[data-lgtx]", "Cuartos de final · 3 partidos"); k.rm("[data-av]", "dis"); k.add("[data-ini]", "dis"); });
    k.at(t + 6000, () => { k.step(3); k.tap("[data-av]"); });
    k.at(t + 6400, () => { k.html("[data-bk]", `<div class="bk" style="grid-column:1/-1;align-items:center;background:var(--terc)"><span class="t-ls" style="color:var(--onterc)">FINAL</span><span class="w">TIGRES vs HALCONES</span></div>`); k.txt("[data-lgtx]", "Final · el ganador queda como campeón"); });
    k.end(t + 8200);
  },
  jornada(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap('[data-tf="1"]'); k.pick("[data-tf]", 1); k.q("[data-slot]").forEach(s => { const isInf = s.style.getPropertyValue("--c") === TOR.inf.c || s.querySelector(`i[style*="${TOR.inf.c}"]`); s.style.opacity = isInf ? 1 : .4; }); k.html('[data-slot="16:40"] .lb', `<span style="color:${TOR.inf.c}">Libre para Liga Infantil 2026</span>`); });
    k.at(2200, () => { k.tap('[data-tf="0"]'); k.pick("[data-tf]", 0); k.q("[data-slot]").forEach(s => s.style.opacity = 1); k.html('[data-slot="16:40"] .lb', "Libre"); });
    k.at(3000, () => { k.step(1); k.tap('[data-day="1"]'); k.pick("[data-day]", 1); k.anim(".lv", "rise"); });
    k.at(4000, () => { k.tap('[data-day="0"]'); k.pick("[data-day]", 0); k.anim(".lv", "rise"); });
    k.at(4800, () => { k.step(2); k.tap('[data-ic="auto_awesome"]'); });
    [["16:40", "inf", "ÁGUILAS", "COBRAS"], ["19:10", "vet", "OLÍMPICO", "VIEJOS LOBOS"], ["20:00", "vet", "DEP. LOMAS", "CENTAUROS"]].forEach(([h, t, a, b], i) => k.at(5200 + i * 350, () => k.q(`[data-slot="${h}"]`).forEach(e => { e.outerHTML = slotHtml([h, "p", t, a, b, 1]); k.anim(`[data-slot="${h}"]`, "pop"); })));
    k.at(6400, () => { k.txt("[data-ocup]", "34"); k.q("[data-pg]").forEach(e => e.style.width = "63%"); k.html("[data-pub]", pill("4 sin publicar", "p-amb")); k.txt("[data-badge]", "4"); k.anim("[data-badge]", "bump"); k.html("[data-sinp]", `${ms("check_circle")}<span class="prc">Todos los equipos tienen partido ✓</span>`); k.txt("[data-pubfab]", ""); k.html("[data-pubfab]", `${ms("cloud_upload")}Publicar (4)`); k.show("[data-choque]"); k.add('[data-slot="18:20"]', "choca"); });
    k.at(7600, () => { k.step(3); k.tap("[data-pubfab]"); k.up('[data-dlg="pub"]'); });
    k.at(9000, () => { k.tap("[data-pubok]"); k.down('[data-dlg="pub"]'); k.html("[data-pub]", `<span class="row t-ls prc" style="gap:4px">${ms("cloud_done")}PUBLICADA</span>`); k.hide("[data-pubfab]"); k.hide("[data-badge]"); k.q(".mcard .pill").forEach(p => p.remove()); k.rm(".mcard", "cambio"); });
    k.snack(9200);
    k.end(11400);
  },
  slot(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap('[data-slot="16:40"]'); k.up('[data-sheet="slot"]'); });
    k.at(1900, () => { k.step(1); k.tap('[data-eqo="0"]'); k.pick("[data-eqo]", 0); k.txt("[data-lv]", "ÁGUILAS"); k.rm('[data-lado="0"]', "act"); k.add('[data-lado="1"]', "act"); k.txt("[data-elige]", "ELIGE AL VISITANTE"); k.add('[data-eqo="0"]', "blk"); });
    k.at(2900, () => { k.tap('[data-eqo="1"]'); k.add('[data-eqo="1"]', "sel"); k.txt("[data-vv]", "COBRAS"); k.rm("[data-gsl]", "dis"); });
    k.at(3900, () => { k.step(2); k.tap("[data-mover]"); k.show("[data-selh]"); k.html("[data-mover]", `${ms("edit_calendar")}Listo`); });
    k.at(4900, () => { k.tap('[data-sh2="4"]'); k.pick("[data-sh2]", 4); k.txt("[data-sh]", "LUNES · 20:00"); k.show("[data-mov]"); k.txt("[data-gslt]", "Mover y guardar"); });
    k.at(6000, () => { k.step(3); k.tap("[data-gsl]"); k.down('[data-sheet="slot"]'); k.q('[data-slot="20:00"]').forEach(e => { e.outerHTML = slotHtml(["20:00", "p", "inf", "ÁGUILAS", "COBRAS", 1]); }); k.anim('[data-slot="20:00"]', "pop"); });
    k.end(8000);
  },
  partidos(r) {
    const k = kit(r); k.step(0); rise(k, ".pcard", 200, 100);
    k.at(1300, () => k.tap("[data-aviso]"));
    k.at(2200, () => { k.step(1); k.tap('[data-day="4"]'); k.pick("[data-day]", 4); k.anim(".lv", "rise"); });
    k.at(3200, () => { k.tap('[data-day="5"]'); k.pick("[data-day]", 5); k.anim(".lv", "rise"); });
    k.at(4300, () => { k.step(2); k.tap('[data-pc="18:20"] .act'); });
    k.at(5600, () => { k.step(3); k.tap('[data-pc="20:00"] .act'); });
    k.at(5900, () => { k.rm("[data-nav]", "sel"); k.add('[data-nav="Jornada"]', "sel"); });
    k.end(7600);
  },
  partidosArb(r) {
    const k = kit(r); k.step(0); rise(k, ".pcard", 200, 100);
    k.at(1200, () => { k.tap(".cbar [data-seg] span", 1); k.seg(".cbar [data-seg]", 1); });
    k.at(2100, () => { k.tap(".cbar [data-seg] span", 0); k.seg(".cbar [data-seg]", 0); });
    k.at(3000, () => { k.step(1); k.anim('[data-pc="18:20"]', "flash"); });
    k.at(4300, () => { k.step(2); k.tap('[data-pc="18:20"] .act'); });
    k.end(6000);
  },
  marcador(r) {
    const k = kit(r); k.step(0);
    k.at(800, () => { k.tap('[data-jf="3"] [data-asis]'); k.add('[data-jf="3"] [data-asis]', "on"); k.rm('[data-jf="3"]', "aus"); });
    k.at(1800, () => { k.step(1); k.tap('[data-jf="1"] [data-gol]'); k.txt('[data-jf="1"] [data-gv]', "2"); k.txt("[data-gl]", "2"); k.anim("[data-gl]", "bump"); k.txt("[data-fint]", "Finalizar 2–0"); k.add("[data-undo]", "x"); k.q("[data-undo]").forEach(e => e.style.color = "#fff"); });
    k.at(2800, () => { k.tap('[data-jf="2"] [data-falta]'); k.txt('[data-jf="2"] [data-fv]', "3"); k.txt("[data-fl]", "3 faltas"); k.q('[data-jf="2"] .nm b').forEach(b => { if (!b.parentNode.querySelector(".tr")) b.insertAdjacentHTML("afterend", `<span class="tarj ty"></span>`); }); });
    k.at(3800, () => { k.step(2); k.tap('[data-jf="1"] .nm b'); k.up('[data-sheet="jug"]'); });
    k.at(4900, () => { k.tap("[data-am]"); k.txt("[data-am]", "Amarilla · 1"); });
    k.at(5800, () => { k.tap('[data-sheet="jug"] .btn.full'); k.down('[data-sheet="jug"]'); k.q('[data-jf="1"] .nm b').forEach(b => b.insertAdjacentHTML("afterend", `<span class="tarj ty"></span>`)); });
    k.at(6800, () => { k.step(3); k.tap("[data-undo]"); k.txt('[data-jf="2"] [data-fv]', "2"); k.txt("[data-fl]", "2 faltas"); });
    k.at(7600, () => { k.tap('[data-side="1"]'); k.pick("[data-side]", 1); });
    k.at(8600, () => { k.tap('[data-side="0"]'); k.pick("[data-side]", 0); });
    k.end(10000);
  },
  marcador2(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap("[data-tv]"); k.up('[data-dlg="tv"]'); });
    k.at(1900, () => { k.tap("[data-tvok]"); k.down('[data-dlg="tv"]'); k.hide("[data-when]"); k.show("[data-live]"); k.hide("[data-tv]"); });
    k.at(3000, () => { k.step(1); k.scroll(".lv", 140); });
    k.at(3600, () => { k.tap("[data-addj]"); k.up('[data-dlg="addj"]'); });
    const t = k.type("[data-adt]", "ÓSCAR", 3900, 110);
    k.at(t + 300, () => k.show("[data-adr]"));
    k.at(t + 1100, () => { k.tap("[data-adr]"); k.down('[data-dlg="addj"]'); k.up('[data-dlg="ref"]'); });
    k.at(t + 2600, () => { k.tap("[data-refok]"); k.down('[data-dlg="ref"]'); k.q(".lv").forEach(l => l.querySelector(".btn").insertAdjacentHTML("beforebegin", jfila(["ÓSCAR PÉREZ", 1, 0, 0, 0], 9, "#22D3EE").replace("Más opciones", "Refuerzo · más opciones"))); k.anim('[data-jf="9"]', "pop"); });
    k.at(t + 3700, () => { k.step(2); k.scroll(".lv", 0); k.tap("[data-fin]"); k.up('[data-dlg="mvp"]'); });
    k.at(t + 4800, () => { k.tap('[data-mv="1"]'); k.q('[data-mv] .radio').forEach((x, i) => x.classList.toggle("on", i === 1)); });
    k.at(t + 5800, () => { k.tap("[data-mvok]"); k.down('[data-dlg="mvp"]'); });
    k.snack(t + 6000, 1500);
    k.at(t + 7600, () => { k.step(3); k.txt("[data-gl]", "1"); k.txt("[data-gvv]", "1"); k.txt("[data-fint]", "Finalizar 1–1"); k.tap("[data-fin]"); k.up('[data-dlg="emp"]'); });
    k.at(t + 9200, () => { k.tap('[data-dlg="emp"] .btn.big', 0); k.down('[data-dlg="emp"]'); });
    k.end(t + 10500);
  },
  marcadorArb(r) {
    const k = kit(r); k.step(0);
    k.at(800, () => { k.tap('[data-jf="0"] [data-gol]'); k.txt('[data-jf="0"] [data-gv]', "1"); k.txt("[data-gl]", "2"); k.anim("[data-gl]", "bump"); k.txt("[data-fint]", "Finalizar 2–0"); });
    k.at(1800, () => { k.step(1); k.tap('[data-jf="2"] [data-falta]'); k.txt('[data-jf="2"] [data-fv]', "3"); k.q('[data-jf="2"] .nm b').forEach(b => b.insertAdjacentHTML("afterend", `<span class="tarj ty"></span>`)); });
    k.at(2900, () => { k.step(2); k.scroll(".lv", 140); k.tap("[data-addj]"); k.up('[data-dlg="addj"]'); });
    const t = k.type("[data-adt]", "ÓSCAR", 3200, 110);
    k.at(t + 300, () => k.show("[data-adr]"));
    k.at(t + 1000, () => { k.tap("[data-adr]"); k.down('[data-dlg="addj"]'); k.up('[data-dlg="ref"]'); });
    k.at(t + 2600, () => { k.tap("[data-refok]"); k.down('[data-dlg="ref"]'); k.scroll(".lv", 0); });
    k.at(t + 3400, () => { k.step(3); k.tap("[data-tv]"); k.up('[data-dlg="tv"]'); });
    k.at(t + 4500, () => { k.tap("[data-tvok]"); k.down('[data-dlg="tv"]'); k.hide("[data-when]"); k.show("[data-live]"); k.hide("[data-tv]"); });
    k.at(t + 5500, () => { k.tap("[data-fin]"); k.up('[data-dlg="mvp"]'); });
    k.at(t + 6700, () => { k.tap("[data-mvok]"); k.down('[data-dlg="mvp"]'); });
    k.snack(t + 6900, 1500);
    k.end(t + 9000);
  },
  stats(r) {
    const k = kit(r); k.step(0);
    k.at(300, () => { k.q("[data-bars] i").forEach(b => b.style.height = b.dataset.h + "%"); k.q("[data-w]").forEach(b => b.style.width = b.dataset.w + "%"); k.q(".heat i").forEach(h => h.style.opacity = h.dataset.o); });
    k.at(1500, () => { k.tap("[data-seg] span", 2); k.seg(".lv>[data-seg]", 2); k.txt("[data-np]", "Noviembre 2026"); k.q("[data-bars] i").forEach((b, i) => b.style.height = [55, 72, 90, 64, 80, 58, 95][i] + "%"); k.txt('[data-kv="0"]', "$71,230.00"); k.txt('[data-kv="1"]', "802"); });
    k.at(2700, () => { k.tap("[data-seg] span", 1); k.seg(".lv>[data-seg]", 1); k.txt("[data-np]", "2 – 8 nov 2026"); k.q("[data-bars] i").forEach(b => b.style.height = b.dataset.h + "%"); k.txt('[data-kv="0"]', "$18,640.00"); k.txt('[data-kv="1"]', "214"); });
    k.at(3700, () => { k.step(1); k.scroll(".lv", 330); });
    k.at(4600, () => { k.tap("[data-bars] i", 3); k.pick("[data-bars] i", 3); k.txt("[data-best]", "Jue 5 nov · $2,560.00 · 31 tickets"); });
    k.at(5800, () => { k.step(2); k.scroll(".lv", 560); });
    k.at(6600, () => { k.tap(".heat i", 29); k.txt("[data-heatx]", "Sáb 19:00 · 24 tickets · $2,180.00"); k.q(".heat i")[29] && (k.q(".heat i")[29].style.outline = "2px solid var(--on)"); });
    k.at(7700, () => { k.step(3); k.scroll(".lv", 800); });
    k.at(8500, () => { const sg = k.q(".scard [data-seg]")[0]; k.tap(".scard [data-seg] span", 1); sg && segTo(sg, 1); });
    k.end(10500);
  },
  ventas(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => k.tap(".navp .ib", 0));
    k.at(1000, () => k.txt("[data-np]", "Vie 6 de noviembre"));
    k.at(1700, () => k.tap(".navp .ib", 1));
    k.at(2000, () => k.txt("[data-np]", "Sáb 7 de noviembre"));
    k.at(2700, () => { k.tap('[data-vt="0"]'); k.show('[data-vt="0"] [data-vdet]'); });
    k.at(4000, () => { k.step(1); k.tap('[data-vt="0"] [data-vcb]'); k.up('[data-dlg="canc"]'); });
    const t = k.type("[data-mot]", "Cobro duplicado", 4400, 60);
    k.at(t + 500, () => { k.tap("[data-cok]"); k.down('[data-dlg="canc"]'); k.show('[data-vt="0"] [data-vcan]'); k.hide('[data-vt="0"] [data-vcb]'); });
    k.at(t + 1700, () => { k.step(2); k.tap(".ptab", 3); k.pick(".ptab", 3); k.hide("[data-vv1]"); k.show("[data-vv2]"); rise(k, "[data-vv2] .card", 50, 120); });
    k.at(t + 3200, () => k.step(3));
    k.end(t + 5200);
  },
  gastos(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap("[data-fab]"); k.up('[data-dlg="gasto"]'); });
    k.at(1700, () => { k.step(1); k.tap('[data-gc="5"]'); k.pick("[data-gc]", 5); k.show("[data-quien]"); });
    k.at(2600, () => { k.tap('[data-pq="0"]'); k.add('[data-pq="0"]', "sel"); k.focus("[data-gm]"); });
    const t = k.type("[data-gm] .v", "1,200.00", 2800, 90);
    k.at(t + 500, () => { k.blur(); k.tap("[data-gok]"); k.down('[data-dlg="gasto"]'); k.q("[data-gl]").forEach(e => e.insertAdjacentHTML("afterbegin", `<div class="card el pop"><div class="in" style="display:flex;flex-direction:column;gap:4px"><div class="row"><b class="t-tm grow">Sueldos</b><b class="t-tm n">$1,200.00</b></div><span class="t-bs">sáb 7 nov · Carla López</span><div class="row"><span class="t-bs grow">Registró Antonio</span><span class="btn txt" style="height:28px;color:var(--err)">Cancelar</span></div></div></div>`)); k.txt("[data-gt]", "$7,400.00"); k.anim("[data-gt]", "bump"); });
    k.snack(t + 700);
    k.at(t + 2400, () => { k.step(2); k.scroll(".lv", 60); });
    k.at(t + 3400, () => { k.step(3); k.tap(".ptab", 5); k.pick(".ptab", 5); k.hide("[data-gv1]"); k.show("[data-gv2]"); rise(k, "[data-gv2] .scard", 50, 120); });
    k.end(t + 6200);
  },
  catalogo(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap("[data-fab]"); k.up('[data-dlg="prod"]'); k.focus("[data-pn]"); });
    let t = k.type("[data-pn] .v", "Gomitas", 900, 80);
    k.at(t + 200, () => k.focus("[data-pcat]")); t = k.type("[data-pcat] .v", "Botanas", t + 300, 60);
    k.at(t + 200, () => k.focus("[data-pp]")); t = k.type("[data-pp] .v", "15", t + 300, 120);
    k.at(t + 200, () => k.focus("[data-pco]")); t = k.type("[data-pco] .v", "8", t + 300, 120);
    k.at(t + 200, () => k.focus("[data-ps]")); t = k.type("[data-ps] .v", "40", t + 300, 120);
    k.at(t + 600, () => { k.blur(); k.tap("[data-pok]"); k.down('[data-dlg="prod"]'); });
    k.at(t + 1500, () => { k.step(1); k.tap(".ptab", 7); k.pick(".ptab", 7); k.hide("[data-ca1]"); k.show("[data-ca2]"); });
    k.at(t + 2600, () => { k.tap("[data-bajo]"); k.add("[data-bajo]", "sel"); k.hide("[data-ip][data-ok]"); });
    k.at(t + 3800, () => { k.step(2); k.tap('[data-ip="3"] [data-ent]'); k.up('[data-dlg="ent"]'); k.focus("[data-epz]"); });
    const t2 = k.type("[data-epz] .v", "24", t + 4100, 150);
    k.at(t2 + 500, () => { k.blur(); k.tap("[data-eok]"); k.down('[data-dlg="ent"]'); k.txt('[data-ip="3"] [data-sn]', "27"); k.q('[data-ip="3"] [data-st]').forEach(e => e.style.color = "var(--on2)"); k.rm("[data-bajo]", "sel"); k.show("[data-ip]"); k.show("[data-mov1]"); });
    k.at(t2 + 1700, () => { k.step(3); k.scroll(".lv", 420); });
    k.end(t2 + 3800);
  },
  cobros(r) {
    const k = kit(r); k.step(0); rise(k, "[data-ec]", 200, 100);
    k.at(1500, () => { k.step(1); k.tap(".scard .h span", 1); });
    k.at(2500, () => { k.step(2); k.tap('[data-ec="0"] .row'); k.show('[data-ec="0"] [data-edet]'); });
    k.at(3600, () => { k.tap('[data-ec="0"] [data-cob]'); k.up('[data-dlg="cob"]'); });
    k.at(4700, () => { k.step(3); k.tap('[data-dlg="cob"] [data-seg] span', 2); k.seg('[data-dlg="cob"] [data-seg]', 2); });
    k.at(5700, () => { k.tap('[data-dlg="cob"] [data-cok]'); k.down('[data-dlg="cob"]'); k.up('[data-dlg="ok"]'); k.txt('[data-ec="0"] [data-es]', "$750.00"); k.txt('[data-ec="0"] [data-ed]', "3 partidos · cargos $1,950.00 · pagó $1,200.00"); k.txt("[data-pc]", "$3,150.00"); });
    k.at(7600, () => { k.tap('[data-dlg="ok"] .btn', 1); k.down('[data-dlg="ok"]'); });
    k.end(9000);
  },
  rentas(r) {
    const k = kit(r); k.step(0);
    k.at(500, () => { k.tap(".ptab", 1); k.pick(".ptab", 1); k.hide("[data-cv1]"); k.show("[data-cv2]"); });
    k.at(1500, () => { k.tap("[data-apartar]"); k.up('[data-dlg="renta"]'); });
    k.at(2600, () => { k.tap('[data-dlg="renta"] [data-seg]:not(.team) span', 1); k.seg('[data-dlg="renta"] [data-seg]:not(.team)', 1); k.txt("[data-rp]", "900.00"); });
    k.at(3400, () => { k.txt("[data-rh]", "19:00"); k.hide("[data-rch]"); k.rm("[data-rok]", "dis"); });
    k.at(3800, () => { k.step(1); k.add("[data-rn]", "foc"); k.add("[data-rn]", "fill"); });
    const t = k.type("[data-rnv]", "Liga de la oficina", 4000, 55);
    k.at(t + 500, () => { k.rm("[data-rn]", "foc"); k.tap("[data-rok]"); k.down('[data-dlg="renta"]'); });
    k.at(t + 1500, () => { k.step(2); k.tap('[data-rc="0"] [data-rcob]'); });
    k.at(t + 1900, () => { k.txt('[data-rc="0"] [data-rs]', "Pagada"); k.q('[data-rc="0"] [data-rs]').forEach(e => { e.className = "pill p-sec pop"; }); k.txt('[data-rc="0"] [data-rx]', "Precio $900.00 · pagado $900.00 · apartó Carla"); });
    k.at(t + 3100, () => { k.step(3); k.tap(".ptab", 2); k.pick(".ptab", 2); k.hide("[data-cv2]"); k.show("[data-cv3]"); rise(k, "[data-cv3] .card,[data-cv3] .scard", 50, 100); });
    k.end(t + 5600);
  },
  cobrosCaj(r) {
    const k = kit(r); k.step(0); rise(k, "[data-ec]", 200, 100);
    k.at(1400, () => { k.tap('[data-ec="1"] .row'); k.show('[data-ec="1"] [data-edet]'); });
    k.at(2500, () => { k.step(1); k.tap('[data-ec="1"] [data-cob]'); k.txt('[data-dlg="cob"] .dt', "Cobrar a LEONES"); k.up('[data-dlg="cob"]'); });
    k.at(3500, () => { k.tap('[data-dlg="cob"] [data-cc="1"]'); k.pick('[data-dlg="cob"] [data-cc]', 1); k.txt("[data-cm]", "750.00"); });
    k.at(4600, () => { k.tap('[data-dlg="cob"] [data-cok]'); k.down('[data-dlg="cob"]'); k.up('[data-dlg="ok"]'); k.txt('[data-ec="1"] [data-es]', "Al corriente"); k.q('[data-ec="1"] [data-es]').forEach(e => e.style.color = "var(--pri)"); k.html('[data-dlg="ok"] .dx', "LEONES · Arbitraje · $750.00 en efectivo.<br>Cuenta al corriente"); });
    k.at(5900, () => { k.step(2); k.tap('[data-dlg="ok"] .btn', 1); k.down('[data-dlg="ok"]'); });
    k.end(7600);
  },
  escuela(r) {
    const k = kit(r); k.step(0); rise(k, "[data-al]", 200, 100);
    k.at(1300, () => k.tap('[data-ic="share"]'));
    k.at(2200, () => { k.step(1); k.tap('[data-al="0"]'); k.up('[data-sheet="alumno"]'); });
    k.at(3400, () => { k.tap("[data-reg]"); k.down('[data-sheet="alumno"]'); k.up('[data-dlg="pago"]'); });
    k.at(4500, () => { k.tap('[data-dlg="pago"] [data-seg] span', 2); k.seg('[data-dlg="pago"] [data-seg]', 2); });
    k.at(5400, () => { k.tap("[data-pok]"); k.down('[data-dlg="pago"]'); k.html('[data-al="0"] [data-ep]', pill("Pagado", "p-ok")); k.anim('[data-al="0"] [data-ep]', "pop"); k.txt("[data-pag]", "24"); k.anim("[data-pag]", "bump"); k.q("[data-prg]").forEach(e => e.style.width = "77%"); k.txt("[data-falt]", "Faltan 7"); });
    k.at(6500, () => { k.step(2); k.q('[data-al="0"]').forEach(e => { e.style.transition = "all .4s"; e.style.opacity = 0; e.style.transform = "translateX(40px)"; }); });
    k.at(7000, () => k.hide('[data-al="0"]'));
    k.at(7600, () => { k.step(3); k.tap('[data-ic="settings"]'); k.up('[data-dlg="cfg"]'); });
    k.at(8900, () => { k.down('[data-dlg="cfg"]'); k.tap("[data-fab]"); k.up('[data-dlg="insc"]'); k.focus("[data-in]"); });
    const t = k.type("[data-in] .v", "Regina Flores", 9200, 60);
    k.at(t + 200, () => k.focus("[data-ia]")); const t2 = k.type("[data-ia] .v", "2017", t + 300, 120);
    k.at(t2 + 900, () => { k.blur(); k.down('[data-dlg="insc"]'); });
    k.end(t2 + 2200);
  },
  jugadores(r) {
    const k = kit(r); k.step(0); rise(k, "[data-j]", 150, 100);
    k.at(1000, () => { k.tap("[data-bus]"); k.add("[data-bus]", "foc"); k.rm("[data-bt]", "ph"); k.txt("[data-bt]", ""); k.add("[data-bt]", "caret"); });
    const q = "RAM";
    for (let i = 1; i <= 3; i++) k.at(1200 + i * 260, () => { k.txt("[data-bt]", q.slice(0, i)); const s = q.slice(0, i).toLowerCase(); k.q("[data-j]").forEach(c => c.hidden = !c.dataset.j.toLowerCase().includes(s)); });
    k.at(2600, () => k.step(1));
    k.at(3800, () => { k.rm("[data-bus]", "foc"); k.rm("[data-bt]", "caret"); k.txt("[data-bt]", "Buscar jugador…"); k.add("[data-bt]", "ph"); k.show("[data-j]"); });
    k.at(4400, () => { k.step(2); k.tap("[data-fab]"); k.up('[data-dlg="nj"]'); k.focus("[data-njn]"); });
    const t = k.type("[data-njn] .v", "PAOLA CRUZ", 4700, 70);
    k.at(t + 200, () => { k.step(3); k.focus("[data-nja]"); }); const t2 = k.type("[data-njav]", "2011", t + 300, 140);
    k.at(t2 + 800, () => { k.blur(); k.tap("[data-njok]"); k.down('[data-dlg="nj"]'); });
    k.end(t2 + 2200);
  },
  cuenta(r) {
    const k = kit(r); k.step(0);
    k.at(600, () => k.scroll(".lv", 330));
    k.at(1400, () => { k.tap("[data-nus]"); k.up('[data-dlg="nu"]'); k.focus("[data-nun]"); });
    let t = k.type("[data-nun] .v", "Rosa Ibarra", 1700, 60);
    k.at(t + 200, () => k.focus("[data-nue]")); t = k.type("[data-nue] .v", "rosa@lacantera.mx", t + 300, 45);
    k.at(t + 400, () => { k.blur(); k.tap('[data-dlg="nu"] [data-seg] span', 1); k.seg('[data-dlg="nu"] [data-seg]', 1); k.txt("[data-rold]", "Solo partidos: abrir el marcador, goles, faltas, tarjetas y refuerzos."); });
    k.at(t + 1400, () => { k.tap('[data-dlg="nu"] [data-seg] span', 2); k.seg('[data-dlg="nu"] [data-seg]', 2); k.txt("[data-rold]", "Solo la caja de la tienda: cobrar ventas. No ve torneos, inventario ni estadísticas."); });
    k.at(t + 2300, () => { k.tap("[data-nuok]"); k.down('[data-dlg="nu"]'); k.q("[data-us]").forEach(e => e.insertAdjacentHTML("beforeend", `<div class="card pop"><div class="in row"><span class="avatar">R</span><div class="grow"><b class="t-ts">Rosa Ibarra</b><div class="t-bs">rosa@lacantera.mx</div></div>${pill("Cajero", "p-sec")}</div></div>`)); k.txt("[data-nu]", "4"); });
    k.at(t + 3300, () => { k.step(1); k.tap('[data-u="0"]'); k.up('[data-dlg="eu"]'); });
    k.at(t + 4400, () => { k.tap("[data-asw]"); k.rm("[data-asw]", "on"); k.txt("[data-act]", "No puede entrar a la app"); });
    k.at(t + 5300, () => { k.tap("[data-euok]"); k.down('[data-dlg="eu"]'); k.html('[data-u="0"] [data-ur]', pill("Desactivado", "p-err")); });
    k.at(t + 6300, () => { k.step(2); k.scroll(".lv", 200); k.tap("[data-vb]"); k.add("[data-bit]", "up"); rise(k, "[data-be]", 200, 90); });
    k.at(t + 7600, () => { k.tap('[data-bf="1"]'); k.pick("[data-bf]", 1); k.q("[data-be]").forEach((e, i) => e.hidden = i !== 1); });
    k.at(t + 8800, () => { k.rm("[data-bit]", "up"); k.q("[data-be]").forEach(e => e.hidden = false); });
    k.at(t + 9500, () => { k.step(3); k.scroll(".lv", 0); });
    k.at(t + 10200, () => { k.tap("[data-cpw]"); k.up('[data-dlg="pw"]'); });
    [0, 1, 2].forEach(i => { k.at(t + 10500 + i * 700, () => { k.focus(`[data-pw="${i}"]`); }); for (let c = 1; c <= 8; c++) k.at(t + 10500 + i * 700 + c * 60, () => k.txt(`[data-pw="${i}"] .v`, "•".repeat(c))); });
    k.at(t + 12800, () => { k.blur(); k.tap("[data-pwok]"); k.down('[data-dlg="pw"]'); });
    k.snack(t + 13000);
    k.end(t + 15000);
  },
  cuentaSimple(r) {
    const k = kit(r); k.step(0);
    k.at(800, () => { k.tap("[data-edn]"); });
    k.at(1800, () => { k.step(1); k.tap("[data-cpw]"); k.up('[data-dlg="pw"]'); });
    [0, 1, 2].forEach(i => { k.at(2200 + i * 700, () => k.focus(`[data-pw="${i}"]`)); for (let c = 1; c <= 8; c++) k.at(2200 + i * 700 + c * 60, () => k.txt(`[data-pw="${i}"] .v`, "•".repeat(c))); });
    k.at(4500, () => { k.blur(); k.tap("[data-pwok]"); k.down('[data-dlg="pw"]'); });
    k.snack(4700);
    k.at(6800, () => { k.step(2); k.tap(".scard .btn.ton"); });
    k.end(8400);
  },
  turno(r) {
    const k = kit(r); k.step(0);
    k.at(800, () => { k.step(1); k.tap("[data-fondo]"); k.focus("[data-fondo]"); k.show("[data-pre]"); });
    const t = k.type("[data-fondo] .v", "500", 1000, 220);
    for (let i = 1; i <= 3; i++) k.at(1000 + i * 220, () => k.txt("[data-abt]", "Abrir turno con " + money(+("500".slice(0, i)))));
    k.at(t + 600, () => { k.step(2); k.blur(); k.tap("[data-abrir]"); k.txt("[data-abt]", "Abriendo…"); });
    k.at(t + 1500, () => k.q(".scr .body").forEach(b => { b.innerHTML = S.caja().match(/<div class="body">([\s\S]*)<\/div><div class="nav">/)[1]; b.firstElementChild.classList.add("rise"); k.txt("[data-turno]", "TURNO DESDE 14:02"); initSegs(r); }));
    k.end(t + 3600);
  },
  caja(r) {
    const k = kit(r); k.step(0);
    k.at(600, () => { k.tap("[data-bus]"); k.add("[data-bus]", "foc"); k.rm("[data-bust]", "ph"); k.txt("[data-bust]", ""); k.add("[data-bust]", "caret"); });
    k.at(700, () => k.type("[data-bust]", "agua", 700, 120));
    k.at(1500, () => { k.q("[data-pr]").forEach(p => p.hidden = p.dataset.pr !== "0"); });
    let tot = 0, uni = 0; const q = {};
    const addP = (i) => { tot += PRODS[i][1]; uni++; q[i] = (q[i] || 0) + 1; k.tap(`[data-pr="${i}"]`); k.q(`[data-pr="${i}"]`).forEach(p => { let b = p.querySelector(".q"); if (!b) { b = document.createElement("i"); b.className = "q pop"; p.appendChild(b); } b.textContent = q[i]; }); k.txt("[data-tot]", money(tot / 100)); k.anim("[data-tot]", "bump"); k.txt("[data-uni]", uni); k.rm("[data-cobrar]", "dis"); k.txt("[data-ct]", "Cobrar " + money(tot / 100)); };
    k.at(2000, () => addP(0)); k.at(2500, () => addP(0));
    k.at(3100, () => { k.txt("[data-bust]", ""); k.rm("[data-bus]", "foc"); k.rm("[data-bust]", "caret"); k.add("[data-bust]", "ph"); k.txt("[data-bust]", "Buscar o escanear código…"); k.show("[data-pr]"); });
    k.at(3700, () => addP(1)); k.at(4300, () => addP(3));
    k.at(5200, () => { k.step(1); k.tap("[data-cobrar]"); k.up('[data-dlg="cobrar"]'); });
    k.at(6300, () => { k.step(2); k.tap("[data-bill]", 0); k.txt("[data-paid]", "100"); k.txt("[data-chg]", "$3.00"); k.anim("[data-chg]", "bump"); });
    k.at(7400, () => { k.step(3); k.tap("[data-conf]"); k.down('[data-dlg="cobrar"]'); k.txt("[data-tot]", "$0.00"); k.txt("[data-uni]", "0"); k.add("[data-cobrar]", "dis"); k.q(".prod .q").forEach(b => b.remove()); k.txt("[data-turno]", "TURNO DESDE 14:02 · 13 VENTAS · $1,381.00"); });
    k.snack(7600);
    k.end(9800);
  },
  corte(r) {
    const k = kit(r); k.step(0);
    k.at(700, () => { k.tap("[data-salida]"); k.up('[data-dlg="salida"]'); k.focus("[data-sm]"); });
    let t = k.type("[data-sm] .v", "120", 1000, 160);
    k.at(t, () => k.txt("[data-smv]", "$120.00"));
    k.at(t + 200, () => k.focus("[data-sd]")); t = k.type("[data-sd] .v", "2 bolsas de hielo", t + 300, 50);
    k.at(t + 500, () => { k.blur(); k.tap("[data-sok]"); k.down('[data-dlg="salida"]'); k.txt("[data-turno]", "TURNO DESDE 14:02 · 12 VENTAS · $1,284.00 · SALIDAS $120.00"); });
    k.at(t + 1500, () => { k.step(1); k.tap("[data-corte]"); k.up('[data-dlg="corte"]'); });
    [["0", "1", 500], ["1", "3", 1100], ["2", "2", 1300], ["4", "1", 1320], ["5", "14", 1334]].forEach(([i, v, c], n) => k.at(t + 2400 + n * 450, () => { k.txt(`[data-den="${i}"]`, v); k.txt("[data-cont]", money(c)); }));
    k.at(t + 5000, () => { k.step(2); k.tap("[data-cbtn]"); k.hide("[data-c1]"); k.show("[data-c2]"); k.txt("[data-cot]", "Resultado del corte"); k.txt("[data-cbtn]", "Cerrar turno"); k.txt("[data-cvol]", "Volver a contar"); });
    k.at(t + 6800, () => { k.step(3); k.tap("[data-cbtn]"); k.txt("[data-cbtn]", "Cerrando…"); });
    k.at(t + 7500, () => { k.down('[data-dlg="corte"]'); });
    k.end(t + 8800);
  },
  webPartidos(r) {
    const k = kit(r); k.step(0); rise(k, "[data-wm]", 200, 100);
    k.at(1000, () => { k.tap("[data-wc]", 1); k.pick("[data-wc]", 1); });
    k.at(1900, () => { k.tap("[data-wc]", 0); k.pick("[data-wc]", 0); });
    k.at(2700, () => { k.tap('[data-wd="4"]'); k.pick("[data-wd]", 4); k.anim("[data-wm]", "rise"); });
    k.at(3500, () => { k.tap('[data-wd="5"]'); k.pick("[data-wd]", 5); k.anim("[data-wm]", "rise"); k.show("[data-wb]"); k.q('[data-wm="18:20"] .wst span').forEach(s => s.textContent = "En vivo · 1–0"); k.add('[data-wm="18:20"] .wst', "wlive"); });
    k.at(4500, () => { k.step(1); k.tap("[data-mieq]"); k.add("[data-wmi]", "up"); k.add("[data-scrim]", "up"); });
    k.at(5600, () => { k.tap('[data-wme="0"]'); k.rm("[data-wmi]", "up"); k.rm("[data-scrim]", "up"); k.html("[data-mieq]", `${ms("star")}<span class="grow"><b>TIGRES</b> · 1° en la tabla · juega hoy 19:10</span>${ms("edit")}`); });
    k.at(6800, () => { k.step(2); k.scroll("[data-wv]", 300); });
    k.at(7600, () => { k.tap('[data-wm="16:40"]'); k.add("[data-ws]", "up"); k.add("[data-scrim]", "up"); });
    k.at(8800, () => { k.tap('[data-wt="2"]'); k.pick("[data-wt]", 2); k.hide('[data-wtv="0"]'); k.show('[data-wtv="2"]'); });
    k.at(10000, () => { k.step(3); k.tap('[data-wt="0"]'); k.pick("[data-wt]", 0); k.show('[data-wtv="0"]'); k.hide('[data-wtv="2"]'); });
    k.at(10900, () => k.tap(".wsh-h .wbt", 0));
    k.at(11800, () => k.tap('[data-wtv="0"] .btn'));
    k.end(13400);
  },
  webTorneos(r) {
    const k = kit(r); k.step(0);
    const T2 = [["inf", "TEMPORADA REGULAR", 8, 24, 86], ["var", "LIGUILLA · SEMIFINAL", 12, 66, 241], ["vet", "TEMPORADA REGULAR", 10, 30, 97]];
    const go = (i) => { k.tap("[data-wtc]", i); k.pick("[data-wtc]", i); const [t, p, e, j, g] = T2[i]; k.q("[data-hero]").forEach(h => h.style.setProperty("--c", TOR[t].c)); k.txt("[data-hpl]", p); k.txt("[data-hn]", TOR[t].n); k.txt("[data-he]", e); k.txt("[data-hj]", j); k.count("[data-hg]", g, 0, 600); };
    k.at(900, () => go(1)); k.at(2200, () => go(2)); k.at(3400, () => go(0));
    k.at(4400, () => { k.step(1); k.scroll("[data-wv]", 240); });
    k.at(6000, () => { k.step(2); k.scroll("[data-wv]", 560); });
    k.at(7800, () => { k.step(3); k.scroll("[data-wv]", 0); });
    k.end(9400);
  },
  webJugadores(r) {
    const k = kit(r); k.step(0); rise(k, "[data-wj]", 200, 110);
    k.at(1500, () => { k.step(1); k.tap("[data-wbus]"); k.q("[data-wbus]").forEach(e => e.style.borderColor = "#d22a2d"); k.txt("[data-wbt]", ""); });
    const q = "luis";
    for (let i = 1; i <= 4; i++) k.at(1700 + i * 200, () => { k.txt("[data-wbt]", q.slice(0, i)); k.q("[data-wj]").forEach(c => c.hidden = !c.dataset.wj.toLowerCase().includes(q.slice(0, i))); k.hide("[data-lids]"); k.txt("[data-azar]", "Más parecidos"); k.hide("[data-lid]"); });
    k.at(3200, () => { k.step(2); k.tap("[data-wj]"); k.add("[data-wf]", "up"); });
    k.at(4800, () => k.tap("[data-wf] .wbt", 0));
    k.end(6800);
  },
  tv(r) {
    const k = kit(r); k.step(0);
    k.at(1800, () => k.step(1));
    k.at(3400, () => { k.step(2); k.q("[data-tvw]").forEach(e => e.style.opacity = 0); k.add("[data-tvl]", "up"); });
    k.at(5000, () => { k.step(3); k.html("[data-gtv]", "<b>¡GOL!</b>"); k.txt("[data-tl]", "1"); k.anim("[data-tl]", "bmp"); k.q('[data-rp="1"]').forEach(e => e.insertAdjacentHTML("beforeend", `<span class="g">${ms("sports_soccer")}1</span>`)); });
    k.at(7000, () => { const f = k.q("[data-fv] i")[3]; f && f.classList.add("on"); });
    k.end(9500);
  },
  pos(r) {
    const k = kit(r); k.step(0);
    let t = k.type("[data-pe]", "antonio@lacantera.mx", 600, 45);
    for (let i = 1; i <= 9; i++) k.at(t + 200 + i * 60, () => k.txt("[data-pp]", "•".repeat(i)));
    k.at(t + 1100, () => k.tap("[data-pgo]"));
    k.at(t + 1500, () => { k.q("[data-pin]").forEach(e => e.style.opacity = 0); k.add("[data-papp]", "up"); });
    k.at(t + 1900, () => { k.step(1); k.q(".posbars i").forEach(b => b.style.height = b.dataset.h + "%"); });
    k.at(t + 3600, () => { k.tap('[data-pt="1"]'); k.pick("[data-pt]", 1); k.pick("[data-pv]", 1, "up"); });
    k.at(t + 5200, () => { k.step(2); k.tap('[data-pt="5"]'); k.pick("[data-pt]", 5); k.q("[data-pv]").forEach(v => v.classList.toggle("up", v.dataset.pv === "5")); });
    k.end(t + 7600);
  },
};

function restart(r) {
  clearAll(); const i = +r.dataset.i; r.innerHTML = original[i]; fit(r);
  requestAnimationFrame(() => { initSegs(r); const p = PLAY[SL[i].play]; p && p(r); bindToc(r); });
}
function clearAll() { timers.forEach(clearTimeout); timers = []; }
function bindToc(r) { r.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { const i = SL.findIndex(s => s.group === b.dataset.go); if (i >= 0) go(i); }); }

function go(n, fromHash) {
  n = Math.max(0, Math.min(SL.length - 1, n));
  if (n === cur) return;
  clearAll();
  const old = els[cur]; if (old) old.innerHTML = original[cur];
  els.forEach((e, i) => { e.classList.toggle("on", i === n); e.classList.toggle("prev", i < n); e.setAttribute("aria-hidden", i === n ? "false" : "true"); });
  cur = n;
  [...dotsEl.children].forEach((d, i) => { d.classList.toggle("on", i === n); d.classList.toggle("seen", i < n); });
  document.getElementById("counter").textContent = `${n + 1} / ${SL.length}`;
  document.body.classList.toggle("on-dark", els[n].classList.contains("dark"));
  if (!fromHash) try { history.replaceState(null, "", "#d" + (n + 1)); } catch (e) {}
  restart(els[n]);
}
document.getElementById("prev").onclick = () => go(cur - 1);
document.getElementById("next").onclick = () => go(cur + 1);
dotsEl.addEventListener("click", e => { const i = [...dotsEl.children].indexOf(e.target); if (i >= 0) go(i); });
addEventListener("keydown", e => {
  if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(cur + 1); }
  if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(cur - 1); }
  if (e.key === "Home") go(0); if (e.key === "End") go(SL.length - 1);
});
let sx = null;
deck.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
deck.addEventListener("touchend", e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) go(cur + (dx < 0 ? 1 : -1)); sx = null; });
const fromHash = () => { const m = /^#d(\d+)$/.exec(location.hash); return m ? +m[1] - 1 : 0; };
addEventListener("hashchange", () => go(fromHash(), true));
addEventListener("resize", () => { fit(); if (els[cur]) initSegs(els[cur]); });
fit();
go(fromHash(), true);
document.fonts && document.fonts.ready.then(() => { if (els[cur]) initSegs(els[cur]); });
});
})();
