<?php
// Customer feedback after a job: per-booking signed links and storage helpers.
declare(strict_types=1);
require_once __DIR__ . '/common.php';

const BOOKING_ID_RE = '/^\d{8}-\d{6}-[a-f0-9]{8}$/';

// Secret used to sign feedback links. Generated on the server, kept in the private data folder.
function feedback_secret(): string {
    $k = read_json('feedback-secret.json', null);
    if (is_array($k) && !empty($k['secret'])) return b64u_dec($k['secret']);
    $s = random_bytes(32);
    write_json('feedback-secret.json', ['secret' => b64u_enc($s), 'created' => date('c')]);
    return $s;
}
function feedback_token(string $id): string {
    return substr(b64u_enc(hash_hmac('sha256', 'feedback:' . $id, feedback_secret(), true)), 0, 22);
}
function feedback_valid(string $id, string $token): bool {
    return (bool)preg_match(BOOKING_ID_RE, $id) && $token !== '' && hash_equals(feedback_token($id), $token);
}
function feedback_url(string $id): string {
    return 'https://' . PRIMARY_DOMAIN . '/feedback/?b=' . rawurlencode($id) . '&t=' . feedback_token($id);
}

function booking_load(string $id): ?array {
    if (!preg_match(BOOKING_ID_RE, $id)) return null;
    $b = read_json("bookings/$id.json", null);
    return is_array($b) ? $b : null;
}
function booking_save(array $b): void { write_json("bookings/{$b['id']}.json", $b); }

function booking_services(array $b): array {
    if (!empty($b['services']) && is_array($b['services'])) return array_values($b['services']);
    return array_values(array_filter(array_map('trim', explode(',', (string)($b['service'] ?? '')))));
}
function first_name(string $name): string {
    $n = trim(preg_split('/\s+/', trim($name))[0] ?? '');
    return mb_convert_case(mb_substr($n, 0, 30), MB_CASE_TITLE);
}
