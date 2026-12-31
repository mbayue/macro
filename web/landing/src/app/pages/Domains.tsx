/** Domains page (`#/domains`): add, verify, or remove your verified HTTPS origin. */
import { ArrowRightIcon, GlobeIcon, LockIcon, SearchIcon, ShieldCheckIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DitherBanner, StageBand, TelemetryPanel } from '../components/studio/TelemetryFrame.tsx';
import { VerifyPanel } from '../components/VerifyPanel.tsx';
import { useApp } from '../context.tsx';

const HOW_IT_WORKS = [
  {
    icon: SearchIcon,
    title: 'It finds your routes',
    body: 'Macro reads your home page and the scripts it links to, and lists the routes a test can visit. It never runs your JavaScript.',
  },
  {
    icon: LockIcon,
    title: 'Reports stay private',
    body: 'Plans, runs and reports of your site are visible only to your account and never feed the public demo baseline.',
  },
  {
    icon: ShieldCheckIcon,
    title: 'The load cannot stray',
    body: 'Each stage runs in a gVisor sandbox that can send HTTPS requests to your verified host and nowhere else.',
  },
] as const;

const DOMAIN_LIMITS = [
  { term: 'Sites', detail: 'One HTTPS site per account. Remove it to verify another.' },
  { term: 'Proof', detail: 'A DNS TXT record or a file on the site. Some DNS providers add the record for you.' },
  { term: 'Load', detail: 'Up to 500 virtual users per stage, 1 to 6 stages, 600 s in total.' },
  { term: 'Permission', detail: 'Only verify a site you own or are allowed to test.' },
] as const;

export function Domains() {
  const { me } = useApp();

  return (
    <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[minmax(0,1fr)] gap-5">
      <header className="grid gap-1.5">
        <StageBand />
        <h1 className="m-0 font-display text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.034em] text-balance text-foreground max-[860px]:text-[1.75rem]">
          Domains
        </h1>
        <p className="m-0 max-w-[72ch] text-sm text-muted-foreground">
          Prove that a site is yours and Macro can load-test it. Your reports stay private.
        </p>
      </header>

      <div className="grid grid-cols-1 items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.95fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {me === null ? (
            <TelemetryPanel ticks="bar" aria-labelledby="domains-auth-heading">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-foreground">
                  <GlobeIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  <h2 id="domains-auth-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em]">
                    Sign in to verify a domain
                  </h2>
                </div>
                <p className="m-0 text-sm text-muted-foreground">
                  Own-site verification and private load tests are tied to your account. The public demo shop still works signed out in Test Studio.
                </p>
                <div>
                  <Button render={<a href="#/sign-in" />} nativeButton={false}>
                    Sign in
                    <ArrowRightIcon data-icon="inline-end" />
                  </Button>
                </div>
              </div>
            </TelemetryPanel>
          ) : (
            <VerifyPanel initialHost="" />
          )}

          <TelemetryPanel ticks="bar" aria-labelledby="domains-how-heading">
            <h2 id="domains-how-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
              How own-site testing works
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-3.5">
                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <Icon className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
                      <span>{item.title}</span>
                    </div>
                    <p className="m-0 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
                  </div>
                );
              })}
            </div>
          </TelemetryPanel>
        </div>

        <aside aria-label="Domain rules and limits" className="flex min-w-0 flex-col gap-4 min-[1180px]:sticky min-[1180px]:top-20">
          <TelemetryPanel ticks="bar" aria-labelledby="domains-limits-heading">
            <DitherBanner
              src="/landing/img/dither/sanok-static.webp"
              label="Domain rules & limits"
              meta="Single-origin allowlist"
            />
            <h2 id="domains-limits-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
              Domain rules &amp; limits
            </h2>
            <dl className="m-0 grid gap-2.5 text-[0.8125rem]">
              {DOMAIN_LIMITS.map((row) => (
                <div key={row.term} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 border-b border-border pb-2.5 last:border-b-0 last:pb-0">
                  <dt className="text-muted-foreground">{row.term}</dt>
                  <dd className="m-0 text-foreground">{row.detail}</dd>
                </div>
              ))}
            </dl>
          </TelemetryPanel>
        </aside>
      </div>
    </div>
  );
}
