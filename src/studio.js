const control = id => document.getElementById(id);
const file = control('file');
const subjectControl = control('subject');
const cropCanvas = control('crop');
const outputCanvas = control('output');
const outputContext = outputCanvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
const zoom = control('zoom');
const horizontal = control('horizontal');
const vertical = control('vertical');
const words = control('words');
const download = control('export');
const status = control('status');
let image = null;
let crop = null;
let suggestion = null;
let graphic = null;
let drag = null;
let scheduled = 0;
let uploadId = 0;
let lastPhrase = '';
const displayReady = document.fonts.load('800 48px "Studio Display"').catch(() => []);

function report(message, error = false) {
  status.textContent = message;
  status.dataset.error = error;
}

async function readPhoto(selected) {
  const url = URL.createObjectURL(selected);
  const photo = new Image();
  try {
    photo.src = url;
    await photo.decode();
    if (photo.naturalWidth * photo.naturalHeight > 30_000_000) {
      throw new Error('Scegli una foto da 30 megapixel o meno.');
    }
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function frameMapping() {
  const scale = Math.min(cropCanvas.width / image.naturalWidth, cropCanvas.height / image.naturalHeight);
  return {
    scale,
    x: (cropCanvas.width - image.naturalWidth * scale) / 2,
    y: (cropCanvas.height - image.naturalHeight * scale) / 2,
  };
}

function drawCrop() {
  if (!crop) return;
  const context = cropCanvas.getContext('2d', { willReadFrequently: true });
  const { scale, x, y } = frameMapping();
  context.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
  context.drawImage(image, x, y, image.naturalWidth * scale, image.naturalHeight * scale);
  const frame = {
    x: x + crop.x * scale, y: y + crop.y * scale,
    w: crop.width * scale, h: crop.height * scale,
  };
  context.save();
  const mask = new Path2D();
  mask.rect(0, 0, cropCanvas.width, cropCanvas.height);
  mask.rect(frame.x, frame.y, frame.w, frame.h);
  context.fillStyle = '#21142d99';
  context.fill(mask, 'evenodd');
  context.lineWidth = 3;
  context.strokeStyle = '#f5cbff';
  context.strokeRect(frame.x, frame.y, frame.w, frame.h);
  context.setLineDash([5, 6]);
  context.lineWidth = 1.4;
  context.strokeStyle = '#fff6ffb0';
  context.beginPath();
  context.moveTo(frame.x, frame.y + frame.h * 0.39);
  context.lineTo(frame.x + frame.w, frame.y + frame.h * 0.39);
  context.stroke();
  context.restore();
}

function updateCrop(height, centerX, centerY) {
  crop = cropRect(image, height, centerX, centerY);
  const maxHeight = Math.min(image.naturalHeight, image.naturalWidth / CROP_RATIO);
  const freeX = image.naturalWidth - crop.width;
  const freeY = image.naturalHeight - crop.height;
  zoom.value = Math.round((1 - crop.height / maxHeight) / 0.84 * 100);
  horizontal.disabled = freeX < 0.01;
  vertical.disabled = freeY < 0.01;
  horizontal.value = freeX ? Math.round(crop.x / freeX * 100) : 50;
  vertical.value = freeY ? Math.round(crop.y / freeY * 100) : 50;
  drawCrop();
  queueGraphic();
}

function propose() {
  suggestion = suggestCrop(image, subjectControl.value);
  const detected = suggestion.type === 'animal' ? 'Volto di gatto rilevato' : 'Volto umano rilevato';
  control('detection').textContent = suggestion.detected
    ? detected + ' · Trascina per rifinire'
    : 'Ritaglio stimato · Inquadra testa e parte alta del busto o del petto';
  control('crop-wrap').hidden = false;
  updateCrop(suggestion.height, suggestion.x + suggestion.width / 2, suggestion.y + suggestion.height / 2);
}

file.addEventListener('change', async () => {
  const selected = file.files[0];
  if (!selected) return;
  const id = ++uploadId;
  report('Apertura della foto…');
  try {
    const loaded = await readPhoto(selected);
    if (id !== uploadId) return;
    image = loaded;
    control('remove').hidden = false;
    propose();
  } catch (error) {
    if (id === uploadId) report('Impossibile aprire la foto. ' + error.message, true);
  } finally {
    if (id === uploadId) file.value = '';
  }
});

control('remove').addEventListener('click', () => {
  uploadId++;
  file.value = '';
  image = crop = suggestion = null;
  control('remove').hidden = true;
  control('crop-wrap').hidden = true;
  queueGraphic();
});

subjectControl.addEventListener('change', () => {
  if (image) propose();
});

zoom.addEventListener('input', () => {
  const maximum = Math.min(image.naturalHeight, image.naturalWidth / CROP_RATIO);
  updateCrop(maximum * (1 - 0.84 * Number(zoom.value) / 100),
    crop.x + crop.width / 2, crop.y + crop.height / 2);
});

for (const slider of [horizontal, vertical]) {
  slider.addEventListener('input', () => {
    updateCrop(crop.height,
      (image.naturalWidth - crop.width) * Number(horizontal.value) / 100 + crop.width / 2,
      (image.naturalHeight - crop.height) * Number(vertical.value) / 100 + crop.height / 2);
  });
}

function pointerPosition(event) {
  const bounds = cropCanvas.getBoundingClientRect();
  const mapping = frameMapping();
  return {
    x: ((event.clientX - bounds.left) * cropCanvas.width / bounds.width - mapping.x) / mapping.scale,
    y: ((event.clientY - bounds.top) * cropCanvas.height / bounds.height - mapping.y) / mapping.scale,
  };
}

cropCanvas.addEventListener('pointerdown', event => {
  if (!image || event.button !== 0) return;
  const point = pointerPosition(event);
  const centerX = crop.x + crop.width / 2;
  const centerY = crop.y + crop.height / 2;
  const inside = point.x >= crop.x && point.x <= crop.x + crop.width
    && point.y >= crop.y && point.y <= crop.y + crop.height;
  drag = { id: event.pointerId, x: inside ? point.x - centerX : 0, y: inside ? point.y - centerY : 0 };
  cropCanvas.setPointerCapture(event.pointerId);
  updateCrop(crop.height, point.x - drag.x, point.y - drag.y);
});

cropCanvas.addEventListener('pointermove', event => {
  if (!drag || drag.id !== event.pointerId || !image) return;
  const point = pointerPosition(event);
  updateCrop(crop.height, point.x - drag.x, point.y - drag.y);
});
cropCanvas.addEventListener('lostpointercapture', () => { drag = null; });

function limitWords() {
  const letters = Array.from(words.value).slice(0, TEXT_LIMIT);
  const value = letters.join('');
  if (words.value !== value) words.value = value;
  control('counter').value = `${letters.length} / ${TEXT_LIMIT}`;
}

words.addEventListener('input', () => {
  limitWords();
  queueGraphic();
});

control('phrase').addEventListener('click', () => {
  const options = COPY[suggestion?.type || 'text'].filter(phrase => phrase !== lastPhrase);
  lastPhrase = options[Math.floor(Math.random() * options.length)];
  words.value = lastPhrase;
  limitWords();
  queueGraphic();
  words.focus();
});

for (const id of ['real', 'funny', 'gesture', 'mirror']) control(id).addEventListener('change', queueGraphic);

function queueGraphic() {
  clearTimeout(scheduled);
  control('gesture-option').hidden = !image || !control('funny').checked;
  download.disabled = true;
  scheduled = setTimeout(() => generate(false), 160);
}

async function generate(explicit) {
  clearTimeout(scheduled);
  await displayReady;
  const text = words.value.trim();
  if (!image && !text) {
    graphic = null;
    download.disabled = true;
    outputCanvas.hidden = true;
    control('placeholder').hidden = false;
    control('dimensions').textContent = 'PNG trasparente · 300 dpi';
    report(explicit ? 'Aggiungi una foto o scrivi del testo.' : '', explicit);
    return;
  }
  try {
    graphic = makeGraphic({
      image, crop, text, subject: suggestion?.subject,
      kind: suggestion?.type, funny: control('funny').checked, gesture: control('gesture').checked,
      mirrored: control('mirror').checked,
    });
    outputCanvas.width = graphic.width;
    outputCanvas.height = graphic.height;
    outputContext.drawImage(graphic, 0, 0);
    outputCanvas.hidden = false;
    control('placeholder').hidden = true;
    control('dimensions').textContent = `${graphic.width} × ${graphic.height} px · 300 dpi`;
    download.disabled = false;
    report(explicit ? 'Grafica pronta per l’esportazione.' : '');
  } catch (error) {
    graphic = null;
    download.disabled = true;
    outputCanvas.hidden = true;
    control('placeholder').hidden = false;
    report('Impossibile generare la grafica. ' + error.message, true);
  }
}

control('generate').addEventListener('click', () => generate(true));
download.addEventListener('click', async () => {
  if (!graphic || download.disabled) return;
  const snapshot = graphic;
  try {
    const blob = await png300(snapshot);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.download = 'PraticoPixel-transfer.png';
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    report('PNG esportato con sfondo trasparente.');
  } catch (error) {
    report('Impossibile esportare il PNG. ' + error.message, true);
  }
});
