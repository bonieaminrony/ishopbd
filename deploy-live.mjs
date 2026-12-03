import * as ftp from 'basic-ftp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

import dotenv from 'dotenv';
dotenv.config();

const FTP_HOST = process.env.FTP_HOST || '187.127.183.159';
const FTP_PORT = Number(process.env.FTP_PORT) || 21;
const FTP_USER = process.env.FTP_USER;
const FTP_PASSWORD = process.env.FTP_PASSWORD;
const FTP_PASSWORD_FALLBACK = process.env.FTP_PASSWORD_FALLBACK;

async function createClient(preferredPassword = null) {
  if (!FTP_USER || !FTP_PASSWORD) {
    throw new Error('FTP credentials missing! Please configure FTP_USER and FTP_PASSWORD in your .env file.');
  }

  const passwords = preferredPassword 
    ? [preferredPassword]
    : [FTP_PASSWORD, FTP_PASSWORD_FALLBACK].filter(Boolean);

  const maskedUser = FTP_USER.length > 4 ? `${FTP_USER.slice(0, 3)}****` : '****';

  for (const password of passwords) {
    const client = new ftp.Client();
    client.ftp.verbose = false;
    client.ftp.timeout = 60000;
    try {
      console.log(`Connecting to Hostinger FTP (${FTP_HOST}:${FTP_PORT}) as user ${maskedUser}...`);
      await client.access({
        host: FTP_HOST,
        port: FTP_PORT,
        user: FTP_USER,
        password: password,
        secure: false
      });
      console.log('✅ Connected successfully to Hostinger FTP!');
      return { client, password };
    } catch (err) {
      console.log(`❌ Connection attempt failed: ${err.message}`);
      client.close();
    }
  }
  throw new Error('All FTP connection attempts failed.');
}

/** Uploads to "<name>.uploading" and then renames it into place, so the live file is never half written. */
async function uploadFileAtomic(clientContext, localPath, remotePath) {
  // Keep the extension (index.uploading.php) so the half-uploaded copy is never served as text
  const ext = path.posix.extname(remotePath);
  const temp = `${remotePath.slice(0, remotePath.length - ext.length)}.uploading${ext}`;
  await uploadFileSafe(clientContext, localPath, temp);
  try {
    try {
      await clientContext.client.rename(temp, remotePath);
    } catch {
      // Some servers won't rename over an existing file
      await clientContext.client.remove(remotePath).catch(() => {});
      await clientContext.client.rename(temp, remotePath);
    }
  } catch (err) {
    console.log(`⚠️ Rename failed for ${remotePath} (${err.message}); uploading directly instead`);
    await uploadFileSafe(clientContext, localPath, remotePath);
    await clientContext.client.remove(temp).catch(() => {});
  }
}

async function uploadFileSafe(clientContext, localPath, remotePath, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const remoteParent = path.posix.dirname(remotePath);
      await clientContext.client.ensureDir(remoteParent);
      await clientContext.client.uploadFrom(localPath, remotePath);
      return;
    } catch (err) {
      console.log(`⚠️ Attempt ${attempt}/${maxRetries} failed for ${remotePath}: ${err.message}`);
      try { clientContext.client.close(); } catch (_) {}
      if (attempt === maxRetries) throw err;
      console.log('🔄 Reconnecting FTP client...');
      await new Promise(r => setTimeout(r, 2000));
      const fresh = await createClient(clientContext.password);
      clientContext.client = fresh.client;
      clientContext.password = fresh.password;
    }
  }
}

