// One point cloud travels through all three silhouettes as the experience chapters scroll.
// The butterfly is sampled from curved wing outlines, with extra dots on the edges so its
// shape stays legible at the smaller mobile canvas size.
const TAU = Math.PI * 2;

function radicalInverse(index, base) {
  let value = 0;
  let fraction = 1 / base;
  while (index > 0) {
    value += (index % base) * fraction;
    index = Math.floor(index / base);
    fraction /= base;
  }
  return value;
}

function curve(start, segments) {
  const outline = [start];
  let [x0, y0] = start;
  for (const [x1, y1, x2, y2, x3, y3] of segments) {
    for (let i = 1; i <= 18; i++) {
      const t = i / 18;
      const u = 1 - t;
      outline.push([
        u ** 3 * x0 + 3 * u ** 2 * t * x1 + 3 * u * t ** 2 * x2 + t ** 3 * x3,
        u ** 3 * y0 + 3 * u ** 2 * t * y1 + 3 * u * t ** 2 * y2 + t ** 3 * y3
      ]);
    }
    [x0, y0] = [x3, y3];
  }
  return outline;
}

const upper = curve([-.08, -.14], [
  [-.27, -.39, -.54, -.78, -.79, -.87],
  [-1.04, -.93, -1.13, -.70, -1.04, -.42],
  [-1.21, -.17, -.98, .05, -.74, .12],
  [-.46, .23, -.20, .10, -.08, -.14]
]);
const lower = curve([-.09, .02], [
  [-.30, .16, -.53, .12, -.75, .17],
  [-1.06, .23, -1.01, .53, -.78, .65],
  [-.72, .85, -.52, .84, -.43, .72],
  [-.22, .78, -.14, .47, -.09, .02]
]);

function inside(x, y, polygon) {
  let found = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a[1] > y) !== (b[1] > y) &&
        x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) found = !found;
  }
  return found;
}

function wingFill(points, count, polygon, side, seed, minY, maxY) {
  for (let i = seed; points.length < count; i++) {
    const x = -1.17 + radicalInverse(i, 2) * 1.12;
    const y = minY + radicalInverse(i, 3) * (maxY - minY);
    if (!inside(x, y, polygon)) continue;
    // Small clear spots add wing markings without drawing solid shapes.
    if ((x + .76) ** 2 / .012 + (y + .45) ** 2 / .018 < 1 && polygon === upper) continue;
    if ((x + .73) ** 2 / .009 + (y - .46) ** 2 / .013 < 1 && polygon === lower) continue;
    points.push([x * side, y, Math.sin(i * 1.73) * .15]);
  }
}

function wingEdge(points, count, outline, side) {
  const lengths = [0];
  for (let i = 1; i < outline.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(outline[i][0] - outline[i - 1][0], outline[i][1] - outline[i - 1][1]));
  }
  const perimeter = lengths.at(-1);
  for (let i = 0; i < count; i++) {
    const distance = (i + .35) / count * perimeter;
    let edge = 1;
    while (lengths[edge] < distance) edge++;
    const t = (distance - lengths[edge - 1]) / (lengths[edge] - lengths[edge - 1]);
    points.push([
      (outline[edge - 1][0] * (1 - t) + outline[edge][0] * t) * side,
      outline[edge - 1][1] * (1 - t) + outline[edge][1] * t,
      .13
    ]);
  }
}

