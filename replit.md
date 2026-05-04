# ObrasFlow — Gestão Inteligente de Obras

## Visão Geral
Aplicativo web PWA para gestão completa de obras, financeiro, equipe e marketing.
Stack: HTML + CSS + JavaScript puro + Firebase Firestore (banco de dados) + Firebase Auth anônimo.

## Arquitetura
- `index.html` — estrutura HTML, navegação por abas (bottom nav), tela de login
- `style.css` — estilos globais (Inter font, cards, formulários, navegação)
- `script.js` — toda a lógica do aplicativo (Firebase, perfis, módulos)
- `sw.js` — service worker (cache offline)
- `manifest.json` — configuração PWA

## Perfis de Usuário
| Perfil | Acesso |
|--------|--------|
| `master` | Tudo, incluindo gerenciar usuários |
| `dono` | Tudo exceto gerenciar usuários; financeiro/pró-labore só leitura |
| `financeiro` | Tudo exceto gerenciar usuários |
| `funcionario` | Apenas Diário e Ponto (tela própria isolada) |
| `marketing` | Apenas Leads, Campanhas, Dashboard e Participação (tela própria isolada) |

## Módulos Principais
- **Orçamentos** — criação com materiais, mão de obra, PDF para cliente
- **Obras** — acompanhamento de status, contrato, custos
- **Funcionários** — cadastro com salário e encargos
- **Materiais** — tabela de preços
- **Diário** — registro diário de atividades (Firestore: `diario_entries`)
- **Registros** — documentos e fotos de obras
- **Clientes** — base de clientes
- **Custos de Obra** — despesas por obra
- **Financeiro** — lançamentos de entrada/saída/folha por mês
- **Pró-labore / Lucro** — distribuição entre sócios
- **Evolução Anual** — visão mês a mês
- **Relatório Mensal** — resumo financeiro
- **Agenda** — compromissos e lembretes
- **Folha de Ponto** — histórico mensal por funcionário (Firestore: `pontos`)
- **Marketing** — leads, campanhas, dashboard e participação (Firestore: `leads`, `campanhas`)

## Módulo Marketing (adicionado v30)
### Perfil "marketing" (tela isolada)
- **Leads** — cadastro com origem, status, tipo de serviço; filtros por status/origem
- **Campanhas** — cadastro com canal, investimento, leads gerados; cálculo automático custo/lead
- **Meu Dashboard** — resumo do mês (total leads, fechados, taxa de conversão, melhor canal)
- **Minha Participação** — visualiza 10% do lucro líquido do mês (somente leitura)

### Painel Marketing no Financeiro (master/financeiro)
- Botão "📣 Ver Painel de Marketing" na tela Financeiro
- Card Leads do Mês, Card Investimento em Campanhas, Pipeline Visual, Participação Marketing

## Coleções Firestore
- `dados/usuariosApp` — lista de usuários (perfil, usuario, senha, nome, foto)
- `dados/custos` — despesas de obras
- `dados/clientes` — base de clientes
- `dados/funcionarios` — funcionários e salários
- `dados/lancamentos` — lançamentos financeiros (com campo `mes`)
- `dados/orcamentos` — orçamentos salvos
- `dados/configSocios` — configuração de sócios e pró-labore
- `dados/obras` — obras cadastradas
- `dados/reunioes` — agenda
- `diario_entries/{id}` — entradas individuais do diário
- `pontos/{usuario_data}` — registros de ponto
- `leads/{id}` — leads de marketing (campos: nome, telefone, cidade, servico, origem, status, obs, mes, ano, mesAno)
- `campanhas/{id}` — campanhas de marketing (campos: nome, canal, mesAno, mes, ano, valorInvestido, leadsGerados, custoPorLead, obs)

## Versão Atual: v30
