const TEXT_LIMIT = 90;
const INK = '#21152e';
const PAPER = '#fff3d4';
const COPY = {
  person: ['Sono qui per fare colpo', 'Modalità leggenda attivata', 'Edizione limitatissima'],
  animal: ['Saluti a quattro zampe', 'Comando io, ma con affetto', 'Specialista in coccole'],
  text: ['Fatto per farsi notare', 'Oggi porto il buonumore', 'Una grafica tutta mia'],
};

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function cropRect(image, height, centerX, centerY) {
  const maxHeight = Math.min(image.naturalHeight, image.naturalWidth / CROP_RATIO);
  const fitted = clamp(height, maxHeight * 0.16, maxHeight);
  const width = fitted * CROP_RATIO;
  return {
    x: clamp(centerX - width / 2, 0, image.naturalWidth - width),
    y: clamp(centerY - fitted / 2, 0, image.naturalHeight - fitted),
    width, height: fitted,
  };
}

function cartoon(image, crop, subject, kind) {
  const width = 560;
  const height = 700;
  const output = raster(width, height);
  output.imageSmoothingQuality = 'high';
  output.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  const original = output.getImageData(0, 0, width, height);
  const styled = output.createImageData(width, height);
  const cx = clamp((subject.x - crop.x) / crop.width, 0.27, 0.73) * width;
  const cy = clamp((subject.y - crop.y) / crop.height, 0.2, 0.60) * height;
  const radius = clamp(subject.size / crop.width, 0.25, 0.72) * width * 0.9;
  const pixels = original.data;

  function luminance(index) {
    return 0.3 * pixels[index] + 0.59 * pixels[index + 1] + 0.11 * pixels[index + 2];
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const fx = (x - cx) / radius;
      const fy = (y - cy) / radius;
      const influence = Math.max(0, 1 - (fx * fx + fy * fy));
      const deformation = influence ** 1.5;
      const sx = clamp(Math.round(x - (x - cx) * deformation * (kind === 'person' ? 0.38 : 0.28)), 0, width - 1);
      const sy = clamp(Math.round(y - (y - cy) * deformation * 0.29), 0, height - 1);
      const from = (sy * width + sx) * 4;
      const to = (y * width + x) * 4;
      const left = (sy * width + Math.max(0, sx - 2)) * 4;
      const right = (sy * width + Math.min(width - 1, sx + 2)) * 4;
      const top = (Math.max(0, sy - 2) * width + sx) * 4;
      const bottom = (Math.min(height - 1, sy + 2) * width + sx) * 4;
      const edge = Math.abs(luminance(left) - luminance(right)) + Math.abs(luminance(top) - luminance(bottom));
      const ink = clamp((edge - 24) / 135, 0, 0.55);
      const gray = luminance(from);
      for (let band = 0; band < 3; band++) {
        const saturated = gray + (pixels[from + band] - gray) * 1.25;
        const poster = Math.round(saturated / 24) * 24;
        const tint = band === 0 ? 9 : band === 2 ? -3 : 3;
        styled.data[to + band] = (poster * 0.72 + saturated * 0.28 + tint) * (1 - ink) + 32 * ink;
      }
      styled.data[to + 3] = pixels[from + 3];
    }
  }
  output.putImageData(styled, 0, 0);
  return output.canvas;
}

function portraitShape(x, y, width, height) {
  const path = new Path2D();
  const radius = width * 0.18;
  path.moveTo(x, y + radius);
  path.quadraticCurveTo(x, y, x + radius, y);
  path.lineTo(x + width - radius, y);
  path.quadraticCurveTo(x + width, y, x + width, y + radius);
  path.lineTo(x + width, y + height - 90);
  path.quadraticCurveTo(x + width, y + height, x + width - 90, y + height);
  path.lineTo(x + 90, y + height);
  path.quadraticCurveTo(x, y + height, x, y + height - 90);
  path.closePath();
  return path;
}

function hand(context, x, y, scale) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.lineWidth = 9;
  context.strokeStyle = INK;
  context.fillStyle = '#ffc994';
  const fingers = new Path2D(
    'M66 248 C57 229 51 215 36 201 L12 174 C-4 155 17 141 31 152 L62 175 '
    + 'L41 95 C35 73 58 66 66 86 L85 133 L76 51 C74 29 99 24 103 47 L118 127 '
    + 'L123 32 C125 11 150 13 150 35 L151 128 L171 54 C177 32 201 39 197 61 '
    + 'L188 142 C214 112 239 122 234 144 L222 194 C215 222 201 241 178 254 '
    + 'L173 277 L80 276 Z'
  );
  context.fill(fingers);
  context.stroke(fingers);
  context.stroke(new Path2D('M64 175 Q101 148 129 186 M153 154 Q172 130 188 142 M127 209 Q145 185 177 185'));
  const cuff = new Path2D('M73 253 Q125 275 181 253 L192 284 Q133 318 68 289 Z');
  context.fillStyle = '#a998ff';
  context.fill(cuff);
  context.stroke(cuff);
  context.restore();
}

