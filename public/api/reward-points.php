<?php
/**
 * i SHOP BD - Reward points for a phone number (checkout).
 * 1 point for every ৳100 of delivered orders, 1 point = ৳1 off.
 * Points already spent on any order that was not cancelled or returned are taken off.
 *
 * Done on the server because the shop's database rules (rightly) do not let a customer's
 * browser list other orders by phone number, so the old in-browser count always came to 0.
 * Only the number of points is returned, never the orders.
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
    echo json_encode(['success' => false, 'points' => 0]);
    exit(0);
}

// At most 20 look-ups per visitor address per 10 minutes
$rawIp = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$ip = trim(explode(',', $rawIp)[0]);
$rlFile = sys_get_temp_dir() . '/ishopbd_rp_' . md5($ip) . '.json';
$now = time();
$rl = @json_decode(@file_get_contents($rlFile), true);
if (!is_array($rl) || ($rl['start'] ?? 0) < $now - 600) $rl = ['start' => $now, 'count' => 0];
$rl['count']++;
@file_put_contents($rlFile, json_encode($rl));
if ($rl['count'] > 20) {
    http_response_code(429);
    echo json_encode(['success' => false, 'points' => 0]);
    exit(0);
}

$input = json_decode(file_get_contents('php://input'), true);
$digits = preg_replace('/\D/', '', (string)($input['phone'] ?? ''));
if (strlen($digits) >= 13 && substr($digits, 0, 3) === '880') $digits = substr($digits, 2);
if (!preg_match('/^01[3-9]\d{8}$/', $digits)) {
    echo json_encode(['success' => true, 'points' => 0]);
    exit(0);
}

$sa = marketingGetServiceAccount();
$projectId = $sa['project_id'] ?? (marketingGetEnvVar('FIREBASE_PROJECT_ID') ?: 'i-shop-bd');
$token = marketingGetDatastoreToken($sa);
if (!$token) {
    echo json_encode(['success' => false, 'points' => 0]);
    exit(0);
}

// Orders may hold the number as typed: look for the usual spellings
$spellings = array_values(array_unique([$digits, '+88' . $digits, '88' . $digits]));
$orders = [];
foreach ($spellings as $phone) {
    $ch = curl_init("https://firestore.googleapis.com/v1/projects/{$projectId}/databases/(default)/documents:runQuery");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ["Authorization: Bearer $token", 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['structuredQuery' => [
            'from' => [['collectionId' => 'orders']],
            'where' => ['fieldFilter' => [
                'field' => ['fieldPath' => 'customerPhone'],
                'op' => 'EQUAL',
                'value' => ['stringValue' => $phone],
            ]],
            'limit' => 300,
        ]]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code !== 200) continue;
    foreach ((json_decode($resp ?: '[]', true) ?: []) as $row) {
        if (empty($row['document']['name'])) continue;
        $orders[$row['document']['name']] = firestoreDecodeValue(['mapValue' => ['fields' => $row['document']['fields'] ?? []]]);
    }
}

$delivered = 0;
$used = 0;
foreach ($orders as $o) {
    if (!empty($o['deleted']) || !empty($o['isDeleted'])) continue;
    $status = strtolower(trim((string)($o['status'] ?? '')));
    if ($status === 'delivered') $delivered += (float)($o['total'] ?? 0);
    if ($status !== 'cancelled' && $status !== 'returned') $used += (float)($o['pointsUsed'] ?? 0);
}
$points = max(0, (int)floor($delivered / 100) - (int)round($used));

echo json_encode(['success' => true, 'points' => $points]);
