// ============================================================
//  Firebase 專案設定（festivalOrder）
//  這些值是網頁前端公開設定，可安全放在網頁裡；
//  真正的安全防護由 Firestore 安全規則負責。
// ============================================================
const PROD_CONFIG = {
  apiKey: "AIzaSyBo9WHRB7k5XYBfNqXmFFzVEtb7j1P_0-I",
  authDomain: "festivalorder.firebaseapp.com",
  projectId: "festivalorder",
  storageBucket: "festivalorder.firebasestorage.app",
  messagingSenderId: "902127807049",
  appId: "1:902127807049:web:2835d949d8644dd0e8ad98",
  measurementId: "G-TXB18C2KE8"
};

// 測試專案（手機實測、預覽用；測試單不會混進正式訂單）
const STAGING_CONFIG = {
  apiKey: "AIzaSyBz-88uPCONqAFs2vF-lhGmN5DK3L8CXew",
  authDomain: "festivalorder-staging.firebaseapp.com",
  projectId: "festivalorder-staging",
  storageBucket: "festivalorder-staging.firebasestorage.app",
  messagingSenderId: "353125753535",
  appId: "1:353125753535:web:3021bae5208ad87b715c0a"
};

// 依網址自動選用：測試專案的網址 → 測試設定；其他（正式網址、本機）→ 正式設定
window.FIREBASE_ENV = /^festivalorder-staging\.(web\.app|firebaseapp\.com)$/.test(location.hostname) ? 'staging' : 'prod';
window.FIREBASE_CONFIG = window.FIREBASE_ENV === 'staging' ? STAGING_CONFIG : PROD_CONFIG;
