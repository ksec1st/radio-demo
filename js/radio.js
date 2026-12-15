import { db, auth, ensureAuth } from './firebase.js';
import {
  doc, getDoc, collection, onSnapshot, setDoc, updateDoc,
  addDoc, serverTimestamp, runTransaction, deleteDoc
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const $ = id => document.getElementById(id);
const roomId = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
const sessionId = crypto.randomUUID();
let stream = null;
let track = null;
let speakerOn = true;
let muted = false;
let transmitting = false;
let memberUnsub = null;
const members = new Map();
const peers = new Map();

const pairId = (a, b) => [a, b].sort().join('__');
const amCaller = uid => auth.currentUser.uid.localeCompare(uid) < 0;
const safeError = message => { $('error').textContent = message; };
const setStatus = message => { $('connection').textContent = message; };

function renderMembers() {
  const root = $('members');
  root.replaceChildren();
  for (const [uid, member] of members) {
    const row = document.createElement('div');
    row.className = 'member';
    const dot = document.createElement('span');
    dot.className = 'dot' + (member.isSpeaking ? ' talk' : '');
    row.append(dot, document.createTextNode(member.displayName || 'ゲスト'));
    const role = document.createElement('span');
    role.className = 'role';
    role.textContent = member.role === 'owner' ? '管理者' : '参加者';
    row.append(role);
    root.append(row);
  }
  $('count').textContent = `(${members.size})`;
}

function closePeer(uid) {
  const peer = peers.get(uid);
  if (!peer) return;
  peer.unCall?.();
  peer.unIce?.();
  peer.pc.ontrack = null;
  peer.pc.close();
  if (peer.audio) {
    peer.audio.pause();
    peer.audio.srcObject = null;
  }
  peers.delete(uid);
}

function makePeer(uid, remoteMember) {
  if (peers.has(uid) || !remoteMember.sessionId) return;

  const caller = amCaller(uid);
  const callId = `${pairId(auth.currentUser.uid, uid)}__${[sessionId, remoteMember.sessionId].sort().join('__')}`;
  const callRef = doc(db, 'rooms', roomId, 'calls', callId);
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  });
  if (stream) stream.getTracks().forEach(audioTrack => pc.addTrack(audioTrack, stream));

  const localCandidates = collection(callRef, caller ? 'callerCandidates' : 'calleeCandidates');
  const remoteCandidates = collection(callRef, caller ? 'calleeCandidates' : 'callerCandidates');
  const state = {
    pc, audio: null, unCall: null, unIce: null,
    queuedRemoteCandidates: [], creatingOffer: false,
    callReady: !caller
  };
  peers.set(uid, state);

  pc.onicecandidate = event => {
    if (!event.candidate) return;
    // The parent call document is created before setLocalDescription(),
    // so candidate writes cannot race ahead of the parent document.
    addDoc(localCandidates, event.candidate.toJSON()).catch(error => {
      console.warn('ICE candidate write failed:', error);
      $('network').textContent = '接続情報の送信に失敗しました。Firestoreルールを確認してください。';
    });
  };

  pc.ontrack = event => {
    if (!state.audio) {
      state.audio = new Audio();
      state.audio.autoplay = true;
      state.audio.playsInline = true;
    }
    state.audio.srcObject = event.streams[0];
    state.audio.muted = !speakerOn;
    state.audio.play().catch(() => {
      $('network').textContent = '音声を再生するには画面を一度タップしてください。';
    });
  };

  pc.onconnectionstatechange = () => {
    const connectionState = pc.connectionState;
    if (connectionState === 'connected') {
      $('network').textContent = '音声接続済み';
    } else if (connectionState === 'failed') {
      $('network').textContent = '音声接続に失敗しました。TURN中継が必要なネットワークの可能性があります。';
    } else if (connectionState === 'disconnected') {
      $('network').textContent = '音声接続が一時的に切断されました。再接続を待っています。';
    }
  };

  state.unIce = onSnapshot(remoteCandidates, snapshot => {
    snapshot.docChanges().forEach(async change => {
      if (change.type !== 'added') return;
      try {
        const candidate = new RTCIceCandidate(change.doc.data());
        if (pc.remoteDescription) await pc.addIceCandidate(candidate);
        else state.queuedRemoteCandidates.push(candidate);
      } catch (error) {
        console.warn('Remote ICE candidate error:', error);
      }
    });
  }, error => {
    console.error('ICE listener:', error);
    safeError('音声接続情報を読み込めません。Firestoreルールを確認してください。');
  });

  state.unCall = onSnapshot(callRef, async snapshot => {
    try {
      if (!snapshot.exists()) {
        if (!caller || state.creatingOffer) return;
        state.creatingOffer = true;
        const offer = await pc.createOffer();
        // Create the parent document first. ICE candidates are emitted only
        // after setLocalDescription(), so Firestore rules can authorize them.
        await runTransaction(db, async transaction => {
          const current = await transaction.get(callRef);
          if (!current.exists()) {
            transaction.set(callRef, {
              callerUid: auth.currentUser.uid,
              calleeUid: uid,
              callerSessionId: sessionId,
              calleeSessionId: remoteMember.sessionId,
              offer: { type: offer.type, sdp: offer.sdp },
              createdAt: serverTimestamp()
            });
          }
        });
        state.callReady = true;
        await pc.setLocalDescription(offer);
        return;
      }

      const data = snapshot.data();
      if (data.callerSessionId !== (caller ? sessionId : remoteMember.sessionId) ||
          data.calleeSessionId !== (caller ? remoteMember.sessionId : sessionId)) {
        return;
      }

      if (!caller && data.offer && !pc.currentRemoteDescription) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        for (const candidate of state.queuedRemoteCandidates.splice(0)) {
          await pc.addIceCandidate(candidate);
        }
        const answer = await pc.createAnswer();
        await updateDoc(callRef, { answer: { type: answer.type, sdp: answer.sdp } });
        await pc.setLocalDescription(answer);
      } else if (caller && data.answer && !pc.currentRemoteDescription) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        for (const candidate of state.queuedRemoteCandidates.splice(0)) {
          await pc.addIceCandidate(candidate);
        }
      }
    } catch (error) {
      console.error('Call signaling error:', error);
      safeError('音声接続の準備に失敗しました: ' + error.message);
    }
  }, error => {
    console.error('Call listener:', error);
    safeError('通話情報を読み込めません。Firestoreルールを確認してください。');
  });
}