function butterflyPoints(count) {
  const points = [];
  const interior = Math.floor(count * .77);
  const edge = Math.floor(count * .15);
  const upperCount = Math.floor(interior * .58 / 2);
  const lowerCount = Math.floor(interior / 2) - upperCount;
  for (const side of [1, -1]) {
    const upperPoints = [];
    const lowerPoints = [];
    wingFill(upperPoints, upperCount, upper, side, side === 1 ? 7 : 79, -.95, .24);
    wingFill(lowerPoints, lowerCount, lower, side, side === 1 ? 157 : 263, -.01, .88);
    points.push(...upperPoints, ...lowerPoints);
  }
  const edgeCount = Math.floor(edge / 4);
  for (const side of [1, -1]) {
    wingEdge(points, edgeCount, upper, side);
    wingEdge(points, edgeCount, lower, side);
  }
  const remaining = count - points.length;
  const antenna = Math.min(26, Math.floor(remaining * .3));
  for (let i = 0; i < remaining - antenna; i++) {
    const t = radicalInverse(i + 1, 3);
    const radius = .045 + .038 * Math.sin(t * Math.PI);
    points.push([(radicalInverse(i + 1, 2) * 2 - 1) * radius, -.35 + t * .94, .22]);
  }
  for (let i = 0; i < antenna; i++) {
    const side = i % 2 ? 1 : -1;
    const t = (Math.floor(i / 2) + .5) / Math.ceil(antenna / 2);
    points.push([side * (.035 + .24 * t ** 1.4), -.32 - .35 * t + .05 * Math.sin(t * Math.PI), .19]);
  }
  return points;
}

function cocoonPoints(count) {
  return Array.from({ length: count }, (_, i) => {
    const y = radicalInverse(i + 17, 3) * 1.42 - .72;
    const taper = .13 + .3 * Math.sin(Math.PI * (y + .72) / 1.42) ** .7;
    const x = (radicalInverse(i + 7, 2) * 2 - 1) * taper;
    return [x, y, Math.sin(i * 1.47) * .22];
  });
}

function segment(index) {
  const x = -.83 + index * .23;
  const y = .13 - .1 * Math.sin(index / 7 * Math.PI) + .02 * Math.sin(index * 1.7);
  return [x, y, index === 7 ? .225 : .123, index === 7 ? .24 : .21 + .025 * Math.sin(index / 7 * Math.PI)];
}

function caterpillarPoints(count) {
  const points = [];
  const interior = Math.floor(count * .77);
  const outlines = Math.floor(count * .12);
  const legs = Math.floor(count * .085);
  for (let i = 0; i < interior; i++) {
    const s = i % 8;
    const [cx, cy, rx, ry] = segment(s);
    const r = Math.sqrt(radicalInverse(Math.floor(i / 8) + s * 23 + 1, 2));
    const a = radicalInverse(Math.floor(i / 8) + s * 37 + 1, 3) * TAU;
    let x = cx + Math.cos(a) * r * rx;
    let y = cy + Math.sin(a) * r * ry;
    // The head keeps a tiny dark eye among the pale dots.
    if (s === 7 && (x - .85) ** 2 + (y - .055) ** 2 < .002) {
      x -= .055;
      y += .06;
    }
    points.push([x, y, Math.cos(a) * .14]);
  }
  for (let i = 0; i < outlines; i++) {
    const s = i % 8;
    const [cx, cy, rx, ry] = segment(s);
    const a = radicalInverse(Math.floor(i / 8) + s * 7 + 1, 2) * TAU;
    points.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, .18]);
  }
  for (let i = 0; i < legs; i++) {
    const s = i % 7;
    const [cx, cy] = segment(s);
    const t = (Math.floor(i / 7) + .5) / Math.ceil(legs / 7);
    points.push([cx + .055 * t + .035 * Math.sin(t * Math.PI), cy + .16 + .16 * t, .11]);
  }
  while (points.length < count) {
    const i = points.length - interior - outlines - legs;
    const side = i % 2 ? 1 : -1;
    const t = (Math.floor(i / 2) + .5) / Math.ceil((count - interior - outlines - legs) / 2);
    points.push([.79 + .16 * t + (side > 0 ? .055 : -.04) * t, -.08 - .2 * t, .15]);
  }
  return points;
}

export function createStoryMorph(count) {
  return [butterflyPoints(count), cocoonPoints(count), caterpillarPoints(count)];
}
