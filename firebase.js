// Firebase client: Authentication + Firestore.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, query, where, orderBy, limit, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBrJ1iXhr8LiFeDJunWXKKdIeSAwJQ3_Xo",
  authDomain: "absen-bc0f8.firebaseapp.com",
  projectId: "absen-bc0f8",
  storageBucket: "absen-bc0f8.firebasestorage.app",
  messagingSenderId: "1002802755948",
  appId: "1:1002802755948:web:773d4a47c92c8c2add5b49",
  measurementId: "G-399ZK7ZW1V"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
export { auth, onAuthStateChanged, db, collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, query, where, orderBy, limit, serverTimestamp, writeBatch, signInWithEmailAndPassword, signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider };
