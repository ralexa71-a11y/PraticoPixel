const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const [htmlPath, fixturePath, outputPath] = process.argv.slice(2);

async function run() {
  await fs.mkdir(outputPath, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--disable-gpu', '--no-sandbox'],
  });
  try {
    const context = await browser.newContext({
      offline: true, acceptDownloads: true, viewport: { width: 1360, height: 960 },
    });
    const page = await context.newPage();
    const errors = [];
    const network = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/^https?:/i.test(request.url())) network.push(request.url()); });
    if (process.env.PP_DOCUMENT_CONTENT) {
      await page.setContent(await fs.readFile(htmlPath, 'utf8'));
    } else {
      await page.goto(pathToFileURL(path.resolve(htmlPath)).href);
    }
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#generate').click();
    assert.match(await page.locator('#status').textContent(), /Aggiungi una foto/);

    async function exportGraphic(filename) {
      await page.locator('#generate').click();
      await page.getByText('Grafica pronta per l’esportazione.').waitFor();
      assert.equal(await page.evaluate(() => outputContext.getImageData(0, 0, 1, 1).data[3]), 0);
      const destination = path.join(outputPath, filename);
      const downloaded = page.waitForEvent('download');
      await page.locator('#export').click();
      await (await downloaded).saveAs(destination);
      const bytes = await fs.readFile(destination);
      assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
      assert.equal(bytes.readUInt32BE(16), 1800);
      assert.equal(bytes[25], 6);
      assert.equal(bytes.subarray(37, 41).toString(), 'pHYs');
      assert.equal(bytes.readUInt32BE(41), 11811);
      return bytes;
    }

    async function photograph(filename, width, detection) {
      await page.locator('#file').setInputFiles(path.join(fixturePath, filename));
      await page.waitForFunction(expected => image?.naturalWidth === expected, width);
      await page.getByText(detection, { exact: false }).waitFor({ timeout: 10000 });
      console.log(await page.locator('#detection').textContent());
    }

    await photograph('astronaut.png', 512, 'Volto umano rilevato');
    const original = await exportGraphic('01-persona-reale.png');
    const before = await page.evaluate(() => ({ ...crop }));
    await page.locator('#zoom').focus();
    await page.keyboard.press('ArrowRight');
    const zoomed = await page.evaluate(() => ({ ...crop }));
    assert.ok(zoomed.height < before.height);
    await page.keyboard.press('ArrowLeft');
    await page.locator('#funny').check();
    const funny = await exportGraphic('02-persona-buffa-mano.png');
    assert.notDeepEqual(funny, original);
    await page.locator('#words').fill('Missione: buonumore!');
    const combined = await exportGraphic('06-persona-con-testo.png');
    assert.ok(combined.readUInt32BE(20) > funny.readUInt32BE(20));
    await page.screenshot({ path: path.join(outputPath, 'anteprima-studio.png') });

    await page.locator('#words').fill('');
    await page.locator('#real').check();
    await page.locator('#subject').selectOption('animal');
    await photograph('dog.jpg', 1546, 'Ritaglio stimato');
    assert.equal(await page.evaluate(() => suggestion.type), 'animal');
    await exportGraphic('03-animale-reale.png');
    await page.locator('#funny').check();
    const paw = await exportGraphic('04-animale-buffo-zampa.png');
    assert.notDeepEqual(paw, funny);
    await page.locator('#gesture').uncheck();
    const noGesture = await exportGraphic('verifica-senza-gesto.png');
    assert.notDeepEqual(noGesture, paw);
    await fs.unlink(path.join(outputPath, 'verifica-senza-gesto.png'));

    await page.locator('#remove').click();
    await page.locator('#phrase').click();
    assert.ok((await page.locator('#words').inputValue()).length > 0);
    await page.locator('#words').fill('È'.repeat(100));
    assert.equal(await page.locator('#counter').textContent(), '90 / 90');
    await page.locator('#words').fill('Fatto per farsi notare');
    const text = await exportGraphic('05-solo-testo.png');
    assert.ok(text.readUInt32BE(20) < original.readUInt32BE(20));
    await page.locator('#mirror').check();
    const mirror = await exportGraphic('verifica-specchio.png');
    assert.notDeepEqual(mirror, text);
    assert.equal(mirror.readUInt32BE(20), text.readUInt32BE(20));
    await fs.unlink(path.join(outputPath, 'verifica-specchio.png'));
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
    console.log('Passati: rilevamento, ritaglio, modalità reale/buffa, testo, specchio, PNG 300 dpi e assenza di richieste di rete.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
