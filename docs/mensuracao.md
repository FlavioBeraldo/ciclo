# Mensuração — Pixel + CAPI (Meta), GA4, Google Ads e Pipedrive

Arquitetura implementada em set/2026. Objetivo: todas as plataformas recebem os
mesmos eventos, com o mesmo `event_id`, sem duplicidade e com dados de
correspondência (e-mail/telefone hasheados).

## Fluxo de uma conversão (formulário)

1. **Cliente** (`src/lib/conversions.ts`): `newEventId()` gera um UUID e
   `pushConversion(evento, {...})` publica no `dataLayer`:
   `event`, `event_id`, `user_data` (email, phone_number, first_name, last_name — texto claro,
   o GTM faz o hash), `lead_source/medium/campaign`, `content_name`, `value/currency`.
   O push traz `eventCallback`, e `waitForTags(eventId)` espera os tags dispararem
   (máx. ~2s) antes de qualquer navegação — era aqui que o `Lead` se perdia antes.
2. **GTM (GTM-5NNPNZ)** dispara com o mesmo `event_id`: Meta Pixel (`Lead`, com
   Advanced Matching manual), GA4 (`generate_lead`/`playbook_form_submit`), Google Ads
   (conversão + Enhanced Conversions), TikTok.
3. **Servidor** (`POST /api/pipedrive`): cria o deal, grava `event_id`/`fbp`/`fbc`/`ttclid`
   no JSON "Atribuição extra (GA)" do deal, vincula o `ciclo_uid` e envia o `Lead` à
   **API de Conversões** (`src/lib/meta-capi.ts`) com `event_id` idêntico ao do Pixel,
   `em/ph/fn/ln` SHA-256, `external_id` (= `ciclo_uid`), `fbp`, `fbc`, IP e User-Agent.
   E-mails de `INTERNAL_EMAIL_DOMAINS` não geram conversão (deal recebe `internal:true`).
4. **Cadastro via LinkedIn**: o callback cria o deal, envia a CAPI e devolve
   `?li=done&eid=<event_id>`; a LP usa esse `eid` no push do Pixel (dedup).
5. **Log**: cada envio vai para `conversion_events` (Supabase) sem PII.

## Eventos

| dataLayer (site) | Meta | GA4 | Google Ads |
|---|---|---|---|
| `generate_lead` (form contato) | `Lead` (content_name `fale-com-especialista`) | `generate_lead` (key event) | conversão Lead |
| `playbook_form_submit` | `Lead` (content_name `playbook-social-commerce`) | `playbook_form_submit` (key event) | conversão Playbook* |
| `begin_checkout` (Ecomshift → Hubla) | `InitiateCheckout` (37,90 BRL) | `begin_checkout` | — |
| `playbook_popup_view/click/dismiss` | — | eventos (não-conversão) | — |

\* exige criar a ação de conversão no Google Ads e colocar o label na tag do GTM.

## Jornada de conteúdo (qual post/página trouxe o lead)

`src/lib/lead-journey.ts`, chamado em `/api/pipedrive` e no callback do LinkedIn. Lê os
`page_view` do visitante em `site_events` (Supabase) e grava no deal:

- **Conteúdo de entrada** — primeira página vista (ex.: `Blog: Full Funnel Marketing: por que…`).
- **Último conteúdo antes de converter** — último post/serviço/solução visto antes do formulário
  (home e a própria página de conversão não contam).
- **Note "Jornada até a conversão"** — todas as páginas com data/hora, primeira visita e nº de páginas.

Os dois campos são criados automaticamente no Pipedrive na primeira conversão (varchar). O campo
**Campanha (GA)** continua reservado ao `utm_campaign` (mídia paga). Os mesmos rótulos vão para a
Meta como `content_source` / `content_last` no `custom_data` do `Lead`.

## Conversões offline (Pipedrive → Meta)

Webhook `updated.deal` → `POST /api/pipedrive/webhook` (`src/lib/pipedrive-funnel-events.ts`):

