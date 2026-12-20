// The edit for this episode: one continuous plate, then three thumbnail stills after the end.
import type { TimelineEntry } from '@engine/engine';
import type { SceneClass } from '@engine/scene';
import type { Lyrics } from '@engine/lyrics';
import type { AudioData } from '@engine/audio';

const modules = import.meta.glob<{ default: SceneClass }>('./scenes/*.ts');
const scene = (name: string) => () => {
  const m = modules[`./scenes/${name}.ts`];
  return m ? m() : Promise.reject(new Error(`scene module not found: scenes/${name}.ts`));
};

export function makeTimeline(_ly: Lyrics, au: AudioData): TimelineEntry[] {
  return [
    { id: 'main', load: scene('main'), start: 0, end: au.duration },
    { id: 'thumb', load: scene('thumbA'), start: au.duration + 1, end: au.duration + 3 },
    { id: 'thumb2', load: scene('thumbB'), start: au.duration + 3.5, end: au.duration + 5.5 },
    { id: 'thumb3', load: scene('thumbC'), start: au.duration + 6, end: au.duration + 8 },
  ];
}
