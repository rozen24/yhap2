import { cookies } from 'next/headers';
import type { HomeData } from './home';

const base = () => process.env.API_URL ?? 'http://localhost:4000';

/** Reads the published home page from the API on the server, so the page arrives already built. */
export async function fetchHome(): Promise<HomeData | null> {
  try {
    const res = await fetch(`${base()}/api/v1/public/home`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as HomeData) : null;
  } catch {
    return null;
  }
}

/**
 * For the page itself. With ?preview an admin gets the unpublished working copy (the visitor's cookie is passed on to
 * the API, which checks the permission). Anyone else, or any failure, gets the published page.
 */
export async function fetchHomePage(wantsPreview: boolean): Promise<{ data: HomeData | null; previewing: boolean }> {
  if (wantsPreview) {
    try {
      const cookie = (await cookies()).getAll().map((c) => `${c.name}=${c.value}`).join('; ');
      if (cookie) {
        const res = await fetch(`${base()}/api/v1/admin/home/preview`, { cache: 'no-store', headers: { cookie } });
        if (res.ok) return { data: (await res.json()) as HomeData, previewing: true };
      }
    } catch {
      /* fall through to the published page */
    }
  }
  return { data: await fetchHome(), previewing: false };
}
