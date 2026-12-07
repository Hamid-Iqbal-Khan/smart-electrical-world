<?php
// Reviews shown in the website's "What customers say" slider:
// customer feedback the owner chose to publish (with the customer's permission),
// plus any entries in reviews.json.
declare(strict_types=1);
require __DIR__ . '/lib/feedback.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache');

$out = [];
foreach (glob(data_dir() . '/bookings/*.json') ?: [] as $f) {
    $b = json_decode((string)file_get_contents($f), true);
    $fb = $b['feedback'] ?? null;
    if (!$fb || empty($fb['consent']) || empty($fb['published']) || trim((string)$fb['comment']) === '') continue;
    // Only show a known area name, never the customer's street or flat number
    $area = '';
    foreach (['Koramangala', 'HSR Layout', 'BTM Layout', 'Sarjapur', 'Yelahanka', 'Shantinagar', 'Jayanagar', 'JP Nagar', 'Richmond Town', 'Ashok Nagar'] as $a) {
        if (stripos(str_replace(['.', '-'], ' ', (string)$b['area']), str_replace('.', '', $a)) !== false) { $area = $a; break; }
    }
    if ($area === '') $area = 'Bengaluru';
    $out[] = [
        'name' => first_name((string)$b['name']),
        'area' => mb_substr($area, 0, 40),
        'rating' => (int)round((float)$fb['overall']),
        'work' => implode(', ', booking_services($b)),
        'text' => $fb['comment'],
        'at' => $fb['at'],
    ];
}
usort($out, fn($a, $b) => strcmp($b['at'], $a['at']));
$static = json_decode((string)@file_get_contents(__DIR__ . '/reviews.json'), true);
if (is_array($static)) $out = array_merge($out, $static);
echo json_encode(array_map(fn($r) => array_diff_key($r, ['at' => 1]), $out), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
