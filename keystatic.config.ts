import { config, fields, collection } from '@keystatic/core'
import { block } from '@keystatic/core/content-components'

const CATEGORIES = [
  'Estratégia', 'Performance', 'Retenção', 'CRM', 'Social', 'Crescimento',
  'SEO', 'Mídia Paga', 'Redes Sociais', 'Marketing Digital', 'Marketing de Conteúdo',
  'Gestão do E-commerce', 'Vendas', 'Logística', 'Tecnologia e Inovação',
  'Experiência do cliente', 'Marketplace', 'Métricas e Dados', 'Tendências',
  'Noticias', 'Pesquisas de Mercado',
] as const

export default config({
  storage: { kind: 'local' },
  ui: {
    brand: { name: 'Ciclo Blog' },
    navigation: { posts: ['posts'] },
  },
  collections: {
    posts: collection({
      label: 'Artigos do Blog',
      slugField: 'title',
      path: 'content/blog/*',
      format: { contentField: 'content' },
      schema: {
        title: fields.slug({ name: { label: 'Título' } }),
        excerpt: fields.text({
          label: 'Resumo',
          multiline: true,
          validation: { isRequired: true },
        }),
        category: fields.select({
          label: 'Categoria',
          options: CATEGORIES.map((c) => ({ label: c, value: c })),
          defaultValue: 'Estratégia',
        }),
        date: fields.date({
          label: 'Data de publicação',
          defaultValue: { kind: 'today' },
          validation: { isRequired: true },
        }),
        publishHour: fields.integer({
          label: 'Hora de publicação (0-23, horário de Brasília)',
          defaultValue: 9,
          validation: { min: 0, max: 23 },
        }),
        author: fields.text({
          label: 'Autor',
          defaultValue: 'Time Ciclo',
        }),
        authorRole: fields.text({
          label: 'Cargo do Autor',
          defaultValue: 'Especialistas em Full Funnel Marketing',
        }),
        readTime: fields.integer({
          label: 'Tempo de leitura (minutos)',
          defaultValue: 5,
          validation: { min: 1 },
        }),
        content: fields.markdoc({
          label: 'Conteúdo',
          // Vídeo do YouTube dentro do artigo: {% youtube id="..." titulo="..." /%}.
          // Renderizado em src/lib/keystatic-posts.ts.
          components: {
            youtube: block({
              label: 'Vídeo do YouTube',
              schema: {
                id: fields.text({
                  label: 'ID do vídeo',
                  description: 'O código depois de "watch?v=" no link do YouTube (11 caracteres).',
                  validation: { length: { min: 11, max: 11 } },
                }),
                titulo: fields.text({ label: 'Título (acessibilidade e legenda)' }),
              },
            }),
          },
        }),
      },
    }),
  },
})
