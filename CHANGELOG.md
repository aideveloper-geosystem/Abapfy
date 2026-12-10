# Changelog

Todas as mudanças notáveis deste projeto serão documentadas neste arquivo.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Unreleased]

## [1.4.2] - 2026-12-10

### Correções

- Estimador de Esforço: a resposta do agente voltava como JSON cru no chat quando os cenários (`estimativas`) vinham ausentes, sem `total_horas` ou com valores inválidos. O parser agora reconhece a resposta pelos objetos identificados, trata cenários ausentes como zero e o app recalcula as horas com os parâmetros do cliente, exibindo os cards normalmente.

## [1.4.1] - 2026-12-03

### Ferramentas internas do Drive do cliente

- Os agentes do chat agora têm ferramentas internas sob demanda para navegar, buscar, ler e escrever diretamente no Drive do cliente selecionado (`EFs`, `Programas`, `DTECs` e áreas customizadas), sem precisar fixar uma pasta manualmente:
  - `workspace_list_tree` e `workspace_list_files` para explorar áreas, pastas, subpastas e filtrar arquivos por nome/caminho.
  - `workspace_search_files` e `workspace_read_file` para busca em lote e leitura paginada completa (incluindo recuperação automática de `.docx`/`.pdf` legados).
  - `workspace_create_folder` e `workspace_write_file` para criar pastas/subpastas e gravar ou atualizar documentações e códigos textuais (`.md`, `.txt`, `.abap`, `.cds`, `.sql`, `.json` etc.) com proteção contra sobrescrita acidental e arquivos binários.
- Leituras locais do Drive executam em paralelo (até 4 por rodada) e arquivos textuais atualizados aparecem imediatamente na pré-visualização do Drive.

### Interface do chat

- Composer do chat levemente ampliado para facilitar a leitura, com seletores alinhados sem cortes de texto (`Cliente`, `Agente`, `Conexão SAP`, `Complexa` e `Modelo`).
- Indicador de uso de contexto movido do input para o botão e a aba lateral **Contexto** (com exibição da regra de compactação automática e atalho `/compact`).
- Seletor de fluxo removido da barra do input (os fluxos seguem gerenciados pela aba **Fluxos** e **Configurações**).

## [1.4.0] - 2026-11-27

> Requer a migração `supabase/sql/048_private_chats_and_search.sql` aplicada no Supabase.

### Sessões privadas

- Todas as sessões, antigas e novas, são privadas. No botão direito do chat, o autor pode **Publicar** ou tornar privada; sessões publicadas aparecem na área de chats do cliente.
- Sessões publicadas por outra pessoa abrem somente para leitura, com a opção **Duplicar para continuar**.
- Arquivos gerados e salvos no Drive do cliente continuam visíveis aos membros do workspace.

### Cliente e pastas

- O novo chat pede apenas o cliente. Código ABAP é salvo em **Programas** e especificações em **EFs**; uma pasta compatível escolhida pelo usuário é respeitada.
- Correção: a escolha automática dos agentes de EF e DTEC não depende mais de uma área selecionada à mão.

### Busca

- Cliente → Sessões e Ctrl+K pesquisam no título e no texto das mensagens, sem diferenciar acentos, e mostram o trecho encontrado.
- A aba Sessões ganhou filtros por autor, período, publicadas e arquivadas, paginação e opção de desarquivar.

### Contexto

- Modelo guiado de Workbook, aviso para cliente sem Workbook e comando `/workbook` para sugerir acréscimos.
- Modo **Complexa**, com orçamento de contexto de pelo menos 128 mil tokens e trabalho em etapas.

## [1.3.0] - 2026-11-24

### Antigravity

- Nova aba **Integrações → Antigravity**: usa os modelos Gemini do Antigravity IDE com o login do próprio IDE. Ao ligar, o chat passa a usar só esses modelos e as APIs com chave ficam desativadas; agentes, skills, SAP ADT, MCP, arquivos e compactação de contexto continuam funcionando.
- A tela mostra o status do IDE, o plano, a cota restante por família com o horário de renovação e o uso do Abapfy na sessão.
- Detalhes e limitações em `docs/antigravity.md`.

## [1.2.2] - 2026-11-24

### Claude

- Correção: tarefas longas com Opus/Sonnet 5.5 não falham mais com `Invalid signature in thinking block`. Ao compactar resultados antigos o raciocínio assinado deixava de bater com o histórico; agora a API descarta só o bloco divergente (`prefix_mismatch_behavior: drop_block`) e a resposta continua.

## [1.2.1] - 2026-11-19

### Autorizações

- A autorização das ferramentas SAP ADT agora vale por conexão durante toda a sessão do chat, sem repetir o pedido por agente ou por ferramenta.
- Servidores MCP autorizados ficam lembrados até o app fechar; o tempo de espera do cartão de confirmação passou de 2 para 10 minutos.
- Correção: a autorização SAP não expira mais no meio de relatórios longos (timer fixo de 10 minutos trocado por inatividade de 45 minutos).

### Agente com ferramentas

- Leituras SAP somente de consulta rodam em paralelo (até 4) e leituras idênticas são reaproveitadas do cache.
- O agente passa a escrever o resultado de cada item conforme as ferramentas respondem, em vez de falar só no final.
- Correção: os trechos já exibidos não somem mais quando a resposta final chega; o fechamento é acrescentado depois deles.
- Registro automático compacto de cada leitura SAP e checkpoint com `append`, para não perder contexto em tarefas longas.

