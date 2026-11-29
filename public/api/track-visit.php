<?php
/**
 * i SHOP BD - Real-Time Traffic Visit Tracking Endpoint (PHP Parity)
 * Receives visitor hits and stores real-time streaming buffers for Admin Analytics & Active Shoppers.
 *
 * kind = "visit"        a page load (counted in the daily totals)
 * kind = "product_view" a product was opened (daily click counters)
 * kind = "ping"         the visitor still has the site open (only keeps them "on the site now")
 *
 * Every file is updated under a lock: two visitors arriving at the same moment used to read a
 * half-written file, start from an empty list and wipe the live numbers.
 */

require_once __DIR__ . '/_marketing_lib.php';

marketingSetCorsHeaders('POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit(0);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit(0);
}

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

// Crawlers and link previews are not people
$ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
if ($ua === '' || preg_match('/bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pagespeed|curl|wget|python|axios|node-fetch/i', $ua)) {
    echo json_encode(['success' => true, 'skipped' => 'bot']);
    exit(0);
}

$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input)) {
    echo json_encode(['success' => false, 'error' => 'Invalid JSON']);
    exit(0);
}

$rawIp = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$clientIp = trim(explode(',', $rawIp)[0]);

$ipMasked = 'masked';
if (strpos($clientIp, '.') !== false) {
    $parts = explode('.', $clientIp);
    $ipMasked = (isset($parts[0], $parts[1]) ? $parts[0] . '.' . $parts[1] : '127.0') . '.*.*';
} elseif (strpos($clientIp, ':') !== false) {
    $parts = explode(':', $clientIp);
    $ipMasked = (isset($parts[0], $parts[1]) ? $parts[0] . ':' . $parts[1] : 'fe80') . ':*';
}

$source = strtolower(trim($input['source'] ?? 'direct'));
$validSources = ['youtube', 'tiktok', 'facebook', 'google', 'direct'];
$cleanSource = in_array($source, $validSources, true) ? $source : 'other';

$path = substr((string)($input['path'] ?? '/'), 0, 100);
$device = ($input['device'] ?? '') === 'mobile' ? 'mobile' : 'desktop';
$inApp = !empty($input['inAppBrowser']) ? substr((string)$input['inAppBrowser'], 0, 30) : null;
$isUnique = !empty($input['isUnique']);
$referrer = substr((string)($input['referrer'] ?? ''), 0, 150);
$rawKind = (string)($input['kind'] ?? 'visit');
$kind = in_array($rawKind, ['visit', 'product_view', 'ping'], true) ? $rawKind : 'visit';
// Anonymous random id kept in the visitor's browser: lets us count PEOPLE instead of guessing from IPs
$visitorId = preg_replace('/[^a-zA-Z0-9_-]/', '', substr((string)($input['visitorId'] ?? ''), 0, 40));

// The admin's own screens are not shop visits
if (preg_match('#^/(dashboard|admin)(/|$)#', $path)) {
    echo json_encode(['success' => true, 'skipped' => 'admin']);
    exit(0);
}

$nowMs = (int)round(microtime(true) * 1000);

/** Read a JSON file, change it and write it back while holding an exclusive lock. */
function trafficUpdateJson($file, callable $change) {
    $fp = @fopen($file, 'c+');
    if (!$fp) return false;
    if (!flock($fp, LOCK_EX)) { fclose($fp); return false; }
    $raw = stream_get_contents($fp);
    $data = $raw ? json_decode($raw, true) : [];
    if ($raw && !is_array($data)) {
        // Unreadable file: leave it alone rather than replacing it with an almost empty one
        flock($fp, LOCK_UN);
        fclose($fp);
        return false;
    }
    $next = $change(is_array($data) ? $data : []);
    $json = json_encode($next, JSON_UNESCAPED_SLASHES);
    if ($json !== false) {
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, $json);
        fflush($fp);
    }
    flock($fp, LOCK_UN);
    fclose($fp);
    return true;
}

