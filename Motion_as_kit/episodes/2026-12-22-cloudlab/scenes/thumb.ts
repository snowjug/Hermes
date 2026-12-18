// THUMB: the thumbnail, rendered as a still after the end of the timeline (placeholder until the concepts are designed).
import CloudVideo from './main';
import type { Frame } from '@engine/scene';
export default class Thumb extends CloudVideo {
  override top(_c: CanvasRenderingContext2D, _f: Frame) {}
}