## [1.2.0] - 2026-11-16

### Google Gemini

- Novos modelos no catálogo: Gemini 4 Carbon, Gemini 4 Argon, Gemini 4 Hydrogen e Gemini 3.8 Flash. Exige a migração `047_gemini_4_models.sql`.
- O Gemini 3.6 Flash passa a indicar na descrição que será descontinuado em 19/11/2026. Continua habilitado.
- Preços dos modelos Gemini 4 e do 3.5 Flash-Lite nos seeds do Admin (bancos já existentes: ajustar na tela de Preços).
- Correção: respostas em streaming do Gemini com várias partes por trecho não perdem mais texto, e partes de raciocínio ficam fora da resposta.
- Correção: ferramentas (MCP, SAP ADT) com schemas JSON completos não geram mais erro HTTP 400 no Gemini. O schema é filtrado só para o Gemini; Claude e OpenAI não mudam.

### Roteamento de agentes

- Se o router não escolher agente, os módulos EFs e DTECs usam o agente padrão (`ef_consultant` e `dtec_consultant`), mantendo a geração do Word da EF.
- Falhas do router passam a ser registradas no console (`[router]`).

## [1.1.1] - 2026-11-13

### Tarefas em grupo

- Quadros de tarefas compartilhados por workspace, com cliente e projeto opcionais e membros escolhidos entre as pessoas do workspace. O quadro pessoal continua igual.
- Responsável por pessoa, botão Assumir atômico (só a primeira pessoa leva), Liberar e filtros Minhas e Sem responsável.
- Atualização em tempo real, pessoas online e quem está vendo cada card.
- Histórico do quadro e da tarefa, e comentários por tarefa.
- Exige a migração `044_shared_task_boards.sql`. Detalhes em `docs/tarefas-em-grupo.md`.
- Mover uma tarefa pessoal para um quadro em grupo, preservando subtarefas e sessões (migração `045_move_task_to_board.sql`).

### Biblioteca de padrões por cliente

- Atalho **Aprovar** nos blocos ABAP do chat: o código aprovado é guardado na biblioteca do cliente e uma cópia vai para a pasta "Padrões aprovados" do drive.
- O agente recebe os padrões aprovados mais relevantes do cliente a cada pedido e passa a seguir nomenclatura, tratamento de erros e BAPIs já usados.
- Aba **Padrões** na página do cliente para buscar, editar, revogar e excluir.
- Exige a migração `046_client_code_patterns.sql`. Detalhes em `docs/biblioteca-de-padroes.md`.

## [1.1.0] - 2026-11-12

### Workspaces e papéis

- Novo conceito de workspace: reúne pessoas, clientes e o drive compartilhado. Papéis: proprietário, administrador e membro.
- Quem entra sem workspace cria o seu ou pede para entrar com o código de um existente; proprietário ou administrador aprova ou recusa o pedido.
- Tela Workspace com código de entrada, pedidos pendentes, membros, alteração de papéis e remoção. O proprietário é o único que muda papéis; o último proprietário não sai nem é rebaixado.
- Clientes pertencem a um workspace. Projetos, sessões, arquivos do drive e conhecimento de projeto herdam essa fronteira por RLS: ninguém lê ou escreve conteúdo de outro workspace.
- Usuários existentes são migrados para o workspace "Geral" preservando a hierarquia: MASTER vira proprietário, ADMIN vira administrador e os demais viram membros. Os papéis globais (`app_roles`) seguem valendo para catálogos, chaves de IA e notícias.
- Antes de aplicar a migração 041 o app continua funcionando no modo anterior, sem a tela de workspace.

### Permissões por papel e tela de Clientes

- Matriz por papel no workspace, aplicada por RLS e gatilhos (migração 043): o proprietário faz tudo; o administrador cria e edita, mas não exclui nem move para a lixeira; o membro lê e envia arquivos. Só o proprietário remove pessoas.
- Clientes podem ser arquivados (proprietário e administrador) e favoritados por usuário.
- Tela de Clientes reorganizada: catálogo em tabela ou grade com ordenação, chips de filtro, busca, "Nova sessão" por cliente e página do cliente com abas Visão geral, Drive, Projetos e Sessões. Novo cliente em fluxo curto, com módulos e cópia opcional de workbook.
- A interface mostra o selo do papel e esconde ações sem permissão; o banco recusa mesmo se a interface for contornada.

### Interface

- Novo visual dark estilo macOS (padrão) e tema claro, ambos por tokens CSS. Os temas SAP Horizon e Quartz foram removidos; preferências salvas viram o tema escuro ou claro equivalente.
- Sidebar redesenhada: Nova sessão, Pesquisa, Projetos, Clientes e Fluxos; Tarefas, Skills, Agentes e Notícias ficam em "Mais". Sessões agrupadas por cliente.
- Pesquisa em paleta de comandos (Ctrl+K) sobre sessões, projetos e clientes.
- Menu do perfil na base da sidebar: Configurações, Uso, Workspace, Changelog e Sair.
- Painel de contexto acoplado à direita: sessão (cliente, módulo, projeto, agente), ambiente SAP, contexto em %, conectores (skills e MCP) e arquivos. Abre e fecha lembrando a escolha.
- Nova sessão redesenhada: glifo pixel discreto, saudação curta, caixa de texto grande com a barra de controles logo abaixo (cliente/módulo, agente, anexar e conexão SAP à esquerda; contexto, modelo, microfone e envio à direita) e lista discreta de ações rápidas e sessões recentes, no lugar do logo grande e da grade de cartões.
- Animações curtas e discretas, desligadas para quem prefere movimento reduzido.

