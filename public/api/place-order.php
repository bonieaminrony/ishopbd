<?php
/**
 * i SHOP BD - Save a customer's website order AFTER checking its prices on the server.
 *
 * Website orders used to be written straight from the customer's browser, so someone who knew
 * how could save an order at any price. This endpoint:
 *   1. reads the live price of every product from the database (normal, wholesale, landing
 *      page and package prices: the lowest of these is the least the shop sells it for),
 *   2. checks a coupon discount against the private coupon list (admin_config/coupons),
 *   3. checks that subtotal, delivery, discount and total add up,
 *   4. sets what the customer must not choose (status, time, who placed it, paid amounts),
 *   5. writes the order with the server's own key.
 * A customer can only ever pay MORE than the shop's price, never less.
 *
 * POST {orderId?, order: {...}}  (Authorization: Bearer <Firebase ID token> when signed in)
 * 200 {success:true, id}  |  422 {success:false, error:"<Bangla reason>"}  |  5xx: try again
 */

require_once __DIR__ . '/_marketing_lib.php';

marketingSetCorsHeaders('POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit(0);
}

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

function poFail($code, $message) {
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $message], JSON_UNESCAPED_UNICODE);
    exit(0);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') poFail(405, 'Method not allowed');

// At most 15 orders per visitor address per 10 minutes
$rawIp = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$ip = trim(explode(',', $rawIp)[0]);
$rlFile = sys_get_temp_dir() . '/ishopbd_po_' . md5($ip) . '.json';
$now = time();
$rl = @json_decode(@file_get_contents($rlFile), true);
if (!is_array($rl) || ($rl['start'] ?? 0) < $now - 600) $rl = ['start' => $now, 'count' => 0];
$rl['count']++;
@file_put_contents($rlFile, json_encode($rl));
if ($rl['count'] > 15) poFail(429, 'অল্প সময়ে অনেকগুলো অর্ডার এসেছে। কিছুক্ষণ পরে আবার চেষ্টা করুন বা আমাদের কল করুন।');

$raw = file_get_contents('php://input');
if (strlen($raw) > 300000) poFail(413, 'অর্ডারটি অনেক বড়');
$input = json_decode($raw, true);
$order = is_array($input['order'] ?? null) ? $input['order'] : null;
if (!$order) poFail(400, 'অর্ডারের তথ্য পাওয়া যায়নি');

$num = function ($v) { return is_numeric($v) ? (float)$v : 0.0; };

// ---- Basic shape -------------------------------------------------------------------------
$items = is_array($order['items'] ?? null) ? array_values($order['items']) : [];
if (count($items) === 0 || count($items) > 50) poFail(422, 'অর্ডারে কোনো প্রোডাক্ট নেই');
// A full Bangladeshi mobile number, kept as 01XXXXXXXXX (+88..., 88..., Bengali digits are fine)
$phoneDigits = preg_replace('/\D/', '', strtr((string)($order['customerPhone'] ?? ''), ['০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9']));
if (strpos($phoneDigits, '880') === 0) $phoneDigits = substr($phoneDigits, 2);
if (strlen($phoneDigits) === 10 && $phoneDigits[0] === '1') $phoneDigits = '0' . $phoneDigits;
if (!preg_match('/^01[3-9]\d{8}$/', $phoneDigits)) poFail(422, 'সঠিক মোবাইল নম্বর দিন: 01 দিয়ে শুরু, মোট ১১ সংখ্যা');
$order['customerPhone'] = $phoneDigits;
if (trim((string)($order['customerName'] ?? '')) === '') poFail(422, 'আপনার নাম লিখুন');

$sa = marketingGetServiceAccount();
$projectId = $sa['project_id'] ?? (marketingGetEnvVar('FIREBASE_PROJECT_ID') ?: 'i-shop-bd');
$token = marketingGetDatastoreToken($sa);
if (!$token) poFail(503, 'Server busy');
$base = "https://firestore.googleapis.com/v1/projects/{$projectId}/databases/(default)/documents";

