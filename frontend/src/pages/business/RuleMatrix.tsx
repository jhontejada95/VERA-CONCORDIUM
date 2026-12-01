import { checkDetailLabel, checkLabel } from '@/data/vocabulary';
import { stringifyValue } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { PolicyCheck } from '@/types/vera';
import type { BusinessCopy } from './copy';

interface RuleMatrixProps {
  readonly copy: BusinessCopy['rules'];
  readonly checks: readonly PolicyCheck[];
}

function Cell({ value }: { readonly value: unknown }) {
  const text = stringifyValue(value);
  return (
    <span className="line-clamp-2 break-all font-mono text-[11px] text-fg" title={text}>
      {text}
    </span>
  );
}

export function RuleMatrix({ copy, checks }: RuleMatrixProps) {
  const { lang } = useI18n();
  const passed = checks.filter((c) => c.passed).length;
  return (
    <section className="border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2 className="text-[15px] font-semibold tracking-tight">{copy.title}</h2>
        <span className="font-mono text-[11px] text-mute tnum">
          <span className={passed === checks.length ? 'text-ok' : 'text-bad'}>{passed}</span>/{checks.length}
        </span>
      </div>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-[12.5px]">
          <thead className="bg-bg-2 font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
            <tr>
              <th className="w-10 px-5 py-2.5 font-normal">#</th>
              <th className="px-3 py-2.5 font-normal">{copy.cols.rule}</th>
              <th className="px-3 py-2.5 font-normal">{copy.cols.result}</th>
              <th className="px-3 py-2.5 font-normal">{copy.cols.observed}</th>
              <th className="px-3 py-2.5 font-normal">{copy.cols.expected}</th>
              <th className="px-3 py-2.5 font-normal">{copy.cols.detail}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {checks.map((c, i) => (
              <tr key={c.name} className={cn(!c.passed && 'bg-[color-mix(in_oklab,var(--bad)_7%,transparent)]')}>
                <td className="px-5 py-3 align-top font-mono text-[11px] text-faint tnum">{String(i + 1).padStart(2, '0')}</td>
                <td className="px-3 py-3 align-top">
                  <div className="font-medium text-fg">{checkLabel(c.name, lang)}</div>
                  <div className="font-mono text-[10.5px] text-faint">{c.name}</div>
                </td>
                <td className="px-3 py-3 align-top">
                  <span
                    className={cn(
                      'inline-block border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold',
                      c.passed ? 'border-ok/50 text-ok' : 'border-bad bg-bad text-white'
                    )}
                  >
                    {c.passed ? copy.pass : copy.fail}
                  </span>
                </td>
                <td className="max-w-[14rem] px-3 py-3 align-top">
                  <Cell value={c.observed} />
                </td>
                <td className="max-w-[14rem] px-3 py-3 align-top">
                  <Cell value={c.expected} />
                </td>
                <td className="max-w-[22rem] px-3 py-3 align-top text-mute">{checkDetailLabel(c, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
