// Pantallas simuladas del manual: barra inferior según el rol, y marcador y caja que se pueden
// probar. Todo es de mentira: no lee ni escribe en Firebase.
// manual.js avisa el rol con el evento `manual:rol` ({ rol, usuario }).

// ---------- Barra inferior (igual que AdminApp.kt: 5 botones como máximo, el resto en "Más") ----------

const SECCIONES = {
    Inicio: 'fa-house', Torneos: 'fa-trophy', Jornada: 'fa-calendar-days', Partidos: 'fa-futbol', Tienda: 'fa-cash-register',
    Caja: 'fa-cash-register', Cobros: 'fa-file-invoice-dollar', Escuela: 'fa-graduation-cap', Jugadores: 'fa-users', Cuenta: 'fa-circle-user', Más: 'fa-ellipsis',
};
const BARRA = {
    admin: ['Inicio', 'Torneos', 'Jornada', 'Partidos', 'Más'],
    arbitro: ['Inicio', 'Partidos', 'Cuenta'],
    cajero: ['Inicio', 'Caja', 'Cobros', 'Cuenta'],
};
const NOMBRE_ROL = { admin: 'Administrador', arbitro: 'Árbitro', cajero: 'Cajero' };

function pintarBarras(rol) {
    const botones = BARRA[rol] || BARRA.admin;
    document.querySelectorAll('.a-nav[data-activa]').forEach(nav => {
        let activa = nav.dataset.activa;
        if (rol === 'cajero' && activa === 'Tienda') activa = 'Caja';
        if (!botones.includes(activa)) activa = 'Más';
        nav.innerHTML = botones.map(b =>
            `<div class="${b === activa ? 'on' : ''}"><i class="fa-solid ${SECCIONES[b]}"></i>${b}</div>`).join('');
    });
}

document.addEventListener('manual:rol', (e) => {
    const { rol, usuario } = e.detail;
    pintarBarras(rol);
    document.querySelectorAll('[data-demo-nombre]').forEach(el => { el.textContent = usuario?.nombre || 'Tu nombre'; });
    document.querySelectorAll('[data-demo-rol]').forEach(el => { el.textContent = NOMBRE_ROL[rol] || ''; });
});

