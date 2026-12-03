<?php
/**
 * i SHOP BD - Embedded base64 image server (banners & product variants) with disk cache.
 * Serves images referenced by embeddedImageLink() in public/index.php so large base64 strings
 * are never inlined into <head> HTML.
 */

$type = isset($_GET['t']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['t']) : '';
$id = isset($_GET['id']) ? trim(rawurldecode((string)$_GET['id'])) : '';
$field = isset($_GET['f']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$_GET['f']) : '';
$version = isset($_GET['v']) ? preg_replace('/[^a-zA-Z0-9]/', '', substr((string)$_GET['v'], 0, 16)) : '';

if (!$type || !$id || !$field) {
    http_response_code(400);
    exit;
}

$safeId = preg_replace('/[^a-zA-Z0-9_-]/', '_', $id);
$cacheDir = __DIR__ . '/img_cache';
if (!file_exists($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}

$verSuffix = $version !== '' ? "_v{$version}" : '';
$cacheBase = "{$cacheDir}/emb_{$type}_{$safeId}_{$field}{$verSuffix}";

function sendCachedEmbImage($filePath) {
    if (!file_exists($filePath)) return false;
    $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
    $mime = $ext === 'webp' ? 'image/webp' : ($ext === 'png' ? 'image/png' : ($ext === 'gif' ? 'image/gif' : 'image/jpeg'));
    header("Content-Type: {$mime}");
    header('Cache-Control: public, max-age=31536000, immutable');
    header('Expires: ' . gmdate('D, d M Y H:i:s', time() + 31536000) . ' GMT');
    header('Content-Length: ' . filesize($filePath));
    readfile($filePath);
    exit;
}

foreach (['webp', 'jpg', 'png', 'gif'] as $ext) {
    if (file_exists("{$cacheBase}.{$ext}")) {
        sendCachedEmbImage("{$cacheBase}.{$ext}");
    }
}

$dataUri = null;
if ($type === 'banner') {
    $cacheFile = __DIR__ . '/banners_cache.json';
    if (file_exists($cacheFile)) {
        $banners = json_decode(@file_get_contents($cacheFile), true);
        if (is_array($banners)) {
            foreach ($banners as $b) {
                if (is_array($b) && ($b['id'] ?? '') === $id && !empty($b[$field]) && is_string($b[$field])) {
                    $dataUri = $b[$field];
                    break;
                }
            }
        }
    }
    if (!$dataUri) {
        $url = "https://firestore.googleapis.com/v1/projects/i-shop-bd/databases/(default)/documents/banners/" . urlencode($id);
        $ctx = stream_context_create(['http' => ['timeout' => 5, 'header' => "User-Agent: iShopBD-ImgProxy/2.0\r\n"]]);
        $res = @file_get_contents($url, false, $ctx);
        if ($res) {
            $json = json_decode($res, true);
            if (!empty($json['fields'][$field]['stringValue'])) {
                $dataUri = $json['fields'][$field]['stringValue'];
            }
        }
    }
} elseif ($type === 'product' && strpos($field, 'variant-') === 0) {
    $vIdx = (int)substr($field, 8);
    $url = "https://firestore.googleapis.com/v1/projects/i-shop-bd/databases/(default)/documents/products/" . urlencode($id);
    $ctx = stream_context_create(['http' => ['timeout' => 5, 'header' => "User-Agent: iShopBD-ImgProxy/2.0\r\n"]]);
    $res = @file_get_contents($url, false, $ctx);
    if ($res) {
        $json = json_decode($res, true);
        if (!empty($json['fields']['variants']['arrayValue']['values'][$vIdx]['mapValue']['fields']['image']['stringValue'])) {
            $dataUri = $json['fields']['variants']['arrayValue']['values'][$vIdx]['mapValue']['fields']['image']['stringValue'];
        }
    }
}

if ($dataUri && preg_match('/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/s', $dataUri, $m)) {
    $rawExt = strtolower($m[1]);
    $ext = $rawExt === 'jpeg' ? 'jpg' : ($rawExt === 'svg+xml' ? 'svg' : $rawExt);
    if (!in_array($ext, ['webp', 'jpg', 'png', 'gif'], true)) $ext = 'jpg';
    $bin = base64_decode($m[2]);
    if ($bin !== false && strlen($bin) > 0) {
        @file_put_contents("{$cacheBase}.{$ext}", $bin);
        sendCachedEmbImage("{$cacheBase}.{$ext}");
    }
}

http_response_code(404);