async function unlockRemoteAudio() {
  for (const peer of peers.values()) {
    if (peer.audio && peer.audio.srcObject && speakerOn) {
      try { await peer.audio.play(); } catch { /* Browser may still block autoplay. */ }
    }
  }
}

async function stopTransmit() {
  if (!transmitting) return;
  transmitting = false;
  if (track) track.enabled = false;
  $('ptt').classList.remove('sending');
  $('ptt').innerHTML = 'PTT<span>押している間だけ送信</span>';
  $('pttStatus').textContent = '待機中 — ボタンを押して送信';
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', auth.currentUser.uid), {
      isSpeaking: false,
      lastSeen: serverTimestamp()
    });
  } catch (error) { console.warn('Speaking state update:', error); }
}

async function startTransmit() {
  if (transmitting || muted || !track || $('ptt').disabled) return;
  await unlockRemoteAudio();
  transmitting = true;
  track.enabled = true;
  $('ptt').classList.add('sending');
  $('ptt').innerHTML = '送信中<span>ボタンを離すと終了</span>';
  $('pttStatus').textContent = '● あなたが送信中です';
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', auth.currentUser.uid), {
      isSpeaking: true,
      lastSeen: serverTimestamp()
    });
  } catch (error) { console.warn('Speaking state update:', error); }
}

async function leaveRoom() {
  await stopTransmit();
  memberUnsub?.();
  for (const uid of [...peers.keys()]) closePeer(uid);
  if (stream) stream.getTracks().forEach(audioTrack => audioTrack.stop());
  try { await deleteDoc(doc(db, 'rooms', roomId, 'members', auth.currentUser.uid)); }
  catch (error) { console.warn('Member removal:', error); }
}

