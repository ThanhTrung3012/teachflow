// ============================================================
//  CẤU HÌNH FIREBASE
//  1. Vào https://console.firebase.google.com → tạo project
//  2. Build → Authentication → Sign-in method → bật "Email/Password" và "Google"
//     Authentication → Settings → Authorized domains: thêm domain đang chạy ứng dụng
//  3. Build → Firestore Database → Create database
//  4. Project settings → Your apps → thêm Web app → copy firebaseConfig vào đây
//  5. Dán nội dung file firestore.rules vào Firestore → Rules → Publish
//
//  Khi CHƯA điền cấu hình (còn chữ YOUR_...), website chạy ở "chế độ thử nghiệm":
//  dữ liệu lưu ngay trong trình duyệt này để bạn dùng thử trước.
// ============================================================
export const firebaseConfig = {
  apiKey: "AIzaSyDzGBRQogt0JpogyJNytr3IlcLWwkEUJM4",
  authDomain: "teachflow-bc6c5.firebaseapp.com",
  projectId: "teachflow-bc6c5",
  storageBucket: "teachflow-bc6c5.firebasestorage.app",
  messagingSenderId: "251457090987",
  appId: "1:251457090987:web:8ea361f7ec9a94cae30eee",
  measurementId: "G-F69R0PTFRP"
};

export function isFirebaseConfigured() {
  return !!firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith('YOUR_');
}

export const DEFAULT_SETTINGS = {
  defaultRate: 180000, // đơn giá gợi ý khi tạo lớp
  trialRate: 30000, // đơn giá gợi ý cho ca Trial (30k / học sinh)
  makeupRate: 180000, // đơn giá gợi ý cho buổi dạy bù
};
