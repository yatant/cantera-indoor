import { auth } from './firebase-config.js';
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');

    if (loginForm) {
        loginForm.onsubmit = async (e) => {
            e.preventDefault();

            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            const btn = e.target.querySelector('button');

            // FEdback visual estilo Boxer (rápido y fuerte)
            btn.disabled = true;
            btn.innerText = "VERIFICANDO...";

            try {
                await signInWithEmailAndPassword(auth, email, password);
                // Si el login es exitoso, Firebase guarda la sesión automáticamente
                window.location.href = 'admin.html';
            } catch (error) {
                console.error("Error de login:", error.code);
                alert("Credenciales incorrectas. Intenta de nuevo, Master.");
                btn.disabled = false;
                btn.innerText = "ENTRAR";
            }
        };
    }
});