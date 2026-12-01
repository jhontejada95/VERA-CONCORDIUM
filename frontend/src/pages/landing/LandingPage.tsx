import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import Lenis from 'lenis';
import { useEffect, useState } from 'react';
import { AgentCardDialog } from '@/components/shared/AgentCardDialog';
import { useAgentCard, useAgentStatus } from '@/hooks/useVera';
import { getScenario } from '@/lib/api';
import { useCopy } from '@/lib/i18n';
import type { ScenarioResponse } from '@/types/vera';
import { ConcordiumStack } from './ConcordiumStack';
import { LANDING_COPY } from './copy';
import { FinalCta } from './FinalCta';
import { Hardware } from './Hardware';
import { Hero } from './Hero';
import { HowItWorks } from './HowItWorks';
import { LandingNav } from './LandingNav';
import { Manifesto } from './Manifesto';
import { Pipeline } from './Pipeline';
import { ProductDoors } from './ProductDoors';
import { RawTape } from './RawTape';
import { TeamSection } from './TeamSection';
import { UnderTheHood } from './UnderTheHood';

export function LandingPage() {
  const c = useCopy(LANDING_COPY);
  const { status, error: statusError } = useAgentStatus();
  const agentCard = useAgentCard();
  const [homeSample, setHomeSample] = useState<ScenarioResponse | null>(null);
  const [businessSample, setBusinessSample] = useState<ScenarioResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getScenario('home_air', 'eligible', controller.signal).then(setHomeSample).catch(() => undefined);
    getScenario('business', 'eligible', controller.signal).then(setBusinessSample).catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ autoRaf: true, anchors: { offset: -64 }, lerp: 0.11 });
    return () => lenis.destroy();
  }, []);

  return (
    <div className="world-landing min-h-screen bg-bg font-body text-fg">
      <LandingNav copy={c.nav} status={status} statusError={statusError} />
      <main>
        {/* ── Commercial face ── */}
        <Hero copy={c.hero} />
        <ProductDoors copy={c.doors} homeSample={homeSample} businessSample={businessSample} />
        <HowItWorks copy={c.how} />

        {/* ── Technical face: auditors & developers ── */}
        <UnderTheHood copy={c.hood} status={status} onOpenAgentCard={() => void agentCard.show()} />
        <RawTape sample={homeSample} label={c.tape} />
        <Pipeline copy={c.pipeline} sample={homeSample} status={status} />
        <Hardware copy={c.hardware} />
        <ConcordiumStack copy={c.stack} status={status} />
        <Manifesto copy={c.scope} />
        <TeamSection />
        <FinalCta copy={c.final} footer={c.footer} />
      </main>
      <AgentCardDialog
        open={agentCard.open}
        loading={agentCard.loading}
        error={agentCard.error}
        card={agentCard.card}
        onClose={agentCard.close}
      />
    </div>
  );
}

export default LandingPage;
