// Mobile Lighthouse 13 + Puppeteer interaction-to-next-paint baseline harness.
// Usage: npm run perf -- --runs 3 [--url http://127.0.0.1:3000]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

function readArg(name, fallback) {
  const index = args.indexOf(name);
  if (index === -1) return fallback;
  const value = args[index + 1];
  return value && !value.startsWith('--') ? value : fallback;
}

const RUNS = Math.max(1, Number(readArg('--runs', '1')) || 1);
const EXTERNAL_URL = readArg('--url', process.env.PERF_URL || '');
const PORT = Number(process.env.PERF_PORT || 3210);
const BASE_URL = EXTERNAL_URL || `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.join(ROOT, 'perf-results');

const PAGES = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'shop', label: 'Shop', path: '/shop' },
  { id: 'product', label: 'Product', path: '/product/terracotta-vessel' },
];

const VIEWPORT = { width: 412, height: 823, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const MOBILE_THROTTLING = {
  rttMs: 150,
  throughputKbps: 1638.4,
  cpuSlowdownMultiplier: 4,
  requestLatencyMs: 562.5,
  downloadThroughputKbps: 1474.56,
  uploadThroughputKbps: 675,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    (() => {
      try {
        return puppeteer.executablePath();
      } catch (error) {
        return null;
      }
    })(),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No Chrome executable found. Set CHROME_PATH to a Chrome/Chromium binary.');
}

async function waitForServer(url, timeoutMs = 45_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${url}/api/config`);
      if (response.ok) return;
    } catch (error) {
      /* server not ready yet */
    }
    await sleep(300);
  }
  throw new Error(`Server did not become ready at ${url}`);
}

async function startServer() {
  if (EXTERNAL_URL) return null;
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html is missing. Run `npm run build` before `npm run perf`.');
  }
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  await waitForServer(BASE_URL);
  return child;
}

function metric(lhr, auditId) {
  const audit = lhr.audits[auditId];
  return audit && typeof audit.numericValue === 'number' ? audit.numericValue : null;
}

function findNodeInDetails(details) {
  if (!details) return null;
  const items = details.items || [];
  for (const item of items) {
    if (item && item.node && item.node.nodeLabel) return item.node;
    if (item && item.items) {
      const nested = findNodeInDetails(item);
      if (nested) return nested;
    }
  }
  return null;
}

function extractLcpElement(lhr) {
  // Lighthouse 13 moved the LCP element node into the LCP insight audits.
  for (const auditId of [
    'largest-contentful-paint-element',
    'lcp-breakdown-insight',
    'lcp-discovery-insight',
  ]) {
    const audit = lhr.audits[auditId];
    if (!audit) continue;
    const items = audit.details?.items || [];
    const direct = items.find((item) => item.type === 'node' && item.nodeLabel);
    const describe = (candidate) => {
      const snippet = candidate.snippet || '';
      const selector = candidate.selector || '';
      const isImage = snippet.trim().startsWith('<img') || /(^|[\s>])img([.#\s]|$)/.test(selector);
      return {
        label: candidate.nodeLabel || snippet || 'unknown',
        snippet,
        selector,
        tag: isImage ? 'IMG' : 'NODE',
      };
    };
    if (direct) return describe(direct);
    const node = findNodeInDetails(audit.details);
    if (node) return describe(node);
  }
  return { label: 'not reported', snippet: '', selector: '', tag: 'UNKNOWN' };
}

async function runLighthouse(port, pageUrl) {
  const result = await lighthouse(pageUrl, {
    port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance'],
    formFactor: 'mobile',
    screenEmulation: {
      mobile: true,
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: VIEWPORT.deviceScaleFactor,
      disabled: false,
    },
    throttling: MOBILE_THROTTLING,
    throttlingMethod: 'simulate',
  });
  const lhr = result.lhr;
  return {
    score: lhr.categories.performance.score,
    fcp: metric(lhr, 'first-contentful-paint'),
    lcp: metric(lhr, 'largest-contentful-paint'),
    cls: metric(lhr, 'cumulative-layout-shift'),
    tbt: metric(lhr, 'total-blocking-time'),
    speedIndex: metric(lhr, 'speed-index'),
    tti: metric(lhr, 'interactive'),
    totalBytes: metric(lhr, 'total-byte-weight'),
    lcpElement: extractLcpElement(lhr),
    warnings: lhr.runWarnings || [],
  };
}

async function installInpObserver(page) {
  await page.evaluateOnNewDocument(() => {
    window.__tkEvents = [];
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.interactionId && entry.duration >= 16) {
            window.__tkEvents.push({
              name: entry.name,
              duration: entry.duration,
              interactionId: entry.interactionId,
              startTime: entry.startTime,
            });
          }
        }
      });
      observer.observe({ type: 'event', buffered: true, durationThreshold: 16 });
    } catch (error) {
      window.__tkObserverError = String(error);
    }

    window.__tkInpSince = (startTime) => {
      const groups = new Map();
      for (const entry of window.__tkEvents) {
        if (entry.startTime < startTime) continue;
        const key = entry.interactionId;
        const current = groups.get(key) || { duration: 0, name: entry.name };
        if (entry.duration > current.duration) {
          current.duration = entry.duration;
          current.name = entry.name;
        }
        groups.set(key, current);
      }
      let duration = 0;
      let name = '';
      for (const group of groups.values()) {
        if (group.duration > duration) {
          duration = group.duration;
          name = group.name;
        }
      }
      return { value: Number(duration.toFixed(1)), interactions: groups.size, name };
    };
  });
}