### Banco de dados

- Aplicar `041_workspaces.sql`, `042_abapfy_themes.sql` e `043_workspace_role_permissions.sql` no Supabase, nessa ordem. Todas podem ser reexecutadas.

### Banco de dados

- Aplicar no Supabase, nesta ordem: `041_workspaces.sql`, `042_abapfy_themes.sql` e `043_workspace_role_permissions.sql`. Versões anteriores do aplicativo perdem a gravação de tema e contas novas só enxergam dados depois de entrar em um workspace; atualize o aplicativo antes de cadastrar novos usuários.

## [1.0.11] - 2026-11-12

### Roteamento e agentes

- Roteador mais preciso: escolhe o agente pela ação pedida e não pelas palavras citadas. Ler/entender uma EF existente e programar a partir dela vai para o Abaper; explicar código vai para análise de código, não para consultoria.
- O roteador passa a receber o pedido escrito, os nomes dos anexos e trechos limitados de anexos, pasta e workbook.
- Catálogo consolidado: o Abaper absorve o Editor e ganha modos de editar, explicar/depurar e ler EF; o Revisor ABAP absorve o Performance Analyzer e escolhe o formato (achados ou performance) pelo pedido; o Consultor SAP vira o consultor universal de dúvidas. Editor e Performance Analyzer ficam desativados, sem remoção.
- Skills: apenas SAP ABAP, ABAP CDS e SQLScript vêm ligadas por padrão; as demais são opcionais. Preferências já salvas são mantidas.

### MCP e SAP ADT

- SAP Docs e SAP ABAP são globais para todos os usuários e agentes. O SAP ABAP só entra nas conversas depois que o usuário informa o próprio perfil SAP.
- Os demais MCPs são pessoais: cada usuário cadastra, ativa e configura os seus. Fim da gestão de MCP por usuário e dos vínculos por agente.
- As conexões SAP ADT passam a registrar a conta proprietária e recusam arquivos de outra conta.

### Banco de dados

- Aplicar as migrações `038_user_managed_mcp.sql`, `039_consolidate_default_agents.sql` e `040_merge_performance_into_code_review.sql` no Supabase.

## [1.0.10] - 2026-11-03

### Fluxos de agentes e hooks

- Fluxos avançados opcionais, ativados e selecionados manualmente no chat; o fluxo padrão permanece disponível.
- Nova área Fluxos na sidebar para criar, duplicar e organizar equipes, orquestrador, etapas, hooks e limites por fluxo. Configurações reúne as preferências gerais.
- Modelos, provedores, esforço, instruções e acesso às ferramentas configuráveis por agente, com execução paralela limitada e consolidação pelo orquestrador.
- Etapas ordenadas, contexto independente por especialista, cancelamento, resultados parciais e contabilização das delegações e do consumo.
- Oito hooks prontos para planejamento, escopo, evidências, revisão e conferência de alterações, com personalização por fluxo.
- Aviso de maior consumo de tokens e custo ao habilitar ou utilizar fluxos avançados.

### Interface

- Configurações reorganizadas com navegação lateral e pesquisa.
- Atividades do chat compactas, animações mais discretas e detalhes técnicos recolhidos.
- Editor de fluxos separado em abas, com rodapé de salvamento fora da área de rolagem e espaçamento revisado.

### SAP ADT e recuperação de ferramentas

- Leituras ADT não solicitam confirmação; a autorização das operações que exigem consentimento vale para a sessão, respeitando as permissões e a conexão selecionada.
- Recuperação de chamadas locais com prefixo SAP e retorno estruturado para ferramentas desconhecidas, preservando a investigação em andamento.
- Tipos compostos de objetos aceitos na pesquisa e resolução de includes referenciados por fontes já consultadas, usando a navegação ADT.
- Includes consultados passam a integrar o contexto de leitura; o resolvedor foi validado com respostas simuladas e ainda depende de validação no SAP real.

### Compatibilidade

- Nenhuma nova migração de banco é necessária. A configuração anterior de fluxo é preservada na biblioteca local da conta.
- Diretórios temporários de testes e publicação deixam de aparecer como arquivos versionáveis.

## [1.0.9] - 2026-10-29

### Sessões e recuperação automática

- Corrigido o encerramento da sessão após falhas temporárias como Claude Overloaded. O chat tenta recuperar a chamada ao modelo, com espera progressiva e até cinco novas tentativas, mantendo o progresso e os resultados das ferramentas.
- A resposta final produzida durante o trabalho é utilizada diretamente, evitando uma segunda geração que reprocessava o mesmo contexto.
- Continuação de pausas do provedor e respostas longas, com preservação dos blocos de raciocínio e ferramentas. O contexto de trabalho pode ser reorganizado automaticamente durante a execução.
- Cancelamento também interrompe a espera por uma nova tentativa. Operações de ferramentas já executadas não são repetidas para recuperar a conexão; gravações SAP incertas continuam exigindo conferência.
- Atividades interrompidas ou com pendências deixam de aparecer como concluídas. Progresso e posições de leitura ficam disponíveis para retomar a tarefa.

### Arquivos do cliente

