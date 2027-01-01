# Bancinha

App pessoal de notícias do dia, explicadas de um jeito fácil pela Filó, uma pombinha carteira.

- `ferramentas/noticias.py` e `.github/workflows/noticias.yml`: todo dia, de madrugada (vários horários, porque o GitHub atrasa), juntam manchetes em `noticias.json`, por setor (`tec`, `brasil`, `mundo`, `europa`, `xangai`).
- `js/ia.js`: o Gemini escolhe e escreve as cartinhas. A chave fica no cofre, nunca neste repositório.
- `js/cofre.js`: criptografa a chave no aparelho (AES-GCM 256, segredo nascido da senha por PBKDF2) antes de guardar na conta. A senha nunca é guardada.
- `js/fichas.js`: programas de "Morar fora". Ao mudar uma regra, confira no site oficial e troque `CONFERIDO`.
- `js/app.js`: telas. `js/arte.js`: desenhos. `js/estado.js`: edições dos últimos 7 dias, cartinhas lidas, respostas das perguntinhas e a chave criptografada.
- `js/nuvem.js`: login e sincronização (Supabase, tabela `bancinha_progress`, protegida por conta; mesmo login do Traço, do Passinho e do Faísca). Sem login, só a tela de entrada aparece; sair envia tudo e depois limpa o aparelho.
- `sw.js`: funcionamento sem internet. Só mexe em caches que começam com `bancinha-`.

Ao publicar uma mudança, suba `VERSAO` em `js/app.js` e em `sw.js`, e dê `git pull` antes, porque o robô grava todo dia.

Fontes: Baloo 2 e Onest (SIL Open Font License).
