<?php
declare(strict_types=1);
require __DIR__ . '/admin-core.php';
admin_headers();
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') admin_reply(['ok' => false], 405);
    $catalog = admin_catalog();
    $store = admin_json('overrides');
    $visible = array_fill_keys(array_map('strval', $catalog['visibleCodes']), true);
    $overrides = [];
    foreach ($store['products'] ?? [] as $code => $product) {
        if (isset($visible[(string)$code])) $overrides[(string)$code] = array_intersect_key($product, array_flip(['name','category','tags','price']));
    }
    admin_reply(['ok' => true, 'overrides' => (object)$overrides, 'updatedAt' => $store['updatedAt'] ?? null]);
} catch (Throwable $error) {
    error_log('Kevin catalog: ' . $error->getMessage());
    admin_reply(['ok' => false, 'error' => 'Dữ liệu chưa sẵn sàng.'], 503);
}
