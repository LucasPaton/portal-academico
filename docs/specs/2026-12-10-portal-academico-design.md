# Portal Acadêmico — Design

Reescrita completa do antigo `portal_aluno` (PHP), mantendo o domínio e refazendo todo o resto.

## Intenção

Peça principal do portfólio do Lucas: mostrar que ele sabe projetar e entregar um sistema grande, seguro e bonito, do banco à tela, com testes, CI e demo pública. O projeto antigo tinha boas ideias de domínio (frequência, notas, turmas, questionários, retenção/LGPD), mas falhas graves (sem controle de papel no controlador, chave de IA exposta no navegador, sem CSRF, tabelas bagunçadas, instalação difícil). O código antigo não é reaproveitado; o domínio é.

Público de quem avalia: recrutador ou dev que abre o README, clica no link da demo e navega sem instalar nada; ou clona e roda com um comando.

## Objetivos

- Portal com três papéis: **admin**, **professor**, **aluno**, com permissões verificadas no servidor em toda ação e toda leitura (nada de confiar na tela).
- Domínio completo e coerente (módulos abaixo), com modelo de dados limpo.
- Visual moderno com **tema claro e escuro** (alternável).
- IA útil e segura (chamada só pelo servidor, chave nunca no navegador).
- **Demo online** (Vercel + Neon) com contas de teste e dados que se restauram sozinhos.
- **Rodar local com `docker compose up`** (app + PostgreSQL + seed).
- Testes automatizados e CI no GitHub com selo no README.

## Não-objetivos

- Não é um produto para uma escola real (sem multi-escola/multi-tenant, sem integração com sistemas oficiais).
- Sem app mobile nativo (o site é responsivo).
- Sem pagamento, matrícula financeira, chat em tempo real.

## Anti-objetivos (seria fracasso mesmo funcionando)

- Qualquer forma de um aluno ver ou alterar dados de outro aluno, ou de outra turma.
- Chave de IA ou segredo chegando ao navegador ou ao repositório.
- Demo que quebra porque um visitante apagou dados ou estourou a cota da IA.
- README que promete o que o código não faz (problema do projeto antigo).
- Crédito/coautoria de ferramentas em commits (regra do autor: só LucasPaton).

## Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| Laravel + React (Inertia) + MySQL | Continua em PHP, auth/permissões prontos | Lucas quer sair do PHP |
| **Next.js + TypeScript + PostgreSQL** (escolhida) | Um projeto só (tela + servidor), TypeScript no perfil, deploy natural na Vercel, IA no servidor | Auth e permissões montados com bibliotecas, não "de fábrica" |
| FastAPI (Python) + React | Puxa Python/IA | Dois projetos e duas linguagens para manter; deploy da demo mais trabalhoso |

Escolha do Lucas: Next.js + TypeScript, PostgreSQL, Docker; demo online + Docker local.

## Decisões do Lucas