- Texto extraído integral, com catálogo paginado, busca literal e leitura por partes dos arquivos da pasta selecionada e suas subpastas, sem os cortes fixos anteriores de 60 mil caracteres por arquivo e 120 mil por pasta.
- Recuperação de extrações antigas a partir do original armazenado, automaticamente durante a leitura ou pela ação Recuperar texto completo. Arquivos sem original disponível apresentam diagnóstico para reenvio.
- Leituras informam revisão, linhas e continuação. Anexos completos permanecem no histórico e são consultados sob demanda, com isolamento por conta, cliente, módulo e pasta.

### Desenvolvimento SAP ADT

- Navegação pelas fontes e includes retornados pela estrutura do objeto, com seleção da fonte para leitura, proposta, edição e validação.
- Propostas e gravação de várias substituições independentes na mesma fonte, sob revisão, hash, request/tarefa e lock. Alterações ambíguas ou sobrepostas são rejeitadas.
- Quando autorizada, a checagem de sintaxe acompanha o salvamento da versão inativa. A ativação confere as fontes inativas do objeto e permanece uma operação aprovada separadamente.
- Diagnóstico de permissões e conflitos mais claro, preservando a conexão SAP selecionada e as autorizações por agente.

### Compatibilidade e validação

- Nenhuma nova migração de banco é necessária. Conexões e permissões SAP existentes são preservadas.
- 186 testes automatizados, typecheck, lint e build local verificados; teste em desenvolvimento confirmado pelo usuário. Operações ADT continuam sujeitas aos serviços e autorizações do ambiente SAP.

## [1.0.8] - 2026-10-23

### Especificações Funcionais

- Modelo Word com campos guiados e instruções para preencher EFs Simples, Técnicas e Avançadas, preservando fontes, cores, tabelas, logotipo e layout do cliente. Template revisado disponível em `output/ef-template/default.docx` para substituição na pasta EF/EFs do cliente.
- Conteúdo organizado por seção, com resumo, escopo, regras, critérios de aceite, testes, riscos, premissas e dependências. Autor autenticado, cliente, módulo e data de emissão preenchem os campos correspondentes.
- Estimativas calculadas pela aplicação com a mesma lógica do agente de estimativa, usando os parâmetros do cliente e a classificação dos objetos da EF. Parâmetros ausentes ou ambíguos deixam a estimativa pendente, sem inventar horas.
- Geração e novas tentativas preservam os parâmetros capturados e o destino selecionado no Drive. Corrigida a preservação das tabulações do modelo para manter o arquivo editável e compatível com o Word.

### Contexto do chat

- Painel com cartões expansíveis de Ambiente, Contexto e Conectores, incluindo a conexão SAP selecionada, detalhamento estimado do consumo de contexto, skills e MCPs vinculados à sessão.
- Indicador de orçamento de contexto, informações de compactação e ação para compactar a conversa.
- Workbook base da Farmativa documentado para SAP S/4HANA 2023 e ADT, com padrão de cabeçalho e boas práticas ABAP.

### Publicação

- Workflow incorpora a recuperação de releases por tag e usa runner macOS Intel para gerar os instaladores universais. Mantida uma única etapa de publicação após os builds das três plataformas.
- Nenhuma nova migração de banco é necessária. O modelo Word dos clientes deve ser substituído para habilitar os novos campos guiados.

## [1.0.7] - 2026-10-21

### Integração SAP ADT

- Conexões SAP privadas por conta e computador, gerenciáveis por qualquer usuário em Configurações > Integrações, com senha protegida pelo sistema operacional.
- Seletor de conexão/ambiente no chat. Cada mensagem disponibiliza ao agente somente a conexão escolhida; Sem conexão SAP desativa o acesso.
- Pesquisa de objetos, leitura paginada de fontes ativas/inativas e consultas de tabelas com filtros e limites.
- Edição sob lock, criação e ativação de objetos, where-used, sintaxe, ABAP Unit, ATC, gerenciamento de requests e debug interativo do próprio usuário.
- Permissões individuais por conexão/agente; operações sensíveis exigem aprovação e continuam sujeitas às autorizações do SAP. As permissões avançadas começam desativadas.
- Removidos o computer use SAP GUI, a captura automática de janelas e os canais de mouse/teclado. O acesso SAP passa a utilizar ADT.

### Organização do workspace

- Sidebar com Meus chats, Equipe e Todos, autor destacado conforme o tema, cliente e busca por nome/autoria. Carregamento separado impede que a atividade da equipe esconda os próprios chats recentes.
- Clientes e módulos exibem criador e data. Catálogo e conteúdo têm filtros de autoria; chats antigos do módulo podem ser carregados em páginas adicionais.
- Exclusão de projetos com confirmação: preserva chats, tarefas e arquivos do cliente, remove o vínculo com o projeto e exclui os documentos da sua base de conhecimento.

### Compatibilidade e validação

- Nenhuma nova migração de banco é necessária. Conexões e senhas SAP não são sincronizadas entre computadores.
- Conteúdo SAP consultado pode ser enviado ao provedor de IA da conversa. Operações avançadas dependem dos serviços ADT disponíveis e devem ser validadas no ambiente de desenvolvimento.
- CI executa toda a suíte de testes atual, incluindo isolamento das conexões, políticas ADT, organização dos conteúdos e exclusão de projetos.


## [1.0.6] - 2026-10-21

### Especificações Funcionais

