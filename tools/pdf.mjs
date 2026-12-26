import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

export function browserArgs(profile, target, source) {
  return ['--headless=new', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-extensions', '--disable-sync',
    '--user-data-dir=' + profile, '--no-pdf-header-footer', '--print-to-pdf=' + target, source];
}
function findBrowser() {
  const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = roots.flatMap(dir => ['Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe']
    .map(file => path.join(dir,file)));
  const found = candidates.find(file => existsSync(file));
  if (!found) throw Error('No Edge or Chrome installation found in the standard Windows application folders.');
  return found;
}
if (import.meta.main) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output?.toLowerCase().endsWith('.pdf')) throw Error('Usage: node tools/pdf.mjs <HTML file or URL> <output.pdf>');
  const remote = /^https?:\/\//i.test(input);
  if (!remote && !existsSync(input)) throw Error('Input HTML file not found');
  const source = remote ? new URL(input).href : pathToFileURL(path.resolve(input)).href;
  const target = path.resolve(output);
  if (existsSync(target)) throw Error('Output already exists. Choose a new PDF filename.');
  const browser = findBrowser();
  const profile = mkdtempSync(path.join(os.tmpdir(), 'xiaojin-pdf-'));
  try {
    const result = spawnSync(browser, browserArgs(profile, target, source), { windowsHide:true, encoding:'utf8' });
    if (result.error) throw result.error;
    if (result.status !== 0 || !existsSync(target) || readFileSync(target).subarray(0,5).toString() !== '%PDF-') {
      throw Error('Browser PDF export failed. ' + result.stderr);
    }
    console.log('Printed PDF successfully.');
  } finally {
    rmSync(profile, { recursive:true, force:true, maxRetries:6, retryDelay:250 });
  }
}

