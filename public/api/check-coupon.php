<?php
/**
 * i SHOP BD - Look up ONE coupon code (checkout, product page and landing page forms).
 *
 * The coupon list is kept in admin_config/coupons, which only admins can read, so nobody can
 * open the site's settings and copy every code. A customer who types a code gets back only
 * that coupon (what it gives and which products), never the others.
 * Response: {"success":true,"coupon":{...}} or {"success":true,"coupon":null} when the code is unknown.
 */

require_once __DIR__ . '/_marketing_lib.php';

marketingSetCorsHeaders('POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit(0);
}

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'coupon' => null]);
    exit(0);
}

// Guessing codes one after another: at most 30 tries per visitor address per 10 minutes
$rawIp = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$ip = trim(explode(',', $rawIp)[0]);
$rlFile = sys_get_temp_dir() . '/ishopbd_cp_' . md5($ip) . '.json';
$now = time();
$rl = @json_decode(@file_get_contents($rlFile), true);
if (!is_array($rl) || ($rl['start'] ?? 0) < $now - 600) $rl = ['start' => $now, 'count' => 0];
$rl['count']++;
@file_put_contents($rlFile, json_encode($rl));
if ($rl['count'] > 30) {
    http_response_code(429);
    echo json_encode(['success' => false, 'coupon' => null, 'error' => 'অনেকবার চেষ্টা করা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন']);
    exit(0);
}

$input = json_decode(file_get_contents('php://input'), true);
$code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($input['code'] ?? '')));
$code = substr($code, 0, 40);
if ($code === '') {
    echo json_encode(['success' => true, 'coupon' => null]);
    exit(0);
}

$sa = marketingGetServiceAccount();
$projectId = $sa['project_id'] ?? (marketingGetEnvVar('FIREBASE_PROJECT_ID') ?: 'i-shop-bd');
$token = marketingGetDatastoreToken($sa);
if (!$token) {
    echo json_encode(['success' => false, 'coupon' => null]);
    exit(0);
}

$ch = curl_init("https://firestore.googleapis.com/v1/projects/{$projectId}/databases/(default)/documents/admin_config/coupons");
curl_setopt_array($ch, [
    CURLOPT_HTTPHEADER => ["Authorization: Bearer $token"],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 10,
    CURLOPT_SSL_VERIFYPEER => true,
]);
$resp = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($httpCode === 404) {
    echo json_encode(['success' => true, 'coupon' => null]);
    exit(0);
}
if ($httpCode !== 200) {
    echo json_encode(['success' => false, 'coupon' => null]);
    exit(0);
}

$doc = json_decode($resp ?: '', true);
$data = firestoreDecodeValue(['mapValue' => ['fields' => $doc['fields'] ?? []]]);
$list = is_array($data['list'] ?? null) ? $data['list'] : [];

$found = null;
foreach ($list as $c) {
    if (!is_array($c)) continue;
    $cCode = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($c['code'] ?? '')));
    if ($cCode !== '' && $cCode === $code) { $found = $c; break; }
}

if (!$found) {
    echo json_encode(['success' => true, 'coupon' => null]);
    exit(0);
}

// Only what the shop needs to price the order: no admin notes
$out = [
    'id' => (string)($found['id'] ?? $code),
    'code' => $code,
    'discountType' => (string)($found['discountType'] ?? 'percent'),
    'percent' => (float)($found['percent'] ?? 0),
    'amount' => (float)($found['amount'] ?? 0),
    'delivery' => (string)($found['delivery'] ?? 'normal'),
    'deliveryCharge' => (float)($found['deliveryCharge'] ?? 0),
    'productIds' => array_values(array_map('strval', is_array($found['productIds'] ?? null) ? $found['productIds'] : [])),
    'active' => !empty($found['active']),
    'expiresOn' => isset($found['expiresOn']) && $found['expiresOn'] ? (string)$found['expiresOn'] : null,
];
echo json_encode(['success' => true, 'coupon' => $out], JSON_UNESCAPED_UNICODE);
