import { SITE_URL, llmsText } from '@/seo';

export const GET = () => new Response(llmsText(SITE_URL), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
