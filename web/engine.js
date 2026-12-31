/* Independent, dependency-free chroma-key processing for browser video. */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const wrapHue = (h) => ((h % 360) + 360) % 360;

export function rgbToHsv(r, g, b) {
  const top = Math.max(r, g, b), bottom = Math.min(r, g, b), d = top - bottom;
  let h = 0;
  if (d) {
    if (top === r) h = 60 * (g - b) / d;
    else if (top === g) h = 120 + 60 * (b - r) / d;
    else h = 240 + 60 * (r - g) / d;
  }
  return { h: wrapHue(h), s: top ? d / top : 0, v: top / 255 };
}

export function hexToHsv(hex) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new TypeError('Expected #rrggbb');
  return rgbToHsv(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
}

export function hueDistance(a, b) {
  const d = Math.abs(wrapHue(a) - wrapHue(b));
  return Math.min(d, 360 - d);
}

// Sorting network for five numbers. Background capture uses five temporally
// spaced samples, rejecting up to two transient outliers for each channel.
function median5(a, b, c, d, e) {
  let t;
  if (a > b) { t = a; a = b; b = t; }
  if (d > e) { t = d; d = e; e = t; }
  if (c > e) { t = c; c = e; e = t; }
  if (c > d) { t = c; c = d; d = t; }
  if (a > d) { t = a; a = d; d = t; }
  if (a > c) { t = a; a = c; c = t; }
  if (b > e) { t = b; b = e; e = t; }
  if (b > d) { t = b; b = d; d = t; }
  if (b > c) { t = b; b = c; c = t; }
  return c;
}

export function medianBackground(samples) {
  if (!Array.isArray(samples) || !samples.length || samples.length > 11 || samples.length % 2 !== 1) {
    throw new RangeError('Provide an odd number of frames (1–11).');
  }
  const n = samples.length, length = samples[0].length;
  if (!length || length % 4 || samples.some(s => s.length !== length)) throw new RangeError('Frame sizes must match.');
  const output = new Uint8ClampedArray(length);
  if (n === 5) {
    const [a, b, c, d, e] = samples;
    for (let i = 0; i < length; i += 4) {
      output[i] = median5(a[i], b[i], c[i], d[i], e[i]);
      output[i + 1] = median5(a[i + 1], b[i + 1], c[i + 1], d[i + 1], e[i + 1]);
      output[i + 2] = median5(a[i + 2], b[i + 2], c[i + 2], d[i + 2], e[i + 2]);
      output[i + 3] = 255;
    }
  } else {
    const values = new Uint8Array(n), mid = n >> 1;
    for (let i = 0; i < length; i++) {
      if ((i & 3) === 3) { output[i] = 255; continue; }
      for (let j = 0; j < n; j++) {
        const v = samples[j][i];
        let k = j;
        while (k && values[k - 1] > v) { values[k] = values[k - 1]; k--; }
        values[k] = v;
      }
      output[i] = values[mid];
    }
  }
  return output;
}

export function sampleColor(frame, width, height, x, y, radius = 3) {
  if (frame.length !== width * height * 4 || width < 1 || height < 1) throw new RangeError('Invalid frame.');
  x = clamp(Math.floor(x), 0, width - 1); y = clamp(Math.floor(y), 0, height - 1);
  const center = (y * width + x) * 4;
  const ref = rgbToHsv(frame[center], frame[center + 1], frame[center + 2]);
  const r = clamp(Math.round(radius), 0, 10);
  let red = 0, green = 0, blue = 0, weightSum = 0;
  for (let yy = Math.max(0, y - r); yy <= Math.min(height - 1, y + r); yy++) {
    for (let xx = Math.max(0, x - r); xx <= Math.min(width - 1, x + r); xx++) {
      const p = (yy * width + xx) * 4;
      const hsv = rgbToHsv(frame[p], frame[p + 1], frame[p + 2]);
      if (ref.s > 0.35 && (hsv.s < 0.22 || hueDistance(ref.h, hsv.h) > 40)) continue;
      const spatial = 1 / (1 + (xx - x) ** 2 + (yy - y) ** 2);
      const weight = spatial * (0.5 + hsv.s);
      red += frame[p] * weight; green += frame[p + 1] * weight; blue += frame[p + 2] * weight; weightSum += weight;
    }
  }
  const hex = v => Math.round(v).toString(16).padStart(2, '0');
  return '#' + hex(weightSum ? red / weightSum : frame[center]) + hex(weightSum ? green / weightSum : frame[center + 1]) + hex(weightSum ? blue / weightSum : frame[center + 2]);
}

