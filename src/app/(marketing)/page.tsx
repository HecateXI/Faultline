import type { Metadata } from 'next';
import { Hero } from '@/components/marketing/hero';
import { JsonLd } from '@/components/marketing/layout';
import { SITE, pageMeta } from '@/components/marketing/site';
import { homeLd } from '@/components/marketing/structured-data';
import { Story } from '@/components/marketing/story';
import { Demo } from '@/components/marketing/demo';
import { Monitor } from '@/components/marketing/story/monitor';
import { Closing } from '@/components/marketing/story/closing';

export const metadata: Metadata = pageMeta({
  title: `${SITE.name}: find out what is broken on your website before customers do`,
  description: SITE.description,
  path: '/',
  absoluteTitle: true,
});

/**
 * The homepage is one continuous story: the hero (scanner + Fault Field), acts 1-4 on a fictional example,
 * the interactive demo, monitoring (act 5) and short closing beats. All text is server-rendered; the motion
 * lives in client islands that enhance reserved space.
 */
export default function HomePage() {
  return (
    <>
      <JsonLd data={homeLd()} />
      <Hero />
      <Story />
      <Demo />
      <Monitor />
      <Closing />
    </>
  );
}