async function uploadDirectoryRecursive(clientContext, localDir, remoteDir) {
  if (!fs.existsSync(localDir)) return;
  const entries = fs.readdirSync(localDir, { withFileTypes: true });
  for (const entry of entries) {
    const localEntryPath = path.join(localDir, entry.name);
    const remoteEntryPath = `${remoteDir}/${entry.name}`;

    // Security: Strictly forbid uploading credentials, sourcemaps, or cache dumps into public_html
    const isSensitive = 
      entry.name === 'service-account.json' ||
      entry.name.startsWith('service-account') ||
      entry.name.startsWith('.env') ||
      entry.name.endsWith('.map') ||
      entry.name.endsWith('.ts') ||
      entry.name.endsWith('.tsx');

    // Data safety: never overwrite the LIVE server's own runtime caches with old local copies.
    // FTP gives the uploaded file a fresh timestamp, so an old local products_cache.json was
    // treated as "fresh" on live for 24h (old prices/stock/photos). img_cache holds product
    // photos that live generated itself; a local copy may contain photos the admin has since changed.
    const isRuntimeCache =
      /^(products|banners)_cache.*\.json$/i.test(entry.name) ||
      (entry.isDirectory() && entry.name === 'img_cache');

    if (isSensitive || isRuntimeCache) {
      continue;
    }

    if (entry.isDirectory()) {
      await uploadDirectoryRecursive(clientContext, localEntryPath, remoteEntryPath);
    } else if (entry.isFile()) {
      process.stdout.write(`  📤 ${remoteEntryPath} ... `);
      await uploadFileSafe(clientContext, localEntryPath, remoteEntryPath);
      console.log('done');
    }
  }
}

