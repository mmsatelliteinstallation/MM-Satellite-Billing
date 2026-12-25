
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";

import {
    getAuth,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    doc,
    deleteDoc,
    runTransaction
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAltrcY5eXgujBCtEsfuzUBzlkNPLPhB8k",
    authDomain: "mm-satellite-billing.firebaseapp.com",
    projectId: "mm-satellite-billing",
    storageBucket: "mm-satellite-billing.firebasestorage.app",
    messagingSenderId: "446056419812",
    appId: "1:446056419812:web:5cb59c6a33b1a8bb6d37f1"
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

export {
    auth,
    db,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    collection,
    addDoc,
    getDocs,
    doc,
    deleteDoc,
    runTransaction
};
