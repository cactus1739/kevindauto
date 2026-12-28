// Rà soát thủ công: chủ shop nhập các mã cần tiếp tục ẩn.
// Các mã từ 3000 đến mốc rà soát, ngoài danh sách ẩn cộng dồn, được khôi phục.
export const reviewedThroughCode = 3199
export const manuallyHiddenProductCodes = new Set<number>([
  3009, 3014, 3016, 3017, 3024, 3027, 3032, 3043, 3049,
  3053, 3054, 3055, 3056, 3057,
  3062, 3064, 3068, 3070, 3071, 3072, 3073,
  3084, 3085, 3089,
  3110, 3111, 3112, 3117,
  3128, 3131, 3138, 3140,
  3145, 3149, 3150, 3151, 3153,
  3164, 3165, 3166, 3167, 3168, 3169, 3172, 3173, 3175,
  3187, 3192, 3196, 3198, 3199,
])
