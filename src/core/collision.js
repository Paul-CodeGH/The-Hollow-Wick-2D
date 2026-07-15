import { clamp } from './math.js';

export function circleIntersectsRectangle(x, y, radius, rectangle) {
  const closestX = clamp(x, rectangle.x, rectangle.x + rectangle.width);
  const closestY = clamp(y, rectangle.y, rectangle.y + rectangle.height);
  return (x - closestX) ** 2 + (y - closestY) ** 2 < radius ** 2;
}

export function circlesIntersect(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y) < first.radius + second.radius;
}

/**
 * Moves a circular entity while resolving room-boundary and obstacle collisions.
 * @param {{x:number,y:number,radius:number}} entity
 * @param {number} deltaX
 * @param {number} deltaY
 * @param {{x:number,y:number,width:number,height:number}} bounds
 * @param {Array<{x:number,y:number,width:number,height:number}>} obstacles
 */
export function moveCircle(entity, deltaX, deltaY, bounds, obstacles) {
  entity.x += deltaX;
  entity.x = clamp(entity.x, bounds.x + entity.radius, bounds.x + bounds.width - entity.radius);
  if (obstacles.some((obstacle) => circleIntersectsRectangle(entity.x, entity.y, entity.radius, obstacle))) {
    entity.x -= deltaX;
  }

  entity.y += deltaY;
  entity.y = clamp(entity.y, bounds.y + entity.radius, bounds.y + bounds.height - entity.radius);
  if (obstacles.some((obstacle) => circleIntersectsRectangle(entity.x, entity.y, entity.radius, obstacle))) {
    entity.y -= deltaY;
  }
}
