import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBwN2a8JNQhinIyw4FyEKctP8wxS9nbbso",
  authDomain: "agenda-surat-kec-bawang.firebaseapp.com",
  projectId: "agenda-surat-kec-bawang",
  storageBucket: "agenda-surat-kec-bawang.firebasestorage.app",
  messagingSenderId: "1013489482993",
  appId: "1:1013489482993:web:34b71318eef82783e0fd50"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);