- Escolha entre EF Simples, Técnica e Avançada. Quando o tipo não estiver definido na demanda, o agente pergunta antes de gerar; a opção Avançada inclui exemplos ABAP de apoio.
- Documentos Word com parágrafos espaçados, subtítulos, tabelas estruturadas, blocos de código monoespaçados e fluxos de etapas editáveis, conforme o conteúdo e o tipo escolhido.
- Corpo das seções extensas sem herdar o negrito do modelo, com orientação para preencher todos os campos aplicáveis, incluindo escopo, motivo da mudança, riscos e critérios de aceite.
- Corrigida a leitura e edição de textos em caixas de texto da capa e dos cabeçalhos, preservando formas, efeitos, logotipos e versões alternativas de compatibilidade do Word.
- Preenchimento automático dos placeholders explícitos de nome do projeto, inclusive quando uma ocorrência é omitida pelo agente.
- Respostas estruturadas e perguntas de esclarecimento aceitam blocos com quebras de linha Windows e Unix.

### Compatibilidade

- Mantido o uso do modelo DOCX do cliente e o salvamento na pasta selecionada. Nenhuma nova migração de banco é necessária.
- Arquivos já salvos permanecem disponíveis. Respostas pendentes geradas com a identificação antiga dos parágrafos exigem uma nova geração para evitar aplicação em campos incorretos.

## [1.0.5] - 2026-10-15

### Controle SAP

- Recuperação de foco da janela SAP com nova tentativa de ativação e conexão temporária das filas de entrada do Windows, mantendo a conferência de processo, captura, geometria e foco antes de enviar entrada.
- Removida a espera fixa por caractere para reduzir a latência de digitação; ações com resultado incerto continuam sem repetição automática.

### Clientes e arquivos ABAP

- Parâmetros de produtividade de cliente compartilhados: ADMIN e MASTER editam; usuários comuns consultam, com restrição na interface e no banco.
- Códigos ABAP concluídos no chat são salvos automaticamente em arquivos .abap no cliente, área e pasta da sessão, preservando arquivos existentes e apresentando falhas no chat.
- Pastas vazias podem receber novas entregas e a edição de um fator preserva os demais valores do cliente.

### Tarefas pessoais

- Kanban com cliente, área e pasta do drive, identificação do cliente nos cards e filtro por cliente.
- Tarefas e subtarefas podem iniciar novas sessões do agente com contexto e checklist; a sessão fica vinculada para reabertura. A conclusão permanece manual.
- Preservado o isolamento das tarefas por usuário, inclusive para administradores.

### Banco de dados e validação

- Aplicar as migrations 036_shared_client_parameters.sql e 037_personal_task_sessions.sql, nesta ordem. A migration 037 inclui a correção dos delimitadores das funções PL/pgSQL.
- A migration 036 mantém as cópias antigas dos parâmetros; em caso de divergência, prioriza MASTER, ADMIN e depois a atualização mais recente. Revise os valores compartilhados após a migração.
- A atualização desktop não aplica migrations automaticamente. Os fluxos autenticados de banco/drive e o foco no SAP real precisam de validação no ambiente de uso.

## [1.0.4] - 2026-10-09

### Catálogo SAP e embeddings

- Busca híbrida de BAdIs e BAPIs no Enhancement Finder, com candidatos, evidências e atividade da ferramenta visíveis no chat.
- Catálogo Windows com 11.685 objetos, índice pronto, EmbeddingGemma 2 e runtime CPU incluídos na atualização: usuários não precisam configurar nem indexar.
- Administração de embeddings disponível para MASTER/ADMIN, com importação, indexação CPU/Vulkan e preparação do pacote da atualização.
- Integridade do pacote verificada por checksum e validação dos arquivos, modelo, dimensões, DLLs e licenças. Vetores consultados localmente, sem consultas ao Supabase.
- Recomendações de enhancements com apresentação estruturada e distinção entre evidência do catálogo e adequação técnica.

### Contexto e chat

- Compactação automática de contexto pelo router, comando `/compact`, animação no fluxo e configurações personalizáveis em Features.
- Histórico original preservado; falhas e cancelamentos não substituem o contexto por um resumo incompleto.
- Input mais compacto e indicador circular de uso do contexto.
- Ctrl+V de capturas com prévia removível e envio multimodal a Claude, OpenAI e Gemini. Até três imagens por mensagem; PNG, JPEG e WebP também disponíveis no seletor de arquivos.
- Ditado no Windows pelo botão de microfone ou Win + H. Whisper e configuração de áudio local removidos.

### Limites desta versão

- Catálogo de embeddings e ditado nativo distribuídos no Windows; o painel Win + H utiliza o serviço de ditado do Windows.
- Capturas anexadas ficam em memória durante a sessão; os bytes não são persistidos no Supabase e precisam ser reenviados após reiniciar o aplicativo.
- O catálogo acrescenta aproximadamente 321 MiB à atualização Windows. Mudanças da base entram em uma nova release.

## [1.0.3] - 2026-10-07

### Router de IA

- Roteamento de agentes e skills atualizado para Claude Haiku 5.5, com esforço baixo e thinking adaptativo.
- Orçamento de 2.048 tokens incluindo thinking e leitura da resposta por blocos de texto.
- Recusas, truncamento, JSON inválido e falhas de rede mantêm o fluxo sem seleção automática; skills válidas são únicas e limitadas a cinco.
- Reconhecimento do Haiku 5.5 nos parâmetros Claude sem ativar fallback server-side incompatível.
- Testes de regressão do router incluídos na validação da release.