async function init() {
  if (!roomId) throw new Error('ルームIDがありません。');
  const user = await ensureAuth();
  const roomSnapshot = await getDoc(doc(db, 'rooms', roomId));
  if (!roomSnapshot.exists()) throw new Error('ルームが見つかりません。');
  const room = roomSnapshot.data();
  $('roomTitle').textContent = room.name || 'NID RADIO ROOM';
  $('roomCode').textContent = roomId;

  const myRef = doc(db, 'rooms', roomId, 'members', user.uid);
  const mySnapshot = await getDoc(myRef);
  if (!mySnapshot.exists()) {
    await setDoc(myRef, {
      uid: user.uid,
      displayName: (sessionStorage.getItem('nidRadioUserName') || 'ゲスト').slice(0, 20),
      role: user.uid === room.ownerUid ? 'owner' : 'member',
      isSpeaking: false,
      joinedAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
      sessionId
    });
  } else {
    await updateDoc(myRef, { sessionId, isSpeaking: false, lastSeen: serverTimestamp() });
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false
    });
    track = stream.getAudioTracks()[0];
    track.enabled = false;
    $('ptt').disabled = false;
    $('ptt').innerHTML = 'PTT<span>押している間だけ送信</span>';
    $('pttStatus').textContent = '待機中 — ボタンを押して送信';
    $('mic').textContent = '🎙 マイク ON';
  } catch (error) {
    safeError('マイクを利用できません。ブラウザのマイク権限を許可して再読み込みしてください。\n' + error.message);
    $('pttStatus').textContent = 'マイクの許可が必要です';
  }

  memberUnsub = onSnapshot(collection(db, 'rooms', roomId, 'members'), snapshot => {
    const live = new Set();
    members.clear();
    snapshot.forEach(memberDoc => {
      const member = memberDoc.data();
      members.set(memberDoc.id, member);
      live.add(memberDoc.id);
      if (memberDoc.id !== user.uid) makePeer(memberDoc.id, member);
    });
    renderMembers();
    for (const uid of [...peers.keys()]) {
      if (!live.has(uid)) closePeer(uid);
    }
    $('network').textContent = `${live.size}人が参加中 · P2P音声接続`;
  }, error => {
    console.error('Member listener:', error);
    safeError('参加者一覧を取得できません。Firestoreルールを確認してください。');
  });

  setStatus('ルーム接続済み');
  $('state').textContent = 'VOICE READY';
}

$('ptt').addEventListener('pointerdown', event => {
  event.preventDefault();
  if (event.pointerId !== undefined) $('ptt').setPointerCapture?.(event.pointerId);
  startTransmit();
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(eventName => {
  $('ptt').addEventListener(eventName, stopTransmit);
});
document.addEventListener('keydown', event => {
  if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat &&
      (document.activeElement === document.body || document.activeElement === $('ptt'))) {
    event.preventDefault();
    startTransmit();
  }
});
document.addEventListener('keyup', event => {
  if (event.code === 'Space' || event.code === 'Enter') stopTransmit();
});
window.addEventListener('blur', stopTransmit);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopTransmit(); });

$('mic').onclick = async () => {
  if (!track) {
    safeError('マイクが利用できません。再読み込みして権限を確認してください。');
    return;
  }
  muted = !muted;
  if (muted) await stopTransmit();
  $('mic').textContent = muted ? '🎙 マイク OFF' : '🎙 マイク ON';
  $('ptt').disabled = muted;
};
$('speaker').onclick = () => {
  speakerOn = !speakerOn;
  for (const peer of peers.values()) if (peer.audio) peer.audio.muted = !speakerOn;
  $('speaker').textContent = speakerOn ? '🔊 スピーカー ON' : '🔇 スピーカー OFF';
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(roomId);
    $('copy').textContent = 'コピーしました';
  } catch { safeError('コピーに失敗しました'); }
};
$('leave').onclick = async () => {
  if (confirm('ルームから退出しますか？')) {
    await leaveRoom();
    location.href = 'index.html';
  }
};
window.addEventListener('pagehide', () => {
  if (stream) stream.getTracks().forEach(audioTrack => audioTrack.stop());
  for (const peer of peers.values()) peer.pc.close();
});

init().catch(error => {
  console.error(error);
  setStatus('接続エラー');
  safeError(error.message || '接続できません');
  $('pttStatus').textContent = '接続できません';
});
