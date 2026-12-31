<?php
declare(strict_types=1);

function admin_upload_directory(): string {
    return getenv('KEVIN_ADMIN_UPLOAD_DIR') ?: dirname(__DIR__) . '/products/uploads';
}

function admin_gallery_selection(array $body, ?array $current = null): ?array {
    $currentImages = array_values(array_unique(array_filter(array_merge([$current['image'] ?? null], $current['images'] ?? []), static fn($image) => is_string($image) && $image !== '')));
    $hasImages = array_key_exists('images', $body);
    if ($hasImages && (!is_array($body['images']) || count($body['images']) < 1 || count($body['images']) > 12)) return null;
    if ($hasImages) foreach ($body['images'] as $image) if (!is_string($image) || $image === '') return null;
    $image = $body['image'] ?? ($current['image'] ?? ($body['images'][0] ?? null));
    if (!is_string($image) || $image === '') return null;
    $images = $hasImages ? array_values(array_unique($body['images'])) : array_values(array_unique(array_merge([$image], array_filter($currentImages, static fn($path) => $path !== ($current['image'] ?? null)))));
    if (!in_array($image, $images, true) || count($images) > 12) return null;
    $uploads = admin_json('uploads');
    foreach ($images as $path) {
        if (in_array($path, $currentImages, true)) continue;
        if (!preg_match('#^/products/uploads/[a-f0-9]{32}\.webp$#', $path) || !isset($uploads[$path]) || !is_file(admin_upload_directory() . '/' . basename($path))) return null;
    }
    return ['image' => $image, 'images' => array_values(array_unique(array_merge([$image], $images)))];
}

function admin_upload_image(): void {
    admin_check_request();
    if (!function_exists('imagecreatefromstring') || !function_exists('imagewebp')) admin_reply(['ok' => false, 'error' => 'Máy chủ chưa hỗ trợ xử lý ảnh.'], 503);
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 7 * 1024 * 1024) admin_reply(['ok' => false, 'error' => 'Ảnh quá lớn. Chọn ảnh tối đa 6 MB.'], 413);
    $file = $_FILES['image'] ?? null;
    if (!$file || is_array($file['error']) || $file['error'] !== UPLOAD_ERR_OK) admin_reply(['ok' => false, 'error' => 'Chưa nhận được ảnh. Chọn ảnh JPG, PNG hoặc WebP tối đa 6 MB.'], 400);
    if ($file['size'] <= 0 || $file['size'] > 6 * 1024 * 1024 || !is_uploaded_file($file['tmp_name'])) admin_reply(['ok' => false, 'error' => 'Ảnh không hợp lệ hoặc vượt quá 6 MB.'], 400);
    $bytes = file_get_contents($file['tmp_name']);
    $info = @getimagesizefromstring($bytes);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)
        || $info[0] < 1 || $info[1] < 1 || $info[0] > 6000 || $info[1] > 6000 || $info[0] * $info[1] > 12000000) {
        admin_reply(['ok' => false, 'error' => 'Cần ảnh JPG, PNG hoặc WebP, tối đa 12 megapixel và cạnh dài tối đa 6000 px.'], 400);
    }
    $image = @imagecreatefromstring($bytes);
    if ($image === false) admin_reply(['ok' => false, 'error' => 'Không đọc được ảnh. Vui lòng chọn ảnh khác.'], 400);
    try {
        if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
            $exif = @exif_read_data($file['tmp_name']);
            $orientation = (int)($exif['Orientation'] ?? 1);
            if (in_array($orientation, [2, 5, 7], true)) imageflip($image, IMG_FLIP_HORIZONTAL);
            if ($orientation === 4) imageflip($image, IMG_FLIP_VERTICAL);
            $angle = [3 => 180, 5 => 90, 6 => -90, 7 => -90, 8 => 90][$orientation] ?? 0;
            if ($angle) { $rotated = imagerotate($image, $angle, 0); if ($rotated !== false) $image = $rotated; }
        }
        $width = imagesx($image); $height = imagesy($image);
        $ratio = min(1, 2000 / max($width, $height));
        $target = imagecreatetruecolor(max(1, (int)round($width * $ratio)), max(1, (int)round($height * $ratio)));
        imagealphablending($target, false); imagesavealpha($target, true);
        imagefill($target, 0, 0, imagecolorallocatealpha($target, 255, 255, 255, 127));
        imagecopyresampled($target, $image, 0, 0, 0, 0, imagesx($target), imagesy($target), $width, $height);
        $directory = admin_upload_directory();
        if (!is_dir($directory) || !is_writable($directory)) throw new RuntimeException('Thư mục ảnh chưa sẵn sàng.');
        $filename = bin2hex(random_bytes(16)) . '.webp';
        $imagePath = '/products/uploads/' . $filename;
        $destination = $directory . '/' . $filename;
        if (!imagewebp($target, $destination, 88) || !is_file($destination) || filesize($destination) === 0) throw new RuntimeException('Không lưu được ảnh.');
        @chmod($destination, 0644);
        admin_update('uploads', static function (array $uploads) use ($imagePath): array {
            $uploads[$imagePath] = ['at' => gmdate(DATE_ATOM), 'by' => $_SESSION['user']];
            return $uploads;
        });
        admin_reply(['ok' => true, 'image' => $imagePath, 'width' => imagesx($target), 'height' => imagesy($target)]);
    } finally { unset($image, $target); }
}

