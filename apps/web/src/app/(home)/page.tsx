import type { Metadata } from 'next';
import { HomeView } from '@/components/home/HomeView';
import { PreviewBanner } from '@/components/home/PreviewBanner';
import { fetchHome, fetchHomePage } from '@/lib/home-server';

// The page is built from what the admin panel published, so it is rendered on every visit.
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const data = await fetchHome();
  if (!data) return { title: 'YHAP' };
  const { site } = data;
  const bn = site.defaultLanguage === 'bn';
  return { title: (bn ? site.metaTitleBn : site.metaTitleEn) || site.metaTitleEn || 'YHAP', description: (bn ? site.metaDescriptionBn : site.metaDescriptionEn) || undefined };
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const { preview } = await searchParams;
  const { data, previewing } = await fetchHomePage(preview !== undefined);
  if (!data) {
    return (
      <main className="home-empty">
        <h1>YHAP</h1>
        <p>The site is starting up. Please refresh in a moment. / সাইটটি চালু হচ্ছে, একটু পরে আবার চেষ্টা করুন।</p>
      </main>
    );
  }
  return (
    <>
      {previewing ? <PreviewBanner /> : null}
      <HomeView data={data} />
    </>
  );
}