| Etapa (nome contém) | Evento Meta | action_source |
|---|---|---|
| Agendamento / Reunião agendada | `Schedule` | system_generated |
| Reunião realizada / Call realizada / Call de validação | `MeetingHeld` (custom) | system_generated |
| Lead Qualificado / Qualificação | `QualifiedLead` (custom) | system_generated |
| Oportunidade | `Opportunity` (custom) | system_generated |
| Apresentação de Proposta | `ProposalSent` (custom) | system_generated |
| status `won` | `Purchase` (valor do deal) + `purchase` no GA4 (MP) | system_generated |

Idempotente por (deal, evento) via `conversion_events`. Correspondência: e-mail/telefone
da Person + `fbp/fbc/IP/UA` guardados em `site_visitors` no momento do lead.
`event_id` = `pd-<dealId>-<evento>`.

## Variáveis de ambiente novas

`META_CAPI_TOKEN` (obrigatória), `META_PIXEL_ID`, `META_TEST_EVENT_CODE`, `INTERNAL_EMAIL_DOMAINS`.

## Migration

`supabase/migrations/20260915120000_conversion_events.sql` — tabela `conversion_events`
e colunas `fbp/fbc/client_ip/user_agent` em `site_visitors`. Rodar no SQL Editor do Supabase.

## Como validar

1. Events Manager → Px da Ciclo → **Testar eventos**: defina `META_TEST_EVENT_CODE` na
   Vercel (Preview), envie o formulário e confira `Lead` chegando por *Navegador* e
   *Servidor* com o mesmo ID e a marcação "Deduplicado".
2. `select * from conversion_events order by sent_at desc limit 20;` no Supabase.
3. GA4 DebugView: `generate_lead` com `event_id`, `lead_source`.
4. Mova um deal de teste para "Agendamento call" e confira `Schedule` no Events Manager
   (ou `?debug=1` no webhook).

## Aula Frameworks para decisões estratégicas no e-commerce

Rota: `/frameworks-para-decisoes-estrategicas-no-ecommerce`. O formulário usa
as regras do Playbook e registra o negócio no mesmo funil, com a origem da aula
no objetivo e em `material` no campo de atribuição. O download usa um recibo
assinado de cadastro. Inclua os WebP em `public/frameworks/`, liste os nomes
em ordem no `slides.json` da rota. O original fica em `content/materiais/` e a rota de download exige recibo de cadastro.

O rótulo da conversão é `framework 27`: `content_name` no dataLayer e na Meta CAPI,
e `conversion_label` na atribuição do negócio no Pipedrive. Usar esse nome de exibição
nas ações dedicadas de Google Ads e LinkedIn Ads.

| Sinal | Configuração nas plataformas |
|---|---|
| `page_view` | Coleta existente do site. Filtrar pelo caminho da aula no GA4. |
| `frameworks_form_submit` | Criar o acionador dedicado no GTM. Enviar ao GA4 e marcar como evento principal. |
| `frameworks_form_submit` → Meta | Usar `Lead` com o `event_id` e `content_name` do dataLayer. O servidor envia `Lead` via CAPI com os mesmos valores. Mapear esse material na conversão personalizada, quando usada. |
| `frameworks_form_submit` → Google Ads | Criar uma ação de conversão e vincular sua tag ao acionador, ou importar o evento principal do GA4. Usar uma única ação primária por cadastro para evitar contagem dupla. |
| `frameworks_form_submit` → LinkedIn Ads | Configurar a conversão da aula no Campaign Manager e dispará-la via Insight Tag no sucesso. Associá-la às campanhas que promovem a aula. |
| `frameworks_video_play`, `frameworks_video_progress`, `frameworks_video_complete`, `frameworks_material_slide`, `frameworks_form_start`, `frameworks_material_download` | Mapear como eventos de interação no GA4. O evento de download registra o início do download. Os marcos do vídeo são 25%, 50%, 75% e conclusão. |

As tags novas devem usar as mesmas condições de consentimento das equivalentes
do site. Valide em homologação com uma conversão manual e uma via LinkedIn,
com UTMs de teste (incluindo `utm_term`). Confira o negócio no Pipedrive, o
evento no GA4 DebugView, a deduplicação Pixel/CAPI e as tags de Google Ads e
LinkedIn no modo de depuração do GTM.