function admin_create_product(array $catalog, array $body): void {
    $rawCode = (string)($body['code'] ?? '');
    $code = (string)(int)$rawCode;
    $name = trim((string)($body['name'] ?? ''));
    $category = (string)($body['category'] ?? '');
    $price = $body['price'] ?? null;
    $tags = $body['tags'] ?? [];
    $description = trim((string)($body['description'] ?? ''));
    if (!preg_match('/^\d{1,5}$/', $rawCode) || (int)$code < 1 || $name === '' || strlen($name) > 600 || strlen($description) > 6000
        || !in_array($category, $catalog['categories'], true) || !is_numeric($price) || !is_finite((float)$price) || (float)$price <= 0 || (float)$price > 1000000000
        || !is_array($tags) || count($tags) > 40 || (isset($body['visible']) && !is_bool($body['visible']))) {
        admin_reply(['ok' => false, 'error' => 'Kiểm tra mã (1–99999), tên, danh mục, giá và tag của sản phẩm.'], 400);
    }
    foreach ($tags as $tag) if (!is_string($tag) || strlen($tag) > 200) admin_reply(['ok' => false, 'error' => 'Tag không hợp lệ.'], 400);
    $existingCodes = array_fill_keys(array_map(static fn($p) => (string)(int)$p['code'], $catalog['products']), true);
    if (isset($existingCodes[$code])) admin_reply(['ok' => false, 'error' => 'Mã sản phẩm đã tồn tại. Hãy chọn mã khác.'], 409);
    $gallery = admin_gallery_selection($body);
    if ($gallery === null) admin_reply(['ok' => false, 'error' => 'Chọn 1–12 ảnh đã tải lên và ảnh đại diện trong bộ ảnh.'], 400);
    $image = $gallery['image'];
    $accents = ['nam'=>'cyan','nu'=>'brand','giadinh'=>'gold','treem'=>'brand','caotuoi'=>'violet','thethao'=>'cyan','dongvat'=>'brand','xe'=>'gold','phukien'=>'violet','duongpho'=>'cyan','movie'=>'violet','famous'=>'gold','cartoon'=>'brand'];
    $product = [
        'id' => 'sp-' . $code, 'code' => $code, 'name' => $name, 'category' => $category,
        'series' => 'Sản phẩm mới', 'price' => (float)$price, 'material' => 'Resin 3D cao cấp',
        'rating' => 0, 'reviews' => 0, 'badge' => 'Mới', 'inStock' => true, 'accent' => $accents[$category],
        'image' => $image, 'images' => $gallery['images'], 'tags' => array_values(array_unique(array_filter(array_map('trim', $tags), static fn($tag) => $tag !== ''))),
        'description' => $description ?: 'Mô hình ' . $name . ', phù hợp trưng bày và dựng diorama.',
        'highlights' => ['Chi tiết sắc nét', 'Phù hợp trưng bày và dựng diorama'], 'visible' => $body['visible'] ?? true,
    ];
    $duplicate = false;
    admin_update('custom-products', static function (array $store) use ($product, $code, &$duplicate): array {
        if (isset($store['products'][$code])) { $duplicate = true; return $store; }
        $store['products'][$code] = $product;
        $store['createdBy'][$code] = ['at' => gmdate(DATE_ATOM), 'by' => $_SESSION['user']];
        $store['updatedAt'] = gmdate(DATE_ATOM);
        return $store;
    });
    if ($duplicate) admin_reply(['ok' => false, 'error' => 'Mã sản phẩm vừa được tạo ở máy khác. Hãy chọn mã khác.'], 409);
    $fresh = admin_products(admin_catalog(), admin_json('overrides'));
    admin_reply(['ok' => true, 'product' => array_intersect_key($fresh[$code], array_flip(['id','code','name','category','tags','price','image','images','visible','version']))], 201);
}
