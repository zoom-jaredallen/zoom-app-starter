import process from 'node:process';

const advisory = process.argv.includes('--advisory');
try {
  const { chromium } = await import('@playwright/test');
  // Headless Playwright may use a different executable from chromium.executablePath().
  const browser = await chromium.launch({ headless: true, timeout: 10000 });
  await browser.close();
  console.log('Playwright headless Chromium is ready.');
} catch (error) {
  if (error.code === 'ERR_MODULE_NOT_FOUND') {
    if (!advisory) console.error('Install the development dependencies with npm ci --include=dev.');
  } else if (error.message.includes("Executable doesn't exist")) {
    console.error('Playwright headless Chromium is missing for this installation. Run: npx playwright install chromium');
  } else {
    console.error('Playwright headless Chromium could not start:', error.message);
  }
  if (!advisory) process.exitCode = 1;
}
