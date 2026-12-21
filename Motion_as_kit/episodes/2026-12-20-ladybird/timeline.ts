// The edit for this episode: one continuous plate, then the two thumbnail plates (stills rendered after the end).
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
    { id: 'thumb', load: scene('thumb'), start: au.duration + 1, end: au.duration + 3 },
    { id: 'thumb2', load: scene('thumb2'), start: au.duration + 3.5, end: au.duration + 5.5 },
  ];
}
