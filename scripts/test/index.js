// Compatibilidade com `node --test scripts/test/` em versões do Node (24+)
// que tratam o argumento de diretório como módulo a ser resolvido.
// Em Node 20/22 o runner também descobre normalize.test.mjs diretamente.
import "./normalize.test.mjs";