### Configuração necessária

- Aplicar a migração Supabase 035 após 034 antes de usar o novo router. Ela cadastra o Haiku 5.5 e preserva a habilitação e os bloqueios por usuário do router anterior. O aplicativo não executa migrações automaticamente.

## [1.0.2] - 2026-10-06

### Clientes

- Modais de clientes, módulos e pastas renderizados em uma camada própria, com interação de texto habilitada e proteção contra arraste da janela.
- Erros de salvamento exibidos dentro do modal e bloqueio de envios duplicados durante a operação.
- Exclusão de clientes disponível para MASTER e ADMIN, com confirmação e verificação de conteúdo vinculado. Clientes com arquivos, inclusive na lixeira, chats ou projetos não podem ser excluídos antes da remoção ou transferência desse conteúdo.
- Criação de clientes informa quando a sessão expirou, evitando fechamento do formulário sem salvar.
- Testes de regressão para criação, permissões e exclusão segura de clientes.

## [1.0.1] - 2026-10-06

### Interface de IA

- Adaptação do catálogo Beautiful UI ao SAP Fiori Horizon: atividade recolhível, contexto em cards, sugestões SAP, comandos de prompt e fontes agrupadas.
- Cards opcionais de recomendação, indicadores, fluxos, tabelas filtráveis e comparações de campos nas respostas livres, com validação de formato e evidências.
- Cópia de respostas, ações sobre trechos selecionados e comparação de código com números de linha e diff.
- Busca e recolhimento da navegação; lista de tarefas com busca, filtros por status e contagem.
- Confirmação explícita de opções de esclarecimento, resumo de ajustes da IA e prévia efêmera da tela SAP consultada.
- Contratos especializados e autorizações de ferramentas preservados; detalhes da cobertura em `docs/ai-interface-1.0.1.md`.

### Documentos e contexto SAP

- Geração de EF com modelos DOCX do drive do cliente, preservação das partes não editadas, salvamento compartilhado e abertura do documento gerado.
- Respostas técnicas e de customizing com apresentação estruturada; melhorias nos cards de estimativa.
- Refinamentos na captura e no controle nativo do SAP GUI, no acompanhamento das ações e nas regras de autorização.

### Migração para a empresa

- Publicação e canal de atualização das novas instalações apontam para `aideveloper-geosystem/Abapfy`.
- Build configurada com o Supabase da empresa; banco, usuários e arquivos migrados, preservando IDs e permissões.
- SMTP e recuperação de senha por e-mail permanecem pendentes de configuração no novo Supabase.
- Instalações anteriores ainda consultam o canal de atualização antigo e precisam instalar esta versão para passar ao novo canal.

## [1.0.0] - 2026-09-29

Primeira versão pública estável do Abapfy.

### Destaques

- Workspace desktop para equipes SAP organizado por cliente e módulo, com chats persistentes, drive compartilhado, projetos, tarefas, agentes e skills.
- Modelos OpenAI, Gemini e Claude autorizados por usuário; integrações MCP e contexto SAP GUI conforme a configuração do ambiente.
- Modal de configurações ampliado, com busca e seções organizadas. A nova aba Perfil reúne dados da conta, métricas de uso, atividade diária, conversas recentes e modelos utilizados.
- Aba Aparência com prévias dos temas SAP Horizon/Quartz e opções de alto contraste.
- Seletor de modelos refinado, com modelo ativo em destaque e controle de esforço para modelos Claude compatíveis. O nível Máximo exibe um efeito visual breve, respeitando a preferência de movimento reduzido.
- Marca mantida no cabeçalho da janela, com navegação lateral mais limpa.

### Configuração necessária

- O aplicativo não aplica migrações Supabase automaticamente. Administradores devem manter o projeto conectado atualizado conforme `supabase/README.md`, inclusive as migrações 032–034 para recursos introduzidos na versão anterior.

## [0.3.15] - 2026-09-29

### Adicionado

- Suporte aos modelos Claude Opus 5.5 e Sonnet 5.5 (migração `032`): thinking adaptativo sempre ativo, effort enviado explicitamente, novo nível de effort "Máximo" e fallback automático do servidor quando o modelo recusa por política de segurança.
- Animação "Pensando" durante o raciocínio do Claude, com contador e resumo recolhido em "Pensou por Xs", aberto somente ao clicar; o resumo fica salvo com a mensagem (migração `033`).
- Pesquisa web restrita à documentação SAP e leitura de links colados na conversa, com atividade no chat e fontes citadas ao fim da resposta.
- Painel de Inteligência Artificial redesenhado, com resumo e abas para provedores, comportamento, ferramentas e catálogo. Effort padrão, exibição do raciocínio e ferramentas cobradas à parte são configurados por usuário (migração `034`); as ferramentas pagas vêm desligadas por padrão.
- Verificação automática de atualizações ao abrir o app e a cada 4 horas, com aviso para baixar e reiniciar sem passar por Configurações → Atualizações.

### Alterado

- Cache de prompt automático nas chamadas ao Claude, reaproveitando agente, skills e histórico entre mensagens da mesma conversa e entre rodadas dos loops de ferramentas.
- A ação de controle do SAP GUI usa validação estrita de schema no Claude.

### Corrigido