// 3x3 morphology is separable. Clamp boundary coordinates to avoid
// eroding an object simply because it touches the edge of the camera.
function morph3(src, dst, scratch, w, h, dilation) {
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const p = row + x;
      const a = src[p - (x > 0 ? 1 : 0)], b = src[p], c = src[p + (x < w - 1 ? 1 : 0)];
      scratch[p] = dilation ? (a | b | c) : (a & b & c);
    }
  }
  for (let y = 0; y < h; y++) {
    const row = y * w, above = y > 0 ? row - w : row, below = y < h - 1 ? row + w : row;
    for (let x = 0; x < w; x++) {
      const a = scratch[above + x], b = scratch[row + x], c = scratch[below + x];
      dst[row + x] = dilation ? (a | b | c) : (a & b & c);
    }
  }
}

// Separable rolling box filter. Memory and cost remain linear in frame size
// even as the softness radius changes.
function feather(src, dst, horizontal, w, h, radius) {
  if (radius === 0) { dst.set(src); return; }
  const size = radius * 2 + 1, area = size * size;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += src[row + clamp(i, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      horizontal[row + x] = sum;
      sum += src[row + Math.min(w - 1, x + radius + 1)] - src[row + Math.max(0, x - radius)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += horizontal[clamp(i, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = Math.round(sum / area);
      sum += horizontal[Math.min(h - 1, y + radius + 1) * w + x] - horizontal[Math.max(0, y - radius) * w + x];
    }
  }
}

export class ChromaEngine {
  constructor(width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new RangeError('Invalid dimensions.');
    this.width = width; this.height = height;
    const n = width * height;
    this.raw = new Uint8Array(n);
    this.a = new Uint8Array(n);
    this.b = new Uint8Array(n);
    this.scratch = new Uint8Array(n);
    this.mask = new Uint8Array(n);
    this.horizontal = new Uint16Array(n);
  }

  process(frame, background, settings, output) {
    const w = this.width, h = this.height, n = w * h;
    if (frame.length !== n * 4 || output.length !== n * 4 || (background && background.length !== n * 4)) {
      throw new RangeError('Frame dimensions do not match engine.');
    }
    const target = wrapHue(settings.hue), tolerance = clamp(settings.tolerance, 0, 180);
    const minSat = clamp(settings.minSaturation, 0, 1), minValue = clamp(settings.minValue, 0, 1) * 255;
    const softness = clamp(Math.round(settings.softness), 0, 8), opacity = clamp(settings.opacity, 0, 1);
    const raw = this.raw;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const r = frame[p], g = frame[p + 1], b = frame[p + 2];
      const top = Math.max(r, g, b), bottom = Math.min(r, g, b), d = top - bottom;
      if (top < minValue || d === 0 || d < top * minSat) { raw[i] = 0; continue; }
      let hue;
      if (top === r) { hue = 60 * (g - b) / d; if (hue < 0) hue += 360; }
      else if (top === g) hue = 120 + 60 * (b - r) / d;
      else hue = 240 + 60 * (r - g) / d;
      const diff = Math.abs(hue - target);
      raw[i] = Math.min(diff, 360 - diff) <= tolerance ? 255 : 0;
    }
    if (settings.cleanup) {
      morph3(raw, this.a, this.scratch, w, h, false);  // opening: remove noise
      morph3(this.a, this.b, this.scratch, w, h, true);
      morph3(this.b, this.a, this.scratch, w, h, true); // closing: fill pinholes
      morph3(this.a, raw, this.scratch, w, h, false);
    }
    feather(raw, this.mask, this.horizontal, w, h, softness);
    if (!background || opacity === 0) { output.set(frame); return this.mask; }
    const mask = this.mask, factor = opacity / 255;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const alpha = mask[i] * factor;
      if (alpha === 0) {
        output[p] = frame[p]; output[p + 1] = frame[p + 1]; output[p + 2] = frame[p + 2];
      } else if (alpha === 1) {
        output[p] = background[p]; output[p + 1] = background[p + 1]; output[p + 2] = background[p + 2];
      } else {
        output[p] = frame[p] + (background[p] - frame[p]) * alpha;
        output[p + 1] = frame[p + 1] + (background[p + 1] - frame[p + 1]) * alpha;
        output[p + 2] = frame[p + 2] + (background[p + 2] - frame[p + 2]) * alpha;
      }
      output[p + 3] = 255;
    }
    return mask;
  }
}
