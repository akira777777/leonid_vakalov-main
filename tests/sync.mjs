import { SITE_CONFIG } from '../config.js';
import { syncSite } from './site-files.mjs';

const updated = await syncSite(new URL('../', import.meta.url), SITE_CONFIG, true);
console.log(updated.length ? 'Обновлены ' + updated.join(', ') : 'Все файлы актуальны.');
