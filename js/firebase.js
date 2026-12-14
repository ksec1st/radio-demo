import {initializeApp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth,signInAnonymously} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {getFirestore} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
const firebaseConfig={apiKey:"AIzaSyC7CWz2TkG-HUW7S52dqT9Js0svXYfKoVA",authDomain:"nid-radio.firebaseapp.com",projectId:"nid-radio",storageBucket:"nid-radio.firebasestorage.app",messagingSenderId:"1075961522470",appId:"1:1075961522470:web:ed920d2ea3e6628f9ab9e7"};
const app=initializeApp(firebaseConfig);
export const auth=getAuth(app);
export const db=getFirestore(app);
export async function ensureAuth(){return auth.currentUser||((await signInAnonymously(auth)).user)}
