<?php
declare(strict_types=1);
require __DIR__ . '/admin-core.php';
admin_headers();
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') admin_reply(['ok' => false], 405);
    if (($_GET['section'] ?? '') === 'hero') {
        $hero = admin_json('hero-slides');
        admin_reply([
            'ok' => true,
            'version' => $hero['version'] ?? 0,
            'images' => (object)($hero['images'] ?? []),
            'titles' => (object)($hero['titles'] ?? []),
            'removed' => $hero['removed'] ?? [],
        ]);
    }
    $catalog = admin_catalog();
    $store = admin_json('overrides');
    $effectiveProducts = admin_products($catalog, $store);
    $visibleCodes = [];
    $overrides = [];
    $customProducts = [];
    $customCodes = array_fill_keys($catalog['customCodes'] ?? [], true);
    foreach ($effectiveProducts as $code => $product) {
        if (!$product['visible']) continue;
        $visibleCodes[] = (int)$code;
        if (isset($customCodes[(string)$code])) { $publicProduct = $product; unset($publicProduct['version'], $publicProduct['visible']); $customProducts[] = $publicProduct; }
        if (isset($store['products'][$code])) $overrides[(string)$code] = array_intersect_key($store['products'][$code], array_flip(['name','category','tags','price','image','images']));
    }
    admin_reply(['ok' => true, 'overrides' => (object)$overrides, 'visibleCodes' => $visibleCodes, 'customProducts' => $customProducts, 'updatedAt' => max($store['updatedAt'] ?? '', $catalog['customUpdatedAt'] ?? '') ?: null]);
} catch (Throwable $error) {
    error_log('Kevin catalog: ' . $error->getMessage());
    admin_reply(['ok' => false, 'error' => 'Dữ liệu chưa sẵn sàng.'], 503);
}
