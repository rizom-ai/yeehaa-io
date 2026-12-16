// Keep sharply focused fibres separate from the haze and longer currents.
// Both come from the original exposure, with no extra particles or lights.
self.onmessage = ({ data: { points, width, height, depth } }) => {
  let seed = 43;
  function random() {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  const scatter = () => (random() + random() + random() - 1.5) * 2;
  const haze = new Float32Array(width * height);
  const fibres = depth ? new Float32Array(width * height) : haze;
  const unit = Math.sqrt(width * height) / 1100;
  const stars = points.map(([x, y]) => ({
    x: (x + 20) * width / 140,
    y: (y + 20) * height / 140,
  }));

  function expose(x, y, strength, light = haze) {
    const i = Math.floor(x), j = Math.floor(y);
    if (i < 0 || i >= width - 1 || j < 0 || j >= height - 1) return;
    const dx = x - i, dy = y - j, k = j * width + i;
    light[k] += strength * (1 - dx) * (1 - dy);
    light[k + 1] += strength * dx * (1 - dy);
    light[k + width] += strength * (1 - dx) * dy;
    light[k + width + 1] += strength * dx * dy;
  }

  // Vary the curve, the width of the particle spray and the depth of focus
  // along each strand. Both ends still meet their underlying links exactly.
  function filament(a, b, intensity) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const nx = -dy / length, ny = dx / length;
    const bend = length * (random() - .5) * 1.1;
    const twist = length * (random() - .5) * .9;
    const radius = Math.min(165 * unit, length * .55);
    const strands = Math.ceil(120 * unit * intensity);
    for (let s = 0; s < strands; s++) {
      const spread = radius * random() ** 1.6;
      const bow = bend + scatter() * spread;
      const turn = twist + scatter() * spread * .8;
      const blur = .12 + 38 * unit * random() ** 4;
      const brightness = (.022 + random() ** 5 * .31) * intensity;
      const plane = blur < 1.6 * unit ? fibres : haze;
      const step = (.4 + random() * 1.9) / length;
      for (let t = 0; t < 1; t += step) {
        const envelope = t * (1 - t) * 4;
        const offset = envelope * (bow + turn * (2 * t - 1));
        const fuzz = blur * (.2 + envelope);
        const x = a.x + dx * t + nx * offset + scatter() * fuzz;
        const y = a.y + dy * t + ny * offset + scatter() * fuzz;
        expose(x, y, brightness * (.09 + .91 * envelope), plane);
      }
    }
  }

  // Nearby pieces share dense fibres; longer connections are faint wisps.
  const drawn = new Set();
  for (const [i, star] of stars.entries()) {
    const neighbours = stars.map(({ x, y }, j) => ({ j, distance: Math.hypot(x - star.x, y - star.y) }))
      .sort((a, b) => a.distance - b.distance);
    for (const { j, distance } of neighbours.slice(1, 5)) {
      const key = Math.min(i, j) * stars.length + Math.max(i, j);
      if (drawn.has(key)) continue;
      drawn.add(key);
      filament(star, stars[j], Math.min(1, 180 * unit / distance));
    }
    // A diffuse corona and a handful of stray particles beyond the network.
    for (let k = 0; k < 6600 * unit; k++) {
      const radius = (14 + random() ** 2 * 115) * unit;
      expose(star.x + scatter() * radius, star.y + scatter() * radius * .85, .018 + random() ** 10 * .86);
    }
  }
  // Longer currents through the centres of neighbouring clusters connect
  // otherwise isolated islands. Let the trails leave the frame at both ends.
  const band = [];
  for (let i = 0; i < 7; i++) {
    const group = stars.filter(p => Math.floor((p.x / width * 1.4 - .2) * 7) === i);
    if (!group.length) continue;
    const mean = key => group.reduce((sum, p) => sum + p[key], 0) / group.length;
    band.push({ x: mean("x"), y: mean("y") });
  }
  if (band.length > 1) {
    band.unshift({ x: 0, y: height * .78 });
    band.push({ x: width, y: height * .15 });
    for (let s = 0; s < 230 * unit; s++) {
      const amplitude = (random() - .5) * height * .21;
      const phase = random() * 2;
      const blur = .3 + random() ** 4 * 30 * unit;
      const brightness = .025 + random() ** 6 * .16;
      for (let i = 1; i < band.length; i++) {
        const a = band[i - 1], b = band[i];
        const rise = b.y - a.y;
        for (let x = a.x; x < b.x; x += .85) {
          const t = (x - a.x) / (b.x - a.x);
          const y = a.y + rise * t * t * (3 - 2 * t);
          const wave = Math.sin((i - 1 + t) * 3.2 + phase);
          expose(x + scatter() * blur, y + wave * amplitude + scatter() * blur, brightness);
        }
      }
    }
  }
  for (let i = 0; i < width * height / 36; i++) {
    expose(random() * width, random() * height, random() ** 8 * .7);
  }

  const image = new ImageData(width, height);
  const tone = light => 255 * light / (light + .58);
  for (let i = 0; i < haze.length; i++) {
    // Pack both focal planes into a single lookup texture. Alpha retains the
    // original combined image for the flat renderer and context loss.
    image.data[4 * i] = depth ? tone(fibres[i]) : 245;
    image.data[4 * i + 1] = depth ? tone(haze[i]) : 240;
    image.data[4 * i + 2] = 229;
    image.data[4 * i + 3] = tone(haze[i] + (depth ? fibres[i] : 0));
  }
  self.postMessage(depth ? { image } : image, [image.data.buffer]);
  self.close();
};
