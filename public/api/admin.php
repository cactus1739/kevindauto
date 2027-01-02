<?php
declare(strict_types=1);
require __DIR__ . '/admin-core.php';
admin_headers();
try {
    admin_start_session();
    $action = $_GET['action'] ?? 'status';
    if ($action === 'status' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        admin_reply(['ok' => true, 'authenticated' => isset($_SESSION['user']), 'setupRequired' => !is_file(admin_data_dir() . '/credentials.json'), 'username' => $_SESSION['user'] ?? null, 'uploadReady' => function_exists('imagecreatefromstring') && function_exists('imagewebp'), 'csrf' => $_SESSION['csrf']]);
    }
    if ($action === 'setup' || $action === 'login') {
        $body = admin_check_post();
        admin_limit_login(false);
        $username = trim((string)($body['username'] ?? ''));
        $password = (string)($body['password'] ?? '');
        if ($action === 'setup') {
            if (is_file(admin_data_dir() . '/credentials.json')) admin_reply(['ok' => false, 'error' => 'Tài khoản đã được thiết lập.'], 409);
            $setup = admin_json('setup');
            if (($setup['expiresAt'] ?? 0) < time() || !hash_equals($setup['tokenHash'] ?? '', hash('sha256', (string)($body['setupCode'] ?? '')))) {
                admin_limit_login(true);
                admin_reply(['ok' => false, 'error' => 'Mã thiết lập không đúng hoặc đã hết hạn.'], 403);
            }
            if (!preg_match('/^[a-zA-Z0-9_.-]{3,40}$/', $username) || strlen($password) < 12 || strlen($password) > 72) {
                admin_reply(['ok' => false, 'error' => 'Tên đăng nhập cần 3–40 ký tự; mật khẩu cần 12–72 byte.'], 400);
            }
            $credentials = ['username' => $username, 'passwordHash' => password_hash($password, PASSWORD_DEFAULT), 'createdAt' => gmdate(DATE_ATOM)];
            $file = @fopen(admin_data_dir() . '/credentials.json', 'x');
            if (!$file) admin_reply(['ok' => false, 'error' => 'Tài khoản đã được thiết lập.'], 409);
            fwrite($file, json_encode($credentials, JSON_THROW_ON_ERROR)); fclose($file);
            @chmod(admin_data_dir() . '/credentials.json', 0600);
        } else {
            $credentials = admin_json('credentials');
            if (!hash_equals($credentials['username'] ?? '', $username) || !password_verify($password, $credentials['passwordHash'] ?? '$2y$10$invalid')) {
                admin_limit_login(true);
                admin_reply(['ok' => false, 'error' => 'Tên đăng nhập hoặc mật khẩu không đúng.'], 401);
            }
        }
        admin_sign_in($username);
        admin_reply(['ok' => true, 'csrf' => $_SESSION['csrf'], 'username' => $username]);
    }
    admin_require_login();
    if ($action === 'logout') { admin_check_post(); $_SESSION = []; session_regenerate_id(true); $_SESSION['csrf'] = bin2hex(random_bytes(32)); admin_reply(['ok' => true, 'csrf' => $_SESSION['csrf']]); }
    if ($action === 'upload') { require __DIR__ . '/admin-media.php'; admin_upload_image(); }
    if ($action === 'hero') {
        $body = admin_check_post();
        $image = $body['image'] ?? null;
        $id = $body['id'] ?? null;
        $version = $body['version'] ?? null;
        $title = is_string($body['title'] ?? null) ? trim($body['title']) : null;
        $remove = $body['remove'] ?? null;
        $changes = array_intersect_key($body, array_flip(['image', 'title', 'remove']));
        if (!is_string($id) || !preg_match('/^(b[1-8]|s-[a-f0-9]{32})$/D', $id) || !is_int($version)
            || count($changes) !== 1
            || (array_key_exists('title', $changes) && ($title === null || !preg_match('/^.{1,120}$/usD', $title)))
            || (array_key_exists('remove', $changes) && $remove !== true)) {
            admin_reply(['ok' => false, 'error' => 'Thay đổi ảnh trình chiếu không hợp lệ.'], 400);
        }
        if (array_key_exists('image', $changes)) {
            require __DIR__ . '/admin-media.php';
            if (!is_string($image) || !admin_gallery_selection(['image' => $image, 'images' => [$image]])) {
                admin_reply(['ok' => false, 'error' => 'Ảnh trình chiếu không hợp lệ.'], 400);
            }
        }
        $hero = admin_update('hero-slides', static function (array $hero) use ($id, $image, $version, $title, $remove): array {
            if ($version !== ($hero['version'] ?? 0)) {
                admin_reply(['ok' => false, 'error' => 'Ảnh trang chủ đã được cập nhật. Hãy tải lại danh sách rồi chọn ảnh.'], 409);
            }
            if ($image !== null) $hero['images'][$id] = $image;
            if ($title !== null) $hero['titles'][$id] = $title;
            if ($remove === true && !in_array($id, $hero['removed'] ?? [], true)) $hero['removed'][] = $id;
            $hero['version'] = $version + 1;
            return $hero;
        });
        admin_reply(['ok' => true, 'images' => (object)($hero['images'] ?? [])] + $hero);
    }
    $catalog = admin_catalog();
    if ($action === 'create') { $body = admin_check_post(); require __DIR__ . '/admin-media.php'; admin_create_product($catalog, $body); }
    if ($action === 'search' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $products = admin_products($catalog, admin_json('overrides'));
        $q = trim((string)($_GET['q'] ?? ''));
        $q = function_exists('mb_strtolower') ? mb_strtolower($q) : strtolower($q);
        $category = (string)($_GET['category'] ?? '');
        $results = [];
        foreach ($products as $code => $product) {
            if ($category !== '' && $category !== $product['category']) continue;
            if (isset($_GET['from'], $_GET['to'])) {
                if ((int)$code < (int)$_GET['from'] || (int)$code > (int)$_GET['to']) continue;
            } else {
                $name = function_exists('mb_strtolower') ? mb_strtolower($product['name']) : strtolower($product['name']);
                if ($q !== '' && strpos((string)$product['code'], $q) === false && strpos($name, $q) === false) continue;
            }
            $results[] = array_intersect_key($product, array_flip(['id','code','name','category','tags','price','image','images','visible','version']));
        }
        usort($results, static fn($a, $b) => (int)$a['code'] <=> (int)$b['code']);
        admin_reply(['ok' => true, 'results' => array_slice($results, 0, 100), 'maxCode' => max(array_map('intval', array_keys($products)))]);
    }
    if ($action === 'save') {
        $body = admin_check_post();
        $rawCode = (string)($body['code'] ?? '');
        $code = (string)(int)$rawCode;
        $name = trim((string)($body['name'] ?? ''));
        $category = (string)($body['category'] ?? '');
        $price = $body['price'] ?? null;
        $tags = $body['tags'] ?? null;
        if (array_key_exists('visible', $body) && !is_bool($body['visible'])) admin_reply(['ok' => false, 'error' => 'Trạng thái hiển thị không hợp lệ.'], 400);
        if (!preg_match('/^\d{1,5}$/', $rawCode) || $name === '' || strlen($name) > 600 || !in_array($category, $catalog['categories'], true)
            || !is_numeric($price) || !is_finite((float)$price) || (float)$price <= 0 || (float)$price > 1000000000 || !is_array($tags) || count($tags) > 40) {
            admin_reply(['ok' => false, 'error' => 'Mã, tên, danh mục, giá hoặc tag không hợp lệ.'], 400);
        }
        foreach ($tags as $tag) if (!is_string($tag) || strlen($tag) > 200) admin_reply(['ok' => false, 'error' => 'Tag không hợp lệ.'], 400);
        $override = ['name' => $name, 'category' => $category, 'tags' => array_values(array_filter(array_map('trim', $tags), static fn($tag) => $tag !== '')), 'price' => (float)$price];
        if (array_key_exists('image', $body) && !is_string($body['image'])) admin_reply(['ok' => false, 'error' => 'Ảnh không hợp lệ.'], 400);
        $conflict = false; $missing = false; $invalidImage = false; $updated = null;
        admin_update('overrides', static function (array $store) use ($catalog, $code, $body, $override, &$conflict, &$missing, &$invalidImage, &$updated): array {
            $products = admin_products($catalog, $store);
            if (!isset($products[$code])) { $missing = true; return $store; }
            if (!hash_equals($products[$code]['version'], (string)($body['version'] ?? ''))) { $conflict = true; return $store; }
            // Keep saved image changes when an older client submits only text fields.
            $override = array_replace($store['products'][$code] ?? [], $override);
            if (array_key_exists('image', $body) || array_key_exists('images', $body)) {
                require_once __DIR__ . '/admin-media.php';
                $gallery = admin_gallery_selection($body, $products[$code]);
                if ($gallery === null) { $invalidImage = true; return $store; }
                $override = array_replace($override, $gallery);
            }
            // Older clients omit visible: preserve the current visibility instead of resetting it.
            $override['visible'] = $body['visible'] ?? $products[$code]['visible'];
            $store['history'] = array_slice($store['history'] ?? [], -199);
            $store['history'][] = ['code' => $code, 'before' => $store['products'][$code] ?? null, 'beforeImage' => $products[$code]['image'] ?? null, 'beforeImages' => $products[$code]['images'] ?? [], 'after' => $override, 'at' => gmdate(DATE_ATOM), 'by' => $_SESSION['user']];
            $store['products'][$code] = $override;
            $store['updatedAt'] = gmdate(DATE_ATOM);
            $updated = admin_products($catalog, $store)[$code];
            return $store;
        });
        if ($invalidImage) admin_reply(['ok' => false, 'error' => 'Bộ ảnh cần 1–12 ảnh hợp lệ; ảnh đại diện phải nằm trong bộ ảnh.'], 400);
        if ($missing) admin_reply(['ok' => false, 'error' => 'Không tìm thấy sản phẩm.'], 404);
        if ($conflict) admin_reply(['ok' => false, 'error' => 'Sản phẩm đã thay đổi ở máy khác. Hãy chọn lại sản phẩm rồi gộp thay đổi trước khi lưu.'], 409);
        admin_reply(['ok' => true, 'product' => array_intersect_key($updated, array_flip(['id','code','name','category','tags','price','image','images','visible','version']))]);
    }
    admin_reply(['ok' => false, 'error' => 'Không tìm thấy thao tác.'], 404);
} catch (Throwable $error) {
    error_log('Kevin admin: ' . $error->getMessage());
    admin_reply(['ok' => false, 'error' => 'Máy chủ chưa sẵn sàng. Vui lòng thử lại sau.'], 503);
}
