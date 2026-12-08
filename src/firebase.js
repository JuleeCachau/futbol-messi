import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyDihhf82-C519e0GM6794PCD8rWeIEYJ7E",
  authDomain: "futbol-messi-siempre-messi.firebaseapp.com",
  projectId: "futbol-messi-siempre-messi",
  storageBucket: "futbol-messi-siempre-messi.firebasestorage.app",
  messagingSenderId: "90678005664",
  appId: "1:90678005664:web:f59da1b1a5c92f83bfdec5",
  measurementId: "G-PKBK3GLSZD"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);