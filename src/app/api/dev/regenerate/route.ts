import { devToolsOn } from '@/dev';
import { log } from '@/log/log';
import { todayUtc } from '@/puzzle/today';
import { makeAndSave } from '../../../../../scripts/make-puzzle/save';

// Calls a paid model and replaces today's case, so outside `next dev` it does not exist.
export async function POST() {
  if (!devToolsOn()) return new Response('Not found', { status: 404 });
  const date = todayUtc();
  try {
    const { number, title } = await makeAndSave(date, { replace: true });
    return Response.json({ number, title, date });
  } catch (error) {
    log.error({ err: error, date }, 'regenerate failed');
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}
