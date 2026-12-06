<?php
// Web Push for admin notifications (RFC 8030 / 8291 / 8292), no external libraries.
// The VAPID private key is generated on the server the first time and kept in the
// private data folder, so it never appears in the repository.
declare(strict_types=1);
require_once __DIR__ . '/common.php';

const P256_SPKI_PREFIX = '3059301306072a8648ce3d020106082a8648ce3d030107034200';

function ec_new_key() {
    return openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
}
function ec_raw_public($key): string {
    $d = openssl_pkey_get_details($key)['ec'];
    return "\x04" . str_pad($d['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['y'], 32, "\0", STR_PAD_LEFT);
}
function ec_public_pem(string $raw65): string {
    $der = hex2bin(P256_SPKI_PREFIX) . $raw65;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function vapid_keys(): array {
    $k = read_json('vapid.json', null);
    if (is_array($k) && !empty($k['pem']) && !empty($k['public'])) return $k;
    $key = ec_new_key();
    openssl_pkey_export($key, $pem);
    $k = ['public' => b64u_enc(ec_raw_public($key)), 'pem' => $pem, 'created' => date('c')];
    write_json('vapid.json', $k);
    return $k;
}

// openssl_sign gives a DER signature; JWT ES256 needs raw r||s (64 bytes)
function der_to_raw_sig(string $der): string {
    $pos = 2;
    if (ord($der[1]) & 0x80) $pos += ord($der[1]) & 0x7f;
    $out = '';
    for ($i = 0; $i < 2; $i++) {
        $len = ord($der[$pos + 1]);
        $int = ltrim(substr($der, $pos + 2, $len), "\0");
        $out .= str_pad($int, 32, "\0", STR_PAD_LEFT);
        $pos += 2 + $len;
    }
    return $out;
}

function vapid_authorization(string $endpoint): string {
    $u = parse_url($endpoint);
    $k = vapid_keys();
    $h = b64u_enc(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $c = b64u_enc(json_encode(['aud' => $u['scheme'] . '://' . $u['host'], 'exp' => time() + 12 * 3600, 'sub' => 'mailto:' . OWNER_EMAIL]));
    openssl_sign("$h.$c", $sig, $k['pem'], OPENSSL_ALGO_SHA256);
    return 'vapid t=' . "$h.$c." . b64u_enc(der_to_raw_sig($sig)) . ', k=' . $k['public'];
}

// RFC 8291 aes128gcm payload encryption
function push_encrypt(string $plain, string $uaPublic, string $authSecret): string {
    $eph = ec_new_key();
    $asPublic = ec_raw_public($eph);
    $shared = openssl_pkey_derive(ec_public_pem($uaPublic), $eph);
    if ($shared === false) throw new RuntimeException('ECDH failed');
    $ikm   = hash_hkdf('sha256', $shared, 32, "WebPush: info\0" . $uaPublic . $asPublic, $authSecret);
    $salt  = random_bytes(16);
    $cek   = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt);
    $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt);
    $ct = openssl_encrypt($plain . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
    return $salt . pack('N', 4096) . chr(65) . $asPublic . $ct . $tag;
}

function push_endpoint_ok(string $url): bool {
    $u = parse_url($url);
    if (($u['scheme'] ?? '') !== 'https' || empty($u['host'])) return false;
    return (bool)preg_match('/(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com|android\.googleapis\.com)$/i', $u['host']);
}

// Sends a notification to every subscribed admin device. Returns how many accepted it.
function push_send_all(array $message): int {
    if (!function_exists('curl_init')) return 0;
    $subs = read_json('push.json', []);
    if (!$subs) return 0;
    $sent = 0; $changed = false;
    $json = json_encode($message, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    foreach ($subs as $i => $s) {
        try {
            $body = push_encrypt($json, b64u_dec($s['p256dh']), b64u_dec($s['auth']));
            $ch = curl_init($s['endpoint']);
            curl_setopt_array($ch, [
                CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm',
                    'TTL: 86400', 'Urgency: high', 'Authorization: ' . vapid_authorization($s['endpoint']),
                ],
            ]);
            $resp = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code === 404 || $code === 410) { unset($subs[$i]); $changed = true; }   // device unsubscribed
            elseif ($code >= 200 && $code < 300) $sent++;
            else error_log("Push to {$s['device']} failed: HTTP $code " . substr((string)$resp, 0, 200));
        } catch (Throwable $e) {
            error_log('Push error: ' . $e->getMessage());
        }
    }
    if ($changed) write_json('push.json', array_values($subs));
    return $sent;
}
