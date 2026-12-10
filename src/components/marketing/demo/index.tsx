import { EXAMPLE } from './example';
import { Inspector } from './inspector';
import s from './demo.module.css';

/**
 * "Inspect it yourself": the interactive example after the story. The section text is server-rendered; the
 * bench is a client island that also renders on the server (its first state: the phone and the top problem).
 */
export function Demo() {
  return (
    <section id="example" aria-labelledby="demo-title" className="relative scroll-mt-16 border-t border-line">
      <div className="mx-auto w-full max-w-page px-gutter pb-section pt-[clamp(4rem,9vw,8rem)]">
        <div className="grid grid-cols-12 gap-x-6">
          <h2 id="demo-title" className="display-l col-span-12 max-w-[12ch] text-ink lg:col-span-7">Inspect it yourself.</h2>
          <div className="col-span-12 mt-6 md:col-span-8 lg:col-span-5 lg:mt-0 lg:self-end">
            <p className="lede max-w-[32rem]">Switch between phone and desktop, pick a problem, check its evidence, then preview the fix.</p>
          </div>
        </div>
        <p className="mt-10 flex items-center gap-3 border-t border-line-strong pt-3 text-xs font-[560] text-ink-3 lg:mt-14">
          {EXAMPLE.label}: {EXAMPLE.name}, {EXAMPLE.host}
        </p>
        <p className={`${s.nojs} mt-3 text-sm text-ink-2`}>This example needs JavaScript to respond. The same problems, with their evidence, are listed above.</p>
        <div className="mt-6 lg:mt-8">
          <Inspector />
        </div>
      </div>
    </section>
  );
}
