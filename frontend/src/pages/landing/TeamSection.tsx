import { ArrowUpRight } from 'lucide-react';
import { Reveal } from '@/components/shared/Reveal';
import { buildApiUrl } from '@/lib/env';
import { useI18n } from '@/lib/i18n';

interface TeamMember {
  readonly name: string;
  readonly handle: string;
  readonly image: string;
  readonly github: string;
  readonly linkedin: string;
  readonly role: { readonly en: string; readonly es: string };
  readonly bio: { readonly en: string; readonly es: string };
  readonly focus: { readonly en: readonly string[]; readonly es: readonly string[] };
}

const TEAM: readonly TeamMember[] = [
  {
    name: 'Jhon Tejada',
    handle: '@jhontejada95 · 0xjh0n',
    image: '/img/team-jhon.jpg',
    github: 'https://github.com/jhontejada95',
    linkedin: 'https://www.linkedin.com/in/jhontejada/',
    role: {
      en: 'Project Lead · Web3 Architect & Full-Stack Builder',
      es: 'Líder de Proyecto · Arquitecto Web3 y Full-Stack',
    },
    bio: {
      en: 'Leads product vision, Concordium smart contract deployment and live on-chain settlement, protocol accountability design, and the end-to-end user experience across Home and Business.',
      es: 'Lidera la visión de producto, el despliegue de contratos y liquidación en vivo en Concordium, el diseño de trazabilidad del protocolo y la experiencia completa en Home y Business.',
    },
    focus: {
      en: ['Product & Strategy', 'Concordium & Web3', 'Full-Stack & UX'],
      es: ['Producto y Estrategia', 'Concordium y Web3', 'Full-Stack y UX'],
    },
  },
  {
    name: 'Óscar Riojas',
    handle: '@Oriojas',
    image: '/img/team-oscar.jpg',
    github: 'https://github.com/Oriojas',
    linkedin: 'https://www.linkedin.com/in/oscar-riojas-data-scientist-ml-engineer/',
    role: {
      en: 'Data Scientist & AI Engineer',
      es: 'Científico de Datos e Ingeniero de IA',
    },
    bio: {
      en: 'Designs the environmental data pipelines, deterministic policy modeling, physical ESP8266/MQ-135 sensor telemetry integration, and the explainable VERA agent core.',
      es: 'Diseña los pipelines de datos ambientales, el modelado determinista de políticas, la integración de telemetría física ESP8266/MQ-135 y el núcleo explicable del agente VERA.',
    },
    focus: {
      en: ['Data Science', 'AI Engineering', 'IoT Telemetry & Core'],
      es: ['Ciencia de Datos', 'Ingeniería de IA', 'Telemetría IoT y Core'],
    },
  },
];

const COPY = {
  en: {
    kicker: 'THE TEAM BEHIND VERA',
    title: 'Built by two engineers who wanted environmental claims to be verifiable.',
    lede: 'Combining Web3 protocol architecture, data science, explainable AI, and physical hardware into one accountable system on Concordium.',
  },
  es: {
    kicker: 'EL EQUIPO DETRÁS DE VERA',
    title: 'Construido por dos ingenieros convencidos de que el impacto ambiental debe poder verificarse.',
    lede: 'Combinando arquitectura de protocolos Web3, ciencia de datos, IA explicable y hardware físico en un solo sistema auditable sobre Concordium.',
  },
} as const;

export function TeamSection() {
  const { lang } = useI18n();
  const c = COPY[lang];

  return (
    <section id="team" className="relative border-t border-line bg-bg">
      <div className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-acc">{c.kicker}</div>
            <h2 className="mt-5 font-display text-[clamp(2rem,4.2vw,3.4rem)] font-medium leading-[1.06] tracking-[-0.025em] text-fg">
              {c.title}
            </h2>
          </div>
          <p className="max-w-md self-end text-[16px] leading-relaxed text-mute lg:col-span-4 lg:col-start-9">
            {c.lede}
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {TEAM.map((member, idx) => (
            <Reveal
              key={member.name}
              delay={idx * 0.08}
              className="group grid gap-6 border border-line bg-surface p-6 transition-colors hover:border-line-strong sm:grid-cols-[150px_1fr] sm:p-7"
            >
              <div className="relative aspect-square w-36 overflow-hidden border border-line bg-bg-2 sm:w-full">
                <img
                  src={buildApiUrl(member.image)}
                  alt={member.name}
                  loading="lazy"
                  className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>

              <div className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-2xl font-medium tracking-tight text-fg">
                      {member.name}
                    </h3>
                    <span className="font-mono text-[11px] text-faint">{member.handle}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11.5px] uppercase tracking-[0.12em] text-acc">
                    {member.role[lang]}
                  </div>
                  <p className="mt-3.5 text-[14.5px] leading-relaxed text-mute">
                    {member.bio[lang]}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {member.focus[lang].map((tag) => (
                      <span
                        key={tag}
                        className="border border-line bg-bg-2 px-2.5 py-1 font-mono text-[10.5px] text-mute"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <a
                      href={member.github}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-fg transition-colors hover:text-acc"
                    >
                      GitHub <ArrowUpRight className="h-3 w-3" />
                    </a>
                    <a
                      href={member.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-fg transition-colors hover:text-acc"
                    >
                      LinkedIn <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
