<?php
/**
 * i SHOP BD - AI search tags for a product (admin product editor, "AI ট্যাগ" button).
 * Same job as the dev server's /api/generate-product-tags: asks Gemini for English + Bangla
 * search tags, and falls back to tags built from the name when Gemini is not available.
 * Admin only.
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
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit(0);
}

if (!marketingVerifyIsAdmin(true)) {
    http_response_code(401);
    echo json_encode(['success' => false, 'error' => 'Unauthorized']);
    exit(0);
}

$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input)) $input = [];

$name = trim((string)($input['name'] ?? ''));
if ($name === '') {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Product name is required for tag generation.']);
    exit(0);
}
$name = mb_substr($name, 0, 200);
$category = mb_substr(trim((string)($input['category'] ?? '')), 0, 100);
$subcategory = mb_substr(trim((string)($input['subcategory'] ?? '')), 0, 100);
$brand = mb_substr(trim((string)($input['brand'] ?? '')), 0, 100);
$description = mb_substr(trim((string)($input['description'] ?? '')), 0, 300);
$count = max(10, min(60, (int)($input['count'] ?? 30)));

function tagsFallback($name, $brand, $category, $subcategory, $count) {
    $set = [];
    $add = function ($t) use (&$set) {
        $t = trim(mb_strtolower($t));
        if ($t !== '' && !in_array($t, $set, true)) $set[] = $t;
    };
    $add($name);
    if ($brand) $add($brand);
    if ($category) $add($category);
    if ($subcategory) $add($subcategory);
    $clean = preg_replace('/[^\p{L}\p{N}\s]/u', ' ', mb_strtolower($name));
    $words = array_values(array_filter(preg_split('/\s+/u', $clean), function ($w) { return mb_strlen($w) > 1; }));
    foreach ($words as $w) $add($w);
    for ($i = 0; $i < count($words) - 1; $i++) $add($words[$i] . ' ' . $words[$i + 1]);
    $lower = mb_strtolower($name);
    $add("$lower price in bd");
    $add("$lower bd");
    $add("buy $lower");
    $add("best $lower");
    $add("original $name");
    $add('online shopping bd');
    return array_slice($set, 0, $count);
}

function tagsClean($list, $count) {
    $out = [];
    foreach ($list as $t) {
        $t = trim(preg_replace('/^[#\-*•\d.)\]\s"]+|["\s]+$/u', '', (string)$t));
        if ($t === '' || mb_strlen($t) < 2 || in_array($t, $out, true)) continue;
        $out[] = $t;
        if (count($out) >= $count) break;
    }
    return $out;
}

$geminiKey = trim((string)marketingGetEnvVar('GEMINI_API_KEY'));
if ($geminiKey === '') {
    echo json_encode(['success' => true, 'tags' => tagsFallback($name, $brand, $category, $subcategory, $count), 'fallback' => true], JSON_UNESCAPED_UNICODE);
    exit(0);
}

$prompt = "You are an expert SEO and e-commerce tag specialist for \"i SHOP BD\" (an online shop in Bangladesh).\n"
    . "Generate exactly $count high-intent, relevant search tags/keywords for this product:\n\n"
    . "Product Name: $name\n"
    . 'Category: ' . ($category ?: 'General') . ($subcategory ? " > $subcategory" : '') . "\n"
    . ($brand ? "Brand: $brand\n" : '')
    . ($description ? "Description: $description\n" : '')
    . "\nRULES:\n"
    . "1. Include buyer keywords, product variations, synonyms and related searches.\n"
    . "2. Include BOTH English keywords AND Bengali keywords (বাংলা হরফ এবং বাংলিশ) that Bangladeshi shoppers type.\n"
    . "3. Each tag is a clean search term of 1 to 4 words. No hashtags, no numbering, no quotation marks.\n"
    . "4. Return ONLY a valid JSON array of strings. No markdown, no explanation.";

$payload = ['contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]]];
$models = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.7-flash'];

foreach ($models as $model) {
    $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/' . $model . ':generateContent?key=' . urlencode($geminiKey));
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_TIMEOUT => 20,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code !== 200 || !$resp) continue;
    $data = json_decode($resp, true);
    $text = (string)($data['candidates'][0]['content']['parts'][0]['text'] ?? '');
    if ($text === '') continue;
    $cleaned = trim(preg_replace('/```json|```/i', '', $text));
    $parsed = json_decode($cleaned, true);
    $tags = is_array($parsed) ? tagsClean($parsed, $count) : tagsClean(preg_split('/[,\n]+/u', $cleaned), $count);
    if (count($tags) > 0) {
        echo json_encode(['success' => true, 'tags' => $tags, 'count' => count($tags)], JSON_UNESCAPED_UNICODE);
        exit(0);
    }
}

echo json_encode(['success' => true, 'tags' => tagsFallback($name, $brand, $category, $subcategory, $count), 'fallback' => true], JSON_UNESCAPED_UNICODE);
