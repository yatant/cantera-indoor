// Genera la huella de la contraseña del administrador del juego (para el secreto ADMIN_HASH).
// La contraseña se teclea sin que se vea y no se guarda en ningún archivo. Uso (desde gacha-worker/):
//   node huella-admin.mjs | npx wrangler secret put ADMIN_HASH
import { huellaClave } from './src/clave.js';

const pedir = () => new Promise((resolver) => {
    process.stderr.write('Contraseña del administrador: ');
    const entrada = process.stdin;
    if (entrada.isTTY) entrada.setRawMode(true);
    let texto = '';
    entrada.resume();
    entrada.setEncoding('utf8');
    entrada.on('data', function leer(c) {
        for (const ch of c) {
            if (ch === '\r' || ch === '\n' || ch === '\u0004') {
                if (entrada.isTTY) entrada.setRawMode(false);
                entrada.pause(); entrada.off('data', leer);
                process.stderr.write('\n');
                return resolver(texto);
            }
            if (ch === '\u0003') process.exit(1);
            if (ch === '\u007f') texto = texto.slice(0, -1); else texto += ch;
        }
    });
});

const clave = await pedir();
if (clave.length < 8) { console.error('Usa al menos 8 caracteres.'); process.exit(1); }
process.stdout.write(await huellaClave(clave));