- Modelos Claude legados (como Haiku 4.5) não recebem mais parâmetros de thinking e effort que eles não aceitam.
- Recusas do Claude aparecem como aviso legível no chat e no controle SAP, em vez de encerrar a resposta em silêncio.
- Os loops de ferramentas dos modelos 5.5 reservam espaço para o raciocínio antes da chamada da ferramenta.

## [0.3.14] - 2026-09-28

### Adicionado

- Gerenciador MCP por usuário com catálogo SAP/UI5/CAP/Fiori/SAP Developers/GitHub/Playwright, cadastro e importação de servidores HTTP ou stdio, vínculos por agente e inspeção de ferramentas, recursos e prompts.
- Parâmetros locais por conta em JSON; valores de ambiente e headers são protegidos pela criptografia do sistema operacional.
- Contexto visual SAP GUI em seção própria, com detecção de janela por processo, prévia, imagem efêmera no chat, skill nativa e atividade animada.
- Controle opcional da janela SAP GUI por clique, texto e teclas básicas, com autorização por ação ou permissão local persistente, nova captura após cada passo e limite de ações por mensagem.

### Corrigido

- Preset SAP Docs usa HTTPS; chamadas MCP com resultado incerto não são repetidas automaticamente.
- Servidores stdio exigem confirmação antes de qualquer operação e são encerrados ao sair da conta.
- O cadastro de presets MCP envia somente as colunas existentes em `mcp_servers`.
- A digitação no controle SAP usa a estrutura `INPUT` completa exigida pelo Windows; falhas nativas aparecem como mensagens legíveis no chat, sem XML do PowerShell.

## [0.3.13] - 2026-09-28

### Adicionado

- O Dtec entrega documentação técnica em PDF com seções organizadas, visualização paginada no
  aplicativo e opção de download.
- MASTER e ADMIN podem editar nome, descrição e instruções dos agentes disponíveis na própria
  conta e ativar ou desativar agentes padrão ou importados. A indisponibilidade é respeitada
  no roteador, na escolha de novas sessões e nos envios de conversas anteriores.

### Corrigido

- O contexto escolhido no drive informa quantos arquivos foram incluídos e avisa quando o limite
  omite parte do conteúdo; solicitações encerradas sem resposta exibem erro claro.
- O streaming aceita separadores SSE com CRLF e informa erros enviados pelo provedor.
- O campo de mensagem cresce com o texto e passa a rolar ao atingir a altura máxima.
- A leitura de PDFs usa a distribuição compatível do PDF.js com o Electron; o visualizador do
  Dtec abre em um modal amplo acima de toda a interface.

### Configuração necessária

- Aplicar `supabase/sql/031_agent_management.sql` após a migração 030 para persistir edição e
  ativação de agentes por MASTER/ADMIN. Publicar os instaladores não executa SQL no Supabase.

## [0.3.12] - 2026-09-25

### Adicionado

- Catálogo de modelos de IA no Supabase: master e administradores podem cadastrar, editar,
  desativar e bloquear modelos por usuário. A seleção no aplicativo respeita essas regras.
- Portal Notícias com leitura e curtidas para usuários comuns; master e administradores podem
  publicar e editar artigos em Markdown e criar ou refinar o texto com a IA configurada.

### Corrigido

- Upload colaborativo do drive com validação do caminho cliente/módulo em função restrita;
  mensagens de erro distinguem validação, Storage e registro do arquivo.
- Políticas do Storage usam o caminho correto do objeto nas verificações de upload e limpeza.

### Configuração necessária

- Aplicar as migrações `supabase/sql/026_ai_model_catalog.sql` até
  `supabase/sql/030_client_drive_upload_check.sql` em ordem. A publicação do aplicativo
  não executa SQL automaticamente. O upload foi confirmado após a migração 030.

## [0.3.11] - 2026-09-24

### Adicionado

- Master e administradores podem selecionar usuários na aba Inteligência Artificial para
  provisionar chaves de API, ativar integrações MCP e vincular agentes. Usuários comuns
  consultam as integrações disponíveis e escolhem o modelo padrão.
- Nova marca Abapfy alinhada ao Horizon nas telas do aplicativo e nos ícones dos pacotes
  Windows, macOS e Linux.

### Segurança

- A migração `supabase/sql/025_admin_ai_integrations.sql` restringe a gravação de chaves e
  integrações a MASTER/ADMIN no banco. Administradores consultam apenas o estado das chaves
  de outras contas, sem receber os segredos.

### Configuração necessária

- Aplicar a migração 025 no Supabase após as migrações 021–024 para ativar a nova hierarquia
  de acesso. A publicação do aplicativo não aplica migrações automaticamente.

## [0.3.10] - 2026-09-24

### Corrigido

- Reúne os instaladores Windows, Linux e macOS em uma única release pública, criada após as
  três builds concluírem. O pacote macOS é universal para Intel e Apple Silicon.
- Inclui as melhorias de login, persistência, saída, marca GeoSystem e recuperação de senha
  introduzidas na versão 0.3.8. O envio do código requer o SMTP e o template documentados em
  `supabase/email-templates/README.md`.

## [0.3.9] - 2026-09-24

### Corrigido

- Publica os quatro pacotes da versão em sequência para evitar releases duplicadas e artefatos
  divididos entre elas. Inclui as melhorias de autenticação, recuperação de senha e marca da
  versão 0.3.8.

## [0.3.8] - 2026-09-24

