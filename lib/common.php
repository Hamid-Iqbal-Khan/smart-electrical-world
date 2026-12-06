<?php
declare(strict_types=1);
require __DIR__ . '/config.php';
date_default_timezone_set('Asia/Kolkata');

// ---------- Private data folder ----------
// Bookings, passkeys and sessions live OUTSIDE the public web folder when possible
// (one level above public_html), so they can never be downloaded and are not
// touched by Git deployments. Falls back to lib/data, which .htaccess blocks.
function data_dir(): string {
    static $dir = null;
    if ($dir !== null) return $dir;
    $webroot = dirname(__DIR__);
    foreach ([dirname($webroot) . '/smartew-data', __DIR__ . '/data'] as $d) {
        if ((is_dir($d) || @mkdir($d, 0750, true)) && is_writable($d)) return $dir = $d;
    }
    throw new RuntimeException('No writable data folder');
}
function data_path(string $rel): string {
    $p = data_dir() . '/' . $rel;
    $d = dirname($p);
    if (!is_dir($d)) @mkdir($d, 0750, true);
    return $p;
}
function read_json(string $rel, $default) {
    $p = data_path($rel);
    if (!is_file($p)) return $default;
    $v = json_decode((string)@file_get_contents($p), true);
    return $v === null ? $default : $v;
}
function write_json(string $rel, $value): void {
    $p = data_path($rel);
    $tmp = $p . '.' . bin2hex(random_bytes(4)) . '.tmp';
    file_put_contents($tmp, json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
    rename($tmp, $p);
}

// ---------- Encoding ----------
function b64u_enc(string $bin): string { return rtrim(strtr(base64_encode($bin), '+/', '-_'), '='); }
function b64u_dec(string $s): string {
    $r = base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true);
    return $r === false ? '' : $r;
}

// ---------- Request helpers ----------
function is_https(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (string)($_SERVER['SERVER_PORT'] ?? '') === '443';
}
function request_host(): string {
    return strtolower(preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? '')));
}
function client_ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'); }

// Relying-party ID for passkeys: the site's domain (localhost only for local testing)
function rp_id(): string {
    return request_host() === 'localhost' ? 'localhost' : PRIMARY_DOMAIN;
}
function allowed_origin(string $origin): bool {
    $o = strtolower(rtrim($origin, '/'));
    if (in_array($o, ['https://' . PRIMARY_DOMAIN, 'https://www.' . PRIMARY_DOMAIN, 'https://' . ADMIN_HOST], true)) return true;
    return rp_id() === 'localhost' && (bool)preg_match('#^http://localhost(:\d+)?$#', $o);
}

// ---------- Admin session ----------
// The admin panel is served at smartew.in/admin/ (used by the app) and at admin.smartew.in
function admin_cookie_path(): string { return request_host() === ADMIN_HOST ? '/' : '/admin/'; }
function admin_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $sp = data_dir() . '/sessions';
    if (!is_dir($sp)) @mkdir($sp, 0700, true);
    session_save_path($sp);
    ini_set('session.gc_maxlifetime', (string)(ADMIN_SESSION_HOURS * 3600));
    ini_set('session.use_strict_mode', '1');
    session_name('sew_admin');
    session_set_cookie_params([
        'lifetime' => 0, 'path' => admin_cookie_path(), 'secure' => is_https(),
        'httponly' => true, 'samesite' => 'Strict',
    ]);
    session_start();
}
function admin_logged_in(): bool {
    return !empty($_SESSION['admin']) && (int)($_SESSION['exp'] ?? 0) > time();
}
function admin_sign_in(): void {
    session_regenerate_id(true);
    $_SESSION['admin'] = true;
    $_SESSION['exp'] = time() + ADMIN_SESSION_HOURS * 3600;
}

// ---------- Brute-force protection ----------
// At most 5 failed attempts per IP and 30 overall in 15 minutes.
function login_blocked(): bool {
    $a = prune_attempts(read_json('attempts.json', []));
    $ip = client_ip();
    return count($a[$ip] ?? []) >= 5 || array_sum(array_map('count', $a)) >= 30;
}
function login_failed(): void {
    $a = prune_attempts(read_json('attempts.json', []));
    $a[client_ip()][] = time();
    write_json('attempts.json', $a);
}
function login_reset(): void {
    $a = prune_attempts(read_json('attempts.json', []));
    unset($a[client_ip()]);
    write_json('attempts.json', $a);
}
function prune_attempts(array $a): array {
    $cut = time() - 900;
    foreach ($a as $ip => $ts) {
        $a[$ip] = array_values(array_filter((array)$ts, fn($t) => $t > $cut));
        if (!$a[$ip]) unset($a[$ip]);
    }
    return $a;
}

// Accepts 7275135887, +91 72751 35887, 07275135887 ...
function normalise_phone(string $s): string {
    $d = preg_replace('/\D/', '', $s);
    return strlen($d) > 10 ? substr($d, -10) : $d;
}