const pesos = (cent) => '$' + (cent / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---------- Marcador ----------

(function marcador() {
    const raiz = document.getElementById('demo-marcador');
    if (!raiz) return;
    const q = (s) => raiz.querySelector(s);
    const equipos = {
        L: [{ n: 'José Luis Ramírez', d: 10 }, { n: 'Diego Hernández', d: 7 }, { n: 'Andrés Ruiz', d: 4 }, { n: 'Mateo Torres', d: 1 }],
        V: [{ n: 'Miguel Ángel Soto', d: 9 }, { n: 'Leonardo García', d: 5 }, { n: 'Emiliano Mora', d: 3 }, { n: 'Santiago Reyes', d: 12 }],
    };
    Object.values(equipos).flat().forEach(j => Object.assign(j, { goles: 0, faltas: 0, vino: true }));
    let lado = 'L';
    let enTv = false;

    const tarjetas = (j) => j.faltas >= 6 ? 'roja' : j.faltas >= 3 ? 'amarilla' : '';
    const goles = (eq) => equipos[eq].reduce((s, j) => s + j.goles, 0);

    function pintar() {
        q('[data-goles="L"]').textContent = goles('L');
        q('[data-goles="V"]').textContent = goles('V');
        q('[data-mc-fin]').textContent = `Finalizar ${goles('L')}–${goles('V')}`;
        q('[data-vivo]').hidden = !enTv;
        q('[data-mc-tv]').innerHTML = enTv ? '<i class="fa-solid fa-tv"></i> En TV' : '<i class="fa-solid fa-tv"></i> Pasar a TV';
        raiz.querySelectorAll('[data-mc-tabs] div').forEach(t => t.classList.toggle('on', t.dataset.eq === lado));
        q('[data-mc-lista]').innerHTML = equipos[lado].map((j, i) => {
            const t = tarjetas(j);
            const clase = !j.vino ? 'ausente' : t === 'roja' ? 'expulsado' : '';
            const marca = t === 'roja' ? '<span class="mc-tarj ro"></span>' : t === 'amarilla' ? '<span class="mc-tarj am"></span>' : '';
            return `<div class="mc-jug ${clase}">
                <span class="a-check ${j.vino ? '' : 'off'}" data-vino="${i}" role="button" title="Vino al partido">${j.vino ? '<i class="fa-solid fa-check"></i>' : ''}</span>
                <div class="nom" data-vino="${i}">#${j.d} ${j.n}${marca}<small>${j.vino ? (t === 'roja' ? 'Expulsado' : 'Vino al partido') : 'No vino'}</small></div>
                <button class="mc-b" data-gol="${i}" ${j.vino && t !== 'roja' ? '' : 'disabled'}><b>${j.goles}</b><span>+ Gol</span></button>
                <button class="mc-b" data-falta="${i}" ${j.vino && t !== 'roja' ? '' : 'disabled'}><b>${j.faltas}</b><span>+ Falta</span></button>
            </div>`;
        }).join('');
    }

    raiz.addEventListener('click', (e) => {
        const el = e.target.closest('[data-gol],[data-falta],[data-vino],[data-eq],[data-mc-tv],[data-mc-fin]');
        if (!el) return;
        const lista = equipos[lado];
        if (el.dataset.gol) lista[el.dataset.gol].goles++;
        else if (el.dataset.falta) lista[el.dataset.falta].faltas++;
        else if (el.dataset.vino) lista[el.dataset.vino].vino = !lista[el.dataset.vino].vino;
        else if (el.dataset.eq) lado = el.dataset.eq;
        else if (el.hasAttribute('data-mc-tv')) enTv = !enTv;
        else if (el.hasAttribute('data-mc-fin')) {
            const [l, v] = [goles('L'), goles('V')];
            alert(l === v
                ? '¡Empate! Define al ganador\n\nEn la app eliges aquí quién ganó los shootouts o penales.'
                : `¿Finalizar partido?\n\n${l > v ? 'Tigres' : 'Halcones'} gana ${Math.max(l, v)}–${Math.min(l, v)}. En la app el resultado se guarda y se suman las estadísticas.`);
            return;
        }
        pintar();
    });
    pintar();
})();

// ---------- Caja ----------

(function caja() {
    const raiz = document.getElementById('demo-caja');
    if (!raiz) return;
    const q = (s) => raiz.querySelector(s);
    const productos = [
        { id: 'agua', n: 'Agua 1 L', c: 'Bebidas', p: 1800, stock: 24 },
        { id: 'iso', n: 'Bebida isotónica', c: 'Bebidas', p: 3200, stock: 12 },
        { id: 'refresco', n: 'Refresco 600 ml', c: 'Bebidas', p: 2500, stock: 18 },
        { id: 'papas', n: 'Papas', c: 'Botanas', p: 2200, stock: 9 },
        { id: 'barra', n: 'Barra de granola', c: 'Botanas', p: 1500, stock: 0 },
        { id: 'cacahuate', n: 'Cacahuates', c: 'Botanas', p: 1200, stock: 15 },
    ];
    const ticket = new Map();
    let metodo = 'efectivo';
    let pagoCon = null;

    const total = () => [...ticket].reduce((s, [id, n]) => s + productos.find(p => p.id === id).p * n, 0);

    function pintar() {
        q('[data-cj-prods]').innerHTML = productos.map(p => `
            <button class="cj-prod ${p.stock ? '' : 'agotado'}" data-prod="${p.id}">
                <b>${p.n}</b><span>${pesos(p.p)}</span><small>${p.stock ? `${p.stock} en stock` : 'SIN STOCK'}</small>
            </button>`).join('');
        q('[data-cj-lineas]').innerHTML = ticket.size
            ? [...ticket].map(([id, n]) => {
                const p = productos.find(x => x.id === id);
                return `<div class="cj-linea"><button data-menos="${id}" title="Quitar uno">−</button><b>${n}</b><button data-mas="${id}" title="Agregar uno">+</button><span class="crece">${p.n}</span><b>${pesos(p.p * n)}</b></div>`;
            }).join('')
            : '<div class="a-s">Toca un producto o escanea su código.</div>';
        q('[data-cj-total]').textContent = pesos(total());
        q('[data-cj-cobrar]').disabled = !ticket.size;
    }

    function pintarCobro() {
        const t = total();
        q('[data-cj-total2]').textContent = pesos(t);
        raiz.querySelectorAll('[data-cj-metodos] button').forEach(b => b.classList.toggle('on', b.dataset.m === metodo));
        q('[data-cj-efectivo]').hidden = metodo !== 'efectivo';
        const opciones = [...new Set([t, Math.ceil(t / 5000) * 5000, Math.ceil(t / 10000) * 10000, Math.ceil(t / 20000) * 20000, 50000])].filter(v => v >= t).slice(0, 4);
        q('[data-cj-pago]').innerHTML = opciones.map(v => `<button data-pago="${v}" class="${pagoCon === v ? 'on' : ''}">${v === t ? 'Exacto' : pesos(v)}</button>`).join('');
        const cambio = q('[data-cj-cambio]');
        cambio.classList.toggle('falta', pagoCon == null);
        q('[data-cj-cambio-v]').textContent = pagoCon == null ? 'Elige con cuánto pagó' : pesos(pagoCon - t);
        q('[data-cj-confirmar]').disabled = metodo === 'efectivo' && pagoCon == null;
    }

    raiz.addEventListener('click', (e) => {
        const el = e.target.closest('[data-prod],[data-mas],[data-menos],[data-cj-cobrar],[data-m],[data-pago],[data-cj-cancelar],[data-cj-confirmar]');
        if (!el) return;
        const ds = el.dataset;
        const enTicket = (id) => ticket.get(id) || 0;
        if (ds.prod || ds.mas) {
            const id = ds.prod || ds.mas;
            const p = productos.find(x => x.id === id);
            if (enTicket(id) < p.stock) ticket.set(id, enTicket(id) + 1);
        } else if (ds.menos) {
            const n = enTicket(ds.menos) - 1;
            n > 0 ? ticket.set(ds.menos, n) : ticket.delete(ds.menos);
        } else if (el.hasAttribute('data-cj-cobrar')) {
            metodo = 'efectivo'; pagoCon = null;
            q('[data-cj-dlg]').hidden = false;
            pintarCobro();
            return;
        } else if (ds.m) { metodo = ds.m; pintarCobro(); return; }
        else if (ds.pago) { pagoCon = Number(ds.pago); pintarCobro(); return; }
        else if (el.hasAttribute('data-cj-cancelar')) { q('[data-cj-dlg]').hidden = true; return; }
        else if (el.hasAttribute('data-cj-confirmar')) {
            ticket.forEach((n, id) => { productos.find(p => p.id === id).stock -= n; });
            ticket.clear();
            q('[data-cj-dlg]').hidden = true;
            const toast = q('[data-cj-toast]');
            toast.hidden = false;
            setTimeout(() => { toast.hidden = true; }, 2200);
        }
        pintar();
    });
    pintar();
})();