### Adicionado

- Recuperação de senha por código enviado ao e-mail, com verificação e definição da nova senha
  dentro do aplicativo.
- Template de recuperação GeoSystem - Abapfy com nome e empresa quando disponíveis nos
  metadados da conta.

### Corrigido

- Login com erro permanece na tela de entrada e exibe a mensagem; a tela principal exige
  sessão autenticada e o botão Sair retorna ao login.
- Header e tela de abertura exibem a marca GeoSystem em duas cores.

### Configuração necessária

- O envio do código depende da ativação do SMTP personalizado e da instalação do template
  `supabase/email-templates/recovery.html` no projeto Supabase.

## [0.3.6] - 2026-08-31

### Corrigido

- Injeta a configuração pública do Supabase no renderer durante as builds de release,
  evitando que o aplicativo instalado abra em uma janela branca.
- Interrompe a compilação quando a URL ou a chave anônima do Supabase não estiverem
  configuradas, impedindo a publicação de instaladores inválidos.

## [0.3.5] - 2026-08-31

### Corrigido

- Substitui os usos de `__dirname` no processo principal por caminhos derivados de
  `import.meta.url`, permitindo iniciar corretamente o bundle ES module instalado.

## [0.3.4] - 2026-08-31

### Corrigido

- Atualiza o gerador NSIS para eliminar a violação de acesso em `System.dll` que encerrava
  instalações por usuário logo após a escolha de "somente para mim" no Windows.
- Restringe o pacote desktop aos artefatos compilados e recursos necessários, evitando a
  inclusão de caches, arquivos de ambiente, fontes auxiliares e dependências já incorporadas
  ao bundle do processo principal.

## [0.3.3] - 2026-08-28

### Corrigido

- Incorpora todas as dependências JavaScript do processo principal ao bundle, eliminando
  falhas sequenciais de módulos transitivos ausentes em instalações geradas com pnpm,
  incluindo `cross-spawn` e `fs-extra`.

## [0.3.2] - 2026-08-28

### Corrigido

- Impede que o instalador atualize apenas o registro do Windows enquanto processos de uma
  versão anterior ainda mantêm `abapfy.exe` e `app.asar` bloqueados.
- Adota o instalador assistido da versão legacy, permitindo confirmar o diretório e exibindo
  uma orientação clara para fechar o Abapfy antes de substituir os arquivos.

## [0.3.1] - 2026-08-28

### Corrigido

- Incorpora o runtime do cliente MCP ao processo principal para impedir a falha
  `ERR_MODULE_NOT_FOUND` de `cross-spawn` ao abrir o aplicativo instalado.
- O Agente de Especificação Funcional volta a gerar o Word a partir do modelo base,
  inclusive quando a resposta do provedor vier em Markdown em vez do JSON esperado.
- Preenche o campo de consultor e preserva o espaçamento do texto justificado no documento EF.

## [0.3.0] - 2026-08-22

### Adicionado

- Base de conhecimento por projeto com documentos versionados, recuperação semântica via
  `pgvector`, fallback textual, RLS e fontes com confiança no contexto do agente.
- Seletor de ambiente SAP no composer, persistido por chat e enviado ao roteador e ao agente.
- Kanban avançado com colunas configuráveis, calendário, labels, módulo, responsável,
  projeto/chat, dependências, esforço, lembretes, recorrência e criação assistida por IA.

### Alterado

- Interface adota SAP Morning Horizon claro como padrão e oferece Evening Horizon, Quartz e
  variantes de alto contraste nas configurações.

## [0.2.1] - 2026-08-22

### Corrigido

- Inclui `cross-spawn` como dependência direta do aplicativo para impedir a falha `ERR_MODULE_NOT_FOUND` ao iniciar o processo principal após a instalação.
- Publica releases geradas por tag diretamente como release final do GitHub, em vez de deixá-las como rascunho invisível ao atualizador.

## [0.2.0] - 2026-08-22

### Adicionado

- Quadro pessoal de tarefas Kanban com prioridades, prazos, ordenação por arrastar e soltar e checklist de subtarefas.
- Painel de contexto da sessão com arquivos anexados, agente ativo, skills carregadas e servidores MCP vinculados.
- Seletor de agente no composer, mantendo o modo Automático e permitindo fixar um agente antes da primeira mensagem.
- Gerenciamento persistido de servidores MCP e vínculos N:N com agentes, com confirmação para operações sensíveis.
- Estrutura administrativa Supabase e componentes do dashboard externo.

### Alterado

- Estimador de Esforço ABAP agora recarrega parâmetros por solicitação, apresenta os objetos identificados em tabela e recalcula os três cenários ao editar a complexidade.
- Premissas e riscos das estimativas passaram a ser recolhíveis para manter os cards compactos e alinhados.
- Seleção manual de agente usa um classificador separado apenas para skills, sem permitir substituição do agente escolhido.

### Corrigido

- Compatibilidade de respostas MCP que retornam conteúdo estruturado divergente do schema declarado.
- Empacotamento e atualização automática para builds macOS e Windows.

## [0.1.0] - 2026-07-27

### Adicionado

- Primeira versão pública do Abapfy: cliente desktop de chat com ferramentas para o ecossistema SAP/ABAP.
- Configurações com temas, seleção de provedor/modelo de IA e chaves de API.
- Nova aba de Atualizações nas Configurações, com verificação e instalação de novas versões diretamente pelo app.
