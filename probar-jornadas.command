#!/bin/zsh -l
# Doble clic en Finder: prueba el autogenerador de jornadas (ver README, «Simulación de jornadas»).
cd "${0:A:h}" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
NODE_NO_WARNINGS=1 node herramientas/simular-jornadas/correr.mjs "$@"
codigo=$?
[[ -t 0 ]] && read -k 1 "?Presiona una tecla para cerrar…"
exit $codigo