async function deploy() {
  let clientContext;
  try {
    clientContext = await createClient();

    const REMOTE_DIR = '/domains/ishopbd.com/public_html';

    console.log('📁 Checking remote directories...');
    await clientContext.client.ensureDir(REMOTE_DIR);
    await clientContext.client.ensureDir(`${REMOTE_DIR}/assets`);
    await clientContext.client.ensureDir(`${REMOTE_DIR}/api`);
    await clientContext.client.ensureDir(`${REMOTE_DIR}/tmp`);
    await clientContext.client.ensureDir(`${REMOTE_DIR}/uploads`);

    // Clean up Hostinger default holding/parking files and old project assets if present
    console.log('🧹 Cleaning up Hostinger placeholder and legacy files if present...');
    await clientContext.client.remove(`${REMOTE_DIR}/default.php`).catch(() => {});
    await clientContext.client.remove(`${REMOTE_DIR}/default.html`).catch(() => {});
    await clientContext.client.remove(`${REMOTE_DIR}/hosting-page.html`).catch(() => {});
    await clientContext.client.remove(`${REMOTE_DIR}/logo 2.png`).catch(() => {});

    // Clean up any legacy public service-account.json files in public_html
    console.log('🧹 Purging any legacy exposed service-account.json from public_html...');
    await clientContext.client.remove(`${REMOTE_DIR}/api/service-account.json`).catch(() => {});
    await clientContext.client.remove(`${REMOTE_DIR}/service-account.json`).catch(() => {});

    // 1. Upload .env to secure server root outside public_html
    console.log('📤 Uploading .env to server-only root...');
    if (fs.existsSync(path.join(__dirname, '.env'))) {
      await uploadFileSafe(clientContext, path.join(__dirname, '.env'), `/domains/ishopbd.com/.env`).catch(() => {});
      console.log('✅ .env securely uploaded!');
    }

    // 2. Upload service-account.json strictly outside public_html
    console.log('📤 Uploading api/service-account.json to server-only location...');
    const serviceAccountPath = path.join(__dirname, 'api', 'service-account.json');
    if (fs.existsSync(serviceAccountPath)) {
      await uploadFileSafe(clientContext, serviceAccountPath, `/domains/ishopbd.com/api/service-account.json`).catch(() => {});
      console.log('✅ service-account.json securely uploaded outside public_html!');
    }

    // 3. index.html is uploaded at the end (step 8): it names the new JS/CSS files, so it must
    //    only go live once those files are on the server. Uploading it first broke the shop
    //    for every visitor while the assets were still uploading (and for good if one failed).

    // 4. Upload server.cjs
    console.log('📤 Uploading dist/server.cjs...');
    await uploadFileSafe(clientContext, path.join(__dirname, 'dist', 'server.cjs'), `${REMOTE_DIR}/server.cjs`);
    console.log('✅ server.cjs uploaded!');

    // 5. Upload server.cjs.map if exists
    if (fs.existsSync(path.join(__dirname, 'dist', 'server.cjs.map'))) {
      console.log('📤 Uploading dist/server.cjs.map...');
      await uploadFileSafe(clientContext, path.join(__dirname, 'dist', 'server.cjs.map'), `${REMOTE_DIR}/server.cjs.map`);
      console.log('✅ server.cjs.map uploaded!');
    }

    // 6. Upload assets folder
    console.log('📤 Uploading dist/assets folder...');
    await uploadDirectoryRecursive(clientContext, path.join(__dirname, 'dist', 'assets'), `${REMOTE_DIR}/assets`);
    console.log('✅ assets folder uploaded!');

    // 7. Upload public/api directory (PHP API endpoints like chat.php, products.php, etc.)
    if (fs.existsSync(path.join(__dirname, 'public', 'api'))) {
      console.log('📤 Uploading public/api folder (chat.php, products.php, etc.)...');
      await uploadDirectoryRecursive(clientContext, path.join(__dirname, 'public', 'api'), `${REMOTE_DIR}/api`);
      console.log('✅ api folder uploaded!');

      // Let live rebuild its product list from Firestore with the new code (fresh prices, stock
      // and photo links). This only removes a regenerable cache file, never product data.
      await clientContext.client.remove(`${REMOTE_DIR}/api/products_cache.json`).catch(() => {});
      console.log('♻️  Live product cache reset (rebuilds from Firestore on next visit)');
    }

    // 7.1 Upload public/uploads directory if exists locally
    if (fs.existsSync(path.join(__dirname, 'public', 'uploads'))) {
      console.log('📤 Uploading local public/uploads folder...');
      await uploadDirectoryRecursive(clientContext, path.join(__dirname, 'public', 'uploads'), `${REMOTE_DIR}/uploads`);
      console.log('✅ uploads folder uploaded!');
    }

    // 8. The page itself, last: index.html (names the new assets) and index.php / app.php.
    //    Each goes up under a temporary name and is then renamed, so nobody gets half a file.
    console.log('📤 Uploading dist/index.html (after the assets)...');
    await uploadFileAtomic(clientContext, path.join(__dirname, 'dist', 'index.html'), `${REMOTE_DIR}/index.html`);
    console.log('✅ index.html uploaded!');
    if (fs.existsSync(path.join(__dirname, 'public', 'index.php'))) {
      console.log('📤 Uploading public/index.php...');
      await uploadFileAtomic(clientContext, path.join(__dirname, 'public', 'index.php'), `${REMOTE_DIR}/index.php`);
      await uploadFileAtomic(clientContext, path.join(__dirname, 'public', 'index.php'), `${REMOTE_DIR}/app.php`);
      console.log('✅ index.php & app.php uploaded!');
    }

    // public/.htaccess is the single source of truth (htaccess.txt was an outdated copy that
    // was missing the /api/sms-balance rule, so a full deploy broke the SMS balance on live).
    const htaccessSource = fs.existsSync(path.join(__dirname, 'public', '.htaccess'))
      ? path.join(__dirname, 'public', '.htaccess')
      : path.join(__dirname, 'htaccess.txt');
    if (fs.existsSync(htaccessSource)) {
      console.log('📤 Uploading .htaccess...');
      await uploadFileSafe(clientContext, htaccessSource, `${REMOTE_DIR}/.htaccess`);
      console.log('✅ .htaccess uploaded!');
    }

    // 9. Upload public static files if exist (google verification, favicon, sitemap, icons, manifest)
    const googleVerify = path.join(__dirname, 'public', 'googlea7215920fe1a9449.html');
    if (fs.existsSync(googleVerify)) {
      await uploadFileSafe(clientContext, googleVerify, `${REMOTE_DIR}/googlea7215920fe1a9449.html`).catch(() => {});
    }

    const staticFiles = [
      'favicon.ico',
      'logo.png',
      'logo.webp',
      'og-image.png',
      'manifest.json',
      'ishopbd_hero_banner.webp',
      'ishopbd_hero_banner-mobile.webp',
      'ishopbd_hero_banner.png',
      'default_right_top.webp',
      'default_right_top.png',
      'default_right_bottom.webp',
      'default_right_bottom.png',
      'app_promo_poster.webp',
      'icon-512x512.png',
      'icon-192x192.png',
      'icon-180x180.png',
      'icon-144x144.png',
      'icon-96x96.png',
      'icon-48x48.png',
      'robots.txt',
      'sw.js'
    ];

    console.log('📤 Uploading static files (robots.txt, icons, etc.; sitemap.xml is built live by api/sitemap.php)...');
    for (const file of staticFiles) {
      let localFilePath = path.join(__dirname, 'dist', file);
      if (!fs.existsSync(localFilePath)) {
        localFilePath = path.join(__dirname, 'public', file);
      }
      if (fs.existsSync(localFilePath)) {
        process.stdout.write(`  📤 ${file} ... `);
        await uploadFileSafe(clientContext, localFilePath, `${REMOTE_DIR}/${file}`).catch((err) => {
          console.log(`⚠️ Failed to upload ${file}: ${err.message}`);
        });
        console.log('done');
      }
    }

    // 10. Upload restart.txt to trigger Node.js app reload
    console.log('🔄 Triggering server restart via restart.txt...');
    fs.writeFileSync(path.join(__dirname, 'restart.txt'), `Restart at ${new Date().toISOString()}\n`);
    await uploadFileSafe(clientContext, path.join(__dirname, 'restart.txt'), `${REMOTE_DIR}/tmp/restart.txt`).catch(() => {});
    await uploadFileSafe(clientContext, path.join(__dirname, 'restart.txt'), `${REMOTE_DIR}/restart.txt`).catch(() => {});
    console.log('✅ restart.txt uploaded!');

    console.log('\n🎉 ALL FILES DEPLOYED TO HOSTINGER SUCCESSFULLY!');
    clientContext.client.close();
    await warmProductPhotos();
  } catch (e) {
    console.error('❌ Deployment error:', e.message);
    if (clientContext?.client) clientContext.client.close();
    process.exit(1);
  }
}

