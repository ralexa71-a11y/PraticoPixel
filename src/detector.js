const CROP_RATIO = 0.8;

function raster(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
}

function integralImages(data, width, height) {
  const stride = width + 1;
  const sum = new Float64Array(stride * (height + 1));
  const squared = new Float64Array(sum.length);
  for (let y = 0; y < height; y++) {
    let line = 0;
    let squares = 0;
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      const pixel = (77 * data[index] + 150 * data[index + 1] + 29 * data[index + 2]) / 256;
      const gray = pixel * data[index + 3] / 255 + 127 * (1 - data[index + 3] / 255);
      line += gray;
      squares += gray * gray;
      const previous = y * stride + x + 1;
      sum[previous + stride] = sum[previous] + line;
      squared[previous + stride] = squared[previous] + squares;
    }
  }
  return { sum, squared, stride };
}

function area(table, start, width, height, stride) {
  const bottom = start + height * stride;
  return table[bottom + width] - table[bottom] - table[start + width] + table[start];
}

function passedCascade(model, sum, squared, stride, offset) {
  const [window, features, stages] = model;
  const inner = window - 2;
  const origin = offset + stride + 1;
  const count = inner * inner;
  const total = area(sum, origin, inner, inner, stride);
  const sumSquared = area(squared, origin, inner, inner, stride);
  const norm = Math.sqrt(count * sumSquared - total * total);
  if (!(norm > count * 3)) return false;
  for (const [minimum, trees] of stages) {
    let score = 0;
    for (const [nodes, leaves] of trees) {
      let node = 0;
      do {
        const start = node * 4;
        const feature = nodes[start + 2];
        let value = 0;
        for (const [x, y, width, height, weight] of features[feature]) {
          value += weight * area(sum, offset + y * stride + x, width, height, stride);
        }
        node = nodes[start + (value < nodes[start + 3] * norm ? 0 : 1)];
      } while (node > 0);
      score += leaves[-node];
    }
    if (score < minimum - 0.00001) return false;
  }
  return true;
}

function detectFrontal(image, kind) {
  const model = MODELS[kind];
  const window = model[0];
  const hits = [];
  const shortSide = Math.min(image.naturalWidth, image.naturalHeight);
  const longSide = Math.max(image.naturalWidth, image.naturalHeight);
  const firstScale = Math.min(1, 384 / longSide);
  for (let scale = firstScale; scale * shortSide >= window; scale /= 1.10) {
    const width = Math.round(image.naturalWidth * scale);
    const height = Math.round(image.naturalHeight * scale);
    const context = raster(width, height);
    context.drawImage(image, 0, 0, width, height);
    const { sum, squared, stride } = integralImages(context.getImageData(0, 0, width, height).data, width, height);
    for (let y = 0; y <= height - window; y += 2) {
      for (let x = 0; x <= width - window; x += 2) {
        if (passedCascade(model, sum, squared, stride, y * stride + x)) {
          hits.push({ x: (x + window / 2) / scale, y: (y + window / 2) / scale, size: window / scale });
        }
      }
    }
  }
  let best = null;
  let bestScore = 0;
  for (const hit of hits) {
    const neighbors = hits.filter(other => (
      Math.abs(other.x - hit.x) < hit.size * 0.26
      && Math.abs(other.y - hit.y) < hit.size * 0.26
      && Math.abs(other.size - hit.size) < hit.size * 0.46
    ));
    const score = neighbors.length * Math.sqrt(hit.size / shortSide);
    if (neighbors.length >= 3 && score > bestScore) {
      bestScore = score;
      best = { x: 0, y: 0, size: 0, score };
      for (const other of neighbors) {
        best.x += other.x / neighbors.length;
        best.y += other.y / neighbors.length;
        best.size += other.size / neighbors.length;
      }
    }
  }
  return best;
}

function estimateSubject(image, type) {
  const width = 64;
  const height = 64;
  const context = raster(width, height);
  context.drawImage(image, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  const background = [
    [2, 2], [width - 3, 2], [2, 16], [width - 3, 16],
  ].map(([x, y]) => (y * width + x) * 4);
  let edgeX = 0;
  let edgeY = 0;
  let total = 0;
  for (let y = 4; y < (type === 'animal' ? 28 : 45); y++) {
    for (let x = 4; x < width - 4; x++) {
      const index = (y * width + x) * 4;
      let edge = 0;
      for (let color = 0; color < 3; color++) {
        const point = index + color;
        edge += Math.abs(data[point + 4] - data[point - 4]);
        edge += Math.abs(data[point + width * 4] - data[point - width * 4]);
      }
      const contrast = Math.min(...background.map(sample =>
        Math.abs(data[index] - data[sample]) + Math.abs(data[index + 1] - data[sample + 1])
        + Math.abs(data[index + 2] - data[sample + 2])
      ));
      const centerWeight = 1 - Math.abs(x - width / 2) / width;
      const weight = (Math.min(edge, 180) + (type === 'animal' ? contrast ** 2 / 150 : 0)) * centerWeight * data[index + 3] / 255;
      edgeX += x * weight;
      edgeY += y * weight;
      total += weight;
    }
  }
  return {
    x: image.naturalWidth * (total ? edgeX / total / width : 0.5),
    y: image.naturalHeight * (total ? edgeY / total / height : 0.36),
    size: Math.min(image.naturalWidth, image.naturalHeight) * (type === 'animal' ? 0.24 : 0.29),
  };
}

function suggestCrop(image, kind) {
  const human = kind === 'animal' ? null : detectFrontal(image, 'person');
  const animal = kind === 'person' ? null : detectFrontal(image, 'animal');
  const detected = human && (!animal || human.score >= animal.score) ? human : animal;
  const type = kind === 'auto' ? (detected === animal && animal ? 'animal' : 'person') : kind;
  const subject = detected || estimateSubject(image, type);
  const maxHeight = Math.min(image.naturalHeight, image.naturalWidth / CROP_RATIO);
  const height = Math.min(maxHeight, subject.size * (type === 'person' ? 3.2 : 2.85));
  const width = height * CROP_RATIO;
  return {
    type, detected: Boolean(detected), subject,
    x: subject.x - width / 2,
    y: subject.y - height * (type === 'person' ? 0.37 : 0.43),
    width, height,
  };
}
