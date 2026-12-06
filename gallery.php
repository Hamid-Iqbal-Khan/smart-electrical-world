<?php
// Lists every photo in the /gallery folder as JSON for the website's gallery.
// Add photos to /gallery and they appear on the site automatically.
// Name files like "2026-12-06-tv-mount-hsr-layout.jpg": the date sets the order
// (newest first) and the rest becomes the caption ("Tv mount hsr layout").
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$dir = __DIR__ . '/gallery';
$out = [];
if (is_dir($dir)) {
    $files = glob($dir . '/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', GLOB_BRACE) ?: [];
    rsort($files, SORT_NATURAL | SORT_FLAG_CASE);
    foreach ($files as $f) {
        $name = basename($f);
        $base = pathinfo($name, PATHINFO_FILENAME);
        $base = preg_replace('/^\d{4}-\d{2}-\d{2}[-_ ]*/', '', $base);
        $caption = trim(preg_replace('/[-_]+/', ' ', $base));
        // Phone camera names (IMG_1234, DSC0001, WhatsApp Image ...) get a generic caption
        if ($caption === '' || preg_match('/^(img|dsc|pxl|photo|image|whatsapp)\b|^\d+$/i', $caption)) {
            $caption = 'Recent work';
        } else {
            $caption = ucfirst($caption);
            // Keep trade terms and area names in their proper form
            $fix = ['led' => 'LED', 'tv' => 'TV', 'cctv' => 'CCTV', 'mcb' => 'MCB', 'mcbs' => 'MCBs',
                    'poe' => 'PoE', 'ac' => 'AC', 'db' => 'DB', 'wifi' => 'Wi-Fi', 'hsr' => 'HSR',
                    'btm' => 'BTM', 'jp' => 'JP', 'ups' => 'UPS', 'ip' => 'IP'];
            $caption = preg_replace_callback('/\b[a-z]+\b/i', function ($m) use ($fix) {
                $k = strtolower($m[0]);
                return $fix[$k] ?? $m[0];
            }, $caption);
        }
        $out[] = ['src' => 'gallery/' . rawurlencode($name), 'caption' => $caption];
    }
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
