import { copyFile, lstat, mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = join(root, '.cloudflare-public');
const pages = [
  'index.html', 'en/index.html', 'sr/index.html', 'maintenance/index.html',
  'app.js', 'booking.js', 'config.js', 'fonts.css', 'i18n.js', 'motion.js', 'pricing.js',
  'robots.txt', 'sitemap.xml', 'styles.css', 'tracking.js',
  'admin/index.html', 'admin/admin.css', 'admin/admin.js', 'admin/demo.js', 'admin/icons.js',
  'club-card/index.html', 'club-card/club-card.css', 'club-card/club-card.js', 'club-card/qr-matrices.js',
];
const mediaExtensions = new Set(['.avif', '.gif', '.ico', '.jpeg', '.jpg', '.mp4', '.png', '.svg', '.webp', '.woff', '.woff2']);

async function mediaFiles(directory) {
  const paths = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) paths.push(...await mediaFiles(path));
    if (entry.isFile() && (mediaExtensions.has(extname(path)) || /-LICENSE\.txt$/.test(path))) {
      paths.push(relative(root, path));
    }
  }
  return paths;
}

async function removeBuild(directory) {
  if (relative(root, dirname(directory)) !== '') throw new Error('Build directory must be under the project root');
  const info = await lstat(directory).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!info) return;
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Build directory must be a regular directory');
  await rm(directory, { recursive: true });
}

const files = [...pages, ...await mediaFiles(join(root, 'assets'))];
const stage = await mkdtemp(join(root, '.cloudflare-stage-'));
const videoSizes = {};
try {
  for (const file of files) {
    const source = join(root, file);
    const info = await lstat(source);
    if (!info.isFile()) throw new Error(`Not a regular asset: ${file}`);
    if (extname(file) === '.mp4') videoSizes['/' + file.replaceAll('\\', '/')] = info.size;
    const target = join(stage, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }
  await removeBuild(destination);
  await rename(stage, destination);
  // The binding's response can omit Content-Length even when its HTTP response has one.
  await writeFile(join(root, 'cloudflare', '.generated-video-sizes.json'), JSON.stringify(videoSizes));
} finally {
  await removeBuild(stage);
}
console.log(`Prepared ${files.length} Cloudflare assets.`);
