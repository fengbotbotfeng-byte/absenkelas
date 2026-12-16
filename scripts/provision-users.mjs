/**
 * Jalankan HANYA di komputer tepercaya. Jangan unggah service-account.json atau
 * generated-credentials.csv ke hosting/GitHub. Membuat akun Firebase Auth dan
 * profil Firestore dengan Admin SDK.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import admin from 'firebase-admin';
import accounts from '../accounts.json' with { type: 'json' };

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || './service-account.json';
if (!fs.existsSync(keyPath)) throw new Error(`Service account tidak ditemukan: ${keyPath}`);
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(keyPath, 'utf8'))) });
const auth = admin.auth();
const db = admin.firestore();
const domain = 'absen-bc0f8.firebaseapp.com';
const output = ['username,role,password'];
for (const item of accounts) {
  const email = `${item.username}@${domain}`;
  const password = crypto.randomBytes(12).toString('base64url') + 'A9!';
  let user;
  try { user = await auth.getUserByEmail(email); user = await auth.updateUser(user.uid, { password, disabled: false }); }
  catch (e) { if (e.code !== 'auth/user-not-found') throw e; user = await auth.createUser({ email, password, emailVerified: true, disabled: false }); }
  await auth.setCustomUserClaims(user.uid, { username:item.username, role:item.role, nis:item.nis || '', kelas:item.kelas });
  const profile = { ...item, uid: user.uid, authEmail: email, updatedAt: admin.firestore.FieldValue.serverTimestamp() };
  await db.collection('users').doc(item.username).set(profile); // overwrite removes legacy salt/passwordHash fields
  if (item.role === 'siswa') await db.collection('students').doc(item.nis).set({ nis:item.nis, nama:item.name, kelas:item.kelas, username:item.username, status:'Aktif' }, { merge:true });
  if (item.role === 'guru') await db.collection('teachers').doc('walikelas').set({ nip:item.nip, nama:item.name, jabatan:`Wali Kelas ${item.kelas}`, kelas:item.kelas, username:item.username }, { merge:true });
  output.push(`${item.username},${item.role},${password}`);
  console.log(`Provisioned ${item.username} (${item.role})`);
}
fs.writeFileSync('./generated-credentials.csv', output.join('\n') + '\n', { mode: 0o600 });
console.log('Selesai. Kredensial awal tersimpan di generated-credentials.csv. Distribusikan secara privat dan minta pengguna mengganti password.');
