/**
 * End-to-end run of shotforge through its MCP server.
 *
 * Spawns the MCP server on stdio and builds a Play Store set with nothing but
 * tool calls, so the example doubles as a real test of the agent surface.
 *
 *   node examples/oncf-live/drive.mjs <screenshot.jpg> [out-dir]
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';

const [imagePath, outDir = '/tmp/oncf-live'] = process.argv.slice(2);
if (!imagePath) {
  console.error('usage: node examples/oncf-live/drive.mjs <screenshot.jpg> [out-dir]');
  process.exit(1);
}

const projectFile = path.join(outDir, 'oncf-live.shotforge.json');
await mkdir(outDir, { recursive: true });

const transport = new StdioClientTransport({
  command: 'npx',
  args: ['tsx', path.resolve('packages/agent/src/mcp.ts')],
  stderr: 'inherit',
});
const client = new Client({ name: 'oncf-live-driver', version: '1.0.0' });
await client.connect(transport);

async function call(name, args) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
  if (result.isError) throw new Error(`${name} failed: ${text}`);
  return text ? JSON.parse(text) : {};
}

const screens = [
  {
    layout: 'hero-top',
    en: { badge: 'ONCF Live', headline: 'Every departure from your station, on one board', subhead: 'Next trains, the minutes each one takes, and whether it runs direct. Data from ONCF.' },
    fr: { badge: 'ONCF Live', headline: 'Tous les départs de votre gare, sur un seul écran', subhead: 'Les prochains trains, leur durée et s\u2019ils sont directs. Données ONCF.' },
  },
  {
    layout: 'split-diagonal',
    en: { badge: 'Plan', headline: 'Where to? Plan the whole journey', subhead: 'Search a station, see the next trains, keep the trips you make often.' },
    fr: { badge: 'Trajet', headline: 'Où allez-vous ? Préparez le trajet', subhead: 'Cherchez une gare, voyez les prochains trains, gardez vos trajets habituels.' },
  },
  {
    layout: 'magazine',
    en: { badge: 'Estimate', headline: 'Where is my train now', subhead: 'Worked out from the timetable, not from GPS. The app calls it an estimate, because that is what it is.' },
    fr: { badge: 'Estimation', headline: 'Où est mon train, maintenant', subhead: 'Calculé à partir des horaires, pas du GPS. L\u2019app le présente comme une estimation.' },
  },
  {
    layout: 'poster-type',
    en: { badge: 'Direct', headline: 'Direct, or with a change', subhead: 'Duration and route type sit on the same line as the departure time, so you know before you commit.' },
    fr: { badge: 'Direct', headline: 'Direct ou avec changement', subhead: 'La durée et le type de trajet sont sur la même ligne que l\u2019heure de départ.' },
  },
  {
    layout: 'orbital',
    en: { badge: '3 languages', headline: 'English, French, Arabic', subhead: 'The whole interface in three languages, right-to-left Arabic included.' },
    fr: { badge: '3 langues', headline: 'Anglais, français, arabe', subhead: 'Toute l\u2019interface en trois langues, arabe en droite à gauche compris.' },
  },
  {
    layout: 'hero-bottom',
    en: { badge: 'Notices', headline: 'Works and disruptions from ONCF', subhead: 'Service notices appear in the app alongside the departures they affect.' },
    fr: { badge: 'Infos', headline: 'Travaux et perturbations ONCF', subhead: 'Les avis de service s\u2019affichent avec les départs concernés.' },
  },
];

console.log('themes:', (await call('list_themes', {})).count);
await call('create_project', { path: projectFile, name: 'ONCF Live - Play Store', app_name: 'ONCF Live', theme: 'tiltdeck', screens: screens.length });

// The app's own colours: charcoal, warm sand, terracotta.
await call('set_locales', {
  path: projectFile,
  locales: [
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'Français' },
  ],
  default_locale: 'en',
});

await call('set_palette', {
  path: projectFile,
  bg: '#0b0a09',
  bg_alt: '#17130f',
  ink: '#f6f1e7',
  ink_muted: '#a89a86',
  accent: '#e6c188',
  accent_alt: '#c96a3a',
  surface: '#171310',
  surface_ink: '#f6f1e7',
});

for (const [index, screen] of screens.entries()) {
  const n = index + 1;
  await call('set_layout', { path: projectFile, screen: n, layout: screen.layout });
  await call('set_screen_copy', { path: projectFile, screen: n, locale: 'en', ...screen.en });
  await call('set_screen_copy', { path: projectFile, screen: n, locale: 'fr', ...screen.fr });
  await call('import_screenshot', { path: projectFile, screen: n, image_path: imagePath, fit: 'cover', zoom: index === 2 ? 1.08 : 1 });
}

const validation = await call('validate_project', { path: projectFile, targets: ['play-phone'], locales: ['en', 'fr'] });
console.log('validate:', JSON.stringify(validation));

const exported = await call('export_set', {
  path: projectFile,
  out_dir: path.join(outDir, 'export'),
  targets: ['play-phone'],
  locales: ['en', 'fr'],
  format: 'png',
});
console.log('export:', JSON.stringify(exported));
await client.close();