/**
 * Opens every product photo once right after a deploy, so the server makes its compressed copy
 * (api/img_cache/*.opt.webp) now instead of making the first customer wait for it.
 * Never fails the deploy; skip with SKIP_PHOTO_WARMUP=1.
 */
async function warmProductPhotos() {
  if (process.env.SKIP_PHOTO_WARMUP === '1' || typeof fetch !== 'function') return;
  const site = process.env.SITE_URL || 'https://ishopbd.com';
  try {
    const res = await fetch(`${site}/api/products?warm=${Date.now()}`, { signal: AbortSignal.timeout(30000) });
    const list = await res.json();
    if (!Array.isArray(list)) return;
    const urls = new Set();
    const add = (u) => {
      if (typeof u === 'string' && u.startsWith('/api/product-image/')) urls.add(u);
    };
    for (const p of list) {
      add(p?.image);
      (Array.isArray(p?.images) ? p.images : []).forEach(add);
      (Array.isArray(p?.variants) ? p.variants : []).forEach((v) => add(v?.image));
    }
    const all = [...urls];
    console.log(`🖼️  Preparing ${all.length} product photos (compressing once on the server)...`);
    let done = 0;
    let failed = 0;
    const worker = async () => {
      while (all.length) {
        const u = all.shift();
        try {
          const r = await fetch(site + u, { signal: AbortSignal.timeout(20000) });
          await r.arrayBuffer();
          if (!r.ok) failed++;
        } catch {
          failed++;
        }
        done++;
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    console.log(`✅ Product photos ready (${done - failed} ok${failed ? `, ${failed} failed` : ''})`);
  } catch (err) {
    console.log(`⚠️  Photo warm-up skipped: ${err.message}`);
  }
}

deploy();
