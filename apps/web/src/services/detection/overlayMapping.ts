import type { BoundingBox } from './detectionTypes';

export interface OverlayRectPercent {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Maps a normalized `[0, 1]` bounding box from source video frame coordinates
 * into percentage CSS coordinates inside a container rendered with
 * `object-cover` cropping.
 *
 * Returns `null` if the box is degenerate or fully cropped outside the
 * visible container area.
 */
export function mapBoxToObjectCover(
  box: BoundingBox,
  sourceWidth: number,
  sourceHeight: number,
  containerWidth: number,
  containerHeight: number,
): OverlayRectPercent | null {
  if (
    !Number.isFinite(sourceWidth) ||
    sourceWidth <= 0 ||
    !Number.isFinite(sourceHeight) ||
    sourceHeight <= 0 ||
    !Number.isFinite(containerWidth) ||
    containerWidth <= 0 ||
    !Number.isFinite(containerHeight) ||
    containerHeight <= 0
  ) {
    return null;
  }

  const videoAspect = sourceWidth / sourceHeight;
  const containerAspect = containerWidth / containerHeight;

  let renderedWidth: number;
  let renderedHeight: number;
  let offsetX: number;
  let offsetY: number;

  if (videoAspect > containerAspect) {
    // Source is wider than container: left and right edges are cropped.
    renderedHeight = containerHeight;
    renderedWidth = containerHeight * videoAspect;
    offsetX = (renderedWidth - containerWidth) / 2;
    offsetY = 0;
  } else {
    // Source is taller than container: top and bottom edges are cropped.
    renderedWidth = containerWidth;
    renderedHeight = containerWidth / videoAspect;
    offsetX = 0;
    offsetY = (renderedHeight - containerHeight) / 2;
  }

  const rawX1 = box.x * renderedWidth - offsetX;
  const rawY1 = box.y * renderedHeight - offsetY;
  const rawX2 = (box.x + box.width) * renderedWidth - offsetX;
  const rawY2 = (box.y + box.height) * renderedHeight - offsetY;

  const clampedX1 = Math.max(0, Math.min(containerWidth, rawX1));
  const clampedY1 = Math.max(0, Math.min(containerHeight, rawY1));
  const clampedX2 = Math.max(0, Math.min(containerWidth, rawX2));
  const clampedY2 = Math.max(0, Math.min(containerHeight, rawY2));

  const visibleWidth = clampedX2 - clampedX1;
  const visibleHeight = clampedY2 - clampedY1;

  if (
    !Number.isFinite(visibleWidth) ||
    !Number.isFinite(visibleHeight) ||
    visibleWidth <= 0 ||
    visibleHeight <= 0
  ) {
    return null;
  }

  return {
    left: (clampedX1 / containerWidth) * 100,
    top: (clampedY1 / containerHeight) * 100,
    width: (visibleWidth / containerWidth) * 100,
    height: (visibleHeight / containerHeight) * 100,
  };
}