async function measureFlow(page, flow) {
  await page.goto(`${BASE_URL}${flow.path}`, { waitUntil: 'networkidle0', timeout: 120_000 });
  await page.waitForSelector(flow.readySelector, { timeout: 60_000 });
  await sleep(2000);

  const start = await page.evaluate(() => performance.now());
  await flow.actions(page);
  await sleep(900);

  const result = await page.evaluate((since) => window.__tkInpSince(since), start);
  return result;
}

const FLOWS = [
  {
    id: 'home',
    label: 'Home (carousel-next + newsletter typing)',
    path: '/',
    readySelector: '[data-testid="product-card"]',
    actions: async (page) => {
      await page.click('[data-testid="carousel-next"]');
      await sleep(400);
      await page.click('[data-testid="newsletter-email"]');
      await page.type('[data-testid="newsletter-email"]', 'kiln', { delay: 80 });
    },
  },
  {
    id: 'shop',
    label: 'Shop (search typing + category + sort)',
    path: '/shop',
    readySelector: '[data-testid="product-grid"] [data-testid="product-card"]',
    actions: async (page) => {
      await page.click('[data-testid="search-input"]');
      await page.type('[data-testid="search-input"]', 'vase', { delay: 80 });
      await sleep(400);
      await page.click('[data-testid="category-vases"]');
      await sleep(300);
      await page.select('[data-testid="sort-select"]', 'price-asc');
    },
  },
  {
    id: 'product',
    label: 'Product (size-M + add-to-cart + show-all-reviews)',
    path: '/product/terracotta-vessel',
    readySelector: '[data-testid="product-title"]',
    actions: async (page) => {
      await page.click('[data-testid="size-M"]');
      await sleep(400);
      await page.click('[data-testid="add-to-cart"]');
      await sleep(400);
      await page.click('[data-testid="show-all-reviews"]');
    },
  },
];

async function measureInteractions(runIndex) {
  const results = {};
  for (const flow of FLOWS) {
    const browser = await puppeteer.launch({
      headless: true,
      executablePath: resolveChromePath(),
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars'],
    });
    try {
      const page = await browser.newPage();
      await page.setViewport(VIEWPORT);
      await installInpObserver(page);
      const cdp = await page.createCDPSession();
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const result = await measureFlow(page, flow);
      results[flow.id] = result;
      console.log(
        `  INP ${flow.id.padEnd(8)} ${String(result.value).padStart(6)} ms  (${result.interactions} interactions, last: ${result.name || 'n/a'})`,
      );
    } finally {
      await browser.close();
      await sleep(400);
    }
  }
  void runIndex;
  return results;
}

function summarize(metricValues) {
  const sorted = [...metricValues].sort((a, b) => a - b);
  const mean = metricValues.reduce((sum, value) => sum + value, 0) / metricValues.length;
  return {
    mean: Number(mean.toFixed(3)),
    min: Number(sorted[0].toFixed(3)),
    max: Number(sorted[sorted.length - 1].toFixed(3)),
    spread: Number((sorted[sorted.length - 1] - sorted[0]).toFixed(3)),
    median: Number(sorted[Math.floor(sorted.length / 2)].toFixed(3)),
  };
}

function formatMs(value) {
  if (value == null) return 'n/a';
  return `${Math.round(value)} ms`;
}