// 1. Who has the site open: one line per person with the last time we heard from them (kept 24h)
if ($visitorId !== '') {
    trafficUpdateJson(__DIR__ . '/traffic_presence.json', function ($people) use ($visitorId, $nowMs, $cleanSource, $device, $path, $kind) {
        $prev = $people[$visitorId] ?? null;
        $people[$visitorId] = [
            't' => $nowMs,
            // keep where they first came from today; pings carry no fresh source
            's' => ($kind === 'ping' && $prev) ? ($prev['s'] ?? $cleanSource) : $cleanSource,
            'd' => $device,
            'p' => $path,
            'f' => $prev && ($prev['f'] ?? 0) > $nowMs - 24 * 3600 * 1000 ? $prev['f'] : $nowMs,
        ];
        $cut = $nowMs - 24 * 3600 * 1000;
        foreach ($people as $id => $p) {
            if (!is_array($p) || ($p['t'] ?? 0) < $cut) unset($people[$id]);
        }
        return $people;
    });
}

if ($kind === 'ping') {
    echo json_encode(['success' => true]);
    exit(0);
}

$visitEntry = [
    'id' => bin2hex(random_bytes(4)),
    'timestamp' => $nowMs,
    'source' => $cleanSource,
    'path' => $path,
    'device' => $device,
    'inAppBrowser' => $inApp,
    'ipMasked' => $ipMasked,
    'referrer' => $referrer,
    'kind' => $kind,
    'visitorId' => $visitorId
];

// 2. Rolling recent visits buffer (activity stream): last 48 hours, at most 5000 entries
trafficUpdateJson(__DIR__ . '/traffic_visits_buffer.json', function ($visits) use ($visitEntry, $nowMs) {
    array_unshift($visits, $visitEntry);
    $cutoffMs = $nowMs - (48 * 3600 * 1000);
    $kept = [];
    foreach ($visits as $v) {
        if (isset($v['timestamp']) && $v['timestamp'] >= $cutoffMs) {
            $kept[] = $v;
            if (count($kept) >= 5000) break;
        }
    }
    return $kept;
});

// 3. Daily aggregates (Asia/Dhaka time)
date_default_timezone_set('Asia/Dhaka');
$dhakaDate = date('Y-m-d');
$dhakaHour = (int)date('G'); // 0-23
$dhakaDayOfWeek = date('D');

trafficUpdateJson(__DIR__ . '/traffic_daily_cache.json', function ($dailyData) use ($dhakaDate, $dhakaHour, $dhakaDayOfWeek, $kind, $cleanSource, $device, $isUnique) {
    if (!isset($dailyData[$dhakaDate])) {
        $dailyData[$dhakaDate] = [
            'date' => $dhakaDate,
            'dayOfWeek' => $dhakaDayOfWeek,
            'totalVisits' => 0,
            'uniqueVisitors' => 0,
            'sources' => ['direct' => 0, 'facebook' => 0, 'youtube' => 0, 'tiktok' => 0, 'google' => 0, 'other' => 0],
            'hourly' => array_fill(0, 24, 0),
            'devices' => ['mobile' => 0, 'desktop' => 0],
            'updatedAt' => date('c')
        ];
    }
    $day = $dailyData[$dhakaDate];

    if ($kind === 'product_view') {
        // Product opened: counted separately, it is not a new visit
        $day['productViews'] = ($day['productViews'] ?? 0) + 1;
        if (!isset($day['productViewsBySource']) || !is_array($day['productViewsBySource'])) $day['productViewsBySource'] = [];
        $day['productViewsBySource'][$cleanSource] = ($day['productViewsBySource'][$cleanSource] ?? 0) + 1;
    } else {
        $day['totalVisits'] = ($day['totalVisits'] ?? 0) + 1;
        $day['sources'][$cleanSource] = ($day['sources'][$cleanSource] ?? 0) + 1;
        $day['hourly'][$dhakaHour] = ($day['hourly'][$dhakaHour] ?? 0) + 1;
        $day['devices'][$device] = ($day['devices'][$device] ?? 0) + 1;
        if ($isUnique) {
            $day['uniqueVisitors'] = ($day['uniqueVisitors'] ?? 0) + 1;
            if (!isset($day['uniqueBySource']) || !is_array($day['uniqueBySource'])) $day['uniqueBySource'] = [];
            $day['uniqueBySource'][$cleanSource] = ($day['uniqueBySource'][$cleanSource] ?? 0) + 1;
        }
    }
    $day['updatedAt'] = date('c');
    $dailyData[$dhakaDate] = $day;

    // Keep the last 60 days
    if (count($dailyData) > 60) {
        krsort($dailyData);
        $dailyData = array_slice($dailyData, 0, 60, true);
    }
    return $dailyData;
});

echo json_encode(['success' => true]);