- Stack: Next.js + TypeScript, PostgreSQL, Docker.
- Demo: online (Vercel + Neon) **e** local via Docker.
- Módulos: todos os listados abaixo, incluindo os acréscimos.
- Visual: modo claro = estilo "colorido acadêmico" (azul-marinho #1e3a5f na lateral, acento âmbar #f59e0b, cartões de indicador coloridos azul/verde/rosa, fundo creme #fdf8f3, cantos 12px); modo escuro = estilo "escuro moderno" (fundo #09090b, superfícies #111113, bordas #27272a, acento verde #34d399). Mesmo layout nos dois: barra lateral + conteúdo.
- IA: Grok (xAI) no lugar do Gemini.

## Módulos

1. **Cadastros (admin):** usuários (admin/professor/aluno), cursos, disciplinas, turmas (disciplina + professor + período), matrícula de alunos em turmas.
2. **Frequência:** professor registra aulas (data, conteúdo) e faz a chamada: presente / falta / falta justificada. Percentual por aluno, por turma.
3. **Notas:** avaliações por turma com peso; lançamento de notas; média ponderada; boletim do aluno. Situação (aprovado / recuperação / reprovado por nota após recuperação ou por falta) com regras configuráveis (média mínima e frequência mínima, padrão 7,0 e 75%).
4. **Trabalhos:** professor cria (enunciado, prazo); aluno envia arquivo; professor corrige (nota + comentário). Arquivos servidos só a quem tem direito.
5. **Questionários:** professor monta (múltipla escolha); aluno responde dentro do prazo; correção automática; estatísticas por questão.
6. **Comunicação:** fórum por turma (tópicos e respostas), avisos (geral ou por turma), materiais de aula (arquivo ou link).
7. **Retenção/LGPD:** arquivar usuário inativo e anonimizar dados após prazo configurável, preservando estatísticas agregadas.
8. **Painéis com gráficos:** por papel (admin: visão geral; professor: frequência e notas das suas turmas + alunos em risco; aluno: próprio desempenho).
9. **Calendário:** aulas, prazos de trabalhos e questionários.
10. **Boletim em PDF** para o aluno.
11. **Notificações no sistema:** novo trabalho, nota lançada, aviso, resposta no fórum.

### IA (servidor)

- **Tutor da turma:** aluno pergunta; resposta usa os materiais e avisos daquela turma como contexto.
- **Gerador de questões:** professor informa tema/quantidade; IA sugere questões de múltipla escolha que o professor revisa antes de salvar.
- **Alerta de risco:** cruza frequência e notas, aponta alunos perto de reprovar e gera um resumo explicativo para o professor. O cálculo de risco é determinístico (regras); a IA só redige a explicação.
- Provedor por variáveis de ambiente, formato compatível com OpenAI (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`). Padrão, inclusive na demo da Vercel: xAI Grok (decisão do Lucas). Funciona também com Groq/OpenRouter trocando só as variáveis.
- Limite de uso por usuário (ex.: N chamadas/dia) e timeout; sem chave configurada, os recursos de IA mostram aviso amigável e o resto do sistema funciona.

## Restrições

- TypeScript estrito em tudo.
- Toda autorização no servidor: cada leitura e escrita checa papel **e** vínculo (aluno matriculado na turma; professor dono da turma; admin pode tudo).
- Segredos só em variáveis de ambiente; `.env.example` no repo, `.env` ignorado.
- Senhas com hash forte; sem senha padrão fixa (admin cria usuário com senha temporária gerada e troca obrigatória no primeiro acesso).
- Interface em português do Brasil.
- Commits apenas como LucasPaton, sem coautoria de terceiros ou ferramentas.

## Demo pública

- Vercel (app) + Neon (PostgreSQL), planos gratuitos.
- Tela de login com botões "Entrar como admin / professor / aluno" (contas de demo).
- Dados de demonstração realistas (seed) e restauração automática diária (cron da Vercel ou GitHub Actions).
- Na demo, ações destrutivas de admin sobre as contas de demo ficam bloqueadas.
- Uploads na demo: armazenamento externo gratuito ou desativado com aviso — decisão do builder conforme o limite gratuito disponível.

## Local

- `docker compose up` sobe app + PostgreSQL, aplica migrações e seed.
- README com prints, GIF, link da demo, selo do CI, arquitetura e como rodar.

## Decisões de implementação (revisáveis)

Respostas às dúvidas da revisão do builder; o Lucas pode mudar qualquer uma.

1. **Login de demo:** existe só com `DEMO_MODE=true`. O Docker local vem com `DEMO_MODE=true` no `.env.example` (é ambiente de teste); em produção real ficaria desligado. As contas de demo têm senha aleatória no seed e o botão "Entrar como…" só funciona com a flag ligada.
2. **Arquivos:** uma camada de armazenamento única com dois destinos: pasta em volume no Docker e Vercel Blob (gratuito) na demo. Download sempre por rota autenticada que checa o direito (dono, professor da turma ou admin). Limite de tamanho e tipos permitidos (PDF, imagens, docx, zip). Trabalhos funcionam na demo.
3. **Contexto do tutor:** usa título, descrição e texto dos materiais (texto extraído de PDF; links só pelo título/descrição) e os avisos da turma, cortados num limite de tamanho e colocados direto no prompt. Sem embeddings/pgvector na v1.
4. **Regras de aprovação** (definidas pelo Lucas; configuráveis por curso, com estes padrões): média ≥ 7,0 aprovado; abaixo de 7,0 recuperação (não existe reprovação direta por nota). Após a recuperação: nota final = média entre média e prova de recuperação, aprovado se ≥ 5,0, senão reprovado por nota (critério pós-recuperação é decisão de implementação). Frequência < 75% das aulas **dadas** reprova por falta, independentemente da nota.
5. **Demo:** restauração diária apaga tudo e recria o seed. Bloqueio de ações destrutivas vale para as contas de demo e os dados do seed. IA na demo: limite por sessão/IP e um teto global diário.
6. **Anonimização:** irreversível; nome, e-mail e foto viram "Aluno #código"; notas, frequência e entregas continuam ligadas a esse registro anônimo para as estatísticas. Prazo padrão: 2 anos após arquivado. Roda por job agendado e por botão do admin.
7. **Notificações:** só dentro do sistema, carregadas ao abrir a página e atualizadas periodicamente. Sem e-mail, sem tempo real.
8. **Questionários:** uma tentativa por aluno; gabarito e nota aparecem depois do prazo; o professor escolhe se o questionário conta como avaliação no boletim (com peso).

## Deixado para o builder

- Bibliotecas específicas (ORM, auth, componentes, gráficos, PDF, validação), desde que: TypeScript, PostgreSQL, compatíveis com Vercel.
- Esquema exato das tabelas, seguindo os módulos acima.
- Estrutura de pastas e divisão em fases de entrega.
- Estratégia de testes (unidade para regras de nota/frequência/permissão; e2e para os fluxos principais de cada papel).