async function main() {
  const chromePath = resolveChromePath();
  console.log('Terra & Kiln mobile performance baseline');
  console.log(`  chrome: ${chromePath}`);
  console.log(`  target: ${BASE_URL}`);
  console.log(`  runs:   ${RUNS}\n`);

  const server = await startServer();
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    runs: RUNS,
    pages: {},
    flows: {},
    raw: [],
  };

  try {
    for (let run = 1; run <= RUNS; run += 1) {
      console.log(`Run ${run}/${RUNS}`);
      const runPages = {};

      for (const pageDef of PAGES) {
        const chrome = await chromeLauncher.launch({
          chromePath,
          logLevel: 'silent',
          chromeFlags: [
            '--headless=new',
            '--no-sandbox',
            '--disable-gpu',
            '--disable-dev-shm-usage',
            '--hide-scrollbars',
          ],
        });
        try {
          const url = `${BASE_URL}${pageDef.path}`;
          const result = await runLighthouse(chrome.port, url);
          runPages[pageDef.id] = result;
          console.log(
            `  ${pageDef.label.padEnd(8)} score ${(result.score * 100).toFixed(0).padStart(3)}  ` +
              `LCP ${formatMs(result.lcp)}  CLS ${result.cls?.toFixed(3) ?? 'n/a'}  TBT ${formatMs(result.tbt)}  ` +
              `FCP ${formatMs(result.fcp)}  SI ${formatMs(result.speedIndex)}  bytes ${result.totalBytes ? (result.totalBytes / 1024 / 1024).toFixed(2) + ' MB' : 'n/a'}`,
          );
          console.log(`           LCP element (${result.lcpElement.tag}): ${result.lcpElement.label}`);
        } finally {
          await chrome.kill();
          await sleep(400);
        }
      }

      const flows = await measureInteractions(run);
      report.raw.push({ run, pages: runPages, flows });
    }

    for (const pageDef of PAGES) {
      const runsForPage = report.raw.map((entry) => entry.pages[pageDef.id]);
      report.pages[pageDef.id] = {
        label: pageDef.label,
        lcp: summarize(runsForPage.map((entry) => entry.lcp ?? 0)),
        cls: summarize(runsForPage.map((entry) => entry.cls ?? 0)),
        fcp: summarize(runsForPage.map((entry) => entry.fcp ?? 0)),
        tbt: summarize(runsForPage.map((entry) => entry.tbt ?? 0)),
        speedIndex: summarize(runsForPage.map((entry) => entry.speedIndex ?? 0)),
        score: summarize(runsForPage.map((entry) => entry.score ?? 0)),
        totalBytes: summarize(runsForPage.map((entry) => entry.totalBytes ?? 0)),
        lcpElements: runsForPage.map((entry) => entry.lcpElement),
      };
    }

    for (const flow of FLOWS) {
      report.flows[flow.id] = {
        label: flow.label,
        inp: summarize(report.raw.map((entry) => entry.flows[flow.id].value)),
      };
    }

    const lines = [];
    lines.push('');
    lines.push('=== Summary ===');
    for (const pageDef of PAGES) {
      const stats = report.pages[pageDef.id];
      const elements = Array.from(new Set(stats.lcpElements.map((element) => element.label)));
      lines.push(
        `${pageDef.label.padEnd(8)} LCP ${formatMs(stats.lcp.mean)} · CLS ${stats.cls.mean.toFixed(3)} ` +
          `(spread ${stats.cls.spread.toFixed(3)}) · LCP element: ${elements.join(' | ') || 'n/a'}`,
      );
    }
    for (const flow of FLOWS) {
      const stats = report.flows[flow.id].inp;
      const passed = stats.min >= 250;
      lines.push(
        `INP ${flow.id.padEnd(8)} ${stats.mean.toFixed(0)} ms mean · min ${stats.min.toFixed(0)} ms · max ${stats.max.toFixed(0)} ms · ` +
          `${passed ? 'baseline >= 250 ms confirmed' : 'below 250 ms baseline floor'}`,
      );
    }
    const clsSpreads = PAGES.map((pageDef) => report.pages[pageDef.id].cls.spread);
    const worstSpread = Math.max(...clsSpreads);
    lines.push(
      `CLS determinism: max spread ${worstSpread.toFixed(3)} across ${RUNS} run(s) — ${worstSpread <= 0.02 ? 'within 0.02' : 'outside 0.02'}`,
    );
    console.log(lines.join('\n'));

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.writeFileSync(path.join(OUT_DIR, `baseline-${stamp}.json`), `${JSON.stringify(report, null, 2)}\n`);
    fs.writeFileSync(path.join(OUT_DIR, 'latest.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\nReport written to perf-results/baseline-${stamp}.json`);
  } finally {
    if (server) {
      server.kill();
    }
  }
}

main().catch((error) => {
  console.error(`\nperf harness failed: ${error.message}`);
  process.exitCode = 1;
});
