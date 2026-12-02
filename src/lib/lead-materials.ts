export const playbookMaterial = {
  slug: 'playbook-social-commerce',
  path: '/playbook-social-commerce',
  form: 'playbook',
  label: 'Playbook Social Commerce',
  message: 'Baixou o Playbook de Social Commerce pela landing page.',
  conversion: 'playbook_form_submit',
  download: '/downloads/playbook-social-commerce-ciclo.pdf',
  fileName: 'Playbook-Social-Commerce-Ciclo.pdf',
} as const

const frameworksConversionLabel = 'framework 27'

export const frameworksMaterial = {
  slug: 'frameworks-para-decisoes-estrategicas-no-ecommerce',
  path: '/frameworks-para-decisoes-estrategicas-no-ecommerce',
  form: 'frameworks',
  conversionLabel: frameworksConversionLabel,
  label: 'Frameworks para decisões estratégicas no e-commerce',
  message: `Solicitou o material da aula Frameworks para decisões estratégicas no e-commerce (${frameworksConversionLabel}).`,
  conversion: 'frameworks_form_submit',
  download: '/api/frameworks/download',
  fileName: 'Frameworks-para-decisoes-estrategicas-no-ecommerce.pdf',
} as const
