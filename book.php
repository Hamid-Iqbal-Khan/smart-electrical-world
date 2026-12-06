<?php
// Receives a booking from the website, saves any photos, emails the owner
// and returns photo links so the visitor can also send the booking on WhatsApp.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
date_default_timezone_set('Asia/Kolkata');

const OWNER_EMAIL = 'shariqshariq6632@gmail.com';
const FROM_EMAIL  = 'bookings@smartew.in';
const MAX_FILES   = 5;
const MAX_BYTES   = 10 * 1024 * 1024; // per photo

function fail(int $code, string $msg) {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg]);
    exit;
}
function field(string $k, int $max = 500): string {
    $v = trim((string)($_POST[$k] ?? ''));
    $v = preg_replace('/[\r\n]+/', ' ', $v);       // single-line fields
    return mb_substr($v, 0, $max);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, 'Use the booking form to send a request.');
if (!empty($_POST['website'])) { echo json_encode(['ok' => true, 'photos' => []]); exit; } // spam trap

$name    = field('name', 80);
$phone   = field('phone', 20);
$area    = field('area', 200);
$service = field('service', 80);
$details = mb_substr(trim((string)($_POST['details'] ?? '')), 0, 1500);

if ($name === '' || $area === '' || $service === '') fail(422, 'Please fill in your name, area and service.');
$digits = preg_replace('/\D/', '', $phone);
if (strlen($digits) < 10 || strlen($digits) > 13) fail(422, 'Please enter a valid mobile number.');

// ---- Photos ----
$photos = [];
$files = $_FILES['photos'] ?? null;
if ($files && is_array($files['name'])) {
    $count = count(array_filter($files['name'], fn($n) => $n !== ''));
    if ($count > MAX_FILES) fail(422, 'Please add up to ' . MAX_FILES . ' photos.');

    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp',
                'image/heic' => 'heic', 'image/heif' => 'heif'];
    $id  = date('Ymd-His') . '-' . bin2hex(random_bytes(4));
    $rel = 'uploads/bookings/' . $id;
    $dir = __DIR__ . '/' . $rel;
    $finfo = new finfo(FILEINFO_MIME_TYPE);

    foreach ($files['name'] as $i => $orig) {
        if ($orig === '' || $files['error'][$i] === UPLOAD_ERR_NO_FILE) continue;
        if ($files['error'][$i] !== UPLOAD_ERR_OK) fail(422, 'One of the photos could not be uploaded. Please try again.');
        if ($files['size'][$i] > MAX_BYTES) fail(422, 'Each photo must be under 10 MB.');
        $mime = $finfo->file($files['tmp_name'][$i]);
        if (!isset($allowed[$mime])) fail(422, 'Photos must be JPG, PNG, WEBP or HEIC images.');

        if (!is_dir($dir) && !mkdir($dir, 0755, true)) fail(500, 'Could not save photos right now. Please send them on WhatsApp.');
        $file = 'photo-' . (count($photos) + 1) . '.' . $allowed[$mime];
        if (!move_uploaded_file($files['tmp_name'][$i], "$dir/$file")) fail(500, 'Could not save photos right now. Please send them on WhatsApp.');
        $photos[] = 'https://' . $_SERVER['HTTP_HOST'] . '/' . $rel . '/' . $file;
    }
}

// ---- Email the owner ----
$lines = [
    'New booking from smartew.in',
    '',
    "Name:    $name",
    "Phone:   $phone",
    "Area:    $area",
    "Service: $service",
];
if ($details !== '') { $lines[] = ''; $lines[] = 'Problem:'; $lines[] = $details; }
if ($photos) { $lines[] = ''; $lines[] = 'Photos:'; foreach ($photos as $u) $lines[] = $u; }
$lines[] = '';
$lines[] = 'Received ' . date('d M Y, h:i A');

$subject = '=?UTF-8?B?' . base64_encode("New booking: $service ($area)") . '?=';
$headers = implode("\r\n", [
    'From: Smart Electrical World <' . FROM_EMAIL . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
]);
$emailed = @mail(OWNER_EMAIL, $subject, implode("\n", $lines), $headers, '-f' . FROM_EMAIL);

echo json_encode(['ok' => true, 'photos' => $photos, 'emailed' => (bool)$emailed]);
