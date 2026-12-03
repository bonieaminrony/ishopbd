<?php
/**
 * i SHOP BD - Page start-up problem reports
 *
 * POST (anyone): index.html sends a short report when the app did not start on a phone within
 *   15 seconds (or started only after that). Kept: time, browser line, page, referrer, the first
 *   few error messages. The newest 200 reports are kept; nothing personal is stored.
 * GET (admin only): returns the reports, newest first, so we can see which phones / in-app
 *   browsers (YouTube, Facebook...) fail and why.
 */

require_once __DIR__ . '/_marketing_lib.php';

marketingSetCorsHeaders('GET, POST, OPTIONS');
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit(0);
}

$file = __DIR__ . '/traffic_boot_errors.json';
$keep = 200;

function bootClip($v, $len) {
    $s = is_scalar($v) ? (string)$v : '';
    $s = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $s);
    return function_exists('mb_substr') ? mb_substr($s, 0, $len) : substr($s, 0, $len);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (!marketingVerifyIsAdmin(true)) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized']);
        exit(0);
    }
    $list = [];
    if (file_exists($file)) {
        $fp = @fopen($file, 'r');
        if ($fp) {
            flock($fp, LOCK_SH);
            $list = json_decode(stream_get_contents($fp), true) ?: [];
            flock($fp, LOCK_UN);
            fclose($fp);
        }
    }
    echo json_encode(['success' => true, 'reports' => array_reverse($list)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit(0);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit(0);
}

$ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
if ($ua === '' || preg_match('/bot|crawl|spider|slurp|facebookexternalhit|headless|lighthouse|pagespeed|curl|wget|python/i', $ua)) {
    echo json_encode(['success' => true, 'skipped' => 'bot']);
    exit(0);
}

$raw = file_get_contents('php://input', false, null, 0, 8192);
$in = json_decode((string)$raw, true);
if (!is_array($in)) {
    echo json_encode(['success' => false, 'error' => 'Invalid JSON']);
    exit(0);
}

$kinds = ['timeout', 'error', 'started-late', 'auto-reload'];
$kind = in_array($in['kind'] ?? '', $kinds, true) ? $in['kind'] : 'timeout';
$errors = [];
foreach (array_slice(is_array($in['errors'] ?? null) ? $in['errors'] : [], 0, 6) as $e) {
    $errors[] = bootClip($e, 300);
}
$entry = [
    't' => round(microtime(true) * 1000),
    'kind' => $kind,
    'ua' => bootClip($ua, 300),
    'url' => bootClip($in['url'] ?? '', 200),
    'ref' => bootClip($in['ref'] ?? '', 200),
    'secs' => max(0, min(3600, (int)($in['secs'] ?? 0))),
    'errors' => $errors,
];

$fp = @fopen($file, 'c+');
if (!$fp) {
    echo json_encode(['success' => false]);
    exit(0);
}
flock($fp, LOCK_EX);
$list = json_decode(stream_get_contents($fp), true);
if (!is_array($list)) $list = [];
// One phone hammering the endpoint should not push everyone else out
$recentSame = 0;
foreach (array_slice($list, -20) as $old) {
    if (($old['ua'] ?? '') === $entry['ua'] && $entry['t'] - ($old['t'] ?? 0) < 60000) $recentSame++;
}
if ($recentSame < 3) {
    $list[] = $entry;
    if (count($list) > $keep) $list = array_slice($list, -$keep);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($fp);
}
flock($fp, LOCK_UN);
fclose($fp);
echo json_encode(['success' => true]);
