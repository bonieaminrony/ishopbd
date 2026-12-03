<?php
/**
 * i SHOP BD - Campaigns API
 *
 * GET  /api/campaigns  -> every campaign (the app shows a "not running" note for switched-off ones)
 * POST /api/campaigns  -> clears the server's copy; the admin calls it after saving, deleting or
 *                         switching a campaign. Limited per visitor like the other cache-clear calls.
 */

require_once __DIR__ . '/_marketing_lib.php';
require_once __DIR__ . '/_campaigns_lib.php';

marketingSetCorsHeaders('GET, POST, OPTIONS');
header('Content-Type: application/json; charset=UTF-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit(0);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    header('Cache-Control: no-cache, no-store, must-revalidate');
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $limitFile = sys_get_temp_dir() . '/ishopbd_campaigns_clear_' . md5($ip) . '.json';
    $lim = json_decode((string)@file_get_contents($limitFile), true);
    if (!is_array($lim) || (time() - ($lim['start'] ?? 0)) > 60) $lim = ['start' => time(), 'count' => 0];
    $lim['count']++;
    @file_put_contents($limitFile, json_encode($lim), LOCK_EX);
    if ($lim['count'] > 30) {
        http_response_code(429);
        echo json_encode(['success' => false, 'message' => 'Too many requests']);
        exit(0);
    }
    campaignsClearCache();
    echo json_encode(['success' => true]);
    exit(0);
}

$list = campaignsLoad();
if (!is_array($list)) {
    http_response_code(503);
    header('Cache-Control: no-store');
    echo json_encode(['success' => false, 'error' => 'Campaigns are not available right now']);
    exit(0);
}
// Browsers and the CDN may keep it briefly; admin changes clear the server copy at once
header('Cache-Control: public, max-age=30');
echo json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