function paw(context, x, y, scale) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.lineJoin = 'round';
  context.lineWidth = 9;
  context.strokeStyle = INK;
  context.fillStyle = '#f6bc83';
  const outline = new Path2D(
    'M78 287 Q59 249 43 219 Q25 198 30 170 Q8 157 12 123 Q14 94 35 94 '
    + 'Q47 94 57 108 Q45 82 57 56 Q68 31 89 40 Q105 47 109 79 Q107 45 124 29 '
    + 'Q150 10 167 38 Q178 55 170 88 Q185 61 207 72 Q230 83 221 116 Q216 136 208 145 '
    + 'Q232 162 215 200 Q201 232 181 245 L164 284 Q126 306 78 287 Z'
  );
  context.fill(outline);
  context.stroke(outline);
  context.fillStyle = '#e789a4';
  const pads = [
    [44, 131, 16, 22, -0.29], [80, 78, 16, 22, -0.2],
    [143, 62, 18, 24, 0.12], [198, 104, 16, 21, 0.42],
  ];
  for (const [px, py, rx, ry, angle] of pads) {
    context.beginPath();
    context.ellipse(px, py, rx, ry, angle, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  }
  const pad = new Path2D('M71 181 C69 156 92 126 116 138 Q149 122 175 163 C211 217 68 241 71 181 Z');
  context.fill(pad);
  context.stroke(pad);
  context.restore();
}

function drawMotion(context, x, y) {
  context.save();
  context.translate(x, y);
  context.lineCap = 'round';
  context.strokeStyle = '#a998ff';
  context.lineWidth = 16;
  context.stroke(new Path2D('M9 115 Q27 85 48 78 M55 54 Q81 22 107 29 M122 24 L142 8'));
  context.restore();
}

function wrapText(context, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/u)) {
    const next = line ? line + ' ' + word : word;
    if (context.measureText(next).width <= maxWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const letter of word) {
      if (line && context.measureText(line + letter).width > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawWords(context, text, y, maxSize) {
  let size = maxSize;
  let lines;
  do {
    context.font = `800 ${size}px "Studio Display", "Arial Black", sans-serif`;
    lines = wrapText(context, text, 1510);
    if (lines.length <= 3) break;
    size -= 8;
  } while (size >= 56);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  for (const [index, line] of lines.entries()) {
    const baseline = y + (index + 0.5) * size * 1.11;
    context.strokeStyle = PAPER;
    context.lineWidth = size * 0.16;
    context.strokeText(line, 900, baseline);
    context.fillStyle = INK;
    context.fillText(line, 900, baseline);
  }
  return y + lines.length * size * 1.11;
}

function makeGraphic({ image, crop, subject, kind, funny, gesture, text, mirrored }) {
  const context = raster(1800, 2470);
  let bottom = 0;
  if (image) {
    const width = funny && gesture ? 1100 : 1216;
    const height = width / CROP_RATIO;
    const x = funny && gesture ? 178 : (1800 - width) / 2;
    const y = 64;
    const shape = portraitShape(x, y, width, height);
    context.save();
    context.clip(shape);
    context.imageSmoothingQuality = 'high';
    if (funny) {
      context.drawImage(cartoon(image, crop, subject, kind), x, y, width, height);
    } else {
      context.drawImage(image, crop.x, crop.y, crop.width, crop.height, x, y, width, height);
    }
    context.restore();
    if (funny) {
      context.strokeStyle = INK;
      context.lineWidth = 17;
      context.stroke(shape);
      if (gesture) {
        drawMotion(context, 1430, 644);
        const drawGesture = kind === 'animal' ? paw : hand;
        drawGesture(context, 1100, 737, 2.12);
      }
    }
    bottom = y + height + 35;
  }
  if (text) bottom = drawWords(context, text, image ? bottom + 22 : 52, image ? 164 : 225);
  const output = raster(1800, Math.ceil(bottom + 64));
  if (mirrored) {
    output.translate(output.canvas.width, 0);
    output.scale(-1, 1);
  }
  output.drawImage(context.canvas, 0, 0);
  return output.canvas;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function png300(canvas) {
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw new Error('Il browser non ha prodotto un PNG.');
  const bytes = new Uint8Array(await png.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const density = new Uint8Array(21);
  const chunk = new DataView(density.buffer);
  chunk.setUint32(0, 9);
  density.set([112, 72, 89, 115], 4);
  chunk.setUint32(8, 11811);
  chunk.setUint32(12, 11811);
  density[16] = 1;
  chunk.setUint32(17, crc32(density.subarray(4, 17)));
  const parts = [bytes.subarray(0, 33), density];
  for (let offset = 33; offset + 12 <= bytes.length;) {
    const end = offset + view.getUint32(offset) + 12;
    if (String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)) !== 'pHYs') {
      parts.push(bytes.subarray(offset, end));
    }
    offset = end;
  }
  return new Blob(parts, { type: 'image/png' });
}
