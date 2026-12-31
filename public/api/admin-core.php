<?php
declare(strict_types=1);

function admin_data_dir(): string {
    $directory = getenv('KEVIN_ADMIN_DATA_DIR') ?: dirname(__DIR__, 2) . '/.kevindauto-admin';
    if (!is_dir($directory)) throw new RuntimeException('Dữ liệu quản trị chưa được cài đặt.');
    return $directory;
}

function admin_json(string $name, array $fallback = []): array {
    $path = admin_data_dir() . '/' . $name . '.json';
    if (!is_file($path)) return $fallback;
    $file = fopen($path, 'rb');
    if (!$file || !flock($file, LOCK_SH)) throw new RuntimeException('Không đọc được dữ liệu.');
    try { $raw = stream_get_contents($file); }
    finally { flock($file, LOCK_UN); fclose($file); }
    $value = json_decode($raw ?: '', true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($value)) throw new RuntimeException('Dữ liệu không hợp lệ.');
    return $value;
}

function admin_update(string $name, callable $update): array {
    $path = admin_data_dir() . '/' . $name . '.json';
    $file = fopen($path . '.lock', 'c+');
    if (!$file || !flock($file, LOCK_EX)) throw new RuntimeException('Dữ liệu đang bận.');
    try {
        $raw = is_file($path) ? file_get_contents($path) : '';
        $data = $raw ? json_decode($raw, true, 512, JSON_THROW_ON_ERROR) : [];
        $updated = $update($data);
        $encoded = json_encode($updated, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        // Retain the last valid revision before replacing this private file.
        if ($raw) file_put_contents($path . '.previous', $raw, LOCK_EX);
        $temporary = tempnam(admin_data_dir(), '.save-');
        if (!$temporary || file_put_contents($temporary, $encoded, LOCK_EX) !== strlen($encoded)) throw new RuntimeException('Không ghi được dữ liệu.');
        @chmod($temporary, 0600);
        if (!rename($temporary, $path)) { @unlink($temporary); throw new RuntimeException('Không thay thế được dữ liệu.'); }
        @chmod($path, 0600);
        return $updated;
    } finally { flock($file, LOCK_UN); fclose($file); }
}

function admin_reply(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function admin_headers(): void {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
}

function admin_catalog(): array {
    $catalog = admin_json('catalog-base');
    if (!isset($catalog['products'], $catalog['visibleCodes'], $catalog['categories'])) {
        throw new RuntimeException('Danh mục chưa sẵn sàng.');
    }
    $custom = admin_json('custom-products');
    $byCode = [];
    $visible = array_fill_keys(array_map('strval', $catalog['visibleCodes']), true);
    foreach ($catalog['products'] as $product) $byCode[(string)(int)$product['code']] = $product;
    foreach ($custom['products'] ?? [] as $code => $product) {
        $byCode[(string)$code] = $product;
        if ($product['visible'] ?? true) $visible[(string)$code] = true;
        else unset($visible[(string)$code]);
    }
    $catalog['products'] = array_values($byCode);
    $catalog['visibleCodes'] = array_map('intval', array_keys($visible));
    $catalog['customCodes'] = array_map('strval', array_keys($custom['products'] ?? []));
    $catalog['customUpdatedAt'] = $custom['updatedAt'] ?? null;
    return $catalog;
}

function admin_products(array $catalog, array $store): array {
    $result = [];
    $visibleCodes = array_fill_keys(array_map('strval', $catalog['visibleCodes']), true);
    foreach ($catalog['products'] as $product) {
        $code = (string)(int)$product['code'];
        $override = $store['products'][$code] ?? [];
        $originalName = $product['name'];
        $originalImage = $product['image'] ?? null;
        $originalImages = $product['images'] ?? [];
        $product = array_replace($product, $override);
        if ($product['name'] !== $originalName) $product['description'] = 'Mô hình ' . $product['name'] . ' với tạo hình rõ nét, phù hợp trưng bày và dựng diorama.';
        if (array_key_exists('images', $override)) {
            $product['images'] = $override['images'];
        } elseif (isset($override['image']) && $override['image'] !== $originalImage) {
            $product['images'] = array_merge([$product['image']], array_values(array_filter($originalImages, static fn($image) => $image !== $originalImage)));
        }
        $product['images'] = array_values(array_unique(array_filter(array_merge($product['images'] ?? [], [$product['image'] ?? null]), static fn($image) => is_string($image) && $image !== '')));
        $product['visible'] = $override['visible'] ?? isset($visibleCodes[$code]);
        $product['version'] = hash('sha256', json_encode($product, JSON_UNESCAPED_UNICODE));
        $result[$code] = $product;
    }
    return $result;
}

function admin_start_session(): void {
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('kevin_admin');
    $isHttps = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    if (!$isHttps && !in_array($_SERVER['HTTP_HOST'] ?? '', ['localhost:8787', '127.0.0.1:8787'], true)) {
        admin_reply(['ok' => false, 'error' => 'Trang quản trị cần HTTPS.'], 403);
    }
    session_set_cookie_params(['lifetime' => 0, 'path' => '/api/', 'secure' => $isHttps, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
    if (isset($_SESSION['user']) && (time() - ($_SESSION['lastActive'] ?? 0) > 1800 || time() - ($_SESSION['signedIn'] ?? 0) > 28800)) {
        $_SESSION = [];
        session_regenerate_id(true);
    }
    $_SESSION['csrf'] = $_SESSION['csrf'] ?? bin2hex(random_bytes(32));
    if (isset($_SESSION['user'])) $_SESSION['lastActive'] = time();
}

function admin_check_request(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') admin_reply(['ok' => false, 'error' => 'Cần gửi POST.'], 405);
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $expected = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
    if ($origin !== '' && $origin !== $expected) admin_reply(['ok' => false, 'error' => 'Nguồn yêu cầu không hợp lệ.'], 403);
    if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) admin_reply(['ok' => false, 'error' => 'Phiên làm việc không hợp lệ. Hãy tải lại trang.'], 403);
}

function admin_check_post(): array {
    admin_check_request();
    if (strpos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) admin_reply(['ok' => false, 'error' => 'Cần dữ liệu JSON.'], 415);
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 16384) admin_reply(['ok' => false, 'error' => 'Dữ liệu quá lớn.'], 413);
    $body = json_decode(file_get_contents('php://input', false, null, 0, 16385) ?: '', true);
    if (!is_array($body)) admin_reply(['ok' => false, 'error' => 'JSON không hợp lệ.'], 400);
    return $body;
}

function admin_require_login(): void {
    if (!isset($_SESSION['user'])) admin_reply(['ok' => false, 'error' => 'Vui lòng đăng nhập.'], 401);
}

function admin_attempt_key(): string { return hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown'); }
function admin_limit_login(bool $failed): void {
    $blocked = false;
    admin_update('login-attempts', static function (array $attempts) use ($failed, &$blocked): array {
        $now = time();
        $attempts = array_filter($attempts, static fn($entry) => $entry['until'] > $now);
        $key = admin_attempt_key();
        $entry = $attempts[$key] ?? ['count' => 0, 'until' => $now + 900];
        $blocked = $entry['count'] >= 5;
        if ($failed && !$blocked) { $entry['count']++; $attempts[$key] = $entry; }
        return $attempts;
    });
    if ($blocked) admin_reply(['ok' => false, 'error' => 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút.'], 429);
}

function admin_sign_in(string $username): void {
    session_regenerate_id(true);
    $_SESSION = ['user' => $username, 'csrf' => bin2hex(random_bytes(32)), 'signedIn' => time(), 'lastActive' => time()];
}
