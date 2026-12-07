<?php
// Customer feedback endpoint.
//   GET  feedback.php?b=<booking id>&t=<token>   -> job summary for the feedback page
//   POST feedback.php  {b, t, behaviour, work, cost, comment, consent}  -> saves the feedback
declare(strict_types=1);
require __DIR__ . '/lib/feedback.php';
require __DIR__ . '/lib/push.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

$isPost = $_SERVER['REQUEST_METHOD'] === 'POST';
$in = $isPost ? (json_decode((string)file_get_contents('php://input'), true) ?: []) : $_GET;
$id = (string)($in['b'] ?? '');
$token = (string)($in['t'] ?? '');

if (!feedback_valid($id, $token)) reply(['error' => 'This feedback link is not valid. Please use the link we sent you on WhatsApp.'], 404);
$b = booking_load($id);
if (!$b) reply(['error' => 'We could not find this job. It may have been removed.'], 404);

$summary = [
    'name' => first_name((string)$b['name']),
    'services' => booking_services($b),
    'area' => (string)$b['area'],
    'date' => date('j M Y', strtotime((string)($b['updated'] ?? $b['created']))),
    'submitted' => !empty($b['feedback']),
    'lang' => (($b['lang'] ?? 'en') === 'hi') ? 'hi' : 'en',
];

if (!$isPost) reply($summary);

// ---- Save feedback (once per job) ----
if (!empty($b['feedback'])) reply(['ok' => true, 'already' => true] + $summary);

$rate = function ($k) use ($in) {
    $v = (int)($in[$k] ?? 0);
    return ($v >= 1 && $v <= 5) ? $v : null;
};
$behaviour = $rate('behaviour'); $work = $rate('work'); $cost = $rate('cost');
if (!$behaviour || !$work || !$cost) reply(['error' => 'Please give a star rating for all three questions.'], 422);
$comment = trim(preg_replace('/\s+/', ' ', (string)($in['comment'] ?? '')));
$comment = mb_substr($comment, 0, 300);

$b['feedback'] = [
    'behaviour' => $behaviour, 'work' => $work, 'cost' => $cost,
    'overall' => round(($behaviour + $work + $cost) / 3, 1),
    'comment' => $comment, 'consent' => !empty($in['consent']),
    'published' => false, 'at' => date('c'),
];
booking_save($b);

// Let the owner know on their phone
try {
    $o = $b['feedback']['overall'];
    push_send_all([
        'title' => "New feedback: " . str_repeat('★', (int)round($o)) . " ($o/5)",
        'body' => first_name((string)$b['name']) . ', ' . implode(', ', booking_services($b)) . ($comment !== '' ? "\n“" . mb_substr($comment, 0, 120) . '”' : ''),
        'tag' => 'fb-' . $id,
    ]);
} catch (Throwable $e) { error_log('Feedback push failed: ' . $e->getMessage()); }

reply(['ok' => true] + $summary);
