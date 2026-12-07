<?php
// Receives a booking from the website: saves it for the admin dashboard,
// stores any photos, emails the owner, and returns photo links for WhatsApp.
declare(strict_types=1);
require __DIR__ . '/lib/common.php';
require __DIR__ . '/lib/push.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024; // per photo

function fail(int $code, string $msg): void {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg]);
    exit;
}
function field(string $k, int $max = 500): string {
    $v = trim((string)($_POST[$k] ?? ''));
    $v = preg_replace('/[\r\n]+/', ' ', $v);
    return mb_substr($v, 0, $max);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, 'Use the booking form to send a request.');
if (!empty($_POST['website'])) { echo json_encode(['ok' => true, 'photos' => []]); exit; } // spam trap

$name    = field('name', 80);
$phone   = field('phone', 20);
$area    = field('area', 200);
// Services: one or more ticked options (older single "service" field still accepted)
$picked = $_POST['services'] ?? ($_POST['service'] ?? []);
if (!is_array($picked)) $picked = [$picked];
$services = [];
foreach ($picked as $sv) {
    $sv = trim(preg_replace('/[\r\n]+/', ' ', (string)$sv));
    if ($sv !== '' && !in_array($sv, $services, true)) $services[] = mb_substr($sv, 0, 80);
}
$services = array_slice($services, 0, 15);
$service = implode(', ', $services);
$lang = (($_POST['lang'] ?? '') === 'hi') ? 'hi' : 'en';
$details = mb_substr(trim((string)($_POST['details'] ?? '')), 0, 1500);

if ($name === '' || $area === '' || $service === '') fail(422, 'Please fill in your name and area, and choose at least one service.');
$digits = preg_replace('/\D/', '', $phone);
if (strlen($digits) < 10 || strlen($digits) > 13) fail(422, 'Please enter a valid mobile number.');

$id = date('Ymd-His') . '-' . bin2hex(random_bytes(4));

// ---- Photos ----
$photos = [];
$files = $_FILES['photos'] ?? null;
if ($files && is_array($files['name'])) {
    $count = count(array_filter($files['name'], fn($n) => $n !== ''));
    if ($count > MAX_FILES) fail(422, 'Please add up to ' . MAX_FILES . ' photos.');

    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp',
                'image/heic' => 'heic', 'image/heif' => 'heif'];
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
        $photos[] = (is_https() ? 'https://' : 'http://') . $_SERVER['HTTP_HOST'] . '/' . $rel . '/' . $file;
    }
}

// ---- Save for the admin dashboard ----
$saved = false;
try {
    write_json("bookings/$id.json", [
        'id' => $id, 'created' => date('c'), 'status' => 'new',
        'name' => $name, 'phone' => $phone, 'area' => $area,
        'service' => $service, 'services' => $services, 'lang' => $lang, 'details' => $details, 'photos' => $photos,
    ]);
    $saved = true;
} catch (Throwable $e) {
    error_log('Booking save failed: ' . $e->getMessage());
}

// ---- Email the owner (backup notification) ----
$lines = ['New booking from smartew.in', '', "Name:    $name", "Phone:   $phone", "Area:    $area", (count($services) > 1 ? "Services: $service" : "Service: $service")];
if ($details !== '') { $lines[] = ''; $lines[] = 'Problem:'; $lines[] = $details; }
if ($photos) { $lines[] = ''; $lines[] = 'Photos:'; foreach ($photos as $u) $lines[] = $u; }
$lines[] = '';
$lines[] = 'Received ' . date('d M Y, h:i A');
$lines[] = 'Open the dashboard: https://' . ADMIN_HOST . '/';

$subject = '=?UTF-8?B?' . base64_encode("New booking: " . $services[0] . (count($services) > 1 ? " +" . (count($services) - 1) . " more" : "") . " ($area)") . '?=';
$headers = implode("\r\n", [
    'From: Smart Electrical World <' . FROM_EMAIL . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
]);
$emailed = @mail(OWNER_EMAIL, $subject, implode("\n", $lines), $headers, '-f' . FROM_EMAIL);

if (!$saved && !$emailed) fail(500, "We couldn't send your booking.");
echo json_encode(['ok' => true, 'photos' => $photos, 'saved' => $saved, 'emailed' => (bool)$emailed]);

// ---- Phone notification to the admin (after the customer already has their answer) ----
if (function_exists('litespeed_finish_request')) litespeed_finish_request();
elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
try {
    push_send_all([
        'title' => 'New booking: ' . $services[0] . (count($services) > 1 ? ' +' . (count($services) - 1) . ' more' : ''),
        'body'  => (count($services) > 1 ? "$service\n" : '') . "$name, $area" . ($photos ? ' (' . count($photos) . ' photo' . (count($photos) > 1 ? 's' : '') . ')' : ''),
        'url'   => '/admin/', 'tag' => $id,
    ]);
} catch (Throwable $e) {
    error_log('Booking push failed: ' . $e->getMessage());
}