function poRequest($method, $url, $token, $body = null) {
    $ch = curl_init($url);
    $opts = [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => ["Authorization: Bearer $token", 'Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_SSL_VERIFYPEER => true,
    ];
    if ($body !== null) $opts[CURLOPT_POSTFIELDS] = json_encode($body);
    curl_setopt_array($ch, $opts);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$code, $resp ? json_decode($resp, true) : null];
}

// ---- Live product prices -----------------------------------------------------------------
$ids = [];
foreach ($items as $it) {
    $id = (string)($it['product']['id'] ?? $it['productId'] ?? '');
    if ($id === '' || !preg_match('/^[A-Za-z0-9_-]{1,128}$/', $id)) poFail(422, 'একটি প্রোডাক্ট চেনা যায়নি। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
    $ids[$id] = true;
}
$docNames = array_map(function ($id) use ($projectId) {
    return "projects/{$projectId}/databases/(default)/documents/products/{$id}";
}, array_keys($ids));
[$code, $batch] = poRequest('POST', "{$base}:batchGet", $token, ['documents' => $docNames]);
if ($code !== 200 || !is_array($batch)) poFail(503, 'Server busy');

$products = [];
foreach ($batch as $row) {
    if (empty($row['found']['name'])) continue;
    $id = basename($row['found']['name']);
    $products[$id] = firestoreDecodeValue(['mapValue' => ['fields' => $row['found']['fields'] ?? []]]);
}

function poLowestPrice($p) {
    $prices = [];
    $add = function ($v) use (&$prices) { if (is_numeric($v) && (float)$v > 0) $prices[] = (float)$v; };
    $add($p['price'] ?? null);
    foreach ((is_array($p['wholesaleTiers'] ?? null) ? $p['wholesaleTiers'] : []) as $t) $add($t['price'] ?? null);
    $l = is_array($p['landingConfig'] ?? null) ? $p['landingConfig'] : [];
    $add($l['priceOverride'] ?? null);
    foreach ((is_array($l['packages'] ?? null) ? $l['packages'] : []) as $pk) $add($pk['price'] ?? null);
    return $prices ? min($prices) : 0.0;
}

$itemsSum = 0.0;
$unitOf = [];
foreach ($items as $i => $it) {
    $id = (string)($it['product']['id'] ?? $it['productId'] ?? '');
    $p = $products[$id] ?? null;
    if (!$p || !empty($p['deleted']) || !empty($p['isDeleted'])) {
        poFail(422, 'একটি প্রোডাক্ট এখন আর পাওয়া যাচ্ছে না। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
    }
    $qty = (int)($it['quantity'] ?? 0);
    if ($qty < 1 || $qty > 1000) poFail(422, 'প্রোডাক্টের পরিমাণ ঠিক নেই');
    $unitRaw = $it['price'] ?? ($it['product']['price'] ?? null);
    if (!is_numeric($unitRaw)) poFail(422, 'প্রোডাক্টের দাম পাওয়া যায়নি। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
    $unit = (float)$unitRaw;
    $least = poLowestPrice($p);
    if ($least > 0 && $unit < $least - 0.5) {
        poFail(422, 'দাম বদলেছে: "' . mb_substr((string)($p['name'] ?? ''), 0, 60) . '" এর দাম এখন ৳' . round($least) . '। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
    }
    $unitOf[$i] = $unit;
    $itemsSum += $unit * $qty;
}

// ---- Coupon --------------------------------------------------------------------------------
$discount = max(0.0, $num($order['discount'] ?? 0));
$couponCode = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($order['couponCode'] ?? '')));
if ($discount > 0.5 || $couponCode !== '' || $num($order['couponDeliverySaving'] ?? 0) > 0) {
    if ($couponCode === '') poFail(422, 'কুপন ছাড়া ছাড় দেওয়া যায় না। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
    [$code, $cdoc] = poRequest('GET', "{$base}/admin_config/coupons", $token);
    $list = [];
    if ($code === 200 && is_array($cdoc)) {
        $data = firestoreDecodeValue(['mapValue' => ['fields' => $cdoc['fields'] ?? []]]);
        $list = is_array($data['list'] ?? null) ? $data['list'] : [];
    } elseif ($code !== 404) {
        poFail(503, 'Server busy');
    }
    // Coupons not yet moved from the old public settings
    if (!$list) {
        [$code2, $sdoc] = poRequest('GET', "{$base}/config/siteConfig", $token);
        if ($code2 === 200 && is_array($sdoc)) {
            $sdata = firestoreDecodeValue(['mapValue' => ['fields' => $sdoc['fields'] ?? []]]);
            $list = is_array($sdata['coupons'] ?? null) ? $sdata['coupons'] : [];
        }
    }
    $coupon = null;
    foreach ($list as $c) {
        if (is_array($c) && strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($c['code'] ?? ''))) === $couponCode) { $coupon = $c; break; }
    }
    $today = (new DateTime('now', new DateTimeZone('Asia/Dhaka')))->format('Y-m-d');
    $expires = (string)($coupon['expiresOn'] ?? '');
    if (!$coupon || empty($coupon['active']) || ($expires !== '' && $expires < $today)) {
        poFail(422, 'কুপন ' . $couponCode . ' এখন আর চালু নেই। কুপনটি বাদ দিয়ে আবার অর্ডার করুন।');
    }
    $covers = is_array($coupon['productIds'] ?? null) ? array_map('strval', $coupon['productIds']) : [];
    $pct = min(90.0, max(0.0, $num($coupon['percent'] ?? 0)));
    $covered = 0.0;
    $percentCut = 0.0;
    foreach ($items as $i => $it) {
        $id = (string)($it['product']['id'] ?? $it['productId'] ?? '');
        if ($covers && !in_array($id, $covers, true)) continue;
        $line = $unitOf[$i] * (int)$it['quantity'];
        $covered += $line;
        $percentCut += floor($line * $pct / 100);
    }
    $type = (string)($coupon['discountType'] ?? 'percent');
    $most = $type === 'fixed' ? min(floor($num($coupon['amount'] ?? 0)), floor($covered)) : ($type === 'none' ? 0 : $percentCut);
    if ($discount > $most + 1) poFail(422, 'কুপন ' . $couponCode . ' দিয়ে সর্বোচ্চ ৳' . round($most) . ' ছাড় হয়। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
}

// ---- Reward points are switched off: nothing may be taken off for them ----------------------
if ($num($order['pointsDiscount'] ?? 0) > 0 || $num($order['pointsUsed'] ?? 0) > 0) {
    poFail(422, 'রিওয়ার্ড পয়েন্ট এখন চালু নেই। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
}

// ---- Totals must add up ----------------------------------------------------------------------
$delivery = $num($order['deliveryCharge'] ?? 0);
if ($delivery < 0) poFail(422, 'ডেলিভারি চার্জ ঠিক নেই');
$total = $num($order['total'] ?? 0);
$expected = $itemsSum + $delivery - $discount;
if (abs($total - $expected) > 1 || $total <= 0) poFail(422, 'অর্ডারের হিসাব মেলেনি। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');
if (isset($order['subtotal']) && abs($num($order['subtotal']) - $itemsSum) > 1) poFail(422, 'অর্ডারের হিসাব মেলেনি। পেজটি রিফ্রেশ করে আবার অর্ডার করুন।');

// ---- Who placed it ---------------------------------------------------------------------------
$userId = 'guest';
$authHeader = marketingGetRequestHeader('Authorization');
if (stripos($authHeader, 'Bearer ') === 0) {
    $u = marketingVerifyFirebaseJwtLocal(trim(substr($authHeader, 7)), $projectId);
    if ($u && !empty($u['localId'])) $userId = (string)$u['localId'];
}

// ---- What the customer does not choose ------------------------------------------------------
foreach (['id', 'deleted', 'isDeleted', 'deletedAt', 'createdByAdmin', 'orderReference', 'isOffline', 'courierStatus',
          'trackingCode', 'consignmentId', 'adminNotes', 'notes', 'priceCheck', 'updatedAt'] as $k) {
    unset($order[$k]);
}
$isCod = strtolower((string)($order['paymentMethod'] ?? 'cod')) === 'cod';
$order['status'] = 'pending';
$order['userId'] = $userId;
$order['purchaseTracked'] = false;
$order['total'] = round($total, 2);
$order['paymentStatus'] = $isCod ? 'cod' : 'paid';
$order['paidAmount'] = $isCod ? 0 : round($total, 2);
$order['codAmount'] = $isCod ? round($total, 2) : 0;
$order['placedVia'] = 'server';

// ---- Write ------------------------------------------------------------------------------------
function poEncode($v) {
    if ($v === null) return ['nullValue' => null];
    if (is_bool($v)) return ['booleanValue' => $v];
    if (is_int($v)) return ['integerValue' => (string)$v];
    if (is_float($v)) {
        if (floor($v) == $v && abs($v) < 1e15) return ['integerValue' => (string)(int)$v];
        return ['doubleValue' => $v];
    }
    if (is_string($v)) return ['stringValue' => $v];
    if (is_array($v)) {
        if ($v === [] || array_keys($v) === range(0, count($v) - 1)) {
            return ['arrayValue' => ['values' => array_map('poEncode', $v)]];
        }
        $fields = [];
        foreach ($v as $k => $x) $fields[(string)$k] = poEncode($x);
        return ['mapValue' => ['fields' => (object)$fields]];
    }
    return ['stringValue' => (string)$v];
}

$fields = [];
foreach ($order as $k => $v) {
    if ($k === 'createdAt') continue;
    $fields[(string)$k] = poEncode($v);
}
$fields['createdAt'] = ['timestampValue' => gmdate('Y-m-d\TH:i:s\Z')];

$wanted = (string)($input['orderId'] ?? '');
$docId = preg_match('/^[A-Za-z0-9_-]{6,128}$/', $wanted) ? $wanted : ('ORD' . date('U') . bin2hex(random_bytes(3)));
[$code, $resp] = poRequest('POST', "{$base}/orders?documentId=" . rawurlencode($docId), $token, ['fields' => (object)$fields]);
if ($code === 409) {
    // Same id already saved (a retry after a slow answer): that order stands
    echo json_encode(['success' => true, 'id' => $docId, 'duplicate' => true]);
    exit(0);
}
if ($code !== 200) poFail(503, 'Server busy');

// ---- The customer has ordered: delete all their drafts (incomplete orders) for good, -------------
// so no reminder message can go to them. Same phone spelling as the drafts keep (01XXXXXXXXX).
$draftPhone = strtr((string)($order['customerPhone'] ?? ''), ['০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9']);
$draftPhone = preg_replace('/\D/', '', $draftPhone);
if (strlen($draftPhone) === 13 && strpos($draftPhone, '8801') === 0) $draftPhone = substr($draftPhone, 2);
elseif (strlen($draftPhone) === 10 && $draftPhone[0] === '1') $draftPhone = '0' . $draftPhone;
if (strlen($draftPhone) >= 11) {
    [$qc, $rows] = poRequest('POST', "{$base}:runQuery", $token, ['structuredQuery' => [
        'from' => [['collectionId' => 'incomplete_orders']],
        'where' => ['fieldFilter' => ['field' => ['fieldPath' => 'phone'], 'op' => 'EQUAL', 'value' => ['stringValue' => $draftPhone]]],
        'limit' => 100,
    ]]);
    if ($qc === 200 && is_array($rows)) {
        foreach ($rows as $row) {
            $name = (string)($row['document']['name'] ?? '');
            if ($name !== '') poRequest('DELETE', 'https://firestore.googleapis.com/v1/' . $name, $token);
        }
    }
}

echo json_encode(['success' => true, 'id' => $docId]);
