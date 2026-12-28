# Quy trinh them san pham bang hinh anh

## Ban can lam

1. Dat anh san pham moi truc tiep vao thu muc `import/`.
2. Moi san pham dung mot anh dai dien. Anh ho tro: JPG, JPEG, PNG, WEBP.
3. Gui Codex cau: `Xu ly anh moi trong import va dua len web`.

Khong dat anh moi vao cac thu muc so dang co trong `import/`. Day la anh nguon cu.

## Codex se tu xu ly

1. Doc va phan tich tung anh moi.
2. Tu tao ten, ma, danh muc, dong san pham, mo ta, tu khoa va diem noi bat.
3. Toi uu anh sang WEBP va dua vao `public/products/`.
4. Them du lieu vao `src/data/importedProducts.ts`.
5. Chay kiem tra, mo preview localhost va doi chieu san pham tren giao dien.
6. Khi ban xac nhan, commit, push va deploy website.

## Quy uoc mac dinh

- Gia: 30.000 VND.
- Chat lieu: Resin 3D cao cap.
- Trang thai: Con hang.
- San pham moi hien thi truoc san pham cu.
- Tu ma 3000 tro len: chi hien thi san pham co dau tick tren anh (tick xanh hoac tick xam trong anh den trang).
  Doi chieu anh va them ma duoc duyet vao `src/data/checkedProductCodes.ts` truoc khi dang.
- Ra soat thu cong trong `src/data/manualProductReview.ts`: cong don cac ma chu shop yeu cau tiep tuc an,
  nang moc ra soat den ma lon nhat da nhap; khoi phuc cac ma tu 3000 den moc nay khong nam trong danh sach an.
- Neu hinh anh khong du ro de xac dinh mot thong tin, Codex se dung mo ta trung tinh,
  khong tu gan thuong hieu hoac nhan vat co ban quyen.

Chay `npm run products:check` neu muon xem nhanh danh sach anh moi dang cho xu ly.
