<?php
// Admin API: password login, phone-lock (passkey) login, and booking management.
declare(strict_types=1);
require dirname(__DIR__) . '/lib/common.php';
require dirname(__DIR__) . '/lib/push.php';
require dirname(__DIR__) . '/lib/feedback.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
function need_login(): void { if (!admin_logged_in()) out(['error' => 'Please sign in again.'], 401); }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'Not allowed'], 405);
// Cross-site protection: a custom header can't be sent by other sites without CORS approval
if (($_SERVER['HTTP_X_SEW'] ?? '') !== '1') out(['error' => 'Bad request'], 400);
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '' && !allowed_origin($origin)) out(['error' => 'Bad origin'], 403);

admin_session();
$action = (string)($_GET['action'] ?? '');
$in = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($in)) $in = [];

$keys = read_json('passkeys.json', ['userId' => '', 'credentials' => []]);

switch ($action) {

// ---------------------------------------------------------------- state
case 'state':
    out(['loggedIn' => admin_logged_in(), 'hasPasskeys' => count($keys['credentials']) > 0,
         'passkeyCount' => admin_logged_in() ? count($keys['credentials']) : null,
         'pushDevices' => admin_logged_in() ? count(read_json('push.json', [])) : null]);

// ---------------------------------------------------------------- password login
case 'login':
    if (login_blocked()) out(['error' => 'Too many attempts. Please wait 15 minutes and try again.'], 429);
    $user = normalise_phone((string)($in['username'] ?? ''));
    $pass = (string)($in['password'] ?? '');
    $ok = false;
    foreach (ADMIN_PASSWORD_HASHES as $h) { if (password_verify($pass, $h)) { $ok = true; } }
    if (!hash_equals(ADMIN_USER, $user) || !$ok) {
        login_failed();
        out(['error' => 'Wrong number or password.'], 401);
    }
    login_reset();
    admin_sign_in();
    out(['ok' => true, 'hasPasskeys' => count($keys['credentials']) > 0]);

case 'logout':
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);

// ---------------------------------------------------------------- passkey: register (must be signed in)
case 'reg_options':
    need_login();
    if ($keys['userId'] === '') { $keys['userId'] = b64u_enc(random_bytes(16)); write_json('passkeys.json', $keys); }
    $_SESSION['reg_ch'] = b64u_enc(random_bytes(32));
    out([
        'challenge' => $_SESSION['reg_ch'],
        'rp' => ['id' => rp_id(), 'name' => 'Smart Electrical World'],
        'user' => ['id' => $keys['userId'], 'name' => ADMIN_USER, 'displayName' => 'Smart Electrical World admin'],
        'pubKeyCredParams' => [['type' => 'public-key', 'alg' => -7], ['type' => 'public-key', 'alg' => -257]],
        'authenticatorSelection' => ['authenticatorAttachment' => 'platform', 'userVerification' => 'required', 'residentKey' => 'preferred'],
        'excludeCredentials' => array_map(fn($c) => ['type' => 'public-key', 'id' => $c['id']], $keys['credentials']),
        'timeout' => 60000, 'attestation' => 'none',
    ]);

case 'reg_finish':
    need_login();
    $ch = (string)($_SESSION['reg_ch'] ?? '');
    unset($_SESSION['reg_ch']);
    $cdRaw = b64u_dec((string)($in['clientDataJSON'] ?? ''));
    $cd = json_decode($cdRaw, true);
    if (!$ch || !is_array($cd) || ($cd['type'] ?? '') !== 'webauthn.create'
        || !hash_equals($ch, (string)($cd['challenge'] ?? '')) || !allowed_origin((string)($cd['origin'] ?? ''))) {
        out(['error' => 'Setup could not be verified. Please try again.'], 400);
    }
    $ad = b64u_dec((string)($in['authenticatorData'] ?? ''));
    if (strlen($ad) < 37 || !hash_equals(hash('sha256', rp_id(), true), substr($ad, 0, 32))) out(['error' => 'Setup could not be verified.'], 400);
    $flags = ord($ad[32]);
    if (!($flags & 0x01) || !($flags & 0x04)) out(['error' => 'Your phone lock was not confirmed. Please try again.'], 400);
    $alg = (int)($in['alg'] ?? 0);
    $der = b64u_dec((string)($in['publicKey'] ?? ''));
    $pem = "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
    if (!in_array($alg, [-7, -257], true) || !$der || !openssl_pkey_get_public($pem)) out(['error' => 'This device key is not supported.'], 400);
    $cid = (string)($in['id'] ?? '');
    if (!preg_match('/^[A-Za-z0-9_-]{16,512}$/', $cid)) out(['error' => 'Setup could not be verified.'], 400);
    $keys['credentials'] = array_values(array_filter($keys['credentials'], fn($c) => $c['id'] !== $cid));
    $keys['credentials'][] = [
        'id' => $cid, 'pem' => $pem, 'alg' => $alg,
        'signCount' => unpack('N', substr($ad, 33, 4))[1],
        'device' => mb_substr((string)($in['device'] ?? 'Phone'), 0, 60), 'added' => date('c'),
    ];
    write_json('passkeys.json', $keys);
    out(['ok' => true, 'passkeyCount' => count($keys['credentials'])]);

// ---------------------------------------------------------------- passkey: unlock
case 'auth_options':
    if (!$keys['credentials']) out(['error' => 'Phone lock login is not set up yet. Sign in with your password.'], 400);
    $_SESSION['auth_ch'] = b64u_enc(random_bytes(32));
    out([
        'challenge' => $_SESSION['auth_ch'], 'rpId' => rp_id(), 'timeout' => 60000,
        'userVerification' => 'required',
        'allowCredentials' => array_map(fn($c) => ['type' => 'public-key', 'id' => $c['id']], $keys['credentials']),
    ]);

