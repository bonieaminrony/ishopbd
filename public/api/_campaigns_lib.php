<?php
/**
 * i SHOP BD - Campaigns from the site's own server
 *
 * Campaign pages (/campaign/<slug>) used to wait ~4 seconds for the browser to open a Firestore
 * connection. The list is tiny, so the server keeps a copy (campaigns_cache.json) and puts it
 * straight into the page and into /api/campaigns. Saving, deleting or switching a campaign in the
 * admin clears the copy at once; otherwise it is refreshed every 10 minutes.
 */

if (!defined('CAMPAIGNS_CACHE_FILE')) {
    define('CAMPAIGNS_CACHE_FILE', __DIR__ . '/campaigns_cache.json');
    define('CAMPAIGNS_CACHE_SECONDS', 600);
}

function campaignsParseValue($v) {
    if (!is_array($v)) return null;
    if (array_key_exists('stringValue', $v)) return $v['stringValue'];
    if (array_key_exists('integerValue', $v)) return (int)$v['integerValue'];
    if (array_key_exists('doubleValue', $v)) return (float)$v['doubleValue'];
    if (array_key_exists('booleanValue', $v)) return (bool)$v['booleanValue'];
    if (array_key_exists('timestampValue', $v)) return $v['timestampValue'];
    if (array_key_exists('nullValue', $v)) return null;
    if (isset($v['arrayValue'])) {
        $out = [];
        foreach (($v['arrayValue']['values'] ?? []) as $x) $out[] = campaignsParseValue($x);
        return $out;
    }
    if (isset($v['mapValue'])) {
        $out = [];
        foreach (($v['mapValue']['fields'] ?? []) as $k => $x) $out[$k] = campaignsParseValue($x);
        return $out;
    }
    return null;
}

/** Reads every campaign from Firestore (public read). Returns null when Firestore can't be reached. */
function campaignsFetchFromFirestore() {
    if (!function_exists('curl_init')) return null;
    $apiKey = getenv('VITE_FIREBASE_API_KEY') ?: 'AIzaSyClPZu-7eztcpTyOT0vVWX-znIwouTg7I8';
    $url = 'https://firestore.googleapis.com/v1/projects/i-shop-bd/databases/(default)/documents/campaigns?pageSize=300&key=' . urlencode($apiKey);
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 8);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 4);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Referer: https://ishopbd.com/']);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code !== 200 || !$res) return null;
    $data = json_decode($res, true);
    if (!is_array($data)) return null;
    $list = [];
    foreach (($data['documents'] ?? []) as $doc) {
        $c = [];
        foreach (($doc['fields'] ?? []) as $k => $v) $c[$k] = campaignsParseValue($v);
        $c['id'] = basename((string)($doc['name'] ?? ''));
        // A banner kept inside the document as a huge picture string would slow every page down
        if (isset($c['image']) && is_string($c['image']) && strpos($c['image'], 'data:') === 0 && strlen($c['image']) > 150000) {
            $c['image'] = '';
        }
        $list[] = $c;
    }
    return $list;
}

/** All campaigns: the server's copy while it is fresh, else Firestore (and the copy is renewed). */
function campaignsLoad() {
    $file = CAMPAIGNS_CACHE_FILE;
    if (file_exists($file) && (time() - filemtime($file)) < CAMPAIGNS_CACHE_SECONDS) {
        $cached = json_decode((string)@file_get_contents($file), true);
        if (is_array($cached)) return $cached;
    }
    $fresh = campaignsFetchFromFirestore();
    if (is_array($fresh)) {
        @file_put_contents($file, json_encode($fresh, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
        return $fresh;
    }
    // Firestore unreachable: an older copy is better than nothing
    if (file_exists($file)) {
        $old = json_decode((string)@file_get_contents($file), true);
        if (is_array($old)) return $old;
    }
    return null;
}

function campaignsClearCache() {
    if (file_exists(CAMPAIGNS_CACHE_FILE)) @unlink(CAMPAIGNS_CACHE_FILE);
}
