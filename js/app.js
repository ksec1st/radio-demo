const backdrop = document.getElementById('modalBackdrop');
const form = document.getElementById('roomForm');
const errorBox = document.getElementById('formError');
const roomName = document.getElementById('roomName');
const roomId = document.getElementById('roomId');
const roomPassword = document.getElementById('roomPassword');
const nameLabel = document.getElementById('nameLabel');
const idLabel = document.getElementById('idLabel');
const title = document.getElementById('modalTitle');
const kicker = document.getElementById('modalKicker');
const description = document.getElementById('modalDescription');
const submit = document.getElementById('submitButton');
let mode = 'create';

function openModal(nextMode) {
  mode = nextMode;
  const joining = mode === 'join';
  title.textContent = joining ? 'ルームに参加' : 'ルームを作成';
  kicker.textContent = joining ? 'JOIN ROOM' : 'CREATE ROOM';
  description.textContent = joining ? '招待されたルームの情報を入力してください。' : '新しい通信ルームの情報を設定してください。';
  roomName.hidden = joining;
  nameLabel.hidden = joining;
  roomId.hidden = !joining;
  idLabel.hidden = !joining;
  roomName.required = !joining;
  roomId.required = joining;
  submit.querySelector('strong').textContent = joining ? 'ルームに参加する' : 'ルームを作成する';
  submit.querySelector('small').textContent = joining ? '入力内容を確認して進む' : '次のステップへ進む';
  roomPassword.placeholder = joining ? 'ルームのパスワード（設定されている場合）' : 'パスワードを設定（任意）';
  errorBox.textContent = '';
  form.reset();
  backdrop.hidden = false;
  setTimeout(() => (joining ? roomId : roomName).focus(), 50);
}
function closeModal() { backdrop.hidden = true; }
document.getElementById('openCreate').addEventListener('click', () => openModal('create'));
document.getElementById('openJoin').addEventListener('click', () => openModal('join'));
document.getElementById('closeModal').addEventListener('click', closeModal);
backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !backdrop.hidden) closeModal(); });

form.addEventListener('submit', e => {
  e.preventDefault();
  errorBox.textContent = '';
  const username = document.getElementById('userName').value.trim();
  if (!username) { errorBox.textContent = 'あなたの名前を入力してください。'; return; }
  if (mode === 'create' && !roomName.value.trim()) { errorBox.textContent = 'ルーム名を入力してください。'; return; }
  if (mode === 'join' && !roomId.value.trim()) { errorBox.textContent = 'ルームIDを入力してください。'; return; }
  errorBox.textContent = '現在はデザイン試作版です。次の開発ステップでルーム機能を接続します。';
});