case 'auth_finish':
    if (login_blocked()) out(['error' => 'Too many attempts. Please wait 15 minutes and try again.'], 429);
    $ch = (string)($_SESSION['auth_ch'] ?? '');
    unset($_SESSION['auth_ch']);
    $cid = (string)($in['id'] ?? '');
    $idx = null;
    foreach ($keys['credentials'] as $k => $c) { if (hash_equals($c['id'], $cid)) $idx = $k; }
    $cdRaw = b64u_dec((string)($in['clientDataJSON'] ?? ''));
    $cd = json_decode($cdRaw, true);
    $ad = b64u_dec((string)($in['authenticatorData'] ?? ''));
    $sig = b64u_dec((string)($in['signature'] ?? ''));
    $valid = $idx !== null && $ch && is_array($cd)
        && ($cd['type'] ?? '') === 'webauthn.get'
        && hash_equals($ch, (string)($cd['challenge'] ?? ''))
        && allowed_origin((string)($cd['origin'] ?? ''))
        && strlen($ad) >= 37
        && hash_equals(hash('sha256', rp_id(), true), substr($ad, 0, 32))
        && (ord($ad[32]) & 0x01) && (ord($ad[32]) & 0x04)
        && openssl_verify($ad . hash('sha256', $cdRaw, true), $sig, $keys['credentials'][$idx]['pem'], OPENSSL_ALGO_SHA256) === 1;
    if ($valid) {
        $count = unpack('N', substr($ad, 33, 4))[1];
        $stored = (int)$keys['credentials'][$idx]['signCount'];
        if ($count !== 0 || $stored !== 0) {
            if ($count <= $stored) $valid = false; // possible cloned key
            else { $keys['credentials'][$idx]['signCount'] = $count; write_json('passkeys.json', $keys); }
        }
    }
    if (!$valid) { login_failed(); out(['error' => 'Phone lock check failed. Try again or use your password.'], 401); }
    login_reset();
    admin_sign_in();
    out(['ok' => true]);

case 'remove_passkeys':
    need_login();
    $keys['credentials'] = [];
    write_json('passkeys.json', $keys);
    out(['ok' => true, 'passkeyCount' => 0]);

// ---------------------------------------------------------------- notifications
case 'push_key':
    need_login();
    out(['key' => vapid_keys()['public']]);

case 'push_subscribe':
    need_login();
    $ep = (string)($in['endpoint'] ?? '');
    $p256 = (string)($in['keys']['p256dh'] ?? '');
    $auth = (string)($in['keys']['auth'] ?? '');
    if (!push_endpoint_ok($ep) || strlen(b64u_dec($p256)) !== 65 || strlen(b64u_dec($auth)) !== 16) out(['error' => 'This device can’t receive notifications.'], 422);
    $subs = array_values(array_filter(read_json('push.json', []), fn($x) => $x['endpoint'] !== $ep));
    $subs[] = ['endpoint' => $ep, 'p256dh' => $p256, 'auth' => $auth,
               'device' => mb_substr((string)($in['device'] ?? 'Device'), 0, 60), 'added' => date('c')];
    write_json('push.json', $subs);
    out(['ok' => true, 'devices' => count($subs)]);

case 'push_unsubscribe':
    need_login();
    $ep = (string)($in['endpoint'] ?? '');
    write_json('push.json', array_values(array_filter(read_json('push.json', []), fn($x) => $x['endpoint'] !== $ep)));
    out(['ok' => true]);

case 'push_test':
    need_login();
    $n = push_send_all(['title' => 'Notifications are on', 'body' => 'You’ll get an alert like this for every new booking.', 'url' => '/admin/', 'tag' => 'test']);
    out(['ok' => $n > 0, 'sent' => $n]);

// ---------------------------------------------------------------- bookings
case 'bookings':
    need_login();
    $list = [];
    foreach (glob(data_dir() . '/bookings/*.json') ?: [] as $f) {
        $b = json_decode((string)file_get_contents($f), true);
        if (is_array($b)) { $b['feedbackUrl'] = feedback_url($b['id']); $list[] = $b; }
    }
    usort($list, fn($a, $b) => strcmp($b['created'] ?? '', $a['created'] ?? ''));
    out(['bookings' => $list]);

case 'update':
    need_login();
    $id = (string)($in['id'] ?? '');
    if (!preg_match('/^\d{8}-\d{6}-[a-f0-9]{8}$/', $id)) out(['error' => 'Unknown booking'], 404);
    $rel = "bookings/$id.json";
    $b = read_json($rel, null);
    if (!$b) out(['error' => 'Unknown booking'], 404);
    if (!empty($in['delete'])) {
        @unlink(data_path($rel));
        out(['ok' => true]);
    }
    if (array_key_exists('lang', $in)) {
        $b['lang'] = $in['lang'] === 'hi' ? 'hi' : 'en';
        write_json($rel, $b);
        $b['feedbackUrl'] = feedback_url($id);
        out(['ok' => true, 'booking' => $b]);
    }
    if (array_key_exists('publish', $in)) {
        if (empty($b['feedback']['consent'])) out(['error' => 'The customer did not allow showing this on the website.'], 422);
        $b['feedback']['published'] = (bool)$in['publish'];
        write_json($rel, $b);
        out(['ok' => true, 'booking' => $b]);
    }
    $status = (string)($in['status'] ?? '');
    if (!in_array($status, ['new', 'contacted', 'done'], true)) out(['error' => 'Unknown status'], 422);
    $b['status'] = $status;
    $b['updated'] = date('c');
    write_json($rel, $b);
    $b['feedbackUrl'] = feedback_url($id);
    out(['ok' => true, 'booking' => $b]);

default:
    out(['error' => 'Unknown action'], 404);
}
