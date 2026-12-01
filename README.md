# eKYC Web Demo

Ứng dụng web xác thực eKYC chạy hoàn toàn trên trình duyệt (React + TypeScript + Vite), tái sử dụng trực tiếp model TFLite từ Android SDK (`edge-s-cc-fp16.tflite`) và MediaPipe FaceLandmarker.

## Tính năng đã triển khai

1. **Chụp CCCD Mặt trước & Mặt sau (`src/components/CardCaptureStep.tsx`)**
   - Chạy model YOLOv5 FP16 `public/models/edge-s-cc-fp16.tflite` (416×416, 30 classes từ `labels-chip.txt`) qua `@tensorflow/tfjs-tflite` (WASM nội bộ tại `public/wasm/tflite/`).
   - Tự động nhận diện 4 góc thẻ (`tl`, `tr`, `br`, `bl`) và phân loại thẻ (`CCCDCHIP`, `CC`, `CCCD`, `CMND9SO`, `PASSPORT`).
   - Kiểm tra đúng mặt trước/mặt sau, khớp loại thẻ giữa 2 mặt, kiểm tra độ nét (Laplacian variance) và độ ổn định 3 frame liên tiếp -> tự động chụp & nắn phẳng (**homography perspective warp**) ra ảnh chuẩn **`1600 × 1000`** (`1800 × 1000` với Hộ chiếu).
   - Fallback: Khung ướm + nút **Chụp thủ công theo khung** luôn sẵn sàng.

2. **Xác thực Liveness khuôn mặt (`src/components/LivenessStep.tsx`)**
   - Chạy `@mediapipe/tasks-vision` (`FaceLandmarker`, WASM nội bộ tại `public/wasm/mediapipe/`).
   - **Pha 1:** Giữ mặt thẳng trong khung oval -> tự động chụp ảnh chân dung nhìn thẳng (`liveness_img.jpg`).
   - **Pha 2:** Quay **1 video liên tục** (ưu tiên MP4 H.264, fallback WebM) qua **3 thử thách ngẫu nhiên** chọn từ: quay trái, quay phải, cười, chớp mắt, nghiêng trái, nghiêng phải, kèm giọng nói hướng dẫn tiếng Việt (`public/audio/*.mp3`).
   - **Strict mode:** Chỉ cho phép 1 khuôn mặt trong khung, timeout 10s mỗi thử thách; mất mặt / nhiều mặt / hết giờ sẽ reset với bộ thử thách ngẫu nhiên mới.

3. **Chế độ Demo & Tích hợp Server (`src/components/ReviewStep.tsx`, `src/services/ekycApi.ts`)**
   - Mặc định chạy **Demo Mode** (chưa lấy session, chưa gửi dữ liệu lên server): cho phép xem lại, phát lại video liveness, tải từng file về máy và kiểm tra payload `multipart/form-data`.
   - Sẵn hàm `submitEkycToServer()` trong `src/services/ekycApi.ts` khớp 100% contract của Android SDK (`front_img`, `back_img`, `liveness_img`, `liveness_1..3`, `card_type`, `platform: "web"` + API upload `verify_video` riêng kèm `transaction`).

## Chạy local

```bash
npm install
npm run dev
```

Mở `http://localhost:5173` trên trình duyệt.

> **Lưu ý khi test trên điện thoại (iOS Safari / Android Chrome):** Trình duyệt yêu cầu **HTTPS** (hoặc `localhost`) để cấp quyền Camera (`getUserMedia`). Có thể dùng `ngrok` / `cloudflared` / reverse proxy HTTPS khi mở từ điện thoại.
