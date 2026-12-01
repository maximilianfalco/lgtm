import { createHash } from 'node:crypto';
import type { Entry } from './percentile';

export type Standing = { rank: number; name: string; timeMs: number; tries: number; you: boolean };

const ANIMALS = [
  'Aardvark', 'Albatross', 'Alpaca', 'Armadillo', 'Badger', 'Beaver', 'Bison', 'Bobcat', 'Camel', 'Capybara',
  'Cheetah', 'Chinchilla', 'Cormorant', 'Coyote', 'Crane', 'Dingo', 'Dolphin', 'Dormouse', 'Eagle', 'Elk',
  'Falcon', 'Ferret', 'Flamingo', 'Fox', 'Gazelle', 'Gecko', 'Gibbon', 'Giraffe', 'Hedgehog', 'Heron',
  'Hippo', 'Ibex', 'Iguana', 'Jackal', 'Jaguar', 'Kangaroo', 'Kiwi', 'Koala', 'Lemur', 'Leopard',
  'Llama', 'Lynx', 'Manatee', 'Marmot', 'Meerkat', 'Mink', 'Moose', 'Narwhal', 'Newt', 'Ocelot',
  'Octopus', 'Otter', 'Owl', 'Panda', 'Pangolin', 'Pelican', 'Penguin', 'Platypus', 'Puffin', 'Quokka',
  'Rabbit', 'Raccoon', 'Raven', 'Reindeer', 'Salamander', 'Seal', 'Sloth', 'Squirrel', 'Tapir', 'Tiger',
  'Toucan', 'Turtle', 'Walrus', 'Wolf', 'Wombat', 'Yak', 'Zebra',
];

/** A stable made up name for an anonymous player, like Google Docs does. */
export function anonName(id: string): string {
  const n = createHash('sha256').update(id).digest().readUInt32BE(0);
  return `Anonymous ${ANIMALS[n % ANIMALS.length]}`;
}

/** Solvers fastest first, with fewer tries breaking a tie in order but not in rank. Misses are left out. */
export function standings(entries: Record<string, Entry & { username?: string }>, mineId?: string): Standing[] {
  const solved = Object.entries(entries)
    .filter(([, e]) => e.solved)
    .sort(([, a], [, b]) => a.timeMs - b.timeMs || a.tries - b.tries);
  const list: Standing[] = [];
  solved.forEach(([id, e], i) => {
    const before = list[i - 1];
    const rank = before?.timeMs === e.timeMs ? before.rank : i + 1;
    list.push({ rank, name: e.username ?? anonName(id), timeMs: e.timeMs, tries: e.tries, you: id === mineId });
  });
  return list;
}
